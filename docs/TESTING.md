# Testing Strategy

Three tiers, each guarding a different class of failure. The guiding principle, learned the
hard way on this project:

> **Unit tests prove your code does what you wrote. They do not prove the system works.**
> Drive the real app (browser) and call the real model (live tier) for the claims that
> actually matter.

Totals today: **138 backend tests** (132 hermetic + 6 live) · **77 frontend tests**
(18 Vitest files) · manual browser e2e via Playwright.

The live tier now spans **two** files — the original hint/flavor checks
([`test_live_llm.py`](../backend/tests/test_live_llm.py), 4 tests) plus the new coach
checks inside [`test_coach.py`](../backend/tests/test_coach.py) (2 live tests that assert
`source == "llm"` against the real model).

---

## Tier 1 — Backend unit/integration (pytest + hypothesis)

[`backend/tests/`](../backend/tests/), run with `cd backend && .venv/bin/pytest -q -m "not live"`.
Hermetic: the `client` fixture ([`conftest.py`](../backend/tests/conftest.py)) deletes any
LLM from `app.state` so **no test hits the network**, even if a key sits in `.env`. Each test
uses a fresh tmp SQLite DB (`GAME_DB` monkeypatched). `pytest.ini` sets `asyncio_mode = auto`
(async tests need no decorator) and registers the `live` marker.

