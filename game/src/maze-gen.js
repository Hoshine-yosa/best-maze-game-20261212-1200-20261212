// Procedural galleries. A recursive-backtracker maze is braided with a few
// loops, then the interesting furniture is placed with graph guarantees:
// the exit is the farthest cell, the brass gate sits on a bridge edge so it
// truly cannot be walked around, its key hides in the region before the
// gate, embers reward dead ends, and one-way doors are only kept while the
// whole route stays solvable.

import { makeRng } from './rng.js';
import { bfsDistances, findPath, farthestCell } from './pathfind.js';

export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;

export const DIRS = [
  { bit: NORTH, opposite: SOUTH, dx: 0, dy: -1, name: 'north' },
  { bit: EAST, opposite: WEST, dx: 1, dy: 0, name: 'east' },
  { bit: SOUTH, opposite: NORTH, dx: 0, dy: 1, name: 'south' },
  { bit: WEST, opposite: EAST, dx: -1, dy: 0, name: 'west' },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}
export function cellX(maze, index) {
  return index % maze.cols;
}
export function cellY(maze, index) {
  return Math.floor(index / maze.cols);
}
export function cellCenter(maze, index) {
  return { x: cellX(maze, index) + 0.5, y: cellY(maze, index) + 0.5 };
}

/** Canonical id for the edge between two adjacent cells. */
export function edgeId(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/**
 * Can the walker step from cell `from` to adjacent cell `to`?
 * Options: gateOpen (the brass gate is unlocked), ghost (the warden slips
 * through gates and one-way doors, but never through stone).
 */
export function canStep(maze, from, to, options = {}) {
  const fx = cellX(maze, from);
  const fy = cellY(maze, from);
  const tx = cellX(maze, to);
  const ty = cellY(maze, to);
  const dir = DIRS.find((d) => fx + d.dx === tx && fy + d.dy === ty);
  if (!dir) return false;
  if (maze.walls[from] & dir.bit) return false;
  if (options.ghost) return true;
  const id = edgeId(from, to);
  if (maze.gate && !options.gateOpen && id === maze.gate.id) return false;
  const oneway = maze.oneways.get(id);
  if (oneway && oneway.from !== from) return false;
  return true;
}

/** Neighbour function shaped for the BFS helpers in pathfind.js. */
export function neighborsOf(maze, options = {}) {
  return (cell) => {
    const x = cellX(maze, cell);
    const y = cellY(maze, cell);
    const out = [];
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      const next = cellIndex(maze, nx, ny);
      if (canStep(maze, cell, next, options)) out.push(next);
    }
    return out;
  };
}

/** Carve a perfect maze, then braid in loops so routes can be chosen. */
function carveMaze(cols, rows, braid, rng) {
  const walls = new Uint8Array(cols * rows).fill(NORTH | EAST | SOUTH | WEST);
  const seen = new Uint8Array(cols * rows);
  const stack = [0];
  seen[0] = 1;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const x = cell % cols;
    const y = Math.floor(cell / cols);
    const options = DIRS.filter((dir) => {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(options);
    const next = (y + dir.dy) * cols + (x + dir.dx);
    walls[cell] &= ~dir.bit;
    walls[next] &= ~dir.opposite;
    seen[next] = 1;
    stack.push(next);
  }
  // Braiding: knock through extra walls, preferring dead ends, so the maze
  // offers loops to dodge a warden through instead of one forced corridor.
  const braidCount = Math.floor(cols * rows * braid);
  for (let i = 0; i < braidCount; i++) {
    const cell = rng.int(0, cols * rows - 1);
    const x = cell % cols;
    const y = Math.floor(cell / cols);
    const closed = DIRS.filter((dir) => {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && (walls[cell] & dir.bit);
    });
    if (closed.length === 0) continue;
    const dir = rng.pick(closed);
    const next = (y + dir.dy) * cols + (x + dir.dx);
    walls[cell] &= ~dir.bit;
    walls[next] &= ~dir.opposite;
  }
  return walls;
}

/** Bridge edges of the open-cell graph: remove one and the maze splits. */
function bridgeEdges(maze) {
  const count = maze.cols * maze.rows;
  const disc = new Int32Array(count).fill(-1);
  const low = new Int32Array(count);
  const bridges = new Set();
  let timer = 0;
  const walk = neighborsOf(maze, { gateOpen: true });
  function visit(cell, parent) {
    disc[cell] = low[cell] = timer++;
    for (const next of walk(cell)) {
      if (next === parent) continue;
      if (disc[next] === -1) {
        visit(next, cell);
        low[cell] = Math.min(low[cell], low[next]);
        if (low[next] > disc[cell]) bridges.add(edgeId(cell, next));
      } else {
        low[cell] = Math.min(low[cell], disc[next]);
      }
    }
  }
  visit(maze.start, -1);
  return bridges;
}

/**
 * Generate one complete gallery for a level definition and seed.
 * Retries with derived seeds until the gate guarantee holds, so the result
 * is always solvable and the key is always necessary.
 */
export function generateMaze(def, seed) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const maze = tryGenerate(def, `${seed}:${def.level}:${attempt}`);
    if (maze) return maze;
  }
  // The retry loop makes this unreachable in practice; fail loudly if not.
  throw new Error('maze generation failed');
}

