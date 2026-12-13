# Moonlit Tide Fishing

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/nimble-ibis-68/moonlit-tide-fishing/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/nimble-ibis-68/moonlit-tide-fishing/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

A cozy-but-tense fishing game under a full moon. Cast from a lantern-lit pier,
read the nibbles, hook on the plunge, and reel against fish that surge —
hold too long and the line snaps, ease off too much and they slip away.
Meet each day's coin quota before moonset to sail on to the next spot:
**Moonlit Pier → Coral Cove → Starfall Deep**, where the Moon Leviathan waits.

Everything is drawn procedurally on one canvas (no image assets, no CDN, no
build step) and every sound is synthesized with WebAudio — waves, splashes,
reel clicks, straining line and catch fanfares.

## How to play

| Action | Controls |
| --- | --- |
| Aim the cast | Mouse, or `↑` / `↓` (also `W` / `S`) |
| Cast | Hold `Space` / mouse / touch to charge power, release to throw |
| Hook | Press the instant the bobber plunges and the **!** pops |
| Reel | Hold to reel in; **release during surges** to save the line |
| Choose bait | `1` Earthworm (free) · `2` Glow Shrimp · `3` Golden Lure |
| Collection log | `L` |
| Pause | `P` or `Esc` |
| Mute | `M` |

- **Farther casts find rarer fish**, and better bait tilts the odds further.
- Striking at a nibble scares the fish — wait for the big dip.
- The tension meter's hatched red zone is where lines snap; a fully slack
  line lets the fish escape.
- 12 species from Silver Sardine to Moon Leviathan, each with rarity,
  weight and coin value. Your log tracks counts and personal bests.
- Between days, spend earnings on a Braided Line, Swift Reel or Lucky Charm.
- Each day lasts 90 seconds; miss the quota and the run ends.

## Run it

Static files only — serve the folder with anything, or use the bundled server:

```sh
node serve.ts          # http://localhost:8765/game/
```

Or simply open `game/index.html` through any static file server. The game
works fully offline.

Deterministic screenshot scenes (seeded, frozen frame) are available at
`game/index.html?shot=cover|play|catch|title` and listed in `shots.json`.

## Entry packaging

```sh
MAKEFUN_OUTPUT_DIR=/tmp/fish-out node main.ts
```

copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` via the vendored `vendor/makefun-game.ts` builder.

## Layout

- `game/index.html` — page shell
- `game/src/main.js` — game loop, scenes, art, HUD, input
- `game/src/fish.js` — species table, bait, procedural fish painter
- `game/src/audio.js` — WebAudio synth (no audio assets)
- `screenshots/` — cover, gameplay, catch card and title renders
- `main.ts` / `serve.ts` — dossier entrypoint and local dev server
