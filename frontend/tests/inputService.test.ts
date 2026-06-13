import { describe, expect, it } from "vitest";
import { InputService } from "../src/input/inputService";
import { Action } from "../src/input/actions";

describe("InputService edge detection", () => {
  it("fires justPressed once per press, not per poll", () => {
    const svc = new InputService(() => []);
    const fired: Action[] = [];
    svc.onPress((a) => fired.push(a));

    svc.feedKeyForTest("keydown", "Enter");
    svc.poll();
    svc.poll();
    svc.feedKeyForTest("keyup", "Enter");
    svc.poll();
    svc.feedKeyForTest("keydown", "Enter");
    svc.poll();

    expect(fired.filter((a) => a === Action.Confirm).length).toBe(2);
  });
});
