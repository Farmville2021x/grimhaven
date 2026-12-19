// Local footsteps, then a correction if the server disagrees.
// The server still owns the real position. This only decides what to draw.

import { blockedCircle, moveToward, tryMove } from "../shared/move.js";
import { actionLockDuration } from "../shared/actionlock.js";

export { actionLockDuration };

// The snapshot is the server's remaining plant. A cast the browser just
// sent may not be in that snapshot yet, so a pending local plant is kept
// until the server agrees or the window runs out.
export function reconcileActionLock(local, server, dt, pending) {
  const left = Math.max(0, (Number(local) || 0) - (dt > 0 ? dt : 0));
  const remote = Math.max(0, Number(server) || 0);
  if (remote > left) return remote;
  if (pending && left > 0) return left;
  return remote;
}

// Steady walking leaves the drawn character ahead of the last snapshot by
// about speed * RTT: the keypress is still on the way, and the snapshot is
// already old when it arrives. At 172 units/sec that lead is ~14 units at
// 80ms and ~34 at 200ms. A haste buff (around 240 units/sec) pushes it past
// 45. The old corrector treated anything past 28 (WASD) or 36 (click-to-move)
// as a mistake and pulled 18–20% of the whole gap every frame, with no dt.
// The character stepped past the line, got yanked under it, and stepped past
// it again. On a 144Hz display that yank landed more than twice as often.
// It reads as bumping an invisible wall, and the camera follows it.
//
// A normal lead is left alone. Only the part that cannot be delay is eased,
// and every ease is on the clock so 60Hz and 144Hz pull the same amount.
// Every ease also stops at a wall. A diagonal heading along a solid makes
// the sideways part of the error point into that solid; applying it buried
// the body, and from inside a wall it could not take another step.

// Seconds of lead that still count as latency, plus a few units of slack.
// 200ms RTT, one input tick, and one snapshot tick fit under half a second.
export const LEAD_SEC = 0.5;
export const LEAD_SLACK = 12;
// Farther than a sprint can carry anyone between snapshots. A shrine, a
// respawn, or a zone hop. Not a late packet: 240 units/sec for half a
// second is 120.
export const SNAP_DISTANCE = 640;

export function maxLead(pace, speedScale = 1) {
  const speed = Math.max(0, pace) * (speedScale > 0 ? speedScale : 1);
  return speed * LEAD_SEC + LEAD_SLACK;
}

export function createPredictMemory() {
  return {
    sx: null,
    sy: null,
    at: 0,
    vx: 0,
    vy: 0,
    still: 0,
    seenMoving: false,
    wasMoving: false,
  };
}

export function resetPredictMemory(memory, x, y, nowMs) {
  memory.sx = x;
  memory.sy = y;
  memory.at = nowMs;
  memory.vx = 0;
  memory.vy = 0;
  memory.still = 0;
  memory.seenMoving = false;
  memory.wasMoving = false;
}

// A sample is a warp when one update jumps farther than running can explain.
// Knockbacks are a few dozen units and stay an ease. A late snapshot of a
// walk is a large dt with an ordinary speed, so it is not a warp.
export function sampleJumped(dist, dt, pace) {
  if (dist > SNAP_DISTANCE) return true;
  if (!(dt > 0) || !(dist > 200) || !(dt < 0.25)) return false;
  return dist / dt > Math.max((pace || 0) * 3, 650);
}

export function noteServerSample(memory, x, y, nowMs, pace = 172) {
  if (memory.sx == null) {
    resetPredictMemory(memory, x, y, nowMs);
    return { jumped: false };
  }
  const dt = (nowMs - memory.at) / 1000;
  const dx = x - memory.sx;
  const dy = y - memory.sy;
  const dist = Math.hypot(dx, dy);
  if (sampleJumped(dist, dt, pace)) {
    resetPredictMemory(memory, x, y, nowMs);
    return { jumped: true };
  }
  if (dt >= 0.001 && dt <= 2.5) {
    memory.vx = dx / dt;
    memory.vy = dy / dt;
    const inst = dist / dt;
    // Only a normal snapshot gap votes on "stopped". A late packet covers
    // the same step with a long dt, and a burst of them shares one timestamp.
    // Treating that as a stop reels the walker backward on ordinary jitter.
    if (dt <= 0.08) {
      if (inst < 36) memory.still += 1;
      else {
        memory.still = 0;
        if (inst > 50) memory.seenMoving = true;
      }
    } else if (inst > 50) {
      memory.seenMoving = true;
      memory.still = 0;
    }
  }
  memory.sx = x;
  memory.sy = y;
  memory.at = nowMs;
  return { jumped: false };
}

