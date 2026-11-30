# MYTHIC WARS: LEGENDS COLLIDE

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/belski21-growl/makefun-best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/belski21-growl/makefun-best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

**Legends collide. Only one will rise.**

A complete, playable 1v1 fighting game for the make.fun bounty
[best-two-player-fighting-game-20261129-1200](https://make.fun/c/best-two-player-fighting-game-20261129-1200/kit).
Four mythological fighters — Gatotkaca (Indonesia), Sun Wukong (China),
Anubis (Egypt), Thor (Norse) — battle in THE ETERNAL ARENA under a
crimson moon. Best of three rounds, combos, specials, cinematic ultimates,
a fair AI opponent, and local 2-player on one keyboard.

## Play

Serve `game/` with any static server and open `index.html` in desktop Chrome:

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

No build step, no network — Three.js r187 (vendored under `game/vendor/`)
renders the fight in WebGL, with procedural 3D fighters, a 3D Eternal
Arena, and procedural WebAudio sound effects. All art is built from code.

## Controls

| Action | Player 1 | Player 2 (local 2P) |
| --- | --- | --- |
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Crouch | S | ↓ |
| Light attack | J | , |
| Heavy attack | K | . |
| Special (20 energy) | L | / |
| Block | U | ' |
| Dash | I | Right Shift |
| Ultimate (100 energy) | O | Enter |

Mouse also works on menus and character select. `M` toggles sound.

## The fighters

| Fighter | Origin | Style | Power | Ultimate |
| --- | --- | --- | --- | --- |
| Gatotkaca | Indonesia | Heavy aerial striker | Thunder | Thunderbolt of Pringgadani |
| Sun Wukong | China | Fast staff trickster | Celestial fire | 72 Transformations |
| Anubis | Egypt | Shadow counter-striker | Underworld | Judgment of the Underworld |
| Thor | Norse | Heavy hammer bruiser | Storm | Ragnarok Hammerfall |

Light chains into heavy into special for combos (2 HIT COMBO, 3 HIT COMBO…).
Blocking stops damage except a small chip. Win 2 rounds to take the match.

## Structure

- `game/index.html` — page shell + import map (`three` → vendored build)
- `game/src/main.mjs` — renderer / camera / lights / loop / 3D portraits
- `game/src/data.mjs` — roster data, attack numbers, pose state machine
- `game/src/fighter3d.mjs` — procedural articulated 3D fighters + weapons
- `game/src/arena3d.mjs` — The Eternal Arena (pillars, moon, embers, fog)
- `game/src/effects3d.mjs` — hit sparks, lightning, shockwaves, screen shake
- `game/src/game.mjs` — main loop, combat engine, screens, rounds, results
- `game/src/ui.mjs` — DOM HUD (health / energy / timer / combo) + screens
- `game/src/input.mjs` — keyboard state + P1/P2 maps
- `game/src/ai.mjs` — fair AI opponent (approach / attack / block / retreat)
- `game/src/audio.mjs` — procedural WebAudio SFX + ambient music
- `main.ts` — hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)

Screenshots in `screenshots/` are real renders of the game in a browser.
Playtest log: `PLAYTEST.md`.

## License

MIT — see [LICENSE](LICENSE).
