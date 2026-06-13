"""Difficulty Advisor LangGraph agent.

Analyses recent performance and recommends concept adjustments:
- "maintain": keep current concept
- "advance": suggest next concept in track
- "review": suggest revisiting an earlier concept

Follows the same StateGraph pattern as hint_graph.py.
"""

import json
from typing import TypedDict

from langgraph.graph import END, StateGraph

from app.ai.content_validator import validate_content
from app.ai.llm_client import LLMClient, LLMError, LLMTimeout
from app.ai.prompts import difficulty_system, difficulty_user


class DifficultyState(TypedDict, total=False):
    profile_id: int
    concept_id: str
    track: str
    recent_attempts: list[dict]  # last 10 attempts
    track_concepts: list[str]
    action: str  # "maintain" | "advance" | "review"
    target_concept: str | None
    dialogue: str | None
    source: str  # "llm" | "scripted"


_FALLBACK = {"action": "maintain", "source": "scripted"}


def _resolve_target(action: str, state: DifficultyState) -> str | None:
    """Determine target concept based on action and current position in track."""
    concepts = state.get("track_concepts", [])
    current = state.get("concept_id", "")
    if current not in concepts:
        return current or None
    current_idx = concepts.index(current)
    if action == "advance" and current_idx + 1 < len(concepts):
        return concepts[current_idx + 1]
    elif action == "review" and current_idx > 0:
        return concepts[current_idx - 1]
    return current


def _parse_difficulty_response(reply: str, state: DifficultyState) -> dict | None:
    """Parse LLM JSON response, validate action and dialogue. Return None on failure."""
    try:
        data = json.loads(reply)
    except (json.JSONDecodeError, TypeError):
        return None
    action = data.get("action")
    if action not in ("maintain", "advance", "review"):
        return None
    dialogue = data.get("dialogue") or ""
    if action != "maintain":
        if not dialogue:
            return None
        ok, _ = validate_content(dialogue, category="difficulty", answer=None)
        if not ok:
            return None
    target = _resolve_target(action, state)
    return {"action": action, "target_concept": target, "dialogue": dialogue or None}


def _build_graph(llm: LLMClient):
    async def call(state: DifficultyState) -> DifficultyState:
        try:
            reply = await llm.complete(
                system=difficulty_system(),
                user=difficulty_user(
                    concept_id=state["concept_id"],
                    track_concepts=state.get("track_concepts", []),
                    recent_attempts=state.get("recent_attempts", []),
                ),
                max_tokens=120,
            )
        except (LLMTimeout, LLMError):
            return {**state, **_FALLBACK}
        parsed = _parse_difficulty_response(reply, state)
        if parsed is None:
            return {**state, **_FALLBACK}
        return {**state, **parsed, "source": "llm"}

    g = StateGraph(DifficultyState)
    g.add_node("call", call)
    g.set_entry_point("call")
    g.add_edge("call", END)
    return g.compile()


async def run_difficulty(
    llm: LLMClient,
    *,
    profile_id: int,
    concept_id: str,
    track: str,
    recent_attempts: list[dict],
    track_concepts: list[str],
) -> dict:
    """Run the difficulty advisor graph and return a result dict."""
    graph = _build_graph(llm)
    out = await graph.ainvoke(
        {
            "profile_id": profile_id,
            "concept_id": concept_id,
            "track": track,
            "recent_attempts": recent_attempts,
            "track_concepts": track_concepts,
        }
    )
    return {
        "action": out.get("action", "maintain"),
        "target_concept": out.get("target_concept"),
        "dialogue": out.get("dialogue"),
        "source": out.get("source", "scripted"),
    }
