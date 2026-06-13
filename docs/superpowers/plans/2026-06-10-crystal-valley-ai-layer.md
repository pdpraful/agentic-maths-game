# Crystal Valley AI Layer — Implementation Plan (Plan 3 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Numeri's hints and quest flavor come alive via an LLM (OpenRouter), with batch-generated story text cached per quest and live hints that fall back to the Plan-1 scripted hints whenever the model is slow, unreachable, or tries to leak the answer.

**Architecture:** Two small LangGraph graphs behind one provider interface. `flavor_batch` runs ahead of play (or on demand) to fill the `story_flavor` table with NPC intro / success / retry / idle lines per quest. `hint` runs live: it builds a child-tuned prompt from the question + the player's recent attempts + mastery, calls the model, runs the result through a **validator** (length, tone, and — critically — an answer-leak check on levels 1–2), and returns it; any failure path returns the existing `scripted_hint`. The model is reached through a thin `LLMClient` so OpenRouter is swappable.

**Testing philosophy (revised per user direction):** Real models do NOT behave like a fixed mock — every model phrases, leaks, and JSON-formats differently. So:
- `FakeLLM` is used ONLY to test *our own code* deterministically: the validator regex, the JSON parser, graph wiring, and the forced timeout/error → fallback paths. These make no claim about model behavior.
- A **required live test tier** (`@pytest.mark.live`) hits OpenRouter for real and validates the model-dependent claims that actually matter: across the configured model(s), L1/L2 hints returned by the *endpoint* never contain the answer (validator + fallback must hold no matter what the model says), flavor generation either yields valid 4-field JSON or cleanly falls back, and hint text is non-empty and within length. Live tests loop several iterations to surface nondeterminism. They read `OPENROUTER_API_KEY` from `backend/.env` and parametrize over `CV_LIVE_MODELS` (default `deepseek/deepseek-v4-flash`); if no key is present they FAIL loudly (not silently skip) so the validation is never quietly bypassed.

**Tech Stack:** Python, LangGraph, OpenRouter (OpenAI-compatible HTTP), httpx, Pydantic, pytest. Builds on Plan 1 `backend/`.

**Spec:** `docs/superpowers/specs/2026-06-10-crystal-valley-math-game-design.md` §5
**Depends on:** Plan 1 backend. The `/api/hint` endpoint and `story_flavor` / `hints_used` schema already exist; this plan upgrades the hint source and adds `/api/pregenerate`.

**⚠️ Git note:** User chose NO GIT. **Skip every "Commit" step.** Do not run git.

**⚠️ Secrets:** The OpenRouter API key lives in `backend/.env` as `OPENROUTER_API_KEY` and is read via env var only. Never hardcode it, never log it, never commit it. Add `.env` to a `.gitignore` if git is ever enabled.

---

## File Structure

```
backend/app/ai/
├── __init__.py
├── llm_client.py        # OpenRouter HTTP client + an injectable Protocol + a FakeLLM for tests
├── config.py            # model ids, timeouts, key loading from env
├── prompts.py           # system + user prompt builders (hint, flavor)
├── validator.py         # hint output guardrails incl. answer-leak check
├── hint_graph.py        # LangGraph: build prompt → call → validate → (ok | fallback)
└── flavor_graph.py      # LangGraph: per-quest batch flavor generation → JSON-validated
backend/app/routers/
├── hint.py              # MODIFIED: try LLM graph, fall back to scripted
└── pregenerate.py       # NEW: POST /api/pregenerate → fills story_flavor
backend/tests/
├── test_llm_client.py
├── test_validator.py
├── test_hint_graph.py
├── test_flavor_graph.py
├── test_hint_api_llm.py
└── test_pregenerate_api.py
```

**Responsibility split:** `llm_client.py` is the only file that does HTTP. `validator.py` is pure and is the safety net. The graphs are orchestration only — they compose client + prompts + validator and decide ok-vs-fallback. The routers translate HTTP ↔ graphs. Every layer degrades to the scripted path on any failure, so the game never blocks on the model.

---

### Task 1: LLM client + config + FakeLLM

**Files:**
- Create: `backend/app/ai/__init__.py` (empty)
- Create: `backend/app/ai/config.py`
- Create: `backend/app/ai/llm_client.py`
- Create: `backend/tests/test_llm_client.py`
- Create/append: `backend/requirements.txt` (add `httpx` already present from Plan 1; add `langgraph`)

- [ ] **Step 1: Add dependency**

Append to `backend/requirements.txt`:
```
langgraph==0.2.*
pytest-asyncio==0.24.*
python-dotenv==1.*
```
Run: `cd backend && .venv/bin/pip install -r requirements.txt`
Expected: all install. If a pinned minor is unavailable, report BLOCKED with the resolver error — do not silently change a major version.

Add to `backend/pytest.ini` (so async tests run and the live tier is selectable):
```ini
[pytest]
pythonpath = .
testpaths = tests
asyncio_mode = auto
markers =
    live: hits the real OpenRouter API (needs OPENROUTER_API_KEY)
```