function smooth(rate, dt) {
  if (!(dt > 0)) return 1;
  return 1 - Math.exp(-rate * dt);
}

// A correction may close a long gap, but one frame must not leap. 520
// units/sec stays under 10 units at 60Hz and matches a 144Hz display.
function maxCorrection(dt) {
  if (!(dt > 0)) return 0;
  return 520 * dt;
}

function buried(map, x, y, radius) {
  return !!(map && radius > 0 && blockedCircle(map, x, y, radius));
}

// The server position is on walkable ground. Step from a buried ghost
// toward it and stop on the first free point, so the body leaves the
// wall instead of jumping the whole gap.
function extractToward(ghost, x, y, map, radius) {
  if (!buried(map, ghost.x, ghost.y, radius)) return false;
  if (!map || !(radius > 0) || buried(map, x, y, radius)) {
    ghost.x = x;
    ghost.y = y;
    return true;
  }
  const x0 = ghost.x;
  const y0 = ghost.y;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    const px = x0 + (x - x0) * mid;
    const py = y0 + (y - y0) * mid;
    if (buried(map, px, py, radius)) lo = mid;
    else hi = mid;
  }
  ghost.x = x0 + (x - x0) * hi;
  ghost.y = y0 + (y - y0) * hi;
  if (buried(map, ghost.x, ghost.y, radius)) {
    ghost.x = x;
    ghost.y = y;
  }
  return true;
}

// Move toward a point, but never through a wall. A buried body is lifted
// out toward the server first; tryMove cannot leave a solid it starts in.
function shiftToward(ghost, x, y, dist, map, radius) {
  const dx = x - ghost.x;
  const dy = y - ghost.y;
  const err = Math.hypot(dx, dy);
  if (!(dist > 0) || !(err > 0)) return;
  if (extractToward(ghost, x, y, map, radius)) return;
  const scale = Math.min(1, dist / err);
  const mx = dx * scale;
  const my = dy * scale;
  if (!map || !(radius > 0)) {
    ghost.x += mx;
    ghost.y += my;
    return;
  }
  const body = { x: ghost.x, y: ghost.y, radius };
  tryMove(body, mx, my, map);
  ghost.x = body.x;
  ghost.y = body.y;
}

