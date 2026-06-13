import random

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.ai import recommendation_store
from app.ai.streak_tracker import get_streak, record_attempt, update_streak
from app.mastery import (DEMOTE_RESET, PROMOTE_RESET, apply_attempt,
                         pick_concept)
from app.models import (Attempt, Concept, IssuedQuestion, Mastery, Quest,
                        QuestState, TrackState)
from app.question_engine import client_payload, generate
from app.routers.profile import get_or_create_profile

router = APIRouter(prefix="/api")

_rng = random.Random()


class AttemptIn(BaseModel):
    client_attempt_id: str
    question_id: int
    answer: int
    response_ms: int
    hints_used: int = 0


def _presentation(template: str, track: str) -> str:
    if template == "BUILD":
        return "missing_b"
    if template == "REPAIR" and track == "addition":
        return "missing_b"
    return "result"


def _track_concepts(session, track: str) -> list[str]:
    rows = (session.query(Concept).filter_by(track=track)
            .order_by(Concept.order).all())
    return [c.id for c in rows]


def _get_track_state(session, profile_id: int, track: str) -> TrackState:
    ts = session.get(TrackState, (profile_id, track))
    if ts is None:
        first = _track_concepts(session, track)[0]
        ts = TrackState(profile_id=profile_id, track=track, active_concept_id=first)
        session.add(ts)
        session.flush()
    return ts


def _get_mastery(session, profile_id: int, concept_id: str) -> Mastery:
    m = session.get(Mastery, (profile_id, concept_id))
    if m is None:
        m = Mastery(profile_id=profile_id, concept_id=concept_id,
                    score=40, attempts=0, recent=[])
        session.add(m)
        session.flush()
    return m


@router.get("/challenge/next")
def next_question(quest_id: str, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        qs = s.get(QuestState, (p.id, quest_id))
        quest = s.get(Quest, quest_id)
        if qs is None or quest is None:
            raise HTTPException(404, "unknown quest")
        if qs.status != "active":
            raise HTTPException(400, f"quest is {qs.status}, not active")

        pending = (s.query(IssuedQuestion)
                   .filter_by(profile_id=p.id, quest_id=quest_id, answered=False)
                   .first())
        if pending:
            return {"question_id": pending.id, **pending.payload}

        track = _rng.choice(quest.tracks)
        ts = _get_track_state(s, p.id, track)
        concepts = _track_concepts(s, track)
        cap = quest.max_concept_order[track]
        capped = concepts[:cap]
        active = ts.active_concept_id if ts.active_concept_id in capped else capped[-1]

        # Check for active difficulty recommendation
        rec = recommendation_store.get_active(s, p.id, "difficulty")
        numeri_dialogue = None

        if rec and rec.action in ("advance", "review") and rec.concept_id:
            # Use recommended concept instead of pick_concept
            concept_id = rec.concept_id
            numeri_dialogue = rec.dialogue
            recommendation_store.consume(s, rec)
        else:
            # Existing logic: use pick_concept for concept selection
            concept_id = pick_concept(capped, active, _rng)

        q = generate(concept_id, _rng, _presentation(quest.template, track))
        payload = client_payload(q)
        issued = IssuedQuestion(profile_id=p.id, quest_id=quest_id,
                                concept_id=concept_id, payload=payload,
                                answer=q.answer)
        s.add(issued)
        s.commit()

        response = {"question_id": issued.id, **payload}
        if numeri_dialogue:
            response["numeri_dialogue"] = numeri_dialogue
        return response


@router.post("/attempt")
def attempt(body: AttemptIn, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)

        prior = (s.query(Attempt)
                 .filter_by(profile_id=p.id, client_attempt_id=body.client_attempt_id)
                 .first())
        if prior:
            qs = s.get(QuestState, (p.id, prior.quest_id))
            m = s.get(Mastery, (p.id, prior.concept_id))
            return {"correct": prior.correct,
                    "quest_correct_count": qs.correct_count,
                    "mastery": {"concept_id": prior.concept_id, "score": m.score,
                                "promoted": False, "demoted": False}}

        issued = s.get(IssuedQuestion, body.question_id)
        if issued is None or issued.profile_id != p.id:
            raise HTTPException(404, "unknown question")
        if issued.answered:
            raise HTTPException(400, "question already answered")

        correct = body.answer == issued.answer
        issued.answered = True

        m = _get_mastery(s, p.id, issued.concept_id)
        upd = apply_attempt(m.score, list(m.recent), correct,
                            body.response_ms, body.hints_used)
        m.score, m.recent = upd.score, upd.recent
        m.attempts += 1

        concept = s.get(Concept, issued.concept_id)
        ts = _get_track_state(s, p.id, concept.track)
        promoted = demoted = False
        if ts.active_concept_id == issued.concept_id:
            concepts = _track_concepts(s, concept.track)
            idx = concepts.index(issued.concept_id)
            if upd.promoted and idx + 1 < len(concepts):
                ts.active_concept_id = concepts[idx + 1]
                nm = _get_mastery(s, p.id, ts.active_concept_id)
                nm.score = max(nm.score, PROMOTE_RESET)
                promoted = True
            elif upd.demoted and idx > 0:
                ts.active_concept_id = concepts[idx - 1]
                dm = _get_mastery(s, p.id, ts.active_concept_id)
                dm.score = max(dm.score, DEMOTE_RESET)
                demoted = True

        qs = s.get(QuestState, (p.id, issued.quest_id))
        if correct:
            qs.correct_count += 1

        s.add(Attempt(client_attempt_id=body.client_attempt_id, profile_id=p.id,
                      concept_id=issued.concept_id, quest_id=issued.quest_id,
                      question=issued.payload, answer_given=body.answer,
                      correct=correct, response_ms=body.response_ms,
                      hints_used=body.hints_used))

        # --- Streak tracking ---
        current_streak = get_streak(qs, issued.concept_id)
        new_streak = record_attempt(current_streak, correct)
        update_streak(qs, issued.concept_id, new_streak)

        # --- Background worker dispatch ---
        worker = getattr(request.app.state, "background_worker", None)
        if worker:
            event = None
            if promoted:
                event = "promotion"
            worker.dispatch(
                profile_id=p.id,
                concept_id=issued.concept_id,
                quest_id=issued.quest_id,
                track=concept.track,
                correct=correct,
                streak=new_streak,
                attempt_count=m.attempts,
                event=event,
            )

        # --- Build response ---
        response = {
            "correct": correct,
            "quest_correct_count": qs.correct_count,
            "mastery": {
                "concept_id": issued.concept_id,
                "score": m.score,
                "promoted": promoted,
                "demoted": demoted,
            },
        }

        # Tutoring dialogue: active recommendation when streak >= 2 and wrong
        if new_streak >= 2 and not correct:
            rec = recommendation_store.get_active(s, p.id, "tutoring")
            if rec:
                response["tutoring_dialogue"] = rec.dialogue
                recommendation_store.consume(s, rec)

        # Story dialogue: active recommendation on promotion
        if promoted:
            rec = recommendation_store.get_active(s, p.id, "story")
            if rec:
                response["story_dialogue"] = rec.dialogue
                recommendation_store.consume(s, rec)

        s.commit()
        return response
