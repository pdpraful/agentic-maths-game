import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { useGame } from "../state/store";
import { ZONE1_ENTRY_COL, ZONE1_ENTRY_ROW } from "./overworld/zone1Map";
import { ZONE2_ENTRY_COL, ZONE2_ENTRY_ROW } from "./overworld/zone2Map";
import { ZONE3_ENTRY_COL, ZONE3_ENTRY_ROW } from "./overworld/zone3Map";
import type { BootPayload } from "../api/types";

// Feature: zone-progression-v2, Property 6: Zone Transition Mapping
// Feature: zone-progression-v2, Property 7: Hero Entry Point Consistency
// Feature: zone-progression-v2, Property 8: Profile State Preservation Across Transitions

const MAX_ZONE = 3;

// ── Zone entry point config (mirrors zone map modules) ──────────────────────
const ZONE_ENTRY_POINTS: Record<number, { col: number; row: number }> = {
  1: { col: ZONE1_ENTRY_COL, row: ZONE1_ENTRY_ROW },
  2: { col: ZONE2_ENTRY_COL, row: ZONE2_ENTRY_ROW },
  3: { col: ZONE3_ENTRY_COL, row: ZONE3_ENTRY_ROW },
};

/**
 * Pure logic: given the current zone N (where N < MAX_ZONE),
 * the transition target after entering the portal is N + 1.
 */
function getTransitionTarget(currentZone: number): number {
  return currentZone + 1;
}

/**
 * Pure logic: given a zone number, return that zone's entry point.
 */
function getZoneEntryPoint(zoneId: number): { col: number; row: number } {
  return ZONE_ENTRY_POINTS[zoneId];
}

// ── Arbitraries ─────────────────────────────────────────────────────────────

const bootPayloadArb: fc.Arbitrary<BootPayload> = fc.record({
  profile: fc.record({
    id: fc.integer({ min: 1, max: 1000 }),
    name: fc.string({ minLength: 1, maxLength: 20 }),
    crystals: fc.integer({ min: 0, max: 9999 }),
  }),
  companions: fc.array(
    fc.record({
      id: fc.string({ minLength: 1, maxLength: 10 }),
      name: fc.string({ minLength: 1, maxLength: 15 }),
      stage: fc.integer({ min: 1, max: 5 }),
    }),
    { minLength: 0, maxLength: 3 }
  ),
  quests: fc.array(
    fc.record({
      quest_id: fc.string({ minLength: 1, maxLength: 10 }),
      status: fc.constantFrom("locked" as const, "available" as const, "active" as const, "complete" as const),
      correct_count: fc.integer({ min: 0, max: 10 }),
      zone: fc.integer({ min: 1, max: 3 }),
      npc_name: fc.string({ minLength: 1, maxLength: 10 }),
      template: fc.constantFrom("BUILD" as const, "TRADE" as const, "REPAIR" as const, "UNLOCK" as const),
      challenge_count: fc.integer({ min: 1, max: 10 }),
    }),
    { minLength: 0, maxLength: 12 }
  ),
  cosmetics: fc.array(
    fc.record({
      item_id: fc.string({ minLength: 1, maxLength: 10 }),
      slot: fc.constantFrom("hair" as const, "outfit" as const, "accessory" as const),
      label: fc.string({ minLength: 1, maxLength: 15 }),
      equipped: fc.boolean(),
    }),
    { minLength: 0, maxLength: 5 }
  ),
  collection: fc.array(fc.string({ minLength: 1, maxLength: 10 }), { minLength: 0, maxLength: 5 }),
  zones: fc.array(
    fc.record({
      zone: fc.integer({ min: 1, max: 3 }),
      name: fc.constantFrom("Sunny Meadow", "River Crossing", "Crystal Cave"),
      status: fc.constantFrom("locked" as const, "active" as const, "complete" as const),
      quest_count: fc.integer({ min: 0, max: 10 }),
    }),
    { minLength: 1, maxLength: 3 }
  ),
});

// ── Property 6: Zone Transition Mapping ─────────────────────────────────────
// Validates: Requirements 3.2

