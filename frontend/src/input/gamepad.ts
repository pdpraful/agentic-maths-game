import { Action, emptyState } from "./actions";
import type { ActionState } from "./actions";
const DEADZONE = 0.5;
export function readGamepad(gp: Gamepad): ActionState {
  const s = emptyState();
  const b = gp.buttons;
  const pressed = (i: number) => !!b[i]?.pressed;
  s[Action.Confirm] = pressed(0);
  s[Action.Cancel] = pressed(1);
  s[Action.Hint] = pressed(3);
  s[Action.Menu] = pressed(9);
  s[Action.ZoomIn] = pressed(5);   // RB (right bumper)
  s[Action.ZoomOut] = pressed(4);  // LB (left bumper)
  s[Action.Up] = pressed(12) || gp.axes[1] < -DEADZONE;
  s[Action.Down] = pressed(13) || gp.axes[1] > DEADZONE;
  s[Action.Left] = pressed(14) || gp.axes[0] < -DEADZONE;
  s[Action.Right] = pressed(15) || gp.axes[0] > DEADZONE;
  return s;
}
