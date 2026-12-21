// How a figure on screen decides to idle, walk, or run, which way it turns,
// and how another player's position is filled in between server updates.
// No drawing here. The server still owns the real positions.

// Fallback swing window when the server has not sent a clip-locked cooldown yet.
export const ATTACK_SHOW = 1.1333;

export function attackShowDuration(you) {
  const cooldown = Number(you?.cooldown);
  if (cooldown > 0) return cooldown;
  const anim = Number(you?.attackAnim);
  const rate = Number(you?.attackRate);
  if (anim > 0 && rate > 0) return anim / rate;
  return ATTACK_SHOW;
}

// A step farther than this in one update is a teleport (a new zone, a respawn).
const TELEPORT = 130;
const MAX_SPEED = 420;

// Authored travel of the in-place clips, in the model's own units per second.
// Measured from the root-motion twin of each clip (how far the pelvis travels
// in one cycle) divided by the cycle length. Multiply by the model's scale
// to get world units per second, then play the clip at speed / that number
// so the feet keep up with the ground.
// Walk and run are how far the figure travels, in the model's own units,
// during one second of the clip played at normal speed. The plate knight's
// cycles were measured from the stride. The orc uses the same clip names.
const HUMANOID = {
  walk: 1.35,
  run: 3.1,
  idle: "Idle",
  walkClip: "Walking_A",
  runClip: "Running_A",
};

const ORC_RIG = {
  walk: 1.62,
  run: 3.7,
  idle: "Idle",
  walkClip: "Walk",
  runClip: "Run",
  attack: { clip: "Attack", from: 0.4, to: 0.95 },
};

export const RIGS = {
  knight: {
    walk: 1.25,
    run: 2.8,
    idle: "Idle",
    walkClip: "Walk",
    runClip: "Run",
    attack: { clip: "Attack", from: 0.08, to: 0.42 },
  },
  // The orc warrior and the hooded reaver share this skeleton, so they share
  // this stride. The ranger and mage play the same clips with human limb lengths.
  orc: ORC_RIG,
  ranger: ORC_RIG,
  mage: ORC_RIG,
  kaykitKnight: { ...HUMANOID, attack: { clip: "1H_Melee_Attack_Chop", from: 0.2, to: 0.72 } },
  // Old Tom, the KayKit barbarian. The player reaver uses the orc rig.
  reaver: { ...HUMANOID, attack: { clip: "2H_Melee_Attack_Chop", from: 0.2, to: 0.72 } },
  bandit: { ...HUMANOID, attack: { clip: "Dualwield_Melee_Attack_Chop", from: 0.15, to: 0.62 } },
  // The necromancer plays these same clips on the shared 25-bone rig.
  necro: ORC_RIG,
  warden: { ...HUMANOID, walk: 1.15, run: 2.6, attack: { clip: "1H_Melee_Attack_Chop", from: 0.2, to: 0.7 } },
  skeleton: { ...HUMANOID, walk: 1.15, run: 2.6, attack: { clip: "1H_Melee_Attack_Chop", from: 0.18, to: 0.62 } },
  // Walk's extras.groundSpeed_mps is 3. The same clip covers a jog, so run
  // uses it too. Spawn, Attack, and Death are one-shots in animate.js.
  skeletonWarrior: {
    walk: 3,
    run: 3,
    idle: "Idle",
    walkClip: "Walk",
    runClip: "Walk",
    attack: { clip: "Attack", from: 0, to: 0.533 },
  },
  // Same Spawn, Idle, Walk, Attack, and Death names as the warrior. Attack is 0.8 s.
  skeletonArcher: {
    walk: 3,
    run: 3,
    idle: "Idle",
    walkClip: "Walk",
    runClip: "Walk",
    attack: { clip: "Attack", from: 0, to: 0.8 },
  },
  // Walk extras.groundSpeed_mps is 2.4. Attack is 1.2 s.
  boneGolem: {
    walk: 2.4,
    run: 2.4,
    idle: "Idle",
    walkClip: "Walk",
    runClip: "Walk",
    attack: { clip: "Attack", from: 0, to: 1.2 },
  },
  rat: {
    walk: 1.6,
    run: 3.2,
    idle: "Idle",
    walkClip: "Walk",
    runClip: "Run",
    attack: { clip: "Attack", from: 0.02, to: 0.26 },
  },
};

export function naturalSpeed(unitsPerSecond, scale) {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return unitsPerSecond * s;
}

