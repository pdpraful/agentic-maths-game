import { describe, it, expect, beforeEach } from "vitest";
import fc from "fast-check";
import { useGame } from "../state/store";
import type { QuestStateOut } from "../api/types";

// Feature: zone-progression-v2, Property 3: Flavor NPC Interaction Preserves Quest State
// **Validates: Requirements 2.2**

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

/** Arbitrary for a QuestStateOut with any zone number. */
const questArb: fc.Arbitrary<QuestStateOut> = fc.record({
  quest_id: fc.string({ minLength: 1, maxLength: 10 }),
  status: questStatusArb,
  correct_count: fc.integer({ min: 0, max: 20 }),
  zone: fc.integer({ min: 1, max: 3 }),
  npc_name: fc.string({ minLength: 1, maxLength: 15 }),
  template: questTemplateArb,
  challenge_count: fc.integer({ min: 1, max: 10 }),
});

/** Arbitrary for NPC dialogue parameters. */
const npcNameArb = fc.string({ minLength: 1, maxLength: 30 });
const dialogueTextArb = fc.string({ minLength: 1, maxLength: 200 });

describe("Property 3: Flavor NPC Interaction Preserves Quest State", () => {
  beforeEach(() => {
    // Reset store to initial state before each test
    useGame.setState({
      boot: null,
      challengeQuestId: null,
      activeZone: 1,
      zoneStates: [],
      dialogueOpen: null,
    });
  });

  it("quest states are unchanged after calling openDialogue", () => {
    fc.assert(
      fc.property(
        fc.array(questArb, { minLength: 1, maxLength: 12 }),
        npcNameArb,
        dialogueTextArb,
        (quests, npcName, text) => {
          // Set up a boot payload with the generated quest states
          const bootPayload = {
            profile: { id: 1, name: "Hero", crystals: 10 },
            companions: [],
            quests,
            cosmetics: [],
            collection: [],
            flavor: {},
            zones: [
              { zone: 1, name: "Sunny Meadow", status: "active" as const, quest_count: 4 },
              { zone: 2, name: "River Crossing", status: "locked" as const, quest_count: 4 },
              { zone: 3, name: "Crystal Cave", status: "locked" as const, quest_count: 4 },
            ],
          };

          // Initialize store with boot payload
          useGame.getState().setBoot(bootPayload);

          // Capture quest states before interaction
          const questsBefore = useGame.getState().boot!.quests;

          // Simulate Flavor NPC interaction — openDialogue
          useGame.getState().openDialogue(npcName, text);

          // Capture quest states after interaction
          const questsAfter = useGame.getState().boot!.quests;

          // Quest states must be identical
          expect(questsAfter).toEqual(questsBefore);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("zone states are unchanged after calling openDialogue", () => {
    fc.assert(
      fc.property(
        fc.array(questArb, { minLength: 0, maxLength: 8 }),
        npcNameArb,
        dialogueTextArb,
        (quests, npcName, text) => {
          const zones = [
            { zone: 1, name: "Sunny Meadow", status: "active" as const, quest_count: 4 },
            { zone: 2, name: "River Crossing", status: "locked" as const, quest_count: 4 },
            { zone: 3, name: "Crystal Cave", status: "locked" as const, quest_count: 4 },
          ];

          const bootPayload = {
            profile: { id: 1, name: "Hero", crystals: 10 },
            companions: [],
            quests,
            cosmetics: [],
            collection: [],
            flavor: {},
            zones,
          };

          useGame.getState().setBoot(bootPayload);

          // Capture zone states before interaction
          const zonesBefore = useGame.getState().zoneStates;

          // Simulate Flavor NPC interaction
          useGame.getState().openDialogue(npcName, text);

          // Capture zone states after interaction
          const zonesAfter = useGame.getState().zoneStates;

          // Zone states must be identical
          expect(zonesAfter).toEqual(zonesBefore);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("dialogueOpen is set correctly without affecting quest state", () => {
    fc.assert(
      fc.property(
        fc.array(questArb, { minLength: 1, maxLength: 8 }),
        npcNameArb,
        dialogueTextArb,
        (quests, npcName, text) => {
          const bootPayload = {
            profile: { id: 1, name: "Hero", crystals: 10 },
            companions: [],
            quests,
            cosmetics: [],
            collection: [],
            flavor: {},
            zones: [
              { zone: 1, name: "Sunny Meadow", status: "active" as const, quest_count: 4 },
            ],
          };

          useGame.getState().setBoot(bootPayload);

          const questsBefore = useGame.getState().boot!.quests;

          // Open dialogue
          useGame.getState().openDialogue(npcName, text);

          // Verify dialogue is open with correct data
          const dialogue = useGame.getState().dialogueOpen;
          expect(dialogue).toEqual({ npcName, text });

          // Verify quests unchanged
          expect(useGame.getState().boot!.quests).toEqual(questsBefore);

          // Close dialogue
          useGame.getState().closeDialogue();

          // Verify quests still unchanged after closing
          expect(useGame.getState().boot!.quests).toEqual(questsBefore);
          expect(useGame.getState().dialogueOpen).toBeNull();
        }
      ),
      { numRuns: 100 }
    );
  });
});
