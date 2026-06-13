import Phaser from "phaser";
import { Action } from "../../input/actions";
import type { InputService } from "../../input/inputService";
import type { Api } from "../../api/client";
import { useGame } from "../../state/store";
import { MAP_COLS, MAP_ROWS, TILE_SIZE, type MapData } from "../overworld/map";
import { buildMap, ZONE1_CASTLE_COL, ZONE1_CASTLE_ROW, ZONE1_ENTRY_COL, ZONE1_ENTRY_ROW, ZONE1_PORTAL_COL, ZONE1_PORTAL_ROW, ZONE1_FLAVOR_NPCS, ZONE1_QUEST_HUBS } from "../overworld/zone1Map";
import { buildZone2Map, ZONE2_CASTLE_COL, ZONE2_CASTLE_ROW, ZONE2_ENTRY_COL, ZONE2_ENTRY_ROW, ZONE2_PORTAL_COL, ZONE2_PORTAL_ROW, ZONE2_FLAVOR_NPCS } from "../overworld/zone2Map";
import { buildZone3Map, ZONE3_CASTLE_COL, ZONE3_CASTLE_ROW, ZONE3_ENTRY_COL, ZONE3_ENTRY_ROW, ZONE3_PORTAL_COL, ZONE3_PORTAL_ROW, ZONE3_FLAVOR_NPCS } from "../overworld/zone3Map";
import type { FlavorNpcConfig, QuestHubConfig } from "../overworld/zone1Map";
import type { AudioManager } from "../audio/AudioManager";
import { playTick } from "../audio/sfx";
import { drawDecoration } from "../overworld/decorations";

// ── Camera knob ──────────────────────────────────────────────────────────────
const CAMERA_ZOOM = 1.5;
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 2.5;
const ZOOM_STEP = 0.04;
const SPEED = 170;
const INTERACT_RADIUS = 100;

/** Zone-specific configuration resolved at construction time. */
interface ZoneConfig {
  castleCol: number;
  castleRow: number;
  portalCol: number | null;
  portalRow: number | null;
  entryCol: number;
  entryRow: number;
  flavorNpcs: FlavorNpcConfig[];
  questHubs: QuestHubConfig[];
  buildMap: () => MapData;
}

const ZONE_CONFIGS: Record<number, ZoneConfig> = {
  1: {
    castleCol: ZONE1_CASTLE_COL,
    castleRow: ZONE1_CASTLE_ROW,
    portalCol: ZONE1_PORTAL_COL,
    portalRow: ZONE1_PORTAL_ROW,
    entryCol: ZONE1_ENTRY_COL,
    entryRow: ZONE1_ENTRY_ROW,
    flavorNpcs: ZONE1_FLAVOR_NPCS,
    questHubs: ZONE1_QUEST_HUBS,
    buildMap,
  },
  2: {
    castleCol: ZONE2_CASTLE_COL,
    castleRow: ZONE2_CASTLE_ROW,
    portalCol: ZONE2_PORTAL_COL,
    portalRow: ZONE2_PORTAL_ROW,
    entryCol: ZONE2_ENTRY_COL,
    entryRow: ZONE2_ENTRY_ROW,
    flavorNpcs: ZONE2_FLAVOR_NPCS,
    questHubs: [],  // Zone 2-3 use single castle for now
    buildMap: buildZone2Map,
  },
  3: {
    castleCol: ZONE3_CASTLE_COL,
    castleRow: ZONE3_CASTLE_ROW,
    portalCol: ZONE3_PORTAL_COL,
    portalRow: ZONE3_PORTAL_ROW,
    entryCol: ZONE3_ENTRY_COL,
    entryRow: ZONE3_ENTRY_ROW,
    flavorNpcs: ZONE3_FLAVOR_NPCS,
    questHubs: [],  // Zone 2-3 use single castle for now
    buildMap: buildZone3Map,
  },
};

/**
 * Parameterized zone scene. Each zone (1, 2, 3) is a separate Phaser scene
 * instance with its own map, castle, flavor NPCs, and portal.
 */
export class ZoneScene extends Phaser.Scene {
  private zoneId: number;
  private config: ZoneConfig;