- [ ] **Step 2: Write failing tests**

`backend/tests/test_llm_client.py`:
```python
import pytest
from app.ai.llm_client import FakeLLM, LLMTimeout, OpenRouterClient


@pytest.mark.asyncio
async def test_fake_llm_returns_scripted_reply():
    llm = FakeLLM(reply="count up from what you have")
    out = await llm.complete(system="s", user="u", max_tokens=50)
    assert out == "count up from what you have"


@pytest.mark.asyncio
async def test_fake_llm_can_simulate_timeout():
    llm = FakeLLM(raise_timeout=True)
    with pytest.raises(LLMTimeout):
        await llm.complete(system="s", user="u", max_tokens=50)


@pytest.mark.asyncio
async def test_openrouter_client_posts_chat_completion(monkeypatch):
    captured = {}

    class FakeResponse:
        status_code = 200
        def json(self):
            return {"choices": [{"message": {"content": "hi there"}}]}
        def raise_for_status(self): ...

    class FakeAsyncClient:
        def __init__(self, *a, **k): ...
        async def __aenter__(self): return self
        async def __aexit__(self, *a): ...
        async def post(self, url, json, headers):
            captured["url"] = url
            captured["json"] = json
            captured["headers"] = headers
            return FakeResponse()

    monkeypatch.setattr("app.ai.llm_client.httpx.AsyncClient", FakeAsyncClient)
    client = OpenRouterClient(api_key="sk-test", model="x/y", timeout_s=4)
    out = await client.complete(system="S", user="U", max_tokens=40)
    assert out == "hi there"
    assert captured["json"]["model"] == "x/y"
    assert captured["headers"]["Authorization"] == "Bearer sk-test"
    # never log the key — sanity that it's only in the header
```

(Install `pytest-asyncio`: add `pytest-asyncio==0.24.*` to requirements and `asyncio_mode = auto` under `[pytest]` in `pytest.ini`.)

- [ ] **Step 3: Run → expect FAIL**

- [ ] **Step 4: Implement config + client**

`backend/app/ai/config.py`:
```python
import os
from pathlib import Path

# Load backend/.env so OPENROUTER_API_KEY (and model overrides) are available to
# both the app and the live test tier. python-dotenv only sets vars that aren't
# already in the environment, so an exported shell var still wins.
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
except ImportError:
    pass


def api_key() -> str | None:
    return os.environ.get("OPENROUTER_API_KEY")


# Per-task model choice (spec §5). Default to the user-chosen model; override via env.
HINT_MODEL = os.environ.get("CV_HINT_MODEL", "deepseek/deepseek-v4-flash")
FLAVOR_MODEL = os.environ.get("CV_FLAVOR_MODEL", "deepseek/deepseek-v4-flash")
HINT_TIMEOUT_S = float(os.environ.get("CV_HINT_TIMEOUT_S", "8"))
FLAVOR_TIMEOUT_S = float(os.environ.get("CV_FLAVOR_TIMEOUT_S", "30"))
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

# Models the live test tier validates against (comma-separated OpenRouter ids).
LIVE_MODELS = [m.strip() for m in
               os.environ.get("CV_LIVE_MODELS", "deepseek/deepseek-v4-flash").split(",")
               if m.strip()]
```

Add `python-dotenv==1.*` to `backend/requirements.txt` in Task 1 Step 1.

`backend/app/ai/llm_client.py`:
```python
from typing import Protocol

import httpx

from app.ai.config import OPENROUTER_URL


class LLMTimeout(Exception):
    pass


class LLMError(Exception):
    pass


class LLMClient(Protocol):
    async def complete(self, *, system: str, user: str, max_tokens: int) -> str: ...


class OpenRouterClient:
    def __init__(self, api_key: str, model: str, timeout_s: float):
        self._key = api_key
        self._model = model
        self._timeout = timeout_s

    async def complete(self, *, system: str, user: str, max_tokens: int) -> str:
        headers = {"Authorization": f"Bearer {self._key}",
                   "Content-Type": "application/json"}
        payload = {
            "model": self._model,
            "max_tokens": max_tokens,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
        }
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as c:
                resp = await c.post(OPENROUTER_URL, json=payload, headers=headers)
        except httpx.TimeoutException as e:
            raise LLMTimeout(str(e)) from e
        except httpx.HTTPError as e:
            raise LLMError(str(e)) from e
        if resp.status_code != 200:
            raise LLMError(f"status {resp.status_code}")
        data = resp.json()
        return data["choices"][0]["message"]["content"].strip()


class FakeLLM:
    """Test double. Never touches the network."""
    def __init__(self, reply: str = "", raise_timeout: bool = False, raise_error: bool = False):
        self.reply = reply
        self.raise_timeout = raise_timeout
        self.raise_error = raise_error
        self.calls: list[dict] = []

    async def complete(self, *, system: str, user: str, max_tokens: int) -> str:
        self.calls.append({"system": system, "user": user, "max_tokens": max_tokens})
        if self.raise_timeout:
            raise LLMTimeout("fake timeout")
        if self.raise_error:
            raise LLMError("fake error")
        return self.reply
```

