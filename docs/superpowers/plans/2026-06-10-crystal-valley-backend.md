# Crystal Valley Backend Core — Implementation Plan (Plan 1 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Working FastAPI backend: deterministic question engine, adaptive mastery model, full game REST API, scripted hints — fully playable offline via API, verified by pytest.

**Architecture:** Single FastAPI app over SQLite (WAL). Game content lives in JSON catalogs seeded at boot. Questions are generated and validated server-side only (client never sees answers). Mastery is a per-concept score with band promotion/demotion driving question selection. LLM integration is **not** in this plan (Plan 3) — the `/api/hint` endpoint ships with scripted hints, which remain as the permanent fallback.

**Tech Stack:** Python 3.11+, FastAPI, SQLAlchemy 2.x, Pydantic v2, pytest, httpx, hypothesis.

**Spec:** `docs/superpowers/specs/2026-06-10-crystal-valley-math-game-design.md`

**⚠️ Git note:** This directory is not yet a git repository, and the user's global git policy forbids running `git commit` without their explicit instruction. Before starting Task 1, ask the user to confirm `git init` + per-task commits. If they decline, skip every "Commit" step; do all other steps.

---

## File Structure

```
backend/
├── requirements.txt
├── app/
│   ├── __init__.py
│   ├── main.py              # app factory, router mounting, boot-time content validation
│   ├── db.py                # engine/session helpers, WAL pragma, env-configurable path
│   ├── models.py            # all SQLAlchemy models
│   ├── schemas.py           # Pydantic request/response models
│   ├── seeds.py             # JSON catalogs → DB, content validation
│   ├── question_engine.py   # deterministic generators per concept
│   ├── mastery.py           # score updates, promotion/demotion, 80/20 selection
│   ├── hints.py             # scripted hint templates per challenge template × level
│   ├── content/
│   │   ├── concepts.json
│   │   ├── quests.json
│   │   ├── cosmetics.json
│   │   └── companions.json
│   └── routers/
│       ├── __init__.py
│       ├── profile.py       # boot payload, avatar
│       ├── quests.py        # accept / complete
│       ├── challenge.py     # next question / attempt
│       └── hint.py
└── tests/
    ├── conftest.py
    ├── test_question_engine.py
    ├── test_mastery.py
    ├── test_seeds.py
    ├── test_profile_api.py
    ├── test_quest_api.py
    ├── test_challenge_api.py
    └── test_hint_api.py
```

**Domain model in one paragraph:** A `Concept` is one math skill (`add_within_10`), belonging to a `track` (`addition` / `subtraction`) with an `order`. The player has one `TrackState` per track holding the *active concept*; mastery promotion advances it, demotion retreats it. A `Quest` (NPC, zone, challenge template) declares which tracks it exercises and the max concept order its zone allows. `GET /challenge/next` picks a concept (80% active, 20% review), generates a question, stores it as an `IssuedQuestion` (server keeps the answer). `POST /attempt` validates against the stored answer, updates mastery, and advances quest progress. Completing a quest grants rewards and unlocks the next quest.

---

### Task 1: Backend scaffold

**Files:**
- Create: `backend/requirements.txt`
- Create: `backend/app/__init__.py` (empty)
- Create: `backend/app/main.py`
- Create: `backend/tests/conftest.py` (placeholder for now)
- Create: `backend/tests/test_smoke.py`

- [ ] **Step 1: Create requirements and install**

`backend/requirements.txt`:
```
fastapi==0.115.*
uvicorn[standard]==0.34.*
sqlalchemy==2.0.*
pydantic==2.*
pytest==8.*
httpx==0.28.*
hypothesis==6.*
```

Run:
```bash
cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```
Expected: installs without error. All later `pytest`/`uvicorn` commands use `backend/.venv/bin/`.

- [ ] **Step 2: Write failing smoke test**

`backend/tests/test_smoke.py`:
```python
from fastapi.testclient import TestClient

def test_health():
    from app.main import create_app
    with TestClient(create_app()) as client:
        r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && .venv/bin/pytest tests/test_smoke.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'app'` (also create `backend/pytest.ini` below so `app` is importable, then the failure becomes "cannot import create_app").

`backend/pytest.ini`:
```ini
[pytest]
pythonpath = .
testpaths = tests
```

- [ ] **Step 4: Minimal implementation**

`backend/app/main.py`:
```python
from fastapi import FastAPI


def create_app() -> FastAPI:
    app = FastAPI(title="Crystal Valley")

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    return app
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && .venv/bin/pytest tests/test_smoke.py -v`
Expected: PASS

- [ ] **Step 6: Commit** *(if user approved git — see header note)*

```bash
git add backend && git commit -m "feat: backend scaffold with health endpoint"
```

---

### Task 2: Database layer and models

**Files:**
- Create: `backend/app/db.py`
- Create: `backend/app/models.py`
- Create: `backend/tests/test_models.py`

- [ ] **Step 1: Write failing test**

`backend/tests/test_models.py`:
```python
from app.db import make_engine, make_session_factory
from app.models import Base, Profile


def test_tables_create_and_profile_roundtrip(tmp_path):
    engine = make_engine(str(tmp_path / "t.db"))
    Base.metadata.create_all(engine)
    Session = make_session_factory(engine)
    with Session() as s:
        s.add(Profile(name="Hero", crystals=0))
        s.commit()
        p = s.query(Profile).one()
        assert p.name == "Hero"
        assert p.crystals == 0


def test_wal_enabled(tmp_path):
    engine = make_engine(str(tmp_path / "t.db"))
    with engine.connect() as conn:
        from sqlalchemy import text
        mode = conn.execute(text("PRAGMA journal_mode")).scalar()
    assert mode == "wal"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && .venv/bin/pytest tests/test_models.py -v`
Expected: FAIL — `ModuleNotFoundError` / `ImportError`

- [ ] **Step 3: Implement db.py and models.py**

`backend/app/db.py`:
```python
import os

from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker


def db_path() -> str:
    return os.environ.get("GAME_DB", "game.db")


def make_engine(path: str | None = None):
    engine = create_engine(f"sqlite:///{path or db_path()}")

    @event.listens_for(engine, "connect")
    def _set_pragmas(dbapi_conn, _):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA journal_mode=WAL")
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    return engine


def make_session_factory(engine):
    return sessionmaker(bind=engine, expire_on_commit=False)
```

