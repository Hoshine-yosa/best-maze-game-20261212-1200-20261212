// Drawing the gallery: stone walls with a lit top edge, checkered flooded
// floors, the amber thread, a teal exit door that is always findable, and
// lantern darkness that closes in on the deep levels. Everything is drawn
// with canvas shapes; there are no image assets.

import { NORTH, EAST, SOUTH, WEST, cellX, cellY, cellCenter } from './maze-gen.js';
import { WALL_THICKNESS } from './player.js';

const PALETTE = {
  void: '#0a0c1a',
  floorA: '#252a4a',
  floorB: '#20243f',
  floorSeen: '#2e3358',
  wall: '#565e96',
  wallTop: '#8b93c9',
  wallSide: '#343a63',
  thread: '#ffb84d',
  exit: '#2ee6a8',
  exitDeep: '#0c5c40',
  brass: '#e8b64c',
  ember: '#ff9a3d',
  pad: '#b78bff',
  oneway: '#5aa9ff',
  cloak: '#1d9e8c',
  cloakDark: '#0f5f54',
  skin: '#ffd9b3',
  warden: '#14101f',
  wardenEye: '#ff4757',
};

/** Tiny world-space particle system: sparks, confetti, flare rings. */
export class Particles {
  constructor() {
    this.items = [];
  }

