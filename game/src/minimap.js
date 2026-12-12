// The map that fills as you go. Only corridors the lantern has actually
// reached are inked in; the rest stays blank parchment-dark. The exit's
// beacon is always marked (you can see its light), the key only once seen,
// and a hunting warden shows as a red eye.

import { NORTH, EAST, SOUTH, WEST, cellX, cellY } from './maze-gen.js';

export function drawMinimap(canvas, state) {
  const ctx = canvas.getContext('2d');
  const { maze, visited, player, now } = state;
  const width = canvas.width;
  const height = canvas.height;
  ctx.fillStyle = '#12152b';
  ctx.fillRect(0, 0, width, height);

  const pad = 10;
  const cell = Math.min((width - pad * 2) / maze.cols, (height - pad * 2) / maze.rows);
  const originX = (width - cell * maze.cols) / 2;
  const originY = (height - cell * maze.rows) / 2;
  const px = (x) => originX + x * cell;
  const py = (y) => originY + y * cell;

  // Unvisited cells: the faintest possible grid, so the map's shape is
  // promised but its corridors are earned.
  ctx.fillStyle = 'rgba(120, 130, 190, 0.07)';
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      ctx.fillRect(px(x) + 0.5, py(y) + 0.5, cell - 1, cell - 1);
    }
  }

  // Visited floors.
  for (const index of visited) {
    ctx.fillStyle = '#39406e';
    ctx.fillRect(px(cellX(maze, index)), py(cellY(maze, index)), cell, cell);
  }

  // The thread, inked over the visited floors.
  if (player.thread.length > 1) {
    ctx.strokeStyle = 'rgba(255, 184, 77, 0.85)';
    ctx.lineWidth = Math.max(1.4, cell * 0.16);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    player.thread.forEach((point, i) => {
      if (i === 0 || point.break) ctx.moveTo(px(point.x), py(point.y));
      else ctx.lineTo(px(point.x), py(point.y));
    });
    ctx.stroke();
  }

  // Walls around visited cells.
  ctx.strokeStyle = '#aab2e8';
  ctx.lineWidth = Math.max(1.2, cell * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const index of visited) {
    const x = cellX(maze, index);
    const y = cellY(maze, index);
    const walls = maze.walls[index];
    if (walls & NORTH) { ctx.moveTo(px(x), py(y)); ctx.lineTo(px(x + 1), py(y)); }
    if (walls & SOUTH) { ctx.moveTo(px(x), py(y + 1)); ctx.lineTo(px(x + 1), py(y + 1)); }
    if (walls & WEST) { ctx.moveTo(px(x), py(y)); ctx.lineTo(px(x), py(y + 1)); }
    if (walls & EAST) { ctx.moveTo(px(x + 1), py(y)); ctx.lineTo(px(x + 1), py(y + 1)); }
  }
  ctx.stroke();

  const marker = (index, color, radius, ring = false) => {
    const cx = px(cellX(maze, index) + 0.5);
    const cy = py(cellY(maze, index) + 0.5);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    if (ring) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 3.5 + Math.sin(now * 4) * 1.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    return { cx, cy };
  };

  // Swap-pads and embers, once seen.
  if (maze.pads) {
    for (const padCell of maze.pads) {
      if (visited.has(padCell)) marker(padCell, '#b78bff', Math.max(2.4, cell * 0.2));
    }
  }
  for (const ember of state.embersLeft) {
    if (visited.has(ember)) marker(ember, '#ff9a3d', Math.max(1.8, cell * 0.15));
  }

  // The gate, once either side has been seen: brass bar, green when open.
  if (maze.gate && (visited.has(maze.gate.a) || visited.has(maze.gate.b))) {
    const ax = px(cellX(maze, maze.gate.a) + 0.5);
    const ay = py(cellY(maze, maze.gate.a) + 0.5);
    const bx = px(cellX(maze, maze.gate.b) + 0.5);
    const by = py(cellY(maze, maze.gate.b) + 0.5);
    ctx.strokeStyle = state.gateOpen ? '#2ee6a8' : '#e8b64c';
    ctx.lineWidth = Math.max(2.4, cell * 0.3);
    ctx.beginPath();
    ctx.moveTo((ax + bx) / 2 - (by - ay) * 0.32, (ay + by) / 2 - (bx - ax) * 0.32);
    ctx.lineTo((ax + bx) / 2 + (by - ay) * 0.32, (ay + by) / 2 + (bx - ax) * 0.32);
    ctx.stroke();
  }

  // Key (once seen) and exit (always: its beacon gives it away).
  if (maze.key >= 0 && !state.hasKey && visited.has(maze.key)) {
    marker(maze.key, '#ffd24d', Math.max(3, cell * 0.26), true);
  }
  const exitAt = marker(maze.exit, '#2ee6a8', Math.max(3.4, cell * 0.3), true);
  ctx.font = `800 ${Math.max(9, cell * 0.72)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#baffe6';
  const labelX = Math.max(26, Math.min(width - 26, exitAt.cx));
  const labelY = Math.max(13, exitAt.cy - Math.max(7, cell * 0.62));
  ctx.fillText('EXIT', labelX, labelY);

  // Wardens show only where the map is inked, or while they hunt.
  for (const warden of state.wardens) {
    if (visited.has(warden.cell) || warden.hunting) {
      marker(warden.cell, '#ff4757', Math.max(3, cell * 0.26), warden.hunting);
    }
  }

  // The lantern-bearer herself.
  const cx = px(player.pos.x);
  const cy = py(player.pos.y);
  ctx.fillStyle = '#fff7e0';
  ctx.strokeStyle = '#ffb84d';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(3.6, cell * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Frame.
  ctx.strokeStyle = 'rgba(139, 147, 201, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, width - 1.5, height - 1.5);
}
