import { useEffect, useRef, useState } from "react";
import type { InputService } from "../input/inputService";
import type { Api } from "../api/client";
import type { Question } from "../api/types";
import { Action } from "../input/actions";
import { useGame } from "../state/store";
import { ChallengeController } from "../game/challenge/ChallengeController";
import { TEMPLATES, digitsFor, maxAnswer } from "../game/challenge/templates";
import type { Template } from "../game/challenge/templates";
import { initPicker, reducePicker, pickerValue } from "../numberPicker/pickerState";
import type { PickerState } from "../numberPicker/pickerState";
import { Numeri, type Mood } from "./Numeri";
import { playCorrect, playWrong, playTick, playFanfare } from "../game/audio/sfx";
import { speak, stopSpeech } from "../audio/speech";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");

// "outfit_meadow" → "Meadow Outfit"-ish friendly label.
function prettyName(id: string): string {
  return id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

interface Props {
  input: InputService;
  api: Api;
  questId: string;
  onDone: () => void;
}

// The answer is derivable from the givens (it's the *structure*, not a secret —
// the server still validates). We use it to drive the number-line goal so the
// child can SEE when her guess lands on target.
function trueAnswer(q: Question): number {
  if (q.presentation === "result") {
    return "b" in q.given ? (q.op === "+" ? q.given.a + q.given.b : q.given.a - q.given.b) : 0;
  }
  return "c" in q.given ? (q.op === "+" ? q.given.c - q.given.a : q.given.a - q.given.c) : 0;
}

export function ChallengeScreen({ input, api, questId, onDone }: Props) {
  const boot = useGame((s) => s.boot);
  const setBoot = useGame((s) => s.setBoot);
  const setZoneStates = useGame((s) => s.setZoneStates);
  const quest = boot?.quests.find((q) => q.quest_id === questId);
  const templateKey = (quest?.template ?? "BUILD") as Template;
  const skin = TEMPLATES[templateKey];
  const total = quest?.challenge_count ?? 5;

  const controllerRef = useRef<ChallengeController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new ChallengeController(api, questId, () => crypto.randomUUID());
  }
  const controller = controllerRef.current;

  const [question, setQuestion] = useState<Question | null>(null);
  const [serverPrompt, setServerPrompt] = useState<string | null>(null);
  const [picker, setPicker] = useState<PickerState>(initPicker({ maxDigits: 1 }));
  const [progress, setProgress] = useState(0);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [mood, setMood] = useState<Mood>("idle");
  const [burst, setBurst] = useState(0); // confetti trigger
  const [hint, setHint] = useState<string | null>(null);
  const [offerHint, setOfferHint] = useState(false);
  const [reward, setReward] = useState<{ crystals: number; evolved: boolean; stars: number; cosmetic?: string } | null>(null);
  const [numeriMessage, setNumeriMessage] = useState<string | null>(null);
  const shownAtRef = useRef(0);
  const hintsRef = useRef(0);
  const busyRef = useRef(false);
  // Quest-level tallies (persist across all questions in this quest) → star rating.
  const questWrongRef = useRef(0);
  const questHintsRef = useRef(0);

  const loadNext = () => {
    controller.next().then((q) => {
      setQuestion(q);
      setServerPrompt(null);
      setPicker(initPicker({ maxDigits: digitsFor(q) }));
      setFeedback(null); setHint(null); setOfferHint(false); setMood("idle");
      hintsRef.current = 0;
      shownAtRef.current = performance.now();
      if (q.numeri_dialogue) {
        setNumeriMessage(q.numeri_dialogue);
        setTimeout(() => setNumeriMessage(null), 4000);
      }
      // Swap in a richer (LLM-or-scripted) themed word problem when it arrives,
      // and read it aloud in Numeri's voice.
      api.wordProblem(q.question_id)
        .then((wp) => {
          const text = wp.text?.trim() ? wp.text : skin.prompt(q);
          if (wp.text?.trim()) setServerPrompt(wp.text);
          speak(text);
        })
        .catch(() => speak(skin.prompt(q)));
    }).catch(console.error);
  };
  useEffect(loadNext, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopSpeech(), []); // hush Numeri when the challenge closes

  const pickerRef = useRef<PickerState>(picker);
  pickerRef.current = picker;

  const submit = async () => {
    if (busyRef.current || !question) return;
    busyRef.current = true;
    setMood("think");
    try {
      const submitted = pickerValue(pickerRef.current);
      const ms = Math.round(performance.now() - shownAtRef.current);
      const res = await controller.submit(submitted, ms, hintsRef.current);
      if (res.correct) {
        setFeedback({ text: "Yes! You did it!", ok: true });
        setMood("happy");
        setBurst((b) => b + 1);
        playCorrect();
        setProgress(res.quest_correct_count);
        if (res.quest_correct_count >= total) {
          const c = await api.completeQuest(questId);
          setBoot(await api.getProfile());
          try {
            const zoneResult = await api.checkZoneCompletion();
            setZoneStates(zoneResult.zones);
          } catch (e) { console.error("Zone completion check failed:", e); }
          playFanfare();
          speak("Quest complete! Great job!");
          const stars = questWrongRef.current === 0 && questHintsRef.current === 0 ? 3
            : questWrongRef.current <= 2 && questHintsRef.current <= 2 ? 2 : 1;
          setReward({
            crystals: (c.reward?.crystals as number) ?? c.crystals,
            evolved: !!c.companion?.evolved,
            stars,
            cosmetic: c.reward?.cosmetic_id as string | undefined,
          });
          setTimeout(onDone, 3200);
        } else {
          setTimeout(() => { busyRef.current = false; loadNext(); }, 850);
          return;
        }
      } else {
        setFeedback({ text: "So close — try again!", ok: false });
        setMood("oops");
        questWrongRef.current += 1;
        playWrong();
        setPicker(initPicker({ maxDigits: digitsFor(question) }));
        if (controller.shouldOfferHint()) setOfferHint(true);
        // Ask the coach (LLM-or-scripted) for a warm tip about this specific slip.
        const qid = question.question_id;
        api.diagnose(qid, submitted)
          .then((d) => {
            if (d.text?.trim() && useGame.getState().challengeQuestId === questId) {
              setNumeriMessage(d.text);
              speak(d.text);
              setTimeout(() => setNumeriMessage(null), 6000);
            }
          })
          .catch(() => {});
        if (res.tutoring_dialogue) {
          setNumeriMessage(res.tutoring_dialogue);
          setTimeout(() => setNumeriMessage(null), 6000);
        }
      }
      if (res.story_dialogue) {
        setNumeriMessage(res.story_dialogue);
        setTimeout(() => setNumeriMessage(null), 4000);
      }
    } catch (e) { console.error(e); }
    finally { busyRef.current = false; }
  };

  const requestHint = async () => {
    if (!question) return;
    try {
      const h = await api.hint(question.question_id, controller.hintLevelForStreak());
      hintsRef.current += 1;
      questHintsRef.current += 1;
      setHint(h.text);
      speak(h.text);
      setMood("think");
    } catch (e) { console.error(e); }
  };

  // Single input handler (register once; latest closure via ref).
  const handlerRef = useRef<(a: Action) => void>(() => {});
  handlerRef.current = (a: Action) => {
    if (useGame.getState().challengeQuestId !== questId || reward) return;
    if (a === Action.Cancel) { onDone(); return; }
    if (a === Action.Hint) { requestHint(); return; }
    if (a === Action.Confirm) {
      if (!busyRef.current) submit();
      return;
    }
    if (a === Action.Up || a === Action.Down) playTick();
    setPicker((p) => reducePicker(p, a));
  };
  useEffect(() => input.onPress((a) => handlerRef.current(a)), [input]);

  // ── live values for the manipulative ────────────────────────────────────────
  const guess = pickerValue(picker);
  const digitsCount = question ? digitsFor(question) : 1;
  const goal = question ? trueAnswer(question) : 0;
  const lineMax = question ? Math.max(maxAnswer(question), goal, 10) : 10;

  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center select-none overflow-hidden"
         style={{ background: `linear-gradient(180deg, ${hex(skin.gradient[0])} 0%, ${hex(skin.gradient[1])} 55%, ${hex(skin.gradient[2])} 100%)` }}>
      <style>{`
        @keyframes cq-pop{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.18)}100%{transform:scale(1);opacity:1}}
        @keyframes cq-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-9px)}60%{transform:translateX(9px)}}
        @keyframes cq-twk{0%,100%{opacity:.45;transform:scale(.85)}50%{opacity:1;transform:scale(1.12)}}
        @keyframes cq-fall{0%{transform:translateY(-10px) rotate(0);opacity:1}100%{transform:translateY(420px) rotate(540deg);opacity:0}}
        @keyframes cq-hop{0%,100%{transform:transl(0)}50%{transform:translateY(-7px)}}
        @keyframes cq-star{0%{transform:scale(0) rotate(-30deg);opacity:0}55%{transform:scale(1.3) rotate(8deg)}100%{transform:scale(1) rotate(0);opacity:1}}
      `}</style>

      {/* confetti */}
      {burst > 0 && (
        <div key={burst} className="pointer-events-none absolute inset-0 z-50">
          {Array.from({ length: 28 }).map((_, i) => {
            const colors = ["#ffd34d", "#ff7eb6", "#5dd7a5", "#6ea8ff", "#c08bff"];
            const left = Math.round((i * 53 + 7) % 100);
            const delay = (i % 7) * 0.05;
            const size = 7 + (i % 4) * 3;
            return (
              <span key={i} style={{
                position: "absolute", top: 60, left: `${left}%`, width: size, height: size,
                background: colors[i % colors.length], borderRadius: i % 2 ? "50%" : 2,
                animation: `cq-fall ${1 + (i % 5) * 0.15}s ease-in ${delay}s forwards`,
              }} />
            );
          })}
        </div>
      )}

      {/* header: title + progress gems */}
      <div className="w-full flex items-center justify-between px-5 pt-4">
        <div className="px-4 py-2 rounded-full bg-black/40 text-white font-extrabold text-lg">
          {skin.emoji} {skin.title}
        </div>
        <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-black/40">
          {Array.from({ length: total }).map((_, i) => (
            <span key={i} style={{
              width: 16, height: 16, transform: "rotate(45deg)",
              borderRadius: 3,
              background: i < progress ? "#46e0a8" : "rgba(255,255,255,.25)",
              border: i < progress ? "2px solid #1f9d6b" : "2px solid rgba(255,255,255,.35)",
              transition: "background .3s, border-color .3s",
            }} />
          ))}
        </div>
      </div>

      {/* Numeri + speech bubble (the word problem) */}
      <div className="flex items-end gap-3 mt-4 px-6 max-w-3xl">
        <Numeri mood={mood} size={66} />
        <div className="relative bg-white rounded-2xl px-5 py-3 font-bold text-gray-800 text-xl md:text-2xl text-center"
             style={{ border: "3px solid #7c4dff", boxShadow: "0 4px 0 rgba(124,77,255,.35)" }}>
          {question ? (serverPrompt ?? skin.prompt(question)) : "…"}
        </div>
      </div>

      {/* feedback line */}
      <div className="h-12 flex items-center justify-center mt-2">
        {feedback && (
          <div className="font-black"
               style={{ fontSize: "clamp(26px,5.5vw,52px)", color: feedback.ok ? "#1f9d33" : "#e0683b",
                 textShadow: "0 2px 0 rgba(255,255,255,.65)",
                 animation: feedback.ok ? "cq-pop .4s ease-out" : "cq-shake .4s" }}>
            {feedback.text}
          </div>
        )}
      </div>

      {/* manipulative: counters + live number line */}
      <div className="flex-1 w-full flex flex-col items-center justify-center gap-5 px-6">
        <Counters q={question} guess={guess} item={skin.item} />
        <NumberLine max={lineMax} you={guess} goal={goal} reached={feedback?.ok ?? false} />
      </div>

      {/* number picker */}
      <div className="flex gap-3 mb-2">
        {Array.from({ length: digitsCount }).map((_, i) => {
          const active = i === picker.cursor;
          return (
            <div key={i} className="flex flex-col items-center" style={{ width: 74 }}>
              <span style={{ fontSize: 22, color: "#ffe066", opacity: active ? 1 : 0 }}>▲</span>
              <div className="grid place-items-center font-black text-white"
                   style={{ width: 64, height: 84, fontSize: 54, borderRadius: 14,
                     background: active ? "linear-gradient(180deg,#9b6bff,#6d3bef)" : "#2c2350",
                     border: `4px solid ${active ? "#ffe066" : "#4a3f7a"}`,
                     boxShadow: active ? "0 0 22px rgba(255,224,102,.7)" : "none",
                     textShadow: "0 2px 0 rgba(0,0,0,.4)" }}>
                {picker.digits[i] ?? 0}
              </div>
              <span style={{ fontSize: 22, color: "#ffe066", opacity: active ? 1 : 0 }}>▼</span>
            </div>
          );
        })}
      </div>

      {/* Numeri pop-up message (adaptive/story dialogue) */}
      {numeriMessage && (
        <div className="bg-purple-900/85 border-2 border-purple-400 rounded-xl px-5 py-2 mb-1 max-w-lg text-center"
             style={{ animation: "cq-pop .4s ease-out" }}>
          <span className="text-purple-200 text-sm font-bold">✨ Numeri: </span>
          <span className="text-white text-sm">{numeriMessage}</span>
        </div>
      )}
      <div className="h-7 text-white font-semibold text-base" style={{ textShadow: "0 1px 3px rgba(0,0,0,.6)" }}>
        {hint ? `Numeri: “${hint}”` : offerHint ? "Press Ⓨ and Numeri will help!" : ""}
      </div>
      <div className="text-white/90 font-bold text-sm md:text-base pb-4" style={{ textShadow: "0 1px 3px rgba(0,0,0,.6)" }}>
        ◀ ▶ move&nbsp;&nbsp; ▲ ▼ change&nbsp;&nbsp; Ⓐ submit&nbsp;&nbsp; Ⓨ ask Numeri&nbsp;&nbsp; Ⓑ leave
      </div>

      {reward && (
        <div className="absolute inset-0 grid place-items-center bg-black/55 z-50">
          <div className="flex flex-col items-center gap-3 bg-white/95 rounded-3xl px-10 py-8 max-w-sm"
               style={{ border: "5px solid #ffd700", animation: "cq-pop .5s ease-out" }}>
            <Numeri mood="happy" size={92} />
            <div className="font-black text-3xl" style={{ color: "#7c4dff" }}>Quest complete!</div>
            {/* star rating */}
            <div className="flex gap-2">
              {[0, 1, 2].map((i) => (
                <span key={i} style={{
                  fontSize: 40, filter: i < reward.stars ? "none" : "grayscale(1)",
                  opacity: i < reward.stars ? 1 : 0.3,
                  animation: i < reward.stars ? `cq-star .5s ease-out ${0.15 + i * 0.18}s both` : undefined,
                }}>⭐</span>
              ))}
            </div>
            <div className="flex items-center gap-2 font-black text-2xl" style={{ color: "#d99a00" }}>
              +{reward.crystals} 💎
            </div>
            {reward.cosmetic && (
              <div className="flex items-center gap-2 rounded-2xl px-4 py-2 font-bold"
                   style={{ background: "#eee7ff", color: "#5b3bbf", border: "2px solid #b9a2ff", animation: "cq-pop .5s ease-out .3s both" }}>
                🎁 New: {prettyName(reward.cosmetic)}
              </div>
            )}
            {reward.evolved && <div className="font-bold text-lg" style={{ color: "#1f9d6b" }}>✨ Numeri grew stronger!</div>}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Live counters: show the quantities; the child's guess fills in green. ──────
function Counters({ q, guess, item }: { q: Question | null; guess: number; item: string }) {
  if (!q) return null;
  const cap = 20;

  // missing_b: have `a` (solid), need up to `c`; the child's guess fills toward c.
  if (q.presentation === "missing_b" && "c" in q.given) {
    const have = q.given.a, need = q.given.c;
    if (need <= cap && q.op === "+") {
      return (
        <div className="flex flex-wrap gap-2 justify-center items-center max-w-2xl text-4xl md:text-5xl">
          {Array.from({ length: have }).map((_, i) => <span key={`h${i}`}>{item}</span>)}
          {Array.from({ length: Math.min(guess, Math.max(0, need - have)) }).map((_, i) => (
            <span key={`g${i}`} style={{ animation: "cq-pop .3s ease-out" }}>🟢</span>
          ))}
          {Array.from({ length: Math.max(0, need - have - guess) }).map((_, i) => (
            <span key={`e${i}`} style={{ opacity: 0.3 }}>⬜</span>
          ))}
        </div>
      );
    }
  }

  // result a + b: two groups of items to count.
  if (q.presentation === "result" && "b" in q.given && q.op === "+" && q.given.a + q.given.b <= cap) {
    return (
      <div className="flex flex-wrap gap-2 justify-center items-center max-w-2xl text-4xl md:text-5xl">
        {Array.from({ length: q.given.a }).map((_, i) => <span key={`a${i}`}>{item}</span>)}
        <span className="font-black text-white" style={{ WebkitTextStroke: "2px #1a1040" }}>＋</span>
        {Array.from({ length: q.given.b }).map((_, i) => <span key={`b${i}`}>{item}</span>)}
      </div>
    );
  }

  // result a - b: a items, b crossed out.
  if (q.presentation === "result" && "b" in q.given && q.op === "-" && q.given.a <= cap) {
    const a = q.given.a, b = q.given.b;
    return (
      <div className="flex flex-wrap gap-2 justify-center items-center max-w-2xl text-4xl md:text-5xl">
        {Array.from({ length: a }).map((_, i) => (
          <span key={i} style={{ opacity: i >= a - b ? 0.25 : 1,
            textDecoration: i >= a - b ? "line-through" : "none" }}>{item}</span>
        ))}
      </div>
    );
  }

  // big numbers: the equation, large.
  let eq: string;
  if ("b" in q.given) eq = `${q.given.a} ${q.op} ${q.given.b} = ?`;
  else eq = `${q.given.a} + ? = ${q.given.c}`;
  return (
    <span className="font-black text-white" style={{ fontSize: "clamp(36px,8vw,72px)", WebkitTextStroke: "3px #1a1040" }}>{eq}</span>
  );
}

// ── Live number line: a frog at the child's guess, a star at the goal. ─────────
function NumberLine({ max, you, goal, reached }: { max: number; you: number; goal: number; reached: boolean }) {
  const clampYou = Math.max(0, Math.min(you, max));
  const pct = (n: number) => `${(n / max) * 100}%`;
  const ticks = max <= 12 ? Array.from({ length: max + 1 }, (_, i) => i)
    : Array.from({ length: Math.floor(max / 5) + 1 }, (_, i) => i * 5);
  return (
    <div className="w-full max-w-2xl px-2" style={{ paddingTop: 26, paddingBottom: 10 }}>
      <div style={{ position: "relative", height: 10, background: "rgba(255,255,255,.35)", borderRadius: 999 }}>
        {/* filled to the guess */}
        <div style={{ position: "absolute", left: 0, width: pct(clampYou), height: 10,
          background: reached ? "#46e0a8" : "#ffd34d", borderRadius: 999, transition: "width .18s ease-out" }} />
        {/* ticks */}
        {ticks.map((t) => (
          <div key={t} style={{ position: "absolute", left: pct(t), top: -4, transform: "translateX(-50%)" }}>
            <div style={{ width: 2, height: 18, background: "rgba(255,255,255,.55)" }} />
            <div style={{ fontSize: 11, color: "rgba(255,255,255,.9)", marginTop: 2, transform: "translateX(-50%)",
              position: "absolute", left: "50%", fontWeight: 700, textShadow: "0 1px 2px rgba(0,0,0,.5)" }}>{t}</div>
          </div>
        ))}
        {/* goal star */}
        <div style={{ position: "absolute", left: pct(Math.min(goal, max)), top: -30, transform: "translateX(-50%)", fontSize: 24,
          filter: "drop-shadow(0 2px 2px rgba(0,0,0,.4))" }}>⭐</div>
        {/* you-marker (frog) */}
        <div style={{ position: "absolute", left: pct(clampYou), top: -16, transform: "translateX(-50%)",
          transition: "left .18s ease-out", animation: "cq-hop 1.2s ease-in-out infinite" }}>
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
            <circle cx="15" cy="16" r="11" fill="#63992a" />
            <circle cx="10" cy="9" r="4" fill="#7cbb38" /><circle cx="20" cy="9" r="4" fill="#7cbb38" />
            <circle cx="10" cy="9" r="1.8" fill="#142e05" /><circle cx="20" cy="9" r="1.8" fill="#142e05" />
            <path d="M10 18 Q15 22 20 18" fill="none" stroke="#142e05" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}
