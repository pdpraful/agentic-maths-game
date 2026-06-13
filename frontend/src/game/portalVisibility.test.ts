import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { shouldShowPortal } from "./portalVisibility";
import type { QuestStateOut } from "../api/types";

// Feature: zone-progression-v2, Property 5: Zone Portal Visibility Iff Zone Complete
// Validates: Requirements 4.1, 4.2

const FINAL_ZONE = 3;

const questStatusArb = fc.constantFrom(
  "locked" as const,
  "available" as const,
  "active" as const,
  "complete" as const
);

const questTemplateArb = fc.constantFrom(
  "BUILD" as const,
  "TRADE" as const,
  "REPAIR" as const,
  "UNLOCK" as const
);

/** Arbitrary for a QuestStateOut with a specific zone number. */
function questForZone(zoneId: number): fc.Arbitrary<QuestStateOut> {
  return fc.record({
    quest_id: fc.string({ minLength: 1, maxLength: 10 }),
    status: questStatusArb,
    correct_count: fc.integer({ min: 0, max: 20 }),
    zone: fc.constant(zoneId),
    npc_name: fc.string({ minLength: 1, maxLength: 15 }),
    template: questTemplateArb,
    challenge_count: fc.integer({ min: 1, max: 10 }),
  });
}

/** Arbitrary for a QuestStateOut with any zone number (for mixed arrays). */
const questArb: fc.Arbitrary<QuestStateOut> = fc.record({
  quest_id: fc.string({ minLength: 1, maxLength: 10 }),
  status: questStatusArb,
  correct_count: fc.integer({ min: 0, max: 20 }),
  zone: fc.integer({ min: 1, max: 3 }),
  npc_name: fc.string({ minLength: 1, maxLength: 15 }),
  template: questTemplateArb,
  challenge_count: fc.integer({ min: 1, max: 10 }),
});

describe("Property 5: Zone Portal Visibility Iff Zone Complete", () => {
  it("portal is visible iff all quests in zone N are complete AND zone is not final", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3 }),
        fc.array(questArb, { minLength: 1, maxLength: 12 }),
        (zoneId, quests) => {
          const result = shouldShowPortal(zoneId, quests);
          const zoneQuests = quests.filter((q) => q.zone === zoneId);

          if (zoneQuests.length === 0) {
            // No quests for this zone → portal not shown
            expect(result).toBe(false);
          } else {
            const allComplete = zoneQuests.every((q) => q.status === "complete");
            const notFinal = zoneId !== FINAL_ZONE;
            expect(result).toBe(allComplete && notFinal);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it("portal is never visible in the final zone regardless of quest completion", () => {
    fc.assert(
      fc.property(
        fc.array(questForZone(FINAL_ZONE), { minLength: 1, maxLength: 8 }).map((quests) =>
          quests.map((q) => ({ ...q, status: "complete" as const }))
        ),
        (quests) => {
          const result = shouldShowPortal(FINAL_ZONE, quests);
          expect(result).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("portal is visible when all quests in a non-final zone are complete", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2 }),
        fc.array(questArb, { minLength: 0, maxLength: 6 }),
        fc.array(questForZone(1), { minLength: 1, maxLength: 6 }).chain((baseQuests) =>
          fc.constant(baseQuests.map((q) => ({ ...q, status: "complete" as const })))
        ),
        (zoneId, otherQuests, completeQuests) => {
          // Set the complete quests to the target zone
          const targetQuests = completeQuests.map((q) => ({ ...q, zone: zoneId }));
          // Ensure other quests are NOT in the target zone
          const filteredOther = otherQuests.filter((q) => q.zone !== zoneId);
          const allQuests = [...filteredOther, ...targetQuests];

          const result = shouldShowPortal(zoneId, allQuests);
          expect(result).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("portal is not visible when any quest in the zone is not complete", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2 }),
        fc.array(questForZone(1), { minLength: 1, maxLength: 6 }).chain((quests) => {
          // Ensure at least one quest is NOT complete
          const nonCompleteStatus = fc.constantFrom(
            "locked" as const,
            "available" as const,
            "active" as const
          );
          return fc.tuple(
            fc.constant(quests),
            fc.integer({ min: 0, max: Math.max(0, quests.length - 1) }),
            nonCompleteStatus
          );
        }),
        (zoneId, [quests, idx, status]) => {
          const targetQuests = quests.map((q, i) => ({
            ...q,
            zone: zoneId,
            status: i === idx ? status : ("complete" as const),
          }));

          const result = shouldShowPortal(zoneId, targetQuests);
          expect(result).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });
});
