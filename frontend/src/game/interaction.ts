/**
 * Pure proximity check for interaction gating.
 * Extracted from ZoneScene for testability.
 */

/**
 * Returns true iff the Euclidean distance between the player and object
 * is less than or equal to the interact radius.
 */
export function isWithinInteractRange(
  playerX: number,
  playerY: number,
  objectX: number,
  objectY: number,
  interactRadius: number
): boolean {
  const dx = playerX - objectX;
  const dy = playerY - objectY;
  return Math.sqrt(dx * dx + dy * dy) <= interactRadius;
}
