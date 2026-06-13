from app.ai.story_graph import run_story
from app.ai.llm_client import FakeLLM


async def test_llm_story_used_when_valid():
    llm = FakeLLM(reply="Hey hero, Professor Zap is waiting for you! Let's go!")
    out = await run_story(
        llm, event_type="quest_start", npc_name="Professor Zap", scripted="SCRIPTED"
    )
    assert out["source"] == "llm"
    assert out["dialogue"] == "Hey hero, Professor Zap is waiting for you! Let's go!"


async def test_fallback_on_timeout():
    llm = FakeLLM(raise_timeout=True)
    out = await run_story(
        llm, event_type="quest_start", npc_name="Zap", scripted="SCRIPTED"
    )
    assert out == {"dialogue": "SCRIPTED", "source": "scripted"}


async def test_fallback_on_error():
    llm = FakeLLM(raise_error=True)
    out = await run_story(
        llm, event_type="promotion", concept_label="addition", scripted="Well done!"
    )
    assert out == {"dialogue": "Well done!", "source": "scripted"}


async def test_fallback_on_blocked_word():
    llm = FakeLLM(reply="I hate to say goodbye but you did great!")
    out = await run_story(
        llm,
        event_type="quest_complete",
        quest_outcome={"crystals": 3},
        scripted="Great job!",
    )
    assert out["source"] == "scripted"
    assert out["dialogue"] == "Great job!"


async def test_fallback_on_exceeds_word_limit():
    long_reply = " ".join(["word"] * 31)
    llm = FakeLLM(reply=long_reply)
    out = await run_story(
        llm, event_type="quest_start", npc_name="Zap", scripted="Hello!"
    )
    assert out["source"] == "scripted"
    assert out["dialogue"] == "Hello!"


async def test_quest_complete_with_outcome():
    llm = FakeLLM(reply="You earned five shiny crystals! Amazing work, hero!")
    out = await run_story(
        llm,
        event_type="quest_complete",
        quest_outcome={"crystals": 5},
        scripted="SCRIPTED",
    )
    assert out["source"] == "llm"
    assert "crystals" in out["dialogue"].lower()


async def test_promotion_event():
    llm = FakeLLM(reply="You mastered addition! Your brain is growing stronger!")
    out = await run_story(
        llm,
        event_type="promotion",
        concept_label="addition within 20",
        scripted="SCRIPTED",
    )
    assert out["source"] == "llm"
    assert "mastered" in out["dialogue"].lower()
