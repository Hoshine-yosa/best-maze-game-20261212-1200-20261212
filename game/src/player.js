// The lantern-bearer: continuous movement with real wall collision, a dash
// with stamina, click-to-walk path following, and the glowing thread that
// records everywhere she has been. Positions are in cell units.

import { NORTH, EAST, SOUTH, WEST, cellX, cellY } from './maze-gen.js';

export const WALL_THICKNESS = 0.17;
const WALK_SPEED = 4.35; // cells per second
const DASH_SPEED = 7.4;

/**
 * Every solid wall as an axis-aligned box. East and south edges of each
 * cell cover the whole maze once; the north and west borders are added
 * explicitly. The gate and one-way doors are dynamic and handled apart.
 */
export function wallBoxes(maze) {
  const boxes = [];
  const half = WALL_THICKNESS / 2;
  const vertical = (x, y) => boxes.push({ minX: x - half, maxX: x + half, minY: y - half, maxY: y + 1 + half });
  const horizontal = (x, y) => boxes.push({ minX: x - half, maxX: x + 1 + half, minY: y - half, maxY: y + half });
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.walls[y * maze.cols + x];
      if (walls & EAST) vertical(x + 1, y);
      if (walls & SOUTH) horizontal(x, y + 1);
      if (y === 0 && (walls & NORTH)) horizontal(x, 0);
      if (x === 0 && (walls & WEST)) vertical(0, y);
    }
  }
  return boxes;
}

/** The box for a door edge between two adjacent cells. */
export function doorBox(maze, a, b) {
  const half = WALL_THICKNESS / 2;
  const ax = cellX(maze, a);
  const ay = cellY(maze, a);
  const bx = cellX(maze, b);
  const by = cellY(maze, b);
  if (ax === bx) {
    const y = Math.max(ay, by);
    return { minX: ax - half, maxX: ax + 1 + half, minY: y - half, maxY: y + half };
  }
  const x = Math.max(ax, bx);
  return { minX: x - half, maxX: x + half, minY: ay - half, maxY: ay + 1 + half };
}

/** Push a circle out of a box; returns true when it touched. */
export function pushOutOfBox(pos, radius, box) {
  const nearX = Math.max(box.minX, Math.min(pos.x, box.maxX));
  const nearY = Math.max(box.minY, Math.min(pos.y, box.maxY));
  const dx = pos.x - nearX;
  const dy = pos.y - nearY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= radius * radius) return false;
  if (distSq > 1e-9) {
    const dist = Math.sqrt(distSq);
    pos.x = nearX + (dx / dist) * radius;
    pos.y = nearY + (dy / dist) * radius;
  } else {
    // Centre inside the box: leave by the shallowest side.
    const exits = [
      { d: pos.x - box.minX, x: box.minX - radius, y: pos.y },
      { d: box.maxX - pos.x, x: box.maxX + radius, y: pos.y },
      { d: pos.y - box.minY, x: pos.x, y: box.minY - radius },
      { d: box.maxY - pos.y, x: pos.x, y: box.maxY + radius },
    ].sort((p, q) => p.d - q.d);
    pos.x = exits[0].x;
    pos.y = exits[0].y;
  }
  return true;
}

export class Player {
  constructor(start) {
    this.pos = { x: start.x, y: start.y };
    this.vel = { x: 0, y: 0 };
    this.facing = { x: 1, y: 0 };
    this.radius = 0.30;
    this.stamina = 1;
    this.dashing = false;
    this.walkPath = []; // cell centres queued by click-to-walk
    this.thread = [{ x: start.x, y: start.y }];
    this.invulnerableFor = 0;
    this.bumped = false;
  }

  get cellX() {
    return Math.floor(this.pos.x);
  }
  get cellY() {
    return Math.floor(this.pos.y);
  }

  /** Queue a click-to-walk route (array of {x, y} cell centres). */
  walkTo(centres) {
    this.walkPath = centres.slice();
  }

  stopWalking() {
    this.walkPath = [];
  }

  /**
   * Advance one frame. `intent` is the keyboard vector; when it is idle the
   * click-to-walk queue drives instead. `solids` are this frame's boxes.
   */
  update(dt, intent, solids) {
    let wantX = intent.x;
    let wantY = intent.y;
    if (intent.active) {
      this.walkPath = [];
    } else if (this.walkPath.length > 0) {
      const target = this.walkPath[0];
      const dx = target.x - this.pos.x;
      const dy = target.y - this.pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.09) {
        this.walkPath.shift();
      } else {
        wantX = dx / dist;
        wantY = dy / dist;
      }
    }

    const moving = Math.hypot(wantX, wantY) > 0.01;
    this.dashing = moving && intent.dash && this.stamina > 0.02;
    if (this.dashing) this.stamina = Math.max(0, this.stamina - dt * 0.55);
    else this.stamina = Math.min(1, this.stamina + dt * 0.38);

    const speed = this.dashing ? DASH_SPEED : WALK_SPEED;
    // Snappy acceleration: near-instant answer, a hint of glide on stop.
    const blend = 1 - Math.exp(-dt * (moving ? 18 : 12));
    this.vel.x += (wantX * speed - this.vel.x) * blend;
    this.vel.y += (wantY * speed - this.vel.y) * blend;
    if (moving) {
      const len = Math.hypot(wantX, wantY);
      this.facing = { x: wantX / len, y: wantY / len };
    }

    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.bumped = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const box of solids) {
        if (Math.abs(box.minX - this.pos.x) > 2 && Math.abs(box.maxX - this.pos.x) > 2) continue;
        if (Math.abs(box.minY - this.pos.y) > 2 && Math.abs(box.maxY - this.pos.y) > 2) continue;
        if (pushOutOfBox(this.pos, this.radius, box)) this.bumped = true;
      }
    }

    // Lay the thread: a point every quarter cell, capped so old runs fade.
    const last = this.thread[this.thread.length - 1];
    if (Math.hypot(this.pos.x - last.x, this.pos.y - last.y) > 0.24) {
      this.thread.push({ x: this.pos.x, y: this.pos.y });
      if (this.thread.length > 900) this.thread.splice(0, 200);
    }
    if (this.invulnerableFor > 0) this.invulnerableFor -= dt;
    return moving;
  }
}
