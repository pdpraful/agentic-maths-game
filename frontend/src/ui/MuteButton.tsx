import { useGame } from "../state/store";
import { stopSpeech } from "../audio/speech";

/** Read-aloud on/off toggle. Visible during the whole game (overworld +
 *  challenge), so a parent can mute Numeri's voice anytime. */
export function MuteButton() {
  const muted = useGame((s) => s.muted);
  const setMuted = useGame((s) => s.setMuted);

  return (
    <button
      onClick={() => { const next = !muted; setMuted(next); if (next) stopSpeech(); }}
      aria-label={muted ? "Turn read-aloud on" : "Turn read-aloud off"}
      style={{
        position: "fixed", top: 12, right: 12, zIndex: 60,
        width: 40, height: 40, borderRadius: 999, border: "none",
        background: "rgba(0,0,0,.55)", color: "#fff", fontSize: 20, cursor: "pointer",
        display: "grid", placeItems: "center",
      }}
    >
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
