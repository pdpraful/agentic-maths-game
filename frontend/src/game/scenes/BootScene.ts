import Phaser from "phaser";
import { useGame } from "../../state/store";
import { AudioManager } from "../audio/AudioManager";

// Tiny Swords (Pixel Frog, CC0). Full free pack — terrain, buildings, units,
// decorations. 64px terrain tiles, 192px unit frames, 128px props/buildings.
const TS = "/assets/tinyswords";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  preload() {
    // ── Terrain ──────────────────────────────────────────────────────────────
    // Grass tilemap: 9 cols × 6 rows of 64px. Top 3 rows = island surface edges,
    // bottom 3 rows = cliff/elevation faces.
    this.load.spritesheet("tilemap_grass", `${TS}/tilemap_grass.png`, { frameWidth: 64, frameHeight: 64 });
    // Sand tilemap (same layout as grass — for paths/beach).
    this.load.spritesheet("tilemap_sand", `${TS}/tilemap_sand.png`, { frameWidth: 64, frameHeight: 64 });
    // Legacy ground sheet (still used for seamless fill where needed).
    this.load.spritesheet("ground", `${TS}/ground.png`, { frameWidth: 64, frameHeight: 64 });
    // Water background (single 64×64 tile, tiled underneath everything).
    this.load.image("water_bg", `${TS}/water_bg.png`);
    // Water foam: 48 cols × 3 rows of 64px (animated edge foam).
    this.load.spritesheet("water_foam", `${TS}/water_foam.png`, { frameWidth: 64, frameHeight: 64 });
    // Shadow: 3×3 of 64px (cliff shadow below elevated terrain).
    this.load.spritesheet("shadow", `${TS}/shadow.png`, { frameWidth: 64, frameHeight: 64 });

    // ── Buildings ────────────────────────────────────────────────────────────
    this.load.image("castle_blue", `${TS}/castle_blue.png`);
    this.load.image("house1_blue", `${TS}/house1_blue.png`);
    this.load.image("house2_blue", `${TS}/house2_blue.png`);
    this.load.image("house3_blue", `${TS}/house3_blue.png`);
    this.load.image("house1_red", `${TS}/house1_red.png`);
    this.load.image("house2_red", `${TS}/house2_red.png`);
    this.load.image("tower_blue", `${TS}/tower_blue.png`);

    // ── Units (192px frames) ─────────────────────────────────────────────────
    // Old 6×6 grid pawn sheets (hero/NPC idle — kept for backward compat).
    this.load.spritesheet("pawn_blue", `${TS}/pawn_blue.png`, { frameWidth: 192, frameHeight: 192 });
    this.load.spritesheet("pawn_red", `${TS}/pawn_red.png`, { frameWidth: 192, frameHeight: 192 });
    // Run animations (single row, 6 frames of 192px).
    this.load.spritesheet("pawn_blue_run", `${TS}/pawn_blue_run.png`, { frameWidth: 192, frameHeight: 192 });
    this.load.spritesheet("pawn_red_run", `${TS}/pawn_red_run.png`, { frameWidth: 192, frameHeight: 192 });
    // Warrior (for NPC variety).
    this.load.spritesheet("warrior_blue", `${TS}/warrior_blue.png`, { frameWidth: 192, frameHeight: 192 });
    // Tree (4×3 of 192px).
    this.load.spritesheet("tree", `${TS}/tree.png`, { frameWidth: 192, frameHeight: 192 });
    // Sheep (8×1 of 128px).
    this.load.spritesheet("sheep", `${TS}/sheep_idle.png`, { frameWidth: 128, frameHeight: 128 });

    // ── Decorations ──────────────────────────────────────────────────────────
    // Bushes (8 frames × 128px wide each, 128px tall).
    this.load.spritesheet("bush1", `${TS}/bush1.png`, { frameWidth: 128, frameHeight: 128 });
    this.load.spritesheet("bush2", `${TS}/bush2.png`, { frameWidth: 128, frameHeight: 128 });
    this.load.spritesheet("bush3", `${TS}/bush3.png`, { frameWidth: 128, frameHeight: 128 });
    // Rocks (64×64 static).
    this.load.image("rock1", `${TS}/rock1.png`);
    this.load.image("rock2", `${TS}/rock2.png`);
    this.load.image("rock3", `${TS}/rock3.png`);
    this.load.image("rock4", `${TS}/rock4.png`);
    // Clouds (576×256 — decorative background).
    this.load.image("cloud1", `${TS}/cloud1.png`);
    this.load.image("cloud2", `${TS}/cloud2.png`);
    this.load.image("cloud3", `${TS}/cloud3.png`);
    // Water rocks (1024×64 strips, 16 frames of 64px).
    this.load.spritesheet("water_rocks1", `${TS}/water_rocks1.png`, { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet("water_rocks2", `${TS}/water_rocks2.png`, { frameWidth: 64, frameHeight: 64 });
    // Gold/treasure
    this.load.image("gold", `${TS}/gold.png`);
    this.load.image("gold_resource", `${TS}/gold_resource.png`);

    // ── Audio ────────────────────────────────────────────────────────────────
    // NOTE: public/assets/audio/ is currently EMPTY. Loading these missing files
    // produced 21 "Unable to decode audio data" console errors (Phaser tries to
    // decode Vite's index.html fallback). They are commented out until real CC0
    // audio is added — drop the .mp3s into public/assets/audio/ and uncomment.
    // The AudioManager guards with cache.audio.exists(), so play calls no-op
    // meanwhile; in-challenge SFX use the WebAudio synth (game/audio/sfx.ts).
    //
    // this.load.audio("music_sunny_meadow", "/assets/audio/music_sunny_meadow.mp3");
    // this.load.audio("music_river_crossing", "/assets/audio/music_river_crossing.mp3");
    // this.load.audio("music_crystal_cave", "/assets/audio/music_crystal_cave.mp3");
    // this.load.audio("sfx_castle_open", "/assets/audio/sfx_castle_open.mp3");
    // this.load.audio("sfx_fanfare", "/assets/audio/sfx_fanfare.mp3");
    // this.load.audio("sfx_whoosh", "/assets/audio/sfx_whoosh.mp3");
    // this.load.audio("sfx_pop", "/assets/audio/sfx_pop.mp3");
  }

  create() {
    // ── Animations ───────────────────────────────────────────────────────────
    const mk = (key: string, sheet: string, start: number, end: number, rate: number) => {
      if (this.anims.exists(key)) return;
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(sheet, { start, end }),
        frameRate: rate,
        repeat: -1,
      });
    };
    mk("hero_idle", "pawn_blue", 0, 5, 8);
    mk("hero_run", "pawn_blue_run", 0, 5, 10);
    mk("npc_idle", "pawn_red", 0, 5, 7);
    mk("warrior_idle", "warrior_blue", 0, 5, 7);
    mk("sheep_idle", "sheep", 0, 7, 8);
    mk("tree_sway", "tree", 0, 3, 4);

    // Register AudioManager in Phaser registry so all scenes can access it.
    const audioManager = new AudioManager(this);
    this.registry.set("audio", audioManager);

    // Start the zone scene corresponding to the active zone from the store.
    const activeZone = useGame.getState().activeZone;
    this.scene.start(`Zone${activeZone}`);
  }
}
