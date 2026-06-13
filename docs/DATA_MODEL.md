# Data Model

SQLite, defined in [`backend/app/models.py`](../backend/app/models.py), auto-created at boot,
seeded from [`backend/app/content/*.json`](../backend/app/content/). Two groups of tables:
**catalogs** (game content, same for every player) and **player state** (everything keyed by
`profile_id`).

The domain in one paragraph: A **Concept** is one math skill (`add_within_10`) in a **track**
(`addition`/`subtraction`) with an `order`. The player has one **TrackState** per track
holding the *active* concept; mastery promotion advances it. A **Quest** (NPC, zone,
challenge template) declares which tracks it exercises and the max concept order its zone
allows. `GET /api/challenge/next` picks a concept (active vs. review, capped by the quest's
zone), generates a question, and stores it as an **IssuedQuestion** (the server keeps the
answer). `POST /api/attempt` validates against that stored answer, updates **Mastery**, and
bumps **QuestState.correct_count**. Completing a quest grants rewards and unlocks the next.
The game now runs across **3 zones**; a **ZoneState** row tracks each zone's
locked/active/complete status. The adaptive-learning pillars write **Recommendation** rows
that the challenge flow consumes.

---

## Entity relationships

```mermaid
erDiagram
  Profile ||--o{ TrackState : has
  Profile ||--o{ Mastery : has
  Profile ||--o{ QuestState : has
  Profile ||--o{ ZoneState : has
  Profile ||--o{ Attempt : logs
  Profile ||--o{ IssuedQuestion : issued
  Profile ||--o{ OwnedCosmetic : owns
  Profile ||--o{ CompanionState : has
  Profile ||--o{ CollectionEntry : found
  Profile ||--o{ Recommendation : queued

  Concept ||--o{ Mastery : scored_by
  Concept ||--o{ TrackState : active_in
  Quest   ||--o{ QuestState : tracked_by
  Quest   ||--o| StoryFlavor : flavored_by
  CosmeticItem ||--o{ OwnedCosmetic : instance_of
  Companion ||--o{ CompanionState : instance_of

  Profile {
    int id PK
    string name
    int crystals
    datetime created_at
  }
  Concept {
    string id PK
    string track
    int order
    string label
  }
  Quest {
    string id PK
    int zone
    int order
    string npc_name
    string template
    json tracks
    json max_concept_order
    int challenge_count
    json reward
  }
  TrackState {
    int profile_id PK
    string track PK
    string active_concept_id FK
  }
  Mastery {
    int profile_id PK
    string concept_id PK
    int score
    int attempts
    json recent
  }
  QuestState {
    int profile_id PK
    string quest_id PK
    string status
    int correct_count
    datetime completed_at
    json streak
  }
  ZoneState {
    int profile_id PK
    int zone PK
    string status
  }
  IssuedQuestion {
    int id PK
    int profile_id FK
    string quest_id FK
    string concept_id FK
    json payload
    int answer
    bool answered
    datetime created_at
  }
  Attempt {
    int id PK
    string client_attempt_id
    int profile_id FK
    string concept_id FK
    string quest_id FK
    json question
    int answer_given
    bool correct
    int response_ms
    int hints_used
    datetime created_at
  }
  Recommendation {
    int id PK
    int profile_id FK
    string pillar
    string action
    string concept_id
    string dialogue
    json payload
    bool consumed
    datetime created_at
  }
```

(Omitted from the diagram for brevity but present: `CosmeticItem`, `Companion`,
`OwnedCosmetic`, `CompanionState`, `CollectionEntry`, `StoryFlavor`.)

---

## Tables

### Catalogs (seeded; read-only at runtime)

| Table | Key | Purpose | Source file |
|---|---|---|---|
| `concept` | `id` | A math skill in a track, with difficulty `order` (`track`, `order`, `label`) | `content/concepts.json` |
| `quest` | `id` | NPC + zone + template + which tracks/cap + reward | `content/quests.json` |
| `cosmetic_item` | `id` | Avatar item (`slot`, `label`, `cost`, `source`: quest/shop) | `content/cosmetics.json` |
| `companion` | `id` | The 5 companions; only `numeri` is `active` in v1 (`name`, `subject`, `active`) | `content/companions.json` |

Note: `flavor_npcs.json` is **not** a table. It is loaded and validated at seed time
(`validate_flavor_npcs`) and cached in-process via `seeds.get_flavor_npcs()`; the flavor
graph reads it from there. See [`backend/app/seeds.py`](../backend/app/seeds.py).

### Player state (one player in v1; all keyed by `profile_id` for multi-profile later)

| Table | Key | Purpose |
|---|---|---|
| `profile` | `id` (autoincrement) | Name, `crystals` balance, `created_at` |
| `track_state` | (`profile_id`, `track`) | The currently active concept per track (`active_concept_id` → `concept.id`) |
| `mastery` | (`profile_id`, `concept_id`) | `score` 0–100 (**defaults to 40**), `attempts`, and `recent` (last-5 correctness window) |
| `quest_state` | (`profile_id`, `quest_id`) | `status` (`locked`/`available`/`active`/`complete`), `correct_count`, `completed_at`, and `streak` (JSON dict mapping `concept_id` → consecutive-wrong count) |
| `zone_state` | (`profile_id`, `zone`) | `status` per zone: `locked` / `active` / `complete` |
| `issued_question` | `id` | A question handed to the client; **holds the answer server-side**; `answered` flag enables resume; `created_at` |
| `attempt` | `id` | **Append-only** log of every answer (`question` params, `answer_given`, `correct`, `response_ms`, `hints_used`, `created_at`). Unique (`profile_id`, `client_attempt_id`) → idempotency. *This is the future parent dashboard's data source.* |
| `owned_cosmetic` | (`profile_id`, `item_id`) | Owned items + `equipped` flag |
| `companion_state` | (`profile_id`, `companion_id`) | Evolution `stage` (default 1; 1 Spark, 2 Glow, 3 Radiant) |
| `collection_entry` | (`profile_id`, `item_key`) | Collection-book entries found (`found_at`) |
| `story_flavor` | `quest_id` | Cached NPC flavor text: `payload` (JSON) + `model` (default `"scripted"`; the OpenRouter model id when LLM-generated) + `created_at` |
| `recommendation` | `id` | Adaptive-learning queue: one row per pillar suggestion (see below) |