`backend/app/models.py`:
```python
from datetime import datetime, timezone

from sqlalchemy import (JSON, Boolean, DateTime, ForeignKey, Integer, String,
                        UniqueConstraint)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


# ---------- catalogs (seeded from JSON) ----------

class Concept(Base):
    __tablename__ = "concept"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    track: Mapped[str] = mapped_column(String)          # "addition" | "subtraction"
    order: Mapped[int] = mapped_column(Integer)         # band position within track
    label: Mapped[str] = mapped_column(String)


class Quest(Base):
    __tablename__ = "quest"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    zone: Mapped[int] = mapped_column(Integer)
    order: Mapped[int] = mapped_column(Integer)         # global linear unlock order
    npc_name: Mapped[str] = mapped_column(String)
    template: Mapped[str] = mapped_column(String)       # BUILD|TRADE|REPAIR|UNLOCK
    tracks: Mapped[list] = mapped_column(JSON)          # e.g. ["addition"]
    max_concept_order: Mapped[dict] = mapped_column(JSON)  # {"addition": 2}
    challenge_count: Mapped[int] = mapped_column(Integer)  # correct answers to finish
    reward: Mapped[dict] = mapped_column(JSON)          # {"crystals":10,"cosmetic_id":...,"collection_key":...}


class CosmeticItem(Base):
    __tablename__ = "cosmetic_item"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    slot: Mapped[str] = mapped_column(String)           # hair|outfit|accessory
    label: Mapped[str] = mapped_column(String)
    cost: Mapped[int] = mapped_column(Integer)          # 0 = quest-reward only
    source: Mapped[str] = mapped_column(String)         # "shop" | "quest"


class Companion(Base):
    __tablename__ = "companion"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    subject: Mapped[str] = mapped_column(String)
    active: Mapped[bool] = mapped_column(Boolean, default=False)


# ---------- player state ----------

class Profile(Base):
    __tablename__ = "profile"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String)
    crystals: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class TrackState(Base):
    __tablename__ = "track_state"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    track: Mapped[str] = mapped_column(String, primary_key=True)
    active_concept_id: Mapped[str] = mapped_column(ForeignKey("concept.id"))


class Mastery(Base):
    __tablename__ = "mastery"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    concept_id: Mapped[str] = mapped_column(ForeignKey("concept.id"), primary_key=True)
    score: Mapped[int] = mapped_column(Integer, default=40)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    recent: Mapped[list] = mapped_column(JSON, default=list)  # last 5 bools


class QuestState(Base):
    __tablename__ = "quest_state"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    quest_id: Mapped[str] = mapped_column(ForeignKey("quest.id"), primary_key=True)
    status: Mapped[str] = mapped_column(String, default="locked")  # locked|available|active|complete
    correct_count: Mapped[int] = mapped_column(Integer, default=0)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Attempt(Base):
    __tablename__ = "attempt"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    client_attempt_id: Mapped[str] = mapped_column(String)
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"))
    concept_id: Mapped[str] = mapped_column(ForeignKey("concept.id"))
    quest_id: Mapped[str] = mapped_column(ForeignKey("quest.id"))
    question: Mapped[dict] = mapped_column(JSON)
    answer_given: Mapped[int] = mapped_column(Integer)
    correct: Mapped[bool] = mapped_column(Boolean)
    response_ms: Mapped[int] = mapped_column(Integer)
    hints_used: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    __table_args__ = (UniqueConstraint("profile_id", "client_attempt_id"),)


class IssuedQuestion(Base):
    __tablename__ = "issued_question"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"))
    quest_id: Mapped[str] = mapped_column(ForeignKey("quest.id"))
    concept_id: Mapped[str] = mapped_column(ForeignKey("concept.id"))
    payload: Mapped[dict] = mapped_column(JSON)   # client-safe: op, given values, presentation
    answer: Mapped[int] = mapped_column(Integer)  # NEVER serialized to client
    answered: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class OwnedCosmetic(Base):
    __tablename__ = "owned_cosmetic"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    item_id: Mapped[str] = mapped_column(ForeignKey("cosmetic_item.id"), primary_key=True)
    equipped: Mapped[bool] = mapped_column(Boolean, default=False)


class CompanionState(Base):
    __tablename__ = "companion_state"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    companion_id: Mapped[str] = mapped_column(ForeignKey("companion.id"), primary_key=True)
    stage: Mapped[int] = mapped_column(Integer, default=1)  # 1 Spark, 2 Glow, 3 Radiant


class CollectionEntry(Base):
    __tablename__ = "collection_entry"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    item_key: Mapped[str] = mapped_column(String, primary_key=True)
    found_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class StoryFlavor(Base):
    __tablename__ = "story_flavor"
    quest_id: Mapped[str] = mapped_column(ForeignKey("quest.id"), primary_key=True)
    payload: Mapped[dict] = mapped_column(JSON)   # intro/success/retry/idle lines
    model: Mapped[str] = mapped_column(String, default="scripted")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && .venv/bin/pytest tests/test_models.py -v`
Expected: 2 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/app/db.py backend/app/models.py backend/tests/test_models.py
git commit -m "feat: database layer with full game schema"
```

---

### Task 3: Content catalogs and seed loader

**Files:**
- Create: `backend/app/content/concepts.json`
- Create: `backend/app/content/quests.json`
- Create: `backend/app/content/cosmetics.json`
- Create: `backend/app/content/companions.json`
- Create: `backend/app/seeds.py`
- Create: `backend/tests/test_seeds.py`

- [ ] **Step 1: Write content JSON**

`backend/app/content/concepts.json`:
```json
[
  {"id": "add_within_10",          "track": "addition",    "order": 1, "label": "Addition within 10"},
  {"id": "add_within_20",          "track": "addition",    "order": 2, "label": "Addition within 20"},
  {"id": "add_two_digit_one_digit","track": "addition",    "order": 3, "label": "Two-digit + one-digit"},
  {"id": "add_two_digit_no_carry", "track": "addition",    "order": 4, "label": "Two-digit addition, no carry"},
  {"id": "add_two_digit_carry",    "track": "addition",    "order": 5, "label": "Two-digit addition with carry"},
  {"id": "sub_within_10",          "track": "subtraction", "order": 1, "label": "Subtraction within 10"},
  {"id": "sub_within_20",          "track": "subtraction", "order": 2, "label": "Subtraction within 20"},
  {"id": "sub_two_digit_no_borrow","track": "subtraction", "order": 3, "label": "Two-digit subtraction, no borrow"},
  {"id": "sub_two_digit_borrow",   "track": "subtraction", "order": 4, "label": "Two-digit subtraction with borrow"}
]
```

`backend/app/content/quests.json` (zone 1 fully; zones 2–3 same shape — all 12 included):
```json
[
  {"id": "q01_welcome",   "zone": 1, "order": 1,  "npc_name": "Numeri",      "template": "BUILD",
   "tracks": ["addition"], "max_concept_order": {"addition": 1}, "challenge_count": 3,
   "reward": {"crystals": 5}},
  {"id": "q02_harvest",   "zone": 1, "order": 2,  "npc_name": "Granny Fig",  "template": "BUILD",
   "tracks": ["addition"], "max_concept_order": {"addition": 1}, "challenge_count": 4,
   "reward": {"crystals": 10, "collection_key": "meadow_apple"}},
  {"id": "q03_seed_shop", "zone": 1, "order": 3,  "npc_name": "Tomo",        "template": "TRADE",
   "tracks": ["addition"], "max_concept_order": {"addition": 2}, "challenge_count": 4,
   "reward": {"crystals": 10}},
  {"id": "q04_fence",     "zone": 1, "order": 4,  "npc_name": "Otto",        "template": "REPAIR",
   "tracks": ["addition"], "max_concept_order": {"addition": 2}, "challenge_count": 4,
   "reward": {"crystals": 15, "cosmetic_id": "outfit_meadow", "collection_key": "meadow_page"}},
  {"id": "q05_bridge",    "zone": 2, "order": 5,  "npc_name": "Otto",        "template": "BUILD",
   "tracks": ["subtraction"], "max_concept_order": {"subtraction": 1}, "challenge_count": 4,
   "reward": {"crystals": 10}},
  {"id": "q06_ferry",     "zone": 2, "order": 6,  "npc_name": "Captain Lulu","template": "TRADE",
   "tracks": ["subtraction", "addition"], "max_concept_order": {"subtraction": 2, "addition": 2}, "challenge_count": 4,
   "reward": {"crystals": 10, "collection_key": "river_shell"}},
  {"id": "q07_otters",    "zone": 2, "order": 7,  "npc_name": "Mama Otter",  "template": "REPAIR",
   "tracks": ["subtraction"], "max_concept_order": {"subtraction": 2}, "challenge_count": 4,
   "reward": {"crystals": 10}},
  {"id": "q08_waterfall", "zone": 2, "order": 8,  "npc_name": "Old Heron",   "template": "UNLOCK",
   "tracks": ["subtraction", "addition"], "max_concept_order": {"subtraction": 2, "addition": 2}, "challenge_count": 4,
   "reward": {"crystals": 15, "cosmetic_id": "hair_river", "collection_key": "river_page"}},
  {"id": "q09_lanterns",  "zone": 3, "order": 9,  "npc_name": "Miner Pip",   "template": "REPAIR",
   "tracks": ["subtraction"], "max_concept_order": {"subtraction": 3}, "challenge_count": 4,
   "reward": {"crystals": 10}},
  {"id": "q10_bats",      "zone": 3, "order": 10, "npc_name": "Echo",        "template": "BUILD",
   "tracks": ["addition"], "max_concept_order": {"addition": 4}, "challenge_count": 4,
   "reward": {"crystals": 10, "collection_key": "cave_bat"}},
  {"id": "q11_gem_cart",  "zone": 3, "order": 11, "npc_name": "Miner Pip",   "template": "TRADE",
   "tracks": ["addition", "subtraction"], "max_concept_order": {"addition": 5, "subtraction": 4}, "challenge_count": 5,
   "reward": {"crystals": 15}},
  {"id": "q12_finale",    "zone": 3, "order": 12, "npc_name": "Crystal Heart","template": "UNLOCK",
   "tracks": ["addition", "subtraction"], "max_concept_order": {"addition": 5, "subtraction": 4}, "challenge_count": 5,
   "reward": {"crystals": 25, "cosmetic_id": "crown_crystal", "collection_key": "cave_page"}}
]
```

`backend/app/content/cosmetics.json`:
```json
[
  {"id": "outfit_default", "slot": "outfit",    "label": "Adventurer Outfit", "cost": 0,  "source": "quest"},
  {"id": "hair_default",   "slot": "hair",      "label": "Classic Hair",      "cost": 0,  "source": "quest"},
  {"id": "outfit_meadow",  "slot": "outfit",    "label": "Meadow Outfit",     "cost": 0,  "source": "quest"},
  {"id": "hair_river",     "slot": "hair",      "label": "River Braid",       "cost": 0,  "source": "quest"},
  {"id": "crown_crystal",  "slot": "accessory", "label": "Crystal Crown",     "cost": 0,  "source": "quest"},
  {"id": "outfit_star",    "slot": "outfit",    "label": "Star Outfit",       "cost": 20, "source": "shop"},
  {"id": "hair_sunny",     "slot": "hair",      "label": "Sunny Ponytail",    "cost": 15, "source": "shop"},
  {"id": "cape_sky",       "slot": "accessory", "label": "Sky Cape",          "cost": 30, "source": "shop"}
]
```

`backend/app/content/companions.json`:
```json
[
  {"id": "numeri", "name": "Numeri", "subject": "math",       "active": true},
  {"id": "lexi",   "name": "Lexi",   "subject": "reading",    "active": false},
  {"id": "nova",   "name": "Nova",   "subject": "science",    "active": false},
  {"id": "logic",  "name": "Logic",  "subject": "strategy",   "active": false},
  {"id": "pixel",  "name": "Pixel",  "subject": "creativity", "active": false}
]
```

- [ ] **Step 2: Write failing tests**

`backend/tests/test_seeds.py`:
```python
import pytest
from app.db import make_engine, make_session_factory
from app.models import Base, Concept, Quest
from app.seeds import seed_all, validate_content


