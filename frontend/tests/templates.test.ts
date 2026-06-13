import { describe, expect, it } from "vitest";
import { TEMPLATES, digitsFor } from "../src/game/challenge/templates";

const mb = { question_id: 1, concept_id: "x", op: "+", presentation: "missing_b", given: { a: 9, c: 10 } } as const;
const res = { question_id: 1, concept_id: "x", op: "+", presentation: "result", given: { a: 7, b: 5 } } as const;

describe("templates", () => {
  it("BUILD missing_b prompt mentions both given numbers", () => {
    const p = TEMPLATES.BUILD.prompt(mb as any);
    expect(p).toContain("10"); expect(p).toContain("9");
  });
  it("digitsFor: 1 digit when answer <=9, 2 when >9", () => {
    expect(digitsFor(mb as any)).toBe(2);   // max(9,10)=10 -> 2 digits
    expect(digitsFor(res as any)).toBe(2);   // 7+5=12 -> 2 digits
    expect(digitsFor({ ...res, given: { a: 3, b: 4 } } as any)).toBe(1); // 7 -> 1 digit
  });
  it("every template has a title and bgColor", () => {
    for (const k of ["BUILD","TRADE","REPAIR","UNLOCK"] as const) {
      expect(TEMPLATES[k].title.length).toBeGreaterThan(0);
      expect(typeof TEMPLATES[k].bgColor).toBe("number");
    }
  });
});
