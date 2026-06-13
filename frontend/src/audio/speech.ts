// Read-aloud (browser SpeechSynthesis) — Numeri's voice. The biggest
// accessibility win for a pre-fluent reader: she HEARS the objective, the word
// problems, hints, and tips. Respects the store's `muted` flag. No assets.

import { useGame } from "../state/store";

let voice: SpeechSynthesisVoice | null = null;

function supported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function pickVoice() {
  if (!supported()) return;
  const vs = window.speechSynthesis.getVoices();
  if (!vs.length) return;
  // Prefer a warm English voice; fall back to any English, then anything.
  voice =
    vs.find((v) => /^en/i.test(v.lang) && /(samantha|karen|google us english|zira|female|kid|child)/i.test(v.name)) ??
    vs.find((v) => /^en/i.test(v.lang)) ??
    vs[0] ?? null;
}

if (supported()) {
  pickVoice();
  window.speechSynthesis.onvoiceschanged = pickVoice;
}

// Strip emoji / UI glyphs (Ⓐ, ›››, 💎) so they aren't read aloud as noise.
function clean(text: string): string {
  return text
    .replace(/[^\p{L}\p{N}\s.,!?'’-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Speak text in Numeri's friendly voice (slightly high + a touch slow). */
export function speak(text: string, opts: { rate?: number; pitch?: number } = {}) {
  if (!supported() || useGame.getState().muted) return;
  const say = clean(text);
  if (!say) return;
  try {
    window.speechSynthesis.cancel(); // never overlap two lines
    const u = new SpeechSynthesisUtterance(say);
    if (voice) u.voice = voice;
    u.rate = opts.rate ?? 0.95;
    u.pitch = opts.pitch ?? 1.15;
    u.volume = 1;
    window.speechSynthesis.speak(u);
  } catch { /* autoplay-blocked or unsupported — silent */ }
}

export function stopSpeech() {
  if (!supported()) return;
  try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
}
