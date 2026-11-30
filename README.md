# MYTHIC WARS: LEGENDS COLLIDE

![Mythic Wars](https://img.shields.io/badge/MYTHIC%20WARS-LEGENDS%20COLLIDE-crimson?style=for-the-badge)
![Fighters](https://img.shields.io/badge/fighters-4%20mythic%20legends-gold?style=for-the-badge)
![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)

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

No build step, no network, no libraries — pure Canvas 2D + procedural
WebAudio sound effects. All art is drawn from code.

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

- `game/index.html` — page shell
- `game/src/input.js` — keyboard state + P1/P2 maps
- `game/src/fighters.js` — roster data + procedural fighter drawing
- `game/src/ai.js` — fair AI opponent (approach / attack / block / retreat)
- `game/src/arena.js` — The Eternal Arena backdrop
- `game/src/effects.js` — hit sparks, lightning, shockwaves, screen shake
- `game/src/hud.js` — health / energy / timer / combo HUD
- `game/src/audio.js` — procedural WebAudio SFX + ambient music
- `game/src/game.js` — main loop, combat engine, screens, rounds, results
- `main.ts` — hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)

Screenshots in `screenshots/` are real renders of the game in a browser.
Playtest log: `PLAYTEST.md`.

## License

MIT — see [LICENSE](LICENSE).
