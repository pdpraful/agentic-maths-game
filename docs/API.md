# API Reference

FastAPI, base `http://<host>:8000`. All routes are under `/api`. CORS allows
`localhost`/`127.0.0.1`/`192.168.x.x`/`10.x.x.x` on any port (so the TV can reach the Mac).
Routers live in [`backend/app/routers/`](../backend/app/routers/) and are mounted in
[`backend/app/main.py`](../backend/app/main.py); response shapes are in
[`backend/app/schemas.py`](../backend/app/schemas.py); the typed client mirror is
[`frontend/src/api/client.ts`](../frontend/src/api/client.ts) + `types.ts`.

This is a **local uvicorn app** (not deployed on Vercel) — the `/api` prefixes are real
path prefixes that the frontend calls directly.

**Server-authoritative rule:** no response ever contains the correct answer for an
unanswered question. The client gets question *params* only. The hint/coach endpoints
run the answer through a validator before returning LLM text so it never leaks.

Interactive docs are available when the server is running: `http://<host>:8000/docs`.

---

## Health — `main.py`

### `GET /api/health`
→ `200 { "status": "ok" }`

---

## Profile & avatar — `routers/profile.py`

### `GET /api/profile` — boot payload
Lazily creates the default profile on first call (also seeds quest states, default
cosmetics, companion states, and the three zone states: zone 1 `active`, zones 2–3
`locked`). Returns everything the client needs to render. Response model is `BootPayload`.
```jsonc
{
  "profile":   { "id": 1, "name": "Hero", "crystals": 0 },
  "companions":[ { "id": "numeri", "name": "Numeri", "stage": 1 } ],
  "quests":    [ { "quest_id": "q01_welcome", "status": "available",
                   "correct_count": 0, "zone": 1, "npc_name": "Numeri",
                   "template": "BUILD", "challenge_count": 3 }, ... ],   // all quests
  "cosmetics": [ { "item_id": "outfit_default", "slot": "outfit",
                   "label": "Adventurer Outfit", "equipped": true }, ... ],  // OWNED only
  "collection":[ "meadow_apple", ... ],
  "flavor":    { "q01_welcome": { "intro": "...", "success": "...",
                                  "retry": "...", "idle": "..." },
                 "_npcs": { ... } },   // per-quest flavor is {} before pregenerate;
                                       // "_npcs" is always present (from seeds)
  "zones":     [ { "zone": 1, "name": "Sunny Meadow", "status": "active",
                   "quest_count": 4 },
                 { "zone": 2, "name": "River Crossing", "status": "locked",
                   "quest_count": 4 },
                 { "zone": 3, "name": "Crystal Cave",  "status": "locked",
                   "quest_count": 4 } ]   // sorted by zone; quest_count is per-zone
}
```
Zone names come from `ZONE_NAMES` in `schemas.py`: `1 Sunny Meadow`, `2 River Crossing`,
`3 Crystal Cave`. `quest_count` values above are illustrative — the real numbers come from
the seeded quest rows.

### `PUT /api/avatar/equip` — equip an owned cosmetic
Body `{ "item_id": "outfit_meadow" }` → `200 { "equipped": { "outfit": "outfit_meadow", ... } }`
Unequips others in the same slot. `400` if the item isn't owned.

### `POST /api/avatar/buy` — buy a shop cosmetic
Body `{ "item_id": "outfit_star" }` → `200 { "crystals": <remaining>, "owned": "outfit_star" }`
`400` if not a shop item / already owned / not enough crystals.
*(Note: the boot payload returns only owned cosmetics, so the current AvatarScreen UI is
equip-only; a shop-catalog endpoint is future work — the buy endpoint itself works.)*

---

## Quests — `routers/quests.py`
Router prefix `/api/quests`.

### `POST /api/quests/{quest_id}/accept`
`available → active`. → `200 { "quest_id", "status": "active" }`.
- `404` if the quest is unknown for this profile.
- `403` if the quest's zone is `locked`.
- `400` if the quest isn't `available` (message includes its current status).

### `POST /api/quests/{quest_id}/complete`
Requires `correct_count >= challenge_count`. Marks complete, grants the reward (crystals
and, if present, a cosmetic and/or collection key), unlocks the next quest by global
`order`, and recomputes Numeri's evolution stage (stage 2 at ≥2 mastered concepts, stage 3
at ≥4; "mastered" = score ≥ 70).
```jsonc
{
  "quest_id": "q01_welcome", "status": "complete",
  "reward":   { "crystals": 5 },          // raw quest.reward dict (may include
                                          // cosmetic_id / collection_key)
  "unlocked": [ "q02_harvest" ],          // [] if nothing newly unlocked
  "crystals": 5,                          // profile total after reward
  "companion":{ "id": "numeri", "stage": 1, "evolved": false }
}
```
- `404` if the quest is unknown.
- `400` if the quest isn't `active`, or if `correct_count < challenge_count`
  (message states how many are needed).

---

## Challenge — `routers/challenge.py`
Router prefix `/api`.

