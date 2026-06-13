def _force_quest(client, quest_id, status="active", correct=99):
    from app.models import Profile, QuestState
    Session = client.app.state.session_factory
    with Session() as s:
        p = s.query(Profile).first()
        qs = s.get(QuestState, (p.id, quest_id))
        qs.status = status
        qs.correct_count = correct
        s.commit()


def _set_mastery(client, concept_scores: dict):
    from app.models import Mastery, Profile
    Session = client.app.state.session_factory
    with Session() as s:
        p = s.query(Profile).first()
        for cid, score in concept_scores.items():
            s.merge(Mastery(profile_id=p.id, concept_id=cid, score=score,
                            attempts=10, recent=[True] * 5))
        s.commit()


def test_accept_available_quest(client):
    client.get("/api/profile")
    r = client.post("/api/quests/q01_welcome/accept")
    assert r.status_code == 200
    assert r.json()["status"] == "active"


def test_accept_locked_quest_rejected(client):
    client.get("/api/profile")
    r = client.post("/api/quests/q05_bridge/accept")
    assert r.status_code == 403
    assert r.json()["detail"] == "zone is locked"


def test_complete_grants_rewards_and_unlocks_next(client):
    client.get("/api/profile")
    client.post("/api/quests/q01_welcome/accept")
    _force_quest(client, "q01_welcome")
    r = client.post("/api/quests/q01_welcome/complete")
    assert r.status_code == 200
    body = r.json()
    assert body["reward"]["crystals"] == 5
    assert body["unlocked"] == ["q02_harvest"]
    boot = client.get("/api/profile").json()
    assert boot["profile"]["crystals"] == 5
    states = {q["quest_id"]: q["status"] for q in boot["quests"]}
    assert states["q01_welcome"] == "complete"
    assert states["q02_harvest"] == "available"


def test_complete_requires_enough_correct(client):
    client.get("/api/profile")
    client.post("/api/quests/q01_welcome/accept")
    _force_quest(client, "q01_welcome", correct=1)
    r = client.post("/api/quests/q01_welcome/complete")
    assert r.status_code == 400


def test_cosmetic_and_collection_rewards(client):
    client.get("/api/profile")
    for qid in ["q01_welcome", "q02_harvest", "q03_seed_shop", "q04_fence"]:
        _force_quest(client, qid, status="active")
        client.post(f"/api/quests/{qid}/complete")
    boot = client.get("/api/profile").json()
    assert "meadow_page" in boot["collection"]
    assert any(c["item_id"] == "outfit_meadow" for c in boot["cosmetics"])


def test_evolution_on_mastery_milestones(client):
    client.get("/api/profile")
    _set_mastery(client, {"add_within_10": 75, "add_within_20": 80})
    _force_quest(client, "q01_welcome", status="active")
    r = client.post("/api/quests/q01_welcome/complete")
    assert r.json()["companion"]["stage"] == 2
