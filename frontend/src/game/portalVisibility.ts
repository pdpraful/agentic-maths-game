import type { QuestStateOut } from "../api/types";

/** The final zone number — no portal should appear in this zone. */
const FINAL_ZONE = 3;

/**
 * Determines whether the Zone Portal should be visible and interactable.
 *
 * The portal is shown if and only if:
 * 1. Every quest in the given zone has status "complete"
 * 2. The zone is NOT the final zone
 *
 * If there are no quests for the zone, the portal is NOT shown (no vacuous truth).
 */
export function shouldShowPortal(zoneId: number, quests: QuestStateOut[]): boolean {
  const zoneQuests = quests.filter((q) => q.zone === zoneId);
  if (zoneQuests.length === 0) return false;
  const allComplete = zoneQuests.every((q) => q.status === "complete");
  return allComplete && zoneId !== FINAL_ZONE;
}
