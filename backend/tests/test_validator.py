from app.ai.validator import validate_hint


def test_rejects_answer_leak_at_low_levels():
    ok, reason = validate_hint("You need 5 more!", level=1, answer=5)
    assert not ok and "answer" in reason


def test_allows_answer_at_level_3():
    ok, _ = validate_hint("Count up to get 5 — the answer is 5!", level=3, answer=5)
    assert ok


def test_rejects_empty():
    ok, reason = validate_hint("   ", level=1, answer=5)
    assert not ok and "empty" in reason


def test_rejects_too_long():
    ok, reason = validate_hint("word " * 80, level=2, answer=5)
    assert not ok and "long" in reason


def test_accepts_clean_low_level_hint():
    ok, _ = validate_hint("Count up from what you already have!", level=2, answer=5)
    assert ok


def test_answer_leak_check_is_whole_number_not_substring():
    ok, _ = validate_hint("Try counting near 15 or 50.", level=1, answer=5)
    assert ok
