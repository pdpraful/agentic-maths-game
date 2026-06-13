import random
from dataclasses import dataclass


@dataclass(frozen=True)
class Question:
    concept_id: str
    op: str            # "+" | "-"
    a: int
    b: int
    c: int
    presentation: str  # "result" | "missing_b"

    @property
    def answer(self) -> int:
        return self.c if self.presentation == "result" else self.b


def _add_sum_range(rng, lo, hi):
    c = rng.randint(lo, hi)
    a = rng.randint(1, c - 1)
    return "+", a, c - a, c


def _add_two_digit_one_digit(rng):
    a = rng.randint(10, 89)
    b = rng.randint(1, 9)
    return "+", a, b, a + b


def _add_two_digit_no_carry(rng):
    # Both operands >= 10, unit digits sum < 10, result <= 99
    # tens: at >= 1, bt >= 1, at + bt <= 9 (so result tens digit stays, no overflow)
    at = rng.randint(1, 8)
    bt = rng.randint(1, 9 - at)
    # units: au + bu < 10
    au = rng.randint(0, 8)
    bu = rng.randint(0, 9 - au - 1)
    a, b = at * 10 + au, bt * 10 + bu
    return "+", a, b, a + b


def _add_two_digit_carry(rng):
    # Both operands >= 10, unit digits sum >= 10, result <= 99
    # tens: at >= 1, bt >= 1, at + bt <= 8 (carry from units makes it at+bt+1 <= 9)
    at = rng.randint(1, 7)
    bt = rng.randint(1, 8 - at)
    # units: au + bu >= 10
    au = rng.randint(1, 9)
    bu = rng.randint(10 - au, 9)
    a, b = at * 10 + au, bt * 10 + bu
    return "+", a, b, a + b


def _sub_within(rng, lo_a, hi_a):
    a = rng.randint(lo_a, hi_a)
    b = rng.randint(1, a)
    return "-", a, b, a - b


def _sub_two_digit_no_borrow(rng):
    # a >= 10, a % 10 >= b % 10, a > b
    at = rng.randint(1, 9)
    au = rng.randint(1, 9)   # au >= 1 ensures au >= bu possible with bu >= 0
    bt = rng.randint(0, at)
    bu = rng.randint(0, au)  # bu <= au guarantees no borrow
    a, b = at * 10 + au, bt * 10 + bu
    # ensure a > b (could be equal if at==bt and au==bu, then b-=1 via bu)
    if a == b:
        if bu > 0:
            bu -= 1
        else:
            bt = max(0, bt - 1)
        b = bt * 10 + bu
    return "-", a, b, a - b


def _sub_two_digit_borrow(rng):
    # a > b, a % 10 < b % 10 (borrow required)
    at = rng.randint(2, 9)
    au = rng.randint(0, 8)
    bu = rng.randint(au + 1, 9)   # bu > au guarantees borrow
    bt = rng.randint(1, at - 1)   # bt < at guarantees a > b (since borrow from tens)
    a, b = at * 10 + au, bt * 10 + bu
    return "-", a, b, a - b


_GENERATORS = {
    "add_within_10":           lambda rng: _add_sum_range(rng, 2, 10),
    "add_within_20":           lambda rng: _add_sum_range(rng, 11, 20),
    "add_two_digit_one_digit": _add_two_digit_one_digit,
    "add_two_digit_no_carry":  _add_two_digit_no_carry,
    "add_two_digit_carry":     _add_two_digit_carry,
    "sub_within_10":           lambda rng: _sub_within(rng, 1, 10),
    "sub_within_20":           lambda rng: _sub_within(rng, 11, 20),
    "sub_two_digit_no_borrow": _sub_two_digit_no_borrow,
    "sub_two_digit_borrow":    _sub_two_digit_borrow,
}

CONCEPT_IDS = set(_GENERATORS)


def generate(concept_id: str, rng: random.Random, presentation: str) -> Question:
    op, a, b, c = _GENERATORS[concept_id](rng)
    return Question(concept_id, op, a, b, c, presentation)


def client_payload(q: Question) -> dict:
    """What the client may see. Never includes the answer slot."""
    given = {"a": q.a, "b": q.b} if q.presentation == "result" else {"a": q.a, "c": q.c}
    return {"concept_id": q.concept_id, "op": q.op,
            "presentation": q.presentation, "given": given}