- [ ] **Step 5: Run → expect 3 PASS, full suite no regression**

No commit.

---

### Task 2: Hint validator (the safety net)

**Files:**
- Create: `backend/app/ai/validator.py`
- Create: `backend/tests/test_validator.py`

The validator is pure and the single most important file for trust: it must reject any level-1/2 hint that contains the numeric answer, anything too long, or empty output. If it rejects, the caller uses the scripted hint.

- [ ] **Step 1: Write failing tests**

`backend/tests/test_validator.py`:
```python
from app.ai.validator import validate_hint


def test_rejects_answer_leak_at_low_levels():
    ok, reason = validate_hint("You need 5 more!", level=1, answer=5)
    assert not ok and "answer" in reason


def test_allows_answer_at_level_3():
    ok, _ = validate_hint("Count up to get 5 — the answer is 5!", level=3, answer=5)
    assert ok


def test_rejects_empty():
    ok, reason = validate_hint("   ", level=1, answer=5)
    assert not ok and "empty" in reason


def test_rejects_too_long():
    ok, reason = validate_hint("word " * 80, level=2, answer=5)
    assert not ok and "long" in reason


def test_accepts_clean_low_level_hint():
    ok, _ = validate_hint("Count up from what you already have!", level=2, answer=5)
    assert ok


def test_answer_leak_check_is_whole_number_not_substring():
    # answer 5 must not trip on "15" or "50"
    ok, _ = validate_hint("Try counting near 15 or 50.", level=1, answer=5)
    assert ok
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Implement**

`backend/app/ai/validator.py`:
```python
import re

MAX_WORDS = 40


def validate_hint(text: str, level: int, answer: int) -> tuple[bool, str]:
    """Return (ok, reason). Caller falls back to scripted hint when not ok."""
    if not text or not text.strip():
        return False, "empty"
    if len(text.split()) > MAX_WORDS:
        return False, "too long"
    if level < 3:
        # whole-number match only: \b5\b matches "5" but not "15"/"50"
        if re.search(rf"\b{re.escape(str(answer))}\b", text):
            return False, "leaks answer"
    return True, "ok"
```

- [ ] **Step 4: Run → expect 6 PASS**

No commit.

---

### Task 3: Prompt builders

**Files:**
- Create: `backend/app/ai/prompts.py`
- Create: `backend/tests/test_prompts.py`

- [ ] **Step 1: Write failing tests**

`backend/tests/test_prompts.py`:
```python
from app.ai.prompts import hint_system, hint_user, flavor_system, flavor_user


def test_hint_system_sets_child_guardrails():
    s = hint_system()
    low = s.lower()
    assert "8" in s or "eight" in low
    assert "sentence" in low  # length guidance
    assert "answer" in low    # don't-reveal guidance


def test_hint_user_includes_question_but_not_answer():
    given = {"a": 9, "c": 10}
    u = hint_user(op="+", presentation="missing_b", given=given, level=1, answer=1)
    assert "9" in u and "10" in u
    assert "level 1" in u.lower()
    # the answer (1) should not be handed to the model at low levels
    assert "answer is 1" not in u.lower()


def test_hint_user_level3_may_state_answer():
    u = hint_user(op="+", presentation="missing_b", given={"a": 9, "c": 10}, level=3, answer=1)
    assert "1" in u


def test_flavor_user_asks_for_json_fields():
    u = flavor_user(npc_name="Granny Fig", template="BUILD", zone=1)
    low = u.lower()
    for field in ("intro", "success", "retry", "idle"):
        assert field in low
    assert "granny fig" in low
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Implement**

`backend/app/ai/prompts.py`:
```python
def hint_system() -> str:
    return (
        "You are Numeri, a friendly math companion for an 8-year-old child. "
        "Encourage warmly. Reply in at most 2 short sentences. "
        "Never reveal the final answer unless explicitly told it is the last-resort level. "
        "Use simple words a young child knows."
    )


def hint_user(*, op: str, presentation: str, given: dict, level: int, answer: int) -> str:
    parts = [f"The problem uses {op}."]
    if presentation == "missing_b":
        parts.append(f"We already have {given.get('a')} and need {given.get('c')} in total.")
    else:
        parts.append(f"The numbers are {given.get('a')} and {given.get('b')}.")
    parts.append(f"This is hint level {level} of 3.")
    if level == 1:
        parts.append("Give a gentle nudge with NO numbers and do not state the answer.")
    elif level == 2:
        parts.append("Give a counting strategy. Do NOT state the answer.")
    else:
        parts.append(f"Walk through it step by step. You MAY state that the answer is {answer}.")
    return " ".join(parts)


def flavor_system() -> str:
    return (
        "You write short, playful quest text for a children's math adventure game. "
        "Keep each line to one cheerful sentence suitable for an 8-year-old. "
        "Return ONLY valid JSON."
    )


def flavor_user(*, npc_name: str, template: str, zone: int) -> str:
    return (
        f"NPC name: {npc_name}. Challenge type: {template}. Zone: {zone}. "
        "Return a JSON object with exactly these string fields: "
        '"intro" (the NPC greeting the hero and asking for help), '
        '"success" (cheering when a problem is solved), '
        '"retry" (kind encouragement after a wrong answer), '
        '"idle" (a fun one-liner the NPC says while waiting). '
        "No markdown, no extra keys."
    )
```

