# Sequence Flows

Runtime behavior of the key paths, as sequence diagrams. These render on GitHub and most
Markdown viewers (Mermaid). Pair with [ARCHITECTURE.md](ARCHITECTURE.md) for the static map.

Participants:
- **Browser** = React + Phaser + InputService + Zustand store (one tab). The overworld is a
  parameterized `ZoneScene` (Zone1/Zone2/Zone3); the challenge is a **React overlay**
  (`ChallengeScreen`), not a Phaser scene.
- **API** = FastAPI routers (local uvicorn, all under the `/api` prefix)
- **Engine** = question engine + mastery model (pure server code)
- **DB** = SQLite
- **LLM** = OpenRouter via `app.state.llm` (optional — null when no key configured)

The math is always **server-authoritative**: answers live in `IssuedQuestion.answer` and never
leave the server. The LLM only writes words around fixed numbers (hints, word problems,
diagnoses, flavor) and is never on the critical scoring path.

---

## 1. Boot / load profile

```mermaid
sequenceDiagram
  participant B as Browser (App.tsx)
  participant API as FastAPI /api/profile
  participant DB as SQLite
  B->>API: GET /api/profile
  API->>DB: find profile
  alt no profile yet
    API->>DB: create Profile, QuestStates (first quest available, rest locked),<br/>ZoneStates (zone 1 active, rest locked),<br/>default cosmetics (equipped), CompanionState(numeri, stage 1)
  end
  API->>DB: read companions, quests, zones, cosmetics, collection, story_flavor
  API-->>B: BootPayload { profile, companions, quests, zones, cosmetics, collection, flavor }
  B->>B: store.setBoot(payload) → render Title
```

The cached `flavor` map rides along here (`payload.flavor[quest_id]`, plus `flavor._npcs` for
flavor-NPC lines), so the client shows NPC text without an extra call.

---

## 2. Core loop — accept quest, solve challenge, complete

This is the heart of the game. The overworld is a `ZoneScene`; when the hero interacts with a
lit quest hub the store opens the **React `ChallengeScreen` overlay** over the Phaser canvas.
The answer never leaves the server.

```mermaid
sequenceDiagram
  participant Z as ZoneScene (Phaser)
  participant P as ChallengeScreen (React overlay)
  participant API as FastAPI
  participant E as Engine
  participant DB as SQLite

  Note over Z: hero overlaps a lit quest hub / castle, player presses A
  alt quest already active
    Z->>P: store.openChallenge(questId)
  else quest available
    Z->>API: POST /api/quests/{id}/accept
    API->>DB: guard zone not locked, then QuestState.status = "active"
    API-->>Z: { quest_id, status: "active" }
    Z->>P: store.openChallenge(questId)
  end
  Note over P: ChallengeScreen mounts over the canvas (ZoneScene freezes input<br/>while store.challengeQuestId is set)

  loop until quest_correct_count == challenge_count
    P->>API: GET /api/challenge/next?quest_id=...
    alt unanswered question already exists (resume)
      API->>DB: find pending IssuedQuestion
    else fresh
      opt active difficulty recommendation present
        API->>DB: use recommended concept + numeri_dialogue, consume it
      end
      API->>E: pick_concept(band capped by zone) + generate(concept)
      API->>DB: store IssuedQuestion (payload + answer)
    end
    API-->>P: { question_id, op, presentation, given, numeri_dialogue? }  %% NO answer
    P->>P: render template skin + number picker (digitsFor)
    P->>API: POST /api/word_problem { question_id }   %% themed prompt (see Flow 3)
    API-->>P: { text, source }  → swap in prompt + read aloud
    Note over P: player enters number, presses A
    P->>API: POST /api/attempt { client_attempt_id, question_id, answer, response_ms, hints_used }
    alt duplicate client_attempt_id (idempotent)
      API->>DB: return stored outcome
    else new
      API->>E: correct = (answer == issued.answer); apply_attempt(...)
      API->>DB: update Mastery, mark IssuedQuestion answered, append Attempt, update streak
      opt promote / demote on active concept
        API->>DB: advance/retreat TrackState.active_concept_id, reset score
      end
      opt correct
        API->>DB: QuestState.correct_count += 1
      end
      opt background worker present
        API->>API: worker.dispatch(...) (async difficulty/story/tutoring recs)
      end
    end
    API-->>P: { correct, quest_correct_count, mastery{score,promoted,demoted},<br/>tutoring_dialogue?, story_dialogue? }
    alt correct
      P->>P: ✓ flash, advance count
    else wrong
      P->>P: shake, "So close — try again!", re-enter same question
      P->>API: POST /api/diagnose { question_id, answer_given }  %% warm tip (see Flow 4)
      Note over P: after enough misses → offer hint (Y)
    end
  end

  P->>API: POST /api/quests/{id}/complete
  API->>DB: status=complete, grant reward (crystals/cosmetic/collection),<br/>unlock next quest by order, recompute Numeri stage
  API-->>P: { reward, unlocked[], crystals, companion{stage, evolved} }
  P->>API: GET /api/profile  (refresh boot)
  API-->>P: BootPayload (updated)
  P->>API: POST /api/zones/check-completion   (see Flow 5)
  API-->>P: { zones, zone_completed }
  P->>P: reward popup → onDone() → store.closeChallenge()
  Note over Z,P: store change triggers PhaserGame to call ZoneScene.refresh()<br/>(banners/portal update; hero is NOT teleported back to entry)
```

