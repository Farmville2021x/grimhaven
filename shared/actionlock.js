// Path of Exile 1 plants the character's feet for the swing or cast.
// The window is short, and it shrinks when the attack or cast is faster.
// A dash, leap, or blink is not a plant: those skills move on their own.

export const ACTION_LOCK_MIN = 0.12;
export const ACTION_LOCK_MAX = 0.35;

const MOVEMENT_KINDS = new Set(["dash", "leap", "blink"]);

export function isMovementSkill(kindOrTags) {
  if (typeof kindOrTags === "string") return MOVEMENT_KINDS.has(kindOrTags);
  if (Array.isArray(kindOrTags)) return kindOrTags.includes("Movement");
  return false;
}

// `timeSec` is the swing, cast, or skill cooldown the server is using.
// About 70% of that time, held inside 120–350ms, and never longer than the swing.
export function actionLockDuration(timeSec) {
  const t = Number(timeSec);
  if (!(t > 0)) return 0.28;
  const scaled = Math.min(ACTION_LOCK_MAX, Math.max(ACTION_LOCK_MIN, t * 0.7));
  return Math.min(t * 0.9, scaled);
}