// Move the ghost for one displayed frame, then ease it toward `server`
// only where the snapshot cannot be explained by latency.
// intent.kind: "dead" | "wasd" | "chase" | "moveto" | "idle"
export function stepPrediction(ghost, server, dt, opts) {
  const memory = opts.memory || createPredictMemory();
  const pace = opts.pace || 0;
  const speedScale = opts.speedScale > 0 ? opts.speedScale : 1;
  const intent = opts.intent || { kind: "idle" };
  const map = opts.map;
  const radius = opts.radius;

  if (intent.kind === "dead") {
    ghost.x = server.x;
    ghost.y = server.y;
    ghost.speed = 0;
    memory.wasMoving = false;
    return { snapped: false, arrived: false, error: 0 };
  }

  if (opts.planted) {
    const err = Math.hypot(server.x - ghost.x, server.y - ghost.y);
    if (err > SNAP_DISTANCE) {
      ghost.x = server.x;
      ghost.y = server.y;
      ghost.speed = 0;
      memory.wasMoving = false;
      return { snapped: true, arrived: false, error: 0 };
    }
    extractToward(ghost, server.x, server.y, map, radius);
    const after = Math.hypot(server.x - ghost.x, server.y - ghost.y);
    const cap = maxLead(pace, 1);
    if (after > cap) {
      shiftToward(ghost, server.x, server.y, Math.min(after - cap, maxCorrection(dt)), map, radius);
    }
    ghost.speed = 0;
    memory.wasMoving = false;
    return { snapped: false, arrived: false, error: Math.hypot(server.x - ghost.x, server.y - ghost.y) };
  }

  const stepX = ghost.x;
  const stepY = ghost.y;
  const errBefore = Math.hypot(server.x - ghost.x, server.y - ghost.y);
  if (errBefore > SNAP_DISTANCE) {
    ghost.x = server.x;
    ghost.y = server.y;
    ghost.speed = 0;
    return { snapped: true, arrived: false, error: 0 };
  }

  // A lateral nudge can leave the body inside a wall. tryMove then fails
  // in every direction and the ghost freezes while the server walks off.
  // The server point is walkable, so climb back out along that line first.
  extractToward(ghost, server.x, server.y, map, radius);

  const body = { x: ghost.x, y: ghost.y, radius };
  const moveX = body.x;
  const moveY = body.y;
  let moving = false;
  let arrived = false;
  let dirX = 0;
  let dirY = 0;

  if (intent.kind === "wasd") {
    const len = Math.hypot(intent.dx || 0, intent.dy || 0);
    if (len > 0) {
      dirX = intent.dx / len;
      dirY = intent.dy / len;
      tryMove(body, dirX * pace * speedScale * dt, dirY * pace * speedScale * dt, map);
      moving = true;
    }
  } else if (intent.kind === "chase") {
    const dx = (intent.tx ?? body.x) - body.x;
    const dy = (intent.ty ?? body.y) - body.y;
    const dist = Math.hypot(dx, dy);
    if (dist > (intent.stopRange ?? 0)) {
      dirX = dx / dist;
      dirY = dy / dist;
      moveToward(body, intent.tx, intent.ty, pace, dt, map, speedScale);
      moving = true;
    }
  } else if (intent.kind === "moveto") {
    const dx = (intent.tx ?? body.x) - body.x;
    const dy = (intent.ty ?? body.y) - body.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.5) {
      dirX = dx / dist;
      dirY = dy / dist;
    }
    moveToward(body, intent.tx, intent.ty, pace, dt, map, speedScale);
    if (Math.hypot((intent.tx ?? body.x) - body.x, (intent.ty ?? body.y) - body.y) < (intent.arrive ?? 8)) {
      arrived = true;
    } else {
      moving = true;
    }
  }

  const moved = Math.hypot(body.x - moveX, body.y - moveY);
  const commanded = pace * speedScale * dt;
  // The shared tiles stopped this step. The snapshot is behind by a normal
  // lead and will arrive at the same wall. Pulling now would bounce off it.
  const blocked = moving && commanded > 0.001 && moved < commanded * 0.35;

  if (moving && !memory.wasMoving) {
    memory.seenMoving = false;
    memory.still = 0;
  }
  memory.wasMoving = moving;

  ghost.x = body.x;
  ghost.y = body.y;
  const snapped = reconcile(ghost, server, dt, {
    moving,
    blocked,
    dirX,
    dirY,
    pace,
    speedScale,
    memory,
    map,
    radius,
  });

  const dx = ghost.x - stepX;
  const dy = ghost.y - stepY;
  const dist = Math.hypot(dx, dy);
  if (snapped || dist > 80 || !(dt > 0)) ghost.speed = 0;
  else {
    ghost.speed = Math.min(dist / dt, pace * speedScale * 1.3);
    if (dist > 0.2) ghost.angle = Math.atan2(dy, dx);
  }

  return {
    snapped,
    arrived,
    error: Math.hypot(server.x - ghost.x, server.y - ghost.y),
  };
}

