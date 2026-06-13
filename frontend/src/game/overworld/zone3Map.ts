// ---------------------------------------------------------------------------
// Zone 3: Crystal Cave — the final zone.
//
// A dark, cavernous landscape with crystal formations, cave walls blocking
// the edges, and minecart tracks winding through the terrain. The tilemap
// uses tilemap_sand (9×6 of 64px) as the cave floor, with crystal decorations
// rendered as twinkle objects.
// ---------------------------------------------------------------------------

import { MAP_COLS, MAP_ROWS, TILE_SIZE, type MapData, type WorldObject, type BlockedSet } from './map';

// ── Zone 3 configuration ────────────────────────────────────────────────────
export const ZONE3_CASTLE_COL = 15;
export const ZONE3_CASTLE_ROW = 6;
export const ZONE3_PORTAL_COL: null = null; // No portal — final zone
export const ZONE3_PORTAL_ROW: null = null;
export const ZONE3_ENTRY_COL = 6;
export const ZONE3_ENTRY_ROW = 12;

// ── Flavor NPC configuration ────────────────────────────────────────────────
export interface FlavorNpcConfig {
  id: string;
  col: number;
  row: number;
  spriteKey: string;
  dialogueKeys: string[];
}

export const ZONE3_FLAVOR_NPCS: FlavorNpcConfig[] = [
  {
    id: 'zone3_miner',
    col: 8,
    row: 8,
    spriteKey: 'npc_miner',
    dialogueKeys: ['zone3_miner'],
  },
  {
    id: 'zone3_scholar',
    col: 20,
    row: 10,
    spriteKey: 'npc_scholar',
    dialogueKeys: ['zone3_scholar'],
  },
];

// ── Tile frame indices (tilemap_sand: 9 cols per row, same layout as grass) ─
const S = {
  TL: 0, T: 1, TR: 2,
  L: 9, C: 10, R: 11,
  BL: 18, B: 19, BR: 20,
  IC_TL: 3, IC_TR: 4,
  IC_BL: 12, IC_BR: 13,
  CLIFF_T: 27, CLIFF_M: 36, CLIFF_B: 45,
};

const W = -1; // Water / void (dark cave void)

// Cave island shape — a large cavern interior with rough edges
const CAVE_SHAPE = [
  //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29
  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 0
  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 1
  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 2
  [ 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0], // row 3
  [ 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0], // row 4
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 5
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 6
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 7
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 8
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 9
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 10
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 11
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 12
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 13
  [ 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], // row 14
  [ 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0], // row 15
  [ 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0], // row 16
  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 17
  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 18
  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 19
];

function isCave(c: number, r: number): boolean {
  if (r < 0 || r >= MAP_ROWS || c < 0 || c >= MAP_COLS) return false;
  return CAVE_SHAPE[r][c] === 1;
}

/** Determine the correct edge tile for a cave floor cell based on neighbors. */
function getCaveTile(c: number, r: number): number {
  const n = isCave(c, r - 1);
  const s = isCave(c, r + 1);
  const w = isCave(c - 1, r);
  const e = isCave(c + 1, r);

  // Corners
  if (!n && !w) return S.TL;
  if (!n && !e) return S.TR;
  if (!s && !w) return S.BL;
  if (!s && !e) return S.BR;
  // Edges
  if (!n) return S.T;
  if (!s) return S.B;
  if (!w) return S.L;
  if (!e) return S.R;
  // Inner corners
  const nw = isCave(c - 1, r - 1);
  const ne = isCave(c + 1, r - 1);
  const sw = isCave(c - 1, r + 1);
  const se = isCave(c + 1, r + 1);
  if (!nw) return S.IC_TL;
  if (!ne) return S.IC_TR;
  if (!sw) return S.IC_BL;
  if (!se) return S.IC_BR;
  // Full center
  return S.C;
}

