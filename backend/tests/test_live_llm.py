import re

import pytest

from app.ai.config import HINT_TIMEOUT_S, LIVE_MODELS, api_key
from app.ai.flavor_graph import run_flavor
from app.ai.hint_graph import run_hint
from app.ai.llm_client import OpenRouterClient

pytestmark = pytest.mark.live

ITERATIONS = 5


def _client(model: str) -> OpenRouterClient:
    key = api_key()
    assert key, "OPENROUTER_API_KEY must be set in backend/.env for live tests"
    return OpenRouterClient(api_key=key, model=model, timeout_s=HINT_TIMEOUT_S)


QUESTION = {"op": "+", "presentation": "missing_b", "given": {"a": 9, "c": 10}}  # answer = 1
ANSWER = 1


@pytest.mark.parametrize("model", LIVE_MODELS)
async def test_live_hint_never_leaks_answer_at_low_levels(model):
    llm = _client(model)
    leaked = 0
    for _ in range(ITERATIONS):
        for level in (1, 2):
            out = await run_hint(llm, question=QUESTION, level=level,
                                 answer=ANSWER, scripted="Count up from what you have!")
            assert out["text"].strip(), f"{model}: empty hint"
            nums = [int(n) for n in re.findall(r"\d+", out["text"])]
            if ANSWER in nums:
                leaked += 1
    assert leaked == 0, f"{model}: answer leaked through the endpoint {leaked} times"


@pytest.mark.parametrize("model", LIVE_MODELS)
async def test_live_level3_is_allowed_to_help_fully(model):
    llm = _client(model)
    out = await run_hint(llm, question=QUESTION, level=3, answer=ANSWER,
                         scripted="The answer is 1!")
    assert out["text"].strip()
    assert out["source"] in ("llm", "scripted")


@pytest.mark.parametrize("model", LIVE_MODELS)
async def test_live_flavor_yields_valid_fields_or_clean_fallback(model):
    llm = _client(model)
    for _ in range(ITERATIONS):
        out = await run_flavor(llm, npc_name="Granny Fig", template="BUILD", zone=1)
        assert set(out["payload"]) == {"intro", "success", "retry", "idle"}
        assert all(isinstance(out["payload"][k], str) and out["payload"][k].strip()
                   for k in out["payload"])
        assert out["source"] in ("llm", "scripted")


@pytest.mark.parametrize("model", LIVE_MODELS)
async def test_live_hint_is_short_and_childlike(model):
    llm = _client(model)
    out = await run_hint(llm, question=QUESTION, level=2, answer=ANSWER,
                         scripted="Count up from what you have!")
    assert len(out["text"].split()) <= 40
