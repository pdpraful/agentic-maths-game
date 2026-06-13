# Progress

Status of Crystal Valley, mapped task-by-task to the three implementation plans, plus the
post-plan feature work that has since landed (3-zone progression, the LLM coach, TTS,
coachmarks, the full UX layer, victory screen, challenge enrichment). Living document — update
as work lands.

**Last updated:** 2026-06-13

## Summary

| Plan | File | Status | Tests |
|------|------|--------|-------|
| 1 — Backend core | [docs/superpowers/plans/2026-06-10-crystal-valley-backend.md](docs/superpowers/plans/2026-06-10-crystal-valley-backend.md) | ✅ **Done** + extended (zones, coach, streaks, recommendations) | ~138 backend `def test_` (incl. live tier) |
| 3 — AI layer | [docs/superpowers/plans/2026-06-10-crystal-valley-ai-layer.md](docs/superpowers/plans/2026-06-10-crystal-valley-ai-layer.md) | ✅ **Done** (live-validated) + LLM **coach** added | included above |
| 2 — Frontend game | [docs/superpowers/plans/2026-06-10-crystal-valley-frontend.md](docs/superpowers/plans/2026-06-10-crystal-valley-frontend.md) | ✅ **Done** + extended (3 zones, victory, TTS, coachmarks, HUDs) | 7 frontend test files |

Spec (the "why"): [docs/superpowers/specs/2026-06-10-crystal-valley-math-game-design.md](docs/superpowers/specs/2026-06-10-crystal-valley-math-game-design.md).

Everything in the three plans is built and verified. Since then the game has grown well past
the original single-zone v1: it is a **3-zone adventure** (Sunny Meadow → River Crossing →
Crystal Cave → Victory) with an LLM coach, read-aloud TTS, first-run coachmarks, and a full
icon-first UX layer. The remaining open item is still **one human-only thing**: a real
controller playtest on hardware (see Pending). The game is end-to-end playable today on
keyboard + (W3C-standard) controller, online or offline.

---

## Plan 1 — Backend core ✅ (+ extended)

Ref: `docs/superpowers/plans/2026-06-10-crystal-valley-backend.md`

| Task | What | Status | Key files |
|------|------|--------|-----------|
| 1 | Scaffold + health endpoint | ✅ | `backend/app/main.py` (`GET /api/health`) |
| 2 | DB layer + models | ✅ | `backend/app/db.py`, `models.py` |
| 3 | Content catalogs + seed loader + validation | ✅ | `backend/app/content/*.json`, `seeds.py` |
| 4 | Question engine (generators, property-tested) | ✅ | `backend/app/question_engine.py` |
| 5 | Mastery model (promote/demote, 80/20 review) | ✅ | `backend/app/mastery.py` |
| 6 | App factory + boot payload | ✅ | `backend/app/routers/profile.py`, `schemas.py` |
| 7 | Avatar endpoints (equip/buy) | ✅ | `backend/app/routers/profile.py` |
| 8 | Quest lifecycle (accept/complete/unlock/reward/evolution) | ✅ | `backend/app/routers/quests.py` |
| 9 | Challenge endpoints (next/attempt, resume, idempotent) | ✅ | `backend/app/routers/challenge.py` |
| 10 | Scripted hints (digit-free L1–2) | ✅ | `backend/app/hints.py`, `routers/hint.py` |
| 11 | Run script + LAN smoke | ✅ | `backend/run.sh` |

**Extended beyond the original plan (now wired into `create_app` / `models.py`):**
- **Zones** — `ZoneState` table + `routers/zones.py` (`POST /api/zones/check-completion`).
  Boot seeds zone 1 = `active`, zones 2–3 = `locked`; completing all quests in a zone marks it
  `complete` and unlocks the next. `ZONE_NAMES` lives in `schemas.py`. Boot payload now returns
  a `zones` array.
- **Streaks** — `QuestState.streak` (concept_id → consecutive-wrong count) via
  `ai/streak_tracker.py`, updated on each `/attempt`.
- **Adaptive recommendations** — `Recommendation` table + `ai/recommendation_store.py` +
  `ai/background_worker.py`; `/challenge/next` and `/attempt` consume `difficulty` / `tutoring`
  / `story` recommendations to inject Numeri dialogue. `app.state.background_worker` is created
  in `create_app`.
- **Story flavor** — `StoryFlavor` table; boot payload merges per-quest flavor + the flavor-NPC
  scripts (`flavor["_npcs"]` from `seeds.get_flavor_npcs()`).

**Review findings (from the post-build review) — open, low-priority, non-blocking:**
- `/attempt` idempotent replay returns *live* state, not a snapshot of the original outcome
  (and reports `promoted/demoted = false` on replay). Fine for an immediate client retry;
  revisit if multi-attempt interleaving becomes a thing.
