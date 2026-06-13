import type {
  AttemptBody, AttemptResult, BootPayload, CompleteResult, HintResult, Question, Slot,
  ZoneCompletionResult,
} from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export class Api {
  // Default fetch is wrapped, not passed by reference: native fetch must be
  // invoked with `this === window`, but calling `this.fetchFn(...)` would bind
  // `this` to the Api instance and throw "Illegal invocation". Tests inject a
  // mock, so this only bites in a real browser.
  constructor(
    private base: string,
    private fetchFn: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  private async req<T>(path: string, method: string, body?: unknown): Promise<T> {
    const res = await this.fetchFn(`${this.base}${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // FastAPI 422 returns `detail` as an array of error objects; stringify it
      // so the message is readable instead of "[object Object]".
      const detail = (data as { detail?: unknown }).detail;
      const msg = typeof detail === "string" ? detail
        : detail ? JSON.stringify(detail) : `HTTP ${res.status}`;
      throw new ApiError(res.status, msg);
    }
    return data as T;
  }

  getProfile() { return this.req<BootPayload>("/api/profile", "GET"); }
  equip(item_id: string) { return this.req<{ equipped: Record<Slot, string> }>("/api/avatar/equip", "PUT", { item_id }); }
  buy(item_id: string) { return this.req<{ crystals: number; owned: string }>("/api/avatar/buy", "POST", { item_id }); }
  acceptQuest(id: string) { return this.req<{ quest_id: string; status: string }>(`/api/quests/${id}/accept`, "POST"); }
  completeQuest(id: string) { return this.req<CompleteResult>(`/api/quests/${id}/complete`, "POST"); }
  nextChallenge(quest_id: string) { return this.req<Question>(`/api/challenge/next?quest_id=${encodeURIComponent(quest_id)}`, "GET"); }
  postAttempt(body: AttemptBody) { return this.req<AttemptResult>("/api/attempt", "POST", body); }
  hint(question_id: number, level: number) { return this.req<HintResult>("/api/hint", "POST", { question_id, level }); }
  wordProblem(question_id: number) { return this.req<{ text: string; source: string }>("/api/word_problem", "POST", { question_id }); }
  diagnose(question_id: number, answer_given: number) { return this.req<{ text: string; source: string }>("/api/diagnose", "POST", { question_id, answer_given }); }
  checkZoneCompletion() { return this.req<ZoneCompletionResult>("/api/zones/check-completion", "POST"); }
}

export function apiBase(): string {
  return `${location.protocol}//${location.hostname}:8000`;
}
