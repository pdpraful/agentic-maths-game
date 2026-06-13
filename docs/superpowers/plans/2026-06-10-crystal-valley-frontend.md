# Crystal Valley Frontend Game — Implementation Plan (Plan 2 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable browser game: explore Crystal Valley top-down, talk to NPCs, accept quests, solve math in side-view challenge scenes with a controller, earn crystals/cosmetics, watch Numeri evolve — talking to the Plan-1 backend over LAN.

**Architecture:** Vite + React + TypeScript + Tailwind shell hosting a Phaser 3 game canvas. React owns menus (title, avatar, collection, quest log); Phaser owns the overworld and challenge scenes. A framework-agnostic **input service** normalizes gamepad + keyboard into one action stream consumed by both. All game data comes from the backend; the client is server-authoritative (never computes whether an answer is correct). Pure logic (API client, input mapping, focus navigation, number-picker state, attempt-retry queue) is unit-tested with Vitest; Phaser scenes are verified with a manual playtest checklist.

**Tech Stack:** Vite, React 18, TypeScript, Tailwind CSS, Phaser 3, Zustand, Vitest, @testing-library/react.

**Spec:** `docs/superpowers/specs/2026-06-10-crystal-valley-math-game-design.md`
**Depends on:** Plan 1 backend (`backend/`, FastAPI on `:8000`). API shapes are listed in Task 4.

**⚠️ Git note:** The user chose NO GIT for this project. **Skip every "Commit" step.** Do not run git.

**⚠️ Drive note:** Project lives on an exFAT volume that spawns `._*` AppleDouble sidecar files. Run the Vite dev server normally; ignore sidecars. Do not point file-watchers at brittle paths.

---

## File Structure

```
frontend/
├── package.json
├── vite.config.ts
├── tsconfig.json
├── tailwind.config.js
├── postcss.config.js
├── index.html
├── public/assets/            # chosen asset pack drops here (Task 1)
│   ├── tiles/
│   ├── sprites/
│   ├── audio/
│   └── maps/                 # Tiled JSON exports
├── src/
│   ├── main.tsx              # React root
│   ├── App.tsx               # screen router (title/avatar/game/collection)
│   ├── index.css             # Tailwind entry
│   ├── api/
│   │   ├── client.ts         # typed fetch wrapper to backend
│   │   └── types.ts          # shared response types
│   ├── input/
│   │   ├── actions.ts        # Action enum + ActionState type
│   │   ├── gamepad.ts        # Gamepad API → actions (standard mapping)
│   │   ├── keyboard.ts       # keyboard → actions
│   │   └── inputService.ts   # merges sources, emits ActionState; React + Phaser subscribe
│   ├── state/
│   │   ├── store.ts          # Zustand: profile, quests, screen, retry queue
│   │   └── retryQueue.ts     # localStorage-backed attempt retry queue
│   ├── ui/
│   │   ├── useFocusGrid.ts   # d-pad focus navigation hook for React menus
│   │   ├── TitleScreen.tsx
│   │   ├── AvatarScreen.tsx
│   │   ├── CollectionScreen.tsx
│   │   ├── QuestLog.tsx
│   │   └── NumberPicker.tsx   # controller number entry (strip + dial)
│   ├── numberPicker/
│   │   └── pickerState.ts     # pure reducer for number entry
│   └── game/
│       ├── PhaserGame.tsx     # mounts Phaser into a div, bridges input + store
│       ├── config.ts          # Phaser game config
│       ├── scenes/
│       │   ├── BootScene.ts       # loads assets
│       │   ├── OverworldScene.ts  # top-down explore + NPCs
│       │   └── ChallengeScene.ts  # side-view; hosts the 4 templates
│       └── challenge/
│           ├── templates.ts       # BUILD/TRADE/REPAIR/UNLOCK skin config
│           └── ChallengeController.ts # drives next/attempt/hint via api client
└── tests/
    ├── client.test.ts
    ├── gamepad.test.ts
    ├── keyboard.test.ts
    ├── inputService.test.ts
    ├── useFocusGrid.test.tsx
    ├── pickerState.test.ts
    └── retryQueue.test.ts
```

**Responsibility split:** React renders everything that is a *menu or overlay* (focus-grid navigable). Phaser renders everything that is a *world or scene* (real-time, canvas). The input service is the single source of truth for "what button is pressed" — neither React nor Phaser reads the gamepad directly. The store is the single source of truth for game data; both sides read/write it.

---

### Task 1: Asset pack selection (human decision gate)

**No code.** Before building scenes we lock the art. Present the user a shortlist of free CC0 packs with preview links; they pick one. Everything downstream skins from this.

- [ ] **Step 1: Assemble the shortlist**

Produce 2–3 options the user can preview, e.g.:
- **Kenney "Tiny Town" + "Tiny Dungeon"** (CC0) — top-down 16×16, huge coverage, bright. https://kenney.nl/assets/tiny-town
- **Kenney "Roguelike/RPG pack"** (CC0) — top-down, larger tileset, NPCs. https://kenney.nl/assets/roguelike-rpg-pack
- **itch.io "Cute Fantasy RPG" / "Sprout Lands"** (check license — must be CC0 or permits redistribution) — soft cartoon farm look.

For each: one-line style note, tile size, what it covers (terrain/buildings/characters/UI), license.

- [ ] **Step 2: Ask the user to choose** (use AskUserQuestion). Capture: chosen pack, tile size (likely 16px or 32px), and whether a separate UI/icon pack is needed.

- [ ] **Step 3: Download into `frontend/public/assets/`**

Place tiles in `tiles/`, character sprites in `sprites/`, any audio in `audio/`. Record the exact pack name + version + license URL in `frontend/public/assets/CREDITS.md` (CC0 still deserves attribution).

- [ ] **Step 4: Confirm tile size + atlas layout** and write it down in `CREDITS.md` — Tasks 9–11 depend on knowing frame dimensions.

No commit (no git).

---

### Task 2: Frontend scaffold (Vite + React + TS + Tailwind + Vitest)

**Files:**
- Create: `frontend/package.json`, `vite.config.ts`, `tsconfig.json`, `tailwind.config.js`, `postcss.config.js`, `index.html`
- Create: `frontend/src/main.tsx`, `src/App.tsx`, `src/index.css`
- Create: `frontend/tests/smoke.test.ts`

- [ ] **Step 1: Scaffold with Vite**

