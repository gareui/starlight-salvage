# Starlight Salvage

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/gareui/starlight-salvage/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/gareui/starlight-salvage/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starlight Salvage** is a space exploration game about a salvage pilot, Rook Venn, working the dead Kestrel Reach. Six worlds wait out there — a lava world, an ocean world, a mined-out rock, a crystal ice world, a derelict station and a gate nobody admits building. Your contract: chart all six, recover three alien artifacts, and dock at Harbor Station before the 6:00 clock runs out.

The twist is the route. Your ship drifts — thrust is the only thing that spends fuel, and fuel is the only thing that buys distance. Scan a world first (E) to learn what it hides: its resource, its credits, and whether an artifact waits below. Docking (SPACE) salvages the resource and tops up your tanks, but Hollow hides its artifact in a deep cache that only a scan reveals, and the asteroid belt between Hollow and Glimmer charges 12 hull a hit. Run dry far from Harbor and the Kestrel drifts dark; run the clock out and the contract is void. Come home with everything and the time bonus is yours.

![Starlight Salvage gameplay](screenshots/2-play.jpg)

## How to play

1. **Fly.** W / ↑ thrust, A / D steer, S brake. Drift is real: burn early, coast late, and let a world's gravity bend your path.
2. **Scan.** Press E near a world (430u). A scan reveals its resource and credits — and hidden caches, like the one under Hollow.
3. **Dock.** Press SPACE inside a world's ring to salvage it: credits, fuel and a charted world. Three worlds hide alien artifacts worth 150 cr each.
4. **Come home.** With 6/6 charted and 3/3 artifacts, dock at Harbor Station to close the contract. Time left pays +2 cr a second.

Lose the ship three ways: fuel hits zero (adrift), hull hits zero (the belt), or the 6:00 clock runs out. Click any world to mark it as your nav target; the gold line shows the way. M mutes the sound, P pauses, H opens the how-to-play panel.

## Run it

```sh
node serve.ts
```

The game is plain HTML and ES modules in `game/`, no network requests and no external assets. Open <http://localhost:8080> in a desktop browser. To produce the hand-in instead: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=pngfa4ya&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
