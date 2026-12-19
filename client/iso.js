// Turns the flat map into an angled picture.
// The server still thinks in ordinary x,y pixels. Only the browser uses this.
// The 3D camera in client/render.js uses the same eye direction and framing.

export const TILE = 32;
export const TILE_W = 64;
export const TILE_H = 32;

// Closer diagonal ARPG framing. SCALE stays as the label-lift unit from the
// earlier orthographic pass, raised with the new zoom so names sit on heads.
export const SCALE = 3.85;
export const FOV = 38;
export const CAMERA_DIST = 314;

// Azimuth 35° from east toward south, pitch 48° above the ground.
const AZIMUTH = (35 * Math.PI) / 180;
const PITCH = (48 * Math.PI) / 180;
const EYE = normalize({
  x: Math.cos(PITCH) * Math.cos(AZIMUTH),
  y: Math.sin(PITCH),
  z: Math.cos(PITCH) * Math.sin(AZIMUTH),
});

function cameraBasis() {
  const back = EYE;
  const worldUp = { x: 0, y: 1, z: 0 };
  const right = normalize(cross(worldUp, back));
  const up = cross(back, right);
  return { right, up, back };
}

const BASIS = cameraBasis();

// Last drawn frame. Picking and labels read the same distance the camera used.
let frame = { dist: CAMERA_DIST, zoom: 1, lift: 0 };

export function setCameraFrame(dist, zoom = 1, lift = 0) {
  frame = {
    dist: dist || CAMERA_DIST,
    zoom: zoom || 1,
    lift: lift || 0,
  };
}

export function cameraFrame() {
  return frame;
}

function projectPoint(wx, wy, camX, camY, viewW, viewH, height) {
  const { right, up, back } = BASIS;
  const dist = frame.dist / Math.max(0.01, frame.zoom);
  const cx = camX + back.x * dist;
  const cy = back.y * dist;
  const cz = camY + back.z * dist;
  const dx = wx - cx;
  const dy = height - cy;
  const dz = wy - cz;
  const camRight = dx * right.x + dy * right.y + dz * right.z;
  const camUp = dx * up.x + dy * up.y + dz * up.z;
  const depth = -(dx * back.x + dy * back.y + dz * back.z);
  const tan = Math.tan((FOV * Math.PI) / 360);
  const aspect = viewW / Math.max(1, viewH);
  const ndcX = camRight / (depth * tan * aspect);
  const ndcY = camUp / (depth * tan);
  return {
    x: (ndcX + 1) * 0.5 * viewW,
    y: (1 - ndcY) * 0.5 * viewH,
    depth,
  };
}

// World point on the ground -> pixel on the page. The camera focus is the world point at the middle.
export function worldToScreen(wx, wy, camX, camY, viewW, viewH, height = 0) {
  const p = projectPoint(wx, wy, camX, camY, viewW, viewH, height);
  return { x: p.x, y: p.y };
}

// Pixel on the page -> world point on the ground. Used for clicks and aiming.
export function screenToWorld(sx, sy, camX, camY, viewW, viewH) {
  const { right, up, back } = BASIS;
  const dist = frame.dist / Math.max(0.01, frame.zoom);
  const tan = Math.tan((FOV * Math.PI) / 360);
  const aspect = viewW / Math.max(1, viewH);
  const ndcX = (sx / Math.max(1, viewW)) * 2 - 1;
  const ndcY = 1 - (sy / Math.max(1, viewH)) * 2;
  const dirX = -back.x + right.x * ndcX * tan * aspect + up.x * ndcY * tan;
  const dirY = -back.y + right.y * ndcX * tan * aspect + up.y * ndcY * tan;
  const dirZ = -back.z + right.z * ndcX * tan * aspect + up.z * ndcY * tan;
  const originY = back.y * dist;
  const t = Math.abs(dirY) > 1e-6 ? (frame.lift - originY) / dirY : 0;
  return {
    x: camX + back.x * dist + dirX * t,
    y: camY + back.z * dist + dirZ * t,
  };
}

export function cameraEye() {
  return BASIS.back;
}

// A circle on the ground becomes a flat oval on screen.
export function groundRadii(radius) {
  const { right, up } = BASIS;
  const dist = frame.dist / Math.max(0.01, frame.zoom);
  const px = (radius / dist) * (720 / (2 * Math.tan((FOV * Math.PI) / 360)));
  return {
    rx: px * Math.hypot(right.x, right.z),
    ry: px * Math.hypot(up.x, up.z),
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
  const { back } = BASIS;
  // Screen-up walks away from the camera. Screen-right follows the camera's right.
  const upX = -back.x;
  const upY = -back.z;
  const rightX = back.z;
  const rightY = -back.x;
  const upLen = Math.hypot(upX, upY) || 1;
  const rightLen = Math.hypot(rightX, rightY) || 1;
  let dx = 0;
  let dy = 0;
  if (keys.up) {
    dx += upX / upLen;
    dy += upY / upLen;
  }
  if (keys.down) {
    dx -= upX / upLen;
    dy -= upY / upLen;
  }
  if (keys.right) {
    dx += rightX / rightLen;
    dy += rightY / rightLen;
  }
  if (keys.left) {
    dx -= rightX / rightLen;
    dy -= rightY / rightLen;
  }
  return { dx, dy };
}
