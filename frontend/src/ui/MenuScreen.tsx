import { useEffect, useRef } from "react";
import { useFocusGrid } from "./useFocusGrid";
import type { InputService } from "../input/inputService";
import { Action } from "../input/actions";
import { useGame } from "../state/store";

const MENU_ITEMS = [
  { id: "avatar",     label: "Avatar" },
  { id: "collection", label: "Collection" },
  { id: "quests",     label: "Quests" },
  { id: "resume",     label: "Resume Game" },
];

const IDS = MENU_ITEMS.map((m) => m.id);

export function MenuScreen({ input }: { input: InputService }) {
  const setScreen = useGame((s) => s.setScreen);
  const crystals = useGame((s) => s.boot?.profile.crystals ?? 0);

  const grid = useFocusGrid(IDS, 1, (id) => {
    if (id === "resume") setScreen("game");
    else setScreen(id as "avatar" | "collection" | "quests");
  });

  // Keep the latest handler in a ref so we register exactly ONE onPress
  // listener (on mount) and remove it on unmount. Registering with `grid` in
  // deps would re-subscribe every render (grid is a fresh object), stacking
  // handlers so one keypress moves focus several steps.
  const handlerRef = useRef<(a: Action) => void>(() => {});
  handlerRef.current = (a: Action) => {
    if (useGame.getState().screen !== "menu") return;
    if (a === Action.Cancel) { setScreen("game"); return; }
    grid.handle(a);
  };
  useEffect(() => input.onPress((a) => handlerRef.current(a)), [input]);

  return (
    <div className="h-full flex flex-col items-center justify-center text-white gap-2 p-8">
      <h2 className="text-4xl font-black mb-4">Menu</h2>
      <p className="text-indigo-300 text-sm mb-6">Crystals: {crystals}</p>
      <ul className="flex flex-col gap-3 w-64">
        {MENU_ITEMS.map((item) => (
          <li key={item.id}>
            <button
              className={
                "w-full px-6 py-3 rounded-xl text-lg font-semibold transition-colors " +
                (grid.focusedId === item.id
                  ? "bg-indigo-600 text-white ring-2 ring-indigo-300"
                  : "bg-gray-700 text-gray-200 hover:bg-gray-600")
              }
              onClick={() => {
                if (item.id === "resume") setScreen("game");
                else setScreen(item.id as "avatar" | "collection" | "quests");
              }}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-xs text-gray-500">Press Ⓑ or M to resume</p>
    </div>
  );
}
