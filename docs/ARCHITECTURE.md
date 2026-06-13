# Architecture

Read this to understand how Crystal Valley is put together and **where to look for what**.
Pair it with [SEQUENCE_FLOWS.md](SEQUENCE_FLOWS.md) (runtime behavior),
[DATA_MODEL.md](DATA_MODEL.md) (persistence), and [API.md](API.md) (the contract).

> **Mental model:** the **pixel-art world is Phaser**; everything that is **text or UI is React**
> over the top of the Phaser canvas (objective banner, resource HUD, the math challenge, dialogue,
> coachmarks, mute toggle, victory screen). Audio is split too: **overworld ambience = Phaser
> `AudioManager`**, **in-challenge SFX = a WebAudio synth** (`game/audio/sfx.ts`), and **read-aloud
> narration = the browser `SpeechSynthesis` wrapper** (`audio/speech.ts`).

---

## 1. The big picture

Two processes on one machine. The browser (TV or laptop) runs the game; FastAPI serves the
API + game logic + AI; SQLite is the database. They talk REST/JSON over the LAN.

```mermaid
flowchart LR
  subgraph Browser["BROWSER — http://<mac-ip>:5173"]
    React["React shell<br/>(title, menus, HUDs, challenge,<br/>dialogue, victory)"]
    Phaser["Phaser 3 canvas<br/>(ZoneScene ×3 overworld)"]
    Input["InputService<br/>(gamepad + keyboard,<br/>one poll loop)"]
    Store["Zustand store<br/>(boot, screen, zones, sparkles, muted)"]
    TTS["speech.ts<br/>(read-aloud)"]
    Queue["RetryQueue<br/>(localStorage)"]
  end

  subgraph Mac["MAC — FastAPI :8000"]
    API["REST routers"]
    QE["Question engine<br/>(deterministic)"]
    MM["Mastery model"]
    AI["AI layer (LangGraph)<br/>hint + coach + flavor + adaptive"]
    DB[("SQLite game.db (WAL)")]
  end

  OR["OpenRouter<br/>(LLM)"]

  React <--> Store
  Phaser <--> Store
  React --> TTS
  Input --> React
  Input --> Phaser
  React -->|"REST/JSON"| API
  Phaser -->|"REST/JSON"| API
  Queue -.->|"retry on reconnect"| API
  API --> QE
  API --> MM
  API --> AI
  API <--> DB
  AI -.->|"live hint / word problem / diagnosis / batch flavor"| OR
  AI -.->|"timeout/error/leak → fallback"| MM
```

**Two non-negotiable invariants:**

1. **Server-authoritative answers.** `/api/challenge/next` returns only question *params*
   (e.g. `{op:"+", presentation:"missing_b", given:{a:9, c:10}}`) — never the answer.
   The server stores the answer in `issued_question.answer`, validates on `/api/attempt`,
   and is the sole source of truth for correctness + mastery. *Why: no client-side cheating,
   consistent mastery, and the LLM can never hand a child the answer.*
2. **The LLM is never load-bearing.** Every AI path (live hint, themed word problem, mistake
   diagnosis, quest flavor, adaptive recommendations) degrades to a deterministic/scripted result
   on timeout, error, malformed output, or an answer-leak. The game is fully playable offline with
   no API key.

---

## 2. Where to look for what

### Backend — `backend/app/`
| You want to… | Look in |
|---|---|
| Add/change the HTTP contract | `routers/` (`profile.py`, `quests.py`, `challenge.py`, `hint.py`, `coach.py`, `pregenerate.py`, `zones.py`) |
| Change how math questions are generated | `question_engine.py` (pure, deterministic, property-tested) |
| Change difficulty/promotion logic | `mastery.py` (pure scoring) + the movement glue in `routers/challenge.py` |
| Change DB shape | `models.py` (SQLAlchemy), then it's auto-created at boot |
| Change game content (quests, concepts, cosmetics, npc flavor) | `content/*.json` (no migration needed) + validated by `seeds.py` |
| Change scripted hint wording | `hints.py` |
| Change scripted word-problem / diagnosis wording (the keyless fallback) | `word_problems.py` |
| Touch the AI | `ai/` — `llm_client.py`, `config.py`, `prompts.py`, `validator.py`, `hint_graph.py`, `coach_graph.py`, `flavor_graph.py` (and the adaptive layer, below) |
| Touch the adaptive-learning layer | `ai/background_worker.py`, `ai/recommendation_store.py`, `ai/streak_tracker.py` (wired into `routers/challenge.py`) |
| Change response shapes | `schemas.py` (Pydantic; also `ZONE_NAMES`) |
| App wiring / startup / CORS / LLM attach / background worker | `main.py` (the `create_app()` factory) |