Run:
```bash
cd "/Volumes/PD External/Alpha-PDD/agentic-game/maths" && npm create vite@latest frontend -- --template react-ts
cd frontend && npm install
npm install phaser zustand
npm install -D tailwindcss postcss autoprefixer vitest @testing-library/react @testing-library/jest-dom jsdom
npx tailwindcss init -p
```
Expected: `frontend/` created, deps installed.

- [ ] **Step 2: Configure Tailwind**

`frontend/tailwind.config.js`:
```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: { extend: {} },
  plugins: [],
};
```

`frontend/src/index.css`:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;

html, body, #root { height: 100%; margin: 0; background: #0b1020; }
```

- [ ] **Step 3: Configure Vitest**

Add to `frontend/vite.config.ts`:
```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173 },   // host:true exposes on LAN for the TV
  test: { environment: "jsdom", setupFiles: ["./tests/setup.ts"], globals: true },
});
```

`frontend/tests/setup.ts`:
```ts
import "@testing-library/jest-dom";
```

- [ ] **Step 4: Write a smoke test**

`frontend/tests/smoke.test.ts`:
```ts
import { describe, expect, it } from "vitest";

describe("smoke", () => {
  it("runs", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 5: Minimal App + main**

`frontend/src/App.tsx`:
```tsx
export default function App() {
  return <div className="h-full grid place-items-center text-white text-2xl">Crystal Valley</div>;
}
```

`frontend/src/main.tsx`:
```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

- [ ] **Step 6: Verify**

Run: `cd frontend && npx vitest run`
Expected: 1 passed.

Run: `cd frontend && npm run dev` then open `http://localhost:5173` — see "Crystal Valley" on dark background. Stop the server.

No commit.

---

### Task 3: Add CORS to the backend

The TV browser loads from `:5173` and calls the API on `:8000` — different origin. Without CORS the browser blocks every request.

**Files:**
- Modify: `backend/app/main.py`
- Create: `backend/tests/test_cors.py`

- [ ] **Step 1: Write failing test**

`backend/tests/test_cors.py`:
```python
def test_cors_allows_dev_origin(client):
    r = client.get("/api/health", headers={"Origin": "http://localhost:5173"})
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_cors_allows_lan_origin(client):
    # the TV opens the Mac's LAN IP; allow any localhost/private-LAN origin in dev
    origin = "http://192.168.1.50:5173"
    r = client.get("/api/health", headers={"Origin": origin})
    assert r.headers.get("access-control-allow-origin") == origin
```

- [ ] **Step 2: Run → expect FAIL** (no CORS header)

Run: `cd backend && .venv/bin/pytest tests/test_cors.py -v`

- [ ] **Step 3: Add CORS middleware**

In `backend/app/main.py`, add the import and middleware inside `create_app()` (after `app = FastAPI(...)`):
```python
import re

from fastapi.middleware.cors import CORSMiddleware

# ... inside create_app(), right after app = FastAPI(title="Crystal Valley"):
    app.add_middleware(
        CORSMiddleware,
        # dev: any localhost or private-LAN origin on any port (TV opens the Mac IP)
        allow_origin_regex=re.compile(
            r"^http://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):\d+$"
        ).pattern,
        allow_methods=["*"],
        allow_headers=["*"],
    )
```

- [ ] **Step 4: Run → expect 2 PASS, then full backend suite**

Run: `cd backend && .venv/bin/pytest -q`
Expected: 45 passed (43 + 2).

No commit.

---

### Task 4: API client + types

**Files:**
- Create: `frontend/src/api/types.ts`
- Create: `frontend/src/api/client.ts`
- Create: `frontend/tests/client.test.ts`

Backend contract (from Plan 1):
```
GET  /api/profile                       → BootPayload
PUT  /api/avatar/equip {item_id}        → {equipped: Record<slot,item_id>}
POST /api/avatar/buy   {item_id}        → {crystals, owned}
POST /api/quests/{id}/accept            → {quest_id, status}
POST /api/quests/{id}/complete          → {quest_id,status,reward,unlocked,crystals,companion:{id,stage,evolved}}
GET  /api/challenge/next?quest_id=      → {question_id,concept_id,op,presentation,given}
POST /api/attempt {client_attempt_id,question_id,answer,response_ms,hints_used}
                                        → {correct,quest_correct_count,mastery:{concept_id,score,promoted,demoted}}
POST /api/hint {question_id,level}      → {text,source,level}
```

- [ ] **Step 1: Write failing tests**

`frontend/tests/client.test.ts`:
```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { Api } from "../src/api/client";

function mockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

afterEach(() => vi.restoreAllMocks());

describe("Api", () => {
  it("getProfile hits /api/profile and returns parsed body", async () => {
    const f = mockFetch(200, { profile: { id: 1, name: "Hero", crystals: 0 } });
    const api = new Api("http://x:8000", f as unknown as typeof fetch);
    const r = await api.getProfile();
    expect(f).toHaveBeenCalledWith("http://x:8000/api/profile", expect.objectContaining({ method: "GET" }));
    expect(r.profile.name).toBe("Hero");
  });

  it("postAttempt sends the body as JSON", async () => {
    const f = mockFetch(200, { correct: true, quest_correct_count: 1, mastery: { concept_id: "x", score: 50, promoted: false, demoted: false } });
    const api = new Api("http://x:8000", f as unknown as typeof fetch);
    const body = { client_attempt_id: "a", question_id: 3, answer: 5, response_ms: 1000, hints_used: 0 };
    const r = await api.postAttempt(body);
    const [, opts] = f.mock.calls[0];
    expect(opts.method).toBe("POST");
    expect(JSON.parse(opts.body)).toEqual(body);
    expect(r.correct).toBe(true);
  });

  it("throws ApiError on non-2xx", async () => {
    const f = mockFetch(400, { detail: "nope" });
    const api = new Api("http://x:8000", f as unknown as typeof fetch);
    await expect(api.acceptQuest("q05")).rejects.toThrow("nope");
  });

  it("nextChallenge result has no answer field", async () => {
    const f = mockFetch(200, { question_id: 1, concept_id: "add_within_10", op: "+", presentation: "missing_b", given: { a: 9, c: 10 } });
    const api = new Api("http://x:8000", f as unknown as typeof fetch);
    const q = await api.nextChallenge("q01_welcome");
    expect("answer" in q).toBe(false);
  });
});
```

- [ ] **Step 2: Run → expect FAIL** (no module)

Run: `cd frontend && npx vitest run tests/client.test.ts`

- [ ] **Step 3: Implement types + client**

`frontend/src/api/types.ts`:
```ts
export type Slot = "hair" | "outfit" | "accessory";

export interface ProfileOut { id: number; name: string; crystals: number; }
export interface CompanionOut { id: string; name: string; stage: number; }
export interface QuestStateOut {
  quest_id: string; status: "locked" | "available" | "active" | "complete";
  correct_count: number; zone: number; npc_name: string;
  template: "BUILD" | "TRADE" | "REPAIR" | "UNLOCK"; challenge_count: number;
}
export interface CosmeticOut { item_id: string; slot: Slot; label: string; equipped: boolean; }
export interface BootPayload {
  profile: ProfileOut; companions: CompanionOut[];
  quests: QuestStateOut[]; cosmetics: CosmeticOut[]; collection: string[];
}

export interface Question {
  question_id: number; concept_id: string; op: "+" | "-";
  presentation: "result" | "missing_b";
  given: { a: number; b: number } | { a: number; c: number };
}
export interface AttemptBody {
  client_attempt_id: string; question_id: number; answer: number;
  response_ms: number; hints_used: number;
}
export interface AttemptResult {
  correct: boolean; quest_correct_count: number;
  mastery: { concept_id: string; score: number; promoted: boolean; demoted: boolean };
}
export interface CompleteResult {
  quest_id: string; status: string; reward: Record<string, unknown>;
  unlocked: string[]; crystals: number;
  companion: { id: string; stage: number; evolved: boolean };
}
export interface HintResult { text: string; source: string; level: number; }
```

`frontend/src/api/client.ts`:
```ts
import type {
  AttemptBody, AttemptResult, BootPayload, CompleteResult, HintResult, Question, Slot,
} from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export class Api {
  constructor(private base: string, private fetchFn: typeof fetch = fetch) {}

  private async req<T>(path: string, method: string, body?: unknown): Promise<T> {
    const res = await this.fetchFn(`${this.base}${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, (data as { detail?: string }).detail ?? `HTTP ${res.status}`);
    return data as T;
  }

  getProfile() { return this.req<BootPayload>("/api/profile", "GET"); }
  equip(item_id: string) { return this.req<{ equipped: Record<Slot, string> }>("/api/avatar/equip", "PUT", { item_id }); }
  buy(item_id: string) { return this.req<{ crystals: number; owned: string }>("/api/avatar/buy", "POST", { item_id }); }
  acceptQuest(id: string) { return this.req<{ quest_id: string; status: string }>(`/api/quests/${id}/accept`, "POST"); }
  completeQuest(id: string) { return this.req<CompleteResult>(`/api/quests/${id}/complete`, "POST"); }
  nextChallenge(quest_id: string) { return this.req<Question>(`/api/challenge/next?quest_id=${encodeURIComponent(quest_id)}`, "GET"); }
  postAttempt(body: AttemptBody) { return this.req<AttemptResult>("/api/attempt", "POST", body); }
  hint(question_id: number, level: number) { return this.req<HintResult>("/api/hint", "POST", { question_id, level }); }
}

// Base URL: same host as the page, backend on :8000 (TV opens the Mac IP on :5173).
export function apiBase(): string {
  return `${location.protocol}//${location.hostname}:8000`;
}
```

- [ ] **Step 4: Run → expect 4 PASS**

Run: `cd frontend && npx vitest run tests/client.test.ts`

No commit.

---

### Task 5: Input actions + gamepad mapping

**Files:**
- Create: `frontend/src/input/actions.ts`
- Create: `frontend/src/input/gamepad.ts`
- Create: `frontend/tests/gamepad.test.ts`

Standard Gamepad mapping (Chrome, DualSense/Xbox/EvoFox all report "standard"):
buttons[0]=A(confirm), [1]=B(cancel), [3]=Y(hint), [12..15]=dpad up/down/left/right; axes[0]=LX, axes[1]=LY.

- [ ] **Step 1: Write failing tests**

`frontend/tests/gamepad.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { readGamepad } from "../src/input/gamepad";
import { Action } from "../src/input/actions";

function pad(over: Partial<{ buttons: number[]; axes: number[] }>) {
  const buttons = (over.buttons ?? Array(16).fill(0)).map((v) => ({ pressed: v > 0.5, value: v }));
  return { buttons, axes: over.axes ?? [0, 0, 0, 0], connected: true, mapping: "standard" } as unknown as Gamepad;
}

describe("readGamepad", () => {
  it("maps A button to CONFIRM", () => {
    const b = Array(16).fill(0); b[0] = 1;
    expect(readGamepad(pad({ buttons: b }))[Action.Confirm]).toBe(true);
  });
  it("maps dpad to directions", () => {
    const b = Array(16).fill(0); b[14] = 1; // left
    expect(readGamepad(pad({ buttons: b }))[Action.Left]).toBe(true);
  });
  it("maps left stick past deadzone to direction", () => {
    expect(readGamepad(pad({ axes: [-0.9, 0, 0, 0] }))[Action.Left]).toBe(true);
    expect(readGamepad(pad({ axes: [-0.1, 0, 0, 0] }))[Action.Left]).toBe(false); // deadzone
  });
  it("maps Y to HINT and B to CANCEL", () => {
    const b = Array(16).fill(0); b[3] = 1; b[1] = 1;
    const s = readGamepad(pad({ buttons: b }));
    expect(s[Action.Hint]).toBe(true);
    expect(s[Action.Cancel]).toBe(true);
  });
});
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Implement**

`frontend/src/input/actions.ts`:
```ts
export enum Action {
  Up = "Up", Down = "Down", Left = "Left", Right = "Right",
  Confirm = "Confirm", Cancel = "Cancel", Hint = "Hint",
}

export type ActionState = Record<Action, boolean>;

export function emptyState(): ActionState {
  return {
    [Action.Up]: false, [Action.Down]: false, [Action.Left]: false, [Action.Right]: false,
    [Action.Confirm]: false, [Action.Cancel]: false, [Action.Hint]: false,
  };
}
```

`frontend/src/input/gamepad.ts`:
```ts
import { Action, ActionState, emptyState } from "./actions";

const DEADZONE = 0.5;

export function readGamepad(gp: Gamepad): ActionState {
  const s = emptyState();
  const b = gp.buttons;
  const pressed = (i: number) => !!b[i]?.pressed;

  s[Action.Confirm] = pressed(0);
  s[Action.Cancel] = pressed(1);
  s[Action.Hint] = pressed(3);
  s[Action.Up] = pressed(12) || gp.axes[1] < -DEADZONE;
  s[Action.Down] = pressed(13) || gp.axes[1] > DEADZONE;
  s[Action.Left] = pressed(14) || gp.axes[0] < -DEADZONE;
  s[Action.Right] = pressed(15) || gp.axes[0] > DEADZONE;
  return s;
}
```

- [ ] **Step 4: Run → expect 4 PASS**

No commit.

---

### Task 6: Keyboard mapping + input service

**Files:**
- Create: `frontend/src/input/keyboard.ts`
- Create: `frontend/src/input/inputService.ts`
- Create: `frontend/tests/keyboard.test.ts`
- Create: `frontend/tests/inputService.test.ts`

The input service polls gamepads each frame, merges with keyboard state, and exposes:
(a) the current held `ActionState`, and (b) **edge events** (just-pressed) so menus advance one step per press, not per frame.

- [ ] **Step 1: Write failing tests**

`frontend/tests/keyboard.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { KeyboardTracker } from "../src/input/keyboard";
import { Action } from "../src/input/actions";

describe("KeyboardTracker", () => {
  it("maps arrows + enter + escape + h", () => {
    const k = new KeyboardTracker();
    k.handle({ type: "keydown", key: "ArrowUp" } as KeyboardEvent);
    k.handle({ type: "keydown", key: "Enter" } as KeyboardEvent);
    const s = k.state();
    expect(s[Action.Up]).toBe(true);
    expect(s[Action.Confirm]).toBe(true);
    k.handle({ type: "keyup", key: "ArrowUp" } as KeyboardEvent);
    expect(k.state()[Action.Up]).toBe(false);
  });
});
```

`frontend/tests/inputService.test.ts`:
```ts
import { describe, expect, it, vi } from "vitest";
import { InputService } from "../src/input/inputService";
import { Action } from "../src/input/actions";

describe("InputService edge detection", () => {
  it("fires justPressed once per press, not per poll", () => {
    const svc = new InputService(() => []); // no gamepads
    const fired: Action[] = [];
    svc.onPress((a) => fired.push(a));

    svc.feedKeyForTest("keydown", "Enter");
    svc.poll(); // press registered
    svc.poll(); // still held — must NOT fire again
    svc.feedKeyForTest("keyup", "Enter");
    svc.poll();
    svc.feedKeyForTest("keydown", "Enter");
    svc.poll(); // new press — fires again

    expect(fired.filter((a) => a === Action.Confirm).length).toBe(2);
  });
});
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Implement**

`frontend/src/input/keyboard.ts`:
```ts
import { Action, ActionState, emptyState } from "./actions";

const KEY_MAP: Record<string, Action> = {
  ArrowUp: Action.Up, ArrowDown: Action.Down, ArrowLeft: Action.Left, ArrowRight: Action.Right,
  w: Action.Up, s: Action.Down, a: Action.Left, d: Action.Right,
  Enter: Action.Confirm, " ": Action.Confirm,
  Escape: Action.Cancel, Backspace: Action.Cancel,
  h: Action.Hint, H: Action.Hint,
};

export class KeyboardTracker {
  private held = new Set<Action>();
  handle(e: KeyboardEvent) {
    const a = KEY_MAP[e.key];
    if (!a) return;
    if (e.type === "keydown") this.held.add(a);
    else if (e.type === "keyup") this.held.delete(a);
  }
  state(): ActionState {
    const s = emptyState();
    this.held.forEach((a) => (s[a] = true));
    return s;
  }
}
```

`frontend/src/input/inputService.ts`:
```ts
import { Action, ActionState, emptyState } from "./actions";
import { KeyboardTracker } from "./keyboard";
import { readGamepad } from "./gamepad";

type PressHandler = (a: Action) => void;
type GamepadSource = () => (Gamepad | null)[];

const ALL_ACTIONS = Object.values(Action);

export class InputService {
  private kb = new KeyboardTracker();
  private prev = emptyState();
  private current = emptyState();
  private pressHandlers: PressHandler[] = [];

  constructor(private gamepads: GamepadSource = () => navigator.getGamepads?.() ?? []) {}

  attachKeyboard(target: Window | HTMLElement = window) {
    const h = (e: Event) => this.kb.handle(e as KeyboardEvent);
    target.addEventListener("keydown", h);
    target.addEventListener("keyup", h);
    return () => {
      target.removeEventListener("keydown", h);
      target.removeEventListener("keyup", h);
    };
  }

  onPress(fn: PressHandler) { this.pressHandlers.push(fn); }

  /** test seam */
  feedKeyForTest(type: "keydown" | "keyup", key: string) {
    this.kb.handle({ type, key } as KeyboardEvent);
  }

  state(): ActionState { return this.current; }

  poll() {
    const merged = this.kb.state();
    for (const gp of this.gamepads()) {
      if (!gp) continue;
      const g = readGamepad(gp);
      for (const a of ALL_ACTIONS) merged[a] = merged[a] || g[a];
    }
    for (const a of ALL_ACTIONS) {
      if (merged[a] && !this.prev[a]) this.pressHandlers.forEach((fn) => fn(a));
    }
    this.prev = merged;
    this.current = merged;
  }
}
```

- [ ] **Step 4: Run → expect both files PASS**

No commit.

---

### Task 7: Number picker reducer (pure logic)

**Files:**
- Create: `frontend/src/numberPicker/pickerState.ts`
- Create: `frontend/tests/pickerState.test.ts`

Spec §2: horizontal strip for small answers; two-digit dial when the answer can exceed ~12. Model both as digits with a max. Left/Right move the cursor between digit positions; Up/Down change the focused digit 0–9; Confirm submits the assembled number.

- [ ] **Step 1: Write failing tests**

`frontend/tests/pickerState.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { initPicker, reducePicker, pickerValue } from "../src/numberPicker/pickerState";
import { Action } from "../src/input/actions";

describe("pickerState", () => {
  it("single-digit mode: up/down cycles 0-9 and wraps", () => {
    let st = initPicker({ maxDigits: 1 });
    st = reducePicker(st, Action.Up);
    expect(pickerValue(st)).toBe(1);
    st = reducePicker(initPicker({ maxDigits: 1, start: [0] }), Action.Down);
    expect(pickerValue(st)).toBe(9); // wrap down
  });

  it("two-digit mode: left/right move cursor, up changes focused digit", () => {
    let st = initPicker({ maxDigits: 2 }); // [0,0], cursor at 0 (tens)
    st = reducePicker(st, Action.Up);     // tens -> 1
    st = reducePicker(st, Action.Right);  // cursor -> units
    st = reducePicker(st, Action.Up);     // units -> 1
    expect(pickerValue(st)).toBe(11);
  });

  it("cursor clamps at edges", () => {
    let st = initPicker({ maxDigits: 2 });
    st = reducePicker(st, Action.Left);  // already leftmost
    expect(st.cursor).toBe(0);
    st = reducePicker(reducePicker(st, Action.Right), Action.Right); // past rightmost
    expect(st.cursor).toBe(1);
  });

  it("confirm flag set on Confirm action", () => {
    const st = reducePicker(initPicker({ maxDigits: 1 }), Action.Confirm);
    expect(st.confirmed).toBe(true);
  });
});
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Implement**

`frontend/src/numberPicker/pickerState.ts`:
```ts
import { Action } from "../input/actions";

export interface PickerState {
  digits: number[];   // most-significant first
  cursor: number;     // index into digits
  confirmed: boolean;
}

export function initPicker(opts: { maxDigits: number; start?: number[] }): PickerState {
  const digits = opts.start ?? Array(opts.maxDigits).fill(0);
  return { digits: [...digits], cursor: 0, confirmed: false };
}

export function pickerValue(st: PickerState): number {
  return st.digits.reduce((acc, d) => acc * 10 + d, 0);
}

export function reducePicker(st: PickerState, a: Action): PickerState {
  const digits = [...st.digits];
  switch (a) {
    case Action.Up:
      digits[st.cursor] = (digits[st.cursor] + 1) % 10;
      return { ...st, digits };
    case Action.Down:
      digits[st.cursor] = (digits[st.cursor] + 9) % 10;
      return { ...st, digits };
    case Action.Left:
      return { ...st, cursor: Math.max(0, st.cursor - 1) };
    case Action.Right:
      return { ...st, cursor: Math.min(st.digits.length - 1, st.cursor + 1) };
    case Action.Confirm:
      return { ...st, confirmed: true };
    default:
      return st;
  }
}
```

- [ ] **Step 4: Run → expect 4 PASS**

No commit.

---

### Task 8: Attempt retry queue (offline tolerance)

**Files:**
- Create: `frontend/src/state/retryQueue.ts`
- Create: `frontend/tests/retryQueue.test.ts`

Spec §6: a network blip must not lose an answer or block play. Queue attempts in localStorage; flush retries until the server acks. Idempotency is guaranteed server-side by `client_attempt_id`, so re-sending is safe.

- [ ] **Step 1: Write failing tests**

`frontend/tests/retryQueue.test.ts`:
```ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RetryQueue } from "../src/state/retryQueue";
import type { AttemptBody } from "../src/api/types";

const KEY = "cv_attempt_queue";
const body = (id: string): AttemptBody => ({
  client_attempt_id: id, question_id: 1, answer: 2, response_ms: 100, hints_used: 0,
});

beforeEach(() => localStorage.clear());

describe("RetryQueue", () => {
  it("persists enqueued attempts to localStorage", () => {
    const q = new RetryQueue();
    q.enqueue(body("a"));
    expect(JSON.parse(localStorage.getItem(KEY)!)).toHaveLength(1);
  });

  it("flush sends each and removes on success", async () => {
    const q = new RetryQueue();
    q.enqueue(body("a"));
    q.enqueue(body("b"));
    const send = vi.fn().mockResolvedValue(undefined);
    await q.flush(send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(KEY)).toBe("[]");
  });

  it("keeps items that fail to send", async () => {
    const q = new RetryQueue();
    q.enqueue(body("a"));
    q.enqueue(body("b"));
    const send = vi.fn()
      .mockResolvedValueOnce(undefined)            // a ok
      .mockRejectedValueOnce(new Error("offline")); // b fails
    await q.flush(send);
    const remaining = JSON.parse(localStorage.getItem(KEY)!) as AttemptBody[];
    expect(remaining.map((x) => x.client_attempt_id)).toEqual(["b"]);
  });

  it("reloads existing queue from localStorage on construction", () => {
    localStorage.setItem(KEY, JSON.stringify([body("z")]));
    const q = new RetryQueue();
    expect(q.size()).toBe(1);
  });
});
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Implement**

`frontend/src/state/retryQueue.ts`:
```ts
import type { AttemptBody } from "../api/types";

const KEY = "cv_attempt_queue";

export class RetryQueue {
  private items: AttemptBody[];

  constructor() {
    try {
      this.items = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    } catch {
      this.items = [];
    }
  }

  private persist() { localStorage.setItem(KEY, JSON.stringify(this.items)); }
  size() { return this.items.length; }

  enqueue(a: AttemptBody) {
    this.items.push(a);
    this.persist();
  }

  /** Send each queued attempt; keep any that throw. Order preserved. */
  async flush(send: (a: AttemptBody) => Promise<unknown>) {
    const keep: AttemptBody[] = [];
    for (const a of this.items) {
      try {
        await send(a);
      } catch {
        keep.push(a);
      }
    }
    this.items = keep;
    this.persist();
  }
}
```

- [ ] **Step 4: Run → expect 4 PASS**

No commit.

---

### Task 9: Focus-grid hook for React menus

**Files:**
- Create: `frontend/src/ui/useFocusGrid.ts`
- Create: `frontend/tests/useFocusGrid.test.tsx`

D-pad navigation for menus: a list of focusable item ids; Up/Down/Left/Right move focus within a column count; Confirm activates the focused item.

- [ ] **Step 1: Write failing tests**

`frontend/tests/useFocusGrid.test.tsx`:
```tsx
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useFocusGrid } from "../src/ui/useFocusGrid";
import { Action } from "../src/input/actions";

