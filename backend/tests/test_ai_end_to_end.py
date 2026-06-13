import json


def test_full_ai_flow_with_fake_llm(client):
    from app.ai.llm_client import FakeLLM
    client.app.state.llm = FakeLLM(reply=json.dumps(
        {"intro": "Help me!", "success": "Hooray!", "retry": "So close!", "idle": "Tum te tum."}))
    client.get("/api/profile")

    r = client.post("/api/pregenerate", json={"quest_ids": ["q01_welcome"]})
    assert r.json()["generated"] == 1

    boot = client.get("/api/profile").json()
    assert boot["flavor"]["q01_welcome"]["intro"] == "Help me!"

    client.app.state.llm = FakeLLM(reply="Count up from what you have, one step at a time!")
    client.post("/api/quests/q01_welcome/accept")
    q = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    h = client.post("/api/hint", json={"question_id": q["question_id"], "level": 2})
    assert h.json()["source"] == "llm"
