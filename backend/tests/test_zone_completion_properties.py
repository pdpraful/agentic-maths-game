"""
Property-based tests for zone completion and quest guard.

Feature: zone-progression-v2
Validates: Requirements 5.3, 5.4
"""

import hypothesis.strategies as st
from hypothesis import HealthCheck, given, settings

from app.schemas import ZONE_NAMES

PBT_SETTINGS = settings(
    max_examples=100,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)

# Zone 1 quests: q01_welcome, q02_harvest, q03_seed_shop, q04_fence
# Zone 2 quests: q05_bridge, q06_ferry, q07_otters, q08_waterfall
# Zone 3 quests: q09_lanterns, q10_bats, q11_gem_cart, q12_finale

ZONE_QUESTS = {
    1: ["q01_welcome", "q02_harvest", "q03_seed_shop", "q04_fence"],
    2: ["q05_bridge", "q06_ferry", "q07_otters", "q08_waterfall"],
    3: ["q09_lanterns", "q10_bats", "q11_gem_cart", "q12_finale"],
}


def _complete_all_zone_quests(client, zone: int) -> None:
    """
    Helper: directly manipulate quest states via the underlying DB to mark
    all quests in the given zone as 'complete'. This simulates a player
    having completed all challenges in the zone.
    """
    from app.main import create_app  # noqa: avoid circular at module level

    app = client.app
    Session = app.state.session_factory
    with Session() as s:
        from app.models import QuestState
        from app.routers.profile import get_or_create_profile

        p = get_or_create_profile(s)
        for quest_id in ZONE_QUESTS[zone]:
            qs = s.get(QuestState, (p.id, quest_id))
            if qs:
                qs.status = "complete"
        s.commit()


def _set_zone_active(client, zone: int) -> None:
    """
    Helper: set a zone's status to 'active' so quests can be accepted.
    Also ensures all prior zones are 'complete'.
    """
    app = client.app
    Session = app.state.session_factory
    with Session() as s:
        from app.models import ZoneState
        from app.routers.profile import get_or_create_profile

        p = get_or_create_profile(s)
        for z in range(1, zone):
            zs = s.get(ZoneState, (p.id, z))
            if zs:
                zs.status = "complete"
        zs = s.get(ZoneState, (p.id, zone))
        if zs:
            zs.status = "active"
        s.commit()


# ---------------------------------------------------------------------------
# Feature: zone-progression-v2, Property 10: Zone Completion Cascades Unlock
# When all quests in zone N are complete, zone N becomes "complete" and zone
# N+1 becomes "active".
# Validates: Requirements 5.3
# ---------------------------------------------------------------------------


@given(zone_n=st.sampled_from([1, 2]))
@PBT_SETTINGS
def test_zone_completion_cascades_unlock(client, zone_n):
    """
    Property 10: Zone Completion Cascades Unlock

    For any profile where all quests in zone N have status "complete",
    after zone completion evaluation: zone N should have status "complete"
    and zone N+1 should have status "active".

    **Validates: Requirements 5.3**
    """
    # Ensure zone N is active (and prior zones are complete if needed)
    _set_zone_active(client, zone_n)

    # Mark all quests in zone N as complete
    _complete_all_zone_quests(client, zone_n)

    # Call the zone completion check endpoint
    r = client.post("/api/zones/check-completion")
    assert r.status_code == 200

    body = r.json()
    zone_map = {z["zone"]: z["status"] for z in body["zones"]}

    # Zone N should now be "complete"
    assert zone_map[zone_n] == "complete", (
        f"Zone {zone_n} should be 'complete' after all quests done, "
        f"got '{zone_map[zone_n]}'"
    )

    # Zone N+1 should now be "active"
    assert zone_map[zone_n + 1] == "active", (
        f"Zone {zone_n + 1} should be 'active' after zone {zone_n} completed, "
        f"got '{zone_map[zone_n + 1]}'"
    )

    # Verify zone_completed field
    assert body["zone_completed"] == zone_n, (
        f"Expected zone_completed={zone_n}, got {body['zone_completed']}"
    )


# ---------------------------------------------------------------------------
# Feature: zone-progression-v2, Property 11: Locked Zone Quest Rejection
# Accepting a quest in a locked zone is rejected with HTTP 403.
# Validates: Requirements 5.4
# ---------------------------------------------------------------------------


@given(locked_zone=st.sampled_from([2, 3]))
@PBT_SETTINGS
def test_locked_zone_quest_rejection(client, locked_zone):
    """
    Property 11: Locked Zone Quest Rejection

    For any quest belonging to a zone with status "locked", attempting to
    accept that quest should be rejected with an error (HTTP 403).

    **Validates: Requirements 5.4**
    """
    # Ensure the profile exists (boot creates it with zone 1 active,
    # zones 2 & 3 locked)
    boot = client.get("/api/profile")
    assert boot.status_code == 200

    # Verify the target zone is indeed locked
    zones = boot.json()["zones"]
    zone_map = {z["zone"]: z["status"] for z in zones}
    assert zone_map[locked_zone] == "locked", (
        f"Expected zone {locked_zone} to be 'locked', got '{zone_map[locked_zone]}'"
    )

    # Try to accept a quest from the locked zone
    quest_id = ZONE_QUESTS[locked_zone][0]
    r = client.post(f"/api/quests/{quest_id}/accept")

    # Should be rejected with 403
    assert r.status_code == 403, (
        f"Expected HTTP 403 for quest in locked zone {locked_zone}, "
        f"got {r.status_code}"
    )
    assert "locked" in r.json()["detail"].lower(), (
        f"Error message should mention 'locked', got: {r.json()['detail']}"
    )
