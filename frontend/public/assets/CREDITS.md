# Asset Credits

## Overworld art — Tiny Swords (ACTIVE)

- **Tiny Swords** by **Pixel Frog** — CC0 (public domain, no attribution required; credited
  anyway). https://pixelfrog-assets.itch.io/tiny-swords
  - Files live in `tinyswords/` (fetched from the mirror `github.com/timwmillard/tinyswords`).
  - High-res fantasy pixel art: **64px terrain tiles**, **192px animated unit frames**,
    128px decorations/props.
  - Redistribution/reselling of the raw pack is not permitted; use in the game is free.

### Files loaded by `frontend/src/game/scenes/BootScene.ts`

All paths below are under `frontend/public/assets/tinyswords/`. The active world scene
is the parameterized [`ZoneScene`](../../src/game/scenes/ZoneScene.ts) (Zone1/2/3),
started by `BootScene` from `store.activeZone`.

#### Terrain
| Key | File | Layout | Used as |
|-----|------|--------|---------|
| `tilemap_grass` | `tilemap_grass.png` | 9×6 of 64px | Grass island surface (top 3 rows) + cliff/elevation faces (bottom 3 rows). |
| `tilemap_sand`  | `tilemap_sand.png`  | 9×6 of 64px | Sand tilemap (same layout) for paths/beach. |
| `ground`        | `ground.png`        | grid of 64px | Legacy seamless grass fill, kept for full-grass center where needed. |
| `water_bg`      | `water_bg.png`      | single 64×64 | Water background, tiled underneath everything. |
| `water_foam`    | `water_foam.png`    | 48×3 of 64px | Animated edge foam. |
| `shadow`        | `shadow.png`        | 3×3 of 64px  | Cliff shadow below elevated terrain. |

#### Buildings (single images, blocking)
| Key | File |
|-----|------|
| `castle_blue` | `castle_blue.png` |
| `house1_blue` / `house2_blue` / `house3_blue` | `house{1,2,3}_blue.png` |
| `house1_red` / `house2_red` | `house{1,2}_red.png` |
| `tower_blue` | `tower_blue.png` |

#### Units (192px frames)
| Key | File | Layout | Used as |
|-----|------|--------|---------|
| `pawn_blue`     | `pawn_blue.png`     | 6×6 of 192px | **Hero** idle (row 0) → anim `hero_idle`. |
| `pawn_blue_run` | `pawn_blue_run.png` | 6×1 of 192px | Hero run → anim `hero_run`. |
| `pawn_red`      | `pawn_red.png`      | 6×6 of 192px | **NPC** idle → anim `npc_idle`. |
| `pawn_red_run`  | `pawn_red_run.png`  | 6×1 of 192px | NPC run (loaded; no anim registered yet). |
| `warrior_blue`  | `warrior_blue.png`  | 6×6 of 192px | NPC variety → anim `warrior_idle`. |
| `tree`          | `tree.png`          | 4×3 of 192px | Trees, frames 0–3 sway → anim `tree_sway`. Blocking. |
| `sheep`         | `sheep_idle.png`    | 8×1 of 128px | Ambient sheep → anim `sheep_idle`. Walk-through. |

#### Decorations / props
| Key | File | Layout |
|-----|------|--------|
| `bush1` / `bush2` / `bush3` | `bush{1,2,3}.png` | 8 frames, 128×128 each |
| `rock1`–`rock4`             | `rock{1..4}.png`  | 64×64 static |
| `cloud1`–`cloud3`           | `cloud{1,2,3}.png` | 576×256 decorative background |
| `water_rocks1` / `water_rocks2` | `water_rocks{1,2}.png` | 1024×64 strips, 16 frames of 64px |
| `gold`           | `gold.png`          | Treasure pickup; stands in for the 💎 currency visual. |
| `gold_resource`  | `gold_resource.png` | Gold-pile resource variant. |

> Extra Tiny Swords files exist in the folder but are **not** loaded by `BootScene`:
> `dust.png`, `gold_stone.png`, `house_blue.png` / `house_red.png` (old single cottages),
> `pawn_blue_new.png` / `pawn_red_new.png`, `tower_red.png`, `water_splash.png`.
> Palette swaps / extra units (goblins, more castles/towers) can be added if the world grows.

### Animations (defined in `BootScene.create()`)

```ts
mk("hero_idle",    "pawn_blue",     0, 5, 8);
mk("hero_run",     "pawn_blue_run", 0, 5, 10);
mk("npc_idle",     "pawn_red",      0, 5, 7);
mk("warrior_idle", "warrior_blue",  0, 5, 7);
mk("sheep_idle",   "sheep",         0, 7, 8);
mk("tree_sway",    "tree",          0, 3, 4);
```

`mk(key, sheet, start, end, frameRate)` builds a looping (`repeat: -1`) anim. After
registering anims and the `AudioManager`, `BootScene` starts `Zone${activeZone}`.

## Hand-drawn vector decorations & creatures (NOT assets)

Tiny Swords ships no butterflies, rabbits, ducks, windmills, etc., so these are **drawn at
runtime as Phaser `Graphics`/shapes inside a `Container`** — no image files, crisp at any
zoom. They live in [`frontend/src/game/overworld/decorations.ts`](../../src/game/overworld/decorations.ts)
and are placed by [`ZoneScene`](../../src/game/scenes/ZoneScene.ts) via
`drawDecoration(scene, kind, opts)`. Each factory adds a small self-contained looping tween
so the world feels alive. Building "accents" are layered ON TOP of Tiny Swords buildings so
same-shape buildings read as different places.

`DrawnKind` (all hand-drawn, CC0 — original to this project):

- **Collectibles:** `gem`, `star`
- **Creatures:** `butterfly`, `rabbit`, `duck`, `bird`, `fox`
- **Set pieces:** `mushroom`, `rainbow`, `pond`, `fairy_light`
- **Building accents:** `windmill_blades`, `lighthouse_beam`, `smoke`, `music_notes`, `lantern`

(Numeri, the in-challenge companion, is likewise drawn — see `ui/Numeri.tsx` — not a Tiny
Swords sprite.)

## Kenney Tiny Town / Tiny Dungeon (RETAINED, not currently loaded)

Present in `tiles/` for the future cave zone; **not** loaded by the current build.

- **Kenney "Tiny Town"** — CC0. https://kenney.nl/assets/tiny-town — 16×16.
  - `tiles/tinytown_packed.png`, plus `tiles/tinytown_spaced.png` and
    `tiles/tinytown_sample.png` (reference).
- **Kenney "Tiny Dungeon"** — CC0. https://kenney.nl/assets/tiny-dungeon
  - `tiles/dungeon_packed.png` — intended for zone 3 (Crystal Cave).

In the Kenney sets characters are *tiles inside the packed sheet* (no separate hero sheet) —
unlike Tiny Swords, which ships proper per-unit animated sprite sheets.

## Audio

**None bundled** — `frontend/public/assets/audio/` is currently empty. The `this.load.audio(...)`
calls in `BootScene.preload()` are **commented out**: loading the missing files produced
~21 "Unable to decode audio data" console errors (Phaser tries to decode Vite's `index.html`
fallback). To enable music/SFX, drop real CC0 `.mp3`s (e.g. Kenney audio packs) into
`audio/` and uncomment those loads. `AudioManager` guards with `cache.audio.exists()`, so
play calls no-op meanwhile. In-challenge SFX use the WebAudio synth in
[`frontend/src/game/audio/sfx.ts`](../../src/game/audio/sfx.ts) instead.