> Several `ai/` modules are **scaffolding not yet on the player path**: `difficulty_graph.py`,
> `story_graph.py`, `tutoring_graph.py`, `content_validator.py`. The *live* AI paths are
> `hint_graph` (via `/hint`), `coach_graph` (via `/word_problem` + `/diagnose`), `flavor_graph`
> (via `/pregenerate` + boot flavor), and the recommendation/streak/background-worker glue that
> `challenge.py` reads. Verify against the imports before relying on the others.

### Frontend — `frontend/src/`
| You want to… | Look in |
|---|---|
| Call the backend | `api/client.ts` (typed `Api` class) + `api/types.ts` (shared types) |
| Change controller/keyboard mapping | `input/gamepad.ts`, `input/keyboard.ts`, `input/actions.ts` |
| Change how input is polled/dispatched | `input/inputService.ts` (one instance, owned by `App.tsx`) |
| Change a zone's map / ground / object placement / NPC + hub spots | `game/overworld/zone1Map.ts`, `zone2Map.ts`, `zone3Map.ts` (and shared types/consts in `map.ts`) |
| Change overworld behavior (walk, NPCs, Numeri, camera, portals, collectibles) | `game/scenes/ZoneScene.ts` (`CAMERA_ZOOM` const = camera knob; one parameterized scene per zone) |
| Change/add hand-drawn animated decorations & creatures | `game/overworld/decorations.ts` (`drawDecoration()` factory) |
| Change which art is loaded / animations | `game/scenes/BootScene.ts` (Tiny Swords sheets + anim defs; also starts the active `ZoneScene`) |
| Change the math challenge UI/flow | `ui/ChallengeScreen.tsx` (React overlay) + `game/challenge/` (`ChallengeController.ts`, `templates.ts`) |
| Change number-entry logic | `numberPicker/pickerState.ts` (pure reducer) |
| Change the overworld HUDs | `ui/ObjectiveHud.tsx` (icon-first objective banner), `ui/OverworldHud.tsx` (✨/💎 counters + zone ribbon) |
| Change read-aloud / TTS | `audio/speech.ts` (`speak()` / `stopSpeech()`), `ui/MuteButton.tsx`, store `muted`/`setMuted` |
| Change the first-run tutorial | `ui/Coachmarks.tsx` (localStorage `cv_coach_seen`) |
| Change NPC dialogue overlay | `ui/DialogueBox.tsx` (store `dialogueOpen`) |
| Change the end-of-game celebration | `ui/VictoryScreen.tsx` (`screen === "victory"`) |
| Change menus (avatar/collection/quests/hub) | `ui/*.tsx` + `ui/useFocusGrid.ts` (d-pad nav) |
| Change Numeri's look | `ui/Numeri.tsx` (the React vector companion, used by every overlay) |
| Change global state | `state/store.ts` (Zustand) |
| Offline attempt retry | `state/retryQueue.ts` |
| Screen routing / app bootstrap / poll loop | `App.tsx` |
| Phaser game config + scene list + React↔Phaser bridge | `game/config.ts`, `game/PhaserGame.tsx` |

> **Legacy:** `game/scenes/OverworldScene.ts` is the *original single-zone* scene. It is **not in
> the scene list** (`config.ts` registers `[BootScene, ZoneScene(1), ZoneScene(2), ZoneScene(3)]`)
> and is kept only for reference — don't edit it expecting to change the live game.

### Docs & history
- `docs/superpowers/specs/` — the design spec (the *why*).
- `docs/superpowers/plans/` — task-by-task implementation plans.
- `frontend/public/assets/CREDITS.md` — asset license + Phaser frame index notes.