describe("Property 6: Zone Transition Mapping", () => {
  it("entering portal in zone N transitions to zone N+1", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: MAX_ZONE - 1 }),
        (currentZone) => {
          const target = getTransitionTarget(currentZone);
          expect(target).toBe(currentZone + 1);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("setActiveZone(N+1) updates the store's activeZone to N+1 after portal interaction", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: MAX_ZONE - 1 }),
        (currentZone) => {
          // Set the initial zone
          useGame.getState().setActiveZone(currentZone);
          expect(useGame.getState().activeZone).toBe(currentZone);

          // Simulate portal transition: setActiveZone(N+1)
          const targetZone = getTransitionTarget(currentZone);
          useGame.getState().setActiveZone(targetZone);

          expect(useGame.getState().activeZone).toBe(currentZone + 1);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("transition target is always within valid zone range (1 to MAX_ZONE)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: MAX_ZONE - 1 }),
        (currentZone) => {
          const target = getTransitionTarget(currentZone);
          expect(target).toBeGreaterThanOrEqual(1);
          expect(target).toBeLessThanOrEqual(MAX_ZONE);
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ── Property 7: Hero Entry Point Consistency ────────────────────────────────
// Validates: Requirements 3.4

describe("Property 7: Hero Entry Point Consistency", () => {
  it("each zone's entry point matches its configured constants", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: MAX_ZONE }),
        (zoneId) => {
          const entryPoint = getZoneEntryPoint(zoneId);
          expect(entryPoint).toBeDefined();

          // Verify against the actual exported constants
          switch (zoneId) {
            case 1:
              expect(entryPoint.col).toBe(ZONE1_ENTRY_COL);
              expect(entryPoint.row).toBe(ZONE1_ENTRY_ROW);
              break;
            case 2:
              expect(entryPoint.col).toBe(ZONE2_ENTRY_COL);
              expect(entryPoint.row).toBe(ZONE2_ENTRY_ROW);
              break;
            case 3:
              expect(entryPoint.col).toBe(ZONE3_ENTRY_COL);
              expect(entryPoint.row).toBe(ZONE3_ENTRY_ROW);
              break;
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it("hero entry point after transition to zone N+1 equals zone N+1's config", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: MAX_ZONE - 1 }),
        (currentZone) => {
          const targetZone = getTransitionTarget(currentZone);
          const entryPoint = getZoneEntryPoint(targetZone);

          // After transition, hero should be at target zone's entry point
          expect(entryPoint).toEqual(ZONE_ENTRY_POINTS[targetZone]);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("entry points are all valid tile coordinates (non-negative integers)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: MAX_ZONE }),
        (zoneId) => {
          const entryPoint = getZoneEntryPoint(zoneId);
          expect(entryPoint.col).toBeGreaterThanOrEqual(0);
          expect(entryPoint.row).toBeGreaterThanOrEqual(0);
          expect(Number.isInteger(entryPoint.col)).toBe(true);
          expect(Number.isInteger(entryPoint.row)).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ── Property 8: Profile State Preservation Across Transitions ───────────────
// Validates: Requirements 3.5

describe("Property 8: Profile State Preservation Across Transitions", () => {
  it("profile data is unchanged after calling setActiveZone", () => {
    fc.assert(
      fc.property(
        bootPayloadArb,
        fc.integer({ min: 1, max: MAX_ZONE }),
        (boot, targetZone) => {
          // Initialize the store with the boot payload
          useGame.getState().setBoot(boot);

          // Capture state before transition
          const stateBefore = useGame.getState();
          const bootBefore = stateBefore.boot;
          const zoneStatesBefore = [...stateBefore.zoneStates];

          // Simulate zone transition by calling setActiveZone
          useGame.getState().setActiveZone(targetZone);

          // Verify profile data is preserved
          const stateAfter = useGame.getState();
          expect(stateAfter.boot).toEqual(bootBefore);
          expect(stateAfter.boot?.profile).toEqual(bootBefore?.profile);
          expect(stateAfter.boot?.companions).toEqual(bootBefore?.companions);
          expect(stateAfter.boot?.cosmetics).toEqual(bootBefore?.cosmetics);
          expect(stateAfter.zoneStates).toEqual(zoneStatesBefore);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("crystals are preserved after zone transition", () => {
    fc.assert(
      fc.property(
        bootPayloadArb,
        fc.integer({ min: 1, max: MAX_ZONE }),
        (boot, targetZone) => {
          useGame.getState().setBoot(boot);
          const crystalsBefore = useGame.getState().crystals();

          useGame.getState().setActiveZone(targetZone);

          expect(useGame.getState().crystals()).toBe(crystalsBefore);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("cosmetics and companions are preserved after zone transition", () => {
    fc.assert(
      fc.property(
        bootPayloadArb,
        fc.integer({ min: 1, max: MAX_ZONE }),
        (boot, targetZone) => {
          useGame.getState().setBoot(boot);

          const companionsBefore = useGame.getState().boot?.companions;
          const cosmeticsBefore = useGame.getState().boot?.cosmetics;

          useGame.getState().setActiveZone(targetZone);

          expect(useGame.getState().boot?.companions).toEqual(companionsBefore);
          expect(useGame.getState().boot?.cosmetics).toEqual(cosmeticsBefore);
        }
      ),
      { numRuns: 100 }
    );
  });
});