  private hero!: Phaser.GameObjects.Sprite;
  private numeri!: Phaser.GameObjects.Container;
  private numeriBody!: Phaser.GameObjects.Arc;
  private blocked!: Set<string>;
  private collectibles: { spr: Phaser.GameObjects.Sprite | Phaser.GameObjects.Container; grabbed: boolean; halo?: Phaser.GameObjects.Arc }[] = [];
  private dustAccum = 0;
  private hx = 0;
  private hy = 0;
  private nx = 0;
  private ny = 0;
  private facing = 1;
  private svc!: InputService;
  private api!: Api;
  private heroShadow!: Phaser.GameObjects.Ellipse;
  private isRunning = false;

  // Quest hub banners (one per hub building)
  private hubBanners: Map<string, Phaser.GameObjects.Text> = new Map();
  private hubBannerTweens: Map<string, Phaser.Tweens.Tween> = new Map();
  private castleClosedText: Phaser.GameObjects.Text | null = null;
  // Affordance FX per interactable hub: golden glow under the building + an
  // on-object "Ⓐ" prompt that appears only when the hero is close enough.
  private hubFx: { questId: string; x: number; y: number; glow: Phaser.GameObjects.Ellipse; prompt: Phaser.GameObjects.Text }[] = [];

  // Portal state
  private portalSprite: Phaser.GameObjects.Sprite | null = null;
  private isTransitioning = false;
  // Waypoint arrow that floats above the hero and points to the active quest.
  private waypoint!: Phaser.GameObjects.Container;

  constructor(zoneId: number) {
    super(`Zone${zoneId}`);
    this.zoneId = zoneId;
    this.config = ZONE_CONFIGS[zoneId];
  }

