# PLAYTEST — MYTHIC WARS: LEGENDS COLLIDE

Playtested 30 Nov 2026 (~12:00–13:10 WIB) in headless Chromium via Playwright,
game served from `game/` on localhost. All checks used real keyboard input
through the browser except where a debug hook (`window.__MW`) was used to
jump straight to a screen — combat numbers below come from keyboard-driven
hits, not from the hooks.

## 1. Load — no JS errors

- Page loads, menu renders. Console errors: **0**, page errors: **0**,
  failed requests: **0** (all runs).

## 2. Menu flow (keyboard only)

- `J` on PLAY → mode select → `J` on 1P vs AI → character select →
  `J` picks Gatotkaca → AI picks Thor → intro → fight screen.
- Verified screen sequence: `menu → mode → select → fight`.

## 3. Combat numbers (2P mode, P2 standing still, fighters set 100px apart)

| Action | P2 HP before → after | Damage |
| --- | --- | --- |
| Light (J) | 1100 → 1058 | 42 |
| Heavy (K) | 1058 → 963 | 95 |
| Combo counter after light+heavy | — | **2 HIT COMBO** shown |
| Blocked light (P2 holding `'`) | 963 → 960 | 3 chip |
| Jump (W) | — | state `jump`, lands back on ground |
| Special projectile (Wukong, L) | 950 → 845 | 105 |
| Ultimate (Gatotkaca, O, 100 energy) | 1100 → 800 | **300** (single hit, verified) |

## 4. Round flow

- `forceKO` P2 → screen `roundEnd`, announce `FINISH!`, P1 state `win`,
  P2 state `ko`, P1 `roundsWon = 1` → auto-advance to `ROUND 2` intro
  with both fighters' HP refilled (900 / 950).
- Second KO → screen `results`, `matchWinner = wukong`, score 2 — 0.

## 5. Results + rematch

- Results screen shows: winner, match score, max combo, total damage,
  `REMATCH / CHANGE FIGHTERS / MAIN MENU`.
- `J` on REMATCH → new fight, round 1, HP full again
  (P1 900, P2 950), `roundsWon` reset to 0.

## 6. AI

- In 1P mode the AI approaches, attacks in range, blocks, retreats and
  dashes; it moved from x=760 to x=628 to close distance and attacked
  (observed state `light`). No input reading, no unavoidable damage:
  it blocks only on a random chance when the player attacks.

## 7. Screenshots

- 4 real renders, JPEG 1280×720:
  `1-cover.jpg` 83.0 KiB, `2-select.jpg` 116.6 KiB,
  `3-ultimate.jpg` 85.8 KiB, `4-victory.jpg` 83.0 KiB (all ≤ 256 KiB).

## Bugs found and fixed during playtest

1. `def.stats.height` undefined → fighter height NaN, figures drawn tiny
   and hitboxes broken. Fixed to `def.height`.
2. KO/win states reset to `idle` immediately (stale `stateDur = 0`).
   Fixed: attack-end check only runs for attack states.
3. Ultimate hit twice (melee check + cinematic resolver) = 600 damage.
   Fixed: melee check skips ultimates; now exactly 300.
4. Ultimate title overflowed the screen. Fixed: headline auto-fits width.
5. Attack poses never reached full extension (`stateT` ms used as 0..1
   progress). Fixed: progress = `stateT / stateDur`; idle/walk use
   wall-clock time.
6. Ultimate cinematic was too slow to land (~2.6 s). Tuned slow-mo
   1700 → 1000 ms, hit at t=700.