function reconcile(ghost, server, dt, ctx) {
  const { moving, blocked, dirX, dirY, pace, speedScale, memory, map, radius } = ctx;
  let dx = server.x - ghost.x;
  let dy = server.y - ghost.y;
  let err = Math.hypot(dx, dy);
  if (err > SNAP_DISTANCE) {
    ghost.x = server.x;
    ghost.y = server.y;
    return true;
  }
  if (extractToward(ghost, server.x, server.y, map, radius)) {
    dx = server.x - ghost.x;
    dy = server.y - ghost.y;
    err = Math.hypot(dx, dy);
  }
  if (!(err > 0)) return false;

  const cap = maxLead(pace, speedScale);
  const serverSpeed = Math.hypot(memory.vx || 0, memory.vy || 0);
  // Positive when the snapshot is travelling further from the drawn body.
  const away = (memory.vx || 0) * dx + (memory.vy || 0) * dy;

  if (!moving) {
    // The snapshot is still walking to the spot where the key came up.
    // Hold. Rewinding to the stale point, then following the snapshot
    // forward, is a stumble at the end of every move.
    const closing = -away;
    if (serverSpeed > 30 && closing > 0 && err <= cap) return false;
    shiftToward(ghost, server.x, server.y, Math.min(err * smooth(12, dt), maxCorrection(dt)), map, radius);
    return false;
  }

  if (blocked) {
    // "Still" is also true for the moment after a key goes down, before
    // the server has taken a step. Reeling the body back then, and walking
    // into the wall again, is a two-unit shudder. Only a server that was
    // moving and then stopped is an obstacle. The last step that fits
    // leaves the coarser tick a few units short of the same wall; that
    // gap is contact, not a disagreement, and pulling it shudders too.
    const stoppedHere = memory.seenMoving && (memory.still || 0) >= 2;
    const contactGap = pace * speedScale / 30 + 4;
    const leftBehind = err > Math.min(cap, 140);
    const trappedAway = serverSpeed > 30 && away > 0;
    if (stoppedHere && err > contactGap && !trappedAway) {
      shiftToward(ghost, server.x, server.y, Math.min(err * smooth(8, dt), maxCorrection(dt)), map, radius);
    } else if (trappedAway && (leftBehind || err > contactGap)) {
      // The tiles have the body, and the server is walking off. Ease
      // toward it instead of waiting for the 640-unit warp snap. A gap
      // inside the latency budget keeps only a little extra pace.
      const surplus = leftBehind ? err - Math.min(cap, 96) : err;
      const follow = Math.max(pace * speedScale * dt * 1.35, surplus * smooth(8, dt));
      shiftToward(ghost, server.x, server.y, Math.min(err, follow, maxCorrection(dt)), map, radius);
    }
    return false;
  }

  if (dirX || dirY) {
    const along = dx * dirX + dy * dirY;
    const latX = dx - dirX * along;
    const latY = dy - dirY * along;
    const lateral = Math.hypot(latX, latY);
    if (lateral > 3) {
      const fix = smooth(6, dt);
      const mx = latX * fix;
      const my = latY * fix;
      // A diagonal heading along a wall makes this "sideways" vector
      // point straight into the solid. Skip the whole nudge. Applying
      // the free axis would drag the body back along the wall.
      const intoWall = map && radius > 0 && blockedCircle(map, ghost.x + mx, ghost.y + my, radius);
      if (!intoWall) {
        shiftToward(ghost, ghost.x + mx, ghost.y + my, Math.hypot(mx, my), map, radius);
        dx = server.x - ghost.x;
        dy = server.y - ghost.y;
        err = Math.hypot(dx, dy);
      }
    }
  }

  // The server was keeping up and then stopped (another player, a hazard
  // the tiles do not show). Ease the whole gap. A lead that merely grew
  // past the latency budget loses only the surplus, so the drawn body is
  // not yanked back under the line it just crossed.
  const stopped = memory.seenMoving && (memory.still || 0) >= 2;
  if (!(stopped && err > 4) && !(err > cap)) return false;
  const surplus = stopped ? err : err - cap;
  if (!(surplus > 0.05) || !(err > 0)) return false;
  const pull = Math.min(err, surplus * smooth(stopped ? 12 : 8, dt));
  shiftToward(ghost, server.x, server.y, pull, map, radius);
  return false;
}

// The old follow, on a clock. A snapped camera (a new zone) lands in one step.
export function stepCamera(camera, focus, dt, snap) {
  const k = snap || !(dt > 0) ? 1 : Math.min(1, dt * 8);
  camera.x += (focus.x - camera.x) * k;
  camera.y += (focus.y - camera.y) * k;
  return camera;
}
