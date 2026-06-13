import { useEffect, useRef, useState } from "react";
import { useFocusGrid } from "./useFocusGrid";
import type { InputService } from "../input/inputService";
import type { Api } from "../api/client";
import { Action } from "../input/actions";
import { useGame } from "../state/store";
import type { CosmeticOut } from "../api/types";

// Shop catalog is not provided by the boot payload — only OWNED cosmetics are
// returned. This screen is equip-only in v1; a separate shop-list endpoint is
// future work.

export function AvatarScreen({ input, api }: { input: InputService; api: Api }) {
  const boot = useGame((s) => s.boot);
  const setBoot = useGame((s) => s.setBoot);
  const setScreen = useGame((s) => s.setScreen);
  const crystals = useGame((s) => s.boot?.profile.crystals ?? 0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cosmetics: CosmeticOut[] = boot?.cosmetics ?? [];
  // Build focus IDs: one per cosmetic item_id, plus "back"
  const ids = [...cosmetics.map((c) => c.item_id), "back"];

  const grid = useFocusGrid(ids, 1, async (id) => {
    if (id === "back") { setScreen("menu"); return; }
    const item = cosmetics.find((c) => c.item_id === id);
    if (!item) return;
    if (item.equipped) return; // already equipped, no-op
    try {
      setErrorMsg(null);
      await api.equip(id);
      const updated = await api.getProfile();
      setBoot(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setTimeout(() => setErrorMsg(null), 3000);
    }
  });

  // One onPress listener for the life of the screen (see MenuScreen note).
  const handlerRef = useRef<(a: Action) => void>(() => {});
  handlerRef.current = (a: Action) => {
    if (useGame.getState().screen !== "avatar") return;
    if (a === Action.Cancel) { setScreen("menu"); return; }
    grid.handle(a);
  };
  useEffect(() => input.onPress((a) => handlerRef.current(a)), [input]);

  return (
    <div className="h-full flex flex-col text-white p-8 gap-4">
      <div className="flex items-baseline gap-4">
        <h2 className="text-3xl font-bold">Avatar</h2>
        <span className="text-indigo-300 text-sm">Crystals: {crystals}</span>
      </div>

      {errorMsg && (
        <div className="bg-red-800 text-red-100 rounded-lg px-4 py-2 text-sm">
          {errorMsg}
        </div>
      )}

      {boot === null ? (
        <p className="text-gray-400">Loading…</p>
      ) : cosmetics.length === 0 ? (
        <p className="text-gray-400">No cosmetics owned yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {cosmetics.map((item) => (
            <li
              key={item.item_id}
              className={
                "flex gap-3 items-center rounded-lg px-3 py-2 transition-colors " +
                (grid.focusedId === item.item_id
                  ? "bg-indigo-700 ring-2 ring-indigo-300"
                  : "bg-gray-800")
              }
            >
              <span className="font-medium">{item.label}</span>
              <span className="text-xs text-gray-400">({item.slot})</span>
              {item.equipped && (
                <span className="ml-auto text-green-400 text-xs font-semibold">equipped</span>
              )}
              {!item.equipped && grid.focusedId === item.item_id && (
                <span className="ml-auto text-indigo-300 text-xs">Press Ⓐ to equip</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Back row */}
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
