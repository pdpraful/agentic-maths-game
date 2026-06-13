from fastapi import APIRouter, HTTPException, Request

from app.models import (CollectionEntry, Companion, CompanionState,
                        CosmeticItem, OwnedCosmetic, Profile, Quest, QuestState,
                        StoryFlavor, ZoneState)
from app.schemas import BootPayload, BuyRequest, EquipRequest, ZONE_NAMES
from app.seeds import get_flavor_npcs

router = APIRouter(prefix="/api")

DEFAULT_COSMETICS = ["outfit_default", "hair_default"]


def get_or_create_profile(session) -> Profile:
    profile = session.query(Profile).first()
    if profile:
        return profile
    profile = Profile(name="Hero", crystals=0)
    session.add(profile)
    session.flush()
    for q in session.query(Quest).order_by(Quest.order).all():
        status = "available" if q.order == 1 else "locked"
        session.add(QuestState(profile_id=profile.id, quest_id=q.id, status=status))
    for item_id in DEFAULT_COSMETICS:
        session.add(OwnedCosmetic(profile_id=profile.id, item_id=item_id, equipped=True))
    for comp in session.query(Companion).filter_by(active=True).all():
        session.add(CompanionState(profile_id=profile.id, companion_id=comp.id, stage=1))
    # Initialize zone states: zone 1 active, zones 2-3 locked
    session.add(ZoneState(profile_id=profile.id, zone=1, status="active"))
    session.add(ZoneState(profile_id=profile.id, zone=2, status="locked"))
    session.add(ZoneState(profile_id=profile.id, zone=3, status="locked"))
    session.commit()
    return profile


@router.get("/profile", response_model=BootPayload)
def boot(request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        companions = [
            {"id": cs.companion_id,
             "name": s.get(Companion, cs.companion_id).name,
             "stage": cs.stage}
            for cs in s.query(CompanionState).filter_by(profile_id=p.id).all()
        ]
        quests = []
        for qs in s.query(QuestState).filter_by(profile_id=p.id).all():
            q = s.get(Quest, qs.quest_id)
            quests.append({"quest_id": q.id, "status": qs.status,
                           "correct_count": qs.correct_count, "zone": q.zone,
                           "npc_name": q.npc_name, "template": q.template,
                           "challenge_count": q.challenge_count})
        cosmetics = []
        for oc in s.query(OwnedCosmetic).filter_by(profile_id=p.id).all():
            item = s.get(CosmeticItem, oc.item_id)
            cosmetics.append({"item_id": item.id, "slot": item.slot,
                              "label": item.label, "equipped": oc.equipped})
        collection = [e.item_key for e in
                      s.query(CollectionEntry).filter_by(profile_id=p.id).all()]
        flavor = {sf.quest_id: sf.payload for sf in s.query(StoryFlavor).all()}
        flavor["_npcs"] = get_flavor_npcs()
        zones = []
        for zs in s.query(ZoneState).filter_by(profile_id=p.id).order_by(ZoneState.zone).all():
            quest_count = s.query(Quest).filter_by(zone=zs.zone).count()
            zones.append({"zone": zs.zone, "name": ZONE_NAMES.get(zs.zone, f"Zone {zs.zone}"),
                          "status": zs.status, "quest_count": quest_count})
        return {"profile": {"id": p.id, "name": p.name, "crystals": p.crystals},
                "companions": companions, "quests": quests,
                "cosmetics": cosmetics, "collection": collection,
                "flavor": flavor, "zones": zones}


@router.put("/avatar/equip")
def equip(req: EquipRequest, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        owned = s.get(OwnedCosmetic, (p.id, req.item_id))
        if owned is None:
            raise HTTPException(400, f"item not owned: {req.item_id}")
        item = s.get(CosmeticItem, req.item_id)
        for oc in s.query(OwnedCosmetic).filter_by(profile_id=p.id, equipped=True).all():
            if s.get(CosmeticItem, oc.item_id).slot == item.slot:
                oc.equipped = False
        owned.equipped = True
        s.commit()
        equipped = {s.get(CosmeticItem, oc.item_id).slot: oc.item_id
                    for oc in s.query(OwnedCosmetic)
                               .filter_by(profile_id=p.id, equipped=True).all()}
        return {"equipped": equipped}


@router.post("/avatar/buy")
def buy(req: BuyRequest, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        item = s.get(CosmeticItem, req.item_id)
        if item is None or item.source != "shop":
            raise HTTPException(400, "item not purchasable")
        if s.get(OwnedCosmetic, (p.id, req.item_id)):
            raise HTTPException(400, "already owned")
        if p.crystals < item.cost:
            raise HTTPException(400, "not enough crystals")
        p.crystals -= item.cost
        s.add(OwnedCosmetic(profile_id=p.id, item_id=item.id, equipped=False))
        s.commit()
        return {"crystals": p.crystals, "owned": item.id}
