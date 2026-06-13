import random

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from app.question_engine import CONCEPT_IDS, client_payload, generate

ALL = sorted(CONCEPT_IDS)


@settings(max_examples=200)
@given(seed=st.integers(0, 2**32 - 1), idx=st.integers(0, len(ALL) - 1),
       pres=st.sampled_from(["result", "missing_b"]))
def test_answer_always_correct(seed, idx, pres):
    q = generate(ALL[idx], random.Random(seed), pres)
    if q.op == "+":
        assert q.a + q.b == q.c
    else:
        assert q.a - q.b == q.c
    assert q.answer == (q.c if pres == "result" else q.b)
    assert q.answer >= 0


@settings(max_examples=200)
@given(seed=st.integers(0, 2**32 - 1))
def test_band_ranges(seed):
    rng = random.Random(seed)
    q = generate("add_within_10", rng, "result")
    assert 2 <= q.c <= 10
    q = generate("add_within_20", rng, "result")
    assert 11 <= q.c <= 20
    q = generate("add_two_digit_one_digit", rng, "result")
    assert 10 <= q.a <= 89 and 1 <= q.b <= 9 and q.c <= 98
    q = generate("add_two_digit_no_carry", rng, "result")
    assert q.a % 10 + q.b % 10 < 10 and q.a >= 10 and q.b >= 10 and q.c <= 99
    q = generate("add_two_digit_carry", rng, "result")
    assert q.a % 10 + q.b % 10 >= 10 and q.c <= 99
    q = generate("sub_within_10", rng, "result")
    assert 1 <= q.a <= 10 and q.c >= 0
    q = generate("sub_two_digit_no_borrow", rng, "result")
    assert q.a % 10 >= q.b % 10 and q.a >= 10
    q = generate("sub_two_digit_borrow", rng, "result")
    assert q.a % 10 < q.b % 10 and q.a > q.b


def test_client_payload_never_contains_answer():
    q = generate("add_within_10", random.Random(1), "missing_b")
    p = client_payload(q)
    assert "answer" not in p
    assert p["given"] == {"a": q.a, "c": q.c}
    q2 = generate("add_within_10", random.Random(1), "result")
    assert client_payload(q2)["given"] == {"a": q2.a, "b": q2.b}


def test_unknown_concept_raises():
    with pytest.raises(KeyError):
        generate("divide_by_zero", random.Random(1), "result")
