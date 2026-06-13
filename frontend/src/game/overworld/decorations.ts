import Phaser from "phaser";

// ---------------------------------------------------------------------------
// Hand-drawn, animated vector decorations & creatures for the overworld.
//
// Tiny Swords has no butterflies/rabbits/ducks/windmills/etc., so we draw them
// as Phaser Graphics inside a Container (crisp at any zoom, no assets) and give
// each a small self-contained looping animation so the world feels alive.
//
// Every factory returns a Container positioned at (0,0); the caller sets x/y,
// depth and scale. Building "accents" (windmill blades, lighthouse beam, smoke,
// music notes) sit ON TOP of a Tiny Swords building so same-shape buildings
// read as genuinely different places.
// ---------------------------------------------------------------------------

export type DrawnKind =
  | "gem" | "star" | "butterfly" | "rabbit" | "duck" | "bird" | "fox"
  | "mushroom" | "rainbow" | "pond" | "fairy_light"
  | "windmill_blades" | "lighthouse_beam" | "smoke" | "music_notes" | "lantern";

interface DrawOpts { color?: number; }

export function drawDecoration(
  scene: Phaser.Scene, kind: DrawnKind, opts: DrawOpts = {},
): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  (FACTORIES[kind] ?? FACTORIES.gem)(scene, c, opts);
  return c;
}

type Factory = (scene: Phaser.Scene, c: Phaser.GameObjects.Container, o: DrawOpts) => void;

const lighten = (hex: number, amt = 0.4): number => {
  const r = (hex >> 16) & 0xff, g = (hex >> 8) & 0xff, b = hex & 0xff;
  const m = (v: number) => Math.round(v + (255 - v) * amt);
  return (m(r) << 16) | (m(g) << 8) | m(b);
};

