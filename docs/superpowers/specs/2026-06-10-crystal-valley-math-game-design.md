# Crystal Valley — Math Adventure Game (v1 Design)

**Date:** 2026-06-10
**Status:** Approved (brainstorming complete)
**Player:** One 8-year-old, addition/subtraction forming
**North star:** She plays 20+ minutes voluntarily and asks to play again tomorrow.

---

## 1. Vision & Scope

A browser-based adventure game where the child is a customizable hero exploring
worlds with AI companions. Math is embedded in quests, never presented as drills.
Long-term: a learning universe with five companions (Numeri math, Lexi reading,
Nova science, Logic strategy, Pixel creativity) across many worlds. **v1 builds
Crystal Valley with Numeri only**, on an architecture that accommodates the rest.

### In v1

- Crystal Valley world: 3 zones, ~12 quests, addition/subtraction
- Top-down exploration + side-view challenge scenes
- Hero avatar customization (cosmetics earned/bought with crystals)
- Numeri companion: follows hero, quest dialogue, 3-level hint ladder,
  3 visual evolution stages (Spark → Glow → Radiant) tied to mastery
- Simple collection book (auto-fills, one page per zone)
- Controller-first input (DualSense/Xbox/EvoFox via Gamepad API), keyboard fallback
- Deterministic question engine + mastery model (server-side)
- LLM via OpenRouter: batch story flavor + live hints, scripted fallbacks
- Continuous save to SQLite

### Out of v1 (architecture-ready)

- Parent dashboard — but every attempt is logged from day one; dashboard is a pure
  read-layer later
- Companions 2–5, additional worlds, multi-companion banter
- Voice/TTS, cloud hosting, multi-profile, free-form chat with companions

### Deployment

Mac laptop runs both processes on demand. TV browser (Chrome/Edge) opens
`http://<mac-ip>:5173` over LAN. Controller pairs to the TV device via Bluetooth.
No always-on infra.

---

## 2. Architecture

```
TV BROWSER (LAN)                          MAC LAPTOP
┌─────────────────────────────┐           ┌──────────────────────────────────┐
│ React shell (menus, avatar, │  REST/    │ FastAPI :8000                    │
│   collection book)          │  JSON     │  ├─ REST API                     │
│ Phaser 3 game canvas        │ ────────► │  ├─ Question engine (determin.)  │
│   ├─ Overworld (top-down)   │           │  ├─ Mastery model                │
│   └─ Challenge (side view)  │           │  ├─ AI layer (LangGraph)         │
│ Input service               │           │  │   ├─ hint graph (live)        │
│   ├─ Gamepad API polling    │           │  │   └─ flavor_batch graph       │
│   └─ keyboard fallback      │           │  │        └──► OpenRouter        │
│ Zustand state (optimistic,  │           │  └─ SQLite (game.db, WAL)        │
│   offline-tolerant queue)   │           └──────────────────────────────────┘
└─────────────────────────────┘
```

**Stack:** React + TypeScript + Tailwind + Phaser 3 (Vite) / FastAPI + Python +
SQLAlchemy + SQLite / LangGraph + OpenRouter.

LangGraph is intentionally minimal in v1 (two small graphs). Multi-companion
orchestration arrives later as additional graphs over the same companion registry.

### Input service (controller-first)

- **Phaser:** per-frame gamepad poll. Stick/d-pad move, Ⓐ talk/confirm, Ⓑ cancel,
  Ⓨ call Numeri (hint).
- **React screens:** synthetic navigation events (up/down/left/right/confirm/back)
  drive a focus-grid hook — every menu d-pad navigable from day one.
- **Number entry:** horizontal number strip (◀ ▶ + Ⓐ) for small answers; two-digit
  dial (d-pad per digit) when answers exceed ~12.
- **Mapping:** standard-layout normalization covers DualSense/Xbox/EvoFox in
  Chrome. Hot-reconnect handled; disconnect pauses with overlay, keyboard always
  works via the same action map.

### Asset pipeline

Free CC0 packs (Kenney / itch.io) chosen day 1 from a shortlist the user picks
from. Tiled map editor → JSON maps per zone. Sprite atlases, music + SFX.
Design mockups define layout/composition only; final art comes from the pack.

---

## 3. Game Design

### Core loop

