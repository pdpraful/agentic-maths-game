import type { AttemptBody } from "../api/types";

const KEY = "cv_attempt_queue";

export class RetryQueue {
  private items: AttemptBody[];

  constructor() {
    try {
      this.items = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    } catch {
      this.items = [];
    }
  }

  private persist() { localStorage.setItem(KEY, JSON.stringify(this.items)); }
  size() { return this.items.length; }

  enqueue(a: AttemptBody) {
    this.items.push(a);
    this.persist();
  }

  async flush(send: (a: AttemptBody) => Promise<unknown>) {
    const keep: AttemptBody[] = [];
    for (const a of this.items) {
      try {
        await send(a);
      } catch {
        keep.push(a);
      }
    }
    this.items = keep;
    this.persist();
  }
}