describe("useFocusGrid", () => {
  it("moves focus down within a single column and clamps", () => {
    const { result } = renderHook(() => useFocusGrid(["a", "b", "c"], 1));
    expect(result.current.focusedId).toBe("a");
    act(() => result.current.handle(Action.Down));
    expect(result.current.focusedId).toBe("b");
    act(() => { result.current.handle(Action.Down); result.current.handle(Action.Down); });
    expect(result.current.focusedId).toBe("c"); // clamped at end
  });

  it("right/left move by 1 in a 2-column grid", () => {
    const { result } = renderHook(() => useFocusGrid(["a", "b", "c", "d"], 2));
    act(() => result.current.handle(Action.Right));
    expect(result.current.focusedId).toBe("b");
    act(() => result.current.handle(Action.Down));
    expect(result.current.focusedId).toBe("d");
  });

  it("Confirm calls onActivate with focused id", () => {
    let activated = "";
    const { result } = renderHook(() => useFocusGrid(["a", "b"], 1, (id) => (activated = id)));
    act(() => { result.current.handle(Action.Down); result.current.handle(Action.Confirm); });
    expect(activated).toBe("b");
  });
});
```

- [ ] **Step 2: Run → expect FAIL**

- [ ] **Step 3: Implement**

`frontend/src/ui/useFocusGrid.ts`:
```ts
import { useCallback, useState } from "react";
import { Action } from "../input/actions";

