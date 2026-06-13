// ---------------------------------------------------------------------------
// Zone 1: Sunny Meadow — A magical kid-friendly world with 5 themed regions.
//
// Regions along the path:
//   1. Cozy Village (entry → castle) — warm homes, bakery, garden
//   2. Enchanted Forest (castle → farmhouse) — mushrooms, fairy lights, wizard hut
//   3. Sunny Meadow (farmhouse → shop) — flowers, butterflies, windmill
//   4. Crystal Brook (shop → lighthouse) — pond, ducks, bridge, stream
//   5. Starlight Point (lighthouse → portal) — rainbow arch, baby dragon
//
// Path-only movement. Dense decoration. Creatures everywhere. Kid delight!
// ---------------------------------------------------------------------------

import type { DrawnKind } from "./decorations";

export const MAP_COLS = 30;
export const MAP_ROWS = 20;
export const TILE_SIZE = 64;

// ── Zone 1 configuration constants ──────────────────────────────────────────
export const ZONE1_CASTLE_COL = 6;
export const ZONE1_CASTLE_ROW = 5;
export const ZONE1_PORTAL_COL = 25;
export const ZONE1_PORTAL_ROW = 14;
export const ZONE1_ENTRY_COL = 4;
export const ZONE1_ENTRY_ROW = 9;

// ── Quest Hub Configuration ─────────────────────────────────────────────────
export interface QuestHubConfig {
  questId: string;
  col: number;
  row: number;
  spriteKey: string;
  scale: number;
  originY: number;
  label: string;
}

export const ZONE1_QUEST_HUBS: QuestHubConfig[] = [
  { questId: "q01_welcome", col: 6, row: 5, spriteKey: "castle_blue", scale: 0.85, originY: 0.82, label: "Castle" },
  { questId: "q02_harvest", col: 13, row: 9, spriteKey: "house1_red", scale: 0.9, originY: 0.85, label: "Farmhouse" },
  { questId: "q03_seed_shop", col: 20, row: 10, spriteKey: "house2_blue", scale: 0.9, originY: 0.85, label: "Shop" },
  { questId: "q04_fence", col: 24, row: 13, spriteKey: "tower_blue", scale: 0.85, originY: 0.88, label: "Lighthouse" },
];

// ── Flavor NPC configuration ────────────────────────────────────────────────
export interface FlavorNpcConfig {
  id: string;
  col: number;
  row: number;
  spriteKey: string;
  dialogueKeys: string[];
}

export const ZONE1_FLAVOR_NPCS: FlavorNpcConfig[] = [
  { id: "zone1_farmer", col: 10, row: 7, spriteKey: "npc_farmer", dialogueKeys: ["zone1_farmer"] },
  { id: "zone1_shepherd", col: 18, row: 11, spriteKey: "npc_shepherd", dialogueKeys: ["zone1_shepherd"] },
  { id: "zone1_guard", col: 7, row: 13, spriteKey: "npc_guard", dialogueKeys: ["zone1_guard"] },
];

// ── Tile frame indices ──────────────────────────────────────────────────────
const G = {
  TL: 0, T: 1, TR: 2,
  L: 9, C: 10, R: 11,
  BL: 18, B: 19, BR: 20,
  IC_TL: 3, IC_TR: 4,
  IC_BL: 12, IC_BR: 13,
  C2: 10, C3: 10,
  CLIFF_T: 27, CLIFF_M: 36, CLIFF_B: 45,
  CLIFF_TL: 28, CLIFF_TR: 29,
  CLIFF_BL: 37, CLIFF_BR: 38,
};

const W = -1;

export interface WorldObject {
  key?: string;          // Tiny Swords texture key (sprite). Omit for drawn objects.
  anim?: string;
  frame?: number;
  /** Hand-drawn vector decoration/creature (see decorations.ts). */
  drawn?: DrawnKind;
  x: number;
  y: number;
  block?: boolean;
  scale?: number;
  originY?: number;
  twinkle?: boolean;
  depth?: number;
  flipX?: boolean;
  tint?: number;
  color?: number;        // tint for drawn objects (gems/butterflies/lights)
  /** Grabbable by walking over it (pops into the sparkle counter). */
  collectible?: boolean;
}

export type BlockedSet = Set<string>;