| Suite | Guards |
|---|---|
| `test_question_engine.py` | **Property tests (hypothesis):** every generated question's stored answer is correct, band ranges hold (within-10, two-digit-no-carry, borrow, …), and `client_payload` **never** contains the answer. *Highest-priority suite — one wrong "correct answer" destroys a child's trust.* |
| `test_mastery.py` | Score math (fast bonus, hint penalty, clamps), promotion needs score ≥70 **and** 4/5 streak, demotion <25, 80/20 review split, first-concept-has-no-review |
| `test_models.py` | Tables create; WAL enabled; round-trip |
| `test_seeds.py` | Catalogs load; idempotent; `validate_content` rejects bad references |
| `test_profile_api.py` | Boot creates default profile, quest unlock states, default cosmetics, boot is idempotent, `flavor` key present, **zones present** |
| `test_avatar_api.py` | Equip swaps slot, rejects unowned; buy spends/owns, rejects insufficient funds / quest-only items |
| `test_quest_api.py` | Accept gating, complete grants reward + unlocks next + requires enough correct, cosmetic/collection rewards, Numeri evolution milestone |
| `test_challenge_api.py` | **Answer never in payload**, resume returns same question, correct/wrong progress, **idempotent attempt**, answered-not-reissued, promotion advances track, inactive-quest rejected |
| `test_hint_api.py` | Scripted ladder returns text; **levels 1–2 never contain the answer**; level 3 does; invalid level → 422 |
| `test_cors.py` | Dev + LAN origins get the CORS header |
| `test_validator.py` | Hint answer-leak (whole-number, not substring), empty, too-long; level-3 allowed |
| `test_content_validator.py` | General `validate_content`: empty/whitespace, per-category word limits (hint 40 / tutoring 60 / story 30 / difficulty 40, unknown→40), **whole-word** blocklist (`skilled`/`deadline` pass), **whole-word** answer-leak (`142` ≠ `42`), `allow_answer`/`answer=None` bypass |
| `test_prompts.py` | Hint prompt includes the question but not the answer at low levels; flavor prompt asks for the 4 JSON fields |
| `test_llm_client.py` | FakeLLM returns/raises; OpenRouterClient posts correct payload + auth header (mocked transport — no real call) |
| `test_hint_graph.py` | LLM hint used when clean; **fallback on timeout / error / answer-leak** |
| `test_flavor_graph.py` | Valid JSON parsed; **fenced ```json** + leading-prose tolerated; default on bad/missing/timeouts |
| `test_story_graph.py` | `run_story` uses clean LLM dialogue; **falls back on timeout / error / blocked word / over-word-limit**; quest-complete + promotion events |
| `test_streak_tracker.py` | `record_attempt` (correct→0, wrong increments), `get_streak` (missing/None/empty→0), `update_streak` (zero removes the key, preserves others, handles None) |
| `test_coach.py` (hermetic, 8) | Scripted word-problem + diagnosis **never leak the answer**; `validate_word_problem` rejects leak/missing-number/empty; graph wiring: clean LLM reply → `source=llm`, leak/timeout → scripted fallback |
| `test_hint_api_llm.py` | Endpoint uses injected FakeLLM; falls back on timeout; no-LLM → scripted; **never leaks at low levels** |
| `test_pregenerate_api.py` | Fills all / specific / force; idempotent skip; no-LLM writes defaults; boot carries flavor |
| `test_zone_properties.py` | **Property tests:** new profile → zone 1 `active`, rest `locked`; boot payload has one entry per zone with all fields; `complete` zone ⇒ all its quests `complete`; status ∈ {locked, active, complete} |
| `test_zone_completion_properties.py` | **Property tests:** completing all quests in zone N cascades zone N→`complete`, N+1→`active` via `POST /api/zones/check-completion`; accepting a quest in a `locked` zone → **HTTP 403** |
| `test_ai_end_to_end.py` | Wiring chain pregenerate → boot.flavor → accept → next → hint(`llm`) with FakeLLM |
| `test_smoke.py` | Health endpoint sanity check |

**FakeLLM is only for our own code** — graph wiring, fallback branches, JSON parsing,
forced timeout/error. It makes **no claim** about how a real model behaves. That's Tier 2.

---

## Tier 2 — Live LLM tier (real OpenRouter)

Marked `@pytest.mark.live`, run with `cd backend && .venv/bin/pytest -m live`. **Makes real
network calls** to the models in `CV_LIVE_MODELS` (default `deepseek/deepseek-v4-flash`,
comma-separated; resolved as `LIVE_MODELS` in [`app/ai/config.py`](../backend/app/ai/config.py));
needs `OPENROUTER_API_KEY` in `backend/.env`. Each test is parametrized over every live model,
and the leak/flavor checks loop several iterations because real models are nondeterministic.

Why this tier exists: **mocks lie.** Every model phrases, leaks, and JSON-formats
differently. These tests prove the *system's guarantees hold against the actual model*:

| Test (file) | Proves |
|---|---|
| `test_live_hint_never_leaks_answer_at_low_levels` ([`test_live_llm.py`](../backend/tests/test_live_llm.py)) | Across many real L1/L2 calls, the endpoint's returned text never contains the answer (validator + fallback hold no matter what the model says) |
| `test_live_level3_is_allowed_to_help_fully` (`test_live_llm.py`) | L3 returns non-empty text; `source` ∈ {llm, scripted}; never errors out |
| `test_live_flavor_yields_valid_fields_or_clean_fallback` (`test_live_llm.py`) | Real model output either parses to the 4 valid fields (`intro`/`success`/`retry`/`idle`) or cleanly falls back |
| `test_live_hint_is_short_and_childlike` (`test_live_llm.py`) | Returned hint is ≤ 40 words (rambling → fallback) |
| `test_live_word_problem_uses_numbers_never_answer` ([`test_coach.py`](../backend/tests/test_coach.py)) | Across the case matrix, the word problem never prints the answer **and** the LLM actually engages — asserts `source == "llm"` at least once, so a dead key/model (silent 100% scripted fallback) **fails loudly** instead of passing green |
| `test_live_diagnosis_never_leaks_answer` (`test_coach.py`) | Real diagnosis tip for a wrong answer never prints the correct answer |

If a leak test ever fails, that's a **real safety bug** (model leaked AND validator passed)
→ tighten [`validator.py`](../backend/app/ai/validator.py) /
[`content_validator.py`](../backend/app/ai/content_validator.py), don't weaken the test. If
flavor fails, harden `_parse` in [`flavor_graph.py`](../backend/app/ai/flavor_graph.py) (new
real failure mode) — don't loosen the required-fields check. If a word-problem live test fails
with "LLM never produced a valid reply," the key/model is broken — fix the key, don't mock
around it.

The **`source == "llm"` assertion** in the coach live tests is the load-bearing guarantee of
this tier: it is the only thing that distinguishes "the model did real work and stayed safe"
from "we silently fell back to scripted text and the safety check passed trivially."

Last verified green against `deepseek/deepseek-v4-flash` — hints came back `source=llm` with
zero leaks; flavor returned clean JSON; word-problem + diagnosis engaged the model without
leaking.

---

## Tier 3 — Frontend unit (Vitest) + manual browser e2e (Playwright)

### Vitest — run `cd frontend && npx vitest run`
Pure logic only (jsdom). Phaser scenes are **not** unit-tested (canvas) — they're verified in
the browser. Config lives in [`vite.config.ts`](../frontend/vite.config.ts) (`environment:
"jsdom"`, `setupFiles: ["./tests/setup.ts"]`). Tests live in **two** roots — the original
input/API logic in [`frontend/tests/`](../frontend/tests/) and the newer zone-progression
property tests colocated under [`frontend/src/`](../frontend/src/). The `include` glob uses
`[^._]*` to **skip macOS `._` AppleDouble sidecars** that this exFAT drive creates. Many of
the newer suites are property-based (`fast-check`, `numRuns: 100`).

| Suite | Guards |
|---|---|
| `tests/client.test.ts` | URL/method/body, `ApiError` on non-2xx, payload has no `answer` |
| `tests/gamepad.test.ts` | Standard mapping: A=Confirm, B=Cancel, Y=Hint, Start(9)=Menu, d-pad/stick + deadzone |
| `tests/keyboard.test.ts` | Arrows/WASD/Enter/Esc/H/M mapping; keyup clears |
| `tests/inputService.test.ts` | **Rising-edge** detection: one `onPress` per press, not per poll |
| `tests/pickerState.test.ts` | Digit cycle/wrap, cursor move/clamp, confirm |
| `tests/retryQueue.test.ts` | localStorage persistence, flush removes on success, keeps on failure, reloads on construction |
| `tests/useFocusGrid.test.tsx` | Focus move/clamp in 1- and 2-column grids; Confirm activates focused id |
| `tests/store.test.ts` | setScreen/setBoot + crystals selector |
| `tests/challengeController.test.ts` | Hint offered after 2 misses; streak resets on correct |
| `tests/templates.test.ts` | Prompt mentions given numbers; `digitsFor` (1 vs 2 digits); every template has title+color |
| `tests/smoke.test.ts` | Vitest harness sanity check |
| `src/game/interaction.test.ts` | **Property:** `isWithinInteractRange` triggers iff Euclidean distance ≤ 80px (radius edge inclusive) |
| `src/game/portalVisibility.test.ts` | **Property:** `shouldShowPortal` true iff all of a zone's quests are `complete` AND zone ≠ final (zone 3 portal never shows) |
| `src/game/castleQuestSelection.test.ts` | **Property:** `selectCastleQuest` resumes an active quest, else accepts first available, else `none`; active beats available; only considers the given zone |
| `src/game/npcInteraction.test.ts` | **Property:** `openDialogue`/`closeDialogue` set `dialogueOpen` without mutating quest or zone state |
| `src/game/zoneTransition.test.ts` | **Property:** portal in zone N → zone N+1; per-zone entry-point constants; `setActiveZone` preserves profile/crystals/cosmetics/companions/zoneStates |
| `src/state/store.test.ts` | **Property:** `determineActiveZone` returns highest active zone, else highest complete, else 1 (empty array) |
| `src/game/audio/AudioManager.test.ts` | Zone music start/crossfade/dedupe, invalid zone + missing-asset + no-sound-manager no-ops, `playSfx` mapped keys, `stopAll` fade-out, autoplay-block `DOMException` swallowed (Phaser mocked) |

### `npm run build` IS a test
The build script is `tsc -b && vite build` — stricter TypeScript than `tsc --noEmit` (the Vite
template enables `verbatimModuleSyntax`). **Always run `npm run build`** before declaring done;
it has caught type errors `tsc --noEmit` passed.

### Manual browser e2e (Playwright)
There is no automated browser suite checked in; verification was done by driving the running
app with Playwright (navigate, dispatch input, screenshot, read DOM, check console). The full
loop that was verified this way: title → zone 1 overworld → walk to a quest NPC → accept →
solve the challenge → reward → next quest unlocks; zone portal appears once a zone's quests are
done → enter portal → next zone; menu: open (M) → focus-grid nav → Quest Log renders → back.

**What still needs a human + hardware:** the physical Xbox/DualSense controller (the Gamepad
API only exposes a pad to the page it's pressed in; an automated browser can't supply a real
pad), couch-distance readability, and the actual fun test with the child.

---

## The bugs these tiers caught (and which tier caught them)

A concrete argument for the multi-tier approach — every one of these passed `tsc` and the
unit tests:

| Bug | Caught by |
|---|---|
| Native `fetch` "Illegal invocation" (lost `window` binding when stored on the Api instance) | **Browser** (unit tests inject a mock, so green) |
| `response_ms` sent as a float → backend 422 | **Browser** (real round-trip) |
| Phaser `onPress` handlers firing against a destroyed scene → crash; and stacking across re-entries | **Browser** |
| React menu handlers stacking (effect with `grid` in deps, no cleanup) → one D-pad press jumped focus several steps | **Browser** |
| Hint could "leak" the answer when an operand equalled the answer (e.g. 10−5=5) | **Backend unit** (strict leak test) → fixed by making L1–2 digit-free |
| Real model wrapping JSON in ```` ```json ```` fences | anticipated for **live tier**, parser hardened |

**Takeaways baked into the workflow:**
- After editing Phaser/input files, **restart `npm run dev`** — Vite HMR corrupts the module
  graph for those and serves stale code even after a reload (symptom: movement works,
  `onPress` silently doesn't).
- In headless Playwright, `document.body.innerText` is empty — read with `querySelectorAll` /
  `textContent` instead.
- This is an **exFAT** drive: macOS writes `._*` AppleDouble sidecars. The Vitest `include`
  glob already filters them (`[^._]*`); if a watcher or loader trips on stale duplicates,
  suspect those sidecars first.

---

## How to run everything (copy-paste)

```bash
# Backend hermetic (fast, no network)
cd backend && .venv/bin/pytest -q -m "not live"

# Backend live LLM (needs OPENROUTER_API_KEY in backend/.env)
cd backend && .venv/bin/pytest -m live

# Backend everything
cd backend && .venv/bin/pytest -q

# Frontend logic (both tests/ and src/ roots)
cd frontend && npx vitest run

# Frontend type/build gate (REQUIRED before "done")
cd frontend && npm run build
```
