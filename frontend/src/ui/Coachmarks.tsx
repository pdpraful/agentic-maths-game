import { useEffect, useRef, useState } from "react";
import type { InputService } from "../input/inputService";
import { Action } from "../input/actions";
import { Numeri } from "./Numeri";
import { speak } from "../audio/speech";

const STEPS = [
  { glyph: "◀ ▶ ▲ ▼", title: "Walk around!", say: "Use the arrows or the stick to walk around." },
  { glyph: "➤", title: "Follow the arrow", say: "Follow the yellow arrow to find your friend." },
  { glyph: "Ⓐ", title: "Press the A button", say: "Stand on the glowing spot, then press A to start." },
];

/** First-run, ~10s intro: walk → follow the arrow → press Ⓐ. Shown once
 *  (localStorage gate handled by the parent). Spoken aloud for pre-readers;
 *  advances on Ⓐ/Enter or auto every few seconds; Ⓑ/Esc skips. */
export function Coachmarks({ input, onDone }: { input: InputService; onDone: () => void }) {
  const [i, setI] = useState(0);
  const iRef = useRef(0);
  iRef.current = i;

  const finish = () => { try { localStorage.setItem("cv_coach_seen", "1"); } catch { /* ignore */ } onDone(); };
  const next = () => { if (iRef.current >= STEPS.length - 1) finish(); else setI(iRef.current + 1); };

  useEffect(() => { speak(STEPS[i].say); }, [i]);                       // read the tip aloud
  useEffect(() => { const t = setTimeout(next, 3800); return () => clearTimeout(t); }, [i]); // auto-advance
  useEffect(() => input.onPress((a) => {
    if (a === Action.Confirm) next();
    else if (a === Action.Cancel) finish();
  }), [input]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = STEPS[i];
  return (
    <div className="fixed inset-0 grid place-items-center" style={{ zIndex: 70, background: "rgba(0,0,0,.55)" }}>
      <div className="flex flex-col items-center gap-3 bg-white rounded-3xl px-10 py-8 mx-4 text-center"
           style={{ border: "5px solid #7c4dff", maxWidth: 360, animation: "cmk-pop .35s ease-out" }}>
        <style>{`@keyframes cmk-pop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.06)}100%{transform:scale(1);opacity:1}}`}</style>
        <Numeri mood="happy" size={72} />
        <div style={{ fontSize: 34, fontWeight: 900, color: "#5b3bbf", letterSpacing: 1 }}>{s.glyph}</div>
        <div className="font-black text-2xl" style={{ color: "#2c2350" }}>{s.title}</div>
        <div className="flex gap-2 mt-1">
          {STEPS.map((_, k) => (
            <span key={k} style={{ width: 10, height: 10, borderRadius: 999, background: k === i ? "#7c4dff" : "#d6ccf5" }} />
          ))}
        </div>
        <button onClick={next}
          className="mt-2 font-black text-white text-lg rounded-2xl px-8 py-2"
          style={{ background: "linear-gradient(180deg,#9b6bff,#6d3bef)", border: "none", cursor: "pointer" }}>
          {i === STEPS.length - 1 ? "Let's go!" : "Next ▶"}
        </button>
        <button onClick={finish} className="text-sm text-gray-400" style={{ background: "none", border: "none", cursor: "pointer" }}>
          skip
        </button>
      </div>
    </div>
  );
}
