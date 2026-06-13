import random

from app.mastery import MasteryUpdate, apply_attempt, pick_concept

ADDITION = ["add_within_10", "add_within_20", "add_two_digit_one_digit",
            "add_two_digit_no_carry", "add_two_digit_carry"]


def test_correct_fast_no_hints_gains_10():
    u = apply_attempt(score=40, recent=[], correct=True, response_ms=3000, hints_used=0)
    assert u.score == 50


def test_correct_slow_gains_8():
    u = apply_attempt(score=40, recent=[], correct=True, response_ms=12000, hints_used=0)
    assert u.score == 48


def test_hints_halve_gain():
    u = apply_attempt(score=40, recent=[], correct=True, response_ms=3000, hints_used=1)
    assert u.score == 45
    u = apply_attempt(score=40, recent=[], correct=True, response_ms=3000, hints_used=2)
    assert u.score == 42


def test_wrong_loses_10_and_clamps_at_zero():
    u = apply_attempt(score=5, recent=[], correct=False, response_ms=3000, hints_used=0)
    assert u.score == 0


def test_promotion_requires_score_and_streak():
    u = apply_attempt(score=65, recent=[True, True, False, True, False],
                      correct=True, response_ms=3000, hints_used=0)
    assert u.score >= 70 and not u.promoted
    u = apply_attempt(score=65, recent=[True, True, False, True],
                      correct=True, response_ms=3000, hints_used=0)
    assert u.promoted


def test_demotion_below_25():
    u = apply_attempt(score=30, recent=[False, False], correct=False,
                      response_ms=3000, hints_used=0)
    assert u.score < 25 and u.demoted


def test_pick_concept_80_20_split():
    rng = random.Random(42)
    picks = [pick_concept(ADDITION, active="add_within_20", rng=rng) for _ in range(1000)]
    active_share = picks.count("add_within_20") / 1000
    assert 0.74 <= active_share <= 0.86
    assert all(p in ("add_within_10", "add_within_20") for p in picks)


def test_pick_concept_first_concept_has_no_review():
    rng = random.Random(1)
    picks = {pick_concept(ADDITION, active="add_within_10", rng=rng) for _ in range(50)}
    assert picks == {"add_within_10"}
