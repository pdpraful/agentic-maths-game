import pytest
from app.ai.llm_client import FakeLLM, LLMTimeout, OpenRouterClient


async def test_fake_llm_returns_scripted_reply():
    llm = FakeLLM(reply="count up from what you have")
    out = await llm.complete(system="s", user="u", max_tokens=50)
    assert out == "count up from what you have"


async def test_fake_llm_can_simulate_timeout():
    llm = FakeLLM(raise_timeout=True)
    with pytest.raises(LLMTimeout):
        await llm.complete(system="s", user="u", max_tokens=50)


async def test_openrouter_client_posts_chat_completion(monkeypatch):
    captured = {}

    class FakeResponse:
        status_code = 200
        def json(self):
            return {"choices": [{"message": {"content": "hi there"}}]}
        def raise_for_status(self): ...

    class FakeAsyncClient:
        def __init__(self, *a, **k): ...
        async def __aenter__(self): return self
        async def __aexit__(self, *a): ...
        async def post(self, url, json, headers):
            captured["url"] = url
            captured["json"] = json
            captured["headers"] = headers
            return FakeResponse()

    monkeypatch.setattr("app.ai.llm_client.httpx.AsyncClient", FakeAsyncClient)
    client = OpenRouterClient(api_key="sk-test", model="x/y", timeout_s=4)
    out = await client.complete(system="S", user="U", max_tokens=40)
    assert out == "hi there"
    assert captured["json"]["model"] == "x/y"
    assert captured["headers"]["Authorization"] == "Bearer sk-test"
