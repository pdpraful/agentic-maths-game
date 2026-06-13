// Tiny WebAudio synth for the React challenge overlay. The Phaser AudioManager
// lives inside the game scene; this overlay is plain React, so we synthesize a
// few short tones directly — no audio files, works offline, instant.

let _ctx: AudioContext | null = null;

function ctx(): AudioContext | null {
  try {
    if (!_ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      _ctx = new AC();
    }
    if (_ctx.state === "suspended") _ctx.resume().catch(() => {});
    return _ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, startOffset: number, dur: number, type: OscillatorType = "sine", gain = 0.16) {
  const c = ctx();
  if (!c) return;
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.connect(g);
    g.connect(c.destination);
    const t = c.currentTime + startOffset;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* ignore */ }
}

// Rising major arpeggio — a satisfying "ding!"
export function playCorrect() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.075, 0.18, "triangle", 0.18));
}

// Soft low two-note — gentle "aww", never harsh for a child.
export function playWrong() {
  tone(311, 0, 0.16, "sine", 0.14);
  tone(247, 0.1, 0.22, "sine", 0.12);
}

// Quiet blip as the number changes.
export function playTick() {
  tone(680, 0, 0.04, "square", 0.045);
}

// Quest-complete fanfare.
export function playFanfare() {
  [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.11, 0.3, "triangle", 0.2));
}
