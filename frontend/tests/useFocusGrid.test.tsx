import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useFocusGrid } from "../src/ui/useFocusGrid";
import { Action } from "../src/input/actions";

describe("useFocusGrid", () => {
  it("moves focus down within a single column and clamps", () => {
    const { result } = renderHook(() => useFocusGrid(["a", "b", "c"], 1));
    expect(result.current.focusedId).toBe("a");
    act(() => result.current.handle(Action.Down));
    expect(result.current.focusedId).toBe("b");
    act(() => { result.current.handle(Action.Down); result.current.handle(Action.Down); });
    expect(result.current.focusedId).toBe("c");
  });

  it("right/left move by 1 in a 2-column grid", () => {
    const { result } = renderHook(() => useFocusGrid(["a", "b", "c", "d"], 2));
    act(() => result.current.handle(Action.Right));
    expect(result.current.focusedId).toBe("b");
    act(() => result.current.handle(Action.Down));
    expect(result.current.focusedId).toBe("d");
  });

  it("Confirm calls onActivate with focused id", () => {
    let activated = "";
    const { result } = renderHook(() => useFocusGrid(["a", "b"], 1, (id) => (activated = id)));
    act(() => { result.current.handle(Action.Down); result.current.handle(Action.Confirm); });
    expect(activated).toBe("b");
  });
});
