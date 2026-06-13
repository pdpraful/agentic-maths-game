import json


def _install_fake_llm(client, reply):
    from app.ai.llm_client import FakeLLM
    client.app.state.llm = FakeLLM(reply=reply)


GOOD = json.dumps({"intro": "Hi!", "success": "Yay!", "retry": "Again!", "idle": "Hum."})


def test_pregenerate_fills_all_quests(client):
    client.get("/api/profile")
    _install_fake_llm(client, GOOD)
    r = client.post("/api/pregenerate", json={})
    assert r.status_code == 200
    assert r.json()["generated"] == 12
    r2 = client.post("/api/pregenerate", json={})
    assert r2.json()["generated"] == 0
    assert r2.json()["skipped"] == 12


def test_pregenerate_force_regenerates(client):
    client.get("/api/profile")
    _install_fake_llm(client, GOOD)
    client.post("/api/pregenerate", json={})
    r = client.post("/api/pregenerate", json={"force": True})
    assert r.json()["generated"] == 12


def test_pregenerate_specific_quests(client):
    client.get("/api/profile")
    _install_fake_llm(client, GOOD)
    r = client.post("/api/pregenerate", json={"quest_ids": ["q01_welcome", "q02_harvest"]})
    assert r.json()["generated"] == 2


def test_pregenerate_without_llm_writes_defaults(client):
    client.get("/api/profile")
    if hasattr(client.app.state, "llm"):
        delattr(client.app.state, "llm")
    r = client.post("/api/pregenerate", json={"quest_ids": ["q01_welcome"]})
    assert r.json()["generated"] == 1
    from app.models import StoryFlavor
    with client.app.state.session_factory() as s:
        sf = s.get(StoryFlavor, "q01_welcome")
        assert sf is not None
        assert set(sf.payload) == {"intro", "success", "retry", "idle"}
        assert sf.model == "scripted"


def test_boot_payload_has_flavor_key(client):
    boot = client.get("/api/profile").json()
    assert "flavor" in boot
    # flavor contains _npcs from flavor_npcs.json even before pregenerate
    assert "_npcs" in boot["flavor"]
    assert "zone1_farmer" in boot["flavor"]["_npcs"]
    # No quest-level flavor entries yet (those come from pregenerate)
    quest_keys = [k for k in boot["flavor"] if k != "_npcs"]
    assert quest_keys == []


def test_boot_payload_includes_generated_flavor(client):
    client.get("/api/profile")
    _install_fake_llm(client, GOOD)
    client.post("/api/pregenerate", json={"quest_ids": ["q01_welcome"]})
    boot = client.get("/api/profile").json()
    assert boot["flavor"]["q01_welcome"]["intro"] == "Hi!"
