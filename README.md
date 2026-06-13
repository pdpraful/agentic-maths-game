# Crystal Valley

A browser-based math adventure game for a young child (roughly 5–9). The child is a
customizable hero exploring a bright cartoon world, talking to NPCs, and solving arithmetic
that's woven into quests — never presented as drills. An AI companion named **Numeri** gives
hints, themed word problems, and quest flavor, and the game **reads everything aloud** for
pre-fluent readers. Built controller-first so it plays on a TV from the couch.

> **North star:** she plays 20+ minutes voluntarily and asks to play again tomorrow.
> Fun first; the math rides along inside the story.

This started as a math game and is architected to grow into a multi-subject learning
universe (five companions: Numeri/math, Lexi/reading, Nova/science, Logic/strategy,
Pixel/creativity). **v1 ships Crystal Valley with Numeri only.**

---

## What it looks like

- **Explore** Crystal Valley top-down (grass, paths, trees, houses, sparkling crystals,
  plus hand-drawn animated critters and set-pieces — rabbits, ducks, butterflies, ponds,
  rainbows, windmill blades, lighthouse beams).
- **Three zones** unlock in sequence: **Sunny Meadow** (addition) → **River Crossing**
  (subtraction) → **Crystal Cave** (two-digit). Glowing **portals** carry the hero between
  zones; finishing all three triggers a celebratory **Victory** screen.
- **Meet an NPC**, walk up to a glowing interactive building, and the on-building **Ⓐ**
  prompt + waypoint arrow guide you to accept a quest.
- **Solve** the quest's math in a friendly **challenge overlay** ("The bridge needs 10
  stones, we placed 9 — how many more?") using a controller-friendly **number picker**,
  with a live number line, emoji counters, sound effects, confetti, and a star rating.
- **Earn** crystals + cosmetics, watch Numeri evolve (Spark → Glow → Radiant), and collect
  unlockables.
- **Progress** through worlds, not "Level 1/2/3" — it reads as exploration, not a syllabus.

Content (v1): 3 zones, 4 reusable challenge templates (BUILD / TRADE / REPAIR / UNLOCK).

---

## Architecture at a glance

```
┌─────────────────────────────┐        REST/JSON over LAN        ┌──────────────────────────────┐
│  BROWSER  (TV or laptop)     │ ───────────────────────────────►│  FastAPI  :8000  (your Mac)    │
│  http://<mac-ip>:5173        │                                  │  ├─ REST API (quests/zones/    │
│  React shell + Phaser canvas │                                  │  │    challenge/coach)        │
│  one InputService (pad+kbd)  │◄─────────────────────────────── │  ├─ Question engine (det.)     │
│  + browser SpeechSynthesis   │        question params           │  ├─ Mastery model              │
│    (read-aloud)              │        (NEVER the answer)        │  ├─ AI layer (LangGraph)       │
│                              │                                  │  │    └─► OpenRouter (LLM)     │
└─────────────────────────────┘                                  │  └─ SQLite (game.db, WAL)      │
                                                                  └──────────────────────────────┘
```

- **Server-authoritative:** the client never receives the correct answer. It gets question
  *params*, sends an attempt, the server validates and updates mastery. No devtools cheating.
- **Offline-tolerant:** deterministic math + scripted hints/word-problems work with no
  internet; the LLM only adds sparkle (live hints, themed word problems, mistake tips, quest
  flavor) and **always validates its output and falls back to scripted** on timeout/failure.
- **Single-player, on-demand hosting:** runs locally via uvicorn on your Mac when she plays
  (it is **not** deployed to any cloud). No Postgres, no always-on infra. The SQLite file is
  the whole database.

Full detail: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

---

## Tech stack

| Layer | Tech |
|-------|------|
| Game / UI | React 19, TypeScript, Tailwind v4, **Phaser 4**, Zustand (Vite) |
| Backend | **FastAPI**, Python 3.13, SQLAlchemy 2, Pydantic v2, **SQLite** |
| AI | **LangGraph** + **OpenRouter** (default model: `deepseek/deepseek-v4-flash`) |
| Audio | Browser **SpeechSynthesis** (read-aloud) + WebAudio synth (in-challenge SFX) |
| Tests | pytest + hypothesis (backend), Vitest + fast-check (frontend), Playwright (manual e2e) |
| Art | **Tiny Swords** (Pixel Frog, CC0) — `frontend/public/assets/tinyswords/` — plus hand-drawn animated vector decorations (`frontend/src/game/overworld/decorations.ts`) |

---

## Setup & run

### Prerequisites
- Python 3.11+ (3.13 used), Node 18+ / npm.

### 1. Backend
```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
./run.sh                      # uvicorn --factory app.main:create_app on 0.0.0.0:8000 (LAN-reachable)
```

