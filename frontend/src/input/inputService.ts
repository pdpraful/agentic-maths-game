import { Action, emptyState } from "./actions";
import type { ActionState } from "./actions";
import { KeyboardTracker } from "./keyboard";
import { readGamepad } from "./gamepad";

type PressHandler = (a: Action) => void;
type GamepadSource = () => (Gamepad | null)[];
const ALL_ACTIONS = Object.values(Action);

export class InputService {
  private kb = new KeyboardTracker();
  private prev = emptyState();
  private current = emptyState();
  private pressHandlers: PressHandler[] = [];

  constructor(private gamepads: GamepadSource = () => navigator.getGamepads?.() ?? []) {}

  attachKeyboard(target: Window | HTMLElement = window) {
    const h = (e: Event) => this.kb.handle(e as KeyboardEvent);
    target.addEventListener("keydown", h);
    target.addEventListener("keyup", h);
    return () => {
      target.removeEventListener("keydown", h);
      target.removeEventListener("keyup", h);
    };
  }

  /** Returns an unsubscribe fn — call it to remove the handler (e.g. on scene
   *  shutdown / component unmount), since this service outlives them. */
  onPress(fn: PressHandler): () => void {
    this.pressHandlers.push(fn);
    return () => {
      const i = this.pressHandlers.indexOf(fn);
      if (i >= 0) this.pressHandlers.splice(i, 1);
    };
  }

  feedKeyForTest(type: "keydown" | "keyup", key: string) {
    this.kb.handle({ type, key } as KeyboardEvent);
  }

  state(): ActionState { return this.current; }

  poll() {
    const merged = this.kb.state();
    for (const gp of this.gamepads()) {
      if (!gp) continue;
      const g = readGamepad(gp);
      for (const a of ALL_ACTIONS) merged[a] = merged[a] || g[a];
    }
    for (const a of ALL_ACTIONS) {
      if (merged[a] && !this.prev[a]) this.pressHandlers.forEach((fn) => fn(a));
    }
    this.prev = merged;
    this.current = merged;
  }
}
