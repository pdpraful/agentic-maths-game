"""Scripted word-problem + mistake-diagnosis text.

This is the always-on fallback for the LLM coach (mirrors how hints.py is the
permanent fallback for the hint LLM). Pure functions, offline, deterministic
given an rng. The numbers come from the server-authoritative Question; this only
wraps a kid-friendly story around them and NEVER states the answer.
"""

import random

# Per quest template: a theme (item + a couple of story verbs).
_THEMES = {
    "BUILD":  {"item": "stones", "have": "stacked", "place": "the bridge"},
    "TRADE":  {"item": "coins",  "have": "saved",   "place": "the market"},
    "REPAIR": {"item": "planks", "have": "nailed",  "place": "the fence"},
    "UNLOCK": {"item": "crystals", "have": "found",  "place": "the magic door"},
}
_DEFAULT_THEME = {"item": "apples", "have": "picked", "place": "the basket"}


def theme_item(template: str) -> str:
    return _THEMES.get(template, _DEFAULT_THEME)["item"]


def scripted_word_problem(*, template: str, op: str, presentation: str,
                          given: dict, rng: random.Random | None = None) -> str:
    """A themed one/two-sentence word problem. Never reveals the answer."""
    rng = rng or random.Random()
    t = _THEMES.get(template, _DEFAULT_THEME)
    item, place = t["item"], t["place"]
    a = given.get("a")

    if presentation == "missing_b":
        # a + ? = c  → have a, need c, how many more?
        c = given.get("c")
        variants = [
            f"You have {a} {item}, but {place} needs {c}. How many more {item} do you need?",
            f"{place.capitalize()} needs {c} {item}. You already have {a}. How many more to go?",
            f"To finish {place} you need {c} {item}. You have {a} so far — how many more?",
        ]
        return rng.choice(variants)

    b = given.get("b")
    if op == "+":
        variants = [
            f"You have {a} {item} and find {b} more. How many {item} altogether?",
            f"There are {a} {item} at {place} and {b} more arrive. How many in total?",
            f"You put {a} {item} in, then {b} more. How many {item} now?",
        ]
        return rng.choice(variants)

    # subtraction: a - b
    variants = [
        f"You have {a} {item} at {place}, then {b} roll away. How many are left?",
        f"There were {a} {item}, but {b} are used up. How many {item} remain?",
        f"You start with {a} {item} and give away {b}. How many do you have now?",
    ]
    return rng.choice(variants)


def scripted_diagnosis(*, op: str, answer: int, answer_given: int,
                       rng: random.Random | None = None) -> str:
    """A warm one-liner about the likely slip. Never reveals the answer."""
    rng = rng or random.Random()
    diff = answer_given - answer

    if abs(diff) == 1:
        return rng.choice([
            "Sooo close! Count one more time, slow and careful.",
            "Almost! You're just one off — recount gently.",
        ])
    if op == "+" and answer_given < answer:
        return "Hmm, with adding the total gets bigger — did you count them all?"
    if op == "+" and answer_given > answer:
        return "Oops, that's a bit too many — try counting the groups again!"
    if op == "-" and answer_given > answer:
        return "Remember: when we take some away, the number gets smaller!"
    if op == "-" and answer_given < answer:
        return "Careful — you took away a little too much. Try again!"
    return rng.choice([
        "Not quite — let's count it together one more time!",
        "Good try! Take another careful look and count again.",
    ])
