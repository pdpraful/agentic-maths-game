// ---------------------------------------------------------------------------
// Zone 2: River Crossing
//
// A forest island split by a river running vertically through the middle.
// Two bridges connect the east and west halves. The terrain is grass with
// water tiles forming the river channel. Decorations include fishing spots,
// market stalls, and dense trees along the riverbanks.
//
// Uses the same tile system as zone 1 (tilemap_grass: 9 cols × 6 rows of 64px).
// ---------------------------------------------------------------------------

import { MAP_COLS, MAP_ROWS, TILE_SIZE, type WorldObject, type BlockedSet, type MapData } from "./map";

// ── Zone 2 key positions ────────────────────────────────────────────────────
export const ZONE2_CASTLE_COL = 14;
export const ZONE2_CASTLE_ROW = 5;
export const ZONE2_PORTAL_COL = 24;
export const ZONE2_PORTAL_ROW = 13;
export const ZONE2_ENTRY_COL = 4;
export const ZONE2_ENTRY_ROW = 9;

// ── Flavor NPC configuration ────────────────────────────────────────────────
export interface FlavorNpcConfig {
  id: string;
  col: number;
  row: number;
  spriteKey: string;
  dialogueKeys: string[];
}

export const ZONE2_FLAVOR_NPCS: FlavorNpcConfig[] = [
  {
    id: "zone2_fisher",
    col: 11,
    row: 10,
    spriteKey: "npc_fisher",
    dialogueKeys: ["zone2_fisher"],
  },
  {
    id: "zone2_merchant",
    col: 16,
    row: 9,
    spriteKey: "npc_merchant",
    dialogueKeys: ["zone2_merchant"],
  },
];

// ── Tile frame indices (same tilemap_grass as zone 1) ───────────────────────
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

// Water = -1 (no grass tile, water bg shows through)
const W = -1;

// ── Island shape with river channel ─────────────────────────────────────────
// 1 = land, 0 = water (ocean), 2 = river (walkable water for visual only)
// The river runs roughly through columns 12-13 with bridge crossings at rows 7 and 12.
const TERRAIN = [
  //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29
  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 0
  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 1
  [ 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0], // row 2
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0], // row 3
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 4
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 5
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 6
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 7  ← bridge
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 8
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 9
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 10
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 11
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 12 ← bridge
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 13
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 14
  [ 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0], // row 15
  [ 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], // row 16
  [ 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0], // row 17
  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 18
  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 19
];

function isLand(c: number, r: number): boolean {
  if (r < 0 || r >= MAP_ROWS || c < 0 || c >= MAP_COLS) return false;
  return TERRAIN[r][c] === 1;
}

/** Determine the correct edge tile for a land cell based on neighbors. */
function getGrassTile(c: number, r: number): number {
  const n = isLand(c, r - 1);
  const s = isLand(c, r + 1);
  const w = isLand(c - 1, r);
  const e = isLand(c + 1, r);

  // Corners
  if (!n && !w) return G.TL;
  if (!n && !e) return G.TR;
  if (!s && !w) return G.BL;
  if (!s && !e) return G.BR;
  // Edges
  if (!n) return G.T;
  if (!s) return G.B;
  if (!w) return G.L;
  if (!e) return G.R;
  // Inner corners
  const nw = isLand(c - 1, r - 1);
  const ne = isLand(c + 1, r - 1);
  const sw = isLand(c - 1, r + 1);
  const se = isLand(c + 1, r + 1);
  if (!nw) return G.IC_TL;
  if (!ne) return G.IC_TR;
  if (!sw) return G.IC_BL;
  if (!se) return G.IC_BR;
  // Full center
  return G.C;
}

