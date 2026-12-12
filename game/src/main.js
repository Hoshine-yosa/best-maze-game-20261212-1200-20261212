// EMBERTHREAD — a lantern maze. Carry the light through six sunken
// galleries: the thread remembers, the map inks in as you walk, oil burns
// while you wander, and the Warden patrols the dark. This file owns the
// game state and the loop; each system it drives lives in its own module.

import { levelDef, LEVELS } from './levels.js';
import { generateMaze, neighborsOf, cellCenter, cellX, cellY } from './maze-gen.js';
import { findPath } from './pathfind.js';
import { Player, wallBoxes, doorBox } from './player.js';
import { Warden } from './warden.js';
import { Renderer, Particles } from './render.js';
import { drawMinimap } from './minimap.js';
import { Input } from './input.js';
import { LanternAudio } from './audio.js';
import { Hud, formatTime, formatPar } from './hud.js';
import { makeRng, queryInt } from './rng.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const baseSeed = queryInt(params, 'seed', 20261212);
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const minimapCanvas = document.getElementById('minimap');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new LanternAudio();

const state = {
  screen: 'title', // title | playing | paused | win | over
  level: 1,
  def: levelDef(1),
  maze: null,
  player: null,
  wardens: [],
  particles: new Particles(),
  visited: new Set(),
  embersLeft: new Set(),
  embersTaken: 0,
  hasKey: false,
  gateOpen: false,
  gateAnim: 0,
  objective: '',
  now: 0,
  time: 0,
  steps: 0,
  score: 0,
  scoreFloor: 0,
  carryScore: 0,
  oil: 100,
  compassCharges: 0,
  flareCharges: 0,
  compassUntil: -1,
  compassTarget: -1,
  flareUntil: -1,
  bestTime: null,
  hoverCell: null,
  hoverReachable: false,
  shake: 0,
  hurtFlash: 0,
  padCooldown: 0,
  wardenWarnAt: 0,
  frozen: false,
  solids: [],
  lastCell: -1,
};

const hud = new Hud({
  start: () => { audio.unlock(); startLevel(1, baseSeed); },
  startLevel: (level) => { audio.unlock(); state.carryScore = 0; startLevel(level, baseSeed); },
  resume: () => setPaused(false),
  restart: () => { audio.unlock(); startLevel(state.level, baseSeed); },
  next: () => { audio.unlock(); startLevel(state.level + 1, baseSeed); },
  compass: () => useCompass(),
  flare: () => useFlare(),
  pause: () => togglePause(),
  mute: () => toggleMute(),
});
hud.buildLevelButtons(LEVELS.length, LEVELS.map((l) => l.name.replace(/^The /, '')));

/** Ink the map around a world position: cells the lantern has reached. */
function revealAround(x, y, radius) {
  const { maze, visited } = state;
  const minX = Math.max(0, Math.floor(x - radius));
  const maxX = Math.min(maze.cols - 1, Math.ceil(x + radius));
  const minY = Math.max(0, Math.floor(y - radius));
  const maxY = Math.min(maze.rows - 1, Math.ceil(y + radius));
  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      if (Math.hypot(cx + 0.5 - x, cy + 0.5 - y) <= radius) {
        visited.add(cy * maze.cols + cx);
      }
    }
  }
}

function currentObjective() {
  const { maze, hasKey, gateOpen } = state;
  if (!maze.gate) return 'Reach the teal door →';
  if (!hasKey && !gateOpen) return 'Find the brass key 🗝';
  if (hasKey && !gateOpen) return 'Take the key to the brass gate';
  return 'Through the gate — reach the teal door →';
}

