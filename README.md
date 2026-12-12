# EMBERTHREAD — a lantern maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Hoshine-yosa/best-maze-game-20261212-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Hoshine-yosa/best-maze-game-20261212-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Carry a lantern through six sunken galleries. Your glowing **thread**
remembers every corridor you walk, the **map inks in as you go**, and your
**oil burns whether you wander or not** — so a wrong turn is never free.
Find the brass key, open the gate, reach the teal door before the dark
drinks the light.

Static files under `game/`, no build step, no network requests, no assets:
every wall, flame and sound is drawn or synthesized in code. Open
`game/index.html` in desktop Chrome (or serve `game/` with any static
server). Add `?seed=1234` for a reproducible maze, `?level=4` to start deep.

## How to play

| Input | Action |
| --- | --- |
| `W A S D` / arrow keys | Move (continuous, with wall collision) |
| `Shift` | Dash (stamina bar; burns oil faster) |
| `C` or Compass button | Compass: golden arrow to the key / exit, limited charges |
| `F` or Flare button | Flare: wider lantern light + map reveal, limited charges |
| Mouse click | Walk to a corridor (pathfinds; locked gate says no) |
| `P` / `Esc` | Pause |
| `M` | Mute |
| `R` | Restart the gallery |
| `Enter` / `Space` | Confirm (start / next / retry) |

## The descent — harder for a reason

1. **First Gallery** (13×9) — thread, map, timer, steps, score.
2. **The Brass Gate** (15×11) — a locked gate on a bridge edge that truly
   cannot be walked around; its key hides off the main road.
3. **Lantern Dark** (17×11) — darkness closes in; only the lantern radius
   and the exit's teal beacon show the way. Flares push the dark back.
4. **The Warden** (19×13) — a shade patrols and hunts by corridor
   distance; a touch drinks 16 oil and 120 score.
5. **One-Way Water** (21×13) — blue one-way doors (kept only while the
   route stays solvable) and twin swap-pads.
6. **The Sunken Heart** (25×15) — everything at once, two wardens.
   Past level 6 the galleries keep growing.

Mazes are procedurally generated from a seeded RNG (recursive backtracker
+ braided loops) with graph guarantees: exit at the farthest cell, gate on
a bridge, key in the pre-gate region, embers tucked into dead ends so
detours pay (+15 oil, +150 score, every third ember +1 compass charge).
Score decays with time and steps; clearing under par and with oil to spare
pays bonuses. Best times are kept per level.

## Files

- `game/index.html` — stage, HUD panel, title/pause/win/game-over screens
- `game/style.css` — layout: maze stage + counted-run panel
- `game/src/main.js` — game state, loop, rules (oil, score, tools, win/lose)
- `game/src/maze-gen.js` — procedural galleries with solvability guarantees
- `game/src/pathfind.js` — BFS distances and shortest paths
- `game/src/levels.js` — the six galleries and the endless deepening
- `game/src/player.js` — movement, wall collision, dash, the thread
- `game/src/warden.js` — patrol/hunt AI for the shade
- `game/src/render.js` — stone, light, darkness, beacon, particles
- `game/src/minimap.js` — the map that fills as you go
- `game/src/hud.js` — timer/steps/score/oil panel and overlay screens
- `game/src/input.js` — keyboard + mouse intentions
- `game/src/audio.js` — synthesized WebAudio sound, no audio files
- `game/src/rng.js` — seeded randomness
- `game/src/shots.js` — deterministic screenshot states (`?shot=cover|play|deep|win`)
- `main.ts` — copies `game/` + `screenshots/` to `/output`, writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `shots.json` — the four screenshot recipes (first is the cover)

Run the hand-in locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
