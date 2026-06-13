import { beforeEach, describe, expect, it, vi } from "vitest";
import { RetryQueue } from "../src/state/retryQueue";
import type { AttemptBody } from "../src/api/types";

const KEY = "cv_attempt_queue";
const body = (id: string): AttemptBody => ({
  client_attempt_id: id, question_id: 1, answer: 2, response_ms: 100, hints_used: 0,
});

beforeEach(() => localStorage.clear());

describe("RetryQueue", () => {
  it("persists enqueued attempts to localStorage", () => {
    const q = new RetryQueue();
    q.enqueue(body("a"));
    expect(JSON.parse(localStorage.getItem(KEY)!)).toHaveLength(1);
  });

  it("flush sends each and removes on success", async () => {
    const q = new RetryQueue();
    q.enqueue(body("a"));
    q.enqueue(body("b"));
    const send = vi.fn().mockResolvedValue(undefined);
    await q.flush(send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(KEY)).toBe("[]");
  });

  it("keeps items that fail to send", async () => {
    const q = new RetryQueue();
    q.enqueue(body("a"));
    q.enqueue(body("b"));
    const send = vi.fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("offline"));
    await q.flush(send);
    const remaining = JSON.parse(localStorage.getItem(KEY)!) as AttemptBody[];
    expect(remaining.map((x) => x.client_attempt_id)).toEqual(["b"]);
  });

  it("reloads existing queue from localStorage on construction", () => {
    localStorage.setItem(KEY, JSON.stringify([body("z")]));
    const q = new RetryQueue();
    expect(q.size()).toBe(1);
  });
});