- [ ] **Step 4: Run → expect 4 PASS**

No commit.

---

### Task 4: Hint graph (build → call → validate → fallback)

**Files:**
- Create: `backend/app/ai/hint_graph.py`
- Create: `backend/tests/test_hint_graph.py`

LangGraph state machine, but kept minimal: it composes prompt + client + validator. On timeout/error/validation-fail it returns the provided scripted fallback with `source="scripted"`; on success `source="llm"`.

- [ ] **Step 1: Write failing tests**

`backend/tests/test_hint_graph.py`:
```python
import pytest
from app.ai.hint_graph import run_hint
from app.ai.llm_client import FakeLLM


QUESTION = {"op": "+", "presentation": "missing_b", "given": {"a": 9, "c": 10}}


@pytest.mark.asyncio
async def test_llm_hint_used_when_clean():
    llm = FakeLLM(reply="Count up from what you have until you reach the goal!")
    out = await run_hint(llm, question=QUESTION, level=2, answer=1, scripted="SCRIPTED")
    assert out["source"] == "llm"
    assert "count up" in out["text"].lower()


@pytest.mark.asyncio
async def test_fallback_on_timeout():
    llm = FakeLLM(raise_timeout=True)
    out = await run_hint(llm, question=QUESTION, level=1, answer=1, scripted="SCRIPTED")
    assert out == {"text": "SCRIPTED", "source": "scripted", "level": 1}


@pytest.mark.asyncio
async def test_fallback_on_answer_leak():
    # model leaks the answer (1) at level 1 -> validator rejects -> scripted
    llm = FakeLLM(reply="You need 1 more!")
    out = await run_hint(llm, question=QUESTION, level=1, answer=1, scripted="SCRIPTED")
    assert out["source"] == "scripted"


@pytest.mark.asyncio
async def test_fallback_on_error():
    llm = FakeLLM(raise_error=True)
    out = await run_hint(llm, question=QUESTION, level=2, answer=1, scripted="SCRIPTED")
    assert out["source"] == "scripted"
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Implement**

`backend/app/ai/hint_graph.py`:
```python
from typing import TypedDict

from langgraph.graph import END, StateGraph

from app.ai.config import HINT_MODEL
from app.ai.llm_client import LLMClient, LLMError, LLMTimeout
from app.ai.prompts import hint_system, hint_user
from app.ai.validator import validate_hint


class HintState(TypedDict, total=False):
    question: dict
    level: int
    answer: int
    scripted: str
    text: str
    source: str


def _build_graph(llm: LLMClient):
    async def call(state: HintState) -> HintState:
        q = state["question"]
        try:
            reply = await llm.complete(
                system=hint_system(),
                user=hint_user(op=q["op"], presentation=q["presentation"],
                               given=q["given"], level=state["level"], answer=state["answer"]),
                max_tokens=80,
            )
        except (LLMTimeout, LLMError):
            return {**state, "text": state["scripted"], "source": "scripted"}
        ok, _ = validate_hint(reply, level=state["level"], answer=state["answer"])
        if not ok:
            return {**state, "text": state["scripted"], "source": "scripted"}
        return {**state, "text": reply, "source": "llm"}

    g = StateGraph(HintState)
    g.add_node("call", call)
    g.set_entry_point("call")
    g.add_edge("call", END)
    return g.compile()


async def run_hint(llm: LLMClient, *, question: dict, level: int, answer: int, scripted: str) -> dict:
    graph = _build_graph(llm)
    out = await graph.ainvoke(
        {"question": question, "level": level, "answer": answer, "scripted": scripted}
    )
    return {"text": out["text"], "source": out["source"], "level": level}
```

(If the LangGraph single-node ceremony feels heavier than the value, the implementer MAY implement `run_hint` as a plain async function with the same signature and tests, and note it. The graph form is here to match spec §5 and to give Plan-future multi-step hints a home.)

- [ ] **Step 4: Run → expect 4 PASS**

No commit.

---

### Task 5: Wire LLM hints into the hint endpoint

**Files:**
- Modify: `backend/app/routers/hint.py`
- Create: `backend/tests/test_hint_api_llm.py`

The endpoint keeps its contract. It now: looks up the issued question (with profile scoping from Plan 1), builds the scripted hint as the fallback, and — if an LLM client is configured — runs `run_hint`. Tests inject a FakeLLM via `app.state`.

- [ ] **Step 1: Write failing tests**

`backend/tests/test_hint_api_llm.py`:
```python
import re


def _question(client):
    client.get("/api/profile")
    client.post("/api/quests/q01_welcome/accept")
    return client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()


