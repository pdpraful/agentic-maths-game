from app.ai.prompts import hint_system, hint_user, flavor_system, flavor_user


def test_hint_system_sets_child_guardrails():
    s = hint_system()
    low = s.lower()
    assert "8" in s or "eight" in low
    assert "sentence" in low
    assert "answer" in low


def test_hint_user_includes_question_but_not_answer():
    given = {"a": 9, "c": 10}
    u = hint_user(op="+", presentation="missing_b", given=given, level=1, answer=1)
    assert "9" in u and "10" in u
    assert "level 1" in u.lower()
    assert "answer is 1" not in u.lower()


def test_hint_user_level3_may_state_answer():
    u = hint_user(op="+", presentation="missing_b", given={"a": 9, "c": 10}, level=3, answer=1)
    assert "1" in u


def test_flavor_user_asks_for_json_fields():
    u = flavor_user(npc_name="Granny Fig", template="BUILD", zone=1)
    low = u.lower()
    for field in ("intro", "success", "retry", "idle"):
        assert field in low
    assert "granny fig" in low
