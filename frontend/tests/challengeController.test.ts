import { describe, expect, it, vi } from "vitest";
import { ChallengeController } from "../src/game/challenge/ChallengeController";

const q = { question_id: 1, concept_id: "add_within_10", op: "+", presentation: "missing_b", given: { a: 9, c: 10 } };
function fakeApi(results: boolean[]) {
  let i = 0;
  return {
    nextChallenge: vi.fn().mockResolvedValue(q),
    postAttempt: vi.fn().mockImplementation(async () => ({
      correct: results[i++], quest_correct_count: 0,
      mastery: { concept_id: "x", score: 40, promoted: false, demoted: false },
    })),
  } as any;
}
describe("ChallengeController", () => {
  it("offers a hint after two consecutive misses", async () => {
    const c = new ChallengeController(fakeApi([false, false]), "q01_welcome", () => "id");
    await c.next();
    await c.submit(1, 100, 0);
    expect(c.shouldOfferHint()).toBe(false);
    await c.submit(1, 100, 0);
    expect(c.shouldOfferHint()).toBe(true);
    expect(c.hintLevelForStreak()).toBe(2);
  });
  it("resets streak on a correct answer", async () => {
    const c = new ChallengeController(fakeApi([false, false, true]), "q01_welcome", () => "id");
    await c.next();
    await c.submit(1, 100, 0); await c.submit(1, 100, 0); await c.submit(5, 100, 0);
    expect(c.shouldOfferHint()).toBe(false);
  });
});
