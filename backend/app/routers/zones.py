from fastapi import APIRouter, Request

from app.models import Quest, QuestState, ZoneState
from app.routers.profile import get_or_create_profile
from app.schemas import ZONE_NAMES

router = APIRouter(prefix="/api/zones")


@router.post("/check-completion")
def check_zone_completion(request: Request) -> dict:
    """
    Checks if the active zone is now complete (all quests done).
    If so, marks it complete and unlocks the next zone.
    Returns: { "zones": [...], "zone_completed": int | null }
    """
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        zone_completed = None

        # Find the active zone
        active_zone = (
            s.query(ZoneState)
            .filter_by(profile_id=p.id, status="active")
            .first()
        )

        if active_zone:
            # Get all quests for this zone
            zone_quests = s.query(Quest).filter_by(zone=active_zone.zone).all()
            quest_ids = [q.id for q in zone_quests]

            if quest_ids:
                # Check if all quests in the zone are complete
                quest_states = (
                    s.query(QuestState)
                    .filter(
                        QuestState.profile_id == p.id,
                        QuestState.quest_id.in_(quest_ids),
                    )
                    .all()
                )
                all_complete = (
                    len(quest_states) == len(quest_ids)
                    and all(qs.status == "complete" for qs in quest_states)
                )

                if all_complete:
                    # Mark current zone as complete
                    active_zone.status = "complete"
                    zone_completed = active_zone.zone

                    # Unlock the next zone (if exists)
                    next_zone = s.get(ZoneState, (p.id, active_zone.zone + 1))
                    if next_zone and next_zone.status == "locked":
                        next_zone.status = "active"

                    s.commit()

        # Build the zones response
        zones = []
        for zs in (
            s.query(ZoneState)
            .filter_by(profile_id=p.id)
            .order_by(ZoneState.zone)
            .all()
        ):
            quest_count = s.query(Quest).filter_by(zone=zs.zone).count()
            zones.append({
                "zone": zs.zone,
                "name": ZONE_NAMES.get(zs.zone, f"Zone {zs.zone}"),
                "status": zs.status,
                "quest_count": quest_count,
            })

        return {"zones": zones, "zone_completed": zone_completed}