### `GET /api/challenge/next?quest_id=...`
Picks a concept (mastery band, capped by `quest.max_concept_order` for the chosen track),
generates a question, stores it server-side, returns the **client-safe params** (no answer).
**Resumable:** if an unanswered question already exists for this profile+quest, that same
one is returned. If an active `difficulty` recommendation exists (advance/review), the
recommended concept is used instead of the normal picker and its `dialogue` is consumed.
```jsonc
// missing_b presentation (BUILD; also REPAIR on the addition track): answer is addend b
{ "question_id": 1, "concept_id": "add_within_10", "op": "+",
  "presentation": "missing_b", "given": { "a": 9, "c": 10 } }     // answer = 1, NOT sent

// result presentation (TRADE / UNLOCK / non-addition REPAIR): answer is the result c
{ "question_id": 2, "concept_id": "add_within_20", "op": "+",
  "presentation": "result", "given": { "a": 7, "b": 5 } }         // answer = 12, NOT sent
```
Optional extra field: `"numeri_dialogue": "..."` — present only when a difficulty
recommendation drove the concept choice.
- `404` if the quest is unknown for this profile.
- `400` if the quest isn't `active`.

### `POST /api/attempt`
Validates the answer server-side, updates mastery, advances/demotes the track's active
concept on promote/demote, bumps quest progress, records a streak, and dispatches a
background-worker event. **Idempotent** by `client_attempt_id` (a replay returns the stored
result with `promoted`/`demoted` forced to `false`).
```jsonc
// request
{ "client_attempt_id": "uuid", "question_id": 1, "answer": 1,
  "response_ms": 3000, "hints_used": 0 }              // response_ms MUST be an int;
                                                      // hints_used defaults to 0

// response
{ "correct": true, "quest_correct_count": 1,
  "mastery": { "concept_id": "add_within_10", "score": 50,
               "promoted": false, "demoted": false } }
```
Optional extra fields:
- `"tutoring_dialogue": "..."` — present when the per-concept wrong-streak is `>= 2`, the
  attempt was **wrong**, and an active `tutoring` recommendation exists (then consumed).
- `"story_dialogue": "..."` — present on a promotion when an active `story` recommendation
  exists (then consumed).

Errors: `404` unknown question / wrong profile, `400` if already answered, `422` if
`response_ms` (or any required field) fails int validation.

---

## LLM coach — `routers/coach.py`
Router prefix `/api`. Async. Both build the scripted fallback first, then let the LLM
improve it (validated via the hint validator at level 1, so the answer never leaks). If no
LLM is configured (`request.app.state.llm is None`), the scripted text is returned with
`source: "scripted"`. Deliberately separate from the sync `/challenge` + `/attempt` loop.

### `POST /api/word_problem` — themed word problem
Body `{ "question_id": 1 }`. Wraps the question in a theme item chosen from the quest's
template (e.g. apples for BUILD). →
```jsonc
{ "text": "Maya has 9 apples and wants 10. How many more does she need?",
  "source": "llm" }     // source is "scripted" when LLM is off or its text failed validation
```
`404` if the question is unknown / not this profile's.

### `POST /api/diagnose` — mistake tip
Body `{ "question_id": 1, "answer_given": 8 }`. Returns a gentle tip about the specific
mistake. If `answer_given` actually equals the correct answer, returns
`{ "text": "", "source": "scripted" }` (no diagnosis needed). →
```jsonc
{ "text": "Close! Try counting up one more.", "source": "scripted" }
```
`404` if the question is unknown / not this profile's.

---

## Hint — `routers/hint.py`
Router prefix `/api`. Async.

### `POST /api/hint`
Body `{ "question_id": 1, "level": 1|2|3 }`. Returns LLM text if configured + clean, else
the scripted fallback. Levels 1–2 never contain the answer (validator-enforced); level 3
may.
```jsonc
{ "text": "Count up from what you already have!", "source": "scripted", "level": 1 }
// source is "llm" when the model produced a clean, validated hint
```
`404` unknown question / wrong profile, `422` if level ∉ {1,2,3}.

---

## Zones — `routers/zones.py`
Router prefix `/api/zones`.

### `POST /api/zones/check-completion`
Checks whether the profile's currently-`active` zone has all its quests `complete`. If so,
marks that zone `complete` and unlocks the next zone (`locked → active`). Always returns the
full, current zones list (same shape as the boot payload's `zones`).
```jsonc
{
  "zones": [ { "zone": 1, "name": "Sunny Meadow", "status": "complete",
               "quest_count": 4 },
             { "zone": 2, "name": "River Crossing", "status": "active",
               "quest_count": 4 }, ... ],
  "zone_completed": 1     // the zone just completed this call, or null if nothing changed
}
```
No request body. Idempotent — calling again after completion just returns the zones with
`zone_completed: null`.

---

## Pregenerate flavor — `routers/pregenerate.py`
Router prefix `/api`. Async.

### `POST /api/pregenerate`
Batch-fills `story_flavor` (per-quest intro/success/retry/idle text). Idempotent — skips
quests that already have flavor unless `force`. Writes scripted defaults when no LLM is
configured; otherwise runs the flavor graph and tags rows with the model name.
```jsonc
// request (all optional)
{ "quest_ids": ["q01_welcome"], "force": false }   // quest_ids null = all quests
// response
{ "generated": 1, "skipped": 0 }
```

---

## Status codes summary

| Code | Meaning here |
|---|---|
| 200 | OK |
| 400 | Bad state (quest not available/active, not enough correct answers, can't afford, not owned, already answered) |
| 403 | Quest's zone is locked (`/api/quests/{id}/accept`) |
| 404 | Unknown quest / question (or not this profile's) |
| 422 | Request validation failed (e.g. `response_ms` not an int, bad hint level) |

FastAPI 422 bodies have `detail` as an **array** of error objects — the frontend client
stringifies it for a readable `ApiError.message`.