#### `recommendation` columns

Adaptive-learning pillars (difficulty / tutoring / story) enqueue rows here for the challenge
flow to consume. Indexed by `ix_rec_profile_pillar_consumed` on (`profile_id`, `pillar`,
`consumed`).

| Column | Type | Notes |
|---|---|---|
| `id` | int PK | autoincrement |
| `profile_id` | FK → `profile.id` | indexed |
| `pillar` | str | `"difficulty"` \| `"tutoring"` \| `"story"` |
| `action` | str | pillar-specific action |
| `concept_id` | str? | nullable |
| `dialogue` | str? | nullable |
| `payload` | json? | nullable |
| `consumed` | bool | default `False` |
| `created_at` | datetime | |

---

## Content catalog JSON shapes

All under [`backend/app/content/`](../backend/app/content/). Seeded with `session.merge()`
(idempotent) after `validate_content()` / `validate_flavor_npcs()` pass.

### `concepts.json` — list of concepts (9 rows)
```json
{"id": "add_within_10", "track": "addition", "order": 1, "label": "Addition within 10"}
```
Tracks: `addition` (orders 1–5) and `subtraction` (orders 1–4).

### `quests.json` — list of quests (12 rows, zones 1–3)
```json
{"id": "q01_welcome", "zone": 1, "order": 1, "npc_name": "Numeri", "template": "BUILD",
 "tracks": ["addition"], "max_concept_order": {"addition": 1}, "challenge_count": 3,
 "reward": {"crystals": 5}}
```
- `template` ∈ {`BUILD`, `TRADE`, `REPAIR`, `UNLOCK`} (enforced by `seeds.VALID_TEMPLATES`).
- `order` must be unique across all quests.
- `max_concept_order` has one cap per track in `tracks`, each cap a valid `order` for that track.
- `reward` always has `crystals`; optional `cosmetic_id` (must exist in `cosmetics.json`) and
  `collection_key` (free-form key written into `collection_entry`).

### `cosmetics.json` — list of cosmetic items (8 rows)
```json
{"id": "outfit_default", "slot": "outfit", "label": "Adventurer Outfit", "cost": 0, "source": "quest"}
```
- `slot` ∈ {`outfit`, `hair`, `accessory`} (by current data).
- `source` ∈ {`quest`, `shop`}; quest items cost 0, shop items have a crystal `cost`.

### `companions.json` — list of companions (5 rows)
```json
{"id": "numeri", "name": "Numeri", "subject": "math", "active": true}
```
Only `numeri` is `active: true` in v1; the rest (`lexi`, `nova`, `logic`, `pixel`) are
placeholders for future subjects.

### `flavor_npcs.json` — object keyed by NPC id (ambient overworld NPCs)
```json
{
  "zone1_farmer": {
    "npc_name": "Farmer Pip",
    "scripted": ["The harvest is looking great this year!", "..."]
  }
}
```
- Top-level is an **object** (not a list), keyed by NPC id (e.g. `zone1_farmer`,
  `zone2_fisher`, `zone3_miner`).
- Each entry requires `npc_name` (str) and `scripted` (non-empty list of strings).
- These NPCs are distinct from quest NPCs; they provide ambient dialogue and seed LLM flavor.

---

## Lifecycle notes

- **Creation:** the first `GET /api/profile` lazily creates the profile, all `quest_state`
  rows (zone-1 first quest `available`, rest `locked`), `zone_state` rows, default cosmetics,
  and Numeri's `companion_state`. See `get_or_create_profile()` in
  [`backend/app/routers/profile.py`](../backend/app/routers/profile.py).
- **The answer never serializes to the client.** `IssuedQuestion.payload` is the client-safe
  view; `IssuedQuestion.answer` is server-only.
- **Idempotency:** `attempt.client_attempt_id` is unique per profile; the frontend generates a
  UUID per submit so a retried network request can't double-count.
- **Content edits need no migration.** Change `content/*.json`; `seeds.py` `merge()`s on boot
  (idempotent) after `validate_content()` passes. Bad content fails fast at startup.
- **Mastery `recent`** is a JSON list capped to the last 5 booleans — used for the promotion
  streak check. `score` starts at 40.
- **QuestState.streak** is a JSON dict mapping `concept_id` → consecutive-wrong count, used by
  the adaptive flow to detect struggling and trigger tutoring/diagnosis.
- **Recommendation rows** are written by the adaptive pillars and marked `consumed` once the
  challenge flow applies them (see `recommendation_store` / `background_worker` in
  [`backend/app/ai/`](../backend/app/ai/)).

---

## Reset / inspect

```bash
# Fresh game state: point at a new DB file (env var) or delete the file.
GAME_DB=/tmp/fresh.db ./backend/run.sh

# Inspect:
sqlite3 backend/game.db ".tables"
sqlite3 backend/game.db "SELECT quest_id,status,correct_count FROM quest_state;"
sqlite3 backend/game.db "SELECT zone,status FROM zone_state;"
sqlite3 backend/game.db "SELECT concept_id,score FROM mastery;"
sqlite3 backend/game.db "SELECT pillar,action,consumed FROM recommendation;"
```
