import { useEffect, useRef, useState, type ReactNode } from "react";
import { useGame } from "../state/store";

/**
 * Overworld HUD: resource counters (top-left) + a zone-progress ribbon
 * (bottom-center) so the child always knows "what I have" and "how far I am".
 * React overlay (not Phaser) so it stays put under camera zoom. Hidden while a
 * challenge or dialogue overlay is open.
 */
export function OverworldHud() {
  const boot = useGame((s) => s.boot);
  const sparkles = useGame((s) => s.sparkles);
  const activeZone = useGame((s) => s.activeZone);
  const zoneStates = useGame((s) => s.zoneStates);
  const challengeQuestId = useGame((s) => s.challengeQuestId);
  const dialogueOpen = useGame((s) => s.dialogueOpen);

  const [pop, setPop] = useState(false);
  const prev = useRef(sparkles);
  useEffect(() => {
    if (sparkles > prev.current) { setPop(true); const t = setTimeout(() => setPop(false), 320); return () => clearTimeout(t); }
    prev.current = sparkles;
  }, [sparkles]);
  prev.current = sparkles;

  if (challengeQuestId || dialogueOpen) return null;

  const crystals = boot?.profile.crystals ?? 0;
  const zones = (zoneStates.length ? zoneStates : boot?.zones ?? []).slice().sort((a, b) => a.zone - b.zone);
  const here = zones.find((z) => z.zone === activeZone);
  const zoneQuests = boot?.quests.filter((q) => q.zone === activeZone) ?? [];
  const done = zoneQuests.filter((q) => q.status === "complete").length;

  return (
    <>
      {/* counters */}
      <div style={{ position: "fixed", top: 12, left: 12, zIndex: 50, display: "flex", gap: 8 }}
           className="pointer-events-none select-none">
        <Chip pop={pop}>✨ {sparkles}</Chip>
        <Chip>💎 {crystals}</Chip>
      </div>

      {/* zone ribbon */}
      {zones.length > 0 && (
        <div style={{ position: "fixed", bottom: 12, left: "50%", transform: "translateX(-50%)", zIndex: 50 }}
             className="pointer-events-none select-none flex items-center gap-2 bg-black/70 rounded-full px-4 py-1.5">
          {zones.map((z) => {
            const color = z.status === "complete" ? "#46e0a8" : z.zone === activeZone ? "#ffe14d" : "rgba(255,255,255,.28)";
            return (
              <span key={z.zone} style={{
                width: 12, height: 12, borderRadius: "50%", background: color,
                boxShadow: z.zone === activeZone ? "0 0 7px #ffe14d" : "none",
              }} />
            );
          })}
          <span className="text-emerald-100 text-xs md:text-sm font-semibold ml-1">
            {here?.name ?? "Crystal Valley"}{zoneQuests.length ? ` · ${done}/${zoneQuests.length}` : ""}
          </span>
        </div>
      )}
    </>
  );
}

function Chip({ children, pop }: { children: ReactNode; pop?: boolean }) {
  return (
    <span style={{
      background: "rgba(0,0,0,.55)", borderRadius: 999, padding: "5px 13px",
      color: "#fff", fontWeight: 800, fontSize: 17,
      transform: pop ? "scale(1.25)" : "scale(1)", transition: "transform .18s ease-out",
      display: "inline-block",
    }}>{children}</span>
  );
}
