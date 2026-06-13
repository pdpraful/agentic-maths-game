import Phaser from "phaser";
import { Action } from "../../input/actions";
import type { InputService } from "../../input/inputService";
import type { Api } from "../../api/client";
import { useGame } from "../../state/store";
import { buildMap, MAP_COLS, MAP_ROWS, TILE_SIZE } from "../overworld/zone1Map";


// NPC data: real backend quest_id → tile column, tile row (zone 1 quests).
// Placed in walkable areas near points of interest.
const NPC_POSITIONS: Record<string, { col: number; row: number }> = {
  q01_welcome: { col: 9, row: 7 },
  q02_harvest: { col: 15, row: 9 },
  q03_seed_shop: { col: 21, row: 10 },
  q04_fence: { col: 13, row: 12 },
};

// ── Camera knob ──────────────────────────────────────────────────────────────
const CAMERA_ZOOM = 1.5;

const SPEED = 170;
const HERO_START_COL = 12;
const HERO_START_ROW = 9;
const INTERACT_RADIUS = 80;

interface NpcSprite {
  questId: string;
  status: "available" | "active";
  img: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
}

export class OverworldScene extends Phaser.Scene {
  private hero!: Phaser.GameObjects.Sprite;
  private numeri!: Phaser.GameObjects.Arc;
  private npcs: NpcSprite[] = [];
  private blocked!: Set<string>;
  private hx = 0;
  private hy = 0;
  private nx = 0;
  private ny = 0;
  private facing = 1;
  private svc!: InputService;
  private api!: Api;
  private bootsLoaded = false;
  private heroShadow!: Phaser.GameObjects.Ellipse;
  private isRunning = false;

  constructor() { super("Overworld"); }

