import uuid


def _start(client, quest_id="q01_welcome"):
    client.get("/api/profile")
    client.post(f"/api/quests/{quest_id}/accept")


def _attempt(client, question, answer, ms=3000, hints=0):
    return client.post("/api/attempt", json={
        "client_attempt_id": str(uuid.uuid4()),
        "question_id": question["question_id"],
        "answer": answer, "response_ms": ms, "hints_used": hints})


def _solve(question):
    g = question["given"]
    if question["presentation"] == "result":
        return g["a"] + g["b"] if question["op"] == "+" else g["a"] - g["b"]
    return g["c"] - g["a"] if question["op"] == "+" else g["a"] - g["c"]


def test_next_question_has_no_answer_field(client):
    _start(client)
    r = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"})
    assert r.status_code == 200
    q = r.json()
    assert "answer" not in q
    assert q["presentation"] == "missing_b"
    assert q["concept_id"] == "add_within_10"


def test_resume_returns_same_question(client):
    _start(client)
    q1 = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    q2 = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    assert q1["question_id"] == q2["question_id"]
    assert q1["given"] == q2["given"]


def test_correct_attempt_updates_progress_and_mastery(client):
    _start(client)
    q = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    r = _attempt(client, q, _solve(q))
    assert r.status_code == 200
    body = r.json()
    assert body["correct"] is True
    assert body["quest_correct_count"] == 1
    assert body["mastery"]["score"] > 40


def test_wrong_attempt_no_progress(client):
    _start(client)
    q = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    r = _attempt(client, q, _solve(q) + 1)
    assert r.json()["correct"] is False
    assert r.json()["quest_correct_count"] == 0


def test_attempt_is_idempotent(client):
    _start(client)
    q = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    payload = {"client_attempt_id": "fixed-id", "question_id": q["question_id"],
               "answer": _solve(q), "response_ms": 3000, "hints_used": 0}
    r1 = client.post("/api/attempt", json=payload)
    r2 = client.post("/api/attempt", json=payload)
    assert r1.json() == r2.json()
    assert r2.json()["quest_correct_count"] == 1


def test_answered_question_not_reissued(client):
    _start(client)
    q1 = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    _attempt(client, q1, _solve(q1))
    q2 = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    assert q2["question_id"] != q1["question_id"]


def test_promotion_advances_track(client):
    _start(client)
    for _ in range(5):
        q = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
        body = _attempt(client, q, _solve(q)).json()
    assert body["mastery"]["promoted"] is True or body["mastery"]["score"] >= 70


def test_challenge_on_inactive_quest_rejected(client):
    client.get("/api/profile")
    r = client.get("/api/challenge/next", params={"quest_id": "q05_bridge"})
    assert r.status_code == 400
