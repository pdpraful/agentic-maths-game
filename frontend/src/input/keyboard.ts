import { Action, emptyState } from "./actions";
import type { ActionState } from "./actions";
const KEY_MAP: Record<string, Action> = {
  ArrowUp: Action.Up, ArrowDown: Action.Down, ArrowLeft: Action.Left, ArrowRight: Action.Right,
  w: Action.Up, s: Action.Down, a: Action.Left, d: Action.Right,
  Enter: Action.Confirm, " ": Action.Confirm,
  Escape: Action.Cancel, Backspace: Action.Cancel,
  h: Action.Hint, H: Action.Hint,
  m: Action.Menu, M: Action.Menu,
  "=": Action.ZoomIn, "+": Action.ZoomIn, "]": Action.ZoomIn,
  "-": Action.ZoomOut, "[": Action.ZoomOut,
};
export class KeyboardTracker {
  private held = new Set<Action>();
  handle(e: KeyboardEvent) {
    const a = KEY_MAP[e.key];
    if (!a) return;
    if (e.type === "keydown") this.held.add(a);
    else if (e.type === "keyup") this.held.delete(a);
  }
  state(): ActionState {
    const s = emptyState();
    this.held.forEach((a) => (s[a] = true));
    return s;
  }
}