**Key points**
- `GET /challenge/next` is **resumable**: if the tab reloads mid-challenge, the same
  unanswered `IssuedQuestion` is returned (no lost question, no new answer).
- `POST /attempt` is **idempotent** by `client_attempt_id` — a retried request returns the
  stored outcome and never double-counts.
- Wrong answers **never block**: the same question is re-offered; the hint ladder escalates;
  the difficulty band can drop. There is no game-over.
- On close, `PhaserGame.tsx` subscribes to the store and calls `ZoneScene.refresh()` — it does
  **not** `scene.restart()`, so the hero keeps her position while banners/portal update.

---

## 3. Word problem — LLM with guaranteed scripted fallback

Fired by `ChallengeScreen` right after each `GET /challenge/next`. Async, and shaped exactly
like `/hint`: build the scripted fallback first, then let the LLM improve it (validated, never
leaks the answer). Deliberately separate from the sync `/challenge` and `/attempt` routes so the
core loop is never blocked.

```mermaid
sequenceDiagram
  participant P as ChallengeScreen (React overlay)
  participant API as FastAPI /api/word_problem
  participant W as word_problems.py (scripted)
  participant G as coach_graph.run_word_problem (LangGraph)
  participant V as validator.validate_word_problem
  participant LLM as OpenRouter
  participant DB as SQLite

  P->>API: POST /api/word_problem { question_id }
  API->>DB: load IssuedQuestion (profile-scoped) + Quest.template
  API->>W: scripted_word_problem(template, op, presentation, given)
  alt app.state.llm is None
    API-->>P: { text: scripted, source: "scripted" }
  else LLM configured
    API->>G: run_word_problem(theme_item, op, presentation, given, answer, scripted)
    G->>LLM: chat completion (child-tuned prompt, max_tokens 90)
    alt timeout / error
      G-->>API: { text: scripted, source: "scripted" }
    else got text
      G->>V: validate_word_problem(text, given, answer)
      alt rejected (e.g. leaks answer / malformed)
        G-->>API: { text: scripted, source: "scripted" }
      else ok
        G-->>API: { text: llmText, source: "llm" }
      end
    end
    API-->>P: { text, source }
  end
  P->>P: swap prompt into the question skin; speak() it in Numeri's voice
```

If `text` is empty the client falls back to the template skin's own `skin.prompt(q)`.
`source` is informational only.

---

## 4. Diagnose a wrong answer — LLM with scripted fallback

Fired by `ChallengeScreen` on every wrong `/attempt`. Same async LLM-or-scripted shape; the
diagnosis reuses the **hint validator at level 1** so it can never leak the answer.