@pytest.fixture
def session(tmp_path):
    engine = make_engine(str(tmp_path / "t.db"))
    Base.metadata.create_all(engine)
    with make_session_factory(engine)() as s:
        yield s


def test_seed_loads_catalogs(session):
    seed_all(session)
    assert session.query(Concept).count() == 9
    assert session.query(Quest).count() == 12


def test_seed_is_idempotent(session):
    seed_all(session)
    seed_all(session)
    assert session.query(Concept).count() == 9


def test_validate_rejects_bad_quest_reference(session):
    seed_all(session)
    bad = {"id": "qx", "zone": 1, "order": 99, "npc_name": "X", "template": "BUILD",
           "tracks": ["geometry"], "max_concept_order": {"geometry": 1},
           "challenge_count": 3, "reward": {}}
    with pytest.raises(ValueError, match="unknown track"):
        validate_content(concepts=_concepts(session), quests=[bad], cosmetics=[])


def _concepts(session):
    return [{"id": c.id, "track": c.track, "order": c.order, "label": c.label}
            for c in session.query(Concept).all()]
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_seeds.py -v`
Expected: FAIL — `ImportError` on `app.seeds`

- [ ] **Step 4: Implement seeds.py**

`backend/app/seeds.py`:
```python
import json
from pathlib import Path

from sqlalchemy.orm import Session

from app.models import Companion, Concept, CosmeticItem, Quest

CONTENT_DIR = Path(__file__).parent / "content"

VALID_TEMPLATES = {"BUILD", "TRADE", "REPAIR", "UNLOCK"}


def _load(name: str):
    return json.loads((CONTENT_DIR / name).read_text())


def validate_content(concepts: list, quests: list, cosmetics: list) -> None:
    """Fail fast at boot on malformed content. Raises ValueError."""
    tracks = {}
    for c in concepts:
        tracks.setdefault(c["track"], set()).add(c["order"])
    cosmetic_ids = {c["id"] for c in cosmetics}
    orders = set()
    for q in quests:
        if q["template"] not in VALID_TEMPLATES:
            raise ValueError(f"quest {q['id']}: unknown template {q['template']}")
        if q["order"] in orders:
            raise ValueError(f"quest {q['id']}: duplicate order {q['order']}")
        orders.add(q["order"])
        for t in q["tracks"]:
            if t not in tracks:
                raise ValueError(f"quest {q['id']}: unknown track {t}")
            cap = q["max_concept_order"].get(t)
            if cap is None or cap not in tracks[t]:
                raise ValueError(f"quest {q['id']}: bad max_concept_order for {t}")
        cos = q["reward"].get("cosmetic_id")
        if cos and cos not in cosmetic_ids:
            raise ValueError(f"quest {q['id']}: unknown cosmetic {cos}")


def seed_all(session: Session) -> None:
    concepts = _load("concepts.json")
    quests = _load("quests.json")
    cosmetics = _load("cosmetics.json")
    companions = _load("companions.json")
    validate_content(concepts, quests, cosmetics)

    for row in concepts:
        session.merge(Concept(**row))
    for row in quests:
        session.merge(Quest(**row))
    for row in cosmetics:
        session.merge(CosmeticItem(**row))
    for row in companions:
        session.merge(Companion(**row))
    session.commit()
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && .venv/bin/pytest tests/test_seeds.py -v`
Expected: 3 PASS

- [ ] **Step 6: Commit**

```bash
git add backend/app/content backend/app/seeds.py backend/tests/test_seeds.py
git commit -m "feat: content catalogs with boot validation and idempotent seeding"
```

---

### Task 4: Question engine

**Files:**
- Create: `backend/app/question_engine.py`
- Create: `backend/tests/test_question_engine.py`

A question is a canonical triple. Addition: `a + b = c`. Subtraction: `a - b = c`.
`presentation` decides which slot the player fills: `"result"` → answer is `c`;
`"missing_b"` → answer is `b` (BUILD: "need c, have a"). The client payload never
contains the answer slot's value.

- [ ] **Step 1: Write failing property tests**

`backend/tests/test_question_engine.py`:
```python
import random

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from app.question_engine import CONCEPT_IDS, client_payload, generate

ALL = sorted(CONCEPT_IDS)


@settings(max_examples=200)
@given(seed=st.integers(0, 2**32 - 1), idx=st.integers(0, len(ALL) - 1),
       pres=st.sampled_from(["result", "missing_b"]))
def test_answer_always_correct(seed, idx, pres):
    q = generate(ALL[idx], random.Random(seed), pres)
    if q.op == "+":
        assert q.a + q.b == q.c
    else:
        assert q.a - q.b == q.c
    assert q.answer == (q.c if pres == "result" else q.b)
    assert q.answer >= 0


@settings(max_examples=200)
@given(seed=st.integers(0, 2**32 - 1))
def test_band_ranges(seed):
    rng = random.Random(seed)
    q = generate("add_within_10", rng, "result")
    assert 2 <= q.c <= 10
    q = generate("add_within_20", rng, "result")
    assert 11 <= q.c <= 20
    q = generate("add_two_digit_no_carry", rng, "result")
    assert q.a % 10 + q.b % 10 < 10 and q.a >= 10 and q.b >= 10 and q.c <= 99
    q = generate("add_two_digit_carry", rng, "result")
    assert q.a % 10 + q.b % 10 >= 10 and q.c <= 99
    q = generate("sub_within_10", rng, "result")
    assert 1 <= q.a <= 10 and q.c >= 0
    q = generate("sub_two_digit_no_borrow", rng, "result")
    assert q.a % 10 >= q.b % 10 and q.a >= 10
    q = generate("sub_two_digit_borrow", rng, "result")
    assert q.a % 10 < q.b % 10 and q.a > q.b


def test_client_payload_never_contains_answer():
    q = generate("add_within_10", random.Random(1), "missing_b")
    p = client_payload(q)
    assert "answer" not in p
    assert p["given"] == {"a": q.a, "c": q.c}   # b is the blank
    q2 = generate("add_within_10", random.Random(1), "result")
    assert client_payload(q2)["given"] == {"a": q2.a, "b": q2.b}


def test_unknown_concept_raises():
    with pytest.raises(KeyError):
        generate("divide_by_zero", random.Random(1), "result")
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_question_engine.py -v`
Expected: FAIL — ImportError

- [ ] **Step 3: Implement question_engine.py**

`backend/app/question_engine.py`:
```python
import random
from dataclasses import dataclass


@dataclass(frozen=True)
class Question:
    concept_id: str
    op: str            # "+" | "-"
    a: int
    b: int
    c: int
    presentation: str  # "result" | "missing_b"

    @property
    def answer(self) -> int:
        return self.c if self.presentation == "result" else self.b


def _add_sum_range(rng, lo, hi):
    c = rng.randint(lo, hi)
    a = rng.randint(1, c - 1)
    return "+", a, c - a, c


