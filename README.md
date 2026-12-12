# 🏮 LANTERN ATLAS

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/CleoGloria/maze-game-01/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/CleoGloria/maze-game-01/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entered in [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200) on make.fun.

**Your lantern inks the atlas — every corridor you light is drawn onto the map for good.**

A complete, original maze game that plays offline in a desktop browser from
static files. You are the cartographer: chart twelve labyrinths across four
realms, fetch brass keys from dead ends, open locked gates, stun hunting
keepers with a lantern flare, and reach the golden **EXIT** door — every run
timed and step-counted against par.

## The game

- **12 charts, 4 realms** — Verdigris Hedge, Ember Vaults, Tideglass Deep and
  Starfall Observatory, three charts each, growing from 13×9 to 31×19 cells.
- **3 maze carvers** — recursive backtracker (long winding rivers), Prim
  (branch-grown) and Kruskal (weave-stitched) rotate per chart, so no two
  labyrinths feel carved the same way. Every chart is seeded, solvable, and
  fair: each brass key hides in a region reachable before its gate.
- **The atlas fills as you go** — lantern light inks explored corridors onto
  the parchment map at right, dead ends included. Percent mapped is scored.
- **Brass keys & locked gates** block the short way and force detours;
  opening a gate inks a checkpoint.
- **Hunting keepers** patrol and chase within 4 corridors. A touch costs a
  heart (3 per chart) and returns you to your checkpoint. Your tool against
  them: the **lantern flare** (Space) stuns keepers within 3 corridors for
  3.5 s on a 6 s cooldown — sprint past while they reel.
- **Thorn snares** slow your boots, **star shards** are worth +150, and
  **lantern oil** widens your light and ink for 14 s.
- **Timed and counted** — timer and step counter with par values on screen;
  beat both pars for a bonus and chase S/A/B/C ratings. Campaign progress and
  best score persist in `localStorage`.
- **Endless Atlas mode** — chart after chart, growing and hardening, until
  the lantern dies.

## Controls

| Input | Action |
|---|---|
| WASD / arrow keys | Move (turns buffer at junctions) |
| Shift | Sprint (stamina bar) |
| Space | Lantern flare — stun nearby keepers |
| Mouse hover | Preview a route |
| Mouse click | Walk to that corridor (pathfinding) |
| P / Esc | Pause |
| H | Help |
| M | Mute |
| R | Restart chart |

## Run it

No build step, no network, no assets — all art is canvas code and all sound
is WebAudio synthesis.

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static file server.

## Source layout — one job per file

| File | Job |
|---|---|
| `game/src/config.js` | Realms, the 12 charts, tuning numbers, palettes |
| `game/src/random.js` | Seeded RNG (same seed, same chart) |
| `game/src/maze.js` | 3 maze carvers, BFS pathfinding, fair placement of exit/keys/gates/keepers |
| `game/src/state.js` | The run: movement + collision, lantern inking, keys/gates, keeper AI, flare, snares, pickups, timer/steps, par rating, scoring |
| `game/src/render.js` | Canvas art: maze under lantern light, filling atlas panel, HUD, menu/results/help |
| `game/src/input.js` | Keyboard + mouse, direction buffering, click-to-path |
| `game/src/audio.js` | WebAudio synth: steps, ink, keys, gates, flare, fanfare, ambient hum |
| `game/src/shots.js` | Screenshot scenes staged by a pathfinding autopilot playing the real rules |
| `game/src/main.js` | Boot, fixed-step loop, campaign progress, screen flow |
| `main.ts` | Hands the game in: copies `game/` + `screenshots/` to `/output`, writes `dossier.json` |
| `vendor/makefun-game.ts` | The kit's dossier library, unchanged |

## License

MIT — see [LICENSE](LICENSE).