export function playRate(speed, natural) {
  if (!(natural > 1) || !(speed > 1)) return 1;
  const rate = speed / natural;
  return Math.max(0.65, Math.min(2.45, rate));
}

// prev is the gait already showing, so a speed sitting on the boundary
// does not flicker between two cycles.
export function pickGait(speed, prev, walkNatural, runNatural) {
  const idleOn = 14;
  const idleOff = 26;
  // The run clip's own pace is a jog. Slower than that, including a shambling
  // corpse, uses the walk. The player's full pace is well above it, so they run.
  const runOn = runNatural * 1.05;
  const runOff = runNatural * 0.8;
  const gait = prev === "walk" || prev === "run" ? prev : "idle";
  if (gait === "run") {
    if (speed < idleOn) return "idle";
    if (speed < runOff) return "walk";
    return "run";
  }
  if (gait === "walk") {
    if (speed < idleOn) return "idle";
    if (speed >= runOn) return "run";
    return "walk";
  }
  if (speed >= runOn) return "run";
  if (speed >= idleOff) return "walk";
  return "idle";
}

// Shortest-way turn. rate is radians per second.
export function dampAngle(current, target, rate, dt) {
  if (!Number.isFinite(target)) return Number.isFinite(current) ? current : 0;
  if (!Number.isFinite(current)) return target;
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  const step = Math.max(0, rate) * Math.max(0, dt);
  if (Math.abs(diff) <= step) return target;
  return current + Math.sign(diff) * step;
}

// Moving: face the way the feet go. Attacking or standing: face the aim.
export function facingAngle({ speed, moveAngle, aim, attacking }) {
  if (attacking && Number.isFinite(aim)) return aim;
  if (speed >= 28 && Number.isFinite(moveAngle)) return moveAngle;
  if (Number.isFinite(aim)) return aim;
  if (Number.isFinite(moveAngle)) return moveAngle;
  return 0;
}

export function measureStep(prevX, prevZ, x, z, dt) {
  if (prevX == null || prevZ == null || !(dt > 0)) return { speed: 0, angle: null, teleport: false };
  const dx = x - prevX;
  const dz = z - prevZ;
  const dist = Math.hypot(dx, dz);
  if (dist > TELEPORT) return { speed: 0, angle: null, teleport: true };
  const speed = dist / dt;
  if (speed > MAX_SPEED) return { speed: 0, angle: null, teleport: true };
  const angle = dist > 0.25 ? Math.atan2(dz, dx) : null;
  return { speed, angle, teleport: false };
}

// One server position starts a straight glide from wherever the figure is
// already drawn. The glide lasts about one server tick, then the figure
// waits on that spot instead of crawling onward.
export function noteServerMove(motion, x, y, now, shownX, shownY) {
  if (!motion) {
    return {
      fromX: x,
      fromY: y,
      toX: x,
      toY: y,
      acc: 1,
      span: 1,
      vx: 0,
      vy: 0,
      speed: 0,
      lastT: now,
    };
  }
  const jump = Math.hypot(x - motion.toX, y - motion.toY);
  if (jump > 180) {
    return {
      fromX: x,
      fromY: y,
      toX: x,
      toY: y,
      acc: 1,
      span: 1,
      vx: 0,
      vy: 0,
      speed: 0,
      lastT: now,
    };
  }
  const span = Math.min(80, Math.max(20, now - (motion.lastT || now)));
  const fromX = Number.isFinite(shownX) ? shownX : motion.toX;
  const fromY = Number.isFinite(shownY) ? shownY : motion.toY;
  const dx = x - fromX;
  const dy = y - fromY;
  const dist = Math.hypot(dx, dy);
  const speed = dist < 0.8 ? 0 : dist / (span / 1000);
  const vx = dist > 0.001 ? (dx / dist) * speed : 0;
  const vy = dist > 0.001 ? (dy / dist) * speed : 0;
  return { fromX, fromY, toX: x, toY: y, acc: 0, span, vx, vy, speed, lastT: now };
}

export function advanceServerMove(motion, dt) {
  if (!motion) return { x: 0, y: 0, vx: 0, vy: 0, speed: 0 };
  const acc = Math.min(motion.span, motion.acc + Math.max(0, dt) * 1000);
  motion.acc = acc;
  const u = motion.span <= 0 ? 1 : acc / motion.span;
  return {
    x: motion.fromX + (motion.toX - motion.fromX) * u,
    y: motion.fromY + (motion.toY - motion.fromY) * u,
    vx: motion.vx,
    vy: motion.vy,
    speed: motion.speed,
  };
}