export function useFocusGrid(ids: string[], columns: number, onActivate?: (id: string) => void) {
  const [index, setIndex] = useState(0);
  const last = ids.length - 1;

  const handle = useCallback((a: Action) => {
    setIndex((i) => {
      switch (a) {
        case Action.Up: return Math.max(0, i - columns);
        case Action.Down: return Math.min(last, i + columns);
        case Action.Left: return Math.max(0, i - 1);
        case Action.Right: return Math.min(last, i + 1);
        case Action.Confirm: onActivate?.(ids[i]); return i;
        default: return i;
      }
    });
  }, [ids, columns, last, onActivate]);

  return { focusedIndex: index, focusedId: ids[index], handle };
}
```

- [ ] **Step 4: Run → expect 3 PASS**

No commit.

---

### Task 10: Zustand store + screen router shell

**Files:**
- Create: `frontend/src/state/store.ts`
- Modify: `frontend/src/App.tsx`
- Create: `frontend/src/ui/TitleScreen.tsx`, `AvatarScreen.tsx`, `CollectionScreen.tsx`, `QuestLog.tsx` (stubs wired to store)

This task wires data flow without Phaser yet. Screens render from store; input service drives focus. Verified manually + the store has a small unit test.

- [ ] **Step 1: Store with a tiny test**

`frontend/src/state/store.ts`:
```ts
import { create } from "zustand";
import type { BootPayload } from "../api/types";

