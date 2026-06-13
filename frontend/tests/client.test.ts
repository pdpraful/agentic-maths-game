import { afterEach, describe, expect, it, vi } from "vitest";
import { Api } from "../src/api/client";

function mockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

afterEach(() => vi.restoreAllMocks());

describe("Api", () => {
  it("getProfile hits /api/profile and returns parsed body", async () => {
    const f = mockFetch(200, { profile: { id: 1, name: "Hero", crystals: 0 } });
    const api = new Api("http://x:8000", f as unknown as typeof fetch);
    const r = await api.getProfile();
    expect(f).toHaveBeenCalledWith("http://x:8000/api/profile", expect.objectContaining({ method: "GET" }));
    expect(r.profile.name).toBe("Hero");
  });

  it("postAttempt sends the body as JSON", async () => {
    const f = mockFetch(200, { correct: true, quest_correct_count: 1, mastery: { concept_id: "x", score: 50, promoted: false, demoted: false } });
    const api = new Api("http://x:8000", f as unknown as typeof fetch);
    const body = { client_attempt_id: "a", question_id: 3, answer: 5, response_ms: 1000, hints_used: 0 };
    const r = await api.postAttempt(body);
    const [, opts] = f.mock.calls[0];
    expect(opts.method).toBe("POST");
    expect(JSON.parse(opts.body)).toEqual(body);
    expect(r.correct).toBe(true);
  });

  it("throws ApiError on non-2xx", async () => {
    const f = mockFetch(400, { detail: "nope" });
    const api = new Api("http://x:8000", f as unknown as typeof fetch);
    await expect(api.acceptQuest("q05")).rejects.toThrow("nope");
  });

  it("nextChallenge result has no answer field", async () => {
    const f = mockFetch(200, { question_id: 1, concept_id: "add_within_10", op: "+", presentation: "missing_b", given: { a: 9, c: 10 } });
    const api = new Api("http://x:8000", f as unknown as typeof fetch);
    const q = await api.nextChallenge("q01_welcome");
    expect("answer" in q).toBe(false);
  });
});
