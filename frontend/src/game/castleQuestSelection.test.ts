import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { selectCastleQuest } from "./castleQuestSelection";
import type { QuestStateOut } from "../api/types";

// Feature: zone-progression-v2, Property 2: Castle Quest Selection
// Validates: Requirements 1.1, 1.2, 1.3, 1.4

const questStatusArb = fc.constantFrom(
  "locked" as const,
  "available" as const,
  "active" as const,
  "complete" as const,
);

const questTemplateArb = fc.constantFrom(
  "BUILD" as const,
  "TRADE" as const,
  "REPAIR" as const,
  "UNLOCK" as const,
);

/** Arbitrary for a QuestStateOut with a specific zone and status. */
function questWithZoneAndStatus(
  zoneId: number,
  status: QuestStateOut["status"],
): fc.Arbitrary<QuestStateOut> {
  return fc.record({
    quest_id: fc.string({ minLength: 1, maxLength: 10 }),
    status: fc.constant(status),
    correct_count: fc.integer({ min: 0, max: 20 }),
    zone: fc.constant(zoneId),
    npc_name: fc.string({ minLength: 1, maxLength: 15 }),
    template: questTemplateArb,
    challenge_count: fc.integer({ min: 1, max: 10 }),
  });
}

/** Arbitrary for a QuestStateOut with a specific zone. */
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

/** Arbitrary for a QuestStateOut with any zone. */
const questArb: fc.Arbitrary<QuestStateOut> = fc.record({
  quest_id: fc.string({ minLength: 1, maxLength: 10 }),
  status: questStatusArb,
  correct_count: fc.integer({ min: 0, max: 20 }),
  zone: fc.integer({ min: 1, max: 3 }),
  npc_name: fc.string({ minLength: 1, maxLength: 15 }),
  template: questTemplateArb,
  challenge_count: fc.integer({ min: 1, max: 10 }),
});

describe("Property 2: Castle Quest Selection", () => {
  it("resumes an active quest when one exists in the zone", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3 }),
        questWithZoneAndStatus(1, "active").chain((activeQuest) =>
          fc.tuple(
            fc.constant(activeQuest),
            fc.array(questForZone(1), { minLength: 0, maxLength: 5 }).map((others) =>
              others.map((q) => ({ ...q, status: fc.sample(fc.constantFrom("locked" as const, "available" as const, "complete" as const), 1)[0] }))
            ),
          )
        ),
        (zoneId, [activeQuest, otherQuests]) => {
          // Place the active quest in the target zone
          const targetActive = { ...activeQuest, zone: zoneId };
          // Other quests are already non-active by construction (line 72 draws
          // only from locked/available/complete) — just place them in the zone.
          const others = otherQuests.map((q) => ({ ...q, zone: zoneId }));
          const allQuests = [...others, targetActive];

          const result = selectCastleQuest(zoneId, allQuests);
          expect(result.action).toBe("resume");
          if (result.action === "resume") {
            expect(result.questId).toBe(targetActive.quest_id);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("accepts an available quest when no active quest exists in the zone", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3 }),
        questWithZoneAndStatus(1, "available").chain((availableQuest) =>
          fc.tuple(
            fc.constant(availableQuest),
            fc.array(questForZone(1), { minLength: 0, maxLength: 5 }).map((others) =>
              others.map((q) => ({ ...q, status: fc.sample(fc.constantFrom("locked" as const, "complete" as const), 1)[0] }))
            ),
          )
        ),
        (zoneId, [availableQuest, otherQuests]) => {
          // Place the available quest in the target zone
          const targetAvailable = { ...availableQuest, zone: zoneId };
          // Ensure no quests are active or available (except our target) in the target zone
          const others = otherQuests.map((q) => ({
            ...q,
            zone: zoneId,
          }));
          const allQuests = [...others, targetAvailable];

          const result = selectCastleQuest(zoneId, allQuests);
          // Since no quest is "active", but at least one is "available"
          // Result should be either "resume" (if another somehow was active) or "accept"
          // But we ensured no active quests exist in the zone
          expect(result.action).not.toBe("none");
          if (result.action === "accept") {
            // The selected quest should be the first available found
            const firstAvailable = allQuests.filter((q) => q.zone === zoneId).find((q) => q.status === "available");
            expect(result.questId).toBe(firstAvailable!.quest_id);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("returns 'none' when no quests are active or available in the zone", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3 }),
        fc.array(questArb, { minLength: 0, maxLength: 8 }),
        (zoneId, quests) => {
          // Force all quests in the target zone to be locked or complete
          const adjustedQuests = quests.map((q) => {
            if (q.zone === zoneId && (q.status === "active" || q.status === "available")) {
              return { ...q, status: "locked" as const };
            }
            return q;
          });

          const result = selectCastleQuest(zoneId, adjustedQuests);
          expect(result.action).toBe("none");
        },
      ),
      { numRuns: 100 },
    );
  });

  it("active quest takes priority over available quests in the same zone", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3 }),
        questWithZoneAndStatus(1, "active"),
        questWithZoneAndStatus(1, "available"),
        (zoneId, activeQuest, availableQuest) => {
          const active = { ...activeQuest, zone: zoneId };
          const available = { ...availableQuest, zone: zoneId };
          const allQuests = [available, active]; // available first in array

          const result = selectCastleQuest(zoneId, allQuests);
          expect(result.action).toBe("resume");
          if (result.action === "resume") {
            expect(result.questId).toBe(active.quest_id);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("only considers quests belonging to the specified zone", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3 }),
        fc.array(questArb, { minLength: 1, maxLength: 8 }),
        (zoneId, quests) => {
          // Force all quests in the target zone to locked/complete so result is "none"
          // But keep active/available quests in OTHER zones
          const adjustedQuests = quests.map((q) => {
            if (q.zone === zoneId) {
              return { ...q, status: "complete" as const };
            }
            return q; // keep other zones' quests as-is (may be active/available)
          });

          const result = selectCastleQuest(zoneId, adjustedQuests);
          // Even if other zones have active/available quests, this zone should be "none"
          expect(result.action).toBe("none");
        },
      ),
      { numRuns: 100 },
    );
  });
});