export type Screen = "title" | "avatar" | "game" | "collection";

interface GameStore {
  screen: Screen;
  boot: BootPayload | null;
  setScreen: (s: Screen) => void;
  setBoot: (b: BootPayload) => void;
  crystals: () => number;
}

export const useGame = create<GameStore>((set, get) => ({
  screen: "title",
  boot: null,
  setScreen: (screen) => set({ screen }),
  setBoot: (boot) => set({ boot }),
  crystals: () => get().boot?.profile.crystals ?? 0,
}));
```

`frontend/tests/store.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { useGame } from "../src/state/store";

describe("store", () => {
  it("setScreen + setBoot update state and crystals selector", () => {
    useGame.getState().setScreen("avatar");
    expect(useGame.getState().screen).toBe("avatar");
    useGame.getState().setBoot({ profile: { id: 1, name: "H", crystals: 7 }, companions: [], quests: [], cosmetics: [], collection: [] });
    expect(useGame.getState().crystals()).toBe(7);
  });
});
```

- [ ] **Step 2: Run store test → PASS**

- [ ] **Step 3: Screen stubs + App router**

`frontend/src/ui/TitleScreen.tsx`:
```tsx
import { useGame } from "../state/store";
export function TitleScreen() {
  const setScreen = useGame((s) => s.setScreen);
  return (
    <div className="h-full grid place-items-center text-white gap-6">
      <h1 className="text-5xl font-black">Crystal Valley</h1>
      <button className="px-6 py-3 rounded-xl bg-indigo-600 text-xl" onClick={() => setScreen("game")}>
        Play (Ⓐ)
      </button>
    </div>
  );
}
```

`AvatarScreen.tsx`, `CollectionScreen.tsx`, `QuestLog.tsx`: minimal placeholders that read `useGame((s) => s.boot)` and list cosmetics / collection / quests respectively. Each has a "Back (Ⓑ)" button calling `setScreen("game")`. (Full styling comes during polish; structure now.)

`frontend/src/App.tsx`:
```tsx
import { useEffect } from "react";
import { useGame } from "./state/store";
import { Api, apiBase } from "./api/client";
import { TitleScreen } from "./ui/TitleScreen";
import { AvatarScreen } from "./ui/AvatarScreen";
import { CollectionScreen } from "./ui/CollectionScreen";
import { PhaserGame } from "./game/PhaserGame";

