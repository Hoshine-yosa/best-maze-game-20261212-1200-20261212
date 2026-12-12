// The Warden: a tall shade that patrols the galleries and hunts when the
// lantern-bearer comes near. It slips through gates and one-way doors (it
// belongs here; you do not) but stone still stops it. A touch drinks oil
// and sends it back to its corner, so being caught costs without ending
// the run outright.

import { neighborsOf, cellCenter } from './maze-gen.js';
import { bfsDistances, findPath } from './pathfind.js';

const SIGHT_RANGE = 6; // cells of corridor distance at which it hunts

export class Warden {
  constructor(maze, spawnCell, rng, speedScale = 1) {
    this.maze = maze;
    this.spawn = spawnCell;
    this.rng = rng;
    this.pos = cellCenter(maze, spawnCell);
    this.path = [];
    this.repathIn = rng.range(0, 0.3);
    this.hunting = false;
    this.speed = 3.15 * speedScale;
    this.dormantFor = 2.5; // grace at level start
  }

  get cell() {
    const x = Math.max(0, Math.min(this.maze.cols - 1, Math.floor(this.pos.x)));
    const y = Math.max(0, Math.min(this.maze.rows - 1, Math.floor(this.pos.y)));
    return y * this.maze.cols + x;
  }

  /** Distance to the player through corridors; Infinity when walled off. */
  distanceTo(playerCell) {
    const dist = bfsDistances(
      this.maze.cols * this.maze.rows,
      neighborsOf(this.maze, { ghost: true }),
      this.cell,
    );
    return dist[playerCell] === -1 ? Infinity : dist[playerCell];
  }

  /** Choose a patrol target a few corridors away, or the player herself. */
  repath(playerCell) {
    const count = this.maze.cols * this.maze.rows;
    const ghost = neighborsOf(this.maze, { ghost: true });
    const dist = bfsDistances(count, ghost, this.cell);
    this.hunting = dist[playerCell] !== -1 && dist[playerCell] <= SIGHT_RANGE;
    let target;
    if (this.hunting) {
      target = playerCell;
    } else {
      const options = [];
      for (let cell = 0; cell < count; cell++) {
        if (dist[cell] >= 4 && dist[cell] <= 10) options.push(cell);
      }
      target = options.length > 0 ? this.rng.pick(options) : this.spawn;
    }
    const path = findPath(count, ghost, this.cell, target);
    this.path = path ? path.slice(1).map((cell) => cellCenter(this.maze, cell)) : [];
  }

  /** Advance one frame toward the next path centre. */
  update(dt, playerCell) {
    if (this.dormantFor > 0) {
      this.dormantFor -= dt;
      return;
    }
    this.repathIn -= dt;
    if (this.repathIn <= 0 || this.path.length === 0) {
      this.repath(playerCell);
      this.repathIn = this.hunting ? 0.35 : 1.4;
    }
    const target = this.path[0];
    if (!target) return;
    const dx = target.x - this.pos.x;
    const dy = target.y - this.pos.y;
    const dist = Math.hypot(dx, dy);
    const step = this.speed * (this.hunting ? 1.12 : 0.82) * dt;
    if (dist <= step) {
      this.pos = { x: target.x, y: target.y };
      this.path.shift();
    } else {
      this.pos.x += (dx / dist) * step;
      this.pos.y += (dy / dist) * step;
    }
  }

  /** After a catch: back to its corner, briefly dormant. */
  banish() {
    this.pos = cellCenter(this.maze, this.spawn);
    this.path = [];
    this.hunting = false;
    this.dormantFor = 3;
  }
}
