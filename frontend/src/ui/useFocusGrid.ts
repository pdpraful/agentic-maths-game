import { useCallback, useRef, useState } from "react";
import { Action } from "../input/actions";

export function useFocusGrid(ids: string[], columns: number, onActivate?: (id: string) => void) {
  const [index, setIndex] = useState(0);
  // Mirror the index in a ref so Confirm can activate the *current* focus
  // synchronously without doing side effects inside the state updater
  // (updaters must be pure — StrictMode double-invokes them, which would
  // fire onActivate twice and e.g. double-buy a cosmetic).
  const indexRef = useRef(0);
  const last = ids.length - 1;

  const move = useCallback((next: number) => {
    indexRef.current = next;
    setIndex(next);
  }, []);

  const handle = useCallback((a: Action) => {
    const i = indexRef.current;
    switch (a) {
      case Action.Up: move(Math.max(0, i - columns)); break;
      case Action.Down: move(Math.min(last, i + columns)); break;
      case Action.Left: move(Math.max(0, i - 1)); break;
      case Action.Right: move(Math.min(last, i + 1)); break;
      case Action.Confirm: onActivate?.(ids[i]); break;
      default: break;
    }
  }, [ids, columns, last, onActivate, move]);

  return { focusedIndex: index, focusedId: ids[index], handle };
}
