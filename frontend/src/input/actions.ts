export enum Action {
  Up = "Up", Down = "Down", Left = "Left", Right = "Right",
  Confirm = "Confirm", Cancel = "Cancel", Hint = "Hint", Menu = "Menu",
  ZoomIn = "ZoomIn", ZoomOut = "ZoomOut",
}
export type ActionState = Record<Action, boolean>;
export function emptyState(): ActionState {
  return {
    [Action.Up]: false, [Action.Down]: false, [Action.Left]: false, [Action.Right]: false,
    [Action.Confirm]: false, [Action.Cancel]: false, [Action.Hint]: false, [Action.Menu]: false,
    [Action.ZoomIn]: false, [Action.ZoomOut]: false,
  };
}
