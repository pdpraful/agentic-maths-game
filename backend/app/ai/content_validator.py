"""Content validator for all LLM-generated text across adaptive learning pillars.

Checks empty text, category-specific word limits, blocklist (whole-word regex),
and answer leakage (whole-word regex). Synchronous, completes within 5ms.
"""

import re

WORD_LIMITS: dict[str, int] = {"hint": 40, "tutoring": 60, "story": 30, "difficulty": 40}

BLOCKLIST: set[str] = {
    "kill", "die", "dead", "stupid", "hate", "ugly", "dumb",
    "blood", "weapon", "gun", "knife", "fight", "hell", "damn",
}


def validate_content(
    text: str,
    *,
    category: str,
    answer: int | None = None,
    allow_answer: bool = False,
) -> tuple[bool, str]:
    """Return (ok, reason). Synchronous, < 5ms."""
    if not text or not text.strip():
        return False, "empty"
    words = text.split()
    limit = WORD_LIMITS.get(category, 40)
    if len(words) > limit:
        return False, f"exceeds {limit} word limit"
    lower = text.lower()
    for blocked in BLOCKLIST:
        if re.search(rf"\b{re.escape(blocked)}\b", lower):
            return False, f"blocked word: {blocked}"
    if answer is not None and not allow_answer:
        if re.search(rf"\b{re.escape(str(answer))}\b", text):
            return False, "leaks answer"
    return True, "ok"