---

## 3. Component responsibilities (one line each)

### Backend
- **`main.py`** — `create_app()`: builds engine, creates tables, seeds content (fail-fast
  validation), optionally attaches an `OpenRouterClient` if a key is present, spins up the
  `BackgroundWorker`, mounts routers (`challenge`, `coach`, `hint`, `pregenerate`, `profile`,
  `quests`, `zones`) + adds CORS + a `/api/health` probe.
- **`db.py`** — SQLite engine with WAL + `foreign_keys=ON`; session factory. DB path from
  `GAME_DB` env (tests point it at a tmp file).
- **`models.py`** — all tables: catalogs (`Concept`, `Quest`, `CosmeticItem`, `Companion`)
  and player state (`Profile`, `TrackState`, `Mastery`, `QuestState` — which carries a per-concept
  `streak` JSON, `Attempt`, `IssuedQuestion`, `OwnedCosmetic`, `CompanionState`, `CollectionEntry`,
  `StoryFlavor`, `ZoneState`, `Recommendation`).
- **`seeds.py`** — loads `content/*.json` into catalogs; `validate_content()` fails fast on
  bad references (unknown track, bad template, dangling cosmetic).
- **`question_engine.py`** — concept generators (`add_within_10` … `sub_two_digit_borrow`).
  `generate()` returns a `Question`; `client_payload()` strips the answer. Pure + seedable RNG.
- **`mastery.py`** — `apply_attempt()` (score ±, fast bonus, hint penalty, promote/demote
  flags) and `pick_concept()` (active concept vs spaced review). Pure functions.
- **`hints.py`** — `scripted_hint(issued_question, level)`. Levels 1–2 are digit-free (so
  they can never leak the answer); level 3 walks through it. The permanent hint fallback.
- **`word_problems.py`** — `scripted_word_problem()` / `scripted_diagnosis()` / `theme_item()`:
  the keyless fallback for the coach endpoints (themed problem text + warm mistake tips).
- **`routers/profile.py`** — `GET /profile` (boot payload, lazily creates the default profile) +
  `PUT /avatar/equip` + `POST /avatar/buy`. `get_or_create_profile()` lives here (reused everywhere).
- **`routers/quests.py`** — accept/complete; grants rewards, linear unlock of the next quest,
  Numeri evolution.
- **`routers/challenge.py`** — `GET /challenge/next` (picks a concept via mastery band capped by the
  quest's `max_concept_order`, honors an active difficulty **recommendation**, issues a question,
  supports mid-challenge **resume** via the unanswered `IssuedQuestion`) and `POST /attempt`
  (validates, updates mastery, advances the track on promote/demote, records streak, dispatches the
  background worker, may attach `tutoring_dialogue`/`story_dialogue`; idempotent by `client_attempt_id`).
- **`routers/hint.py`** — async; builds the scripted fallback, then if an LLM is configured runs the
  hint graph (which itself falls back). Profile-scoped.
- **`routers/coach.py`** — async; `POST /word_problem {question_id}` (themed problem) +
  `POST /diagnose {question_id, answer_given}` (mistake tip). Loads the profile-owned question, builds
  the scripted fallback, and — only if a key is set — improves it via `coach_graph`. Deliberately
  **separate from the sync `/challenge` + `/attempt`** routes so the core loop is never blocked.
- **`routers/pregenerate.py`** — batch-fills `story_flavor` for quests; idempotent; writes scripted
  defaults when no LLM.
- **`routers/zones.py`** — `POST /zones/check-completion`: marks the active zone complete when all its
  quests are done, unlocks the next zone, returns the full zone list (`{zones, zone_completed}`).
- **`ai/llm_client.py`** — `OpenRouterClient` (HTTP, raises `LLMTimeout`/`LLMError`, treats
  empty/malformed responses as errors) + `FakeLLM` (deterministic test double). One `LLMClient` Protocol.
- **`ai/validator.py`** — `validate_hint()` (rejects empty, too-long, or answer-leaking hints at
  levels 1–2) + `validate_word_problem()` (must keep the given numbers, must not state the answer).
- **`ai/prompts.py`** — child-tuned system/user prompt builders for hints, word problems, diagnosis,
  and flavor.