Walk overworld → meet NPC (quest marker) → accept quest → side-view challenge
scene → solve 3–5 math challenges (number picker) → crystals + reward → zone
gate unlocks → repeat. ~10 min per quest, ~2 quests per session.

### World content

| Zone | Concepts | Quests | Rewards |
|------|----------|--------|---------|
| 1 · Sunny Meadow | addition within 10→20 | Q1 tutorial, Q2 harvest (BUILD), Q3 seed shop (TRADE), Q4 fence (REPAIR) | outfit #1, meadow page, Numeri Spark |
| 2 · River Crossing | subtraction within 20, mixed | Q5 bridge (BUILD), Q6 ferry fare (TRADE), Q7 otter pups (REPAIR), Q8 waterfall code (UNLOCK) | hair pack, river page, Numeri Glow |
| 3 · Crystal Cave | two-digit add/sub (no carry → carry) | Q9 lanterns (REPAIR), Q10 bat census (BUILD), Q11 gem cart (TRADE), Q12 ★ Crystal Heart finale (UNLOCK) | crown + cape, cave page, Numeri Radiant |

Zone gates unlock when the zone's quest line completes. No level numbers anywhere
— progression reads as exploration, not syllabus.

### Challenge templates (4 scenes serve all 12 quests)

- **BUILD** — place N items (bridge stones, fence rails). Missing-addend framing.
- **TRADE** — pay/receive at a counter. Sums and change.
- **REPAIR** — fill the missing amount. Subtraction as difference.
- **UNLOCK** — solve the code. Direct equation, used sparingly.

Same input UI in all four; only art/animation differ.

### Failure design — no game-over, ever

1. Wrong answer → Numeri encourages; scene items become countable (visual scaffold).
2. Second miss → hint offered automatically.
3. Third miss → difficulty band silently drops for the next question.

Math gates progress but never blocks it permanently.

### Numeri

Follows hero with float-bob. Speaks only in structured moments: quest dialogue,
hints (Ⓨ), celebrations. Hint ladder: (1) nudge — "what do we already have?",
(2) strategy — "try counting up from 7", (3) walkthrough. Evolution stages tied
to mastery milestones, not quest count.

### Economy

Crystals from quests → wardrobe (cosmetics). Some cosmetics quest-earned directly.
Collection book auto-fills; zero additional mechanics (first cut if time runs out).

---

## 4. Data Model & API

### Catalogs (seeded from JSON content files in repo)

- `concept` — id (`add_within_10` … `sub_two_digit_carry`), subject, order
- `quest` — zone, order, npc_name, template, concept_ids, reward
- `cosmetic_item` — slot (hair/outfit/accessory), cost, unlock condition
- `companion` — all 5 seeded; only Numeri `active` in v1

### Player state (all keyed by `profile_id`)

- `profile` — name, settings (single row in v1; multi-child ready)
- `mastery` — per concept: score 0–100, current band, attempt count
- `attempt` — **append-only**: question params, answer, correct, response_ms,
  hints_used, timestamp. Future parent dashboard's entire data source.
- `quest_state` — locked / available / active / complete
- `owned_cosmetic` (equipped flag), `companion_state` (stage), `collection_entry`
- `story_flavor` — LLM cache: intro/success/retry/idle lines per quest

### API

```
GET  /api/profile                 boot payload (profile+avatar+companions+quests)
PUT  /api/avatar                  equip / buy cosmetics
POST /api/quests/{id}/accept
POST /api/quests/{id}/complete    grants rewards, unlocks gates
GET  /api/challenge/next          server picks question from mastery band
POST /api/attempt                 server validates, updates mastery,
                                  returns result + band change + evolution trigger
POST /api/hint                    level 1–3 → LLM or scripted fallback
POST /api/pregenerate             batch story flavor before a play session
```

### Key decisions

1. **Server-authoritative answers.** Client receives question params only, never
   the answer. `/api/attempt` checks server-side. No devtools cheating; mastery
   updates consistent.
2. **Continuous save.** Every attempt/transition persists immediately (SQLite WAL).
   No save button; TV browser can die anytime without loss.
3. **Content as JSON catalogs.** Quests/concepts/cosmetics editable without
   migrations; new worlds = new files.

---

## 5. AI Layer & Adaptive Difficulty

### Adaptive difficulty (deterministic, server-side, no LLM)

