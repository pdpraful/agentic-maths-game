import type { QuestStateOut } from "../api/types";

/**
 * Result of castle quest selection logic.
 * - "resume": an active quest should be resumed
 * - "accept": an available quest should be accepted
 * - "none": no quests available (castle closed)
 */
export type CastleQuestResult =
  | { action: "resume"; questId: string }
  | { action: "accept"; questId: string }
  | { action: "none" };

/**
 * Determines what action to take when the player interacts with the Castle_Hub.
 *
 * Priority:
 * 1. If any quest in the zone has status "active" → resume that quest (first found)
 * 2. Else if any quest in the zone has status "available" → accept that quest (first found)
 * 3. Otherwise → no action (castle closed)
 *
 * @param zoneId - The current zone number
 * @param quests - Full array of quest states from boot payload
 */
export function selectCastleQuest(zoneId: number, quests: QuestStateOut[]): CastleQuestResult {
  const zoneQuests = quests.filter((q) => q.zone === zoneId);

  const activeQuest = zoneQuests.find((q) => q.status === "active");
  if (activeQuest) {
    return { action: "resume", questId: activeQuest.quest_id };
  }

  const availableQuest = zoneQuests.find((q) => q.status === "available");
  if (availableQuest) {
    return { action: "accept", questId: availableQuest.quest_id };
  }

  return { action: "none" };
}