const api = new Api(apiBase());

export default function App() {
  const screen = useGame((s) => s.screen);
  const setBoot = useGame((s) => s.setBoot);

  useEffect(() => { api.getProfile().then(setBoot).catch(console.error); }, [setBoot]);

  return (
    <div className="h-full">
      {screen === "title" && <TitleScreen />}
      {screen === "avatar" && <AvatarScreen />}
      {screen === "collection" && <CollectionScreen />}
      {screen === "game" && <PhaserGame api={api} />}
    </div>
  );
}
```

(Note: `PhaserGame` is created in Task 11; until then stub it as `export function PhaserGame() { return <div className="text-white p-8">Game loading…</div>; }` so the app compiles. Replace in Task 11.)

- [ ] **Step 4: Manual verify**

Run backend (`backend/run.sh`) and `cd frontend && npm run dev`. Open `:5173`: title shows; clicking Play swaps to the game stub; boot payload loads (check Network tab → `/api/profile` 200). No console errors.

No commit.

---

### Task 11: Phaser bootstrap + overworld scene

**Files:**
- Create: `frontend/src/game/config.ts`, `PhaserGame.tsx`
- Create: `frontend/src/game/scenes/BootScene.ts`, `OverworldScene.ts`
- Replace: the `PhaserGame` stub from Task 10

Uses the asset pack from Task 1. The overworld loads a Tiled JSON map, renders the hero, moves with the input service, and shows NPCs with quest markers. Talking to an NPC (Confirm in range) transitions to the challenge scene for that quest.

- [ ] **Step 1: Phaser config + React mount**

`frontend/src/game/config.ts`:
```ts
import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { OverworldScene } from "./scenes/OverworldScene";
import { ChallengeScene } from "./scenes/ChallengeScene";

export function makeConfig(parent: HTMLElement): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#7ec850",
    pixelArt: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 960, height: 540 },
    physics: { default: "arcade", arcade: { debug: false } },
    scene: [BootScene, OverworldScene, ChallengeScene],
  };
}
```

`frontend/src/game/PhaserGame.tsx`:
```tsx
import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { makeConfig } from "./config";
import { InputService } from "../input/inputService";
import type { Api } from "../api/client";