Bands per concept (addition example): B1 within 10 → B2 within 20 → B3
two-digit+one-digit → B4 two-digit no carry → B5 with carry. Zone selects
concept; mastery selects band.

Mastery update per attempt:
- correct +8, wrong −10; fast correct +2 bonus
- each hint level used halves the gain
- promote: score ≥ 70 AND 4 of last 5 correct → band+1, score := 40
- demote: score < 25 → band−1, score := 50 (asymmetric resets = hysteresis)

Question mix: 80% current band, 20% spaced review from earlier bands/concepts.

### LLM usage (OpenRouter; two LangGraph graphs)

1. **`flavor_batch`** — pre-session: per quest generate NPC intro, success line,
   retry encouragement, Numeri idle lines. JSON-schema validated → `story_flavor`.
   Runs ~once per quest. Larger model acceptable (latency invisible).
2. **`hint`** — live: context (question params, attempts, mastery, hint level) →
   child-tuned prompt → LLM → validator → reply. **4s timeout → scripted fallback
   per template.** Cheap fast model.

### Guardrails

- Pinned system prompt: age 8, encouraging, ≤2 short sentences, never reveal the
  answer below hint level 3. Output length capped.
- Validator rejects level-1/2 hints containing the numeric answer → fallback.
- No free chat in v1. Numeri speaks only in structured moments.
- Model ids + API key in `.env`; per-task model choice (hint vs batch).

### Offline = fully playable

Deterministic questions, cached flavor, scripted hints. Internet adds sparkle,
never blocks play.

---

## 6. Error Handling

- **Wrong math is the fatal sin** — engine deterministic + property-tested; LLM
  never produces math.
- LLM failure/timeout/validation-reject → scripted fallback.
- TV refresh/crash → boot payload restores exact state incl. mid-challenge question.
- Network blip → client queues attempts in localStorage, retries until acked.
- Controller drop → pause overlay; keyboard remains live.
- Server restart → WAL + continuous save; resume cleanly.
- Content JSON validated at server boot — fail fast, never mid-play.

---

## 7. Testing

| Layer | Approach |
|-------|----------|
| Question engine | Property tests: stored answer always correct; band ranges honored. **Top priority** — one wrong "correct answer" destroys trust |
| Mastery model | Unit tests on promote/demote paths; simulated 50-attempt sessions |
| Hint validator | Level 1–2 output never contains the numeric answer |
| API | pytest against throwaway SQLite |
| Phaser/UX | Manual playtest checklist per build: controller, on TV, couch distance |
| Product | Daughter playtest end of week 2 (vertical slice) and end of week 3 |

---

## 8. Roadmap (3 weeks)

**Week 1 — foundations**
Day 1: asset pack shortlist → user picks. Scaffold repo (frontend + backend),
FastAPI + SQLite + schema + seeds, question engine + mastery model (tested),
Phaser overworld walking in zone-1 Tiled map, input service (controller + keyboard).

**Week 2 — complete loop**
NPC dialogue, quest state machine, BUILD + TRADE scenes, number picker, rewards,
avatar screen, HUD. Ends with playable zone-1 vertical slice → **playtest #1**.

**Week 3 — content + AI + polish**
Zones 2–3, REPAIR + UNLOCK scenes, Numeri evolution, collection book, LLM flavor +
hints, music/SFX, playtest fixes → **playtest #2**.

**Cut order if behind:** collection book → zone 3 → cosmetic shop (earned
cosmetics stay).

---

## 9. Decisions Log (from brainstorming)

| Question | Decision |
|----------|----------|
| v1 success bar | Fun first — she asks to play again |
| Math level | Addition/subtraction forming → Crystal Valley as planned |
| Hosting | Mac laptop on demand, TV browser over LAN |
| AI runtime | Hybrid: deterministic math, LLM batch flavor + live hints |
| Input | Controller first, keyboard fallback |
| View | A: top-down explore + side-view challenges (vs map+side-scroller) |
| Reading | Reads well → text-first, TTS later |
| Rewards | Avatar cosmetics + Numeri evolution + simple collection book |
| Art | Free CC0 asset packs (Kenney/itch.io) |
| LLM provider | OpenRouter (one key, any model) |
| Stack | User's vision stack (React/Phaser/FastAPI/LangGraph) with SQLite instead of PostgreSQL |
