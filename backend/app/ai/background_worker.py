"""Background Worker for adaptive learning LLM dispatch.

Orchestrates fire-and-forget LLM calls for difficulty, tutoring, and story agents.
Results are persisted to the Recommendation store for consumption on subsequent requests.

Key behaviors:
- dispatch() is a no-op when llm is None (no API key configured)
- Circuit breaker disables LLM for a profile after repeated failures
- Difficulty fires every N attempts (configurable via CV_DIFFICULTY_INTERVAL)
- Tutoring fires when streak >= 2 and the answer is wrong
- Story fires on event signals (quest_start, quest_complete, promotion)
"""

import asyncio
import logging
import os
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.ai.difficulty_graph import run_difficulty
from app.ai.llm_client import LLMClient
from app.ai.story_graph import run_story
from app.ai.tutoring_graph import run_tutoring
from app.models import Attempt, Recommendation

logger = logging.getLogger(__name__)

DIFFICULTY_INTERVAL = int(os.environ.get("CV_DIFFICULTY_INTERVAL", "3"))
CIRCUIT_BREAKER_THRESHOLD = int(os.environ.get("CV_CIRCUIT_BREAKER_THRESHOLD", "5"))
CIRCUIT_BREAKER_WINDOW = timedelta(
    seconds=int(os.environ.get("CV_CIRCUIT_BREAKER_WINDOW_S", "300"))
)


class BackgroundWorker:
    """Orchestrates async LLM dispatch with circuit-breaker protection."""

    def __init__(self, llm: LLMClient | None, session_factory):
        self._llm = llm
        self._session_factory = session_factory
        # Maps profile_id -> list of failure timestamps within the window
        self._circuit_breaker: dict[int, list[datetime]] = {}

    def dispatch(
        self,
        *,
        profile_id: int,
        concept_id: str,
        quest_id: str,
        track: str,
        correct: bool,
        streak: int,
        attempt_count: int,
        event: str | None = None,
    ):
        """Fire-and-forget: schedule background LLM work.

        No-op when llm is None or circuit breaker is open for the profile.
        Gracefully handles missing event loop (e.g. sync test contexts).
        """
        if self._llm is None:
            return
        if self._is_circuit_open(profile_id):
            return
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            # No running event loop (e.g. sync test client) — skip dispatch
            logger.debug("dispatch skipped: no running event loop")
            return
        loop.create_task(
            self._run(
                profile_id=profile_id,
                concept_id=concept_id,
                quest_id=quest_id,
                track=track,
                correct=correct,
                streak=streak,
                attempt_count=attempt_count,
                event=event,
            )
        )

    async def _run(self, **kwargs):
        """Wrapper that catches all exceptions for circuit breaker tracking."""
        try:
            await self._execute(**kwargs)
        except Exception as e:
            logger.exception("background worker error: %s", e)
            self._record_failure(kwargs["profile_id"])

    async def _execute(
        self,
        *,
        profile_id: int,
        concept_id: str,
        quest_id: str,
        track: str,
        correct: bool,
        streak: int,
        attempt_count: int,
        event: str | None,
    ):
        """Run applicable agents and store recommendations."""
        with self._session_factory() as session:
            # Difficulty: every N attempts
            if attempt_count % DIFFICULTY_INTERVAL == 0:
                recent = self._get_recent_attempts(session, profile_id, concept_id)
                track_concepts = self._get_track_concepts(session, track)
                result = await run_difficulty(
                    self._llm,
                    profile_id=profile_id,
                    concept_id=concept_id,
                    track=track,
                    recent_attempts=recent,
                    track_concepts=track_concepts,
                )
                if result["source"] == "llm":
                    self._store_recommendation(
                        session, profile_id, "difficulty", result
                    )

            # Tutoring: streak threshold reached and answer is wrong
            if streak >= 2 and not correct:
                question_ctx = self._get_last_question_context(
                    session, profile_id, quest_id
                )
                if question_ctx:
                    result = await run_tutoring(
                        self._llm,
                        question=question_ctx["question"],
                        answer=question_ctx["answer"],
                        streak=streak,
                        scripted=question_ctx.get("scripted", ""),
                    )
                    if result["source"] == "llm":
                        self._store_recommendation(
                            session, profile_id, "tutoring", result
                        )

            # Story: events (quest_start, quest_complete, promotion)
            if event:
                result = await run_story(
                    self._llm,
                    event_type=event,
                    scripted="",
                )
                if result["source"] == "llm":
                    self._store_recommendation(session, profile_id, "story", result)

            session.commit()

    def _store_recommendation(
        self, session: Session, profile_id: int, pillar: str, result: dict
    ):
        """Upsert: replace any existing unconsumed recommendation for this pillar."""
        existing = (
            session.query(Recommendation)
            .filter_by(profile_id=profile_id, pillar=pillar, consumed=False)
            .first()
        )
        if existing:
            session.delete(existing)
            session.flush()
        rec = Recommendation(
            profile_id=profile_id,
            pillar=pillar,
            action=result.get("action", ""),
            concept_id=result.get("target_concept"),
            dialogue=result.get("dialogue") or result.get("text"),
            payload=result,
            consumed=False,
        )
        session.add(rec)

    def _get_recent_attempts(
        self, session: Session, profile_id: int, concept_id: str
    ) -> list[dict]:
        """Return last 10 attempts for profile+concept ordered chronologically."""
        rows = (
            session.query(Attempt)
            .filter_by(profile_id=profile_id, concept_id=concept_id)
            .order_by(Attempt.created_at.desc())
            .limit(10)
            .all()
        )
        # Reverse to chronological order (oldest first)
        return [
            {
                "correct": r.correct,
                "response_ms": r.response_ms,
                "hints_used": r.hints_used,
            }
            for r in reversed(rows)
        ]

    def _get_track_concepts(self, session: Session, track: str) -> list[str]:
        """Get ordered list of concept IDs for a track."""
        from app.models import Concept

        rows = (
            session.query(Concept)
            .filter_by(track=track)
            .order_by(Concept.order)
            .all()
        )
        return [c.id for c in rows]

    def _get_last_question_context(
        self, session: Session, profile_id: int, quest_id: str
    ) -> dict | None:
        """Get the last answered question's context for tutoring."""
        from app.models import IssuedQuestion

        iq = (
            session.query(IssuedQuestion)
            .filter_by(profile_id=profile_id, quest_id=quest_id, answered=True)
            .order_by(IssuedQuestion.created_at.desc())
            .first()
        )
        if not iq:
            return None
        return {"question": iq.payload, "answer": iq.answer}

    def _is_circuit_open(self, profile_id: int) -> bool:
        """Check if circuit breaker is open (too many recent failures)."""
        cutoff = datetime.now(timezone.utc) - CIRCUIT_BREAKER_WINDOW
        failures = self._circuit_breaker.get(profile_id, [])
        # Prune old failures outside the window
        recent = [t for t in failures if t > cutoff]
        self._circuit_breaker[profile_id] = recent
        return len(recent) >= CIRCUIT_BREAKER_THRESHOLD

    def _record_failure(self, profile_id: int):
        """Record a failure timestamp for circuit breaker tracking."""
        self._circuit_breaker.setdefault(profile_id, []).append(
            datetime.now(timezone.utc)
        )