def _add_two_digit_one_digit(rng):
    a = rng.randint(10, 89)
    b = rng.randint(1, 9)
    return "+", a, b, a + b


def _add_two_digit_no_carry(rng):
    au, bu = rng.randint(0, 9), 0
    bu = rng.randint(0, 9 - au)
    at = rng.randint(1, 8)
    bt = rng.randint(1, 9 - at)
    a, b = at * 10 + au, bt * 10 + bu
    return "+", a, b, a + b


def _add_two_digit_carry(rng):
    au = rng.randint(1, 9)
    bu = rng.randint(10 - au, 9)
    at = rng.randint(1, 7)
    bt = rng.randint(1, 8 - at)   # tens + carry stays <= 9 → c <= 99
    a, b = at * 10 + au, bt * 10 + bu
    return "+", a, b, a + b


def _sub_within(rng, lo_a, hi_a):
    a = rng.randint(lo_a, hi_a)
    b = rng.randint(1, a)
    return "-", a, b, a - b


def _sub_two_digit_no_borrow(rng):
    at = rng.randint(1, 9)
    au = rng.randint(1, 9)
    bt = rng.randint(0, at)
    bu = rng.randint(0, au)
    a, b = at * 10 + au, bt * 10 + bu
    if a == b:
        b -= 1  # keep result positive and non-trivial; units still no-borrow
    return "-", a, b, a - b


def _sub_two_digit_borrow(rng):
    at = rng.randint(2, 9)
    au = rng.randint(0, 8)
    bu = rng.randint(au + 1, 9)
    bt = rng.randint(1, at - 1)
    a, b = at * 10 + au, bt * 10 + bu
    return "-", a, b, a - b


_GENERATORS = {
    "add_within_10":           lambda rng: _add_sum_range(rng, 2, 10),
    "add_within_20":           lambda rng: _add_sum_range(rng, 11, 20),
    "add_two_digit_one_digit": _add_two_digit_one_digit,
    "add_two_digit_no_carry":  _add_two_digit_no_carry,
    "add_two_digit_carry":     _add_two_digit_carry,
    "sub_within_10":           lambda rng: _sub_within(rng, 1, 10),
    "sub_within_20":           lambda rng: _sub_within(rng, 11, 20),
    "sub_two_digit_no_borrow": _sub_two_digit_no_borrow,
    "sub_two_digit_borrow":    _sub_two_digit_borrow,
}

CONCEPT_IDS = set(_GENERATORS)


def generate(concept_id: str, rng: random.Random, presentation: str) -> Question:
    op, a, b, c = _GENERATORS[concept_id](rng)
    return Question(concept_id, op, a, b, c, presentation)


def client_payload(q: Question) -> dict:
    """What the client may see. Never includes the answer slot."""
    given = {"a": q.a, "b": q.b} if q.presentation == "result" else {"a": q.a, "c": q.c}
    return {"concept_id": q.concept_id, "op": q.op,
            "presentation": q.presentation, "given": given}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && .venv/bin/pytest tests/test_question_engine.py -v`
Expected: 4 PASS (hypothesis runs 200 examples each)

- [ ] **Step 5: Commit**

```bash
git add backend/app/question_engine.py backend/tests/test_question_engine.py
git commit -m "feat: deterministic question engine with property-tested generators"
```

---

### Task 5: Mastery model

**Files:**
- Create: `backend/app/mastery.py`
- Create: `backend/tests/test_mastery.py`

Spec rules: correct +8 (fast +2 bonus, hints halve the gain per level), wrong −10.
Promote at score ≥ 70 AND ≥4 of last 5 correct → next concept in track, new score 40.
Demote at score < 25 → previous concept, score 50. Selection: 80% active concept,
20% review (random earlier concept). Zone caps the maximum concept order.

- [ ] **Step 1: Write failing tests**

`backend/tests/test_mastery.py`:
```python
import random

from app.mastery import MasteryUpdate, apply_attempt, pick_concept

ADDITION = ["add_within_10", "add_within_20", "add_two_digit_one_digit",
            "add_two_digit_no_carry", "add_two_digit_carry"]


def test_correct_fast_no_hints_gains_10():
    u = apply_attempt(score=40, recent=[], correct=True, response_ms=3000, hints_used=0)
    assert u.score == 50  # 8 + 2 fast bonus


def test_correct_slow_gains_8():
    u = apply_attempt(score=40, recent=[], correct=True, response_ms=12000, hints_used=0)
    assert u.score == 48


def test_hints_halve_gain():
    u = apply_attempt(score=40, recent=[], correct=True, response_ms=3000, hints_used=1)
    assert u.score == 45  # (8+2)//2
    u = apply_attempt(score=40, recent=[], correct=True, response_ms=3000, hints_used=2)
    assert u.score == 42  # (8+2)//4


def test_wrong_loses_10_and_clamps_at_zero():
    u = apply_attempt(score=5, recent=[], correct=False, response_ms=3000, hints_used=0)
    assert u.score == 0


def test_promotion_requires_score_and_streak():
    # score crosses 70 but only 3/5 recent correct -> no promotion
    u = apply_attempt(score=65, recent=[True, True, False, True, False],
                      correct=True, response_ms=3000, hints_used=0)
    assert u.score >= 70 and not u.promoted
    # score crosses 70 with 4/5 recent correct -> promotion
    u = apply_attempt(score=65, recent=[True, True, False, True],
                      correct=True, response_ms=3000, hints_used=0)
    assert u.promoted


def test_demotion_below_25():
    u = apply_attempt(score=30, recent=[False, False], correct=False,
                      response_ms=3000, hints_used=0)
    assert u.score < 25 and u.demoted


def test_pick_concept_80_20_split():
    rng = random.Random(42)
    picks = [pick_concept(ADDITION, active="add_within_20", rng=rng) for _ in range(1000)]
    active_share = picks.count("add_within_20") / 1000
    assert 0.74 <= active_share <= 0.86
    assert all(p in ("add_within_10", "add_within_20") for p in picks)


def test_pick_concept_first_concept_has_no_review():
    rng = random.Random(1)
    picks = {pick_concept(ADDITION, active="add_within_10", rng=rng) for _ in range(50)}
    assert picks == {"add_within_10"}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_mastery.py -v`
Expected: FAIL — ImportError

- [ ] **Step 3: Implement mastery.py**

`backend/app/mastery.py`:
```python
import random
from dataclasses import dataclass

GAIN = 8
FAST_BONUS = 2
LOSS = 10
FAST_MS = 8000
PROMOTE_SCORE = 70
PROMOTE_RESET = 40
DEMOTE_SCORE = 25
DEMOTE_RESET = 50
REVIEW_SHARE = 0.2
RECENT_WINDOW = 5


@dataclass(frozen=True)
class MasteryUpdate:
    score: int
    recent: list          # updated last-5 window
    promoted: bool
    demoted: bool


def apply_attempt(score: int, recent: list, correct: bool,
                  response_ms: int, hints_used: int) -> MasteryUpdate:
    recent = (recent + [correct])[-RECENT_WINDOW:]
    if correct:
        gain = GAIN + (FAST_BONUS if response_ms <= FAST_MS else 0)
        gain //= 2 ** hints_used
        score = min(100, score + gain)
    else:
        score = max(0, score - LOSS)

    promoted = score >= PROMOTE_SCORE and recent.count(True) >= 4
    demoted = score < DEMOTE_SCORE
    return MasteryUpdate(score=score, recent=recent, promoted=promoted, demoted=demoted)


def pick_concept(track_concepts: list, active: str, rng: random.Random) -> str:
    """80% active concept, 20% spaced review from earlier concepts in the track."""
    idx = track_concepts.index(active)
    if idx > 0 and rng.random() < REVIEW_SHARE:
        return rng.choice(track_concepts[:idx])
    return active
```

Promotion/demotion *movement* (advancing `TrackState.active_concept_id`, applying
the 40/50 resets, clamping to the quest's `max_concept_order`) happens in the
attempt router (Task 9) where DB context lives — `apply_attempt` stays pure.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && .venv/bin/pytest tests/test_mastery.py -v`
Expected: 8 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/app/mastery.py backend/tests/test_mastery.py
git commit -m "feat: mastery model with promotion hysteresis and 80/20 review mix"
```

---

### Task 6: App factory wiring + boot payload endpoint

**Files:**
- Create: `backend/app/schemas.py`
- Create: `backend/app/routers/__init__.py` (empty)
- Create: `backend/app/routers/profile.py`
- Modify: `backend/app/main.py`
- Create: `backend/tests/conftest.py` (replace placeholder)
- Create: `backend/tests/test_profile_api.py`

- [ ] **Step 1: Write shared test fixture**

`backend/tests/conftest.py`:
```python
import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("GAME_DB", str(tmp_path / "test.db"))
    from app.main import create_app
    with TestClient(create_app()) as c:
        yield c