export function buildZone2Map(): MapData {
  const blocked: BlockedSet = new Set();
  const bk = (c: number, r: number) => blocked.add(`${c},${r}`);

  // ── Build tile grid ────────────────────────────────────────────────────────
  const tiles: number[][] = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    const row: number[] = [];
    for (let c = 0; c < MAP_COLS; c++) {
      if (isLand(c, r)) {
        row.push(getGrassTile(c, r));
      } else {
        row.push(W); // water (ocean or river)
      }
    }
    tiles.push(row);
  }

  // Block water tiles and island edges from walking
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      if (!isLand(c, r)) {
        bk(c, r);
      } else {
        const tile = tiles[r][c];
        if (tile !== G.C && tile !== G.IC_TL && tile !== G.IC_TR && tile !== G.IC_BL && tile !== G.IC_BR) {
          bk(c, r);
        }
      }
    }
  }

  // ── Objects ────────────────────────────────────────────────────────────────
  const objects: WorldObject[] = [];
  const px = (c: number) => c * TILE_SIZE + TILE_SIZE / 2;
  const py = (r: number) => r * TILE_SIZE + TILE_SIZE / 2;

  // ── Castle (river crossing fortress, center-east) ──────────────────────────
  objects.push({ key: "castle_blue", x: px(ZONE2_CASTLE_COL), y: py(ZONE2_CASTLE_ROW), block: true, scale: 0.85, originY: 0.82 });
  bk(13, 5); bk(14, 5); bk(15, 5); bk(13, 4); bk(14, 4); bk(15, 4);

  // ── Bridges over the river (cols 12-13, rows 7 and 12) ─────────────────────
  objects.push({ key: "bridge", x: px(12), y: py(7), scale: 1.0, originY: 0.5, depth: 1 });
  objects.push({ key: "bridge", x: px(13), y: py(7), scale: 1.0, originY: 0.5, depth: 1 });
  objects.push({ key: "bridge", x: px(12), y: py(12), scale: 1.0, originY: 0.5, depth: 1 });
  objects.push({ key: "bridge", x: px(13), y: py(12), scale: 1.0, originY: 0.5, depth: 1 });

  // ── Trees — dense forest along riverbanks ──────────────────────────────────
  const treePositions: [number, number][] = [
    // West bank trees
    [3, 4], [4, 5], [3, 7], [3, 11], [4, 13], [3, 14],
    [5, 3], [9, 4], [10, 6], [10, 8], [9, 11], [10, 13],
    // East bank trees
    [15, 3], [16, 4], [17, 6], [18, 3], [25, 4], [26, 6],
    [25, 8], [26, 10], [25, 12], [26, 14], [17, 14], [18, 15],
    // Scattered interior
    [7, 6], [8, 4], [20, 7], [22, 5], [21, 10], [19, 12],
  ];
  for (const [c, r] of treePositions) {
    objects.push({ key: "tree", anim: "tree_sway", x: px(c), y: py(r), block: true, scale: 0.5, originY: 0.82 });
    bk(c, r);
  }

  // ── Fishing spots (decorative, along river edge) ───────────────────────────
  objects.push({ key: "fishing_spot", x: px(11), y: py(9), scale: 0.7, originY: 0.6 });
  objects.push({ key: "fishing_spot", x: px(11), y: py(11), scale: 0.7, originY: 0.6 });

  // ── Market stalls (on east side near bridge) ───────────────────────────────
  objects.push({ key: "market_stall", x: px(16), y: py(8), block: true, scale: 0.8, originY: 0.8 });
  bk(16, 8);
  objects.push({ key: "market_stall", x: px(18), y: py(8), block: true, scale: 0.8, originY: 0.8 });
  bk(18, 8);

  // ── Houses (small river village) ───────────────────────────────────────────
  objects.push({ key: "house1_blue", x: px(6), y: py(5), block: true, scale: 0.95, originY: 0.85 });
  bk(6, 5); bk(6, 4);
  objects.push({ key: "house2_blue", x: px(20), y: py(11), block: true, scale: 0.95, originY: 0.85 });
  bk(20, 11); bk(20, 10);

  // ── Tower (guard post near portal) ─────────────────────────────────────────
  objects.push({ key: "tower_blue", x: px(23), y: py(14), block: true, scale: 0.85, originY: 0.88 });
  bk(23, 14); bk(23, 13);

  // ── Bushes (decorative, walkable) ──────────────────────────────────────────
  const bushPositions: [number, number, string][] = [
    [5, 8, "bush1"], [7, 10, "bush2"], [8, 12, "bush3"],
    [16, 6, "bush1"], [19, 9, "bush2"], [22, 7, "bush3"],
    [21, 13, "bush1"], [17, 11, "bush2"], [6, 14, "bush3"],
  ];
  for (const [c, r, key] of bushPositions) {
    objects.push({ key, frame: 0, x: px(c), y: py(r), scale: 0.45, originY: 0.7 });
  }

  // ── Rocks (ground detail, walkable) ────────────────────────────────────────
  const rockPositions: [number, number, string][] = [
    [5, 10, "rock1"], [9, 6, "rock2"], [7, 13, "rock3"],
    [17, 10, "rock4"], [22, 9, "rock1"], [24, 11, "rock2"],
    [19, 14, "rock3"], [15, 12, "rock4"],
  ];
  for (const [c, r, key] of rockPositions) {
    objects.push({ key, x: px(c), y: py(r), scale: 1, originY: 0.5 });
  }

  // ── Gold/treasure (cosmetic twinkle) ───────────────────────────────────────
  const goldPositions: [number, number][] = [
    [6, 9], [8, 7], [17, 7], [21, 6], [23, 12], [19, 13], [7, 14],
  ];
  for (const [c, r] of goldPositions) {
    objects.push({ key: "gold_resource", x: px(c), y: py(r), scale: 0.85, originY: 0.6, twinkle: true });
  }

  return { tiles, objects, blocked };
}