The LLM is **optional**. Without a key the game runs fully on deterministic math + scripted
hints / word problems. To enable AI features, create `backend/.env`:
```
OPENROUTER_API_KEY=sk-...                     # required only for live LLM
CV_HINT_MODEL=deepseek/deepseek-v4-flash      # optional model overrides
CV_FLAVOR_MODEL=deepseek/deepseek-v4-flash
```
`.env` is sensitive — never commit it.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev                   # Vite on :5173 (use --host to expose on LAN)
```

### 3. Play on the TV
1. Find your Mac's LAN IP (`ipconfig getifaddr en0`).
2. On the TV browser open `http://<mac-ip>:5173`.
3. Connect a controller via Bluetooth and **press any button** (the Gamepad API only
   wakes on input).

**Controls** (Xbox / DualSense / EvoFox — W3C "standard" mapping):
| Action | Controller | Keyboard |
|--------|-----------|----------|
| Move | Left stick / D-pad | Arrows / WASD |
| Confirm / talk / submit | **A** | Enter / Space |
| Cancel / back | **B** | Esc / Backspace |
| Hint (Numeri) | **Y** | H |
| Pause / menu | **Start** | M |
| Zoom in / out | **RB** / **LB** | `=` `]` / `-` `[` |

A **mute** toggle (top-right in-game) turns the read-aloud voice on/off, and a first-run
**coachmark** overlay teaches the basics. Both persist their state in `localStorage`.

### Optional: pre-generate quest flavor (needs LLM key)
```bash
curl -X POST localhost:8000/api/pregenerate -H 'content-type: application/json' -d '{}'
```

---

## API surface (local, all under `/api`)

| Endpoint | Purpose |
|----------|---------|
| `GET /api/health` | Liveness check |
| `GET /api/profile` | Boot payload (profile, companions, quests, cosmetics, zones, flavor) |
| `GET /api/challenge/next` · `POST /api/attempt` | Issue a question / submit an attempt (server validates) |
| `POST /api/quests/{id}/accept` · `/complete` | Quest lifecycle + rewards + companion evolution |
| `POST /api/zones/check-completion` | Mark active zone complete, unlock the next zone |
| `POST /api/hint` | Scripted-or-LLM hint (levels 1–3) |
| `POST /api/word_problem` | Themed word problem for a question (LLM, scripted fallback) |
| `POST /api/diagnose` | Friendly mistake tip for a wrong answer (LLM, scripted fallback) |
| `POST /api/pregenerate` | Batch-generate quest story flavor |

Avatar / cosmetics endpoints live in the profile router. Full request/response shapes:
**[docs/API.md](docs/API.md)**.

---

## Tests

```bash
# Backend — hermetic suite (no network)
cd backend && .venv/bin/pytest -q -m "not live"

# Backend — live LLM tier (real OpenRouter calls, needs key)
cd backend && .venv/bin/pytest -m live

# Frontend — unit/logic
cd frontend && npx vitest run

# Frontend — production build is the REAL typecheck gate
cd frontend && npm run build
```

Testing philosophy, tiers, and the bug-catching lessons: **[docs/TESTING.md](docs/TESTING.md)**.

---

## Documentation map

| Doc | What's in it |
|-----|--------------|
| **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** | System overview, component map, "where to look for what", data flow, key invariants |
| **[docs/SEQUENCE_FLOWS.md](docs/SEQUENCE_FLOWS.md)** | Sequence diagrams: boot, quest+challenge loop, hints, pregenerate, mastery promotion |
| **[docs/DATA_MODEL.md](docs/DATA_MODEL.md)** | SQLite tables, relationships, the domain model in plain English |
| **[docs/API.md](docs/API.md)** | Every REST endpoint: request/response shapes + behavior |
| **[docs/TESTING.md](docs/TESTING.md)** | Automated test tiers, how to run, what each suite guards, lessons learned |
| **[docs/MANUAL_TESTING.md](docs/MANUAL_TESTING.md)** | Step-by-step playtest checklist (quick smoke + full pass + controller) |
| **[ONBOARDING.md](ONBOARDING.md)** | 10-minute "get productive" guide for a new contributor |
| **[PROGRESS.md](PROGRESS.md)** | Task-by-task status vs the 3 plans, pending items, open decisions, future scope |
| `docs/superpowers/specs/` | The original design spec (the "why") |
| `docs/superpowers/plans/` | The 3 implementation plans (backend / frontend / AI), task-by-task |

---

## Project status

| Plan | Status |
|------|--------|
| Backend core (questions, mastery, quests, zones, scripted hints/word-problems) | ✅ done |
| AI layer (LangGraph hints + word problems + diagnosis + flavor, OpenRouter, fallbacks) | ✅ done — live-validated |
| Frontend game (3 zones, challenges, menus, controller, TTS, coachmarks, UX layer) | ✅ done — browser-verified |

**Not yet built (intentionally out of v1):** parent dashboard (every attempt is already
logged, so it's a read-only layer later), companions 2–5, worlds beyond Crystal Valley,
background music, cloud hosting, multi-profile. None need schema changes — the data model
already anticipates them.

> **Version control:** this repo is intentionally **not** under git yet. Initialize when ready.
</content>
</invoke>
