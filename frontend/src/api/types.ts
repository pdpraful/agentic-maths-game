export type Slot = "hair" | "outfit" | "accessory";

export interface ProfileOut { id: number; name: string; crystals: number; }
export interface CompanionOut { id: string; name: string; stage: number; }
export interface QuestStateOut {
  quest_id: string; status: "locked" | "available" | "active" | "complete";
  correct_count: number; zone: number; npc_name: string;
  template: "BUILD" | "TRADE" | "REPAIR" | "UNLOCK"; challenge_count: number;
}
export interface CosmeticOut { item_id: string; slot: Slot; label: string; equipped: boolean; }
export interface ZoneStateOut {
  zone: number;
  name: string;
  status: "locked" | "active" | "complete";
  quest_count: number;
}
export interface BootPayload {
  profile: ProfileOut; companions: CompanionOut[];
  quests: QuestStateOut[]; cosmetics: CosmeticOut[]; collection: string[];
  flavor?: Record<string, Record<string, string>>;
  zones?: ZoneStateOut[];
}

export interface Question {
  question_id: number; concept_id: string; op: "+" | "-";
  presentation: "result" | "missing_b";
  given: { a: number; b: number } | { a: number; c: number };
  numeri_dialogue?: string;
}
export interface AttemptBody {
  client_attempt_id: string; question_id: number; answer: number;
  response_ms: number; hints_used: number;
}
export interface AttemptResult {
  correct: boolean; quest_correct_count: number;
  mastery: { concept_id: string; score: number; promoted: boolean; demoted: boolean };
  tutoring_dialogue?: string;
  story_dialogue?: string;
}
export interface CompleteResult {
  quest_id: string; status: string; reward: Record<string, unknown>;
  unlocked: string[]; crystals: number;
  companion: { id: string; stage: number; evolved: boolean };
}
export interface HintResult { text: string; source: string; level: number; }
export interface ZoneCompletionResult { zones: ZoneStateOut[]; zone_completed: number | null; }
