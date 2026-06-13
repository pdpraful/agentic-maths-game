def _crystals(client, amount):
    """Test helper: grant crystals directly via the app's session factory."""
    from app.models import Profile
    Session = client.app.state.session_factory
    with Session() as s:
        p = s.query(Profile).first()
        p.crystals = amount
        s.commit()


def test_equip_owned_item_swaps_slot(client):
    client.get("/api/profile")
    r = client.put("/api/avatar/equip", json={"item_id": "outfit_default"})
    assert r.status_code == 200
    assert r.json()["equipped"]["outfit"] == "outfit_default"


def test_equip_unowned_item_rejected(client):
    client.get("/api/profile")
    r = client.put("/api/avatar/equip", json={"item_id": "outfit_star"})
    assert r.status_code == 400


def test_buy_shop_item_spends_crystals_and_owns(client):
    client.get("/api/profile")
    _crystals(client, 25)
    r = client.post("/api/avatar/buy", json={"item_id": "outfit_star"})
    assert r.status_code == 200
    assert r.json()["crystals"] == 5
    r = client.put("/api/avatar/equip", json={"item_id": "outfit_star"})
    assert r.status_code == 200


def test_buy_without_enough_crystals_rejected(client):
    client.get("/api/profile")
    r = client.post("/api/avatar/buy", json={"item_id": "outfit_star"})
    assert r.status_code == 400
    assert "crystals" in r.json()["detail"]


def test_buy_quest_only_item_rejected(client):
    client.get("/api/profile")
    _crystals(client, 100)
    r = client.post("/api/avatar/buy", json={"item_id": "crown_crystal"})
    assert r.status_code == 400
