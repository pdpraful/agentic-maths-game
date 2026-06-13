def test_boot_creates_default_profile(client):
    r = client.get("/api/profile")
    assert r.status_code == 200
    body = r.json()
    assert body["profile"]["name"] == "Hero"
    assert body["profile"]["crystals"] == 0
    assert body["companions"][0]["id"] == "numeri"
    assert body["companions"][0]["stage"] == 1
    states = {q["quest_id"]: q["status"] for q in body["quests"]}
    assert states["q01_welcome"] == "available"
    assert states["q02_harvest"] == "locked"
    assert len(states) == 12
    equipped = [c for c in body["cosmetics"] if c["equipped"]]
    assert {c["item_id"] for c in equipped} == {"outfit_default", "hair_default"}


def test_boot_is_idempotent(client):
    a = client.get("/api/profile").json()
    b = client.get("/api/profile").json()
    assert a["profile"]["id"] == b["profile"]["id"]


def test_boot_includes_zone_data(client):
    r = client.get("/api/profile")
    assert r.status_code == 200
    body = r.json()
    zones = body["zones"]
    assert len(zones) == 3
    # Check zone 1 is active
    z1 = next(z for z in zones if z["zone"] == 1)
    assert z1["name"] == "Sunny Meadow"
    assert z1["status"] == "active"
    assert z1["quest_count"] >= 0
    # Check zones 2-3 are locked
    z2 = next(z for z in zones if z["zone"] == 2)
    assert z2["name"] == "River Crossing"
    assert z2["status"] == "locked"
    z3 = next(z for z in zones if z["zone"] == 3)
    assert z3["name"] == "Crystal Cave"
    assert z3["status"] == "locked"