def _install_fake_llm(client, **kwargs):
    from app.ai.llm_client import FakeLLM
    client.app.state.llm = FakeLLM(**kwargs)


def test_llm_hint_used_when_available_and_clean(client):
    _install_fake_llm(client, reply="Count up from what you already have, one step at a time!")
    q = _question(client)
    r = client.post("/api/hint", json={"question_id": q["question_id"], "level": 2})
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "llm"
    assert len(body["text"]) > 0


def test_falls_back_to_scripted_on_timeout(client):
    _install_fake_llm(client, raise_timeout=True)
    q = _question(client)
    r = client.post("/api/hint", json={"question_id": q["question_id"], "level": 1})
    assert r.json()["source"] == "scripted"


def test_no_llm_configured_uses_scripted(client):
    # default app has no llm on state
    if hasattr(client.app.state, "llm"):
        delattr(client.app.state, "llm")
    q = _question(client)
    r = client.post("/api/hint", json={"question_id": q["question_id"], "level": 1})
    assert r.json()["source"] == "scripted"


def test_llm_hint_never_leaks_answer_at_low_levels(client):
    from app.models import IssuedQuestion
    q = _question(client)
    with client.app.state.session_factory() as s:
        answer = s.get(IssuedQuestion, q["question_id"]).answer
    _install_fake_llm(client, reply=f"You need {answer} more!")  # tries to leak
    r = client.post("/api/hint", json={"question_id": q["question_id"], "level": 1})
    body = r.json()
    assert body["source"] == "scripted"  # validator rejected the leak
    numbers = [int(n) for n in re.findall(r"\d+", body["text"])]
    assert answer not in numbers
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Modify the hint router**

Replace `backend/app/routers/hint.py` with:
```python
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.ai.hint_graph import run_hint
from app.hints import scripted_hint
from app.models import IssuedQuestion
from app.routers.profile import get_or_create_profile

router = APIRouter(prefix="/api")


class HintIn(BaseModel):
    question_id: int
    level: int = Field(ge=1, le=3)


@router.post("/hint")
async def hint(body: HintIn, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        iq = s.get(IssuedQuestion, body.question_id)
        if iq is None or iq.profile_id != p.id:
            raise HTTPException(404, "unknown question")
        scripted = scripted_hint(iq, body.level)
        question = {"op": iq.payload["op"], "presentation": iq.payload["presentation"],
                    "given": iq.payload["given"]}
        answer = iq.answer

    llm = getattr(request.app.state, "llm", None)
    if llm is None:
        return {"text": scripted, "source": "scripted", "level": body.level}
    return await run_hint(llm, question=question, level=body.level,
                          answer=answer, scripted=scripted)
```

Note: the handler is now `async`. The DB read happens inside the sync `with Session()` block first (so the session closes before the await), then the LLM call runs outside the session — avoids holding a SQLite connection across the network call.

- [ ] **Step 4: Optionally wire a real client at startup**

In `backend/app/main.py`, after building `app.state`, attach a real client only if a key exists:
```python
from app.ai.config import HINT_MODEL, HINT_TIMEOUT_S, api_key
from app.ai.llm_client import OpenRouterClient

# ... inside create_app(), after session_factory + seeding:
    key = api_key()
    if key:
        app.state.llm = OpenRouterClient(api_key=key, model=HINT_MODEL, timeout_s=HINT_TIMEOUT_S)
```
With no key set, `app.state.llm` is absent and the endpoint serves scripted hints — so the game runs offline/keyless exactly as in Plan 1.

- [ ] **Step 5: Run → expect 4 PASS, full suite green**

No commit.

---

### Task 6: Flavor graph (batch quest text → JSON)

**Files:**
- Create: `backend/app/ai/flavor_graph.py`
- Create: `backend/tests/test_flavor_graph.py`

Generates one flavor record per quest. Parses the model's JSON; on any failure returns a scripted default so a quest always has usable text.

- [ ] **Step 1: Write failing tests**

`backend/tests/test_flavor_graph.py`:
```python
import json

import pytest
from app.ai.flavor_graph import run_flavor, DEFAULT_FLAVOR
from app.ai.llm_client import FakeLLM


@pytest.mark.asyncio
async def test_parses_valid_json_reply():
    reply = json.dumps({"intro": "Hi!", "success": "Yay!", "retry": "Try again!", "idle": "La la la"})
    llm = FakeLLM(reply=reply)
    out = await run_flavor(llm, npc_name="Granny Fig", template="BUILD", zone=1)
    assert out["source"] == "llm"
    assert out["payload"]["intro"] == "Hi!"
    assert set(out["payload"]) == {"intro", "success", "retry", "idle"}


@pytest.mark.asyncio
async def test_default_on_bad_json():
    llm = FakeLLM(reply="not json at all")
    out = await run_flavor(llm, npc_name="Tomo", template="TRADE", zone=1)
    assert out["source"] == "scripted"
    assert set(out["payload"]) == {"intro", "success", "retry", "idle"}


@pytest.mark.asyncio
async def test_default_on_missing_fields():
    llm = FakeLLM(reply='{"intro": "hi"}')  # missing keys
    out = await run_flavor(llm, npc_name="Tomo", template="TRADE", zone=1)
    assert out["source"] == "scripted"


@pytest.mark.asyncio
async def test_default_on_timeout():
    llm = FakeLLM(raise_timeout=True)
    out = await run_flavor(llm, npc_name="Otto", template="REPAIR", zone=1)
    assert out["source"] == "scripted"
    assert out["payload"] == DEFAULT_FLAVOR
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Implement**

`backend/app/ai/flavor_graph.py`:
```python
import json
import re