function tryGenerate(def, seed) {
  const rng = makeRng(seed);
  const { cols, rows } = def;
  const maze = {
    cols,
    rows,
    walls: carveMaze(cols, rows, def.braid, rng),
    start: cellIndex({ cols }, 0, rows - 1),
    exit: -1,
    key: -1,
    gate: null,
    oneways: new Map(),
    pads: null,
    embers: new Set(),
    wardenSpawns: [],
    solution: [],
    seed,
  };
  const count = cols * rows;
  const open = neighborsOf(maze, { gateOpen: true });
  const fromStart = bfsDistances(count, open, maze.start);
  maze.exit = farthestCell(fromStart);
  maze.solution = findPath(count, open, maze.start, maze.exit);
  if (!maze.solution || maze.solution.length < 8) return null;

  if (def.gate) {
    const bridges = bridgeEdges(maze);
    const path = maze.solution;
    // A bridge a little past halfway: far enough that the key hunt matters,
    // near enough that opening it feels like the final stretch.
    let gateAt = -1;
    for (let i = Math.floor(path.length * 0.45); i < path.length - 2; i++) {
      if (bridges.has(edgeId(path[i], path[i + 1]))) {
        gateAt = i;
        break;
      }
    }
    if (gateAt === -1) return null; // too braided; retry with a new seed
    const a = path[gateAt];
    const b = path[gateAt + 1];
    maze.gate = { a, b, id: edgeId(a, b), open: false };
    // The key lives in the start-side region, far from the entrance and
    // preferably off the solution road, so finding it is a real detour.
    const locked = bfsDistances(count, neighborsOf(maze, { gateOpen: false }), maze.start);
    const onPath = new Set(path);
    let bestScore = -1;
    for (let cell = 0; cell < count; cell++) {
      if (locked[cell] < 5 || cell === maze.start) continue;
      const score = locked[cell] + (onPath.has(cell) ? 0 : 6) + rng.range(0, 3);
      if (score > bestScore) {
        bestScore = score;
        maze.key = cell;
      }
    }
    if (maze.key === -1) return null;
  }

  placeOneWays(maze, def, rng);
  if (def.pads) placePads(maze, rng);
  placeEmbers(maze, def, rng, fromStart);
  placeWardens(maze, def, rng, fromStart);

  // Final proof: entrance -> key -> exit must walk, doors and all.
  const walkable = neighborsOf(maze, { gateOpen: true });
  const firstLeg = maze.key >= 0
    ? findPath(count, neighborsOf(maze, { gateOpen: false }), maze.start, maze.key)
    : [maze.start];
  const secondLeg = findPath(count, walkable, maze.key >= 0 ? maze.key : maze.start, maze.exit);
  if (!firstLeg || !secondLeg) return null;
  maze.route = maze.key >= 0 ? [...firstLeg, ...secondLeg.slice(1)] : secondLeg;
  return maze;
}

