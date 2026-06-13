# Onboarding — get productive in ~10 minutes

New here? This is the fast path. For depth, follow the links into `docs/`.

## What this is
**Crystal Valley** — a controller-friendly browser math-adventure game for a young child.
A child explores a cartoon world across **three zones**, talks to NPCs, and solves arithmetic
embedded in quests, helped by an AI companion (Numeri). Backend (FastAPI + SQLite) is
server-authoritative; frontend (React + Phaser) renders the world; an optional LLM (OpenRouter)
adds hints, themed word problems, mistake tips, and flavor — all with deterministic/scripted
fallbacks. See [README.md](README.md) for the vision.

## Run it (5 min)
```bash
# terminal 1 — backend (LLM optional; works without a key)
cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && ./run.sh

# terminal 2 — frontend
cd frontend && npm install && npm run dev
```
Open `http://localhost:5173`. The backend is a **local uvicorn app on :8000** (not deployed;
the `/api/` prefixes are intentional and the frontend calls them directly). Click **Play** (or
press a controller button + A). Walk with arrows/stick to a glowing interactive building / NPC,
press **A/Enter** at the on-building "Ⓐ" prompt to start a quest, enter the answer with the
number picker, **A/Enter** to submit, **Ⓨ** to ask Numeri for a hint, **Ⓑ** to leave.
Finishing all three zones shows a **VictoryScreen**.

## The 4 files to read first
1. `backend/app/routers/challenge.py` — the core loop server-side (`GET /api/challenge/next`
   issues a question; `POST /api/attempt` validates + updates mastery, streaks, and dispatches
   the background worker). The **server-authoritative** rule lives here.
2. `frontend/src/ui/ChallengeScreen.tsx` — the math gameplay UI. It's a **React overlay** over
   the Phaser canvas (NOT a Phaser scene), so numbers/text render crisp. Owns Numeri, the live
   number line, emoji counters, WebAudio sfx, confetti, star rating, and the crystal/cosmetic
   reward modal. Calls `/word_problem`, `/diagnose`, and `/hint` for coach text.
3. `frontend/src/App.tsx` — how input + screens + the boot payload are wired. Note the overworld
   stack: `PhaserGame` + `ObjectiveHud` + `OverworldHud`, with `ChallengeScreen`, `DialogueBox`,
   `MuteButton`, and first-run `Coachmarks` layered on top when `screen === "game"`.
4. `frontend/src/state/store.ts` — the Zustand store: `screen`, `boot`, `challengeQuestId`,
   `activeZone`/`zoneStates` (3-zone progression), `dialogueOpen`, `sparkles`, and `muted`.

(Want the deterministic math itself? `backend/app/question_engine.py` is the pure generator.)

## Mental model (10-second version)
- The **server owns the answer**. The client gets question *params*, posts an attempt, the
  server says right/wrong and updates mastery. The LLM is never shown a way to leak the answer.
- The **LLM is optional sparkle** — every AI path (`/hint`, `/word_problem`, `/diagnose`, flavor)
  falls back to deterministic/scripted text. No OpenRouter key ⇒ scripted text is returned.
- **Three zones**: BootScene reads `store.activeZone` and starts a parameterized **ZoneScene**
  (`new ZoneScene(1|2|3)` in `game/config.ts`). Portals transition between zones; zone 3 → victory.
- **Content is JSON** (`backend/app/content/*.json`) — add a quest without code/migrations.

## Where to look for what
→ [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) has the full "I want to change X, look in Y"
tables. Quick hits:
- Math generation: `backend/app/question_engine.py`
- Difficulty/promotion: `backend/app/mastery.py`
- HTTP contract: `backend/app/routers/` ([docs/API.md](docs/API.md)). API client +
  endpoint list: `frontend/src/api/client.ts`
- DB shape: `backend/app/models.py` ([docs/DATA_MODEL.md](docs/DATA_MODEL.md))
- World/ground/objects/NPCs: per-zone maps in `frontend/src/game/overworld/zone{1,2,3}Map.ts`
  (shared types re-exported from `map.ts`); hand-drawn animated decorations in
  `game/overworld/decorations.ts`. The live scene is `game/scenes/ZoneScene.ts` — camera knob
  `CAMERA_ZOOM` lives there; art is loaded in `game/scenes/BootScene.ts` (Tiny Swords).
  (`game/scenes/OverworldScene.ts` is LEGACY — not in the scene list, don't edit it.)
- **LLM coach**: `backend/app/routers/coach.py` (`POST /api/word_problem`,
  `POST /api/diagnose`) → `backend/app/ai/coach_graph.py` (`run_word_problem`/`run_diagnosis`)
  with scripted fallback in `backend/app/word_problems.py`. Plus the hint graph + flavor graph.
- **Read-aloud (TTS)**: `frontend/src/audio/speech.ts` (browser SpeechSynthesis) speaks the
  objective, word problems, hints, and diagnoses. Mute toggle: `ui/MuteButton.tsx`; state is
  `muted`/`setMuted` in the store (persisted to `localStorage` as `cv_muted`).
- HUDs: `ui/ObjectiveHud.tsx` (icon-first, zone-aware) and `ui/OverworldHud.tsx` (sparkle +
  crystal counters + zone ribbon). First-run help: `ui/Coachmarks.tsx` (`localStorage cv_coach_seen`).
- Controller/keyboard: `frontend/src/input/`
- Menus / screens: `frontend/src/ui/`
- AI graphs + LLM client: `backend/app/ai/`

## Before you commit a change
```bash
cd backend  && .venv/bin/pytest -q -m "not live"   # backend (hermetic)
cd frontend && npx vitest run                        # frontend logic
cd frontend && npm run build                         # REAL typecheck gate (stricter than tsc)
```
Then **drive the running app in a browser** — unit tests pass while the system is broken more
often than you'd think (see the bug table in [docs/TESTING.md](docs/TESTING.md);
[docs/MANUAL_TESTING.md](docs/MANUAL_TESTING.md) has the click-through script).

## Three gotchas that will waste your afternoon
1. **After editing a Phaser scene or `input/` files, restart `npm run dev`.** Vite HMR corrupts
   the module graph for these and serves stale code even after a reload. Symptom: hero moves
   but button presses (menu/confirm) silently do nothing.
2. **`npm run build` is stricter than `tsc --noEmit`** (verbatimModuleSyntax) — use
   `import type` for type-only imports. Always build.
3. **exFAT drive** litters `._*` files; clean with
   `find . -name '._*' -not -path '*/node_modules/*' -delete`.

DEV-only console handles (stripped from prod by `import.meta.env.DEV`): `window.__game` (store)
and `window.__api` (API client) — handy for driving the app from the console.

## Status & what's next
The backend / AI / frontend plans are **done and verified**. The standing open item is a
**real controller playtest in a human's browser** (automated tools can't supply a physical
gamepad). Future, non-v1: parent dashboard, companions 2–5, more zones, music. Full history:
`docs/superpowers/specs/` (why) and `docs/superpowers/plans/` (how, task-by-task).

> Not under git yet — initialize when ready.
