import re


def _start_and_get_question(client):
    client.get("/api/profile")
    client.post("/api/quests/q01_welcome/accept")
    return client.get("/api/challenge/next",
                      params={"quest_id": "q01_welcome"}).json()


def _answer_of(client, question_id):
    from app.models import IssuedQuestion
    Session = client.app.state.session_factory
    with Session() as s:
        return s.get(IssuedQuestion, question_id).answer


def test_hint_levels_return_text(client):
    q = _start_and_get_question(client)
    for level in (1, 2, 3):
        r = client.post("/api/hint", json={"question_id": q["question_id"],
                                           "level": level})
        assert r.status_code == 200
        assert len(r.json()["text"]) > 0


def test_levels_1_and_2_never_contain_answer(client):
    q = _start_and_get_question(client)
    answer = _answer_of(client, q["question_id"])
    for level in (1, 2):
        text = client.post("/api/hint", json={"question_id": q["question_id"],
                                              "level": level}).json()["text"]
        numbers = [int(n) for n in re.findall(r"\d+", text)]
        assert answer not in numbers


def test_level_3_walks_through(client):
    q = _start_and_get_question(client)
    text = client.post("/api/hint", json={"question_id": q["question_id"],
                                          "level": 3}).json()["text"]
    answer = _answer_of(client, q["question_id"])
    assert str(answer) in text


def test_invalid_level_rejected(client):
    q = _start_and_get_question(client)
    r = client.post("/api/hint", json={"question_id": q["question_id"], "level": 4})
    assert r.status_code == 422
