# Dawn Valley Run

[![Make the best flight game](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/adhiejoey/makefun-best-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/adhiejoey/makefun-best-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A bush plane at dawn in a snowy mountain valley. Fly through five rings,
then line up on a short mountain runway and land — with fuel, flaps and a
crosswind to think about.

## Play

Serve `game/` with any static server and open it in a desktop browser:

```
node serve.ts
```

Then open http://localhost:8080. No network requests, no build step.

- **Arrow keys / WASD** — pitch and bank
- **Mouse** — steer (drag to turn)
- **Up / Down** — throttle (also drag the THR lever on the right)
- **F** — flaps, **C** — chase / cockpit camera, **P** — pause, **M** — mute

Fly through all five rings (250 points each), then land on the runway
before your fuel runs out. A smooth touchdown on the strip scores a
landing bonus; a hard hit or a mountain costs you the plane.

## What is in the game

- A custom WebGL renderer (no engine): dawn sky dome, procedural snowy
  terrain, a pine forest, a river, mist, and the red-and-cream bush plane.
- A real cockpit: airspeed and altimeter dials, an artificial horizon, fuel
  and RPM gauges, a heading tape, and a throttle lever — all lit, all live.
- Arcade flight physics with stall, banked turns, flaps, fuel burn and
  landing-vs-crash detection.
- Synthesised WebAudio sound: engine hum, wind, ring chimes, crash thud.
- Four missions in one sortie: rings, then the runway. Two cameras.

## Files

- `game/index.html` — the page; `game/src/main.js` — the game loop and states
- `game/src/config.js` — tuning; `random.js` — seeded noise; `world.js` — terrain, forest, runway, rings
- `game/src/physics.js` — flight model; `render3d.js` — WebGL renderer and cameras
- `game/src/cockpit.js` — instruments and HUD; `input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised sound; `shots.js` — screenshot staging
- `main.ts` — the hand-in program (copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library)
- `screenshots/` — real renders of the game: cover (cockpit, ring ahead),
  chase view, final approach, title screen

## Entry

Built for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261126-0057)
(`best-flight-game-20261126-0057`). MIT licensed.
