import json

from app.ai.flavor_graph import run_flavor, DEFAULT_FLAVOR
from app.ai.llm_client import FakeLLM


async def test_parses_valid_json_reply():
    reply = json.dumps({"intro": "Hi!", "success": "Yay!", "retry": "Try again!", "idle": "La la la"})
    llm = FakeLLM(reply=reply)
    out = await run_flavor(llm, npc_name="Granny Fig", template="BUILD", zone=1)
    assert out["source"] == "llm"
    assert out["payload"]["intro"] == "Hi!"
    assert set(out["payload"]) == {"intro", "success", "retry", "idle"}


async def test_parses_json_wrapped_in_markdown_fences():
    inner = {"intro": "Hi!", "success": "Yay!", "retry": "Again!", "idle": "Hum."}
    reply = "```json\n" + json.dumps(inner) + "\n```"
    llm = FakeLLM(reply=reply)
    out = await run_flavor(llm, npc_name="Tomo", template="TRADE", zone=1)
    assert out["source"] == "llm"
    assert out["payload"]["success"] == "Yay!"


async def test_parses_json_with_leading_prose():
    inner = {"intro": "Hi!", "success": "Yay!", "retry": "Again!", "idle": "Hum."}
    reply = "Sure! Here is the JSON:\n" + json.dumps(inner)
    llm = FakeLLM(reply=reply)
    out = await run_flavor(llm, npc_name="Tomo", template="TRADE", zone=1)
    assert out["source"] == "llm"
    assert set(out["payload"]) == {"intro", "success", "retry", "idle"}


async def test_default_on_bad_json():
    llm = FakeLLM(reply="not json at all")
    out = await run_flavor(llm, npc_name="Tomo", template="TRADE", zone=1)
    assert out["source"] == "scripted"
    assert set(out["payload"]) == {"intro", "success", "retry", "idle"}


async def test_default_on_missing_fields():
    llm = FakeLLM(reply='{"intro": "hi"}')
    out = await run_flavor(llm, npc_name="Tomo", template="TRADE", zone=1)
    assert out["source"] == "scripted"


async def test_default_on_timeout():
    llm = FakeLLM(raise_timeout=True)
    out = await run_flavor(llm, npc_name="Otto", template="REPAIR", zone=1)
    assert out["source"] == "scripted"
    assert out["payload"] == DEFAULT_FLAVOR