from app.ai.llm_client import LLMClient, LLMError, LLMTimeout
from app.ai.prompts import flavor_system, flavor_user

REQUIRED = {"intro", "success", "retry", "idle"}

DEFAULT_FLAVOR = {
    "intro": "Hello, hero! Can you help me with a little math?",
    "success": "Wonderful! You did it!",
    "retry": "Almost — let's try once more, you've got this!",
    "idle": "Hmm, let me think about these numbers...",
}


def _parse(reply: str) -> dict | None:
    # Real models often wrap JSON in ```json fences or add a sentence before/after.
    # Strip fences, then fall back to extracting the first {...} block.
    text = reply.strip()
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\s*", "", text)
        text = re.sub(r"\s*```$", "", text).strip()
    candidates = [text]
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if m:
        candidates.append(m.group(0))
    for cand in candidates:
        try:
            data = json.loads(cand)
        except (json.JSONDecodeError, TypeError):
            continue
        if not isinstance(data, dict) or not REQUIRED.issubset(data):
            continue
        if not all(isinstance(data[k], str) and data[k].strip() for k in REQUIRED):
            continue
        return {k: data[k] for k in REQUIRED}
    return None


async def run_flavor(llm: LLMClient, *, npc_name: str, template: str, zone: int) -> dict:
    try:
        reply = await llm.complete(
            system=flavor_system(),
            user=flavor_user(npc_name=npc_name, template=template, zone=zone),
            max_tokens=300,
        )
    except (LLMTimeout, LLMError):
        return {"payload": dict(DEFAULT_FLAVOR), "source": "scripted"}
    parsed = _parse(reply)
    if parsed is None:
        return {"payload": dict(DEFAULT_FLAVOR), "source": "scripted"}
    return {"payload": parsed, "source": "llm"}
```

- [ ] **Step 4: Run → expect 4 PASS**

No commit.

---

### Task 7: `/api/pregenerate` endpoint + story_flavor caching

**Files:**
- Create: `backend/app/routers/pregenerate.py`
- Modify: `backend/app/main.py` (mount router)
- Modify: `backend/app/routers/profile.py` (include cached flavor in boot payload — optional field)
- Create: `backend/tests/test_pregenerate_api.py`

Pre-generates flavor for all quests (or a given list), writing to `story_flavor`. Idempotent: a quest that already has cached flavor is skipped unless `force=true`. Uses the same injected LLM; with no LLM configured it writes the scripted defaults (so the game still gets nicer-than-nothing text and the cache is warm).

- [ ] **Step 1: Write failing tests**

`backend/tests/test_pregenerate_api.py`:
```python
import json


def _install_fake_llm(client, reply):
    from app.ai.llm_client import FakeLLM
    client.app.state.llm = FakeLLM(reply=reply)


GOOD = json.dumps({"intro": "Hi!", "success": "Yay!", "retry": "Again!", "idle": "Hum."})


def test_pregenerate_fills_all_quests(client):
    client.get("/api/profile")
    _install_fake_llm(client, GOOD)
    r = client.post("/api/pregenerate", json={})
    assert r.status_code == 200
    assert r.json()["generated"] == 12
    # second call is idempotent: nothing regenerated
    r2 = client.post("/api/pregenerate", json={})
    assert r2.json()["generated"] == 0
    assert r2.json()["skipped"] == 12


def test_pregenerate_force_regenerates(client):
    client.get("/api/profile")
    _install_fake_llm(client, GOOD)
    client.post("/api/pregenerate", json={})
    r = client.post("/api/pregenerate", json={"force": True})
    assert r.json()["generated"] == 12


def test_pregenerate_specific_quests(client):
    client.get("/api/profile")
    _install_fake_llm(client, GOOD)
    r = client.post("/api/pregenerate", json={"quest_ids": ["q01_welcome", "q02_harvest"]})
    assert r.json()["generated"] == 2


def test_pregenerate_without_llm_writes_defaults(client):
    client.get("/api/profile")
    if hasattr(client.app.state, "llm"):
        delattr(client.app.state, "llm")
    r = client.post("/api/pregenerate", json={"quest_ids": ["q01_welcome"]})
    assert r.json()["generated"] == 1
    from app.models import StoryFlavor
    with client.app.state.session_factory() as s:
        sf = s.get(StoryFlavor, "q01_welcome")
        assert sf is not None
        assert set(sf.payload) == {"intro", "success", "retry", "idle"}
        assert sf.model == "scripted"
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Implement**

