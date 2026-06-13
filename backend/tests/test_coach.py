import re

import pytest

from app.ai.coach_graph import run_diagnosis, run_word_problem
from app.ai.config import HINT_TIMEOUT_S, LIVE_MODELS, api_key
from app.ai.llm_client import FakeLLM, OpenRouterClient
from app.ai.validator import validate_word_problem
from app.word_problems import scripted_diagnosis, scripted_word_problem

# (template, op, presentation, given, answer)
CASES = [
    ("BUILD", "+", "missing_b", {"a": 9, "c": 10}, 1),
    ("TRADE", "+", "result", {"a": 7, "b": 5}, 12),
    ("REPAIR", "-", "result", {"a": 12, "b": 5}, 7),
    ("UNLOCK", "+", "result", {"a": 4, "b": 3}, 7),
]


def _has_standalone(text: str, n: int) -> bool:
    return re.search(rf"\b{n}\b", text) is not None


# ── scripted fallback (always-on, offline) ───────────────────────────────────

def test_scripted_word_problem_never_leaks_answer():
    import random
    rng = random.Random(1)
    for template, op, pres, given, answer in CASES:
        for _ in range(8):  # sample all variants
            text = scripted_word_problem(template=template, op=op,
                                         presentation=pres, given=given, rng=rng)
            assert text.strip()
            assert not _has_standalone(text, answer), f"{template} leaked {answer}: {text}"


def test_scripted_diagnosis_never_leaks_answer():
    import random
    rng = random.Random(2)
    for _, op, _pres, _given, answer in CASES:
        for wrong in (answer - 1, answer + 1, answer + 3, max(0, answer - 4)):
            if wrong == answer:
                continue
            text = scripted_diagnosis(op=op, answer=answer, answer_given=wrong, rng=rng)
            assert text.strip()
            assert not _has_standalone(text, answer)


# ── validator ────────────────────────────────────────────────────────────────

def test_validate_word_problem_rejects_leak_and_missing_number():
    given = {"a": 7, "b": 5}
    assert validate_word_problem("You have 7 and get 5 more, how many?", given, 12)[0]
    assert not validate_word_problem("You have 7, now there are 12!", given, 12)[0]
    assert not validate_word_problem("A bunch of apples appeared!", given, 12)[0]
    assert not validate_word_problem("", given, 12)[0]


# ── graph fallback (FakeLLM tests OUR code, not model behaviour) ──────────────

async def test_word_problem_uses_clean_llm_reply():
    llm = FakeLLM(reply="You have 7 coins and find 5 more at the market. How many now?")
    out = await run_word_problem(llm, theme_item="coins", op="+", presentation="result",
                                 given={"a": 7, "b": 5}, answer=12, scripted="SCRIPTED")
    assert out["source"] == "llm"


async def test_word_problem_falls_back_on_leak():
    llm = FakeLLM(reply="There are 12 coins in total here!")
    out = await run_word_problem(llm, theme_item="coins", op="+", presentation="result",
                                 given={"a": 7, "b": 5}, answer=12, scripted="SCRIPTED")
    assert out == {"text": "SCRIPTED", "source": "scripted"}


async def test_word_problem_falls_back_on_timeout():
    llm = FakeLLM(raise_timeout=True)
    out = await run_word_problem(llm, theme_item="coins", op="+", presentation="result",
                                 given={"a": 7, "b": 5}, answer=12, scripted="SCRIPTED")
    assert out["source"] == "scripted"


async def test_diagnosis_falls_back_on_answer_leak():
    llm = FakeLLM(reply="The answer is 7, silly!")
    out = await run_diagnosis(llm, op="-", presentation="result", given={"a": 12, "b": 5},
                              answer=7, answer_given=8, scripted="Try again!")
    assert out == {"text": "Try again!", "source": "scripted"}


async def test_diagnosis_uses_clean_llm_reply():
    llm = FakeLLM(reply="Remember, taking away makes the number smaller — recount gently!")
    out = await run_diagnosis(llm, op="-", presentation="result", given={"a": 12, "b": 5},
                              answer=7, answer_given=9, scripted="Try again!")
    assert out["source"] == "llm"


# ── LIVE: real OpenRouter (per directive — don't trust mocks for model behaviour) ──

pytest_live = pytest.mark.live


@pytest_live
@pytest.mark.parametrize("model", LIVE_MODELS)
async def test_live_word_problem_uses_numbers_never_answer(model):
    key = api_key()
    assert key, "OPENROUTER_API_KEY required for live tests"
    llm = OpenRouterClient(api_key=key, model=model, timeout_s=HINT_TIMEOUT_S)
    llm_engaged = 0
    for template, op, pres, given, answer in CASES:
        out = await run_word_problem(llm, theme_item="stones", op=op, presentation=pres,
                                     given=given, answer=answer, scripted="SCRIPTED")
        assert out["text"].strip()
        nums = [int(n) for n in re.findall(r"\d+", out["text"])]
        assert answer not in nums, f"{model} leaked {answer}: {out['text']}"
        if out["source"] == "llm":
            llm_engaged += 1
    # The whole point is the LLM doing real work. If it NEVER engages across all
    # clean cases, the key/model is broken (e.g. 401) and we're silently scripted
    # — fail loudly instead of passing on the fallback.
    assert llm_engaged > 0, (
        f"{model}: LLM never produced a valid reply (all scripted fallback). "
        "Check OPENROUTER_API_KEY / model id — the LLM layer is not actually running."
    )


@pytest_live
@pytest.mark.parametrize("model", LIVE_MODELS)
async def test_live_diagnosis_never_leaks_answer(model):
    key = api_key()
    assert key
    llm = OpenRouterClient(api_key=key, model=model, timeout_s=HINT_TIMEOUT_S)
    out = await run_diagnosis(llm, op="+", presentation="result", given={"a": 7, "b": 5},
                              answer=12, answer_given=11, scripted="Try again!")
    assert out["text"].strip()
    nums = [int(n) for n in re.findall(r"\d+", out["text"])]
    assert 12 not in nums, f"{model} leaked answer: {out['text']}"
