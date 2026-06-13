import { Action } from "../input/actions";

export interface PickerState {
  digits: number[];
  cursor: number;
  confirmed: boolean;
}

export function initPicker(opts: { maxDigits: number; start?: number[] }): PickerState {
  const digits = opts.start ?? Array(opts.maxDigits).fill(0);
  return { digits: [...digits], cursor: 0, confirmed: false };
}

export function pickerValue(st: PickerState): number {
  return st.digits.reduce((acc, d) => acc * 10 + d, 0);
}

export function reducePicker(st: PickerState, a: Action): PickerState {
  const digits = [...st.digits];
  switch (a) {
    case Action.Up:
      digits[st.cursor] = (digits[st.cursor] + 1) % 10;
      return { ...st, digits };
    case Action.Down:
      digits[st.cursor] = (digits[st.cursor] + 9) % 10;
      return { ...st, digits };
    case Action.Left:
      return { ...st, cursor: Math.max(0, st.cursor - 1) };
    case Action.Right:
      return { ...st, cursor: Math.min(st.digits.length - 1, st.cursor + 1) };
    case Action.Confirm:
      return { ...st, confirmed: true };
    default:
      return st;
  }
}
