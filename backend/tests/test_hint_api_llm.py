import re


def _question(client):
    client.get("/api/profile")
    client.post("/api/quests/q01_welcome/accept")
    return client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()


def _install_fake_llm(client, **kwargs):
    from app.ai.llm_client import FakeLLM
    client.app.state.llm = FakeLLM(**kwargs)


def test_llm_hint_used_when_available_and_clean(client):
    _install_fake_llm(client, reply="Count up from what you already have, one step at a time!")
    q = _question(client)
    r = client.post("/api/hint", json={"question_id": q["question_id"], "level": 2})
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "llm"
    assert len(body["text"]) > 0


def test_falls_back_to_scripted_on_timeout(client):
    _install_fake_llm(client, raise_timeout=True)
    q = _question(client)
    r = client.post("/api/hint", json={"question_id": q["question_id"], "level": 1})
    assert r.json()["source"] == "scripted"


def test_no_llm_configured_uses_scripted(client):
    if hasattr(client.app.state, "llm"):
        delattr(client.app.state, "llm")
    q = _question(client)
    r = client.post("/api/hint", json={"question_id": q["question_id"], "level": 1})
    assert r.json()["source"] == "scripted"


def test_llm_hint_never_leaks_answer_at_low_levels(client):
    from app.models import IssuedQuestion
    q = _question(client)
    with client.app.state.session_factory() as s:
        answer = s.get(IssuedQuestion, q["question_id"]).answer
    _install_fake_llm(client, reply=f"You need {answer} more!")
    r = client.post("/api/hint", json={"question_id": q["question_id"], "level": 1})
    body = r.json()
    assert body["source"] == "scripted"
    numbers = [int(n) for n in re.findall(r"\d+", body["text"])]
    assert answer not in numbers