// ── Island shape ────────────────────────────────────────────────────────────
const ISLAND_SHAPE = [
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0],
  [0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
  [0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0],
  [0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0],
  [0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
];

// ── Zig-zag path (ONLY walkable tiles) ──────────────────────────────────────
const PATH_TILES = new Set<string>([
  // Entry clearing
  "3,9", "4,9", "5,9",
  // North to Castle
  "5,8", "5,7", "5,6", "6,6", "7,5", "7,6",
  // East through Enchanted Forest
  "7,7", "8,7", "9,7", "10,7", "11,7",
  // South zig
  "11,8", "11,9", "12,9", "13,9",
  // East zag through Sunny Meadow
  "13,8", "14,8", "15,8", "16,8",
  // South zig
  "16,9", "16,10", "16,11",
  // East through Meadow to Shop
  "17,11", "18,11", "19,11", "20,11",
  // North zig
  "20,10", "20,9", "21,9", "22,9",
  // South zag through Crystal Brook
  "22,10", "22,11", "23,11", "23,12",
  // Southeast to Lighthouse
  "24,12", "24,13", "25,13", "25,14", "25,15",
  // Branch south from entry (to guard + dig site)
  "4,10", "4,11", "5,11", "5,12", "6,12", "6,13", "7,13", "7,14", "8,14",
  // Extra path width for comfort
  "4,8", "6,7", "8,8", "9,8", "10,8",
  "12,8", "14,7", "15,7",
  "17,10", "18,10", "19,10",
  "21,10", "21,11",
  "24,14", "26,14", "26,15",
  // Path near pond
  "19,12", "20,12", "21,12",
]);

function isLand(c: number, r: number): boolean {
  if (r < 0 || r >= MAP_ROWS || c < 0 || c >= MAP_COLS) return false;
  return ISLAND_SHAPE[r][c] === 1;
}

function isPath(c: number, r: number): boolean {
  return PATH_TILES.has(`${c},${r}`);
}

function getGrassTile(c: number, r: number): number {
  const n = isLand(c, r-1), s = isLand(c, r+1), w = isLand(c-1, r), e = isLand(c+1, r);
  if (!n && !w) return G.TL; if (!n && !e) return G.TR;
  if (!s && !w) return G.BL; if (!s && !e) return G.BR;
  if (!n) return G.T; if (!s) return G.B; if (!w) return G.L; if (!e) return G.R;
  const nw = isLand(c-1,r-1), ne = isLand(c+1,r-1), sw = isLand(c-1,r+1), se = isLand(c+1,r+1);
  if (!nw) return G.IC_TL; if (!ne) return G.IC_TR; if (!sw) return G.IC_BL; if (!se) return G.IC_BR;
  return G.C;
}

export interface MapData {
  tiles: number[][];
  objects: WorldObject[];
  blocked: BlockedSet;
  pathTiles?: Set<string>;
}

export function buildMap(): MapData {
  const blocked: BlockedSet = new Set();
  const bk = (c: number, r: number) => blocked.add(`${c},${r}`);
  const tiles: number[][] = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    const row: number[] = [];
    for (let c = 0; c < MAP_COLS; c++) {
      row.push(isLand(c, r) ? getGrassTile(c, r) : W);
    }
    tiles.push(row);
  }

  // Block ALL non-path tiles
  for (let r = 0; r < MAP_ROWS; r++)
    for (let c = 0; c < MAP_COLS; c++)
      if (!isPath(c, r)) bk(c, r);

  const objects: WorldObject[] = [];
  const px = (c: number) => c * TILE_SIZE + TILE_SIZE / 2;
  const py = (r: number) => r * TILE_SIZE + TILE_SIZE / 2;

  // ── placement helpers ───────────────────────────────────────────────────
  const build = (c: number, r: number, key: string, scale: number, originY = 0.84, tint?: number) =>
    objects.push({ key, x: px(c), y: py(r), block: true, scale, originY, ...(tint !== undefined ? { tint } : {}) });
  const tree = (c: number, r: number, scale = 0.5, tint?: number) =>
    objects.push({ key: "tree", anim: "tree_sway", x: px(c), y: py(r), block: true, scale, originY: 0.82, ...(tint !== undefined ? { tint } : {}) });
  const rock = (c: number, r: number, key: string, scale = 0.7, tint?: number) =>
    objects.push({ key, x: px(c), y: py(r), scale, originY: 0.55, ...(tint !== undefined ? { tint } : {}) });
  const flower = (c: number, r: number, tint: number) =>
    objects.push({ key: "bush1", frame: 0, x: px(c), y: py(r), scale: 0.22, originY: 0.7, tint });
  const sheepAt = (c: number, r: number, scale = 0.5) =>
    objects.push({ key: "sheep", anim: "sheep_idle", x: px(c), y: py(r), scale, originY: 0.7 });
  // drawn creature / set-piece, sorted on the ground by its row
  const critter = (c: number, r: number, kind: DrawnKind, scale = 1, color?: number) =>
    objects.push({ drawn: kind, x: px(c), y: py(r), scale, ...(color !== undefined ? { color } : {}) });
  // floating drawn thing (butterfly / bird / fairy light) — hovers above the ground
  const floatAt = (c: number, r: number, kind: DrawnKind, color?: number, scale = 1) =>
    objects.push({ drawn: kind, x: px(c), y: py(r), depth: py(r) + 60, scale, ...(color !== undefined ? { color } : {}) });
  // drawn accent ON TOP of a building (windmill blades, beam, smoke, notes)
  const accent = (c: number, r: number, kind: DrawnKind, dyPx: number, color?: number) =>
    objects.push({ drawn: kind, x: px(c), y: py(r) + dyPx, depth: py(r) + 500, ...(color !== undefined ? { color } : {}) });
  // grabbable gem on a PATH tile
  const gem = (c: number, r: number, color: number) =>
    objects.push({ drawn: "gem", x: px(c), y: py(r), color, scale: 1.15, depth: 6, collectible: true });

  // ═══ REGION 1 · COZY VILLAGE — castle, bakery (+smoke), tower, garden ═══
  build(6, 5, "castle_blue", 0.85, 0.82);                  // Quest Hub 1
  build(4, 6, "house1_blue", 0.8, 0.85); accent(4, 6, "smoke", -54);   // bakery
  build(3, 4, "tower_blue", 0.7, 0.88);                    // village tower
  flower(3, 7, 0xff69b4); flower(3, 8, 0xffdd57); flower(4, 7, 0xff6b9d); flower(5, 5, 0xffa07a);
  critter(5, 10, "rabbit", 1); critter(6, 8, "rabbit", 0.85);
  rock(3, 6, "rock1", 0.7);

  // ═══ REGION 2 · ENCHANTED FOREST — wizard hut, treehouse, fairy ring, crystals, animal centre ═══
  build(8, 5, "house2_red", 0.85, 0.85); accent(8, 5, "fairy_light", -50, 0xb07cf0);  // wizard hut
  floatAt(8, 4, "fairy_light", 0x9ee8ff); floatAt(9, 5, "fairy_light", 0xfff0a0);
  tree(10, 4, 0.62);                                       // treehouse base
  objects.push({ key: "house3_blue", x: px(10), y: py(4) - 6, block: true, scale: 0.32, originY: 0.95 });
  for (const [c, r] of [[9, 3], [11, 3], [12, 3], [8, 3], [12, 4], [7, 4], [13, 4], [13, 5]] as const) tree(c, r, 0.5);
  for (const [c, r, col] of [[9, 6, 0xe74c3c], [10, 6, 0xff6b9d], [11, 6, 0xe74c3c], [10, 5, 0x9b59b6]] as const) critter(c, r, "mushroom", 0.9, col);
  build(12, 6, "house2_blue", 0.7, 0.85);                  // animal care centre
  critter(12, 7, "rabbit", 0.8); critter(13, 7, "duck", 0.8);
  build(13, 9, "house1_red", 0.9, 0.85);                   // Farmhouse (Quest Hub 2)

  // ═══ REGION 3 · SUNNY MEADOW — windmill, music house, library tree, blossoms, flowers, butterflies, sheep ═══
  build(15, 9, "tower_blue", 0.8, 0.88); accent(15, 9, "windmill_blades", -64);   // windmill
  build(17, 9, "house3_blue", 0.78, 0.85, 0xf6c14b); accent(17, 9, "music_notes", -50);  // music house
  tree(19, 9, 0.55);                                       // library tree
  build(20, 10, "house2_blue", 0.9, 0.85);                 // Shop (Quest Hub 3)
  tree(14, 11, 0.45, 0xffb6c1); tree(16, 12, 0.45, 0xffc0cb); tree(18, 12, 0.45, 0xffb6c1);  // cherry blossoms
  for (const [c, r, col] of [[14, 9, 0xff69b4], [15, 10, 0xffdd57], [16, 12, 0xff6b9d], [18, 13, 0xdda0dd], [15, 11, 0xffa07a], [14, 11, 0x98fb98], [19, 12, 0xffb347]] as const) flower(c, r, col);
  for (const [c, r, col] of [[14, 8, 0xffdd57], [16, 9, 0xff69b4], [18, 10, 0x87ceeb], [15, 7, 0xdda0dd], [17, 8, 0x98fb98]] as const) floatAt(c, r, "butterfly", col);
  sheepAt(15, 11, 0.5); sheepAt(17, 11, 0.45); sheepAt(19, 11, 0.5);
  critter(16, 8, "rabbit", 0.8);

  // ═══ REGION 4 · CRYSTAL BROOK — fishing pond, ducks, crystals, bridge, trees ═══
  objects.push({ drawn: "pond", x: px(21.5), y: py(12), depth: 3 });
  critter(21, 11, "duck", 0.9); critter(22, 12, "duck", 0.9); critter(20, 12, "duck", 0.8);
  critter(22, 10, "fox", 0.9);
  for (const [c, r, col] of [[23, 9, 0x9c27b0], [24, 10, 0x00bcd4], [22, 9, 0x00e5ff]] as const) critter(c, r, "gem", 0.8, col);  // crystal formations (decor)
  rock(23, 11, "rock4", 0.6); rock(23, 12, "rock4", 0.6);  // bridge stones
  tree(25, 9, 0.5); tree(23, 8, 0.5);

  // ═══ REGION 5 · STARLIGHT POINT — lighthouse (+beam), rainbow, baby dragon, stars ═══
  build(24, 13, "tower_blue", 0.85, 0.88); accent(24, 13, "lighthouse_beam", -66);  // Lighthouse (Quest Hub 4)
  objects.push({ drawn: "rainbow", x: px(25.5), y: py(13), depth: 1, scale: 0.9 });
  critter(26, 15, "fox", 1.0, 0xff6b35);                   // "baby dragon" — orange sparkly friend
  for (const [c, r] of [[24, 15], [27, 13], [26, 13]] as const) critter(c, r, "star", 0.8);

  // ═══ BORDERS · roaming creatures · birds in the trees ═══
  for (const [c, r] of [[5, 3], [7, 3], [15, 3], [17, 3], [19, 3], [21, 3], [23, 3], [25, 3], [16, 4], [18, 4], [20, 4], [22, 4]] as const) tree(c, r, 0.5);
  for (const [c, r] of [[26, 5], [27, 7], [26, 8], [27, 10], [26, 11], [27, 13]] as const) tree(c, r, 0.5);
  for (const [c, r] of [[5, 15], [8, 15], [10, 15], [12, 15], [16, 15], [20, 14], [22, 15]] as const) tree(c, r, 0.45);
  critter(6, 14, "fox", 0.95); critter(19, 13, "fox", 0.9);
  critter(9, 14, "rabbit", 0.85); sheepAt(11, 8, 0.4);
  floatAt(7, 3, "bird", 0x5dade2); floatAt(15, 3, "bird", 0x6ec6ff); floatAt(23, 3, "bird", 0x5dade2);
  rock(11, 10, "rock1", 0.7); rock(20, 8, "rock3", 0.7); rock(8, 11, "rock2", 0.7);

  // ═══ COLLECTIBLE GEMS along the path (gold · cyan · pink · green) ═══
  const GOLD = 0xffd700, CYAN = 0x00e5ff, PINK = 0xff69b4, GREEN = 0x76ff03;
  const gems: [number, number, number][] = [
    [5, 7, GOLD], [4, 10, GREEN],                 // village
    [8, 7, CYAN], [10, 8, PINK], [12, 9, GOLD],   // forest
    [15, 8, GREEN], [17, 11, CYAN], [19, 11, PINK], // meadow
    [21, 9, GOLD], [22, 10, GREEN], [21, 12, CYAN], // brook
    [24, 12, PINK], [25, 15, GOLD], [26, 14, CYAN], // starlight
  ];
  for (const [c, r, col] of gems) gem(c, r, col);

  return { tiles, objects, blocked, pathTiles: PATH_TILES };
}
