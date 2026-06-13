"""Unit tests for content_validator module."""

from app.ai.content_validator import validate_content, WORD_LIMITS, BLOCKLIST


# --- Empty text checks ---

def test_rejects_empty_string():
    ok, reason = validate_content("", category="hint")
    assert not ok and reason == "empty"


def test_rejects_whitespace_only():
    ok, reason = validate_content("   \t\n  ", category="tutoring")
    assert not ok and reason == "empty"


# --- Word limit checks ---

def test_rejects_text_exceeding_hint_limit():
    text = "word " * (WORD_LIMITS["hint"] + 1)
    ok, reason = validate_content(text.strip(), category="hint")
    assert not ok and "40 word limit" in reason


def test_rejects_text_exceeding_tutoring_limit():
    text = "word " * (WORD_LIMITS["tutoring"] + 1)
    ok, reason = validate_content(text.strip(), category="tutoring")
    assert not ok and "60 word limit" in reason


def test_rejects_text_exceeding_story_limit():
    text = "word " * (WORD_LIMITS["story"] + 1)
    ok, reason = validate_content(text.strip(), category="story")
    assert not ok and "30 word limit" in reason


def test_rejects_text_exceeding_difficulty_limit():
    text = "word " * (WORD_LIMITS["difficulty"] + 1)
    ok, reason = validate_content(text.strip(), category="difficulty")
    assert not ok and "40 word limit" in reason


def test_accepts_text_at_exact_word_limit():
    text = "word " * WORD_LIMITS["hint"]
    ok, reason = validate_content(text.strip(), category="hint")
    assert ok and reason == "ok"


def test_unknown_category_defaults_to_40():
    text = "word " * 41
    ok, reason = validate_content(text.strip(), category="unknown")
    assert not ok and "40 word limit" in reason


# --- Blocklist checks ---

def test_rejects_blocked_word():
    ok, reason = validate_content("You are so stupid", category="tutoring")
    assert not ok and reason == "blocked word: stupid"


def test_rejects_blocked_word_case_insensitive():
    ok, reason = validate_content("KILL the monster", category="story")
    assert not ok and reason == "blocked word: kill"


def test_blocklist_uses_whole_word_matching():
    # "skilled" contains "kill" but should not trigger blocklist
    ok, reason = validate_content("You are very skilled at math", category="hint")
    assert ok and reason == "ok"


def test_blocklist_uses_whole_word_matching_dead():
    # "deadline" contains "dead" but should not trigger blocklist
    ok, reason = validate_content("The deadline is tomorrow", category="tutoring")
    assert ok and reason == "ok"


# --- Answer leakage checks ---

def test_rejects_answer_leakage():
    ok, reason = validate_content("The answer is 42", category="tutoring", answer=42)
    assert not ok and reason == "leaks answer"


def test_answer_leakage_uses_whole_word_matching():
    # "142" contains "42" but should not trigger answer leakage
    ok, reason = validate_content("Think about 142 items", category="tutoring", answer=42)
    assert ok and reason == "ok"


def test_allows_answer_when_allow_answer_is_true():
    ok, reason = validate_content(
        "The answer is 42", category="tutoring", answer=42, allow_answer=True
    )
    assert ok and reason == "ok"


def test_no_answer_leakage_check_when_answer_is_none():
    ok, reason = validate_content("The number is 42", category="story", answer=None)
    assert ok and reason == "ok"


# --- Valid content ---

def test_accepts_clean_content():
    ok, reason = validate_content(
        "Great job! Try adding the numbers together.", category="hint"
    )
    assert ok and reason == "ok"
