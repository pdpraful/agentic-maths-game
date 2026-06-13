import { useEffect, useRef } from "react";
import { useFocusGrid } from "./useFocusGrid";
import type { InputService } from "../input/inputService";
import { Action } from "../input/actions";
import { useGame } from "../state/store";
import type { QuestStateOut } from "../api/types";

const STATUS_COLORS: Record<QuestStateOut["status"], string> = {
  locked:    "text-gray-500",
  available: "text-yellow-400",
  active:    "text-blue-400",
  complete:  "text-green-400",
};

const STATUS_LABELS: Record<QuestStateOut["status"], string> = {
  locked:    "Locked",
  available: "Available",
  active:    "Active",
  complete:  "Complete",
};

export function QuestLog({ input }: { input: InputService }) {
  const boot = useGame((s) => s.boot);
  const setScreen = useGame((s) => s.setScreen);

  const grid = useFocusGrid(["back"], 1, (id) => {
    if (id === "back") setScreen("menu");
  });

  // One onPress listener for the life of the screen (see MenuScreen note).
  const handlerRef = useRef<(a: Action) => void>(() => {});
  handlerRef.current = (a: Action) => {
    if (useGame.getState().screen !== "quests") return;
    if (a === Action.Cancel) { setScreen("menu"); return; }
    grid.handle(a);
  };
  useEffect(() => input.onPress((a) => handlerRef.current(a)), [input]);

  const quests = boot?.quests ?? [];

  // Group by zone number
  const byZone = new Map<number, QuestStateOut[]>();
  for (const q of quests) {
    const list = byZone.get(q.zone) ?? [];
    list.push(q);
    byZone.set(q.zone, list);
  }
  const zones = Array.from(byZone.keys()).sort((a, b) => a - b);

  return (
    <div className="h-full flex flex-col text-white p-8 gap-4 overflow-y-auto">
      <h2 className="text-3xl font-bold">Quest Log</h2>

      {boot === null ? (
        <p className="text-gray-400">Loading…</p>
      ) : quests.length === 0 ? (
        <p className="text-gray-400">No quests yet.</p>
      ) : (
        <div className="flex flex-col gap-6">
          {zones.map((zone) => (
            <section key={zone}>
              <h3 className="text-lg font-semibold text-indigo-300 mb-2">Zone {zone}</h3>
              <ul className="flex flex-col gap-2">
                {byZone.get(zone)!.map((q) => (
                  <li
                    key={q.quest_id}
                    className="bg-gray-800 rounded-lg px-3 py-2 flex gap-3 items-center"
                  >
                    <div className="flex flex-col flex-1">
                      <span className="font-medium text-sm">{q.npc_name}</span>
                      <span className="text-xs text-gray-400">{q.quest_id}</span>
                    </div>
                    <span className={`text-xs font-semibold ${STATUS_COLORS[q.status]}`}>
                      {STATUS_LABELS[q.status]}
                    </span>
                    {(q.status === "active" || q.status === "complete") && (
                      <span className="text-xs text-gray-400">
                        {q.correct_count}/{q.challenge_count}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <button
        className={
          "mt-auto px-6 py-3 rounded-xl text-xl w-fit transition-colors " +
          (grid.focusedId === "back" ? "bg-indigo-600 ring-2 ring-indigo-300" : "bg-gray-600")
        }
        onClick={() => setScreen("menu")}
      >
        Back (Ⓑ)
      </button>
    </div>
  );
}
