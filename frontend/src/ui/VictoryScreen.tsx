import { useEffect } from "react";
import { useGame } from "../state/store";
import type { InputService } from "../input/inputService";
import { Action } from "../input/actions";
import { Numeri } from "./Numeri";
import { playFanfare } from "../game/audio/sfx";

const prettyName = (id: string) => id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Victory celebration — shown after the final zone. Confetti, fanfare, a proud
 * Numeri, the crystal tally, and the sticker board the child filled along the way.
 */
export function VictoryScreen({ input }: { input: InputService }) {
  const setScreen = useGame((s) => s.setScreen);
  const boot = useGame((s) => s.boot);
  const crystals = boot?.profile.crystals ?? 0;
  const collection = boot?.collection ?? [];
  const numeriStage = boot?.companions.find((c) => c.id === "numeri")?.stage ?? 1;

  useEffect(() => {
    playFanfare();
    const off = input.onPress((a: Action) => {
      if (a === Action.Confirm) setScreen("title");
    });
    return off;
  }, [input, setScreen]);

  return (
    <div className="h-full w-full flex flex-col items-center justify-center text-white overflow-hidden"
         style={{ background: "linear-gradient(180deg,#4527a0 0%,#5e35b1 45%,#3949ab 100%)" }}>
      <style>{`
        @keyframes vc-fall{0%{transform:translateY(-40px) rotate(0);opacity:1}100%{transform:translateY(640px) rotate(720deg);opacity:0}}
        @keyframes vc-pop{0%{transform:scale(.3);opacity:0}60%{transform:scale(1.15)}100%{transform:scale(1);opacity:1}}
        @keyframes vc-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
      `}</style>

      {/* confetti */}
      <div className="pointer-events-none absolute inset-0">
        {Array.from({ length: 44 }).map((_, i) => {
          const colors = ["#ffd34d", "#ff7eb6", "#5dd7a5", "#6ea8ff", "#c08bff", "#ff9f6e"];
          const left = (i * 37 + 5) % 100;
          const size = 7 + (i % 4) * 4;
          return (
            <span key={i} style={{
              position: "absolute", top: -20, left: `${left}%`, width: size, height: size,
              background: colors[i % colors.length], borderRadius: i % 2 ? "50%" : 2,
              animation: `vc-fall ${2 + (i % 6) * 0.3}s linear ${(i % 9) * 0.18}s infinite`,
            }} />
          );
        })}
      </div>

      <div className="relative z-10 flex flex-col items-center gap-4 px-6 text-center">
        <div style={{ animation: "vc-bob 2.4s ease-in-out infinite" }}>
          <Numeri mood="happy" size={120} />
        </div>
        <h1 className="text-5xl md:text-6xl font-black drop-shadow-lg" style={{ animation: "vc-pop .6s ease-out" }}>
          You did it!
        </h1>
        <p className="text-xl text-purple-100 max-w-md">
          You finished all of Crystal Valley with Numeri!
        </p>
        <p className="text-base text-purple-200">
          Sunny Meadow ✓ &nbsp; River Crossing ✓ &nbsp; Crystal Cave ✓
        </p>

        {/* tallies */}
        <div className="flex gap-3 mt-1">
          <Stat icon="💎" label="crystals" value={crystals} />
          <Stat icon="✨" label="Numeri" value={`lvl ${numeriStage}`} />
          <Stat icon="🏅" label="treasures" value={collection.length} />
        </div>

        {/* sticker board */}
        {collection.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 justify-center max-w-lg">
            {collection.map((key, i) => (
              <div key={key} className="flex items-center gap-1 rounded-full px-3 py-1 text-sm font-bold"
                   style={{ background: "rgba(255,255,255,.16)", border: "1.5px solid rgba(255,255,255,.4)",
                     animation: `vc-pop .4s ease-out ${0.3 + i * 0.07}s both` }}>
                <span>🏅</span>{prettyName(key)}
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 text-lg text-indigo-200" style={{ animation: "vc-bob 1.6s ease-in-out infinite" }}>
          Press Ⓐ / Enter to play again
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: string; label: string; value: number | string }) {
  return (
    <div className="flex flex-col items-center rounded-2xl px-5 py-3"
         style={{ background: "rgba(255,255,255,.14)", border: "1.5px solid rgba(255,255,255,.3)" }}>
      <div className="text-2xl font-black">{icon} {value}</div>
      <div className="text-xs text-purple-200 mt-0.5">{label}</div>
    </div>
  );
}
