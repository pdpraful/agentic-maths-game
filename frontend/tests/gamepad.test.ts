import { describe, expect, it } from "vitest";
import { readGamepad } from "../src/input/gamepad";
import { Action } from "../src/input/actions";

function pad(over: Partial<{ buttons: number[]; axes: number[] }>) {
  const buttons = (over.buttons ?? Array(16).fill(0)).map((v) => ({ pressed: v > 0.5, value: v }));
  return { buttons, axes: over.axes ?? [0, 0, 0, 0], connected: true, mapping: "standard" } as unknown as Gamepad;
}

describe("readGamepad", () => {
  it("maps A button to CONFIRM", () => {
    const b = Array(16).fill(0); b[0] = 1;
    expect(readGamepad(pad({ buttons: b }))[Action.Confirm]).toBe(true);
  });
  it("maps dpad to directions", () => {
    const b = Array(16).fill(0); b[14] = 1;
    expect(readGamepad(pad({ buttons: b }))[Action.Left]).toBe(true);
  });
  it("maps left stick past deadzone to direction", () => {
    expect(readGamepad(pad({ axes: [-0.9, 0, 0, 0] }))[Action.Left]).toBe(true);
    expect(readGamepad(pad({ axes: [-0.1, 0, 0, 0] }))[Action.Left]).toBe(false);
  });
  it("maps Y to HINT and B to CANCEL", () => {
    const b = Array(16).fill(0); b[3] = 1; b[1] = 1;
    const s = readGamepad(pad({ buttons: b }));
    expect(s[Action.Hint]).toBe(true);
    expect(s[Action.Cancel]).toBe(true);
  });
  it("maps button 9 (Start/Menu) to Action.Menu", () => {
    const b = Array(16).fill(0); b[9] = 1;
    expect(readGamepad(pad({ buttons: b }))[Action.Menu]).toBe(true);
  });
});