  create() {
    this.npcs = [];
    this.bootsLoaded = false;

    this.svc = this.registry.get("input") as InputService;
    this.api = this.registry.get("api") as Api;

    const { tiles, objects, blocked } = buildMap();
    this.blocked = blocked;

    const mapW = MAP_COLS * TILE_SIZE;
    const mapH = MAP_ROWS * TILE_SIZE;

    // ── Water background (teal) ──────────────────────────────────────────────
    this.cameras.main.setBackgroundColor("#3ba3d0");

    // Tile the water background across the entire map area
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        this.add.image(c * TILE_SIZE + TILE_SIZE / 2, r * TILE_SIZE + TILE_SIZE / 2, "water_bg")
          .setDepth(-10);
      }
    }

    // ── Floating clouds in water area (decorative, below island) ─────────────
    const cloudPositions: [number, number, string, number][] = [
      [1, 2, "cloud1", 0.35],
      [24, 1, "cloud2", 0.3],
      [3, 17, "cloud3", 0.3],
      [22, 18, "cloud1", 0.25],
      [13, 0, "cloud2", 0.28],
    ];
    for (const [c, r, key, scale] of cloudPositions) {
      const cloud = this.add.image(c * TILE_SIZE, r * TILE_SIZE, key)
        .setScale(scale).setAlpha(0.7).setDepth(-5);
      // Gentle drift animation
      this.tweens.add({
        targets: cloud, x: cloud.x + 30,
        duration: 4000 + Math.random() * 2000, yoyo: true, repeat: -1, ease: "Sine.easeInOut",
      });
    }

    // ── Water rocks in water areas ───────────────────────────────────────────
    const waterRockPositions: [number, number, string, number][] = [
      [3, 16, "water_rocks1", 0],
      [25, 17, "water_rocks2", 3],
      [1, 9, "water_rocks1", 5],
      [28, 7, "water_rocks2", 2],
    ];
    for (const [c, r, key, frame] of waterRockPositions) {
      this.add.image(c * TILE_SIZE + TILE_SIZE / 2, r * TILE_SIZE + TILE_SIZE / 2, key, frame)
        .setDepth(-3);
    }

    // ── Terrain tiles (island surface) ───────────────────────────────────────
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const frame = tiles[r][c];
        if (frame < 0) continue; // water, skip
        this.add.image(c * TILE_SIZE + TILE_SIZE / 2, r * TILE_SIZE + TILE_SIZE / 2, "tilemap_grass", frame)
          .setDepth(0);
      }
    }

    // ── Cliff shadows (rendered below island edge tiles for depth) ────────────
    // Add shadow beneath south-facing edges of the island
    for (let r = 0; r < MAP_ROWS - 1; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const isLandHere = tiles[r][c] >= 0;
        const isBelowWater = tiles[r + 1]?.[c] === undefined || tiles[r + 1][c] < 0;
        if (isLandHere && isBelowWater) {
          // Draw shadow tile below this edge
          this.add.image(
            c * TILE_SIZE + TILE_SIZE / 2,
            (r + 1) * TILE_SIZE + TILE_SIZE / 2,
            "shadow", 4 // center shadow frame
          ).setDepth(-2).setAlpha(0.5);
        }
      }
    }

    // ── Placed objects ───────────────────────────────────────────────────────
    for (const o of objects) {
      if (!o.key) continue; // legacy scene renders sprites only (skips drawn decorations)
      const spr = this.add.sprite(o.x, o.y, o.key, o.frame);
      spr.setScale(o.scale ?? 1);
      spr.setOrigin(0.5, o.originY ?? 0.78);
      spr.setDepth(o.depth ?? o.y);
      if (o.flipX) spr.setFlipX(true);
      if (o.anim) spr.play(o.anim);
      if (o.twinkle) {
        spr.setDepth(2);
        this.tweens.add({
          targets: spr,
          scale: { from: (o.scale ?? 1) * 0.9, to: (o.scale ?? 1) * 1.15 },
          duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut",
          delay: Math.random() * 700,
        });
      }
    }

    // ── Hero ─────────────────────────────────────────────────────────────────
    this.hx = HERO_START_COL * TILE_SIZE + TILE_SIZE / 2;
    this.hy = HERO_START_ROW * TILE_SIZE + TILE_SIZE / 2;
    this.heroShadow = this.add.ellipse(this.hx, this.hy + 22, 38, 14, 0x000000, 0.25);
    this.hero = this.add.sprite(this.hx, this.hy, "pawn_blue")
      .setScale(0.5).setOrigin(0.5, 0.78).play("hero_idle");
    this.hero.setDepth(this.hy);

    // ── Numeri companion (glowing orb) ───────────────────────────────────────
    this.nx = this.hx - TILE_SIZE;
    this.ny = this.hy + TILE_SIZE / 2;
    this.numeri = this.add.circle(this.nx, this.ny, 10, 0x7c4dff)
      .setStrokeStyle(3, 0xd1c4e9);
    // Gentle glow pulse
    this.tweens.add({
      targets: this.numeri, alpha: { from: 0.7, to: 1 },
      scaleX: { from: 0.9, to: 1.1 }, scaleY: { from: 0.9, to: 1.1 },
      duration: 1200, yoyo: true, repeat: -1, ease: "Sine.easeInOut",
    });

    // ── Camera ───────────────────────────────────────────────────────────────
    this.cameras.main.setBounds(0, 0, mapW, mapH);
    this.cameras.main.startFollow(this.hero, true, 0.08, 0.08);
    this.cameras.main.setZoom(CAMERA_ZOOM);

    // ── Input ────────────────────────────────────────────────────────────────
    const off = this.svc.onPress((a: Action) => {
      if (useGame.getState().challengeQuestId) return;
      if (a === Action.Confirm) this.tryInteract();
      if (a === Action.Menu) useGame.getState().setScreen("menu");
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    this.events.once(Phaser.Scenes.Events.DESTROY, off);
  }

  update(_t: number, delta: number) {
    this.moveHero(delta);
    this.moveNumeri(delta);
    this.lazySpawnNpcs();
  }

  // ── Movement ────────────────────────────────────────────────────────────────

  private moveHero(delta: number) {
    if (useGame.getState().challengeQuestId) return;
    const st = this.svc.state();
    const dt = delta / 1000;
    let dx = 0, dy = 0;
    if (st[Action.Left]) dx -= 1;
    if (st[Action.Right]) dx += 1;
    if (st[Action.Up]) dy -= 1;
    if (st[Action.Down]) dy += 1;

    const moving = dx !== 0 || dy !== 0;

    // Switch between idle and run animations
    if (moving && !this.isRunning) {
      this.isRunning = true;
      this.hero.play("hero_run");
    } else if (!moving && this.isRunning) {
      this.isRunning = false;
      this.hero.play("hero_idle");
    }

    if (!moving) return;

    if (dx < 0) this.facing = -1; else if (dx > 0) this.facing = 1;
    this.hero.setFlipX(this.facing < 0);

    const len = Math.sqrt(dx * dx + dy * dy);
    dx = (dx / len) * SPEED * dt;
    dy = (dy / len) * SPEED * dt;

    const nx = Phaser.Math.Clamp(this.hx + dx, TILE_SIZE / 2, MAP_COLS * TILE_SIZE - TILE_SIZE / 2);
    const ny = Phaser.Math.Clamp(this.hy + dy, TILE_SIZE / 2, MAP_ROWS * TILE_SIZE - TILE_SIZE / 2);

    if (!this.isBlocked(nx, this.hy)) this.hx = nx;
    if (!this.isBlocked(this.hx, ny)) this.hy = ny;

    this.hero.setPosition(this.hx, this.hy);
    this.hero.setDepth(this.hy);
    this.heroShadow.setPosition(this.hx, this.hy + 22);
  }

  private moveNumeri(delta: number) {
    const targetX = this.hx - TILE_SIZE * 0.6;
    const targetY = this.hy + TILE_SIZE * 0.3;
    const lerp = 1 - Math.pow(0.04, delta / 1000);
    this.nx += (targetX - this.nx) * lerp;
    this.ny += (targetY - this.ny) * lerp;
    this.numeri.setPosition(this.nx, this.ny);
    this.numeri.setDepth(this.hy - 1);
  }

  private isBlocked(px: number, py: number): boolean {
    const col = Math.floor(px / TILE_SIZE);
    const row = Math.floor(py / TILE_SIZE);
    return this.blocked.has(`${col},${row}`);
  }

  // ── NPCs ────────────────────────────────────────────────────────────────────

  private lazySpawnNpcs() {
    if (this.bootsLoaded) return;
    const boot = useGame.getState().boot;
    if (!boot) return;
    this.bootsLoaded = true;

    for (const q of boot.quests) {
      if (q.zone !== 1 || (q.status !== "available" && q.status !== "active")) continue;
      const pos = NPC_POSITIONS[q.quest_id];
      if (!pos) continue;

      const x = pos.col * TILE_SIZE + TILE_SIZE / 2;
      const y = pos.row * TILE_SIZE + TILE_SIZE / 2;

      this.add.ellipse(x, y + 22, 38, 14, 0x000000, 0.25).setDepth(y - 1);
      const img = this.add.sprite(x, y, "pawn_red").setScale(0.5).setOrigin(0.5, 0.78).play("npc_idle");
      img.setDepth(y);

      const marker = q.status === "active" ? "…" : "!";
      const label = this.add.text(x, y - TILE_SIZE * 0.7, marker, {
        fontSize: "32px",
        color: "#ffe066",
        stroke: "#3a2a00",
        strokeThickness: 5,
      }).setOrigin(0.5, 1).setDepth(10000);

      this.tweens.add({
        targets: label, y: y - TILE_SIZE * 0.7 - 10,
        duration: 500, yoyo: true, repeat: -1, ease: "Sine.easeInOut",
      });

      this.npcs.push({ questId: q.quest_id, status: q.status, img, label });
    }
  }

  // ── Interaction ─────────────────────────────────────────────────────────────

  private tryInteract() {
    for (const npc of this.npcs) {
      const dist = Phaser.Math.Distance.Between(this.hx, this.hy, npc.img.x, npc.img.y);
      if (dist <= INTERACT_RADIUS) {
        this.startQuest(npc).catch(console.error);
        return;
      }
    }
  }

  private async startQuest(npc: NpcSprite) {
    if (npc.status === "available") await this.api.acceptQuest(npc.questId);
    useGame.getState().openChallenge(npc.questId);
  }
}
