# Salvage Tug: Kestrel Ring

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Alim-14-code/best-space-exploration-game-20261204-1200-r3/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Alim-14-code/best-space-exploration-game-20261204-1200-r3/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Pilot a salvage tug in the debris field of the ruined station Kestrel Ring.
Grapple dead ships, tow them home, sell the salvage — and mind the mass:
a heavy tow is slow and thirsty, deep-field wrecks pay best, and a debris
storm sweeps the field every ~48 seconds.

## How it plays

- **Thrust** with WASD / arrows — drift and inertia are real; mass matters.
- **Grapple** with SPACE or a mouse click — the tether is a spring, so a
  heavy wreck lags, swings and drags the tug back.
- **Tow it to Kestrel Ring** to sell. The yard pays by wreck class plus a
  deep-field bonus for wrecks far from the ring.
- **Spend credits at the yard**: Grapple Mk II+, storm shielding, aux fuel
  tank, ion drive tune, refuel, hull repair. Upgrades change the next run.
- **Hazards**: debris storms (hull damage inside the band), radiation near
  the reactor wreck, tumbling rocks, and a 5-minute shift clock.

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots are staged frames of the real game (`?shot=cover|storm|dock|deep`).

## Layout

- `game/index.html` — page and canvas
- `game/src/config.js` — tuning, economy, fiction
- `game/src/random.js` — seeded RNG
- `game/src/audio.js` — procedural WebAudio sound
- `game/src/world.js` — field generation (station, wrecks, rocks, reactor)
- `game/src/tug.js` — tug physics, grapple and tow
- `game/src/render.js` — all canvas drawing (field, HUD, radar, shop)
- `game/src/shots.js` — staged screenshot scenes
- `game/src/main.js` — loop, input, docking, storms, shop
- `main.ts` — hands game/ and screenshots/ to the grader with dossier.json

License: MIT — see LICENSE.