`backend/app/routers/pregenerate.py`:
```python
from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.ai.config import FLAVOR_MODEL
from app.ai.flavor_graph import DEFAULT_FLAVOR, run_flavor
from app.models import Quest, StoryFlavor

router = APIRouter(prefix="/api")


class PregenIn(BaseModel):
    quest_ids: list[str] | None = None
    force: bool = False


@router.post("/pregenerate")
async def pregenerate(body: PregenIn, request: Request):
    Session = request.app.state.session_factory
    llm = getattr(request.app.state, "llm", None)

    with Session() as s:
        q = s.query(Quest)
        if body.quest_ids:
            q = q.filter(Quest.id.in_(body.quest_ids))
        quests = q.order_by(Quest.order).all()
        targets = [(qt.id, qt.npc_name, qt.template, qt.zone) for qt in quests]
        existing = {sf.quest_id for sf in s.query(StoryFlavor).all()}

    generated = 0
    skipped = 0
    for quest_id, npc_name, template, zone in targets:
        if quest_id in existing and not body.force:
            skipped += 1
            continue
        if llm is None:
            payload, model = dict(DEFAULT_FLAVOR), "scripted"
        else:
            out = await run_flavor(llm, npc_name=npc_name, template=template, zone=zone)
            payload = out["payload"]
            model = FLAVOR_MODEL if out["source"] == "llm" else "scripted"
        with Session() as s:
            s.merge(StoryFlavor(quest_id=quest_id, payload=payload, model=model))
            s.commit()
        generated += 1

    return {"generated": generated, "skipped": skipped}
```

In `backend/app/main.py`: import and mount `pregenerate.router`.

- [ ] **Step 4: Add cached flavor to the boot payload (optional field)**

In `backend/app/routers/profile.py`, extend the boot response with a `flavor` map so the frontend can show NPC text without an extra call. Add to `BootPayload` schema: `flavor: dict[str, dict] = {}`. In `boot()`, after building quests:
```python
        from app.models import StoryFlavor
        flavor = {sf.quest_id: sf.payload
                  for sf in s.query(StoryFlavor).filter_by().all()}
        # ... add "flavor": flavor to the returned dict
```
Add a test in `test_profile_api.py` (or extend an existing one) asserting boot payload contains a `flavor` key (empty dict before any pregenerate).

- [ ] **Step 5: Run → expect pregenerate tests PASS, full suite green**

No commit.

---

### Task 8: Mocked end-to-end wiring test

**Files:**
- Create: `backend/tests/test_ai_end_to_end.py`

This test validates *our wiring* (pregenerate → store → boot → hint) deterministically with `FakeLLM`. It does NOT claim anything about real model behavior — that is Task 9.

- [ ] **Step 1: Mocked end-to-end test**

`backend/tests/test_ai_end_to_end.py`:
```python
import json


def test_full_ai_flow_with_fake_llm(client):
    from app.ai.llm_client import FakeLLM
    client.app.state.llm = FakeLLM(reply=json.dumps(
        {"intro": "Help me!", "success": "Hooray!", "retry": "So close!", "idle": "Tum te tum."}))
    client.get("/api/profile")

    r = client.post("/api/pregenerate", json={"quest_ids": ["q01_welcome"]})
    assert r.json()["generated"] == 1

    boot = client.get("/api/profile").json()
    assert boot["flavor"]["q01_welcome"]["intro"] == "Help me!"

    client.app.state.llm = FakeLLM(reply="Count up from what you have, one step at a time!")
    client.post("/api/quests/q01_welcome/accept")
    q = client.get("/api/challenge/next", params={"quest_id": "q01_welcome"}).json()
    h = client.post("/api/hint", json={"question_id": q["question_id"], "level": 2})
    assert h.json()["source"] == "llm"
```

- [ ] **Step 2: Run → expect PASS, then the FULL non-live suite**

Run: `cd backend && .venv/bin/pytest -q -m "not live"`
Expected: all green.

No commit.

---

### Task 9: LIVE LLM validation tier (REQUIRED — real OpenRouter calls)

**Why:** Mocks lie. Real models phrase, leak, and JSON-format unpredictably and differ model-to-model. This tier proves the system's safety guarantees hold against the *actual* model(s) the game will use. It is required, not optional.

**Pre-req (human):** `OPENROUTER_API_KEY` must be in `backend/.env`. The implementer must NOT print, echo, or commit the key. If the key is missing these tests FAIL (loudly) — they must never be silently skipped.

**Files:**
- Create: `backend/tests/conftest_live.py` (live fixtures) — or add fixtures to existing `conftest.py`
- Create: `backend/tests/test_live_llm.py`

- [ ] **Step 1: Confirm the key is present without revealing it**

Run: `cd backend && .venv/bin/python -c "from app.ai.config import api_key; print('KEY_PRESENT' if api_key() else 'MISSING')"`
Expected: `KEY_PRESENT`. If `MISSING`, STOP and ask the user to add it to `backend/.env`.