- Promote/demote score reset uses `max(score, RESET)` on the destination concept (deliberate:
  don't punish a previously-practiced neighbour) — a documented departure from the spec's
  literal `:= 40/50`. **Confirm this is the desired behavior** or change to assignment.

---

## Plan 3 — AI layer ✅ (live-validated) + LLM coach

Ref: `docs/superpowers/plans/2026-06-10-crystal-valley-ai-layer.md`

| Task | What | Status | Key files |
|------|------|--------|-----------|
| 1 | LLM client + config + FakeLLM | ✅ | `backend/app/ai/llm_client.py`, `config.py` |
| 2 | Hint validator (answer-leak safety net) | ✅ | `backend/app/ai/validator.py` |
| 3 | Prompt builders (child-tuned) | ✅ | `backend/app/ai/prompts.py` |
| 4 | Hint graph (build→call→validate→fallback) | ✅ | `backend/app/ai/hint_graph.py` |
| 5 | Wire LLM into hint endpoint | ✅ | `backend/app/routers/hint.py`, `main.py` |
| 6 | Flavor graph (robust JSON parse) | ✅ | `backend/app/ai/flavor_graph.py` |
| 7 | `/api/pregenerate` + boot flavor | ✅ | `backend/app/routers/pregenerate.py` |
| 8 | Mocked end-to-end wiring test | ✅ | `backend/tests/test_ai_end_to_end.py` |
| 9 | **Live LLM tier** (real OpenRouter) | ✅ | `backend/tests/test_live_llm.py` |

Validated against **`deepseek/deepseek-v4-flash`**: real hints returned `source=llm` with
zero answer-leaks; flavor returned clean JSON. Model(s) configurable via
`CV_LIVE_MODELS` / `CV_HINT_MODEL` / `CV_FLAVOR_MODEL`. Key in `backend/.env`.

**LLM coach — the LLM's real, player-reachable job (NEW, beyond the original plan):**
Two new async endpoints in `backend/app/routers/coach.py`, mirroring the hint graph
(scripted-first, LLM-improves, validate, fall back on any timeout/error):
- `POST /api/word_problem {question_id}` → a themed word problem around the fixed numbers.
  `ai/coach_graph.run_word_problem` → `prompts.word_problem_system/word_problem_user` →
  `validator.validate_word_problem`, with `word_problems.scripted_word_problem` as the always-on
  fallback (and `theme_item` keyed off the quest template: BUILD/TRADE/REPAIR/UNLOCK).
- `POST /api/diagnose {question_id, answer_given}` → a warm, specific mistake tip (returns empty
  text when the answer was correct). `ai/coach_graph.run_diagnosis` →
  `prompts.tutoring_system/diagnosis_user`, validated with `validate_hint` (rejects
  empty/too-long/answer-leak), fallback `word_problems.scripted_diagnosis`.

The math stays server-authoritative; the LLM only writes words around fixed numbers and never
reveals the answer. Both are deliberately separate from the sync `/challenge` + `/attempt`
routes so the core loop is never blocked. Tested in `backend/tests/test_coach.py`.

Other `ai/` modules exist; not all are wired into a live route. **Wired:**
`recommendation_store`, `streak_tracker`, `background_worker` (via `challenge.py`),
`hint_graph`, `flavor_graph`, `coach_graph`. **Present but not (yet) on a player-reachable
route:** `difficulty_graph`, `story_graph`, `tutoring_graph`, `content_validator` (the latter
is exercised by `test_content_validator.py`).

---

## Plan 2 — Frontend game ✅ (+ extended)

Ref: `docs/superpowers/plans/2026-06-10-crystal-valley-frontend.md`

| Task | What | Status | Key files |
|------|------|--------|-----------|
| 1 | Asset pack selection | ✅ | **Tiny Swords** (Pixel Frog, CC0) → `frontend/public/assets/tinyswords/` (~42 files). Kenney Tiny Town retained on disk but **not loaded**. |
| 2 | Scaffold (Vite+React+TS+Tailwind v4+Vitest) | ✅ | `frontend/` |
| 3 | Backend CORS | ✅ | `backend/app/main.py`, `tests/test_cors.py` |
| 4 | API client + types | ✅ | `frontend/src/api/client.ts`, `types.ts` |
| 5+6 | Input service (gamepad + keyboard, edge detect) | ✅ | `frontend/src/input/` |
| 7 | Number-picker reducer | ✅ | `frontend/src/numberPicker/pickerState.ts` |
| 8 | Attempt retry queue (offline) | ✅ | `frontend/src/state/retryQueue.ts` |
| 9 | Focus-grid hook (d-pad menus) | ✅ | `frontend/src/ui/useFocusGrid.ts` |
| 10 | Store + screen router shell | ✅ | `frontend/src/state/store.ts`, `App.tsx` |
| 11 | Phaser bootstrap + zone scene | ✅ browser-verified | `frontend/src/game/scenes/BootScene.ts`, `ZoneScene.ts`, `overworld/map.ts` |
| 12 | Challenge UI + number picker + templates | ✅ browser-verified | `frontend/src/ui/ChallengeScreen.tsx` (React overlay), `game/challenge/` |
| 13 | Menus + retry flush + input lift + e2e | ✅ browser-verified | `frontend/src/ui/*.tsx`, `App.tsx` |
| 14 | UI/art overhaul (post-playtest) | ✅ browser-verified | Animated React title; challenge moved Phaser→**React overlay**; overworld art swapped to **Tiny Swords**; 1280×720 framebuffer; `GamepadDebug` removed |

### Post-plan feature work — DONE

**3-zone progression.** The live Phaser scene is a parameterized **`ZoneScene`** instantiated
three times. `game/config.ts` scene list is exactly `[BootScene, new ZoneScene(1),
new ZoneScene(2), new ZoneScene(3)]`. `BootScene` reads `store.activeZone` and starts the
matching `Zone{n}` scene. Each zone has its own map (`overworld/zone1Map.ts` /
`zone2Map.ts` / `zone3Map.ts`), castle/hub, flavor NPCs, and portal. Finishing all quests in a
zone spawns a **portal** (zones 1–2) that transitions to the next zone; finishing **zone 3**
(no portal configured) routes to the **VictoryScreen** (`ui/VictoryScreen.tsx`). Zone-state
helper `determineActiveZone` lives in the store. Covered by `zoneTransition.test.ts`,
`portalVisibility.test.ts`.

> ⚠️ **Legacy / dead code:** `frontend/src/game/scenes/OverworldScene.ts` still exists but is
> **not** in the scene list and is referenced nowhere else in `src/` — it predates `ZoneScene`
> and is a removal candidate. Do not treat it as the live scene.

**Art — Tiny Swords + hand-drawn decorations.** `BootScene` loads Tiny Swords (Pixel Frog, CC0):
64px terrain (`tilemap_grass`/`tilemap_sand`/water/shadow/foam), buildings (castles, houses,
tower), 192px unit sprites (pawn hero `pawn_blue` + run sheet, NPCs, warrior), trees, bushes,
rocks, clouds, gold. **Plus** hand-drawn animated vector decorations in
`game/overworld/decorations.ts` (creatures: rabbit/duck/bird/fox/butterfly; set-pieces:
gem/star/mushroom/rainbow/pond/fairy_light; building accents: windmill_blades/lighthouse_beam/
smoke/music_notes/lantern), placed via the `o.drawn` branch in `ZoneScene`. `zone1Map` builds
its themed regions.

**LLM coach wired into the challenge.** `ChallengeScreen` calls `api.wordProblem(question_id)`
to show a themed problem and `api.diagnose(question_id, answer)` for a tip on a wrong answer
(both fall back to scripted text on error).

**Read-aloud TTS.** `frontend/src/audio/speech.ts` (browser `SpeechSynthesis`) speaks the
objective, word problems, hints, and diagnosis tips. Store has `muted`/`setMuted`
(persisted as `cv_muted` in localStorage); toggle in `ui/MuteButton.tsx`.

**First-run coachmarks.** `ui/Coachmarks.tsx`, gated by `cv_coach_seen` in localStorage (gate
handled in `App.tsx`), spoken aloud for pre-readers.

**Full UX layer.**
- `ui/ObjectiveHud.tsx` — icon-first, zone-aware objective chip (Numeri face + verb + target
  pill + Ⓐ glyph); speaks the objective on change.
- `ui/OverworldHud.tsx` — ✨ sparkles + 💎 crystals counters + a zone-progress ribbon
  (per-zone dots + name + `done/total`). **Replaced the deleted `SparkleHud`.**
- In `ZoneScene`: waypoint arrow that points to the active hub, path-edge outline, interactive-
  building golden glow + on-building **Ⓐ** prompt (shown only when near a lit hub), hero
  rim-light (WebGL), Numeri companion that follows + reacts, collectible gem halos +
  walk-over pickup (`addSparkle`), dust puffs, fade-in/out and screen-flash on portal.

**Challenge enrichment.** `ui/ChallengeScreen.tsx` is a React overlay (not a Phaser scene):
Numeri character (`ui/Numeri.tsx`), live number line, emoji counters, WebAudio sfx
(`game/audio/sfx.ts`), confetti, **star rating** (3 = no wrong + no hints), crystal-reward
modal + **cosmetic-unlock** card (from the quest reward), TTS read-aloud. Reuses
`game/challenge/{ChallengeController,templates}`.

**DEV-only window handles.** `window.__api` + `window.__game` are attached only under
`import.meta.env.DEV` in `App.tsx` (stripped from prod builds).

Browser-verified end-to-end (Playwright): title → overworld → walk to hub → accept → solve
questions → reward → next quest unlocks; portal → next zone; menu (M) → focus-grid nav →
Quest Log → back.

**Art/UI note:** pixel-art world = Phaser (1280×720 framebuffer, FIT scale; world scale via
`CAMERA_ZOOM` in `ZoneScene`); text/UI (title, challenge, HUDs, menus, victory) = React for
native-resolution sharpness.

**Deviation from plan worth noting:** `AvatarScreen` is **equip-only** (no buy UI). The boot
payload returns only *owned* cosmetics, so there's no shop catalog to render yet. The
`/api/avatar/buy` endpoint exists and works; wiring a shop UI needs a shop-catalog endpoint
(see Pending). (Note: cosmetic *unlocks* still happen — they're granted as quest rewards and
surfaced in the challenge reward card.)

---

## Pending / open items

### Known issues / cleanup
1. **Empty `frontend/public/assets/audio/`.** All Phaser `load.audio(...)` calls in `BootScene`
   are **commented out** because the directory is empty (decoding Vite's index.html fallback
   produced ~21 console errors). `AudioManager` guards with `cache.audio.exists()`, so zone-
   music / SFX play calls no-op; in-challenge SFX use the WebAudio synth (`game/audio/sfx.ts`).
   To enable music: drop real CC0 `.mp3`s into the folder and uncomment the loads.
2. **Legacy `OverworldScene.ts`** — dead code, not in the scene list and unreferenced. Safe to
   delete once confirmed.

### Must-do before "ship to daughter"
3. **Real controller playtest (human + hardware).** Automated tools can't supply a physical
   gamepad (Gamepad API only exposes a pad to the page it's pressed in). Open
   `http://<mac-ip>:5173` in a real browser, press an Xbox/DualSense button, and confirm:
   stick/d-pad move, **A** confirm/submit, **B** back, **Y** hint, **Start** menu. Report any
   mis-mapped button (W3C "standard" layout is coded; Xbox should match). *Owner: user.*

### Decisions to confirm (Plan 1 review findings)
4. Promote/demote reset semantics: keep `max(score, RESET)` or switch to literal `:= 40/50`?
5. `/attempt` idempotent replay returning live (not snapshot) state — accept as-is?

### Polish (nice-to-have, not blocking v1)
6. Music + ambient zone audio (architecture + `AudioManager` ready; assets folder empty — see #1).
7. Couch-distance readability pass on font sizes (needs the TV).
8. Shop catalog endpoint → enable the buy UI in `AvatarScreen` (endpoint already exists).
9. Optional: wire avatar color choice to the hero pawn (blue/red/purple/yellow Tiny Swords
   variants exist); richer reward-modal animation.

### Future scope (explicitly out of v1 — no schema changes needed)
10. **Parent dashboard** — read-only over the already-populated `attempt` + `mastery` tables
    (time spent, accuracy, weak/strong concepts, weekly reports). Spec §"Parent Dashboard".
11. **Companions 2–5** (Lexi/Nova/Logic/Pixel) — `companion` table already seeds all five;
    add subject concepts + generators + per-companion graphs.
12. **Worlds beyond Crystal Valley** (Forest Kingdom ×, Ocean Realm ÷, Sky Academy fractions,
    Inventor City decimals) — new maps + concept rows + generators. (Note: zones 1–3 inside
    Crystal Valley are now built; this is about *new worlds*.)
13. **Multi-profile** (siblings) — all player-state tables already key on `profile_id`.
14. **Cloud hosting** — currently Mac-on-demand over LAN; would need auth + API-key protection.
15. **Git** — repo is intentionally not initialized yet.

---

## How to pick up the next piece

- Want the **dashboard**? It's pure read over existing tables — start at `backend/app/models.py`
  (`Attempt`, `Mastery`) and add a `routers/dashboard.py`. No migration.
- Want a **new world**? See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §6 "Extending it".
- Want **music**? Drop CC0 `.mp3`s into `frontend/public/assets/audio/` and uncomment the
  `load.audio(...)` lines in `frontend/src/game/scenes/BootScene.ts`.
- Want to wire the **shop**? Add a shop-catalog endpoint, then the buy path in
  `frontend/src/ui/AvatarScreen.tsx` (currently equip-only by design).
- Everything's task-by-task in the three plan files under `docs/superpowers/plans/`.
