import { useEffect, useRef, useState } from "react";
import { useGame } from "./state/store";
import { Api, apiBase } from "./api/client";
import { InputService } from "./input/inputService";
import { RetryQueue } from "./state/retryQueue";
import { TitleScreen } from "./ui/TitleScreen";
import { AvatarScreen } from "./ui/AvatarScreen";
import { CollectionScreen } from "./ui/CollectionScreen";
import { QuestLog } from "./ui/QuestLog";
import { MenuScreen } from "./ui/MenuScreen";
import { ObjectiveHud } from "./ui/ObjectiveHud";
import { OverworldHud } from "./ui/OverworldHud";
import { ChallengeScreen } from "./ui/ChallengeScreen";
import { PhaserGame } from "./game/PhaserGame";
import { DialogueBox } from "./ui/DialogueBox";
import { VictoryScreen } from "./ui/VictoryScreen";
import { MuteButton } from "./ui/MuteButton";
import { Coachmarks } from "./ui/Coachmarks";

const api = new Api(apiBase());
const queue = new RetryQueue();

// Dev-only handles so the running app can be driven from the console / e2e
// (stripped from production builds by Vite's import.meta.env.DEV dead-code elim).
if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { __api: api, __game: useGame });

export default function App() {
  const screen = useGame((s) => s.screen);
  const setBoot = useGame((s) => s.setBoot);
  const challengeQuestId = useGame((s) => s.challengeQuestId);
  const closeChallenge = useGame((s) => s.closeChallenge);
  const inputRef = useRef<InputService | null>(null);
  if (!inputRef.current) inputRef.current = new InputService();
  const input = inputRef.current;
  const [coachDone, setCoachDone] = useState(() => {
    try { return localStorage.getItem("cv_coach_seen") === "1"; } catch { return false; }
  });

  // Single keyboard listener + rAF poll loop for the entire app lifetime
  useEffect(() => {
    const detach = input.attachKeyboard(window);
    let raf = 0;
    const loop = () => { input.poll(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); detach(); };
  }, [input]);

  // Load boot payload on mount
  useEffect(() => { api.getProfile().then(setBoot).catch(console.error); }, [setBoot]);

  // Flush queued attempts when connectivity returns (or on mount)
  useEffect(() => {
    const flush = () => queue.flush((b) => api.postAttempt(b)).catch(console.error);
    window.addEventListener("online", flush);
    flush();
    return () => window.removeEventListener("online", flush);
  }, []);

  return (
    <div className="h-full">
      {screen === "title"      && <TitleScreen input={input} />}
      {screen === "avatar"     && <AvatarScreen input={input} api={api} />}
      {screen === "collection" && <CollectionScreen input={input} />}
      {screen === "quests"     && <QuestLog input={input} />}
      {screen === "menu"       && <MenuScreen input={input} />}
      {screen === "game"       && <PhaserGame api={api} input={input} />}
      {screen === "game"       && <ObjectiveHud />}
      {screen === "game"       && <OverworldHud />}
      {screen === "game" && challengeQuestId && (
        <ChallengeScreen input={input} api={api} questId={challengeQuestId} onDone={closeChallenge} />
      )}
      {screen === "game" && <DialogueBox input={input} />}
      {screen === "game" && <MuteButton />}
      {screen === "game" && !coachDone && <Coachmarks input={input} onDone={() => setCoachDone(true)} />}
      {screen === "victory"   && <VictoryScreen input={input} />}
    </div>
  );
}
