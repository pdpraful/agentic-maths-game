import type { Question } from "../../api/types";

export type Template = "BUILD" | "TRADE" | "REPAIR" | "UNLOCK";

export interface Skin {
  bgColor: number;
  /** [sky top, sky bottom, ground] gradient colors for the scene background */
  gradient: [number, number, number];
  title: string;
  emoji: string;   // header icon
  item: string;    // the countable thing, shown as concrete quantities
  prompt: (q: Question) => string;
}

export const TEMPLATES: Record<Template, Skin> = {
  BUILD:  { bgColor: 0x6db84a, gradient: [0x8fd6ff, 0xd6f0ff, 0x6db84a],
    title: "Build the Bridge", emoji: "🌉", item: "🪨",
    prompt: (q) => "c" in q.given
      ? `The bridge needs ${q.given.c} stones. We placed ${q.given.a}. How many more?`
      : `Add the stones: ${"b" in q.given ? `${q.given.a} + ${q.given.b}` : ""} = ?` },
  TRADE:  { bgColor: 0xef9f43, gradient: [0xffd98a, 0xffe9c2, 0xd98e3a],
    title: "The Market", emoji: "🛖", item: "🪙",
    prompt: (q) => "b" in q.given
      ? `Pay ${q.given.a} and ${q.given.b} coins together. How many in total?`
      : `How many coins remain?` },
  REPAIR: { bgColor: 0x8d6e63, gradient: [0xb9d6ff, 0xe7d8c4, 0x9c7a55],
    title: "Fix the Fence", emoji: "🔧", item: "🪵",
    prompt: (q) => "c" in q.given
      ? `It needs ${q.given.c}. We have ${q.given.a}. How many more to fix it?`
      : `${"b" in q.given ? `${q.given.a} - ${q.given.b}` : ""} = ?` },
  UNLOCK: { bgColor: 0x5e35b1, gradient: [0x4527a0, 0x7c4dff, 0x311b92],
    title: "The Crystal Door", emoji: "🚪", item: "💠",
    prompt: (q) => "b" in q.given
      ? `Solve the code: ${q.given.a} ${q.op} ${q.given.b} = ?`
      : `Find the missing number to open the door!` },
};

// Largest value the answer could be, to size the number picker (1 vs 2 digits).
export function maxAnswer(q: Question): number {
  if (q.presentation === "result") {
    return "b" in q.given ? (q.op === "+" ? q.given.a + q.given.b : q.given.a) : q.given.a;
  }
  // missing_b: answer = c - a (addition) or a - c (subtraction), bounded by the bigger given
  return "c" in q.given ? Math.max(q.given.a, q.given.c) : q.given.a;
}

export function digitsFor(q: Question): number {
  return maxAnswer(q) > 9 ? 2 : 1;
}
