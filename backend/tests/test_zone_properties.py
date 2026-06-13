"""
Property-based tests for zone initialization and boot payload.

Feature: zone-progression-v2
Validates: Requirements 5.1, 5.5, 6.1, 6.3
"""

import hypothesis.strategies as st
from hypothesis import HealthCheck, given, settings

from app.schemas import ZONE_NAMES

# All tests use the function-scoped `client` fixture which creates a fresh
# hermetic DB. Because our properties verify read-only invariants on a fixed
# profile (the server auto-creates one), it is safe to suppress the
# function_scoped_fixture health check — the fixture doesn't need to reset
# between generated inputs.
PBT_SETTINGS = settings(
    max_examples=100,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)


# ---------------------------------------------------------------------------
# Feature: zone-progression-v2, Property 9: New Profile Zone Initialization
# For any new profile, zone 1 status is "active" and all others are "locked".
# Validates: Requirements 5.1, 5.5
# ---------------------------------------------------------------------------


@given(call_count=st.integers(min_value=1, max_value=5))
@PBT_SETTINGS
def test_new_profile_zone_initialization(client, call_count):
    """
    Property 9: New Profile Zone Initialization

    For any new profile, zone 1 status is "active" and all others are "locked".
    The boot endpoint is idempotent, so calling it multiple times should always
    return the same zone initialization state for a fresh profile.
    """
    for _ in range(call_count):
        r = client.get("/api/profile")
        assert r.status_code == 200
        zones = r.json()["zones"]

        zone_map = {z["zone"]: z["status"] for z in zones}
        assert zone_map[1] == "active", "Zone 1 must be active for a new profile"
        for zone_num in range(2, len(ZONE_NAMES) + 1):
            assert zone_map[zone_num] == "locked", (
                f"Zone {zone_num} must be locked for a new profile"
            )


# ---------------------------------------------------------------------------
# Feature: zone-progression-v2, Property 12: Boot Payload Zone Data Completeness
# Payload contains exactly one entry per zone with all required fields.
# Validates: Requirements 6.1
# ---------------------------------------------------------------------------


@given(call_count=st.integers(min_value=1, max_value=3))
@PBT_SETTINGS
def test_boot_payload_zone_data_completeness(client, call_count):
    """
    Property 12: Boot Payload Zone Data Completeness

    For any profile state, the boot payload should contain exactly one zone entry
    per defined zone, and each entry should include zone number, name, status,
    and quest count fields.
    """
    for _ in range(call_count):
        r = client.get("/api/profile")
        assert r.status_code == 200
        zones = r.json()["zones"]

        # Exactly one entry per defined zone
        assert len(zones) == len(ZONE_NAMES), (
            f"Expected {len(ZONE_NAMES)} zone entries, got {len(zones)}"
        )

        zone_numbers = [z["zone"] for z in zones]
        assert sorted(zone_numbers) == sorted(ZONE_NAMES.keys()), (
            "Zone entries must cover exactly all defined zones"
        )

        # Each entry has all required fields with correct types
        for z in zones:
            assert "zone" in z, "Zone entry missing 'zone' field"
            assert "name" in z, "Zone entry missing 'name' field"
            assert "status" in z, "Zone entry missing 'status' field"
            assert "quest_count" in z, "Zone entry missing 'quest_count' field"

            assert isinstance(z["zone"], int), "'zone' must be an integer"
            assert isinstance(z["name"], str), "'name' must be a string"
            assert isinstance(z["status"], str), "'status' must be a string"
            assert isinstance(z["quest_count"], int), "'quest_count' must be an integer"

            # Name matches the zone mapping
            assert z["name"] == ZONE_NAMES[z["zone"]], (
                f"Zone {z['zone']} name should be '{ZONE_NAMES[z['zone']]}', got '{z['name']}'"
            )

            # Quest count is non-negative
            assert z["quest_count"] >= 0, "quest_count must be non-negative"


# ---------------------------------------------------------------------------
# Feature: zone-progression-v2, Property 14: Boot Payload Zone-Quest Consistency
# If a zone is "complete" then all its quests are "complete".
# Validates: Requirements 6.3
# ---------------------------------------------------------------------------


@given(zone_to_check=st.sampled_from([1, 2, 3]))
@PBT_SETTINGS
def test_boot_payload_zone_quest_consistency(client, zone_to_check):
    """
    Property 14: Boot Payload Zone-Quest Consistency

    For any boot payload, if a zone has status "complete" then every quest
    belonging to that zone must have status "complete".

    We verify this invariant on the returned payload — whatever zone states
    the server returns, any "complete" zone must have all its quests complete.
    """
    r = client.get("/api/profile")
    assert r.status_code == 200
    body = r.json()
    zones = body["zones"]
    quests = body["quests"]

    for z in zones:
        if z["status"] == "complete":
            zone_quests = [q for q in quests if q["zone"] == z["zone"]]
            for q in zone_quests:
                assert q["status"] == "complete", (
                    f"Zone {z['zone']} is 'complete' but quest '{q['quest_id']}' "
                    f"has status '{q['status']}' — expected 'complete'"
                )


# ---------------------------------------------------------------------------
# Feature: zone-progression-v2, Property 15: Zone State Value Constraint
# Status is always one of "locked", "active", "complete".
# Validates: Requirements 5.1
# ---------------------------------------------------------------------------

VALID_STATUSES = {"locked", "active", "complete"}


@given(call_count=st.integers(min_value=1, max_value=3))
@PBT_SETTINGS
def test_zone_state_value_constraint(client, call_count):
    """
    Property 15: Zone State Value Constraint

    For any ZoneState record, the status field should be one of exactly
    three values: "locked", "active", or "complete".
    """
    for _ in range(call_count):
        r = client.get("/api/profile")
        assert r.status_code == 200
        zones = r.json()["zones"]

        for z in zones:
            assert z["status"] in VALID_STATUSES, (
                f"Zone {z['zone']} has invalid status '{z['status']}'. "
                f"Must be one of {VALID_STATUSES}"
            )
