import type { Api } from "../../api/client";
import type { Question, AttemptResult } from "../../api/types";

export class ChallengeController {
  private question: Question | null = null;
  private wrongStreak = 0;
  constructor(private api: Api, private questId: string, private genId: () => string) {}

  async next(): Promise<Question> {
    this.question = await this.api.nextChallenge(this.questId);
    this.wrongStreak = 0;
    return this.question;
  }
  current(): Question | null { return this.question; }
  hintLevelForStreak(): number { return Math.min(3, Math.max(1, this.wrongStreak)); }
  shouldOfferHint(): boolean { return this.wrongStreak >= 2; }

  async submit(answer: number, responseMs: number, hintsUsed: number): Promise<AttemptResult> {
    if (!this.question) throw new Error("no question");
    const res = await this.api.postAttempt({
      client_attempt_id: this.genId(),
      question_id: this.question.question_id,
      answer, response_ms: responseMs, hints_used: hintsUsed,
    });
    this.wrongStreak = res.correct ? 0 : this.wrongStreak + 1;
    return res;
  }
}
