// Camera-aligned minimap math. Town and the wilds use the diagonal ARPG camera
// at 35° azimuth, so W (up the screen) is a north-west step in world pixels.

export const CAM_AZIMUTH_DEG = 35;
export const CAM_PITCH_DEG = 48;

const AZIMUTH = (CAM_AZIMUTH_DEG * Math.PI) / 180;
const PITCH = (CAM_PITCH_DEG * Math.PI) / 180;

function cameraBack() {
  const x = Math.cos(PITCH) * Math.cos(AZIMUTH);
  const y = Math.sin(PITCH);
  const z = Math.cos(PITCH) * Math.sin(AZIMUTH);
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

const BACK = cameraBack();
const UP_X = -BACK.x;
const UP_Y = -BACK.z;
const UP_LEN = Math.hypot(UP_X, UP_Y) || 1;
const RIGHT_X = BACK.z;
const RIGHT_Y = -BACK.x;
const RIGHT_LEN = Math.hypot(RIGHT_X, RIGHT_Y) || 1;

export const SCREEN_UP = { x: UP_X / UP_LEN, y: UP_Y / UP_LEN };
export const SCREEN_RIGHT = { x: RIGHT_X / RIGHT_LEN, y: RIGHT_Y / RIGHT_LEN };

// World offset from the player -> minimap pixels. Screen-up walks toward the
// top of the minimap, and screen-right walks toward the right edge.
export function worldToMinimap(dx, dy) {
  return {
    x: dx * SCREEN_RIGHT.x + dy * SCREEN_RIGHT.y,
    y: -(dx * SCREEN_UP.x + dy * SCREEN_UP.y),
  };
}

export function minimapRotation() {
  // Unrotated maps draw +x to the right and +y down. Rotate so SCREEN_UP
  // points toward the top of the canvas.
  return Math.atan2(SCREEN_UP.x, -SCREEN_UP.y);
}
