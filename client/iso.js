// Turns the flat map into an angled picture.
// The server still thinks in ordinary x,y pixels. Only the browser uses this.
// The 3D camera in client/render.js uses the same eye direction and scale.

export const TILE = 32;
export const TILE_W = 64;
export const TILE_H = 32;

// Pixels on screen for one world unit, once it is lined up with the camera.
// Closer than the first 3D pass so a person fills the view the way they do in Diablo.
export const SCALE = 3.15;

// Camera sits east, above, and south of the focus, and looks back at it.
const EYE = normalize({ x: 1, y: 1.65, z: 1 });

function cameraBasis() {
  const back = EYE;
  const worldUp = { x: 0, y: 1, z: 0 };
  const right = normalize(cross(worldUp, back));
  const up = cross(back, right);
  return { right, up, back };
}

const BASIS = cameraBasis();

// World point on the ground -> pixel on the page. The camera focus is the world point at the middle.
export function worldToScreen(wx, wy, camX, camY, viewW, viewH, height = 0) {
  const dx = wx - camX;
  const dy = height;
  const dz = wy - camY;
  const { right, up } = BASIS;
  const camRight = dx * right.x + dy * right.y + dz * right.z;
  const camUp = dx * up.x + dy * up.y + dz * up.z;
  return {
    x: viewW / 2 + camRight * SCALE,
    y: viewH / 2 - camUp * SCALE,
  };
}

// Pixel on the page -> world point on the ground. Used for clicks and aiming.
export function screenToWorld(sx, sy, camX, camY, viewW, viewH) {
  const { right, up } = BASIS;
  const camRight = (sx - viewW / 2) / SCALE;
  const camUp = (viewH / 2 - sy) / SCALE;
  const det = right.x * up.z - right.z * up.x;
  const dx = (camRight * up.z - camUp * right.z) / det;
  const dz = (right.x * camUp - up.x * camRight) / det;
  return { x: camX + dx, y: camY + dz };
}

export function cameraEye() {
  return BASIS.back;
}

// A circle on the ground becomes a flat oval on screen.
export function groundRadii(radius) {
  const { right, up } = BASIS;
  return {
    rx: radius * Math.hypot(right.x, right.z) * SCALE,
    ry: radius * Math.hypot(up.x, up.z) * SCALE,
  };
}

function normalize(v) {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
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