export function PhaserGame({ api }: { api: Api }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const input = new InputService();
    const detach = input.attachKeyboard(window);
    const game = new Phaser.Game(makeConfig(ref.current));
    // expose shared services to scenes via the registry
    game.registry.set("input", input);
    game.registry.set("api", api);
    return () => { detach(); game.destroy(true); };
  }, [api]);

  return <div ref={ref} className="h-full w-full" tabIndex={0} />;
}
```

- [ ] **Step 2: BootScene loads assets**

`frontend/src/game/scenes/BootScene.ts` — preload the chosen tileset image, the Tiled map JSON (`public/assets/maps/crystal_valley.json` — author this in Tiled using the Task-1 pack), and the hero + Numeri sprite atlases. On `create`, start `OverworldScene`. Use the exact frame sizes recorded in `CREDITS.md`.

```ts
import Phaser from "phaser";

export class BootScene extends Phaser.Scene {
  constructor() { super("Boot"); }
  preload() {
    this.load.image("tiles", "/assets/tiles/tileset.png");
    this.load.tilemapTiledJSON("valley", "/assets/maps/crystal_valley.json");
    this.load.spritesheet("hero", "/assets/sprites/hero.png", { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet("numeri", "/assets/sprites/numeri.png", { frameWidth: 16, frameHeight: 16 });
  }
  create() { this.scene.start("Overworld"); }
}
```

- [ ] **Step 3: OverworldScene — map, hero movement, NPCs, quest markers**

`frontend/src/game/scenes/OverworldScene.ts`:
- Build layers from the Tiled map; set a collision layer.
- Spawn the hero sprite with arcade physics; each `update`, read `input.state()` from the registry and set velocity (4/8-directional). Camera follows hero.
- Spawn Numeri as a sprite that lerps toward a point offset from the hero (float-follow).
- Place NPC sprites from a Tiled object layer named `npcs`, each object carrying a `quest_id` property. Draw a bobbing "!" marker above NPCs whose quest status (from the store's boot payload) is `available`.
- When the hero overlaps an NPC and the input service fires a `Confirm` **press** (subscribe via `input.onPress`), call `api.acceptQuest(quest_id)` then `this.scene.start("Challenge", { questId })`.
- Read the store directly (`import { useGame } from "../../state/store"`) to know quest statuses; `useGame.getState()` is fine outside React.

(Full code is long; implementer writes it following these bullets. Keep the scene under ~200 lines — if it grows past that, extract NPC handling into `overworld/npcs.ts` and report DONE_WITH_CONCERNS.)

- [ ] **Step 4: Manual playtest checklist** (no automated test — canvas)

Run backend + `npm run dev`, open on the actual TV with a controller if possible, else laptop + keyboard:
- [ ] Hero appears on the map and walks in all directions (stick/d-pad AND arrows/WASD)
- [ ] Camera follows; hero collides with water/buildings
- [ ] Numeri floats along behind the hero
- [ ] NPC with an available quest shows a bobbing "!"
- [ ] Walking up + Confirm on that NPC accepts the quest and switches to the challenge scene
- [ ] No console errors; framerate smooth at couch distance

No commit.

---

### Task 12: Challenge scene + number picker UI + 4 templates

**Files:**
- Create: `frontend/src/game/scenes/ChallengeScene.ts`
- Create: `frontend/src/game/challenge/templates.ts`, `ChallengeController.ts`
- Create: `frontend/src/ui/NumberPicker.tsx` (React overlay rendered above the canvas)

The challenge scene is side-view. It fetches a question, renders the template skin (BUILD/TRADE/REPAIR/UNLOCK), shows the question prompt, overlays the React `NumberPicker`, submits the attempt, and reacts (success animation, wrong → scaffold/auto-hint/silent difficulty drop per spec §3). When `quest_correct_count` reaches the quest's `challenge_count`, it calls `completeQuest` and returns to the overworld with a reward popup.

- [ ] **Step 1: ChallengeController (pure-ish orchestration, unit-tested)**

`frontend/src/game/challenge/ChallengeController.ts` wraps the api flow so it can be tested without Phaser:
```ts
import type { Api } from "../../api/client";
import type { Question, AttemptResult } from "../../api/types";

export class ChallengeController {
  private question: Question | null = null;
  private wrongStreak = 0;
  constructor(private api: Api, private questId: string, private genId: () => string) {}

  async next(): Promise<Question> {
    this.question = await this.api.nextChallenge(this.questId);
    this.wrongStreak = 0;
    return this.question;
  }

  /** Auto-hint policy (spec §3): offer hint after 2nd miss; level escalates with streak. */
  hintLevelForStreak(): number { return Math.min(3, this.wrongStreak); }

  async submit(answer: number, responseMs: number, hintsUsed: number): Promise<AttemptResult> {
    if (!this.question) throw new Error("no question");
    const res = await this.api.postAttempt({
      client_attempt_id: this.genId(),
      question_id: this.question.question_id,
      answer, response_ms: responseMs, hints_used: hintsUsed,
    });
    this.wrongStreak = res.correct ? 0 : this.wrongStreak + 1;
    return res;
  }

  shouldOfferHint(): boolean { return this.wrongStreak >= 2; }
}
```

`frontend/tests/challengeController.test.ts`:
```ts
import { describe, expect, it, vi } from "vitest";
import { ChallengeController } from "../src/game/challenge/ChallengeController";

const q = { question_id: 1, concept_id: "add_within_10", op: "+", presentation: "missing_b", given: { a: 9, c: 10 } };

function fakeApi(attemptResults: boolean[]) {
  let i = 0;
  return {
    nextChallenge: vi.fn().mockResolvedValue(q),
    postAttempt: vi.fn().mockImplementation(async () => ({
      correct: attemptResults[i++], quest_correct_count: 0,
      mastery: { concept_id: "x", score: 40, promoted: false, demoted: false },
    })),
  } as any;
}

describe("ChallengeController", () => {
  it("offers a hint after two consecutive misses", async () => {
    const c = new ChallengeController(fakeApi([false, false]), "q01_welcome", () => "id");
    await c.next();
    await c.submit(1, 100, 0);
    expect(c.shouldOfferHint()).toBe(false);
    await c.submit(1, 100, 0);
    expect(c.shouldOfferHint()).toBe(true);
    expect(c.hintLevelForStreak()).toBe(2);
  });

  it("resets streak on a correct answer", async () => {
    const c = new ChallengeController(fakeApi([false, false, true]), "q01_welcome", () => "id");
    await c.next();
    await c.submit(1, 100, 0); await c.submit(1, 100, 0); await c.submit(5, 100, 0);
    expect(c.shouldOfferHint()).toBe(false);
  });
});
```

Run → FAIL, implement, → 2 PASS.

- [ ] **Step 2: templates.ts — visual config per template**

`frontend/src/game/challenge/templates.ts` maps each template to a skin: background key, item sprite key, and a prompt-phrasing function turning a `Question` into kid-friendly text (the LLM will replace these strings in Plan 3; for now they are the scripted defaults).
```ts
import type { Question } from "../../api/types";

export type Template = "BUILD" | "TRADE" | "REPAIR" | "UNLOCK";

export interface TemplateSkin {
  bg: string; item: string;
  prompt: (q: Question) => string;
}

export const TEMPLATES: Record<Template, TemplateSkin> = {
  BUILD: { bg: "bg_bridge", item: "stone",
    prompt: (q) => "given" in q && "c" in q.given
      ? `The bridge needs ${q.given.c} stones. We placed ${q.given.a}. How many more?`
      : "How many stones do we need?" },
  TRADE: { bg: "bg_shop", item: "coin",
    prompt: (q) => "given" in q && "b" in q.given
      ? `The shopkeeper wants ${q.given.a} and ${q.given.b} coins. How many total?`
      : "How many coins in total?" },
  REPAIR: { bg: "bg_fence", item: "plank",
    prompt: () => "How many are missing to fix it?" },
  UNLOCK: { bg: "bg_door", item: "rune",
    prompt: () => "Solve the code to open the way!" },
};
```

- [ ] **Step 3: NumberPicker React overlay**

`frontend/src/ui/NumberPicker.tsx` renders the digits from `pickerState`, highlights the cursor, and is driven by the input service press events. It calls `onConfirm(value)` when confirmed. Single-digit answers (max given value ≤ 12) use a 1-digit strip; otherwise 2 digits. Style: large, high-contrast, couch-readable (matches the bridge mockup).

- [ ] **Step 4: ChallengeScene wires it together**

`frontend/src/game/scenes/ChallengeScene.ts`:
- On `init({ questId })`, create a `ChallengeController`; `create()` calls `next()` and renders the template skin + prompt + a count of placed/needed items.
- Mount the `NumberPicker` overlay (via a small event bridge: scene emits "show-picker" with maxDigits; `PhaserGame` renders the React overlay listening to the game's event emitter). Simpler alternative the implementer may choose: render the picker as Phaser text/sprites driven directly by `input.onPress` + `pickerState` (keeps everything in-canvas, no React bridge). **Pick the in-canvas approach if the React bridge proves fiddly** — and report which was used.
- On confirm: `controller.submit(value, ms, hintsUsed)`. Correct → play success animation, advance item count, load `next()`. Wrong → shake, reveal countable items (scaffold), and if `shouldOfferHint()` show a Numeri hint button (Ⓨ) that calls `api.hint(question_id, hintLevelForStreak())`.
- When the quest's `correct_count` (from the attempt result) reaches `challenge_count`, call `api.completeQuest(questId)`, refresh the store boot payload, show a reward popup (crystals/cosmetic/evolution), then `this.scene.start("Overworld")`.

- [ ] **Step 5: Manual playtest checklist**
- [ ] Accepting a quest opens the side-view challenge with the right skin
- [ ] Prompt text matches the question; number picker navigates with d-pad/arrows and submits with Ⓐ/Enter
- [ ] Correct answer animates + advances; the answer is NEVER shown before submitting
- [ ] Two wrong answers surface a hint; Ⓨ/H fetches Numeri's hint text
- [ ] Finishing the required count returns to the overworld with a reward popup and updated crystal count
- [ ] No console errors

No commit.

---

### Task 13: Wire menus, evolution display, retry-queue flush, end-to-end pass

**Files:**
- Modify: `frontend/src/ui/AvatarScreen.tsx`, `CollectionScreen.tsx`, `QuestLog.tsx` (full, focus-grid driven)
- Modify: `frontend/src/game/PhaserGame.tsx` (flush retry queue on reconnect)
- Create: `frontend/tests/integration.notes.md` (manual end-to-end checklist)

- [ ] **Step 1: Avatar screen (buy + equip via focus grid)** — list owned + shop cosmetics, `useFocusGrid` for navigation, Confirm equips (owned) or buys (shop, if enough crystals); reflects new crystal balance. Pull options from `useGame` boot payload; refresh after buy/equip.

- [ ] **Step 2: Collection + Quest log** — Collection renders found `collection` keys as filled vs empty slots. Quest log lists quests grouped by zone with status badges. Both focus-grid navigable, Ⓑ returns to game.

- [ ] **Step 3: Retry-queue flush** — in `PhaserGame`, instantiate one `RetryQueue`; route challenge submits through it (enqueue → attempt → on success it's effectively acked). Add a `window.addEventListener("online", () => queue.flush(send))` and a periodic flush. Surface a small "reconnecting…" indicator when the queue is non-empty.

- [ ] **Step 4: Full automated suite**

Run: `cd frontend && npx vitest run`
Expected: all unit tests pass (client, gamepad, keyboard, inputService, pickerState, retryQueue, useFocusGrid, store, challengeController).

- [ ] **Step 5: End-to-end manual checklist** (`integration.notes.md`)

With `backend/run.sh` + `npm run dev`, ideally on the TV with a controller:
- [ ] Fresh boot → title → play → overworld
- [ ] Complete q01_welcome end to end → crystals increase → next quest unlocks
- [ ] Buy a cosmetic in the avatar screen and equip it
- [ ] Reach a mastery milestone → Numeri evolution popup fires
- [ ] Kill the backend mid-challenge, answer one more, restart backend → queued attempt flushes, no lost progress
- [ ] Controller disconnect shows a pause/reconnect affordance; keyboard still works

- [ ] **Step 6: Update CREDITS.md** with final asset list. No commit (no git).

---

## What this plan leaves to Plan 3

- LLM-generated quest/NPC flavor replacing the scripted strings in `templates.ts` (fetched from `/api/pregenerate` + cached `story_flavor`).
- LLM live hints replacing scripted `/api/hint` text (the endpoint contract is unchanged; only `source` flips to `llm`).
- Music/SFX, Numeri voice (browser TTS) hookup, evolution art polish.

Frontend already calls `/api/hint` and renders `text`, so Plan 3 requires no frontend changes for hints — only the backend response improves.
