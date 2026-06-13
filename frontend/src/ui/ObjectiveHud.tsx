import { useEffect, useRef } from "react";
import { useGame } from "../state/store";
import { Numeri } from "./Numeri";
import { speak } from "../audio/speech";

/**
 * Icon-first objective chip over the Phaser canvas. Designed for a young /
 * pre-fluent reader: Numeri's face + a verb + the target's name pill + an
 * arrow + the Ⓐ button glyph, instead of a long sentence. Zone-aware.
 */
export function ObjectiveHud() {
  const boot = useGame((s) => s.boot);
  const challengeQuestId = useGame((s) => s.challengeQuestId);
  const dialogueOpen = useGame((s) => s.dialogueOpen);
  const activeZone = useGame((s) => s.activeZone);

  const zoneQuests = boot?.quests.filter((q) => q.zone === activeZone) ?? [];
  const active = zoneQuests.find((q) => q.status === "active");
  const available = zoneQuests.find((q) => q.status === "available");
  const target = active ?? available;
  const verb = active ? "Continue with" : "Find";

  // Read the objective aloud whenever it changes (pre-reader friendly).
  const phrase = target ? `${verb} ${target.npc_name}!` : "Let's explore! Use the arrows to walk.";
  const lastSpoken = useRef("");
  useEffect(() => {
    if (!challengeQuestId && !dialogueOpen && phrase !== lastSpoken.current) {
      lastSpoken.current = phrase;
      speak(phrase);
    }
  }, [phrase, challengeQuestId, dialogueOpen]);

  if (challengeQuestId || dialogueOpen) return null;

  return (
    <div
      style={{ position: "fixed", top: 10, left: "50%", transform: "translateX(-50%)", zIndex: 50 }}
      className="pointer-events-none flex items-center gap-2 bg-black/70 rounded-full pl-1 pr-3 py-1 max-w-[92vw]"
    >
      <Numeri mood="idle" size={30} />
      {target ? (
        <>
          <span className="text-white font-semibold text-sm md:text-base">{verb}</span>
          <span className="bg-amber-300 text-amber-900 font-bold text-sm md:text-base rounded-md px-2 py-0.5">
            {target.npc_name}
          </span>
          <span className="text-white/70 font-black">›››</span>
          <span className="bg-emerald-500 text-white font-bold text-sm rounded-md px-2 py-0.5">Ⓐ</span>
        </>
      ) : (
        <span className="text-white font-semibold text-sm md:text-base">Explore! ◀▶▲▼ to walk</span>
      )}
    </div>
  );
}