/** One-way doors on loop edges, kept only while the route survives. */
function placeOneWays(maze, def, rng) {
  if (!def.oneways) return;
  const count = maze.cols * maze.rows;
  const candidates = [];
  for (let cell = 0; cell < count; cell++) {
    for (const next of neighborsOf(maze, { gateOpen: true })(cell)) {
      if (next > cell) candidates.push([cell, next]);
    }
  }
  rng.shuffle(candidates);
  for (const [a, b] of candidates) {
    if (maze.oneways.size >= def.oneways) break;
    if (maze.gate && edgeId(a, b) === maze.gate.id) continue;
    if (a === maze.start || b === maze.start || a === maze.exit || b === maze.exit) continue;
    const from = rng.chance(0.5) ? a : b;
    const to = from === a ? b : a;
    maze.oneways.set(edgeId(a, b), { from, to });
    const beforeKey = maze.key >= 0
      ? findPath(count, neighborsOf(maze, { gateOpen: false }), maze.start, maze.key)
      : [maze.start];
    const afterKey = findPath(
      count, neighborsOf(maze, { gateOpen: true }),
      maze.key >= 0 ? maze.key : maze.start, maze.exit,
    );
    if (!beforeKey || !afterKey) maze.oneways.delete(edgeId(a, b));
  }
}

/** Twin swap-pads in two far-apart corners of the gallery. */
function placePads(maze, rng) {
  const count = maze.cols * maze.rows;
  const fromStart = bfsDistances(count, neighborsOf(maze, { gateOpen: true }), maze.start);
  const far = [];
  for (let cell = 0; cell < count; cell++) {
    if (fromStart[cell] > 10 && cell !== maze.exit && cell !== maze.key) far.push(cell);
  }
  if (far.length < 2) return;
  const first = rng.pick(far);
  const fromFirst = bfsDistances(count, neighborsOf(maze, { gateOpen: true }), first);
  let second = far[0];
  for (const cell of far) {
    if (fromFirst[cell] > fromFirst[second]) second = cell;
  }
  if (second !== first) maze.pads = [first, second];
}

/** Embers: oil and score, tucked into dead ends so detours pay. */
function placeEmbers(maze, def, rng, fromStart) {
  const count = maze.cols * maze.rows;
  const open = neighborsOf(maze, { gateOpen: true });
  const reserved = new Set([maze.start, maze.exit, maze.key, ...(maze.pads ?? [])]);
  const deadEnds = [];
  const elsewhere = [];
  for (let cell = 0; cell < count; cell++) {
    if (reserved.has(cell) || fromStart[cell] < 4) continue;
    if (open(cell).length === 1) deadEnds.push(cell);
    else elsewhere.push(cell);
  }
  rng.shuffle(deadEnds);
  rng.shuffle(elsewhere);
  for (const cell of [...deadEnds, ...elsewhere]) {
    if (maze.embers.size >= def.embers) break;
    maze.embers.add(cell);
  }
}

/** Wardens wake far from the entrance, spread apart when there are two. */
function placeWardens(maze, def, rng, fromStart) {
  const count = maze.cols * maze.rows;
  const far = [];
  for (let cell = 0; cell < count; cell++) {
    if (fromStart[cell] > 12 && cell !== maze.exit) far.push(cell);
  }
  rng.shuffle(far);
  far.sort((a, b) => fromStart[b] - fromStart[a]);
  for (const cell of far) {
    if (maze.wardenSpawns.length >= def.wardens) break;
    const spread = maze.wardenSpawns.every((other) => {
      const d = bfsDistances(count, neighborsOf(maze, { ghost: true }), other);
      return d[cell] > 8;
    });
    if (spread) maze.wardenSpawns.push(cell);
  }
}