function bestTimeFor(level) {
  try {
    const raw = localStorage.getItem(`emberthread-best-${level}`);
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

function saveBestTime(level, seconds) {
  try {
    const previous = bestTimeFor(level);
    if (previous === null || seconds < previous) {
      localStorage.setItem(`emberthread-best-${level}`, String(seconds));
      return seconds;
    }
    return previous;
  } catch {
    return seconds;
  }
}

/** Build a fresh gallery and put the lantern-bearer at its entrance. */
function startLevel(level, seed) {
  const def = levelDef(level);
  const maze = generateMaze(def, seed);
  const rng = makeRng(`${seed}:wardens:${level}`);
  state.level = level;
  state.def = def;
  state.maze = maze;
  state.player = new Player(cellCenter(maze, maze.start));
  state.wardens = maze.wardenSpawns.map(
    (spawn, i) => new Warden(maze, spawn, makeRng(`${seed}:warden:${level}:${i}`), 1 + level * 0.03),
  );
  state.particles = new Particles();
  state.visited = new Set();
  state.embersLeft = new Set(maze.embers);
  state.embersTaken = 0;
  state.hasKey = false;
  state.gateOpen = false;
  state.gateAnim = 0;
  state.time = 0;
  state.steps = 0;
  state.scoreFloor = state.carryScore;
  state.score = state.carryScore;
  state.oil = 100;
  state.compassCharges = def.compass;
  state.flareCharges = def.flares;
  state.compassUntil = -1;
  state.flareUntil = -1;
  state.bestTime = bestTimeFor(level);
  state.shake = 0;
  state.hurtFlash = 0;
  state.padCooldown = 0;
  state.lastCell = maze.start;
  state.solids = wallBoxes(maze);
  state.objective = currentObjective();
  revealAround(state.player.pos.x, state.player.pos.y, 2.3);
  state.screen = 'playing';
  hud.showScreen(null);
  hud.toast(`Level ${level} · ${def.name} — ${def.lesson}`, 3400);
  void rng;
}

/** This frame's solid boxes: stone, plus the shut gate and one-way doors. */
function frameSolids() {
  const { maze, player } = state;
  const solids = state.solids.slice();
  if (maze.gate && !state.gateOpen) solids.push(doorBox(maze, maze.gate.a, maze.gate.b));
  for (const door of maze.oneways.values()) {
    const from = cellCenter(maze, door.from);
    const to = cellCenter(maze, door.to);
    const midX = (from.x + to.x) / 2;
    const midY = (from.y + to.y) / 2;
    const side = (player.pos.x - midX) * (to.x - from.x)
      + (player.pos.y - midY) * (to.y - from.y);
    // Solid only from the far side: you may flow through, never back.
    if (side > 0.02) solids.push(doorBox(maze, door.from, door.to));
  }
  return solids;
}

function playerCell() {
  const { maze, player } = state;
  const x = Math.max(0, Math.min(maze.cols - 1, player.cellX));
  const y = Math.max(0, Math.min(maze.rows - 1, player.cellY));
  return y * maze.cols + x;
}

function addScore(points) {
  state.score = Math.max(state.scoreFloor, state.score + points);
}

/** Everything that happens because the player entered a new cell. */
function onEnterCell(cell) {
  const { maze, player } = state;
  if (state.embersLeft.has(cell)) {
    state.embersLeft.delete(cell);
    state.embersTaken++;
    state.oil = Math.min(100, state.oil + 15);
    addScore(150);
    if (state.embersTaken % 3 === 0) {
      state.compassCharges++;
      hud.toast('Ember! +15 oil · +150 · +1 compass charge');
    } else {
      hud.toast('Ember! +15 oil · +150');
    }
    audio.ember();
    state.particles.burst(player.pos.x, player.pos.y, { count: 20, color: ['#ffb84d', '#ff9a3d', '#fff3c4'] });
  }
  if (maze.key >= 0 && cell === maze.key && !state.hasKey) {
    state.hasKey = true;
    addScore(250);
    state.objective = currentObjective();
    hud.toast('Brass key taken! Now the gate 🗝');
    audio.key();
    state.particles.burst(player.pos.x, player.pos.y, { count: 26, color: ['#ffd24d', '#fff3c4'] });
  }
  if (maze.pads && state.padCooldown <= 0 && maze.pads.includes(cell)) {
    const other = maze.pads[0] === cell ? maze.pads[1] : maze.pads[0];
    const landing = cellCenter(maze, other);
    state.particles.burst(player.pos.x, player.pos.y, { count: 22, color: ['#b78bff', '#e6d4ff'] });
    player.pos = { x: landing.x, y: landing.y };
    player.vel = { x: 0, y: 0 };
    player.stopWalking();
    player.thread.push({ x: landing.x, y: landing.y, break: true });
    state.padCooldown = 1.4;
    state.lastCell = other;
    revealAround(landing.x, landing.y, 2.3);
    audio.pad();
    hud.toast('The pads swap you across the gallery');
    state.particles.ring(landing.x, landing.y, '#b78bff');
    return;
  }
  if (cell === maze.exit) winLevel();
}

/** The brass gate opens when the key-bearer comes close. */
function checkGate() {
  const { maze, player } = state;
  if (!maze.gate || state.gateOpen) return;
  const a = cellCenter(maze, maze.gate.a);
  const b = cellCenter(maze, maze.gate.b);
  const midX = (a.x + b.x) / 2;
  const midY = (a.y + b.y) / 2;
  const near = Math.hypot(player.pos.x - midX, player.pos.y - midY) < 0.95;
  if (!near) return;
  if (state.hasKey) {
    state.gateOpen = true;
    state.objective = currentObjective();
    addScore(200);
    hud.toast('The brass gate swings open!');
    audio.gate();
    state.particles.burst(midX, midY, { count: 24, color: ['#e8b64c', '#fff3c4'] });
  } else if (state.now - (state.lockedToastAt ?? -9) > 3) {
    state.lockedToastAt = state.now;
    hud.toast('Locked. It needs the brass key 🗝');
    audio.locked();
  }
}

function checkWardens(dt) {
  const { player } = state;
  const cell = playerCell();
  for (const warden of state.wardens) {
    warden.update(dt, cell);
    const dist = Math.hypot(warden.pos.x - player.pos.x, warden.pos.y - player.pos.y);
    if (warden.hunting && dist < 3.2 && state.now - state.wardenWarnAt > 1.6) {
      state.wardenWarnAt = state.now;
      audio.wardenNear();
    }
    if (dist < 0.52 && player.invulnerableFor <= 0 && warden.dormantFor <= 0) {
      state.oil = Math.max(0, state.oil - 16);
      addScore(-120);
      state.hurtFlash = 0.55;
      state.shake = 1;
      player.invulnerableFor = 2.2;
      player.stopWalking();
      hud.toast('The Warden drinks 16 oil!');
      audio.wardenHit();
      state.particles.burst(player.pos.x, player.pos.y, { count: 26, color: ['#ff4757', '#2a2140'] });
      warden.banish();
    }
  }
}

function winLevel() {
  if (state.screen !== 'playing') return;
  state.screen = 'win';
  const parBonus = Math.max(0, Math.round((state.def.parTime - state.time) * 15));
  const oilBonus = Math.round(state.oil * 8);
  const runScore = Math.round(state.score - state.scoreFloor);
  state.score += parBonus + oilBonus;
  state.carryScore = Math.round(state.score);
  state.bestTime = saveBestTime(state.level, state.time);
  const exit = cellCenter(state.maze, state.maze.exit);
  for (let i = 0; i < 3; i++) {
    state.particles.burst(exit.x, exit.y - 0.3, {
      count: 34,
      color: ['#2ee6a8', '#ffd98a', '#b78bff', '#5aa9ff'],
      speed: 3.4,
      life: 1.15,
      gravity: 2.6,
    });
  }
  audio.win();
  hud.showWin(`${state.def.name} cleared!`, [
    ['Time', `${formatTime(state.time)}  (par ${formatPar(state.def.parTime)})`],
    ['Steps', String(state.steps)],
    ['Embers gathered', `${state.embersTaken} / ${state.def.embers}`],
    ['Oil remaining', String(Math.ceil(state.oil))],
    ['Run score', String(runScore)],
    ['Par bonus', `+${parBonus}`],
    ['Oil bonus', `+${oilBonus}`],
    ['Total score', String(state.carryScore), true],
  ]);
}

function gameOver() {
  if (state.screen !== 'playing') return;
  state.screen = 'over';
  audio.gameOver();
  hud.showGameOver([
    ['Gallery', `${state.level} · ${state.def.name}`],
    ['Time survived', formatTime(state.time)],
    ['Steps', String(state.steps)],
    ['Embers gathered', `${state.embersTaken} / ${state.def.embers}`],
    ['Score kept', String(Math.round(state.scoreFloor)), true],
  ]);
  state.carryScore = state.scoreFloor;
}

function useCompass() {
  audio.unlock();
  if (state.screen !== 'playing' || state.compassCharges <= 0) return;
  state.compassCharges--;
  state.compassTarget = state.maze.gate && !state.hasKey && !state.gateOpen
    ? state.maze.key
    : state.maze.exit;
  state.compassUntil = state.now + 3.5;
  audio.compass();
  hud.toast(state.compassTarget === state.maze.key ? 'Compass: the key is that way' : 'Compass: the door is that way', 1600);
}

function useFlare() {
  audio.unlock();
  if (state.screen !== 'playing' || state.flareCharges <= 0) return;
  state.flareCharges--;
  state.flareUntil = state.now + 4;
  revealAround(state.player.pos.x, state.player.pos.y, 6.5);
  state.particles.ring(state.player.pos.x, state.player.pos.y);
  audio.flare();
  hud.toast('Flare! The map drinks the light', 1600);
}

function setPaused(paused) {
  if (paused && state.screen === 'playing') {
    state.screen = 'paused';
    hud.showScreen('pause');
  } else if (!paused && state.screen === 'paused') {
    state.screen = 'playing';
    hud.showScreen(null);
  }
}

function togglePause() {
  if (state.screen === 'playing') setPaused(true);
  else if (state.screen === 'paused') setPaused(false);
}

function toggleMute() {
  audio.unlock();
  const muted = audio.setMuted(!audio.muted);
  hud.toast(muted ? 'Sound off' : 'Sound on', 1200);
}

input.on('compass', useCompass);
input.on('flare', useFlare);
input.on('pause', togglePause);
input.on('mute', toggleMute);
input.on('restart', () => {
  if (state.screen !== 'title') startLevel(state.level, baseSeed);
});
input.on('confirm', () => {
  audio.unlock();
  if (state.screen === 'title') startLevel(1, baseSeed);
  else if (state.screen === 'win') startLevel(state.level + 1, baseSeed);
  else if (state.screen === 'over') startLevel(state.level, baseSeed);
  else if (state.screen === 'paused') setPaused(false);
});

/** Click a corridor and she walks there; unreachable clicks say so. */
input.onCanvasClick = (point) => {
  audio.unlock();
  if (state.screen !== 'playing') return;
  const world = renderer.unproject(point.x, point.y);
  const cellXAt = Math.floor(world.x);
  const cellYAt = Math.floor(world.y);
  const { maze } = state;
  if (cellXAt < 0 || cellYAt < 0 || cellXAt >= maze.cols || cellYAt >= maze.rows) return;
  const goal = cellYAt * maze.cols + cellXAt;
  const path = findPath(
    maze.cols * maze.rows,
    neighborsOf(maze, { gateOpen: state.gateOpen || state.hasKey }),
    playerCell(),
    goal,
  );
  if (!path) {
    hud.toast(state.hasKey ? 'No way through from here' : 'No way through — the gate is locked', 1600);
    audio.locked();
    return;
  }
  state.player.walkTo(path.slice(1).map((cell) => cellCenter(maze, cell)));
  const at = cellCenter(maze, goal);
  state.particles.ring(at.x, at.y, '#ffd98a');
  audio.click();
};

function updateHover() {
  state.hoverCell = null;
  if (!input.hover || state.screen !== 'playing') return;
  const world = renderer.unproject(input.hover.x, input.hover.y);
  const x = Math.floor(world.x);
  const y = Math.floor(world.y);
  const { maze } = state;
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return;
  state.hoverCell = y * maze.cols + x;
  state.hoverReachable = findPath(
    maze.cols * maze.rows,
    neighborsOf(maze, { gateOpen: state.gateOpen || state.hasKey }),
    playerCell(),
    state.hoverCell,
  ) !== null;
}

/** One simulation step. */
function update(dt) {
  state.now += dt;
  state.particles.update(dt);
  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.hurtFlash = Math.max(0, state.hurtFlash - dt * 1.4);
  state.gateAnim += ((state.gateOpen ? 1 : 0) - state.gateAnim) * Math.min(1, dt * 3.2);
  if (state.screen !== 'playing') return;

  state.time += dt;
  const intent = input.moveVector();
  const moving = state.player.update(dt, intent, frameSolids());
  if (moving) {
    audio.step(state.player.dashing);
    if (state.player.bumped) audio.bump();
  }
  // Oil burns with time, faster at a dash. Wandering is never free.
  state.oil -= state.def.oilDrain * dt * (state.player.dashing ? 1.7 : 1);
  addScore(-dt * 2);
  if (state.padCooldown > 0) state.padCooldown -= dt;

  revealAround(state.player.pos.x, state.player.pos.y, 2.3);
  const cell = playerCell();
  if (cell !== state.lastCell) {
    state.lastCell = cell;
    state.steps++;
    addScore(-1);
    onEnterCell(cell);
  }
  checkGate();
  checkWardens(dt);
  if (state.oil <= 0 && state.screen === 'playing') {
    state.oil = 0;
    gameOver();
  }
}

let lastTimestamp = performance.now();
let shotReadySent = false;
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (!state.frozen) update(dt);
  updateHover();
  renderer.draw(state);
  drawMinimap(minimapCanvas, state);
  hud.update(state);
  if (shotName && !shotReadySent) {
    shotReadySent = true;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

// Boot: a live gallery behind the title, or a deterministic screenshot state.
startLevel(queryInt(params, 'level', 1), baseSeed);
if (shotName) {
  applyShot(shotName, {
    state,
    startLevel,
    revealAround,
    winLevel,
    hud,
    baseSeed,
  });
  state.frozen = true;
} else {
  state.screen = 'title';
  hud.showScreen('title');
}

// Debug hook for local verification (movement, win logic, shot states).
window.__game = { state, startLevel, winLevel, useCompass, useFlare, playerCell };
requestAnimationFrame(frame);
