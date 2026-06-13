# Manual Test / Playtest Checklist

A step-by-step script to run by hand before (and during) playtesting with your daughter.
Each step lists **what to do** and **what you should see (✅)**. If a step fails, note it.

Three layers: **A. Quick smoke** (5 min, confirms the game runs end-to-end),
**B. Full pass** (controller, hints, menus, failure handling, zones, victory, offline), and
**C. AI/LLM checks** (only if you've set an OpenRouter key).

---

## 0. Start the game

1. **Backend** — in a terminal:
   ```bash
   cd backend && ./run.sh
   ```
   ✅ Logs show `Uvicorn running on http://0.0.0.0:8000`. Visit `http://localhost:8000/api/health` → `{"status":"ok"}`.

2. **Frontend** — second terminal:
   ```bash
   cd frontend && npm run dev
   ```
   ✅ Shows `Local: http://localhost:5173/` and a `Network:` URL (your Mac's LAN IP).

3. **Open it.** On the laptop: `http://localhost:5173`. On the TV: the `Network:` URL.
   ✅ Title screen ([`ui/TitleScreen.tsx`](../frontend/src/ui/TitleScreen.tsx)): a sky-blue/green
   gradient with drifting ☁️ clouds and floating 💎🔮⭐, the **Crystal Valley** title, the
   subtitle "A math adventure with Numeri ✨", and a big pulsing **▶ Play  Ⓐ / Enter** button.
   No error overlay.

> Fresh start each time: stop the backend, `rm backend/game.db*`, restart. (Or run with
> `GAME_DB=/tmp/test.db ./run.sh` to keep your real save clean.) The first-run **coachmarks** and
> the **mute** setting are stored in the *browser*, not the DB — see the reset note in step A2.

---

## A. Quick smoke (keyboard, 5 minutes)

| # | Do | Expect ✅ |
|---|----|----------|
| A1 | Click **Play** (or press **Enter**) | The world appears (Tiny Swords art): a green island in blue water, a **brown-outlined sand path** winding through it, a small **blue "pawn" hero** with a soft warm rim-glow, and **Numeri** — a little round purple character with a face — floating just behind/below her. Crisp, **not** blurry/low-res. |
| A2 | First time only: the **coachmarks** pop up | A purple-bordered card with Numeri walks through 3 tips, **read aloud**: "Walk around" (◀▶▲▼), "Follow the arrow" (➤), "Press the A button" (Ⓐ). It auto-advances; **Enter/Ⓐ** = next, **Esc/Ⓑ** = skip. Ends on "Let's go!". *(Shown once — gated by `localStorage` key `cv_coach_seen`. To see it again: in DevTools console run `localStorage.clear()` then reload.)* |
| A3 | Hold **→** then **←**, **↑**, **↓** | Hero runs each direction (faces left/right; kicks up dust); camera follows; Numeri trails behind; she **can only walk on the sand path** and stops at grass/trees/buildings (the path edge is outlined so "where can I walk" is clear) |
| A4 | Look above the hero and at the buildings | A floating **yellow waypoint arrow** hovers over the hero and points toward the nearest active quest building. Active quest buildings show a bobbing yellow **"!"** and a **golden glow** at their base. The top-center **objective chip** shows Numeri + "Find" + the target's name pill + ›››+ a green **Ⓐ** (and reads the objective aloud). |
| A5 | Follow the arrow to the glowing building. When close, an **Ⓐ** prompt pops above it | Standing next to a lit building, an on-building **Ⓐ** badge appears (the floating arrow hides once you're there) |
| A6 | Press **Enter / Ⓐ** at the lit building | A full-screen challenge overlay opens: a themed title + emoji (e.g. "🌉 Build the Bridge"), a row of progress **gems** (diamonds), Numeri + a **word-problem speech bubble** (also read aloud), emoji counters, a number line with a hopping frog, a big number box, and a controls line "◀▶ move  ▲▼ change  Ⓐ submit  Ⓨ ask Numeri  Ⓑ leave" |
| A7 | Read the question. Enter the answer: **→** to move between digits, **↑/↓** to change a digit, **Enter** to submit | On correct: "Yes! You did it!" in green, confetti, the frog lands on the ⭐ goal, a progress gem fills, and the next question appears |
| A8 | Solve the remaining questions for that quest | Progress fills all gems, then a **Quest complete!** popup: a **star rating** (1–3 ⭐), **+N 💎** crystals, and (on some quests) a **🎁 New: …** cosmetic card; then you're back in the world |
| A9 | Look at the world after returning | The completed building's "!"/glow is gone; the **next quest building lights up** (its "!" + glow appear, and the waypoint arrow now points there) |

If A1–A9 all pass, the core loop works.

---

## B. Full pass

### B1. Controller (the real target — needs a physical pad)
Connect the Xbox/DualSense via Bluetooth, open the game in the browser, and **press any
button once** (the browser won't see the pad until you do).

| Do | Expect ✅ |
|----|----------|
| On the title screen, press **A** | Game starts (no mouse needed) |
| Move with **left stick** and the **D-pad** | Hero runs in all directions both ways |
| Press **A** at a lit (glowing) building with the on-building Ⓐ prompt | Quest challenge opens |
| In the challenge: **D-pad ◀▶** | The highlighted digit box moves |
| **D-pad ▲▼** | The highlighted digit counts up/down (wraps 9→0); a tick sound plays |
| Press **A** | Submits the answer |
| Press **Y** | A hint from Numeri appears |
| Press **B** | Backs out of the challenge to the world |
| Press **Start** | Pause menu opens |

⚠️ **If any button does the wrong thing, write down which button + what it did.** The mapping
assumes the W3C "standard" layout (A/B/X/Y, Start = button 9); most Xbox/DualSense pads match,
but report anything off so it can be remapped.

### B2. The math is always right
| Do | Expect ✅ |
|----|----------|
| Deliberately enter a **wrong** answer and submit | "So close — try again!" in orange, a little screen shake, **no progress gem fills**, same question stays, picker resets |
| Enter the **correct** answer | "Yes! You did it!", a gem fills |
| Try several questions across a quest | Every "correct" is genuinely correct (do the math yourself to confirm) and the game never marks a right answer wrong |

### B3. No-game-over / frustration handling
| Do | Expect ✅ |
|----|----------|
| Get the **same** question wrong **twice** | After the 2nd miss, a pulsing "Press Ⓨ and Numeri will help!" prompt appears |
| Press **Y / H** | Numeri gives a gentle hint (low level first; more help if you keep asking) |
| Keep getting it wrong | It never shows "Game Over" or kicks you out — the same question stays and you can always retry |

> After a wrong answer the game also asks the coach for a short, warm **tip about that specific
> slip** (shown as a "✨ Numeri:" bubble and read aloud). With no LLM key this still works via the
> scripted fallback.

### B4. Hints ladder
Hint level follows your wrong-streak (1 → 2 → 3, capped at 3). Press **Y** repeatedly across misses.
| Do | Expect ✅ |
|----|----------|
| Ask for a hint at level 1 (first miss) | A nudge with **no numbers** (e.g. "Count up from what you already have!") |
| Ask again at level 2 | A strategy hint (still doesn't state the answer) |
| Ask again at level 3 | A full walkthrough that **does** state the answer |

### B5. Rewards & progression
| Do | Expect ✅ |
|----|----------|
| Finish a quest | Reward popup shows a 1–3 ⭐ star rating, **+N 💎** crystals, and a cosmetic 🎁 card on quests that grant one |
| Note the crystal count | Top-left **💎** chip (and the menu) reflects the new total |
| Collect **gems** while exploring | Walking over a glowing path gem pops it up; the top-left **✨** sparkle chip bumps (with a little scale pop) and Numeri does a happy bounce |
| Finish quests over time | Numeri can evolve ("✨ Numeri grew stronger!" on the reward popup) |

### B6. HUD & read-aloud
| Do | Expect ✅ |
|----|----------|
| Look top-left in the world | Two chips: **✨ {sparkles}** and **💎 {crystals}** |
| Look bottom-center | A **zone ribbon**: one dot per zone (green = complete, yellow + glow = current, dim = locked) plus the current zone's name and `done/total` quest count (e.g. "Sunny Meadow · 1/4") |
| Look top-right | A round **🔊** button ([`ui/MuteButton.tsx`](../frontend/src/ui/MuteButton.tsx)) |
| Tap the **🔊** button | It toggles to **🔇** and Numeri's voice stops; tap again to re-enable. The choice persists across reloads (`localStorage` key `cv_muted`) |
| With read-aloud **on**, change the objective / open a word problem / take a hint | The text is spoken in Numeri's voice (browser SpeechSynthesis; UI glyphs like Ⓐ/💎 are stripped before speaking) |

### B7. Pause menu (controller-navigable)
| Do | Expect ✅ |
|----|----------|
| Press **Start/M** in the world | Menu: Avatar / Collection / Quests / Resume Game; "Avatar" highlighted |
| **D-pad/↓** down a couple times | Highlight moves **exactly one** item per press (not skipping) |
| Select **Quests** (**A/Enter**) | Quest Log lists quests with status (Available / Active / Locked; completed show progress) |
| Press **B/Esc** | Back to the menu |
| Select **Collection** | Shows found items (or "Nothing collected yet") |
| Select **Avatar** | Lists owned cosmetics; the focused one says "Press Ⓐ to equip"; pressing **A** equips it |
| Select **Resume Game** (or press **B/M**) | Back to the world where you left off |

### B8. Zones & victory
The world has **3 zones**. Finishing every quest in a zone spawns a **portal** (Zone 1 → 2 → 3);
finishing Zone 3 shows the **victory screen**.
| Do | Expect ✅ |
|----|----------|
| Complete **all** quests in the current zone | A glowing cyan **⬡ Portal ⬡** appears (with a screen flash + sound); the zone ribbon dot turns green |
| Walk to the portal and press **Ⓐ** | A little shake, fade to black, then the **next zone** loads (fade in, new map/music). The hero starts at the new zone's entrance |
| Repeat through Zone 3, then complete Zone 3's last quest | The **Victory screen** ([`ui/VictoryScreen.tsx`](../frontend/src/ui/VictoryScreen.tsx)) appears: confetti + fanfare, a proud Numeri, "**You did it!**", "Sunny Meadow ✓ River Crossing ✓ Crystal Cave ✓", tallies (💎 crystals / ✨ Numeri level / 🏅 treasures), the collected-sticker board, and "Press Ⓐ / Enter to play again" |
| Press **Ⓐ / Enter** on the victory screen | Returns to the title screen |

> To reach the portal/victory quickly for testing you can drive the store from the DevTools console
> (DEV builds expose `window.__game` and `window.__api`).

### B9. World detail (Zone 1 — "Sunny Meadow")
Zone 1 is built as **5 themed regions** along the path ([`game/overworld/zone1Map.ts`](../frontend/src/game/overworld/zone1Map.ts)).
Eye-check that they're populated and lively:
| Region | Should contain |
|--------|----------------|
| 1 · Cozy Village | Castle (quest hub), bakery with rising **smoke**, a tower, flowers, hopping **rabbits** |
| 2 · Enchanted Forest | Wizard hut + floating **fairy lights**, a treehouse, colored **mushrooms**, rabbits + a **duck**, the Farmhouse (quest hub) |
| 3 · Sunny Meadow | A **windmill** with turning blades, a music house with floating **🎵 notes**, cherry-blossom trees, **butterflies**, grazing **sheep**, the Shop (quest hub) |
| 4 · Crystal Brook | A **pond** with **ducks**, a **fox**, crystal formations, bridge stones |
| 5 · Starlight Point | The **Lighthouse** (quest hub) with a sweeping **beam**, a **rainbow** arch, an orange "baby dragon", twinkling **stars** |

The creatures and set-pieces (rabbit/duck/bird/fox/butterfly, mushroom/gem/star/rainbow/pond/fairy
light, windmill blades/lighthouse beam/smoke/music notes) are **hand-drawn animated vectors**, not
sprites — they should gently move/twinkle on their own.
✅ Roughly fourteen **glowing collectible gems** sit on the path; only these (with a pulsing halo)
are grabbable — scenery gems are not.

### B10. Resume / robustness
| Do | Expect ✅ |
|----|----------|
| Start a challenge, then **reload the browser tab** mid-question | After reload + Play, you can re-enter the quest; server-side progress isn't lost |
| Stop the **backend** mid-play, answer one more, restart the backend | The game doesn't crash; queued attempts sync on reconnect (no lost progress) |
| Disconnect the **controller** mid-play | Keyboard still works; reconnecting + pressing a button resumes pad control |

### B11. Console hygiene (optional, technical)
Open the browser devtools Console while doing A1–A9.
✅ No red errors during normal play. (A one-off LangChain/Phaser *warning* is fine. Note: audio
asset loads are intentionally disabled, so there should be no missing-audio errors either.)

---

## C. AI / LLM checks (only if `OPENROUTER_API_KEY` is set in `backend/.env`)

The LLM's real jobs are the **word problems** and the **mistake tips**, plus the hint text and NPC
flavor. All have scripted fallbacks, so the game never hangs waiting on the model.

| Do | Expect ✅ |
|----|----------|
| `curl -X POST localhost:8000/api/pregenerate -H 'content-type: application/json' -d '{}'` | Returns `{"generated":N,"skipped":0}` the first time, then `{"generated":0,"skipped":N}` on a repeat (same N) |
| Start a quest after pregenerate | The word-problem bubble feels more varied/themed/playful, and is read aloud |
| Get a question **wrong** | A warm, specific **tip** about that slip appears as a "✨ Numeri:" bubble (the `/api/diagnose` coach) |
| Ask for a hint (**Y**) | Hint text reads naturally and child-friendly; at levels 1–2 it **never** contains the answer number |
| Turn off Wi-Fi, then ask for a hint / start a quest | You still get a (scripted) hint / word problem instantly — the game never hangs |

> Safety property to spot-check: a level-1 or level-2 hint must never just tell the answer.
> If it ever does, note the exact question + hint text — that's a real bug.

---

## What to write down when something's off
For any failed step: **step number, what you did, what you saw, and (if visible) any red
console error.** For controller issues: **which physical button** and **what it triggered**.
That's enough to fix it fast.

## The real test
Beyond this checklist: **does she keep playing, and does she ask to play again?** Note where
she lights up, where she gets stuck or bored, and whether the math felt like play or like
homework. That feedback drives what to build next.
