import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { ZoneScene } from "./scenes/ZoneScene";

export function makeConfig(parent: HTMLElement): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#6db84a",
    pixelArt: true,
    render: { pixelArt: true, antialias: false, roundPixels: true },
    // Bigger framebuffer = FIT stretches the canvas far less on a real display,
    // so the 16px pixel-art reads crisp instead of mushy. World scale is set by
    // the camera zoom in ZoneScene, NOT by this resolution.
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: 1280,
      height: 720,
    },
    scene: [BootScene, new ZoneScene(1), new ZoneScene(2), new ZoneScene(3)],
  };
}
