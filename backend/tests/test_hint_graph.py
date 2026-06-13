from app.ai.hint_graph import run_hint
from app.ai.llm_client import FakeLLM

QUESTION = {"op": "+", "presentation": "missing_b", "given": {"a": 9, "c": 10}}


async def test_llm_hint_used_when_clean():
    llm = FakeLLM(reply="Count up from what you have until you reach the goal!")
    out = await run_hint(llm, question=QUESTION, level=2, answer=1, scripted="SCRIPTED")
    assert out["source"] == "llm"
    assert "count up" in out["text"].lower()


async def test_fallback_on_timeout():
    llm = FakeLLM(raise_timeout=True)
    out = await run_hint(llm, question=QUESTION, level=1, answer=1, scripted="SCRIPTED")
    assert out == {"text": "SCRIPTED", "source": "scripted", "level": 1}


async def test_fallback_on_answer_leak():
    llm = FakeLLM(reply="You need 1 more!")
    out = await run_hint(llm, question=QUESTION, level=1, answer=1, scripted="SCRIPTED")
    assert out["source"] == "scripted"


async def test_fallback_on_error():
    llm = FakeLLM(raise_error=True)
    out = await run_hint(llm, question=QUESTION, level=2, answer=1, scripted="SCRIPTED")
    assert out["source"] == "scripted"