export function buildZone3Map(): MapData {
  const blocked: BlockedSet = new Set();
  const bk = (c: number, r: number) => blocked.add(`${c},${r}`);

  // ── Build tile grid ────────────────────────────────────────────────────────
  const tiles: number[][] = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    const row: number[] = [];
    for (let c = 0; c < MAP_COLS; c++) {
      if (isCave(c, r)) {
        row.push(getCaveTile(c, r));
      } else {
        row.push(W); // void / dark cave exterior
      }
    }
    tiles.push(row);
  }

  // Block void tiles and cave edges from walking
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      if (!isCave(c, r)) {
        bk(c, r);
      } else {
        const tile = tiles[r][c];
        if (tile !== S.C && tile !== S.IC_TL && tile !== S.IC_TR && tile !== S.IC_BL && tile !== S.IC_BR) {
          bk(c, r);
        }
      }
    }
  }

  // ── Objects ────────────────────────────────────────────────────────────────
  const objects: WorldObject[] = [];
  const px = (c: number) => c * TILE_SIZE + TILE_SIZE / 2;
  const py = (r: number) => r * TILE_SIZE + TILE_SIZE / 2;

  // ── Castle (crystal fortress) ──────────────────────────────────────────────
  objects.push({
    key: 'castle_blue',
    x: px(ZONE3_CASTLE_COL),
    y: py(ZONE3_CASTLE_ROW),
    block: true,
    scale: 0.85,
    originY: 0.82,
  });
  bk(14, 6); bk(15, 6); bk(16, 6);
  bk(14, 5); bk(15, 5); bk(16, 5);

  // ── Cave wall formations (blocking rock pillars around edges) ──────────────
  const wallPositions: [number, number][] = [
    [4, 4], [5, 4], [6, 4], [7, 4],
    [22, 4], [23, 4], [24, 4], [25, 4],
    [4, 15], [5, 15], [24, 15], [25, 15],
    [3, 8], [3, 9], [3, 10],
    [26, 8], [26, 9], [26, 10],
  ];
  for (const [c, r] of wallPositions) {
    objects.push({
      key: 'rock4',
      x: px(c),
      y: py(r),
      block: true,
      scale: 1.2,
      originY: 0.6,
    });
    bk(c, r);
  }

  // ── Crystal formations (twinkle decorations) ───────────────────────────────
  const crystalPositions: [number, number][] = [
    [5, 6], [7, 5], [10, 4], [12, 5],
    [18, 4], [21, 5], [24, 6], [25, 8],
    [4, 12], [6, 14], [9, 13], [13, 14],
    [17, 14], [20, 13], [23, 14], [25, 12],
    [11, 8], [19, 8], [13, 10], [17, 10],
  ];
  for (const [c, r] of crystalPositions) {
    objects.push({
      key: 'gold_resource',
      x: px(c),
      y: py(r),
      scale: 0.9,
      originY: 0.6,
      twinkle: true,
    });
  }

  // ── Minecart tracks (path details — decorative, walkable) ──────────────────
  const trackPositions: [number, number][] = [
    [7, 9], [8, 9], [9, 9], [10, 9], [11, 9], [12, 9],
    [13, 9], [14, 9], [15, 9],
    [7, 11], [8, 11], [9, 11], [10, 11], [11, 11], [12, 11],
    [18, 11], [19, 11], [20, 11], [21, 11], [22, 11], [23, 11],
  ];
  for (const [c, r] of trackPositions) {
    objects.push({
      key: 'rock1',
      x: px(c),
      y: py(r),
      scale: 0.4,
      originY: 0.5,
    });
  }

  // ── Stalagmites (blocking rock formations inside the cave) ─────────────────
  const stalagmitePositions: [number, number][] = [
    [8, 6], [12, 7], [20, 6], [22, 8],
    [6, 10], [10, 13], [16, 12], [22, 13],
  ];
  for (const [c, r] of stalagmitePositions) {
    objects.push({
      key: 'rock3',
      x: px(c),
      y: py(r),
      block: true,
      scale: 0.9,
      originY: 0.6,
    });
    bk(c, r);
  }

  // ── Glowing mushroom clusters (ambient decoration, walkable) ───────────────
  const mushroomPositions: [number, number][] = [
    [5, 8], [9, 6], [14, 12], [21, 9],
    [18, 13], [7, 13], [24, 10], [11, 11],
  ];
  for (const [c, r] of mushroomPositions) {
    objects.push({
      key: 'bush2',
      x: px(c),
      y: py(r),
      scale: 0.4,
      originY: 0.7,
    });
  }

  return { tiles, objects, blocked };
}