  create() {
    this.svc = this.registry.get("input") as InputService;
    this.api = this.registry.get("api") as Api;
    this.isTransitioning = false;
    this.portalSprite = null;
    this.collectibles = [];
    this.hubFx = [];
    this.dustAccum = 0;

    const { tiles, objects, blocked, pathTiles } = this.config.buildMap();
    this.blocked = blocked;

    const mapW = MAP_COLS * TILE_SIZE;
    const mapH = MAP_ROWS * TILE_SIZE;

    // ── Fade in on scene start (500ms) ───────────────────────────────────────
    this.cameras.main.fadeIn(500, 0, 0, 0);

    // ── Water background ─────────────────────────────────────────────────────
    this.cameras.main.setBackgroundColor("#3ba3d0");
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        this.add.image(c * TILE_SIZE + TILE_SIZE / 2, r * TILE_SIZE + TILE_SIZE / 2, "water_bg")
          .setDepth(-10);
      }
    }

    // ── Terrain tiles ────────────────────────────────────────────────────────
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const frame = tiles[r][c];
        if (frame < 0) continue;
        this.add.image(c * TILE_SIZE + TILE_SIZE / 2, r * TILE_SIZE + TILE_SIZE / 2, "tilemap_grass", frame)
          .setDepth(0);
      }
    }

    // ── Path overlay (sand tiles on the walkable trail) + a clear edge ────────
    // The grass is blocked; only the trail is walkable. Rendering the sand AND
    // outlining the trail edge makes "where can I walk" unmistakable for a kid
    // (otherwise the open grass looks walkable and she hits invisible walls).
    if (pathTiles && pathTiles.size > 0) {
      for (const key of pathTiles) {
        const [cs, rs] = key.split(",");
        const c = parseInt(cs, 10);
        const r = parseInt(rs, 10);
        this.add.image(c * TILE_SIZE + TILE_SIZE / 2, r * TILE_SIZE + TILE_SIZE / 2, "tilemap_sand", 10)
          .setDepth(1);
      }
      const isP = (c: number, r: number) => pathTiles.has(`${c},${r}`);
      const edge = this.add.graphics().setDepth(1.6);
      edge.lineStyle(4, 0x7a4e22, 0.75);
      for (const key of pathTiles) {
        const [cs, rs] = key.split(",");
        const c = parseInt(cs, 10), r = parseInt(rs, 10);
        const x = c * TILE_SIZE, y = r * TILE_SIZE, s = TILE_SIZE;
        if (!isP(c, r - 1)) { edge.beginPath(); edge.moveTo(x, y); edge.lineTo(x + s, y); edge.strokePath(); }
        if (!isP(c, r + 1)) { edge.beginPath(); edge.moveTo(x, y + s); edge.lineTo(x + s, y + s); edge.strokePath(); }
        if (!isP(c - 1, r)) { edge.beginPath(); edge.moveTo(x, y); edge.lineTo(x, y + s); edge.strokePath(); }
        if (!isP(c + 1, r)) { edge.beginPath(); edge.moveTo(x + s, y); edge.lineTo(x + s, y + s); edge.strokePath(); }
      }
    }

    // ── Cliff shadows ────────────────────────────────────────────────────────
    for (let r = 0; r < MAP_ROWS - 1; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const isLandHere = tiles[r][c] >= 0;
        const isBelowWater = tiles[r + 1]?.[c] === undefined || tiles[r + 1][c] < 0;
        if (isLandHere && isBelowWater) {
          this.add.image(
            c * TILE_SIZE + TILE_SIZE / 2,
            (r + 1) * TILE_SIZE + TILE_SIZE / 2,
            "shadow", 4
          ).setDepth(-2).setAlpha(0.5);
        }
      }
    }

    // ── Placed objects (Tiny Swords sprites + hand-drawn decorations) ─────────
    for (const o of objects) {
      let obj: Phaser.GameObjects.Sprite | Phaser.GameObjects.Container;
      if (o.drawn) {
        const d = drawDecoration(this, o.drawn, { color: o.color });
        d.setPosition(o.x, o.y);
        d.setScale(o.scale ?? 1);
        d.setDepth(o.depth ?? o.y);
        obj = d; // self-animated; no twinkle/anim applied
      } else {
        const spr = this.add.sprite(o.x, o.y, o.key!, o.frame);
        spr.setScale(o.scale ?? 1);
        spr.setOrigin(0.5, o.originY ?? 0.78);
        spr.setDepth(o.depth ?? o.y);
        if (o.flipX) spr.setFlipX(true);
        if (o.anim) spr.play(o.anim);
        if (o.tint) spr.setTint(o.tint);
        if (o.twinkle) {
          spr.setDepth(2);
          this.tweens.add({
            targets: spr,
            scale: { from: (o.scale ?? 1) * 0.9, to: (o.scale ?? 1) * 1.15 },
            duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut",
            delay: Math.random() * 700,
          });
        }
        obj = spr;
      }
      if (o.collectible) {
        // A pulsing halo behind the gem signals "grab me" (vs static scenery gems).
        const halo = this.add.circle(o.x, o.y, 17, o.color ?? 0xffffff, 0.22).setDepth((o.depth ?? o.y) - 1);
        this.tweens.add({ targets: halo, scale: { from: 0.7, to: 1.25 }, alpha: { from: 0.32, to: 0.08 },
          duration: 950, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        this.collectibles.push({ spr: obj, grabbed: false, halo });
      }
    }

    // ── Quest Hub Buildings + Banners ──────────────────────────────────────────
    // If this zone has multiple quest hubs, place banners on each.
    // Otherwise fall back to the single castle hub.
    if (this.config.questHubs.length > 0) {
      for (const hub of this.config.questHubs) {
        const hx = hub.col * TILE_SIZE + TILE_SIZE / 2;
        const hy = hub.row * TILE_SIZE + TILE_SIZE / 2;
        // The building sprites are already placed via buildMap objects
        // Create a banner for each hub
        const banner = this.add.text(hx, hy - 70, "!", {
          fontSize: "40px",
          fontFamily: "Arial, sans-serif",
          color: "#FFD700",
          stroke: "#8B4513",
          strokeThickness: 4,
          shadow: { offsetX: 0, offsetY: 0, color: "#FFD700", blur: 10, fill: true, stroke: true },
        })
          .setOrigin(0.5, 1)
          .setDepth(hy + 100)
          .setVisible(false);
        this.hubBanners.set(hub.questId, banner);
      }
    } else {
      // Fallback: single castle hub (zones 2, 3)
      const castleX = this.config.castleCol * TILE_SIZE + TILE_SIZE / 2;
      const castleY = this.config.castleRow * TILE_SIZE + TILE_SIZE / 2;
      this.add.image(castleX, castleY, "castle_blue")
        .setScale(0.85)
        .setOrigin(0.5, 0.82)
        .setDepth(castleY);
      const banner = this.add.text(castleX, castleY - 90, "!", {
        fontSize: "48px",
        fontFamily: "Arial, sans-serif",
        color: "#FFD700",
        stroke: "#8B4513",
        strokeThickness: 5,
        shadow: { offsetX: 0, offsetY: 0, color: "#FFD700", blur: 12, fill: true, stroke: true },
      })
        .setOrigin(0.5, 1)
        .setDepth(castleY + 100)
        .setVisible(false);
      this.hubBanners.set("_castle", banner);
    }

    this.buildHubFx();
    this.updateQuestBanners();

    // Block castle footprint tiles (but never block path tiles)
    for (let dr = -1; dr <= 0; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const bc = this.config.castleCol + dc;
        const br = this.config.castleRow + dr;
        if (!pathTiles || !pathTiles.has(`${bc},${br}`)) {
          this.blocked.add(`${bc},${br}`);
        }
      }
    }

    // ── Flavor NPCs ─────────────────────────────────────────────────────────
    for (const npc of this.config.flavorNpcs) {
      const npcX = npc.col * TILE_SIZE + TILE_SIZE / 2;
      const npcY = npc.row * TILE_SIZE + TILE_SIZE / 2;
      this.add.ellipse(npcX, npcY + 22, 38, 14, 0x000000, 0.25).setDepth(npcY - 1);
      this.add.sprite(npcX, npcY, npc.spriteKey, 0)
        .setScale(0.5)
        .setOrigin(0.5, 0.78)
        .setDepth(npcY)
        .play("npc_idle");
    }

    // ── Zone Portal (conditionally spawned when zone is complete) ─────────
    this.spawnPortalIfReady();

    // ── Hero ─────────────────────────────────────────────────────────────────
    this.hx = this.config.entryCol * TILE_SIZE + TILE_SIZE / 2;
    this.hy = this.config.entryRow * TILE_SIZE + TILE_SIZE / 2;
    this.heroShadow = this.add.ellipse(this.hx, this.hy + 22, 38, 14, 0x000000, 0.25);
    this.hero = this.add.sprite(this.hx, this.hy, "pawn_blue")
      .setScale(0.5).setOrigin(0.5, 0.78).play("hero_idle");
    this.hero.setDepth(this.hy);
    // Soft warm rim-light so the hero never gets lost in the scenery (WebGL only).
    const fx = (this.hero as unknown as { postFX?: { addGlow: (c: number, o: number, i: number, k: boolean, q: number, d: number) => void } }).postFX;
    try { fx?.addGlow(0xfff2c0, 2, 0, false, 0.06, 6); } catch { /* canvas fallback: no glow */ }

    // ── Numeri companion (a little character with a face) ─────────────────────
    this.nx = this.hx - TILE_SIZE;
    this.ny = this.hy + TILE_SIZE / 2;
    this.numeriBody = this.add.circle(0, 0, 11, 0x7c4dff).setStrokeStyle(3, 0xd1c4e9);
    const eyeL = this.add.circle(-4, -2, 2.2, 0x26155c);
    const eyeR = this.add.circle(4, -2, 2.2, 0x26155c);
    const mouth = this.add.graphics();
    mouth.lineStyle(2, 0x26155c, 1);
    mouth.beginPath();
    mouth.arc(0, 2, 5, 0.15 * Math.PI, 0.85 * Math.PI);
    mouth.strokePath();
    this.numeri = this.add.container(this.nx, this.ny, [this.numeriBody, eyeL, eyeR, mouth]);
    this.numeri.setDepth(this.hy - 1);
    // Gentle "breathing" via body alpha (leaves container scale free for reactions).
    this.tweens.add({
      targets: this.numeriBody, alpha: { from: 0.8, to: 1 },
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

    // ── Audio: start zone ambient music ──────────────────────────────────────
    const audio = this.registry.get("audio") as AudioManager | undefined;
    audio?.playZoneMusic(this.zoneId);

    this.buildWaypoint();
  }

  private bannerChecked = false;

  update(_t: number, delta: number) {
    this.moveHero(delta);
    this.moveNumeri(delta);
    this.checkCollectibles();
    this.updateHubPrompts();
    this.updateWaypoint();
    this.handleZoom();
    // Re-check banners once boot data arrives (it loads async)
    if (!this.bannerChecked && useGame.getState().boot) {
      this.bannerChecked = true;
      this.updateQuestBanners();
    }
  }

  /** Build a glow + on-object "Ⓐ" prompt for every interactable hub (hidden). */
  private buildHubFx() {
    const mk = (questId: string, col: number, row: number) => {
      const x = col * TILE_SIZE + TILE_SIZE / 2;
      const y = row * TILE_SIZE + TILE_SIZE / 2;
      const glow = this.add.ellipse(x, y + 16, 84, 38, 0xffe14d, 0.28).setDepth(y - 2).setVisible(false);
      this.tweens.add({ targets: glow, scaleX: { from: 0.85, to: 1.12 }, scaleY: { from: 0.85, to: 1.12 },
        alpha: { from: 0.14, to: 0.34 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      const prompt = this.add.text(x, y - 80, "Ⓐ", {
        fontSize: "30px", color: "#ffffff", backgroundColor: "#1f9d6b",
        padding: { x: 7, y: 2 }, fontStyle: "bold",
      }).setOrigin(0.5, 1).setDepth(y + 600).setVisible(false);
      this.hubFx.push({ questId, x, y, glow, prompt });
    };
    if (this.config.questHubs.length > 0) for (const h of this.config.questHubs) mk(h.questId, h.col, h.row);
    else mk("_castle", this.config.castleCol, this.config.castleRow);
  }

  /** Show the "Ⓐ" prompt only on a lit (active) hub the hero is standing near. */
  private updateHubPrompts() {
    if (useGame.getState().challengeQuestId) return;
    for (const fx of this.hubFx) {
      const near = fx.glow.visible &&
        Phaser.Math.Distance.Between(this.hx, this.hy, fx.x, fx.y) <= INTERACT_RADIUS;
      fx.prompt.setVisible(near);
    }
  }

  /** A friendly yellow arrow that hovers above the hero and points to the goal. */
  private buildWaypoint() {
    const g = this.add.graphics();
    g.fillStyle(0xffe14d, 1);
    g.lineStyle(2.5, 0x8a5a00, 1);
    g.fillRoundedRect(-17, -4.5, 17, 9, 2); g.strokeRoundedRect(-17, -4.5, 17, 9, 2); // shaft (points +x)
    g.beginPath(); g.moveTo(0, -12); g.lineTo(16, 0); g.lineTo(0, 12); g.closePath(); g.fillPath(); g.strokePath(); // head
    this.waypoint = this.add.container(0, 0, [g]).setDepth(100000).setVisible(false);
    this.tweens.add({ targets: this.waypoint, scale: { from: 0.85, to: 1.1 }, duration: 600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  }

  /** Point the arrow from the hero toward the nearest lit quest hub. */
  private updateWaypoint() {
    if (useGame.getState().challengeQuestId) { this.waypoint.setVisible(false); return; }
    const lit = this.hubFx.filter((f) => f.glow.visible);
    if (lit.length === 0) { this.waypoint.setVisible(false); return; }
    const t = lit.reduce((a, b) =>
      Phaser.Math.Distance.Between(this.hx, this.hy, a.x, a.y) <=
      Phaser.Math.Distance.Between(this.hx, this.hy, b.x, b.y) ? a : b);
    const dist = Phaser.Math.Distance.Between(this.hx, this.hy, t.x, t.y);
    if (dist <= INTERACT_RADIUS * 1.3) { this.waypoint.setVisible(false); return; } // arrived → on-building Ⓐ takes over
    const ang = Phaser.Math.Angle.Between(this.hx, this.hy, t.x, t.y);
    this.waypoint.setPosition(this.hx + Math.cos(ang) * 30, this.hy - 46 + Math.sin(ang) * 12);
    this.waypoint.setRotation(ang);
    this.waypoint.setVisible(true);
  }

  // ── Movement ──────────────────────────────────────────────────────────────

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

    // Kick up a little dust as she runs.
    this.dustAccum += delta;
    if (this.dustAccum > 150) { this.dustAccum = 0; this.spawnDust(); }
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

  /** A quick happy bounce — call when something good happens. */
  private numeriReact() {
    this.tweens.killTweensOf(this.numeri);
    this.numeri.setScale(1);
    this.tweens.add({
      targets: this.numeri, scale: { from: 1, to: 1.4 },
      duration: 160, yoyo: true, ease: "Quad.easeOut",
    });
  }

  /** Walk over a sparkle to grab it: pop, fly up, count it, Numeri cheers. */
  private checkCollectibles() {
    if (useGame.getState().challengeQuestId) return;
    for (const c of this.collectibles) {
      if (c.grabbed) continue;
      if (Phaser.Math.Distance.Between(this.hx, this.hy, c.spr.x, c.spr.y) <= 40) {
        c.grabbed = true;
        playTick();
        this.numeriReact();
        this.tweens.killTweensOf(c.spr);
        this.tweens.add({
          targets: c.spr, y: c.spr.y - 40, scale: c.spr.scaleX * 1.6, alpha: 0,
          duration: 380, ease: "Quad.easeOut",
          onComplete: () => c.spr.destroy(),
        });
        if (c.halo) { this.tweens.killTweensOf(c.halo); this.tweens.add({ targets: c.halo, alpha: 0, scale: 1.6, duration: 300, onComplete: () => c.halo?.destroy() }); }
        useGame.getState().addSparkle();
      }
    }
  }

  /** A soft puff of dust under the hero's feet while running. */
  private spawnDust() {
    const dust = this.add.ellipse(this.hx, this.hy + 20, 14, 7, 0xffffff, 0.5).setDepth(this.hy - 1);
    this.tweens.add({
      targets: dust, scaleX: 1.8, scaleY: 1.8, alpha: 0,
      duration: 420, ease: "Quad.easeOut", onComplete: () => dust.destroy(),
    });
  }

  private handleZoom() {
    const st = this.svc.state();
    const cam = this.cameras.main;
    if (st[Action.ZoomIn]) {
      cam.setZoom(Math.min(cam.zoom + ZOOM_STEP, ZOOM_MAX));
    }
    if (st[Action.ZoomOut]) {
      cam.setZoom(Math.max(cam.zoom - ZOOM_STEP, ZOOM_MIN));
    }
  }

  private isBlocked(px: number, py: number): boolean {
    const col = Math.floor(px / TILE_SIZE);
    const row = Math.floor(py / TILE_SIZE);
    return this.blocked.has(`${col},${row}`);
  }

  // ── Interaction ───────────────────────────────────────────────────────────

  private tryInteract() {
    // Don't allow interactions during a zone transition
    if (this.isTransitioning) return;

    // Quest hub interaction (check all hubs or fallback to single castle)
    if (this.config.questHubs.length > 0) {
      for (const hub of this.config.questHubs) {
        const hubX = hub.col * TILE_SIZE + TILE_SIZE / 2;
        const hubY = hub.row * TILE_SIZE + TILE_SIZE / 2;
        const dist = Phaser.Math.Distance.Between(this.hx, this.hy, hubX, hubY);
        if (dist <= INTERACT_RADIUS) {
          this.handleHubInteract(hub);
          return;
        }
      }
    } else {
      // Single castle fallback (zones 2, 3)
      const castleX = this.config.castleCol * TILE_SIZE + TILE_SIZE / 2;
      const castleY = this.config.castleRow * TILE_SIZE + TILE_SIZE / 2;
      const castleDist = Phaser.Math.Distance.Between(this.hx, this.hy, castleX, castleY);
      if (castleDist <= INTERACT_RADIUS) {
        this.handleCastleInteract();
        return;
      }
    }

    // Portal interaction
    if (this.portalSprite && this.config.portalCol !== null && this.config.portalRow !== null) {
      const portalX = this.config.portalCol * TILE_SIZE + TILE_SIZE / 2;
      const portalY = this.config.portalRow * TILE_SIZE + TILE_SIZE / 2;
      const portalDist = Phaser.Math.Distance.Between(this.hx, this.hy, portalX, portalY);
      if (portalDist <= INTERACT_RADIUS) {
        this.handlePortalInteract();
        return;
      }
    }

    // Flavor NPC interaction
    for (const npc of this.config.flavorNpcs) {
      const npcX = npc.col * TILE_SIZE + TILE_SIZE / 2;
      const npcY = npc.row * TILE_SIZE + TILE_SIZE / 2;
      const dist = Phaser.Math.Distance.Between(this.hx, this.hy, npcX, npcY);
      if (dist <= INTERACT_RADIUS) {
        this.handleNpcInteract(npc);
        return;
      }
    }
  }

  private handleCastleInteract() {
    // Play castle interaction SFX
    const audio = this.registry.get("audio") as AudioManager | undefined;
    audio?.playSfx("castle_interact");

    const state = useGame.getState();
    const quests = state.boot?.quests ?? [];
    const zoneQuests = quests.filter(q => q.zone === this.zoneId);

    const activeQuest = zoneQuests.find(q => q.status === "active");
    if (activeQuest) {
      state.openChallenge(activeQuest.quest_id);
      return;
    }

    const availableQuest = zoneQuests.find(q => q.status === "available");
    if (availableQuest) {
      this.api.acceptQuest(availableQuest.quest_id)
        .then(() => state.openChallenge(availableQuest.quest_id))
        .catch(console.error);
      return;
    }

    // No quests available — show "castle closed" feedback
    this.showClosedFeedback(this.config.castleCol, this.config.castleRow);
  }

  // ── Quest Hub Interaction (multi-hub) ────────────────────────────────────

  private handleHubInteract(hub: QuestHubConfig) {
    const audio = this.registry.get("audio") as AudioManager | undefined;
    audio?.playSfx("castle_interact");

    const state = useGame.getState();
    const quests = state.boot?.quests ?? [];
    const quest = quests.find(q => q.quest_id === hub.questId);

    if (!quest) {
      this.showClosedFeedback(hub.col, hub.row);
      return;
    }

    if (quest.status === "active") {
      state.openChallenge(quest.quest_id);
      return;
    }

    if (quest.status === "available") {
      this.api.acceptQuest(quest.quest_id)
        .then(() => state.openChallenge(quest.quest_id))
        .catch(console.error);
      return;
    }

    // Quest is locked or complete
    this.showClosedFeedback(hub.col, hub.row);
  }

  private handleNpcInteract(npc: FlavorNpcConfig) {
    const state = useGame.getState();
    const npcs = (state.boot?.flavor as Record<string, unknown>)?.["_npcs"] as
      Record<string, { scripted?: string[]; npc_name?: string }> | undefined;
    const key = npc.dialogueKeys?.[0] ?? npc.id;
    const npcData = npcs?.[key];
    const lines = npcData?.scripted ?? ["Hello, traveller!"];
    const text = lines[Math.floor(Math.random() * lines.length)];
    const name = npcData?.npc_name ?? npc.id;
    state.openDialogue(name, text);
  }

  // ── Quest Banner Management ─────────────────────────────────────────────

  /**
   * Refresh quest-dependent visuals after a challenge closes, without resetting
   * the scene (hero keeps its position). Called by PhaserGame on overlay close.
   */
  refresh() {
    this.updateQuestBanners();
    this.spawnPortalIfReady();
  }

  /** Updates banners on all quest hubs based on current quest states. */
  updateQuestBanners() {
    const state = useGame.getState();
    const quests = state.boot?.quests ?? [];

    if (this.config.questHubs.length > 0) {
      for (const hub of this.config.questHubs) {
        const quest = quests.find(q => q.quest_id === hub.questId);
        const banner = this.hubBanners.get(hub.questId);
        if (!banner) continue;
        const show = quest && (quest.status === "available" || quest.status === "active");
        banner.setVisible(!!show);
        const fx = this.hubFx.find((f) => f.questId === hub.questId);
        if (fx) { fx.glow.setVisible(!!show); if (!show) fx.prompt.setVisible(false); }
        if (show && !this.hubBannerTweens.has(hub.questId)) {
          const tween = this.tweens.add({
            targets: banner, scaleX: { from: 1, to: 1.3 }, scaleY: { from: 1, to: 1.3 },
            alpha: { from: 0.8, to: 1 }, duration: 800, yoyo: true, repeat: -1, ease: "Sine.easeInOut",
          });
          this.hubBannerTweens.set(hub.questId, tween);
        } else if (!show && this.hubBannerTweens.has(hub.questId)) {
          this.hubBannerTweens.get(hub.questId)?.stop();
          this.hubBannerTweens.delete(hub.questId);
        }
      }
    } else {
      // Single castle fallback
      const zoneQuests = quests.filter(q => q.zone === this.zoneId);
      const hasActive = zoneQuests.some(q => q.status === "available" || q.status === "active");
      const banner = this.hubBanners.get("_castle");
      const fx = this.hubFx.find((f) => f.questId === "_castle");
      if (fx) { fx.glow.setVisible(hasActive); if (!hasActive) fx.prompt.setVisible(false); }
      if (banner) {
        banner.setVisible(hasActive);
        if (hasActive && !this.hubBannerTweens.has("_castle")) {
          const tween = this.tweens.add({
            targets: banner, scaleX: { from: 1, to: 1.3 }, scaleY: { from: 1, to: 1.3 },
            alpha: { from: 0.8, to: 1 }, duration: 800, yoyo: true, repeat: -1, ease: "Sine.easeInOut",
          });
          this.hubBannerTweens.set("_castle", tween);
        }
      }
    }
  }

  /** Shows a brief "closed" text near a building. */
  private showClosedFeedback(col: number, row: number) {
    if (this.castleClosedText) return;
    const bx = col * TILE_SIZE + TILE_SIZE / 2;
    const by = row * TILE_SIZE + TILE_SIZE / 2;
    this.castleClosedText = this.add.text(bx, by - 40, "No challenges right now", {
      fontSize: "14px", fontFamily: "Arial, sans-serif", color: "#FFFFFF",
      backgroundColor: "#00000088", padding: { x: 8, y: 4 },
      shadow: { offsetX: 0, offsetY: 1, color: "#000000", blur: 2, fill: true, stroke: false },
    }).setOrigin(0.5, 1).setDepth(99999);
    this.tweens.add({
      targets: this.castleClosedText, y: by - 70, alpha: { from: 1, to: 0 },
      duration: 2000, ease: "Cubic.easeOut",
      onComplete: () => { this.castleClosedText?.destroy(); this.castleClosedText = null; },
    });
  }

  // ── Portal ────────────────────────────────────────────────────────────────

  /**
   * Checks if the zone is complete (all quests done) and spawns the portal
   * or triggers the victory screen for zone 3.
   */
  spawnPortalIfReady() {
    const state = useGame.getState();
    const quests = state.boot?.quests ?? [];
    const zoneQuests = quests.filter(q => q.zone === this.zoneId);

    // Zone must have quests and all must be complete
    const allComplete = zoneQuests.length > 0 && zoneQuests.every(q => q.status === "complete");
    if (!allComplete) return;

    // Zone 3 (final zone): trigger victory screen instead of portal
    if (this.config.portalCol === null || this.config.portalRow === null) {
      // Final zone complete — show victory celebration screen
      useGame.getState().setScreen("victory");
      return;
    }

    // Spawn the portal sprite at the configured position
    if (this.portalSprite) return; // Already spawned

    const portalX = this.config.portalCol * TILE_SIZE + TILE_SIZE / 2;
    const portalY = this.config.portalRow * TILE_SIZE + TILE_SIZE / 2;

    // Create a glowing portal visual using a circle with pulsing tween
    this.portalSprite = this.add.sprite(portalX, portalY, "gold")
      .setScale(0.8)
      .setOrigin(0.5, 0.5)
      .setDepth(portalY)
      .setTint(0x44ffff);

    // Pulsing glow animation
    this.tweens.add({
      targets: this.portalSprite,
      scaleX: { from: 0.7, to: 1.0 },
      scaleY: { from: 0.7, to: 1.0 },
      alpha: { from: 0.7, to: 1 },
      duration: 1000,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    // Add a text label below the portal
    this.add.text(portalX, portalY + 40, "⬡ Portal ⬡", {
      fontSize: "12px",
      fontFamily: "Arial, sans-serif",
      color: "#88FFFF",
      stroke: "#004444",
      strokeThickness: 2,
    })
      .setOrigin(0.5, 0)
      .setDepth(portalY + 1);

    // Play portal spawn SFX + a celebratory screen flash
    const audio = this.registry.get("audio") as AudioManager | undefined;
    audio?.playSfx("portal_spawn");
    this.cameras.main.flash(500, 120, 255, 255);
  }

  /**
   * Handles portal interaction: play transition SFX, fade out, update store,
   * stop current scene, start next zone scene, fade in.
   */
  private handlePortalInteract() {
    if (this.isTransitioning) return;
    this.isTransitioning = true;

    const nextZone = this.zoneId + 1;

    // Play transition SFX if AudioManager is available
    const audio = this.registry.get("audio") as AudioManager | undefined;
    audio?.playSfx("portal_enter");

    // A little shake, then fade out current scene (500ms)
    this.cameras.main.shake(180, 0.006);
    this.cameras.main.fadeOut(500, 0, 0, 0);

    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      // Crossfade music to the next zone before starting the new scene
      audio?.playZoneMusic(nextZone);

      // Update store: set activeZone to next zone
      useGame.getState().setActiveZone(nextZone);

      // Stop current scene and start next zone scene
      this.scene.stop(`Zone${this.zoneId}`);
      this.scene.start(`Zone${nextZone}`);
    });
  }
}

