import { describe, expect, it } from "vitest";
import { initPicker, reducePicker, pickerValue } from "../src/numberPicker/pickerState";
import { Action } from "../src/input/actions";

describe("pickerState", () => {
  it("single-digit mode: up/down cycles 0-9 and wraps", () => {
    let st = initPicker({ maxDigits: 1 });
    st = reducePicker(st, Action.Up);
    expect(pickerValue(st)).toBe(1);
    st = reducePicker(initPicker({ maxDigits: 1, start: [0] }), Action.Down);
    expect(pickerValue(st)).toBe(9);
  });

  it("two-digit mode: left/right move cursor, up changes focused digit", () => {
    let st = initPicker({ maxDigits: 2 });
    st = reducePicker(st, Action.Up);
    st = reducePicker(st, Action.Right);
    st = reducePicker(st, Action.Up);
    expect(pickerValue(st)).toBe(11);
  });

  it("cursor clamps at edges", () => {
    let st = initPicker({ maxDigits: 2 });
    st = reducePicker(st, Action.Left);
    expect(st.cursor).toBe(0);
    st = reducePicker(reducePicker(st, Action.Right), Action.Right);
    expect(st.cursor).toBe(1);
  });

  it("confirm flag set on Confirm action", () => {
    const st = reducePicker(initPicker({ maxDigits: 1 }), Action.Confirm);
    expect(st.confirmed).toBe(true);
  });
});
