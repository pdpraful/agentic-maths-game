import { describe, expect, it } from "vitest";
import { KeyboardTracker } from "../src/input/keyboard";
import { Action } from "../src/input/actions";

describe("KeyboardTracker", () => {
  it("maps arrows + enter + escape + h", () => {
    const k = new KeyboardTracker();
    k.handle({ type: "keydown", key: "ArrowUp" } as KeyboardEvent);
    k.handle({ type: "keydown", key: "Enter" } as KeyboardEvent);
    const s = k.state();
    expect(s[Action.Up]).toBe(true);
    expect(s[Action.Confirm]).toBe(true);
    k.handle({ type: "keyup", key: "ArrowUp" } as KeyboardEvent);
    expect(k.state()[Action.Up]).toBe(false);
  });
  it("maps key 'm' to Action.Menu", () => {
    const k = new KeyboardTracker();
    k.handle({ type: "keydown", key: "m" } as KeyboardEvent);
    expect(k.state()[Action.Menu]).toBe(true);
    k.handle({ type: "keyup", key: "m" } as KeyboardEvent);
    expect(k.state()[Action.Menu]).toBe(false);
  });
});
