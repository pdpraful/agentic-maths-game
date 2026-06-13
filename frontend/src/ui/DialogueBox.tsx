import { useEffect } from "react";
import { useGame } from "../state/store";
import type { InputService } from "../input/inputService";
import { Action } from "../input/actions";

/**
 * Controller-friendly dialogue overlay that shows NPC name + text over the
 * Phaser canvas. Dismisses on Cancel action (B / Escape / Backspace).
 * No mouse required.
 */
export function DialogueBox({ input }: { input: InputService }) {
  const dialogueOpen = useGame((s) => s.dialogueOpen);
  const closeDialogue = useGame((s) => s.closeDialogue);

  // Listen for Cancel press to dismiss dialogue
  useEffect(() => {
    if (!dialogueOpen) return;
    const off = input.onPress((a: Action) => {
      if (a === Action.Cancel) closeDialogue();
    });
    return off;
  }, [dialogueOpen, input, closeDialogue]);

  if (!dialogueOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: 40,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 60,
      }}
      className="pointer-events-none w-[90vw] max-w-lg"
    >
      <div className="bg-gray-900/90 border-2 border-amber-400 rounded-xl px-6 py-4 shadow-lg">
        <p className="text-amber-300 font-bold text-sm mb-1">
          {dialogueOpen.npcName}
        </p>
        <p className="text-white text-base leading-relaxed">
          {dialogueOpen.text}
        </p>
        <p className="text-gray-400 text-xs mt-3 text-right">
          Press Ⓑ / Escape to close
        </p>
      </div>
    </div>
  );
}
