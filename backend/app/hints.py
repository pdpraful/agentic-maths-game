"""Scripted hints. Permanent fallback for the Plan-3 LLM path.

Levels: 1 nudge, 2 strategy, 3 walkthrough (states the answer).

Levels 1 and 2 are intentionally digit-free. The spec requires they never
reveal the answer, and because an operand can numerically equal the answer
(e.g. 10 - 5 = 5, or "have a, need 2a"), printing any problem number risks
coincidentally printing the answer. Verbal strategy sidesteps that entirely;
the full numeric walkthrough lives at level 3.
"""

from app.models import IssuedQuestion


def scripted_hint(iq: IssuedQuestion, level: int) -> str:
    given = iq.payload["given"]
    op = iq.payload["op"]
    pres = iq.payload["presentation"]

    if level == 1:
        if pres == "missing_b":
            return "Look at what we already have, and what we need in total!"
        if op == "+":
            return "Let's put the two groups together and count them all!"
        return "Some go away — how many are left? Try counting!"

    if level == 2:
        if pres == "missing_b" and op == "+":
            return "Count up from the amount you already have until you reach the total you need — each step is one more!"
        if pres == "missing_b":
            return "Think about how many were taken away to get from what you started with down to what is left."
        if op == "+":
            return "Start at the first number, then count up by the second number to put the groups together!"
        return "Start at the bigger number, then count backwards by the smaller number to see what is left!"

    a = given["a"]
    if pres == "missing_b" and op == "+":
        c = given["c"]
        return f"We have {a} and need {c}. {a} plus {c - a} makes {c} — the answer is {c - a}!"
    if pres == "missing_b":
        c = given["c"]
        return f"We started with {a} and ended with {c}. {a} minus {a - c} is {c} — the answer is {a - c}!"
    b = given["b"]
    if op == "+":
        return f"{a} plus {b}: count up from {a} by {b} and you get {a + b}. The answer is {a + b}!"
    return f"{a} minus {b}: count back from {a} by {b} and you get {a - b}. The answer is {a - b}!"
