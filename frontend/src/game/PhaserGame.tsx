import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { makeConfig } from "./config";
import { useGame } from "../state/store";
import type { InputService } from "../input/inputService";
import type { Api } from "../api/client";

export function PhaserGame({ api, input }: { api: Api; input: InputService }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const game = new Phaser.Game(makeConfig(ref.current));
    game.registry.set("input", input);
    game.registry.set("api", api);
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__phaser = game;

    // When the challenge overlay closes, refresh the active zone scene so quest
    // state (completed quest's banner gone, newly-unlocked quest's banner shown,
    // portal spawned) is reflected — WITHOUT teleporting the hero back to the
    // entry (a full scene.restart would). boot was refreshed by the challenge.
    let prev = useGame.getState().challengeQuestId;
    const unsub = useGame.subscribe((s) => {
      if (prev && !s.challengeQuestId) {
        const sceneName = `Zone${useGame.getState().activeZone}`;
        const scene = game.scene.getScene(sceneName) as
          (Phaser.Scene & { refresh?: () => void }) | null;
        if (scene?.refresh) scene.refresh();
        else scene?.scene.restart();
      }
      prev = s.challengeQuestId;
    });

    return () => { unsub(); game.destroy(true); };
  }, [api, input]);

  return (
    <div
      ref={ref}
      className="h-full w-full grid place-items-center"
      tabIndex={0}
    />
  );
}
