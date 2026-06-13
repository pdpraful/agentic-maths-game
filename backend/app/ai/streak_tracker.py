"""Streak tracker — pure-function module for consecutive wrong-answer tracking.

Tracks consecutive wrong answers per (profile, concept, quest_session) using
the `streak` JSON column on QuestState.
"""

from app.models import QuestState


def record_attempt(current_count: int, correct: bool) -> int:
    """Return new streak count. Correct resets to 0, wrong increments."""
    if correct:
        return 0
    return current_count + 1


def get_streak(quest_state: QuestState, concept_id: str) -> int:
    """Read current streak for a concept from QuestState.streak dict."""
    return (quest_state.streak or {}).get(concept_id, 0)


def update_streak(quest_state: QuestState, concept_id: str, new_count: int) -> None:
    """Write new streak count for a concept to QuestState.streak dict."""
    streaks = dict(quest_state.streak or {})
    if new_count == 0:
        streaks.pop(concept_id, None)
    else:
        streaks[concept_id] = new_count
    quest_state.streak = streaks
