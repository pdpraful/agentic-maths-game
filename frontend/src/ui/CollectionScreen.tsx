import { useEffect, useRef } from "react";
import { useFocusGrid } from "./useFocusGrid";
import type { InputService } from "../input/inputService";
import { Action } from "../input/actions";
import { useGame } from "../state/store";

export function CollectionScreen({ input }: { input: InputService }) {
  const boot = useGame((s) => s.boot);
  const setScreen = useGame((s) => s.setScreen);

  const grid = useFocusGrid(["back"], 1, (id) => {
    if (id === "back") setScreen("menu");
  });

  // One onPress listener for the life of the screen (see MenuScreen note).
  const handlerRef = useRef<(a: Action) => void>(() => {});
  handlerRef.current = (a: Action) => {
    if (useGame.getState().screen !== "collection") return;
    if (a === Action.Cancel) { setScreen("menu"); return; }
    grid.handle(a);
  };
  useEffect(() => input.onPress((a) => handlerRef.current(a)), [input]);

  const collection = boot?.collection ?? [];

  return (
    <div className="h-full flex flex-col text-white p-8 gap-4">
      <h2 className="text-3xl font-bold">Collection</h2>
      <p className="text-indigo-300 text-sm">
        {collection.length} item{collection.length !== 1 ? "s" : ""} found
      </p>

      {boot === null ? (
        <p className="text-gray-400">Loading…</p>
      ) : collection.length === 0 ? (
        <p className="text-gray-400">Nothing collected yet. Keep exploring!</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {collection.map((key: string) => (
            <li key={key} className="bg-gray-800 rounded-lg px-3 py-2 font-medium">
              {key}
            </li>
          ))}
        </ul>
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