- **`ai/hint_graph.py`** — LangGraph: build prompt → call LLM → validate → ok(`llm`) or fallback(`scripted`).
- **`ai/coach_graph.py`** — LangGraph, mirrors `hint_graph`: `run_word_problem()` (validates with
  `validate_word_problem`) and `run_diagnosis()` (validates with `validate_hint` at level 1); single
  LLM call, scripted fallback on any failure.
- **`ai/flavor_graph.py`** — call LLM → robust JSON parse (strips ` ```json ` fences + prose) →
  flavor fields or scripted default.
- **`ai/background_worker.py` / `recommendation_store.py` / `streak_tracker.py`** — the adaptive layer:
  the worker is dispatched after each attempt and (optionally with the LLM) writes `Recommendation`
  rows; `challenge.py`/`attempt` consume the active recommendation to vary the next concept or surface
  encouraging dialogue. All optional — absent worker/recommendations just means the plain mastery path.

### Frontend
- **`App.tsx`** — owns the single `InputService` + a `requestAnimationFrame` poll loop for the whole
  app, fetches the boot payload, flushes the retry queue on reconnect, routes screens, and (while
  `screen === "game"`) layers the Phaser canvas with `ObjectiveHud`, `OverworldHud`, `DialogueBox`,
  `MuteButton`, first-run `Coachmarks`, and — when `challengeQuestId` is set — `ChallengeScreen`.
- **`input/`** — `actions.ts` (the `Action` enum), `gamepad.ts`/`keyboard.ts` (→ `ActionState`),
  `inputService.ts` (merges sources, rising-edge `onPress` returning an **unsubscribe**, `state()`).
- **`state/store.ts`** — Zustand: `screen`, `boot`, `challengeQuestId` (open/close the challenge
  overlay), `activeZone` + `zoneStates` (zone progression; `setBoot` derives the active zone via
  `determineActiveZone`), `dialogueOpen`, `sparkles` + `addSparkle` (session-local collectibles),
  `muted` + `setMuted` (persisted to `cv_muted`), and the `crystals()` selector.
- **`api/`** — `client.ts` (`Api` with one `req<T>()` helper; default `fetch` is wrapped so it keeps
  its `window` binding; methods include `wordProblem`, `diagnose`, `checkZoneCompletion`), `types.ts`
  (BootPayload, Question, AttemptResult, ZoneStateOut, …).
- **`audio/speech.ts`** — browser `SpeechSynthesis` wrapper: `speak()` picks a warm English voice,
  strips emoji/glyphs, respects `store.muted`, never overlaps lines; `stopSpeech()` cancels.
- **`game/PhaserGame.tsx`** — mounts Phaser, puts `input` + `api` in the Phaser registry, and
  subscribes to the store so that **closing the challenge overlay calls the active `ZoneScene.refresh()`**
  (re-evaluate banners/portal in place, *without* teleporting the hero) — falling back to a
  `scene.restart()` if `refresh` is missing.
- **`game/config.ts`** — Phaser config (1280×720 framebuffer, FIT scale, pixelArt) and the scene list
  `[BootScene, ZoneScene(1), ZoneScene(2), ZoneScene(3)]`. The large framebuffer keeps the upscaled
  art crisp; world scale is set by the camera, not this size.
- **`game/scenes/BootScene.ts`** — loads the **Tiny Swords** sheets + defines animations, registers the
  `AudioManager`, then `scene.start(\`Zone${activeZone}\`)` from the store. (Audio file loads are
  **commented out** — `public/assets/audio/` is empty — to avoid decode errors; the `AudioManager`
  guards each play, and in-challenge SFX use the WebAudio synth.)
- **`game/scenes/ZoneScene.ts`** — the **live, parameterized overworld** (`new ZoneScene(1|2|3)`):
  builds its zone's map (water + grass + sand path + edge outline + cliff shadows), places Tiny Swords
  sprites *and* hand-drawn decorations, draws collectible sparkle halos, manages quest hubs / the
  single-castle fallback, banner "!" + golden glow + on-building "Ⓐ" prompt, a waypoint arrow that
  points to the nearest active hub, hero (with rim-light) + Numeri companion + camera follow/zoom,
  interaction (accept/continue quest → `openChallenge`, talk to flavor NPCs → `openDialogue`, enter
  the portal → next zone), and spawns the portal — or fires the **VictoryScreen** — when a zone's
  quests are all complete. Per-zone map data + constants come from `zoneN Map.ts`.
- **`game/overworld/zoneN Map.ts`** — each builds its zone's grass grid (64px tiles) + `WorldObject[]`
  (Tiny Swords sprites and `drawn` decorations) + the blocked-tile set + path tiles + castle/portal/
  entry coords + flavor-NPC and (zone 1) quest-hub configs. `map.ts` holds shared types/consts
  (`TILE_SIZE`, `MAP_COLS/ROWS`, `MapData`, `WorldObject`).
- **`game/overworld/decorations.ts`** — `drawDecoration(scene, kind)` returns a self-animating Phaser
  `Container` of vector graphics (no assets, crisp at any zoom): creatures (rabbit/duck/bird/fox/
  butterfly), set-pieces (gem/star/mushroom/rainbow/pond/fairy_light), and building accents
  (windmill_blades/lighthouse_beam/smoke/music_notes/lantern) so same-shape Tiny Swords buildings read
  as different places.
- **`game/audio/`** — `AudioManager.ts` (zone ambience + SFX via the Phaser sound system, no-ops while
  files are absent) + `sfx.ts` (the WebAudio synth used in-challenge: tick/correct/wrong/fanfare).
- **`game/challenge/`** — `ChallengeController.ts` (api flow + wrong-streak → hint policy, unit-tested),
  `templates.ts` (BUILD/TRADE/REPAIR/UNLOCK skins + `digitsFor()`/`maxAnswer()`, unit-tested).
- **`numberPicker/pickerState.ts`** — pure reducer: digits, cursor, confirm.
- **`ui/`** — `TitleScreen` (A/Enter → game), `ChallengeScreen` (the math challenge — a **crisp React
  overlay** over the Phaser canvas: word-problem speech bubble fed by `/word_problem`, live counters +
  number line, number picker, hint via `/hint`, mistake tip via `/diagnose`, confetti, star rating,
  crystal-reward + cosmetic-unlock modal), `ObjectiveHud` (icon-first objective banner, speaks the
  objective aloud), `OverworldHud` (✨ sparkles + 💎 crystals counters + zone-progress ribbon),
  `DialogueBox` (NPC text overlay), `Coachmarks` (first-run tutorial), `MuteButton` (TTS toggle),
  `VictoryScreen` (end-of-game celebration), `Numeri` (the React vector companion), `MenuScreen` /
  `AvatarScreen` / `CollectionScreen` / `QuestLog` (pause hub + sub-menus), `useFocusGrid.ts` (d-pad
  nav, StrictMode-safe via ref).

---

## 4. How a turn of play flows (high level)

```
Title → (A) → Game (Phaser ZoneScene + React HUDs)
  first run: Coachmarks (walk → follow arrow → press Ⓐ), spoken aloud
  walk (stick/dpad) ── waypoint arrow ──► quest hub / castle glows "!" + "Ⓐ"
     │                                          │ (A)
     │                                          ▼
     │                            accept/continue quest → openChallenge
     │                            ┌─────────────────────────────────────┐
     │                            │ ChallengeScreen (React overlay)      │
     │                            │ GET /challenge/next  (params, no ans)│
     │                            │ POST /word_problem → themed prompt   │
     │                            │ enter number (picker) → POST /attempt│
     │                            │ wrong → POST /diagnose → Numeri tip   │
     │                            │ (Y) hint → POST /hint (LLM or script) │
     │                            │   …reach total →                      │
     │                            │ POST /quests/{id}/complete (reward)   │
     │                            │ POST /zones/check-completion          │
     │                            └─────────────────┬───────────────────┘
     │◄── overlay closes → ZoneScene.refresh() (banners/portal update) ◄┘
     │
  zone complete → portal appears → (A) → next ZoneScene
  zone 3 complete → screen = "victory" → VictoryScreen
  (Start/M) → pause Menu → Avatar / Collection / Quests / Resume
```

All player-visible text (objective, word problem, hints, diagnosis) can also be **read aloud** via
`speech.ts` unless muted. Detailed sequence diagrams (with server round-trips and fallback branches)
are in [SEQUENCE_FLOWS.md](SEQUENCE_FLOWS.md).

---

## 5. Key design decisions (and why)

| Decision | Why |
|---|---|
| Server-authoritative answers | No cheating; LLM can't leak the answer; consistent mastery |
| Deterministic question engine (not LLM) | Math is *always correct* and instant; LLM only adds words around fixed numbers |
| LLM always has a scripted fallback | Game never blocks on network/model; playable keyless/offline |
| Levels 1–2 hints are digit-free; word problems validated to keep the givens | Structurally hard to leak the answer regardless of model |
| Coach endpoints are async + separate from the core loop | A slow/absent model never stalls `/challenge` or `/attempt` |
| Content in JSON catalogs | Edit quests/concepts/flavor without migrations; new worlds = new files |
| SQLite, on-demand hosting | Single player; zero ops; the `attempt` log still powers a future dashboard |
| One App-owned InputService + rAF poll | Both React menus and Phaser get input from one source of truth |
| **Pixel-art world = Phaser, text/UI = React** | Crisp text & easy layout for the overlays; pixel art stays in the canvas |
| One parameterized `ZoneScene` ×3 (not 3 hand-written scenes) | New zone = new map module + a `new ZoneScene(n)`, not a new scene class |
| Close-challenge does `refresh()` not `restart()` | Quest/portal state updates without teleporting the hero to the entry |
| World/zone-based progression (no "Level N") | Reads as exploration, not school — core to the engagement goal |
| 4 reusable challenge templates | Many quests cost 4 skins, not N |
| Code-defined tilemaps (no Tiled tool) | One less toolchain dependency |

---

## 6. Extending it (common future tasks)

- **New quest:** add a row to `content/quests.json` (id, zone, order, npc_name, template, tracks,
  max_concept_order, challenge_count, reward). For a zone-1 quest add a hub to that zone's
  `ZONE1_QUEST_HUBS`; zones 2–3 currently route all quests through their single castle. No migration.
- **New world/zone:** add a `zone4Map.ts` + register `new ZoneScene(4)` in `config.ts` + add quests in
  zone 4 (+ a `ZoneState` row is created per profile at seed time) + (if new math) new concept rows + a
  generator in `question_engine.py`.
- **New companion (Lexi/Nova/…):** the `companion` catalog already seeds the set (only Numeri active);
  add subject concepts + generators + a companion-specific graph. The data model doesn't change.
- **Real audio:** drop CC0 `.mp3`s into `frontend/public/assets/audio/` and uncomment the loads in
  `BootScene.ts`; `AudioManager` already guards and will start using them.
- **Parent dashboard:** read-only over the already-populated `attempt` + `mastery` tables.

---

## 7. Gotchas this repo will bite you with

- **exFAT drive** spawns `._*` AppleDouble sidecar files on every write. Harmless but ugly;
  file-watchers that pick "newest file" can grab them. Delete with
  `find . -name '._*' -not -path '*/node_modules/*' -delete`.
- **Vite HMR + Phaser/input files:** editing a Phaser scene or an input module can corrupt Vite's
  module graph so stale code is served *even after a full reload* (symptom: movement works but
  `onPress`/edge callbacks silently don't fire). **Restart `npm run dev`** after editing those.
- **`npm run build` is the real typecheck**, stricter than `tsc --noEmit` (the Vite template enables
  `verbatimModuleSyntax` → use `import type` for type-only imports). Always build.
- **`response_ms` must be an int** — the backend Pydantic model rejects floats with 422.
- **Native `fetch` needs its `window` binding** — don't store a bare `fetch` reference on an object and
  call it as a method (`this.fetchFn(...)` throws "Illegal invocation"); wrap it (see `api/client.ts`).
- **Audio loads are commented out** in `BootScene.ts` because `public/assets/audio/` is empty; leave
  them off (or add real files) — uncommenting against an empty folder reproduces ~21 decode errors.
- **`OverworldScene.ts` is dead code** — the live scenes are the three `ZoneScene` instances; edit those.
