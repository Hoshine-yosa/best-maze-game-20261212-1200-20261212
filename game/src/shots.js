// Deterministic screenshot states (?shot=cover|play|deep|win). Each one
// walks the lantern-bearer along the maze's real solution route to a rich
// mid-run moment — thread laid, map half inked, key held, gate open — then
// freezes the clock so the render is identical every time. These are the
// game's own states, reached through its own rules, not mock-ups.

import { cellCenter } from './maze-gen.js';

/** Index in the route where the brass gate is crossed, or -1. */
function gateCrossIndex(maze) {
  if (!maze.gate) return -1;
  for (let i = 0; i < maze.route.length - 1; i++) {
    const a = maze.route[i];
    const b = maze.route[i + 1];
    if ((a === maze.gate.a && b === maze.gate.b) || (a === maze.gate.b && b === maze.gate.a)) {
      return i;
    }
  }
  return -1;
}

/**
 * Place the player partway along the solution route with everything that
 * implies: thread, inked map, steps, time, gathered embers, key and gate.
 */
function walkRoute(api, targetIndex, { oil, extraSteps = 9 } = {}) {
  const { state, revealAround } = api;
  const { maze, player } = state;
  const route = maze.route;
  const index = Math.max(1, Math.min(route.length - 1, targetIndex));

  // Thread: densified route centres so it reads as a laid line.
  player.thread = [];
  for (let i = 0; i <= index; i++) {
    const at = cellCenter(maze, route[i]);
    if (i > 0) {
      const prev = cellCenter(maze, route[i - 1]);
      player.thread.push({ x: (prev.x + at.x) / 2, y: (prev.y + at.y) / 2 });
    }
    player.thread.push(at);
    revealAround(at.x, at.y, 2.3);
  }
  const here = cellCenter(maze, route[index]);
  const ahead = cellCenter(maze, route[Math.min(route.length - 1, index + 1)]);
  player.pos = { x: here.x, y: here.y };
  player.vel = { x: 0, y: 0 };
  const dx = ahead.x - here.x;
  const dy = ahead.y - here.y;
  const len = Math.hypot(dx, dy) || 1;
  player.facing = { x: dx / len, y: dy / len };
  state.lastCell = route[index];

  state.steps = index + extraSteps;
  state.time = state.steps * 0.58 + 4.2;
  state.oil = oil;

  // Embers the lantern has passed are gathered.
  state.embersTaken = 0;
  for (const ember of [...state.embersLeft]) {
    if (state.visited.has(ember) && state.embersTaken < 4) {
      state.embersLeft.delete(ember);
      state.embersTaken++;
    }
  }
  state.score = state.scoreFloor + state.embersTaken * 150
    + (maze.key >= 0 && route.slice(0, index + 1).includes(maze.key) ? 250 : 0)
    - state.steps - Math.round(state.time * 2);

  if (maze.key >= 0 && route.slice(0, index + 1).includes(maze.key)) {
    state.hasKey = true;
  }
  const cross = gateCrossIndex(maze);
  if (cross !== -1 && index > cross) {
    state.gateOpen = true;
    state.gateAnim = 1;
    state.score += 200;
  }
  state.objective = !maze.gate
    ? 'Reach the teal door →'
    : !state.hasKey
      ? 'Find the brass key 🗝'
      : !state.gateOpen
        ? 'Take the key to the brass gate'
        : 'Through the gate — reach the teal door →';
  return index;
}

/** Park a warden a few corridors ahead, eyes lit, for the deep shots. */
function placeWarden(api, routeIndex) {
  const { state } = api;
  if (state.wardens.length === 0) return;
  const route = state.maze.route;
  const at = route[Math.max(0, Math.min(route.length - 1, routeIndex))];
  const warden = state.wardens[0];
  warden.pos = cellCenter(state.maze, at);
  warden.hunting = true;
  warden.dormantFor = 99;
  if (state.wardens[1]) state.wardens[1].dormantFor = 99;
}

export function applyShot(name, api) {
  const { state, startLevel, hud, baseSeed } = api;
  state.now = 12.4; // fixed phase for pulses, flames and glows
  hud.el.toast.classList.remove('show');

  if (name === 'play') {
    // Level 2 in daylight: halfway to the key, compass pointing at it.
    startLevel(2, baseSeed);
    const keyIndex = state.maze.route.indexOf(state.maze.key);
    walkRoute(api, Math.floor(keyIndex * 0.62), { oil: 82 });
    state.compassTarget = state.maze.key;
    state.compassUntil = state.now + 99;
    state.compassCharges = 2;
  } else if (name === 'deep') {
    // Level 5: one-way water, a flare burning, the warden behind.
    startLevel(5, baseSeed);
    const cross = gateCrossIndex(state.maze);
    const rest = state.maze.route.length - 1 - cross;
    const index = walkRoute(api, cross + Math.floor(rest * 0.3), { oil: 54, extraSteps: 17 });
    state.flareUntil = state.now + 99;
    state.flareCharges = 2;
    api.revealAround(state.player.pos.x, state.player.pos.y, 6.5);
    placeWarden(api, index - 5);
  } else if (name === 'win') {
    // Level 3 cleared under par, confetti still in the air.
    startLevel(3, baseSeed);
    const index = walkRoute(api, state.maze.route.length - 1, { oil: 47, extraSteps: 14 });
    state.time = state.def.parTime * 0.76;
    state.score = state.scoreFloor + 1150;
    void index;
    api.winLevel();
    for (let i = 0; i < 14; i++) state.particles.update(0.028);
  } else {
    // Cover: level 4, gate open behind her, compass up, warden closing in,
    // exit beacon ahead, map half inked, oil burning down.
    startLevel(4, baseSeed);
    const cross = gateCrossIndex(state.maze);
    const rest = state.maze.route.length - 1 - cross;
    const target = Math.min(
      state.maze.route.length - 11,
      cross + Math.max(4, Math.floor(rest * 0.3)),
    );
    const index = walkRoute(api, target, { oil: 63, extraSteps: 12 });
    state.compassTarget = state.maze.exit;
    state.compassUntil = state.now + 99;
    state.compassCharges = 3;
    placeWarden(api, index + 5);
  }
  hud.el.toast.classList.remove('show');
  state.screen = name === 'win' ? 'win' : 'playing';
  if (name !== 'win') hud.showScreen(null);
}
