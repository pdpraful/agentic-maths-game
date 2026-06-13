from fastapi import APIRouter, HTTPException, Request

from app.models import (CollectionEntry, CompanionState, Mastery,
                        OwnedCosmetic, Quest, QuestState, ZoneState, utcnow)
from app.routers.profile import get_or_create_profile

router = APIRouter(prefix="/api/quests")

GLOW_AT = 2
RADIANT_AT = 4
MASTERED = 70


def _evolution_stage(session, profile_id: int) -> int:
    mastered = (session.query(Mastery)
                .filter(Mastery.profile_id == profile_id, Mastery.score >= MASTERED)
                .count())
    if mastered >= RADIANT_AT:
        return 3
    if mastered >= GLOW_AT:
        return 2
    return 1


@router.post("/{quest_id}/accept")
def accept(quest_id: str, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        qs = s.get(QuestState, (p.id, quest_id))
        if qs is None:
            raise HTTPException(404, "unknown quest")

        # Guard: reject if quest's zone is locked
        quest = s.get(Quest, quest_id)
        zone_state = s.get(ZoneState, (p.id, quest.zone))
        if zone_state and zone_state.status == "locked":
            raise HTTPException(403, "zone is locked")

        if qs.status != "available":
            raise HTTPException(400, f"quest is {qs.status}, not available")
        qs.status = "active"
        s.commit()
        return {"quest_id": quest_id, "status": "active"}


@router.post("/{quest_id}/complete")
def complete(quest_id: str, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        qs = s.get(QuestState, (p.id, quest_id))
        quest = s.get(Quest, quest_id)
        if qs is None or quest is None:
            raise HTTPException(404, "unknown quest")
        if qs.status != "active":
            raise HTTPException(400, f"quest is {qs.status}, not active")
        if qs.correct_count < quest.challenge_count:
            raise HTTPException(
                400, f"need {quest.challenge_count} correct, have {qs.correct_count}")

        qs.status = "complete"
        qs.completed_at = utcnow()
        reward = quest.reward
        p.crystals += reward.get("crystals", 0)
        if reward.get("cosmetic_id"):
            if not s.get(OwnedCosmetic, (p.id, reward["cosmetic_id"])):
                s.add(OwnedCosmetic(profile_id=p.id,
                                    item_id=reward["cosmetic_id"], equipped=False))
        if reward.get("collection_key"):
            if not s.get(CollectionEntry, (p.id, reward["collection_key"])):
                s.add(CollectionEntry(profile_id=p.id,
                                      item_key=reward["collection_key"]))

        unlocked = []
        nxt = (s.query(Quest).filter(Quest.order == quest.order + 1).first())
        if nxt:
            nqs = s.get(QuestState, (p.id, nxt.id))
            if nqs and nqs.status == "locked":
                nqs.status = "available"
                unlocked.append(nxt.id)

        cs = s.get(CompanionState, (p.id, "numeri"))
        new_stage = _evolution_stage(s, p.id)
        evolved = new_stage > cs.stage
        cs.stage = max(cs.stage, new_stage)

        s.commit()
        return {"quest_id": quest_id, "status": "complete", "reward": reward,
                "unlocked": unlocked, "crystals": p.crystals,
                "companion": {"id": "numeri", "stage": cs.stage, "evolved": evolved}}