```

- [ ] **Step 2: Write failing tests**

`backend/tests/test_profile_api.py`:
```python
def test_boot_creates_default_profile(client):
    r = client.get("/api/profile")
    assert r.status_code == 200
    body = r.json()
    assert body["profile"]["name"] == "Hero"
    assert body["profile"]["crystals"] == 0
    assert body["companions"][0]["id"] == "numeri"
    assert body["companions"][0]["stage"] == 1
    # first quest available, rest locked
    states = {q["quest_id"]: q["status"] for q in body["quests"]}
    assert states["q01_welcome"] == "available"
    assert states["q02_harvest"] == "locked"
    assert len(states) == 12
    # default cosmetics owned and equipped
    equipped = [c for c in body["cosmetics"] if c["equipped"]]
    assert {c["item_id"] for c in equipped} == {"outfit_default", "hair_default"}


def test_boot_is_idempotent(client):
    a = client.get("/api/profile").json()
    b = client.get("/api/profile").json()
    assert a["profile"]["id"] == b["profile"]["id"]
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_profile_api.py -v`
Expected: FAIL — 404 (no route)

- [ ] **Step 4: Implement schemas, profile router, and wire main.py**

`backend/app/schemas.py`:
```python
from pydantic import BaseModel


class ProfileOut(BaseModel):
    id: int
    name: str
    crystals: int


class CompanionOut(BaseModel):
    id: str
    name: str
    stage: int


class QuestStateOut(BaseModel):
    quest_id: str
    status: str
    correct_count: int
    zone: int
    npc_name: str
    template: str
    challenge_count: int


class CosmeticOut(BaseModel):
    item_id: str
    slot: str
    label: str
    equipped: bool


class BootPayload(BaseModel):
    profile: ProfileOut
    companions: list[CompanionOut]
    quests: list[QuestStateOut]
    cosmetics: list[CosmeticOut]
    collection: list[str]


class EquipRequest(BaseModel):
    item_id: str


class BuyRequest(BaseModel):
    item_id: str
```

`backend/app/routers/profile.py`:
```python
from fastapi import APIRouter, Request

from app.models import (CollectionEntry, Companion, CompanionState,
                        CosmeticItem, OwnedCosmetic, Profile, Quest, QuestState)
from app.schemas import BootPayload

router = APIRouter(prefix="/api")

DEFAULT_COSMETICS = ["outfit_default", "hair_default"]


def get_or_create_profile(session) -> Profile:
    profile = session.query(Profile).first()
    if profile:
        return profile
    profile = Profile(name="Hero", crystals=0)
    session.add(profile)
    session.flush()
    # quest states: first available, rest locked
    for q in session.query(Quest).order_by(Quest.order).all():
        status = "available" if q.order == 1 else "locked"
        session.add(QuestState(profile_id=profile.id, quest_id=q.id, status=status))
    # default cosmetics equipped
    for item_id in DEFAULT_COSMETICS:
        session.add(OwnedCosmetic(profile_id=profile.id, item_id=item_id, equipped=True))
    # active companions at stage 1
    for comp in session.query(Companion).filter_by(active=True).all():
        session.add(CompanionState(profile_id=profile.id, companion_id=comp.id, stage=1))
    session.commit()
    return profile


@router.get("/profile", response_model=BootPayload)
def boot(request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        companions = [
            {"id": cs.companion_id,
             "name": s.get(Companion, cs.companion_id).name,
             "stage": cs.stage}
            for cs in s.query(CompanionState).filter_by(profile_id=p.id).all()
        ]
        quests = []
        for qs in s.query(QuestState).filter_by(profile_id=p.id).all():
            q = s.get(Quest, qs.quest_id)
            quests.append({"quest_id": q.id, "status": qs.status,
                           "correct_count": qs.correct_count, "zone": q.zone,
                           "npc_name": q.npc_name, "template": q.template,
                           "challenge_count": q.challenge_count})
        cosmetics = []
        for oc in s.query(OwnedCosmetic).filter_by(profile_id=p.id).all():
            item = s.get(CosmeticItem, oc.item_id)
            cosmetics.append({"item_id": item.id, "slot": item.slot,
                              "label": item.label, "equipped": oc.equipped})
        collection = [e.item_key for e in
                      s.query(CollectionEntry).filter_by(profile_id=p.id).all()]
        return {"profile": {"id": p.id, "name": p.name, "crystals": p.crystals},
                "companions": companions, "quests": quests,
                "cosmetics": cosmetics, "collection": collection}
```

Replace `backend/app/main.py`:
```python
from fastapi import FastAPI

from app.db import make_engine, make_session_factory
from app.models import Base
from app.routers import profile
from app.seeds import seed_all


def create_app() -> FastAPI:
    app = FastAPI(title="Crystal Valley")
    engine = make_engine()
    Base.metadata.create_all(engine)
    app.state.session_factory = make_session_factory(engine)
    with app.state.session_factory() as s:
        seed_all(s)  # validates content, fails fast at boot

    app.include_router(profile.router)

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    return app
```

- [ ] **Step 5: Update the smoke test to use the fixture**

`create_app()` now touches the database, so the Task-1 smoke test would create a
stray `game.db`. Replace `backend/tests/test_smoke.py` with:

```python
def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}
```

- [ ] **Step 6: Run all tests**

Run: `cd backend && .venv/bin/pytest -v`
Expected: all PASS (smoke test now also exercises seeding)

- [ ] **Step 7: Commit**

```bash
git add backend/app backend/tests
git commit -m "feat: app factory with boot-time seeding and boot payload endpoint"
```

---

### Task 7: Avatar endpoints (equip + buy)

**Files:**
- Modify: `backend/app/routers/profile.py`
- Create: `backend/tests/test_avatar_api.py`

- [ ] **Step 1: Write failing tests**

`backend/tests/test_avatar_api.py`:
```python
def _crystals(client, amount):
    """Test helper: grant crystals directly via the app's session factory."""
    from app.models import Profile
    Session = client.app.state.session_factory
    with Session() as s:
        p = s.query(Profile).first()
        p.crystals = amount
        s.commit()


def test_equip_owned_item_swaps_slot(client):
    client.get("/api/profile")  # ensure profile exists
    r = client.put("/api/avatar/equip", json={"item_id": "outfit_default"})
    assert r.status_code == 200
    assert r.json()["equipped"]["outfit"] == "outfit_default"


def test_equip_unowned_item_rejected(client):
    client.get("/api/profile")
    r = client.put("/api/avatar/equip", json={"item_id": "outfit_star"})
    assert r.status_code == 400


def test_buy_shop_item_spends_crystals_and_owns(client):
    client.get("/api/profile")
    _crystals(client, 25)
    r = client.post("/api/avatar/buy", json={"item_id": "outfit_star"})
    assert r.status_code == 200
    assert r.json()["crystals"] == 5  # 25 - 20
    r = client.put("/api/avatar/equip", json={"item_id": "outfit_star"})
    assert r.status_code == 200


def test_buy_without_enough_crystals_rejected(client):
    client.get("/api/profile")
    r = client.post("/api/avatar/buy", json={"item_id": "outfit_star"})
    assert r.status_code == 400
    assert "crystals" in r.json()["detail"]


def test_buy_quest_only_item_rejected(client):
    client.get("/api/profile")
    _crystals(client, 100)
    r = client.post("/api/avatar/buy", json={"item_id": "crown_crystal"})
    assert r.status_code == 400
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_avatar_api.py -v`
Expected: FAIL — 404/405

- [ ] **Step 3: Append endpoints to profile router**

Append to `backend/app/routers/profile.py`:
```python
from fastapi import HTTPException

from app.schemas import BuyRequest, EquipRequest