const FACTORIES: Record<DrawnKind, Factory> = {
  // ── Collectibles ──────────────────────────────────────────────────────────
  gem(scene, c, o) {
    const col = o.color ?? 0xffd700;
    const g = scene.add.graphics();
    const w = 9, h = 13;
    g.fillStyle(col, 1);
    g.beginPath(); g.moveTo(0, -h); g.lineTo(w, -2); g.lineTo(0, h); g.lineTo(-w, -2); g.closePath(); g.fillPath();
    g.fillStyle(lighten(col, 0.55), 0.9); // top facet highlight
    g.beginPath(); g.moveTo(0, -h); g.lineTo(w, -2); g.lineTo(0, 0); g.lineTo(-w, -2); g.closePath(); g.fillPath();
    g.lineStyle(2, 0xffffff, 0.85);
    g.beginPath(); g.moveTo(0, -h); g.lineTo(w, -2); g.lineTo(0, h); g.lineTo(-w, -2); g.closePath(); g.strokePath();
    c.add(g);
    scene.tweens.add({ targets: c, scaleX: { from: 0.85, to: 1.1 }, scaleY: { from: 0.85, to: 1.1 },
      angle: { from: -6, to: 6 }, duration: 850, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },

  star(scene, c, o) {
    const col = o.color ?? 0xffe14d;
    const g = scene.add.graphics();
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 5 : 12;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    g.fillStyle(col, 1); g.fillPoints(pts, true);
    g.lineStyle(1.5, 0xffffff, 0.9); g.strokePoints(pts, true, true);
    c.add(g);
    scene.tweens.add({ targets: c, scale: { from: 0.8, to: 1.1 }, angle: { from: 0, to: 12 },
      duration: 1000, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },

  // ── Creatures ───────────────────────────────────────────────────────────────
  butterfly(scene, c, o) {
    const col = o.color ?? 0xff7eb6;
    const body = scene.add.ellipse(0, 0, 3, 10, 0x3a2a1a);
    const wl = scene.add.ellipse(-5, -1, 9, 12, col).setOrigin(0.5);
    const wr = scene.add.ellipse(5, -1, 9, 12, col).setOrigin(0.5);
    const wl2 = scene.add.ellipse(-4, 5, 6, 8, lighten(col, 0.3));
    const wr2 = scene.add.ellipse(4, 5, 6, 8, lighten(col, 0.3));
    c.add([wl, wr, wl2, wr2, body]);
    scene.tweens.add({ targets: [wl, wr], scaleX: { from: 1, to: 0.4 }, duration: 220, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    scene.tweens.add({ targets: [wl2, wr2], scaleX: { from: 1, to: 0.5 }, duration: 220, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    scene.tweens.add({ targets: c, x: "+=24", y: "-=14", duration: 1600 + Math.random() * 800, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },

  rabbit(scene, c) {
    const body = scene.add.ellipse(0, 2, 16, 14, 0xf7f3ee);
    const head = scene.add.circle(0, -7, 7, 0xf7f3ee);
    const earL = scene.add.ellipse(-3, -16, 4, 11, 0xf7f3ee);
    const earR = scene.add.ellipse(3, -16, 4, 11, 0xf7f3ee);
    const earLi = scene.add.ellipse(-3, -16, 2, 7, 0xffc0cb);
    const earRi = scene.add.ellipse(3, -16, 2, 7, 0xffc0cb);
    const tail = scene.add.circle(10, 4, 4, 0xffffff);
    const eyeL = scene.add.circle(-2.5, -8, 1.3, 0x2a2a2a);
    const eyeR = scene.add.circle(2.5, -8, 1.3, 0x2a2a2a);
    c.add([tail, body, earL, earR, earLi, earRi, head, eyeL, eyeR]);
    scene.tweens.add({ targets: c, y: "-=8", duration: 500, yoyo: true, repeat: -1, repeatDelay: 1400 + Math.random() * 1200, ease: "Quad.easeOut" });
  },

  duck(scene, c) {
    const body = scene.add.ellipse(0, 2, 18, 13, 0xf4d03f);
    const head = scene.add.circle(7, -6, 6, 0xf4d03f);
    const beak = scene.add.triangle(13, -5, 0, -2, 0, 2, 7, 0, 0xe67e22);
    const eye = scene.add.circle(8, -7, 1.3, 0x2a2a2a);
    const wing = scene.add.ellipse(-3, 1, 9, 7, 0xe6c020);
    c.add([body, wing, head, beak, eye]);
    scene.tweens.add({ targets: c, angle: { from: -4, to: 4 }, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    scene.tweens.add({ targets: c, x: "+=14", duration: 2200 + Math.random() * 800, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },

  bird(scene, c, o) {
    const col = o.color ?? 0x5dade2;
    const body = scene.add.ellipse(0, 0, 12, 9, col);
    const head = scene.add.circle(5, -4, 4.5, col);
    const beak = scene.add.triangle(10, -4, 0, -1.5, 0, 1.5, 5, 0, 0xf39c12);
    const wing = scene.add.ellipse(-2, 0, 7, 5, lighten(col, 0.3));
    const eye = scene.add.circle(6, -5, 1.2, 0x2a2a2a);
    const tail = scene.add.triangle(-7, 0, 0, -3, 0, 3, -6, 0, col);
    c.add([tail, body, wing, head, beak, eye]);
    scene.tweens.add({ targets: c, y: "-=5", duration: 400, yoyo: true, repeat: -1, repeatDelay: 900 + Math.random() * 1500, ease: "Quad.easeOut" });
  },

  fox(scene, c) {
    const orange = 0xe8743b;
    const tail = scene.add.ellipse(-11, 2, 12, 7, orange);
    const tailTip = scene.add.ellipse(-16, 1, 5, 5, 0xffffff);
    const body = scene.add.ellipse(0, 3, 18, 13, orange);
    const head = scene.add.circle(6, -4, 7, orange);
    const earL = scene.add.triangle(2, -12, 0, 0, 6, 0, 3, -7, orange);
    const earR = scene.add.triangle(10, -12, 0, 0, 6, 0, 3, -7, orange);
    const snout = scene.add.ellipse(11, -2, 6, 5, 0xfff5ee);
    const eyeL = scene.add.circle(4, -5, 1.3, 0x2a2a2a);
    const eyeR = scene.add.circle(9, -5, 1.3, 0x2a2a2a);
    c.add([tail, tailTip, body, earL, earR, head, snout, eyeL, eyeR]);
    scene.tweens.add({ targets: c, angle: { from: -3, to: 3 }, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },

  // ── Set pieces ────────────────────────────────────────────────────────────
  mushroom(scene, c, o) {
    const cap = o.color ?? 0xe74c3c;
    const stem = scene.add.rectangle(0, 4, 6, 10, 0xf5ecd9).setOrigin(0.5);
    const top = scene.add.ellipse(0, -2, 18, 13, cap);
    const d1 = scene.add.circle(-4, -3, 2, 0xffffff);
    const d2 = scene.add.circle(3, -5, 1.6, 0xffffff);
    const d3 = scene.add.circle(5, 0, 1.4, 0xffffff);
    c.add([stem, top, d1, d2, d3]);
    scene.tweens.add({ targets: c, scaleY: { from: 1, to: 1.06 }, duration: 1500, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },

  rainbow(scene, c) {
    const bands = [0xff5b5b, 0xffa84d, 0xffe14d, 0x5dd76a, 0x5db4f0, 0xb07cf0];
    const g = scene.add.graphics();
    bands.forEach((col, i) => {
      g.lineStyle(7, col, 0.92);
      g.beginPath();
      g.arc(0, 0, 70 - i * 7, Math.PI, 0, false);
      g.strokePath();
    });
    c.add(g);
    scene.tweens.add({ targets: c, alpha: { from: 0.75, to: 1 }, duration: 2000, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },

  pond(scene, c) {
    const water = scene.add.ellipse(0, 0, 120, 78, 0x2f9bd6);
    const inner = scene.add.ellipse(0, 0, 96, 58, 0x55b6e8);
    const shine = scene.add.ellipse(-22, -14, 30, 12, 0x9fd8f5, 0.7);
    const foam = scene.add.ellipse(0, 0, 124, 82, 0x000000, 0);
    foam.setStrokeStyle(4, 0xeafaff, 0.8);
    const padA = scene.add.ellipse(28, 16, 18, 12, 0x4caf50);
    const padB = scene.add.ellipse(-30, 20, 14, 9, 0x66bb6a);
    c.add([foam, water, inner, shine, padA, padB]);
    scene.tweens.add({ targets: inner, scaleX: { from: 1, to: 1.04 }, scaleY: { from: 1, to: 1.06 }, duration: 2600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },

  fairy_light(scene, c, o) {
    const col = o.color ?? 0xfff0a0;
    const glow = scene.add.circle(0, 0, 7, col, 0.35);
    const core = scene.add.circle(0, 0, 3, lighten(col, 0.5));
    c.add([glow, core]);
    scene.tweens.add({ targets: c, alpha: { from: 0.4, to: 1 }, scale: { from: 0.7, to: 1.2 },
      duration: 700 + Math.random() * 600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    scene.tweens.add({ targets: c, y: "-=10", duration: 1800 + Math.random() * 800, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },

  // ── Building accents (sit on top of a Tiny Swords building) ─────────────────
  windmill_blades(scene, c) {
    const hub = scene.add.circle(0, 0, 4, 0x6b4f2a);
    const blades = scene.add.graphics();
    blades.fillStyle(0xfaf3e0, 1);
    blades.lineStyle(2, 0x8a6d3b, 1);
    for (let i = 0; i < 4; i++) {
      blades.save(); blades.rotateCanvas((Math.PI / 2) * i);
      blades.fillRect(-3, -34, 6, 30); blades.strokeRect(-3, -34, 6, 30);
      blades.restore();
    }
    const spin = scene.add.container(0, 0, [blades]);
    c.add([spin, hub]);
    scene.tweens.add({ targets: spin, angle: 360, duration: 5000, repeat: -1, ease: "Linear" });
  },

  lighthouse_beam(scene, c) {
    const lamp = scene.add.circle(0, 0, 6, 0xfff3b0);
    const glow = scene.add.circle(0, 0, 11, 0xfff3b0, 0.4);
    const beam = scene.add.triangle(0, 0, 0, -6, 0, 6, 60, 0, 0xfff3b0, 0.22);
    c.add([beam, glow, lamp]);
    scene.tweens.add({ targets: beam, angle: { from: -28, to: 28 }, duration: 2600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    scene.tweens.add({ targets: [lamp, glow], alpha: { from: 0.6, to: 1 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },

  smoke(scene, c) {
    for (let i = 0; i < 3; i++) {
      const puff = scene.add.circle(0, 0, 4 + i, 0xdedede, 0.55);
      c.add(puff);
      scene.tweens.add({ targets: puff, y: -26, x: 6, alpha: 0, scale: 1.8,
        duration: 2200, repeat: -1, delay: i * 730, ease: "Sine.easeOut" });
    }
  },

  music_notes(scene, c) {
    const glyphs = ["♪", "♫", "♪"];
    glyphs.forEach((ch, i) => {
      const t = scene.add.text(0, 0, ch, { fontSize: "16px", color: "#6a4caf", fontStyle: "bold" }).setOrigin(0.5);
      c.add(t);
      scene.tweens.add({ targets: t, y: -28, x: i % 2 ? 10 : -8, alpha: { from: 1, to: 0 },
        duration: 2400, repeat: -1, delay: i * 800, ease: "Sine.easeOut" });
    });
  },

  lantern(scene, c, o) {
    const col = o.color ?? 0xffb347;
    const glow = scene.add.circle(0, 0, 9, col, 0.3);
    const body = scene.add.rectangle(0, 0, 9, 12, col).setStrokeStyle(1.5, 0x7a4a10);
    const top = scene.add.rectangle(0, -7, 11, 3, 0x7a4a10);
    c.add([glow, body, top]);
    scene.tweens.add({ targets: glow, alpha: { from: 0.2, to: 0.5 }, scale: { from: 0.9, to: 1.2 },
      duration: 1100, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  },
};