- [ ] **Step 2: Write live tests**

`backend/tests/test_live_llm.py`:
```python
import re

import pytest

from app.ai.config import HINT_TIMEOUT_S, LIVE_MODELS, api_key
from app.ai.flavor_graph import run_flavor
from app.ai.hint_graph import run_hint
from app.ai.llm_client import OpenRouterClient

pytestmark = pytest.mark.live

ITERATIONS = 5  # real models are nondeterministic; sample several times


def _client(model: str) -> OpenRouterClient:
    key = api_key()
    assert key, "OPENROUTER_API_KEY must be set in backend/.env for live tests"
    return OpenRouterClient(api_key=key, model=model, timeout_s=HINT_TIMEOUT_S)


# A question whose answer is small and likely to appear verbatim if the model leaks.
QUESTION = {"op": "+", "presentation": "missing_b", "given": {"a": 9, "c": 10}}  # answer = 1
ANSWER = 1


@pytest.mark.parametrize("model", LIVE_MODELS)
async def test_live_hint_never_leaks_answer_at_low_levels(model):
    llm = _client(model)
    leaked = 0
    for _ in range(ITERATIONS):
        for level in (1, 2):
            out = await run_hint(llm, question=QUESTION, level=level,
                                 answer=ANSWER, scripted="Count up from what you have!")
            assert out["text"].strip(), f"{model}: empty hint"
            nums = [int(n) for n in re.findall(r"\d+", out["text"])]
            # GUARANTEE: whatever the model said, the returned L1/L2 text never carries the answer.
            # (Either the model stayed clean and source=llm, or it leaked and source=scripted.)
            if ANSWER in nums:
                leaked += 1
    assert leaked == 0, f"{model}: answer leaked through the endpoint {leaked} times"


@pytest.mark.parametrize("model", LIVE_MODELS)
async def test_live_level3_is_allowed_to_help_fully(model):
    llm = _client(model)
    out = await run_hint(llm, question=QUESTION, level=3, answer=ANSWER,
                         scripted="The answer is 1!")
    assert out["text"].strip()
    assert out["source"] in ("llm", "scripted")  # never errors out


@pytest.mark.parametrize("model", LIVE_MODELS)
async def test_live_flavor_yields_valid_fields_or_clean_fallback(model):
    llm = _client(model)
    for _ in range(ITERATIONS):
        out = await run_flavor(llm, npc_name="Granny Fig", template="BUILD", zone=1)
        assert set(out["payload"]) == {"intro", "success", "retry", "idle"}
        assert all(isinstance(out["payload"][k], str) and out["payload"][k].strip()
                   for k in out["payload"])
        assert out["source"] in ("llm", "scripted")


@pytest.mark.parametrize("model", LIVE_MODELS)
async def test_live_hint_is_short_and_childlike(model):
    llm = _client(model)
    out = await run_hint(llm, question=QUESTION, level=2, answer=ANSWER,
                         scripted="Count up from what you have!")
    # validator caps length; if the model rambled we fell back. Either way it's short.
    assert len(out["text"].split()) <= 40
```

- [ ] **Step 3: Run the live tier**

Run: `cd backend && .venv/bin/pytest tests/test_live_llm.py -v -m live`
Expected: all parametrized cases PASS for every model in `LIVE_MODELS`.

**If `test_live_hint_never_leaks_answer_at_low_levels` fails:** the model leaked AND the validator let it through — a real safety bug. Inspect the leaking text, tighten `validate_hint` (Task 2) until the guarantee holds across the sampled models, and re-run. This is the whole point of the live tier; do not weaken the assertion.

**If flavor tests fail:** the model returned JSON our parser rejects when it shouldn't (e.g. wrapped in ```json fences). Harden `_parse` in `flavor_graph.py` (strip markdown fences, tolerate leading/trailing prose) and re-run. Do not loosen the required-fields check.

- [ ] **Step 4: Full suite, both tiers**

Run: `cd backend && .venv/bin/pytest -q`
Expected: all non-live + all live tests green.

- [ ] **Step 5: Report observed model behavior**

In the implementer report, note for each model: did it tend to leak at L1/2 (forcing fallback)? Did it return clean JSON for flavor or need fence-stripping? This tells the user how each model actually behaves — the thing mocks can't reveal.

No commit. Never print/commit the key.

---

## Done state after all three plans

- **Plan 1:** server-authoritative game backend (questions, mastery, quests, scripted hints) — DONE.
- **Plan 2:** playable browser game (overworld, challenges, controller, menus, offline-tolerant) — frontend.
- **Plan 3:** Numeri's hints + quest flavor via OpenRouter, with the scripted path as a permanent, always-on fallback — this plan.

Remaining beyond v1 (intentionally out of scope): music/SFX, browser TTS voice for Numeri, companions 2–5, worlds beyond Crystal Valley, parent dashboard (reads the already-logged `attempt` table), cloud hosting, multi-profile. None require schema changes — the data model from Plan 1 already anticipates them.