```mermaid
sequenceDiagram
  participant P as ChallengeScreen (React overlay)
  participant API as FastAPI /api/diagnose
  participant W as word_problems.py (scripted)
  participant G as coach_graph.run_diagnosis (LangGraph)
  participant V as validator.validate_hint (level 1)
  participant LLM as OpenRouter
  participant DB as SQLite

  P->>API: POST /api/diagnose { question_id, answer_given }
  API->>DB: load IssuedQuestion (profile-scoped) → op, presentation, given, answer
  alt answer_given == answer (not actually wrong)
    API-->>P: { text: "", source: "scripted" }
  else wrong
    API->>W: scripted_diagnosis(op, answer, answer_given)
    alt app.state.llm is None
      API-->>P: { text: scripted, source: "scripted" }
    else LLM configured
      API->>G: run_diagnosis(op, presentation, given, answer, answer_given, scripted)
      G->>LLM: chat completion (tutoring prompt, max_tokens 70)
      alt timeout / error / validation fail
        G-->>API: { text: scripted, source: "scripted" }
      else ok
        G-->>API: { text: llmText, source: "llm" }
      end
      API-->>P: { text, source }
    end
  end
  P->>P: if text present, show in Numeri speech bubble + speak() (auto-hides)
```

---

## 5. Hint — LLM with guaranteed scripted fallback

Triggered when the player presses Y after enough misses on the same question.

```mermaid
sequenceDiagram
  participant P as ChallengeScreen (React overlay)
  participant API as FastAPI /api/hint
  participant H as hints.py (scripted)
  participant G as hint_graph (LangGraph)
  participant V as validator.validate_hint
  participant LLM as OpenRouter
  participant DB as SQLite

  P->>API: POST /api/hint { question_id, level }
  API->>DB: load IssuedQuestion (profile-scoped)
  API->>H: scripted_hint(iq, level)  %% computed as the fallback up front
  alt no LLM configured
    API-->>P: { text: scripted, source: "scripted", level }
  else LLM configured
    API->>G: run_hint(question, level, answer, scripted)
    G->>LLM: chat completion (child-tuned prompt)
    alt timeout / error / empty
      G-->>API: { text: scripted, source: "scripted" }
    else got text
      G->>V: validate_hint(text, level, answer)
      alt rejected (empty / too long / leaks answer at L1–2)
        G-->>API: { text: scripted, source: "scripted" }
      else ok
        G-->>API: { text: llmText, source: "llm" }
      end
    end
    API-->>P: { text, source, level }
  end
  P->>P: show Numeri speech bubble; hints_used += 1
```

The response shape is identical whether the text came from the LLM or the script — the frontend
doesn't care. `source` is informational only.

---

## 6. Zone completion → portal → next zone / victory

When the final correct answer of a quest lands, `ChallengeScreen` completes the quest, refreshes
boot, then asks the server whether the **whole zone** is now done. The portal/victory transition
itself happens back in `ZoneScene` after the overlay closes.

```mermaid
sequenceDiagram
  participant P as ChallengeScreen (React overlay)
  participant API as FastAPI /api/zones
  participant DB as SQLite
  participant Z as ZoneScene (Phaser)

  Note over P: last quest correct → POST /api/quests/{id}/complete already done,<br/>boot refreshed via GET /api/profile
  P->>API: POST /api/zones/check-completion
  API->>DB: find active ZoneState; are all its quests complete?
  alt all complete
    API->>DB: active zone.status = "complete";<br/>next zone (if any) "locked" → "active"
  end
  API-->>P: { zones, zone_completed }
  P->>P: store.setZoneStates(zones) → onDone() → store.closeChallenge()

  Note over Z: store change → PhaserGame calls ZoneScene.refresh()
  Z->>Z: spawnPortalIfReady() — all zone quests complete?
  alt this is the final zone (portalCol === null, i.e. Zone3)
    Z->>Z: store.setScreen("victory") → VictoryScreen
  else portal zone (Zone1 / Zone2)
    Z->>Z: spawn glowing portal sprite + label + flash
    Note over Z: player walks to portal, presses A
    Z->>Z: handlePortalInteract(): shake + fadeOut
    Z->>Z: audio.playZoneMusic(next); store.setActiveZone(next)
    Z->>Z: scene.stop("Zone{n}"); scene.start("Zone{n+1}")
  end
```

