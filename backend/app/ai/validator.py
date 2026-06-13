import re

MAX_WORDS = 40


def validate_hint(text: str, level: int, answer: int) -> tuple[bool, str]:
    """Return (ok, reason). Caller falls back to scripted hint when not ok."""
    if not text or not text.strip():
        return False, "empty"
    if len(text.split()) > MAX_WORDS:
        return False, "too long"
    if level < 3:
        if re.search(rf"\b{re.escape(str(answer))}\b", text):
            return False, "leaks answer"
    return True, "ok"


MAX_WP_WORDS = 60


def validate_word_problem(text: str, given: dict, answer: int) -> tuple[bool, str]:
    """A generated word problem must use the real numbers and never the answer."""
    if not text or not text.strip():
        return False, "empty"
    if len(text.split()) > MAX_WP_WORDS:
        return False, "too long"
    if re.search(rf"\b{re.escape(str(answer))}\b", text):
        return False, "leaks answer"
    # Must reference the first given number, so it's actually about this problem.
    a = given.get("a")
    if a is not None and not re.search(rf"\b{re.escape(str(a))}\b", text):
        return False, "missing given number"
    return True, "ok"
