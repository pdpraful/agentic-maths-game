import { describe, expect, it } from "vitest";
import { useGame } from "../src/state/store";

describe("store", () => {
  it("setScreen + setBoot update state and crystals selector", () => {
    useGame.getState().setScreen("avatar");
    expect(useGame.getState().screen).toBe("avatar");
    useGame.getState().setBoot({ profile: { id: 1, name: "H", crystals: 7 }, companions: [], quests: [], cosmetics: [], collection: [] });
    expect(useGame.getState().crystals()).toBe(7);
  });
});