**Notes**
- `BootScene.create()` starts the zone for `store.activeZone` via `scene.start("Zone{n}")`; the
  scene list in [`game/config.ts`](../frontend/src/game/config.ts) is
  `[BootScene, ZoneScene(1), ZoneScene(2), ZoneScene(3)]`. There is no `scene.start("Challenge")`
  — the challenge is the React overlay.
- The legacy [`game/scenes/OverworldScene.ts`](../frontend/src/game/scenes/OverworldScene.ts)
  still exists but is **not** in the active scene list.
- The server-side unlock (`/zones/check-completion`) and the client-side portal/victory gate
  (`spawnPortalIfReady`, which reads `boot.quests`) are independent checks of the same condition;
  both must see all of a zone's quests `complete`.

---

## 7. Mastery & adaptive difficulty (server-side logic)

Not a network sequence — this is the decision logic inside `apply_attempt()` +
`routers/challenge.py` on every answer.

```mermaid
flowchart TD
  A[attempt arrives] --> B{correct?}
  B -- yes --> C["score += 8<br/>+2 if response_ms ≤ 8000 (fast)<br/>÷ 2^hints_used (hint penalty)"]
  B -- no --> D[score -= 10, clamp ≥ 0]
  C --> E[push correct into last-5 window]
  D --> E
  E --> F{score ≥ 70<br/>AND ≥4 of last 5 correct?}
  F -- yes --> G[promoted = true]
  E --> H{score < 25?}
  H -- yes --> I[demoted = true]
  G --> J{this concept == active concept<br/>for its track?}
  I --> J
  J -- promote --> K[active_concept_id → next; new score = max(score, PROMOTE_RESET)]
  J -- demote --> L[active_concept_id → prev; new score = max(score, DEMOTE_RESET)]
  J -- neither / review concept --> M[no band change]
```

**Question selection** (`pick_concept`, on `GET /challenge/next`): mostly the track's *active*
concept, with spaced review from an earlier concept — but never above the quest's zone cap
(`max_concept_order[track]`). So a zone-1 quest can't surface two-digit subtraction even if
mastery has run ahead. If an active **difficulty recommendation** exists (from the background
worker via `recommendation_store`), it overrides `pick_concept` for one question and is consumed.

**Numeri evolution** (recomputed on quest complete in `routers/quests.py`): stage = number of
concepts with mastery ≥ 70 → **2 (Glow)** at ≥2 concepts, **3 (Radiant)** at ≥4. Never
downgrades.

**Side channels on `/attempt`** (best-effort, never block the response): streak tracking
(`streak_tracker`), a `background_worker.dispatch` that may produce difficulty/story/tutoring
recommendations, and inline `tutoring_dialogue` (streak ≥ 2 and wrong) / `story_dialogue` (on
promotion) pulled from `recommendation_store` when available.

---

## 8. Input → action dispatch (every frame)

```mermaid
sequenceDiagram
  participant Kbd as keydown/keyup (window)
  participant Pad as Gamepad API
  participant IS as InputService (App-owned)
  participant rAF as requestAnimationFrame loop
  participant Scene as ZoneScene / React overlay

  Kbd->>IS: KeyboardTracker.handle()  (held set)
  rAF->>IS: poll()  (once per frame)
  IS->>Pad: navigator.getGamepads()
  IS->>IS: merge keyboard + pad → ActionState
  IS->>IS: rising edges (down && !prev) → fire onPress handlers
  IS-->>Scene: onPress(action)   %% confirm (interact), menu-open
  Scene->>IS: state()            %% continuous movement reads held state
```

- **`onPress`** = edge events (one fire per press) → confirm/interact, menu open. Returns an
  **unsubscribe**; `ZoneScene` removes its handler on `SHUTDOWN`/`DESTROY`, React screens on
  unmount — so handlers never stack or fire against a dead scene.
- **`state()`** = held state → continuous hero movement and camera zoom in `ZoneScene.update()`.
- `ZoneScene` ignores interact/move input while `store.challengeQuestId` is set (the overlay is
  open), so the hero can't wander during a challenge.
- One `InputService` lives in `App.tsx` and is polled by a single rAF loop, so both React
  menus/overlay and the Phaser canvas read the same input.