@router.put("/avatar/equip")
def equip(req: EquipRequest, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        owned = s.get(OwnedCosmetic, (p.id, req.item_id))
        if owned is None:
            raise HTTPException(400, f"item not owned: {req.item_id}")
        item = s.get(CosmeticItem, req.item_id)
        # unequip anything else in the same slot
        for oc in s.query(OwnedCosmetic).filter_by(profile_id=p.id, equipped=True).all():
            if s.get(CosmeticItem, oc.item_id).slot == item.slot:
                oc.equipped = False
        owned.equipped = True
        s.commit()
        equipped = {s.get(CosmeticItem, oc.item_id).slot: oc.item_id
                    for oc in s.query(OwnedCosmetic)
                               .filter_by(profile_id=p.id, equipped=True).all()}
        return {"equipped": equipped}


@router.post("/avatar/buy")
def buy(req: BuyRequest, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        item = s.get(CosmeticItem, req.item_id)
        if item is None or item.source != "shop":
            raise HTTPException(400, "item not purchasable")
        if s.get(OwnedCosmetic, (p.id, req.item_id)):
            raise HTTPException(400, "already owned")
        if p.crystals < item.cost:
            raise HTTPException(400, "not enough crystals")
        p.crystals -= item.cost
        s.add(OwnedCosmetic(profile_id=p.id, item_id=item.id, equipped=False))
        s.commit()
        return {"crystals": p.crystals, "owned": item.id}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && .venv/bin/pytest tests/test_avatar_api.py -v`
Expected: 5 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/app/routers/profile.py backend/tests/test_avatar_api.py
git commit -m "feat: avatar equip and shop purchase endpoints"
```

---

### Task 8: Quest lifecycle (accept / complete / unlock / rewards / evolution)

**Files:**
- Create: `backend/app/routers/quests.py`
- Modify: `backend/app/main.py` (mount router)
- Create: `backend/tests/test_quest_api.py`

Evolution rule (deterministic, from spec): Numeri stage 2 (Glow) when ≥2 concepts
have score ≥ 70; stage 3 (Radiant) when ≥4 concepts have score ≥ 70. Stage never
goes down. Checked on quest completion.

- [ ] **Step 1: Write failing tests**

`backend/tests/test_quest_api.py`:
```python
def _force_quest(client, quest_id, status="active", correct=99):
    from app.models import Profile, QuestState
    Session = client.app.state.session_factory
    with Session() as s:
        p = s.query(Profile).first()
        qs = s.get(QuestState, (p.id, quest_id))
        qs.status = status
        qs.correct_count = correct
        s.commit()


def _set_mastery(client, concept_scores: dict):
    from app.models import Mastery, Profile
    Session = client.app.state.session_factory
    with Session() as s:
        p = s.query(Profile).first()
        for cid, score in concept_scores.items():
            s.merge(Mastery(profile_id=p.id, concept_id=cid, score=score,
                            attempts=10, recent=[True] * 5))
        s.commit()


def test_accept_available_quest(client):
    client.get("/api/profile")
    r = client.post("/api/quests/q01_welcome/accept")
    assert r.status_code == 200
    assert r.json()["status"] == "active"


def test_accept_locked_quest_rejected(client):
    client.get("/api/profile")
    r = client.post("/api/quests/q05_bridge/accept")
    assert r.status_code == 400


def test_complete_grants_rewards_and_unlocks_next(client):
    client.get("/api/profile")
    client.post("/api/quests/q01_welcome/accept")
    _force_quest(client, "q01_welcome")
    r = client.post("/api/quests/q01_welcome/complete")
    assert r.status_code == 200
    body = r.json()
    assert body["reward"]["crystals"] == 5
    assert body["unlocked"] == ["q02_harvest"]
    boot = client.get("/api/profile").json()
    assert boot["profile"]["crystals"] == 5
    states = {q["quest_id"]: q["status"] for q in boot["quests"]}
    assert states["q01_welcome"] == "complete"
    assert states["q02_harvest"] == "available"


def test_complete_requires_enough_correct(client):
    client.get("/api/profile")
    client.post("/api/quests/q01_welcome/accept")
    _force_quest(client, "q01_welcome", correct=1)  # needs 3
    r = client.post("/api/quests/q01_welcome/complete")
    assert r.status_code == 400


def test_cosmetic_and_collection_rewards(client):
    client.get("/api/profile")
    for qid in ["q01_welcome", "q02_harvest", "q03_seed_shop", "q04_fence"]:
        _force_quest(client, qid, status="active")
        client.post(f"/api/quests/{qid}/complete")
    boot = client.get("/api/profile").json()
    assert "meadow_page" in boot["collection"]
    assert any(c["item_id"] == "outfit_meadow" for c in boot["cosmetics"])


def test_evolution_on_mastery_milestones(client):
    client.get("/api/profile")
    _set_mastery(client, {"add_within_10": 75, "add_within_20": 80})
    _force_quest(client, "q01_welcome", status="active")
    r = client.post("/api/quests/q01_welcome/complete")
    assert r.json()["companion"]["stage"] == 2  # Glow at 2 concepts >= 70
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_quest_api.py -v`
Expected: FAIL — 404

- [ ] **Step 3: Implement quests router**

`backend/app/routers/quests.py`:
```python
from fastapi import APIRouter, HTTPException, Request

from app.models import (CollectionEntry, CompanionState, Mastery,
                        OwnedCosmetic, Quest, QuestState, utcnow)
from app.routers.profile import get_or_create_profile

router = APIRouter(prefix="/api/quests")

GLOW_AT = 2      # concepts with score >= 70
RADIANT_AT = 4
MASTERED = 70


def _evolution_stage(session, profile_id: int) -> int:
    mastered = (session.query(Mastery)
                .filter(Mastery.profile_id == profile_id, Mastery.score >= MASTERED)
                .count())
    if mastered >= RADIANT_AT:
        return 3
    if mastered >= GLOW_AT:
        return 2
    return 1


@router.post("/{quest_id}/accept")
def accept(quest_id: str, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        qs = s.get(QuestState, (p.id, quest_id))
        if qs is None:
            raise HTTPException(404, "unknown quest")
        if qs.status != "available":
            raise HTTPException(400, f"quest is {qs.status}, not available")
        qs.status = "active"
        s.commit()
        return {"quest_id": quest_id, "status": "active"}


@router.post("/{quest_id}/complete")
def complete(quest_id: str, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        qs = s.get(QuestState, (p.id, quest_id))
        quest = s.get(Quest, quest_id)
        if qs is None or quest is None:
            raise HTTPException(404, "unknown quest")
        if qs.status != "active":
            raise HTTPException(400, f"quest is {qs.status}, not active")
        if qs.correct_count < quest.challenge_count:
            raise HTTPException(
                400, f"need {quest.challenge_count} correct, have {qs.correct_count}")

        qs.status = "complete"
        qs.completed_at = utcnow()
        reward = quest.reward
        p.crystals += reward.get("crystals", 0)
        if reward.get("cosmetic_id"):
            if not s.get(OwnedCosmetic, (p.id, reward["cosmetic_id"])):
                s.add(OwnedCosmetic(profile_id=p.id,
                                    item_id=reward["cosmetic_id"], equipped=False))
        if reward.get("collection_key"):
            if not s.get(CollectionEntry, (p.id, reward["collection_key"])):
                s.add(CollectionEntry(profile_id=p.id,
                                      item_key=reward["collection_key"]))

        # linear unlock: next quest by global order
        unlocked = []
        nxt = (s.query(Quest).filter(Quest.order == quest.order + 1).first())
        if nxt:
            nqs = s.get(QuestState, (p.id, nxt.id))
            if nqs and nqs.status == "locked":
                nqs.status = "available"
                unlocked.append(nxt.id)

        # companion evolution (never downgrades)
        cs = s.get(CompanionState, (p.id, "numeri"))
        new_stage = _evolution_stage(s, p.id)
        evolved = new_stage > cs.stage
        cs.stage = max(cs.stage, new_stage)

        s.commit()
        return {"quest_id": quest_id, "status": "complete", "reward": reward,
                "unlocked": unlocked, "crystals": p.crystals,
                "companion": {"id": "numeri", "stage": cs.stage, "evolved": evolved}}
```

In `backend/app/main.py`, change the import line and add the mount:
```python
from app.routers import profile, quests
# ... inside create_app(), after profile router:
    app.include_router(quests.router)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && .venv/bin/pytest tests/test_quest_api.py -v`
Expected: 6 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/app/routers/quests.py backend/app/main.py backend/tests/test_quest_api.py
git commit -m "feat: quest lifecycle with rewards, linear unlock, and companion evolution"
```

---

### Task 9: Challenge endpoints (next question + attempt)

**Files:**
- Create: `backend/app/routers/challenge.py`
- Modify: `backend/app/main.py` (mount router)
- Create: `backend/tests/test_challenge_api.py`

Presentation by template: BUILD → addition `missing_b`; TRADE/UNLOCK → `result`;
REPAIR → subtraction `result` (for addition-track REPAIR quests use `missing_b`).
Resume: if an unanswered `IssuedQuestion` exists for this profile+quest, return it
(mid-challenge browser refresh restores the same question).

- [ ] **Step 1: Write failing tests**

`backend/tests/test_challenge_api.py`:
```python
import uuid


def _start(client, quest_id="q01_welcome"):
    client.get("/api/profile")
    client.post(f"/api/quests/{quest_id}/accept")


def _attempt(client, question, answer, ms=3000, hints=0):
    return client.post("/api/attempt", json={
        "client_attempt_id": str(uuid.uuid4()),
        "question_id": question["question_id"],
        "answer": answer, "response_ms": ms, "hints_used": hints})


def _solve(question):
    g = question["given"]
    if question["presentation"] == "result":
        return g["a"] + g["b"] if question["op"] == "+" else g["a"] - g["b"]
    # missing_b
    return g["c"] - g["a"] if question["op"] == "+" else g["a"] - g["c"]


def test_next_question_has_no_answer_field(client):
    _start(client)
    r = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"})
    assert r.status_code == 200
    q = r.json()
    assert "answer" not in q
    assert q["presentation"] == "missing_b"  # BUILD template
    assert q["concept_id"] == "add_within_10"


def test_resume_returns_same_question(client):
    _start(client)
    q1 = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    q2 = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    assert q1["question_id"] == q2["question_id"]
    assert q1["given"] == q2["given"]


def test_correct_attempt_updates_progress_and_mastery(client):
    _start(client)
    q = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    r = _attempt(client, q, _solve(q))
    assert r.status_code == 200
    body = r.json()
    assert body["correct"] is True
    assert body["quest_correct_count"] == 1
    assert body["mastery"]["score"] > 40


def test_wrong_attempt_no_progress(client):
    _start(client)
    q = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    r = _attempt(client, q, _solve(q) + 1)
    assert r.json()["correct"] is False
    assert r.json()["quest_correct_count"] == 0


def test_attempt_is_idempotent(client):
    _start(client)
    q = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    payload = {"client_attempt_id": "fixed-id", "question_id": q["question_id"],
               "answer": _solve(q), "response_ms": 3000, "hints_used": 0}
    r1 = client.post("/api/attempt", json=payload)
    r2 = client.post("/api/attempt", json=payload)
    assert r1.json() == r2.json()
    assert r2.json()["quest_correct_count"] == 1  # not double-counted


def test_answered_question_not_reissued(client):
    _start(client)
    q1 = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    _attempt(client, q1, _solve(q1))
    q2 = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    assert q2["question_id"] != q1["question_id"]


def test_promotion_advances_track(client):
    _start(client)
    # answer enough questions correctly to cross promote threshold (40 -> 70+ needs 3 fast corrects)
    for _ in range(5):
        q = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
        body = _attempt(client, q, _solve(q)).json()
    assert body["mastery"]["promoted"] is True or body["mastery"]["score"] >= 70


def test_challenge_on_inactive_quest_rejected(client):
    client.get("/api/profile")
    r = client.get("/api/challenge/next", params={"quest_id": "q05_bridge"})
    assert r.status_code == 400
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_challenge_api.py -v`
Expected: FAIL — 404

- [ ] **Step 3: Implement challenge router**

`backend/app/routers/challenge.py`:
```python
import random

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.mastery import (DEMOTE_RESET, PROMOTE_RESET, apply_attempt,
                         pick_concept)
from app.models import (Attempt, Concept, IssuedQuestion, Mastery, Quest,
                        QuestState, TrackState)
from app.question_engine import client_payload, generate
from app.routers.profile import get_or_create_profile

router = APIRouter(prefix="/api")

_rng = random.Random()


class AttemptIn(BaseModel):
    client_attempt_id: str
    question_id: int
    answer: int
    response_ms: int
    hints_used: int = 0


def _presentation(template: str, track: str) -> str:
    if template == "BUILD":
        return "missing_b"
    if template == "REPAIR" and track == "addition":
        return "missing_b"
    return "result"


def _track_concepts(session, track: str) -> list[str]:
    rows = (session.query(Concept).filter_by(track=track)
            .order_by(Concept.order).all())
    return [c.id for c in rows]


def _get_track_state(session, profile_id: int, track: str) -> TrackState:
    ts = session.get(TrackState, (profile_id, track))
    if ts is None:
        first = _track_concepts(session, track)[0]
        ts = TrackState(profile_id=profile_id, track=track, active_concept_id=first)
        session.add(ts)
        session.flush()
    return ts


def _get_mastery(session, profile_id: int, concept_id: str) -> Mastery:
    m = session.get(Mastery, (profile_id, concept_id))
    if m is None:
        m = Mastery(profile_id=profile_id, concept_id=concept_id,
                    score=40, attempts=0, recent=[])
        session.add(m)
        session.flush()
    return m


@router.get("/challenge/next")
def next_question(quest_id: str, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        qs = s.get(QuestState, (p.id, quest_id))
        quest = s.get(Quest, quest_id)
        if qs is None or quest is None:
            raise HTTPException(404, "unknown quest")
        if qs.status != "active":
            raise HTTPException(400, f"quest is {qs.status}, not active")

        # resume: existing unanswered question for this quest
        pending = (s.query(IssuedQuestion)
                   .filter_by(profile_id=p.id, quest_id=quest_id, answered=False)
                   .first())
        if pending:
            return {"question_id": pending.id, **pending.payload}

        track = _rng.choice(quest.tracks)
        ts = _get_track_state(s, p.id, track)
        concepts = _track_concepts(s, track)
        # clamp active concept to quest's zone cap
        cap = quest.max_concept_order[track]
        capped = concepts[:cap]
        active = ts.active_concept_id if ts.active_concept_id in capped else capped[-1]
        concept_id = pick_concept(capped, active, _rng)

        q = generate(concept_id, _rng, _presentation(quest.template, track))
        payload = client_payload(q)
        issued = IssuedQuestion(profile_id=p.id, quest_id=quest_id,
                                concept_id=concept_id, payload=payload,
                                answer=q.answer)
        s.add(issued)
        s.commit()
        return {"question_id": issued.id, **payload}


@router.post("/attempt")
def attempt(body: AttemptIn, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)

        # idempotency: same client_attempt_id returns stored outcome
        prior = (s.query(Attempt)
                 .filter_by(profile_id=p.id, client_attempt_id=body.client_attempt_id)
                 .first())
        if prior:
            qs = s.get(QuestState, (p.id, prior.quest_id))
            m = s.get(Mastery, (p.id, prior.concept_id))
            return {"correct": prior.correct,
                    "quest_correct_count": qs.correct_count,
                    "mastery": {"concept_id": prior.concept_id, "score": m.score,
                                "promoted": False, "demoted": False}}

        issued = s.get(IssuedQuestion, body.question_id)
        if issued is None or issued.profile_id != p.id:
            raise HTTPException(404, "unknown question")
        if issued.answered:
            raise HTTPException(400, "question already answered")

        correct = body.answer == issued.answer
        issued.answered = True

        m = _get_mastery(s, p.id, issued.concept_id)
        upd = apply_attempt(m.score, list(m.recent), correct,
                            body.response_ms, body.hints_used)
        m.score, m.recent = upd.score, upd.recent
        m.attempts += 1

        concept = s.get(Concept, issued.concept_id)
        ts = _get_track_state(s, p.id, concept.track)
        promoted = demoted = False
        # promotion/demotion only moves the track if this concept is the active one
        if ts.active_concept_id == issued.concept_id:
            concepts = _track_concepts(s, concept.track)
            idx = concepts.index(issued.concept_id)
            if upd.promoted and idx + 1 < len(concepts):
                ts.active_concept_id = concepts[idx + 1]
                nm = _get_mastery(s, p.id, ts.active_concept_id)
                nm.score = max(nm.score, PROMOTE_RESET)
                promoted = True
            elif upd.demoted and idx > 0:
                ts.active_concept_id = concepts[idx - 1]
                dm = _get_mastery(s, p.id, ts.active_concept_id)
                dm.score = max(dm.score, DEMOTE_RESET)
                demoted = True

        qs = s.get(QuestState, (p.id, issued.quest_id))
        if correct:
            qs.correct_count += 1

        s.add(Attempt(client_attempt_id=body.client_attempt_id, profile_id=p.id,
                      concept_id=issued.concept_id, quest_id=issued.quest_id,
                      question=issued.payload, answer_given=body.answer,
                      correct=correct, response_ms=body.response_ms,
                      hints_used=body.hints_used))
        s.commit()
        return {"correct": correct, "quest_correct_count": qs.correct_count,
                "mastery": {"concept_id": issued.concept_id, "score": m.score,
                            "promoted": promoted, "demoted": demoted}}
```

In `backend/app/main.py`, extend the import and mounts:
```python
from app.routers import challenge, profile, quests
# ... inside create_app():
    app.include_router(challenge.router)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && .venv/bin/pytest tests/test_challenge_api.py -v`
Expected: 8 PASS

- [ ] **Step 5: Run the full suite**

Run: `cd backend && .venv/bin/pytest -v`
Expected: all PASS

- [ ] **Step 6: Commit**

```bash
git add backend/app/routers/challenge.py backend/app/main.py backend/tests/test_challenge_api.py
git commit -m "feat: server-authoritative challenge flow with resume and idempotent attempts"
```

---

### Task 10: Scripted hints

**Files:**
- Create: `backend/app/hints.py`
- Create: `backend/app/routers/hint.py`
- Modify: `backend/app/main.py` (mount router)
- Create: `backend/tests/test_hint_api.py`

Hint ladder (spec §3): level 1 nudge, level 2 strategy, level 3 walkthrough.
Levels 1–2 must never contain the numeric answer. In Plan 3 the LLM path is added
*in front of* these scripted hints; they remain the permanent fallback.

- [ ] **Step 1: Write failing tests**

`backend/tests/test_hint_api.py`:
```python
import re


def _start_and_get_question(client):
    client.get("/api/profile")
    client.post("/api/quests/q01_welcome/accept")
    return client.get("/api/challenge/next",
                      params={"quest_id": "q01_welcome"}).json()


def _answer_of(client, question_id):
    from app.models import IssuedQuestion
    Session = client.app.state.session_factory
    with Session() as s:
        return s.get(IssuedQuestion, question_id).answer


def test_hint_levels_return_text(client):
    q = _start_and_get_question(client)
    for level in (1, 2, 3):
        r = client.post("/api/hint", json={"question_id": q["question_id"],
                                           "level": level})
        assert r.status_code == 200
        assert len(r.json()["text"]) > 0


def test_levels_1_and_2_never_contain_answer(client):
    q = _start_and_get_question(client)
    answer = _answer_of(client, q["question_id"])
    for level in (1, 2):
        text = client.post("/api/hint", json={"question_id": q["question_id"],
                                              "level": level}).json()["text"]
        numbers = [int(n) for n in re.findall(r"\d+", text)]
        assert answer not in numbers


def test_level_3_walks_through(client):
    q = _start_and_get_question(client)
    text = client.post("/api/hint", json={"question_id": q["question_id"],
                                          "level": 3}).json()["text"]
    answer = _answer_of(client, q["question_id"])
    assert str(answer) in text


def test_invalid_level_rejected(client):
    q = _start_and_get_question(client)
    r = client.post("/api/hint", json={"question_id": q["question_id"], "level": 4})
    assert r.status_code == 422
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_hint_api.py -v`
Expected: FAIL — 404

- [ ] **Step 3: Implement hints**

`backend/app/hints.py`:
```python
"""Scripted hints. Permanent fallback for the Plan-3 LLM path.

Levels: 1 nudge (no numbers from the problem), 2 strategy (may reference
given numbers, never the answer), 3 walkthrough (states the answer).
"""

from app.models import IssuedQuestion


def scripted_hint(iq: IssuedQuestion, level: int) -> str:
    given = iq.payload["given"]
    op = iq.payload["op"]
    pres = iq.payload["presentation"]

    if level == 1:
        if pres == "missing_b":
            return "Look at what we already have, and what we need in total!"
        if op == "+":
            return "Let's put the two groups together and count them all!"
        return "Some go away — how many are left? Try counting!"

    if level == 2:
        if pres == "missing_b" and op == "+":
            return f"We need {given['c']} and already have {given['a']}. Count up from {given['a']} until you reach {given['c']}!"
        if pres == "missing_b":
            return f"We start with {given['a']} and end with {given['c']}. How many were taken away?"
        if op == "+":
            return f"Start at {given['a']} and count up {given['b']} more!"
        return f"Start at {given['a']} and count back {given['b']}!"

    # level 3: full walkthrough, states the answer
    a = given["a"]
    if pres == "missing_b" and op == "+":
        c = given["c"]
        return f"We have {a} and need {c}. {a} plus {c - a} makes {c} — the answer is {c - a}!"
    if pres == "missing_b":
        c = given["c"]
        return f"We started with {a} and ended with {c}. {a} minus {a - c} is {c} — the answer is {a - c}!"
    b = given["b"]
    if op == "+":
        return f"{a} plus {b}: count up from {a} by {b} and you get {a + b}. The answer is {a + b}!"
    return f"{a} minus {b}: count back from {a} by {b} and you get {a - b}. The answer is {a - b}!"
```

`backend/app/routers/hint.py`:
```python
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.hints import scripted_hint
from app.models import IssuedQuestion

router = APIRouter(prefix="/api")


class HintIn(BaseModel):
    question_id: int
    level: int = Field(ge=1, le=3)


@router.post("/hint")
def hint(body: HintIn, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        iq = s.get(IssuedQuestion, body.question_id)
        if iq is None:
            raise HTTPException(404, "unknown question")
        return {"text": scripted_hint(iq, body.level), "source": "scripted",
                "level": body.level}
```

In `backend/app/main.py`, extend imports and mounts:
```python
from app.routers import challenge, hint, profile, quests
# ... inside create_app():
    app.include_router(hint.router)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && .venv/bin/pytest tests/test_hint_api.py -v`
Expected: 4 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/app/hints.py backend/app/routers/hint.py backend/app/main.py backend/tests/test_hint_api.py
git commit -m "feat: scripted hint ladder with answer-leak protection"
```

---

### Task 11: Run server + LAN smoke check

**Files:**
- Create: `backend/run.sh`

- [ ] **Step 1: Create run script**

`backend/run.sh`:
```bash
#!/usr/bin/env bash
# Serve on all interfaces so the TV browser can reach it over LAN.
cd "$(dirname "$0")"
exec .venv/bin/uvicorn "app.main:create_app" --factory --host 0.0.0.0 --port 8000
```

Run: `chmod +x backend/run.sh`

- [ ] **Step 2: Start and smoke-test the full game flow via curl**

Run: `backend/run.sh` (background), then:
```bash
curl -s localhost:8000/api/health
curl -s localhost:8000/api/profile | head -c 400
curl -s -X POST localhost:8000/api/quests/q01_welcome/accept
Q=$(curl -s "localhost:8000/api/challenge/next?quest_id=q01_welcome")
echo "$Q"
# verify: response has question_id, given, op, presentation — and NO "answer" key
curl -s -X POST localhost:8000/api/hint \
  -H 'content-type: application/json' \
  -d "{\"question_id\": $(echo "$Q" | python3 -c 'import json,sys; print(json.load(sys.stdin)["question_id"])'), \"level\": 1}"
```
Expected: health ok; boot payload JSON; quest active; question JSON without
`answer`; hint text. Stop the server after.

- [ ] **Step 3: Full test suite, final check**

Run: `cd backend && .venv/bin/pytest -v`
Expected: all tests pass (≈ 35 tests).

- [ ] **Step 4: Commit**

```bash
git add backend/run.sh
git commit -m "feat: LAN run script for TV access"
```

---

## What this plan deliberately leaves out (later plans)

- **Plan 2 (frontend):** Vite + React + Phaser scaffold, overworld scene, challenge
  scenes (BUILD/TRADE/REPAIR/UNLOCK skins), input service (gamepad + keyboard),
  number picker UI, avatar/collection screens, localStorage attempt retry queue,
  CORS middleware addition to `create_app()` (one line, added when the frontend
  origin exists).
- **Plan 3 (AI + polish):** LangGraph `hint` graph (OpenRouter, 4s timeout →
  `scripted_hint` fallback), `flavor_batch` graph filling `story_flavor`,
  `/api/pregenerate`, hint-validator (answer-leak check on LLM output), zones 2–3
  map content, Numeri evolution art hooks, music/SFX.

The `story_flavor` table and `hints_used` plumbing already exist after this plan,
so Plan 3 plugs in without schema changes.
