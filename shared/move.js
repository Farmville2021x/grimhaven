// Walking rules. The server uses these for real. The browser uses the same
// rules to draw your character moving immediately, then corrects if the
// server disagrees.

import { isSafeTile, isSolid } from "./tiles.js";

export function tileAt(map, x, y) {
  const col = Math.floor(x / map.tileSize);
  const row = Math.floor(y / map.tileSize);
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null;
  return map.tiles[row * map.cols + col];
}

export function isSafePosition(map, x, y) {
  const tile = tileAt(map, x, y);
  return tile != null && isSafeTile(tile);
}

export function blockedCircle(map, x, y, radius, opts) {
  const avoidSafe = !!(opts && opts.avoidSafe);
  const ts = map.tileSize;
  const minCol = Math.floor((x - radius) / ts);
  const maxCol = Math.floor((x + radius) / ts);
  const minRow = Math.floor((y - radius) / ts);
  const maxRow = Math.floor((y + radius) / ts);
  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return true;
      const tile = map.tiles[row * map.cols + col];
      if (isSolid(tile)) return true;
      if (avoidSafe && isSafeTile(tile)) return true;
    }
  }
  return false;
}

export function tryMove(ent, dx, dy, map, opts) {
  if (dx !== 0 && !blockedCircle(map, ent.x + dx, ent.y, ent.radius, opts)) ent.x += dx;
  if (dy !== 0 && !blockedCircle(map, ent.x, ent.y + dy, ent.radius, opts)) ent.y += dy;
}

export function moveToward(ent, tx, ty, speed, dt, map, speedScale = 1, opts) {
  const dx = tx - ent.x;
  const dy = ty - ent.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return false;
  const step = speed * speedScale * dt;
  if (step >= len) {
    tryMove(ent, dx, dy, map, opts);
    return true;
  }
  tryMove(ent, (dx / len) * step, (dy / len) * step, map, opts);
  return true;
}

export function hasLineOfSight(map, x0, y0, x1, y1) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / (map.tileSize / 4)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const tile = tileAt(map, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    if (tile == null || isSolid(tile)) return false;
  }
  return true;
}

export function angleTo(x0, y0, x1, y1) {
  return Math.atan2(y1 - y0, x1 - x0);
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}
