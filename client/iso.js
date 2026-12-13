// Turns the flat map into an angled picture.
// The server still thinks in ordinary x,y pixels. Only the browser uses this.

export const TILE = 32;
export const TILE_W = 64;
export const TILE_H = 32;

const HX = (TILE_W / TILE) * 0.5;
const HY = (TILE_H / TILE) * 0.5;

// World point -> pixel on the page. The camera is the world point at the middle of the screen.
export function worldToScreen(wx, wy, camX, camY, viewW, viewH) {
  return {
    x: (wx - wy) * HX - (camX - camY) * HX + viewW / 2,
    y: (wx + wy) * HY - (camX + camY) * HY + viewH / 2,
  };
}

// Pixel on the page -> world point on the ground. Used for clicks and aiming.
export function screenToWorld(sx, sy, camX, camY, viewW, viewH) {
  const ix = sx - viewW / 2 + (camX - camY) * HX;
  const iy = sy - viewH / 2 + (camX + camY) * HY;
  return {
    x: (ix / HX + iy / HY) / 2,
    y: (iy / HY - ix / HX) / 2,
  };
}

// A circle on the ground becomes a flat oval on screen.
export function groundRadii(radius) {
  return {
    rx: radius * Math.SQRT2 * HX,
    ry: radius * Math.SQRT2 * HY,
  };
}

// Which way a world angle points on the page. 0 is to the right.
export function screenAngle(worldAngle) {
  const dx = Math.cos(worldAngle);
  const dy = Math.sin(worldAngle);
  return Math.atan2((dx + dy) * HY, (dx - dy) * HX);
}

// Four pictures of a body: 0 toward the camera, 1 screen-right, 2 away, 3 screen-left.
export function facingIndex(worldAngle) {
  const dx = Math.cos(worldAngle);
  const dy = Math.sin(worldAngle);
  const sx = (dx - dy) * HX;
  const sy = (dx + dy) * HY;
  if (Math.abs(sy) >= Math.abs(sx)) return sy >= 0 ? 0 : 2;
  return sx >= 0 ? 1 : 3;
}

// Keys are screen directions (W is up the page). The result is a world step
// the server already understands: +x east, +y south.
export function screenKeysToWorld(keys) {
  let dx = 0;
  let dy = 0;
  if (keys.up) {
    dx -= 1;
    dy -= 1;
  }
  if (keys.down) {
    dx += 1;
    dy += 1;
  }
  if (keys.right) {
    dx += 1;
    dy -= 1;
  }
  if (keys.left) {
    dx -= 1;
    dy += 1;
  }
  return { dx, dy };
}