  burst(x, y, { count = 18, color = '#ffb84d', speed = 2.4, life = 0.7, size = 0.07, gravity = 0 } = {}) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.3 + Math.random() * 0.7);
      this.items.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - speed * 0.25,
        life: life * (0.6 + Math.random() * 0.7),
        age: 0,
        color: Array.isArray(color) ? color[i % color.length] : color,
        size: size * (0.7 + Math.random() * 0.6),
        gravity,
      });
    }
  }

  ring(x, y, color = '#ffd98a') {
    this.items.push({ ring: true, x, y, age: 0, life: 0.65, color, size: 0.2 });
  }

  update(dt) {
    for (const p of this.items) {
      p.age += dt;
      if (p.ring) continue;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2.2;
      p.vy *= 1 - dt * 2.2;
    }
    this.items = this.items.filter((p) => p.age < p.life);
  }

  draw(ctx, project, cellPx) {
    for (const p of this.items) {
      const fade = 1 - p.age / p.life;
      const at = project(p.x, p.y);
      ctx.globalAlpha = Math.max(0, fade);
      if (p.ring) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(at.x, at.y, (0.2 + (p.age / p.life) * 2.6) * cellPx, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        const s = p.size * cellPx * (0.5 + fade * 0.5);
        ctx.beginPath();
        ctx.arc(at.x, at.y, s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cellPx = 64;
    this.camera = { x: 0, y: 0 }; // world coords at canvas centre
  }

  /** Match the canvas backing store to its CSS box. */
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(320, Math.round(rect.width * dpr));
    const height = Math.max(320, Math.round(rect.height * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.dpr = dpr;
  }

  /** World (cell units) to canvas pixels. */
  project(x, y) {
    return {
      x: this.canvas.width / 2 + (x - this.camera.x) * this.cellPx,
      y: this.canvas.height / 2 + (y - this.camera.y) * this.cellPx,
    };
  }

  /** Canvas pixels back to world, for mouse aiming. */
  unproject(px, py) {
    return {
      x: this.camera.x + (px - this.canvas.width / 2) / this.cellPx,
      y: this.camera.y + (py - this.canvas.height / 2) / this.cellPx,
    };
  }

  /** Follow the player, clamped so the maze edge stays in frame. */
  frameCamera(state) {
    const { maze, player } = state;
    const viewW = this.canvas.width / this.cellPx;
    const viewH = this.canvas.height / this.cellPx;
    const clampAxis = (value, size, view) => {
      if (size <= view) return size / 2;
      return Math.max(view / 2 - 0.6, Math.min(size - view / 2 + 0.6, value));
    };
    const shake = state.shake > 0 ? state.shake : 0;
    this.camera.x = clampAxis(player.pos.x, maze.cols, viewW)
      + (shake ? (Math.random() - 0.5) * shake * 0.35 : 0);
    this.camera.y = clampAxis(player.pos.y, maze.rows, viewH)
      + (shake ? (Math.random() - 0.5) * shake * 0.35 : 0);
  }

  draw(state) {
    this.resize();
    // Zoom so roughly fourteen corridors span the stage: big, readable walls.
    this.cellPx = Math.max(40, Math.min(80, this.canvas.width / 14.5));
    this.frameCamera(state);
    const ctx = this.ctx;
    ctx.fillStyle = PALETTE.void;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.drawFloors(state);
    this.drawThread(state);
    this.drawFurniture(state);
    this.drawExit(state);
    this.drawGate(state);
    for (const warden of state.wardens) this.drawWarden(state, warden);
    this.drawPlayer(state);
    state.particles.draw(ctx, (x, y) => this.project(x, y), this.cellPx);
    this.drawDarkness(state);
    this.drawExitBeacon(state);
    if (state.compassUntil > state.now) this.drawCompass(state);
    if (state.hoverCell !== null && state.screen === 'playing') this.drawHover(state);
    if (state.hurtFlash > 0) {
      ctx.fillStyle = `rgba(255, 45, 70, ${Math.min(0.4, state.hurtFlash)})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  visibleRange(maze) {
    const viewW = this.canvas.width / this.cellPx;
    const viewH = this.canvas.height / this.cellPx;
    return {
      minX: Math.max(0, Math.floor(this.camera.x - viewW / 2 - 1)),
      maxX: Math.min(maze.cols - 1, Math.ceil(this.camera.x + viewW / 2 + 1)),
      minY: Math.max(0, Math.floor(this.camera.y - viewH / 2 - 1)),
      maxY: Math.min(maze.rows - 1, Math.ceil(this.camera.y + viewH / 2 + 1)),
    };
  }

  drawFloors(state) {
    const ctx = this.ctx;
    const { maze, visited } = state;
    const range = this.visibleRange(maze);
    const px = this.cellPx;
    for (let y = range.minY; y <= range.maxY; y++) {
      for (let x = range.minX; x <= range.maxX; x++) {
        const at = this.project(x, y);
        const seen = visited.has(y * maze.cols + x);
        ctx.fillStyle = seen ? PALETTE.floorSeen : ((x + y) % 2 ? PALETTE.floorA : PALETTE.floorB);
        ctx.fillRect(at.x, at.y, px + 1, px + 1);
        if (seen) {
          ctx.fillStyle = 'rgba(255, 184, 77, 0.05)';
          ctx.fillRect(at.x, at.y, px + 1, px + 1);
        }
      }
    }
    // Entrance marker.
    const start = cellCenter(maze, maze.start);
    const at = this.project(start.x, start.y);
    ctx.strokeStyle = 'rgba(190, 200, 255, 0.55)';
    ctx.lineWidth = Math.max(2, px * 0.045);
    ctx.beginPath();
    ctx.arc(at.x, at.y, px * 0.34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(190, 200, 255, 0.8)';
    ctx.font = `700 ${Math.round(px * 0.2)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('START', at.x, at.y + px * 0.62);
    this.drawWalls(state, range);
  }

  drawWalls(state, range) {
    const ctx = this.ctx;
    const { maze } = state;
    const px = this.cellPx;
    const thick = WALL_THICKNESS * px;
    const segments = [];
    for (let y = range.minY; y <= range.maxY; y++) {
      for (let x = range.minX; x <= range.maxX; x++) {
        const walls = maze.walls[y * maze.cols + x];
        if (walls & EAST) segments.push([x + 1, y, x + 1, y + 1]);
        if (walls & SOUTH) segments.push([x, y + 1, x + 1, y + 1]);
        if (y === 0 && (walls & NORTH)) segments.push([x, 0, x + 1, 0]);
        if (x === 0 && (walls & WEST)) segments.push([0, y, 0, y + 1]);
      }
    }
    const strokeAll = (style, width, dy) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of segments) {
        const a = this.project(x1, y1);
        const b = this.project(x2, y2);
        ctx.moveTo(a.x, a.y + dy);
        ctx.lineTo(b.x, b.y + dy);
      }
      ctx.stroke();
    };
    strokeAll('rgba(0, 0, 0, 0.45)', thick * 1.25, thick * 0.32); // drop shadow
    strokeAll(PALETTE.wallSide, thick, thick * 0.16); // shaded side
    strokeAll(PALETTE.wall, thick * 0.92, 0); // stone body
    strokeAll(PALETTE.wallTop, thick * 0.34, -thick * 0.24); // lit top edge
  }

  drawThread(state) {
    const thread = state.player.thread;
    if (thread.length < 2) return;
    const ctx = this.ctx;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Older thread is dimmer: draw in chunks with rising alpha.
    const chunk = Math.max(1, Math.floor(thread.length / 24));
    for (let i = 0; i < thread.length - 1; i += chunk) {
      const fade = 0.18 + 0.82 * (i / thread.length);
      ctx.strokeStyle = `rgba(255, 184, 77, ${0.75 * fade})`;
      ctx.lineWidth = Math.max(2, this.cellPx * 0.07);
      ctx.shadowColor = 'rgba(255, 160, 40, 0.8)';
      ctx.shadowBlur = this.cellPx * 0.16 * fade;
      ctx.beginPath();
      const first = this.project(thread[i].x, thread[i].y);
      ctx.moveTo(first.x, first.y);
      const end = Math.min(thread.length - 1, i + chunk);
      for (let j = i + 1; j <= end; j++) {
        const at = this.project(thread[j].x, thread[j].y);
        if (thread[j].break) ctx.moveTo(at.x, at.y);
        else ctx.lineTo(at.x, at.y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }

  drawFurniture(state) {
    const ctx = this.ctx;
    const { maze, now } = state;
    const px = this.cellPx;
    // One-way doors: a blue arrow on the floor pointing the allowed way.
    for (const door of maze.oneways.values()) {
      const from = cellCenter(maze, door.from);
      const to = cellCenter(maze, door.to);
      const mid = this.project((from.x + to.x) / 2, (from.y + to.y) / 2);
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      ctx.save();
      ctx.translate(mid.x, mid.y);
      ctx.rotate(angle);
      ctx.fillStyle = PALETTE.oneway;
      ctx.globalAlpha = 0.9;
      const s = px * 0.30;
      ctx.beginPath();
      ctx.moveTo(s, 0);
      ctx.lineTo(-s * 0.4, -s * 0.72);
      ctx.lineTo(-s * 0.05, 0);
      ctx.lineTo(-s * 0.4, s * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    // Twin swap-pads: violet rings that breathe.
    if (maze.pads) {
      for (const pad of maze.pads) {
        const centre = cellCenter(maze, pad);
        const at = this.project(centre.x, centre.y);
        const pulse = 0.36 + Math.sin(now * 3.2) * 0.045;
        ctx.strokeStyle = PALETTE.pad;
        ctx.lineWidth = Math.max(2.5, px * 0.07);
        ctx.shadowColor = PALETTE.pad;
        ctx.shadowBlur = px * 0.25;
        ctx.beginPath();
        ctx.arc(at.x, at.y, px * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(at.x, at.y, px * pulse * 0.55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    }
    // Embers: little flames worth a detour.
    for (const cell of state.embersLeft) {
      const centre = cellCenter(maze, cell);
      const bob = Math.sin(now * 4 + cell) * 0.05;
      const at = this.project(centre.x, centre.y + bob);
      const glow = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, px * 0.5);
      glow.addColorStop(0, 'rgba(255, 170, 60, 0.75)');
      glow.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(at.x, at.y, px * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath();
      ctx.moveTo(at.x, at.y - px * 0.24);
      ctx.quadraticCurveTo(at.x + px * 0.17, at.y + px * 0.02, at.x + px * 0.10, at.y + px * 0.16);
      ctx.quadraticCurveTo(at.x, at.y + px * 0.26, at.x - px * 0.10, at.y + px * 0.16);
      ctx.quadraticCurveTo(at.x - px * 0.17, at.y + px * 0.02, at.x, at.y - px * 0.24);
      ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(at.x, at.y + px * 0.08, px * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    // The brass key.
    if (maze.key >= 0 && !state.hasKey) {
      const centre = cellCenter(maze, maze.key);
      const bob = Math.sin(now * 2.6) * 0.06;
      const at = this.project(centre.x, centre.y + bob);
      const glow = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, px * 0.62);
      glow.addColorStop(0, 'rgba(255, 205, 80, 0.8)');
      glow.addColorStop(1, 'rgba(255, 190, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(at.x, at.y, px * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.brass;
      ctx.fillStyle = PALETTE.brass;
      ctx.lineWidth = Math.max(3, px * 0.09);
      ctx.beginPath();
      ctx.arc(at.x - px * 0.14, at.y - px * 0.10, px * 0.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(at.x - px * 0.04, at.y);
      ctx.lineTo(at.x + px * 0.24, at.y + px * 0.28);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(at.x + px * 0.13, at.y + px * 0.17);
      ctx.lineTo(at.x + px * 0.26, at.y + px * 0.10);
      ctx.moveTo(at.x + px * 0.20, at.y + px * 0.24);
      ctx.lineTo(at.x + px * 0.33, at.y + px * 0.17);
      ctx.stroke();
      ctx.font = `800 ${Math.round(px * 0.24)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText('KEY', at.x, at.y - px * 0.42);
    }
  }

  drawExit(state) {
    const ctx = this.ctx;
    const { maze, now } = state;
    const px = this.cellPx;
    const centre = cellCenter(maze, maze.exit);
    const at = this.project(centre.x, centre.y);
    const pulse = 0.5 + Math.sin(now * 2.8) * 0.5;
    const glow = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, px * 1.15);
    glow.addColorStop(0, `rgba(46, 230, 168, ${0.55 + pulse * 0.25})`);
    glow.addColorStop(1, 'rgba(46, 230, 168, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(at.x, at.y, px * 1.15, 0, Math.PI * 2);
    ctx.fill();
    // Arched door.
    const w = px * 0.62;
    const h = px * 0.92;
    ctx.fillStyle = PALETTE.exitDeep;
    ctx.strokeStyle = PALETTE.exit;
    ctx.lineWidth = Math.max(3, px * 0.07);
    ctx.shadowColor = PALETTE.exit;
    ctx.shadowBlur = px * 0.3;
    ctx.beginPath();
    ctx.moveTo(at.x - w / 2, at.y + h / 2);
    ctx.lineTo(at.x - w / 2, at.y - h * 0.12);
    ctx.quadraticCurveTo(at.x - w / 2, at.y - h / 2, at.x, at.y - h / 2);
    ctx.quadraticCurveTo(at.x + w / 2, at.y - h / 2, at.x + w / 2, at.y - h * 0.12);
    ctx.lineTo(at.x + w / 2, at.y + h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Light spilling from the crack, and an arrow that says "out".
    ctx.fillStyle = `rgba(190, 255, 230, ${0.65 + pulse * 0.35})`;
    ctx.fillRect(at.x - px * 0.035, at.y - h * 0.38, px * 0.07, h * 0.86);
    ctx.font = `900 ${Math.round(px * 0.30)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#baffe6';
    ctx.fillText('EXIT', at.x, at.y - h * 0.62);
  }

  drawGate(state) {
    const { maze } = state;
    if (!maze.gate) return;
    const ctx = this.ctx;
    const px = this.cellPx;
    const a = cellCenter(maze, maze.gate.a);
    const b = cellCenter(maze, maze.gate.b);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const vertical = cellX(maze, maze.gate.a) !== cellX(maze, maze.gate.b);
    const at = this.project(mid.x, mid.y);
    const openAmount = state.gateAnim; // 0 shut, 1 open
    ctx.save();
    ctx.translate(at.x, at.y);
    if (!vertical) ctx.rotate(Math.PI / 2);
    const span = px * 0.98;
    const depth = px * 0.30;
    // Frame posts.
    ctx.fillStyle = '#6b5320';
    ctx.fillRect(-depth / 2, -span / 2, depth, px * 0.14);
    ctx.fillRect(-depth / 2, span / 2 - px * 0.14, depth, px * 0.14);
    // Brass bars that slide aside as it opens.
    ctx.fillStyle = PALETTE.brass;
    const bars = 5;
    for (let i = 0; i < bars; i++) {
      const base = -span / 2 + (i + 0.5) * (span / bars);
      const slid = base + openAmount * span * (base < 0 ? -0.55 : 0.55);
      if (Math.abs(slid) > span / 2) continue;
      ctx.fillRect(-px * 0.045, slid - px * 0.045, px * 0.09, px * 0.09);
      ctx.fillRect(-depth / 2, slid - px * 0.028, depth, px * 0.056);
    }
    ctx.restore();
    if (!state.gateOpen) {
      // Padlock in the middle.
      ctx.fillStyle = '#3a2c10';
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = Math.max(2.5, px * 0.055);
      const s = px * 0.17;
      ctx.beginPath();
      ctx.arc(at.x, at.y - s * 0.45, s * 0.62, Math.PI, 0);
      ctx.stroke();
      ctx.fillRect(at.x - s, at.y - s * 0.45, s * 2, s * 1.5);
      ctx.strokeRect(at.x - s, at.y - s * 0.45, s * 2, s * 1.5);
      ctx.fillStyle = PALETTE.brass;
      ctx.beginPath();
      ctx.arc(at.x, at.y + s * 0.25, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawWarden(state, warden) {
    const ctx = this.ctx;
    const px = this.cellPx;
    const at = this.project(warden.pos.x, warden.pos.y);
    const sway = Math.sin(state.now * 3 + warden.spawn) * px * 0.03;
    const w = px * 0.52;
    const h = px * 0.95;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(at.x, at.y + h * 0.46, w * 0.55, px * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createLinearGradient(at.x, at.y - h / 2, at.x, at.y + h / 2);
    body.addColorStop(0, '#2a2140');
    body.addColorStop(1, PALETTE.warden);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(at.x - w / 2, at.y + h / 2);
    ctx.quadraticCurveTo(at.x - w * 0.62, at.y - h * 0.1, at.x - w * 0.3, at.y - h * 0.42);
    ctx.quadraticCurveTo(at.x + sway, at.y - h * 0.62, at.x + w * 0.3, at.y - h * 0.42);
    ctx.quadraticCurveTo(at.x + w * 0.62, at.y - h * 0.1, at.x + w / 2, at.y + h / 2);
    // Tattered hem.
    for (let i = 4; i >= 0; i--) {
      const fx = at.x - w / 2 + (i / 4) * w;
      ctx.lineTo(fx + w * 0.1, at.y + h / 2 - px * 0.13);
      ctx.lineTo(fx, at.y + h / 2);
    }
    ctx.closePath();
    ctx.fill();
    // Eyes: brighter and wider when hunting.
    const eyeGlow = warden.hunting ? 1 : 0.55 + Math.sin(state.now * 2.2) * 0.2;
    ctx.fillStyle = PALETTE.wardenEye;
    ctx.shadowColor = PALETTE.wardenEye;
    ctx.shadowBlur = px * 0.22 * eyeGlow;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(at.x + side * w * 0.19 + sway, at.y - h * 0.26, px * (warden.hunting ? 0.065 : 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    if (warden.hunting) {
      ctx.font = `900 ${Math.round(px * 0.34)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff8b96';
      ctx.fillText('!', at.x, at.y - h * 0.68);
    }
  }

  drawPlayer(state) {
    const ctx = this.ctx;
    const { player, now } = state;
    const px = this.cellPx;
    const at = this.project(player.pos.x, player.pos.y);
    const bob = Math.hypot(player.vel.x, player.vel.y) > 0.4
      ? Math.sin(now * (player.dashing ? 18 : 13)) * px * 0.035
      : Math.sin(now * 2.4) * px * 0.015;
    const blink = player.invulnerableFor > 0 && Math.floor(now * 10) % 2 === 0;
    ctx.globalAlpha = blink ? 0.45 : 1;
    // Lantern glow under everything of hers.
    const glow = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, px * 1.5);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.34)');
    glow.addColorStop(1, 'rgba(255, 170, 70, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(at.x, at.y, px * 1.5, 0, Math.PI * 2);
    ctx.fill();
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(at.x, at.y + px * 0.34, px * 0.30, px * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    const w = px * 0.56;
    const h = px * 0.82;
    const cloak = ctx.createLinearGradient(at.x, at.y - h / 2, at.x, at.y + h / 2);
    cloak.addColorStop(0, PALETTE.cloak);
    cloak.addColorStop(1, PALETTE.cloakDark);
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(at.x - w / 2, at.y + h / 2 + bob);
    ctx.quadraticCurveTo(at.x - w * 0.58, at.y - h * 0.05 + bob, at.x - w * 0.30, at.y - h * 0.36 + bob);
    ctx.quadraticCurveTo(at.x - w * 0.08, at.y - h * 0.52 + bob, at.x + w * 0.16, at.y - h * 0.60 + bob);
    ctx.quadraticCurveTo(at.x + w * 0.30, at.y - h * 0.48 + bob, at.x + w * 0.30, at.y - h * 0.36 + bob);
    ctx.quadraticCurveTo(at.x + w * 0.58, at.y - h * 0.05 + bob, at.x + w / 2, at.y + h / 2 + bob);
    ctx.quadraticCurveTo(at.x, at.y + h * 0.40 + bob, at.x - w / 2, at.y + h / 2 + bob);
    ctx.closePath();
    ctx.fill();
    // Hood shadow and face.
    ctx.fillStyle = '#0e3d37';
    ctx.beginPath();
    ctx.arc(at.x, at.y - h * 0.30 + bob, px * 0.20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.arc(
      at.x + player.facing.x * px * 0.045,
      at.y - h * 0.28 + bob + player.facing.y * px * 0.03,
      px * 0.145, 0, Math.PI * 2,
    );
    ctx.fill();
    ctx.fillStyle = '#26304d';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(
        at.x + player.facing.x * px * 0.06 + side * px * 0.055,
        at.y - h * 0.29 + bob + player.facing.y * px * 0.03,
        px * 0.022, 0, Math.PI * 2,
      );
      ctx.fill();
    }
    // Scarf.
    ctx.strokeStyle = '#ffb84d';
    ctx.lineWidth = px * 0.09;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(at.x - px * 0.16, at.y - h * 0.12 + bob);
    ctx.quadraticCurveTo(at.x, at.y - h * 0.04 + bob, at.x + px * 0.16, at.y - h * 0.12 + bob);
    ctx.stroke();
    // The lantern, held toward her facing.
    const lx = at.x + player.facing.x * px * 0.40;
    const ly = at.y + px * 0.10 + bob + player.facing.y * px * 0.16;
    ctx.strokeStyle = '#5b4322';
    ctx.lineWidth = Math.max(2, px * 0.04);
    ctx.beginPath();
    ctx.moveTo(at.x + player.facing.x * px * 0.18, at.y + bob);
    ctx.lineTo(lx, ly - px * 0.13);
    ctx.stroke();
    const lampGlow = ctx.createRadialGradient(lx, ly, 0, lx, ly, px * 0.55);
    lampGlow.addColorStop(0, 'rgba(255, 220, 140, 0.95)');
    lampGlow.addColorStop(1, 'rgba(255, 180, 80, 0)');
    ctx.fillStyle = lampGlow;
    ctx.beginPath();
    ctx.arc(lx, ly, px * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2c14';
    ctx.fillRect(lx - px * 0.10, ly - px * 0.14, px * 0.20, px * 0.28);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(lx - px * 0.065, ly - px * 0.09, px * 0.13, px * 0.18);
    ctx.globalAlpha = 1;
  }

  /** Lantern darkness, or a gentle vignette in the lit galleries. */
  drawDarkness(state) {
    const ctx = this.ctx;
    const { player, def, now } = state;
    const at = this.project(player.pos.x, player.pos.y);
    const flaring = state.flareUntil > now;
    const flicker = Math.sin(now * 9.3) * 0.05 + Math.sin(now * 23.7) * 0.03;
    let radiusCells;
    let edgeAlpha;
    if (def.darkness) {
      radiusCells = (flaring ? 8.2 : 4.9) * (1 + flicker);
      edgeAlpha = flaring ? 0.76 : 0.90;
    } else {
      radiusCells = flaring ? 11 : 8.5;
      edgeAlpha = flaring ? 0.10 : 0.34;
    }
    const radius = radiusCells * this.cellPx;
    const shade = ctx.createRadialGradient(at.x, at.y, radius * 0.32, at.x, at.y, radius);
    shade.addColorStop(0, 'rgba(4, 6, 18, 0)');
    shade.addColorStop(0.58, `rgba(4, 6, 18, ${edgeAlpha * 0.38})`);
    shade.addColorStop(1, `rgba(3, 5, 15, ${edgeAlpha})`);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** The exit's teal beacon shines through darkness: always findable. */
  drawExitBeacon(state) {
    const ctx = this.ctx;
    const centre = cellCenter(state.maze, state.maze.exit);
    const at = this.project(centre.x, centre.y);
    const px = this.cellPx;
    const beam = ctx.createLinearGradient(at.x, at.y - px * 3.2, at.x, at.y);
    beam.addColorStop(0, 'rgba(46, 230, 168, 0)');
    beam.addColorStop(1, 'rgba(46, 230, 168, 0.30)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(at.x - px * 0.10, at.y);
    ctx.lineTo(at.x - px * 0.42, at.y - px * 3.2);
    ctx.lineTo(at.x + px * 0.42, at.y - px * 3.2);
    ctx.lineTo(at.x + px * 0.10, at.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(150, 255, 220, 0.9)';
    ctx.beginPath();
    ctx.arc(at.x, at.y - px * 0.1, px * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Compass: a golden arrow orbiting the player toward the objective. */
  drawCompass(state) {
    const ctx = this.ctx;
    const target = cellCenter(state.maze, state.compassTarget);
    const from = state.player.pos;
    const angle = Math.atan2(target.y - from.y, target.x - from.x);
    const at = this.project(from.x, from.y);
    const orbit = this.cellPx * 0.95;
    const x = at.x + Math.cos(angle) * orbit;
    const y = at.y + Math.sin(angle) * orbit;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = '#ffd98a';
    ctx.shadowColor = '#ffb84d';
    ctx.shadowBlur = this.cellPx * 0.3;
    const s = this.cellPx * 0.30;
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(-s * 0.7, -s * 0.62);
    ctx.lineTo(-s * 0.25, 0);
    ctx.lineTo(-s * 0.7, s * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    const dist = Math.round(Math.hypot(target.x - from.x, target.y - from.y));
    ctx.font = `800 ${Math.round(this.cellPx * 0.26)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`${dist}`, x, y - this.cellPx * 0.42);
  }

  drawHover(state) {
    const ctx = this.ctx;
    const cell = state.hoverCell;
    const at = this.project(cellX(state.maze, cell), cellY(state.maze, cell));
    ctx.strokeStyle = state.hoverReachable ? 'rgba(255, 217, 138, 0.95)' : 'rgba(255, 120, 130, 0.8)';
    ctx.lineWidth = Math.max(2, this.cellPx * 0.05);
    ctx.strokeRect(at.x + 3, at.y + 3, this.cellPx - 6, this.cellPx - 6);
  }
}
