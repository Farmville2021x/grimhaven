import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SNAP_DISTANCE,
  createPredictMemory,
  maxLead,
  noteServerSample,
  sampleJumped,
  stepCamera,
  stepPrediction,
} from "../client/predict.js";
import { T, TILE_SIZE } from "../shared/tiles.js";
import { blockedCircle, moveToward, tryMove } from "../shared/move.js";

function field(solidCol) {
  const cols = 80;
  const rows = 24;
  const tiles = new Array(cols * rows).fill(T.GRASS);
  if (solidCol != null) {
    for (let row = 0; row < rows; row++) tiles[row * cols + solidCol] = T.WALL;
  }
  return { tiles, cols, rows, tileSize: TILE_SIZE };
}

// The corrector this replaces. err is taken before the step, then 18–20% of
// the whole gap is pulled with no dt. 96 snaps. Kept here so the latency
// sim can show that this chatters and the new step does not.
function legacyStep(ghost, server, dt, { map, radius, pace, intent }) {
  const err = Math.hypot(server.x - ghost.x, server.y - ghost.y);
  if (err > 96) {
    ghost.x = server.x;
    ghost.y = server.y;
  }
  const body = { x: ghost.x, y: ghost.y, radius };
  if (intent.kind === "wasd") {
    const len = Math.hypot(intent.dx || 0, intent.dy || 0);
    if (len > 0) {
      tryMove(body, (intent.dx / len) * pace * dt, (intent.dy / len) * pace * dt, map);
    }
    ghost.x = body.x;
    ghost.y = body.y;
    if (err > 28) {
      ghost.x += (server.x - ghost.x) * 0.18;
      ghost.y += (server.y - ghost.y) * 0.18;
    }
  } else if (intent.kind === "moveto") {
    moveToward(body, intent.tx, intent.ty, pace, dt, map, 1);
    ghost.x = body.x;
    ghost.y = body.y;
    if (Math.hypot(intent.tx - ghost.x, intent.ty - ghost.y) < (intent.arrive ?? 8)) {
      /* arrived; the caller drops the order */
    }
    if (err > 36) {
      ghost.x += (server.x - ghost.x) * 0.2;
      ghost.y += (server.y - ghost.y) * 0.2;
    }
  } else {
    const k = Math.min(1, dt * 16);
    ghost.x += (server.x - ghost.x) * k;
    ghost.y += (server.y - ghost.y) * k;
  }
  const dist = Math.hypot(ghost.x - body.x, ghost.y - body.y);
  ghost.speed = dt > 0 ? dist / dt : 0;
}

// One walker, one server, a delay of rtt/2 each way, snapshots at 30Hz.
// The first key packet waits a full input tick, the way setInterval can.
function runWalk(opts) {
  const hz = opts.hz;
  const rttMs = opts.rttMs;
  const pace = opts.pace ?? 172;
  const seconds = opts.seconds ?? 2.2;
  const mode = opts.mode ?? "wasd";
  const releaseMs = opts.releaseMs ?? null;
  const stepKind = opts.step ?? "predict";
  const jitterAt = opts.jitterAt ?? null;
  const jitterMs = opts.jitterMs ?? 0;
  const radius = 10;
  const origin = 200;
  const dtMs = 1000 / hz;
  const tickMs = 1000 / 30;
  const oneWayMs = rttMs / 2;
  const clientMap = opts.clientMap || field();
  const serverMap = opts.serverMap || clientMap;
  const target = { x: origin + 8000, y: origin };

  const server = { x: origin, y: origin, radius };
  const ghost = { x: origin, y: origin, speed: 0, angle: 0 };
  const camera = { x: origin, y: origin };
  const memory = createPredictMemory();
  let you = { x: origin, y: origin };
  noteServerSample(memory, you.x, you.y, 0, pace);

  let sendAt = tickMs;
  let tickIndex = 0;
  const inputs = [];
  const snaps = [];
  let arrived = null;

  let peakBack = 0;
  let peakCamBack = 0;
  let backFrames = 0;
  let reversals = 0;
  let travelSign = 0;
  let maxForward = 0;
  let minSpeed = Infinity;
  let leadSum = 0;
  let leadN = 0;
  let maxX = origin;
  let backAfterRelease = 0;

  const directionAt = (ms) => {
    if (!opts.turns) return { dx: 1, dy: 0 };
    if (ms < 700) return { dx: 1, dy: 0 };
    if (ms < 1400) return { dx: 0, dy: 1 };
    return { dx: -1, dy: 0 };
  };

  const frames = Math.round((seconds * 1000) / dtMs);
  for (let n = 1; n <= frames; n++) {
    const now = n * dtMs;
    while (sendAt <= now) {
      const up = releaseMs == null || sendAt < releaseMs;
      const dir = directionAt(sendAt);
      inputs.push({
        at: sendAt + oneWayMs,
        dx: up && mode === "wasd" ? dir.dx : 0,
        dy: up && mode === "wasd" ? dir.dy : 0,
        moveTo: up && mode === "moveto" ? target : null,
      });
      sendAt += tickMs;
    }
    while (tickIndex * tickMs <= now + 1e-4) {
      const serverTime = tickIndex * tickMs;
      while (inputs.length && inputs[0].at <= serverTime + 1e-4) arrived = inputs.shift();
      if (arrived && serverTime + 1e-4 >= arrived.at) {
        const step = tickMs / 1000;
        if (arrived.dx || arrived.dy) {
          const len = Math.hypot(arrived.dx, arrived.dy) || 1;
          tryMove(
            server,
            (arrived.dx / len) * pace * step,
            (arrived.dy / len) * pace * step,
            serverMap,
          );
        } else if (arrived.moveTo) {
          const dist = Math.hypot(arrived.moveTo.x - server.x, arrived.moveTo.y - server.y);
          if (dist > 6) moveToward(server, arrived.moveTo.x, arrived.moveTo.y, pace, step, serverMap, 1);
        }
      }
      let deliver = serverTime + oneWayMs;
      if (jitterAt != null && deliver >= jitterAt && deliver < jitterAt + jitterMs) deliver = jitterAt + jitterMs;
      snaps.push({ at: deliver, x: server.x, y: server.y });
      tickIndex += 1;
    }
    while (snaps.length && snaps[0].at <= now + 1e-4) {
      const snap = snaps.shift();
      you = { x: snap.x, y: snap.y };
      if (stepKind === "predict") noteServerSample(memory, you.x, you.y, snap.at, pace);
    }

    const beforeX = ghost.x;
    const beforeY = ghost.y;
    const camBefore = camera.x;
    const released = releaseMs != null && now >= releaseMs;
    const dir = directionAt(now);
    const intent = released
      ? { kind: "idle" }
      : mode === "moveto"
        ? { kind: "moveto", tx: target.x, ty: target.y, arrive: 8 }
        : { kind: "wasd", dx: dir.dx, dy: dir.dy };
    const dt = dtMs / 1000;
    if (stepKind === "legacy") legacyStep(ghost, you, dt, { map: clientMap, radius, pace, intent });
    else {
      stepPrediction(ghost, you, dt, {
        map: clientMap,
        radius,
        pace,
        speedScale: 1,
        intent,
        memory,
      });
    }
    stepCamera(camera, ghost, dt, false);

    const movedX = ghost.x - beforeX;
    const movedY = ghost.y - beforeY;
    const along = movedX * dir.dx + movedY * dir.dy;
    const back = released ? beforeX - ghost.x : -along;
    if (back > peakBack) peakBack = back;
    if (back > 0.5) backFrames += 1;
    if (released) backAfterRelease += Math.max(0, back);
    const sign = along > 0.4 ? 1 : along < -0.4 ? -1 : 0;
    if (sign && travelSign && sign !== travelSign) reversals += 1;
    if (sign) travelSign = sign;
    const camBack = camBefore - camera.x;
    if (camBack > peakCamBack) peakCamBack = camBack;
    const forward = Math.hypot(movedX, movedY);
    if (forward > maxForward) maxForward = forward;
    if (now > 600 && !released) {
      leadSum += Math.hypot(ghost.x - you.x, ghost.y - you.y);
      leadN += 1;
      if (ghost.speed < minSpeed) minSpeed = ghost.speed;
    }
    if (ghost.x > maxX) maxX = ghost.x;
  }

  return {
    ghost,
    server,
    you,
    camera,
    peakBack,
    peakCamBack,
    backFrames,
    reversals,
    backAfterRelease,
    maxForward,
    minSpeed,
    lead: leadN ? leadSum / leadN : 0,
    retreat: maxX - ghost.x,
    err: Math.hypot(ghost.x - server.x, ghost.y - server.y),
  };
}

function assertSmooth(result, label) {
  assert.ok(result.peakBack < 0.2, `${label} yanked backward ${result.peakBack.toFixed(2)}`);
  assert.equal(result.backFrames, 0, `${label} reversed on ${result.backFrames} frames`);
  assert.equal(result.reversals, 0, `${label} oscillated ${result.reversals} times`);
  assert.ok(result.peakCamBack < 0.2, `${label} camera yanked ${result.peakCamBack.toFixed(2)}`);
  assert.ok(result.lead < maxLead(result.pace || 172) + 1, `${label} lead ${result.lead.toFixed(1)} escaped the budget`);
  assert.ok(result.minSpeed > 0, `${label} speed collapsed`);
}

const RTTS = [50, 80, 120, 160, 200];
const RATES = [60, 144];
const PACES = [172, 240];

test("WASD under 50–200ms does not rubber-band at 60Hz or 144Hz", () => {
  for (const hz of RATES) {
    for (const rttMs of RTTS) {
      for (const pace of PACES) {
        const label = `WASD ${hz}Hz ${rttMs}ms pace ${pace}`;
        const result = runWalk({ hz, rttMs, pace, mode: "wasd", seconds: 2 });
        result.pace = pace;
        assertSmooth(result, label);
        assert.ok(result.minSpeed > pace * 0.85, `${label} speed dipped to ${result.minSpeed.toFixed(1)}`);
        assert.ok(result.ghost.x > result.server.x, `${label} fell behind the server`);
      }
    }
  }
});

test("click-to-move under 50–200ms does not rubber-band at 60Hz or 144Hz", () => {
  for (const hz of RATES) {
    for (const rttMs of RTTS) {
      for (const pace of PACES) {
        const label = `click ${hz}Hz ${rttMs}ms pace ${pace}`;
        const result = runWalk({ hz, rttMs, pace, mode: "moveto", seconds: 2 });
        result.pace = pace;
        assertSmooth(result, label);
        assert.ok(result.minSpeed > pace * 0.85, `${label} speed dipped to ${result.minSpeed.toFixed(1)}`);
      }
    }
  }
});

test("the old per-frame nudge yanks, and a 144Hz display yanks harder", () => {
  const slow = runWalk({ hz: 60, rttMs: 200, pace: 240, mode: "wasd", seconds: 1.2, step: "legacy" });
  const fast = runWalk({ hz: 144, rttMs: 200, pace: 240, mode: "wasd", seconds: 1.2, step: "legacy" });
  const fixed = runWalk({ hz: 144, rttMs: 200, pace: 240, mode: "wasd", seconds: 1.2 });
  assert.ok(slow.peakBack > 1, `60Hz legacy yank ${slow.peakBack.toFixed(2)}`);
  assert.ok(fast.peakBack > slow.peakBack + 0.5, `144Hz ${fast.peakBack.toFixed(2)} should exceed 60Hz ${slow.peakBack.toFixed(2)}`);
  assert.ok(fixed.peakBack < 0.2, `fixed yank ${fixed.peakBack.toFixed(2)}`);
  assert.equal(fixed.reversals, 0);

  const turned = runWalk({ hz: 144, rttMs: 180, pace: 200, mode: "wasd", seconds: 2, turns: true });
  const turnedOld = runWalk({ hz: 144, rttMs: 180, pace: 200, mode: "wasd", seconds: 2, turns: true, step: "legacy" });
  assert.ok(turned.peakBack < 0.5, `turn yanked ${turned.peakBack.toFixed(2)}`);
  assert.ok(turned.reversals < 2, `turn oscillated ${turned.reversals}`);
  assert.ok(turnedOld.backFrames > turned.backFrames + 4, `legacy turns ${turnedOld.backFrames} vs ${turned.backFrames}`);
});

test("a 200ms lead sits past the old thresholds and inside the new budget", () => {
  const result = runWalk({ hz: 144, rttMs: 200, pace: 200, mode: "wasd", seconds: 2 });
  assert.ok(result.lead > 36, `lead ${result.lead.toFixed(1)} never reached the old click threshold`);
  assert.ok(result.lead < maxLead(200), `lead ${result.lead.toFixed(1)} exceeded maxLead ${maxLead(200)}`);
  assert.ok(result.peakBack < 0.2);
});

test("60Hz and 144Hz agree on where a latent walk ends", () => {
  for (const mode of ["wasd", "moveto"]) {
    for (const rttMs of [80, 200]) {
      const a = runWalk({ hz: 60, rttMs, pace: 200, mode, seconds: 1.5 });
      const b = runWalk({ hz: 144, rttMs, pace: 200, mode, seconds: 1.5 });
      const gap = Math.abs(a.ghost.x - b.ghost.x);
      assert.ok(gap < 1.5, `${mode} ${rttMs}ms ended ${gap.toFixed(2)} apart`);
      assert.ok(Math.abs(a.camera.x - b.camera.x) < 3, `${mode} cameras diverged`);
    }
  }
});

test("letting go converges without a rewind, and a shared wall does not bounce", () => {
  for (const hz of RATES) {
    for (const mode of ["wasd", "moveto"]) {
      const stopped = runWalk({
        hz,
        rttMs: 180,
        pace: 172,
        mode,
        seconds: 2.2,
        releaseMs: 1200,
      });
      assert.ok(stopped.backAfterRelease < 10, `${mode} ${hz}Hz slid back ${stopped.backAfterRelease.toFixed(1)} on release`);
      assert.ok(stopped.peakBack < 2.5, `${mode} ${hz}Hz release yank ${stopped.peakBack.toFixed(2)}`);
      assert.ok(stopped.err < 8, `${mode} ${hz}Hz stopped ${stopped.err.toFixed(1)} from the server`);
      assert.ok(stopped.peakCamBack < 2.5, `${mode} ${hz}Hz camera jerked on release`);
    }
  }

  const wallCol = 16;
  const blocked = field(wallCol);
  for (const hz of RATES) {
    const hit = runWalk({
      hz,
      rttMs: 160,
      pace: 172,
      mode: "wasd",
      seconds: 2.4,
      clientMap: blocked,
      serverMap: blocked,
    });
    assert.ok(hit.retreat < 3, `${hz}Hz bounced ${hit.retreat.toFixed(1)} off the wall`);
    assert.ok(hit.peakBack < 1, `${hz}Hz wall yank ${hit.peakBack.toFixed(2)}`);
    assert.ok(hit.err < 8, `${hz}Hz wall left ${hit.err.toFixed(1)} of error`);
    assert.ok(hit.peakCamBack < 1, `${hz}Hz camera jerked at the wall`);
  }
});

test("a server-only obstacle eases in, and a late packet does not snap", () => {
  const wallCol = 16;
  const open = field();
  const blocked = field(wallCol);
  for (const hz of RATES) {
    const hit = runWalk({
      hz,
      rttMs: 160,
      pace: 180,
      mode: "wasd",
      seconds: 2.6,
      clientMap: open,
      serverMap: blocked,
    });
    assert.ok(hit.err < 28, `${hz}Hz stayed ${hit.err.toFixed(1)} past the server obstacle`);
    assert.ok(hit.peakBack < 12, `${hz}Hz obstacle yank ${hit.peakBack.toFixed(2)}`);
    assert.ok(hit.reversals < 4, `${hz}Hz obstacle oscillated ${hit.reversals} times`);
    assert.ok(hit.maxForward < 8, `${hz}Hz stepped ${hit.maxForward.toFixed(1)} in one frame`);
    assert.equal(hit.ghost.x > hit.server.x - 1, true);
    const old = runWalk({
      hz,
      rttMs: 160,
      pace: 180,
      mode: "wasd",
      seconds: 2.6,
      clientMap: open,
      serverMap: blocked,
      step: "legacy",
    });
    assert.ok(old.reversals > 12, `${hz}Hz legacy obstacle reversals ${old.reversals}`);
    assert.ok(old.peakBack > 1, `${hz}Hz legacy obstacle yank ${old.peakBack.toFixed(2)}`);
  }

  const late = runWalk({
    hz: 144,
    rttMs: 200,
    pace: 240,
    mode: "wasd",
    seconds: 1.8,
    jitterAt: 900,
    jitterMs: 250,
  });
  assert.ok(late.peakBack < 0.5, `jitter yanked ${late.peakBack.toFixed(2)}`);
  assert.ok(late.maxForward < 8, `jitter teleported forward ${late.maxForward.toFixed(1)}`);
  assert.ok(late.peakCamBack < 0.5, `jitter camera ${late.peakCamBack.toFixed(2)}`);
  assert.equal(late.reversals, 0);
});

test("a warp snaps, a knockback-sized gap and a half-second stall do not", () => {
  assert.equal(sampleJumped(70, 0.033, 172), false);
  assert.equal(sampleJumped(120, 0.5, 240), false);
  assert.equal(sampleJumped(SNAP_DISTANCE + 1, 0.033, 172), true);
  assert.equal(sampleJumped(400, 0.033, 172), true);

  const memory = createPredictMemory();
  assert.equal(noteServerSample(memory, 0, 0, 0, 172).jumped, false);
  assert.equal(noteServerSample(memory, 80, 0, 400, 172).jumped, false);
  assert.equal(noteServerSample(memory, 900, 0, 433, 172).jumped, true);

  const ghost = { x: 0, y: 0, speed: 40, angle: 0 };
  const snapped = stepPrediction(ghost, { x: 900, y: 40 }, 1 / 60, {
    map: field(),
    radius: 10,
    pace: 172,
    intent: { kind: "wasd", dx: 1, dy: 0 },
    memory: createPredictMemory(),
  });
  assert.equal(snapped.snapped, true);
  assert.equal(ghost.x, 900);
  assert.equal(ghost.y, 40);

  const dead = { x: 10, y: 10, speed: 5, angle: 0 };
  stepPrediction(dead, { x: 3, y: 4 }, 1 / 60, {
    map: field(),
    radius: 10,
    pace: 172,
    intent: { kind: "dead" },
    memory: createPredictMemory(),
  });
  assert.equal(dead.x, 3);
  assert.equal(dead.y, 4);
  assert.equal(dead.speed, 0);
});

test("the camera follows smoothly and a zone snap lands in one step", () => {
  const camera = { x: 0, y: 0 };
  stepCamera(camera, { x: 100, y: 0 }, 1 / 60, false);
  assert.ok(camera.x > 0 && camera.x < 20);
  stepCamera(camera, { x: 100, y: 40 }, 1 / 60, true);
  assert.equal(camera.x, 100);
  assert.equal(camera.y, 40);

  const dt60 = 1 / 60;
  const dt144 = 1 / 144;
  let a = 0;
  let b = 0;
  for (let t = 0; t < 0.5; t += dt60) a += Math.min(1, dt60 * 8);
  for (let t = 0; t < 0.5; t += dt144) b += Math.min(1, dt144 * 8);
  assert.ok(Math.abs(a - b) < 0.15);
});

// South edge of the wall is y=832. A radius of 10 is free below 822 and
// buried at 822.25 — the live slide that pushed the ghost into the solid.
function southWall() {
  const cols = 80;
  const rows = 40;
  const tiles = new Array(cols * rows).fill(T.GRASS);
  const wallRow = 26;
  for (let col = 0; col < cols; col++) tiles[wallRow * cols + col] = T.WALL;
  return { tiles, cols, rows, tileSize: TILE_SIZE };
}

function runContact(opts) {
  const hz = opts.hz;
  const rttMs = opts.rttMs;
  const pace = opts.pace ?? 172;
  const seconds = opts.seconds ?? 2.2;
  const releaseMs = opts.releaseMs ?? null;
  const radius = 10;
  const map = opts.map;
  const origin = opts.origin;
  const mode = opts.mode ?? "wasd";
  const dir = opts.dir || { dx: 1, dy: 0 };
  const target = opts.target || null;
  const dtMs = 1000 / hz;
  const tickMs = 1000 / 30;
  const oneWayMs = rttMs / 2;
  const server = { x: origin.x, y: origin.y, radius };
  const ghost = { x: origin.x, y: origin.y, speed: 0, angle: 0 };
  const memory = createPredictMemory();
  let you = { x: origin.x, y: origin.y };
  noteServerSample(memory, you.x, you.y, 0, pace);

  let sendAt = tickMs;
  let tickIndex = 0;
  const inputs = [];
  const snaps = [];
  let arrived = null;
  let inside = 0;
  let frozen = 0;
  let releaseJump = 0;
  let maxLag = 0;
  let peakBack = 0;
  let reversals = 0;
  let travelSign = 0;

  const frames = Math.round((seconds * 1000) / dtMs);
  for (let n = 1; n <= frames; n++) {
    const now = n * dtMs;
    while (sendAt <= now) {
      const up = releaseMs == null || sendAt < releaseMs;
      inputs.push({
        at: sendAt + oneWayMs,
        dx: up && mode === "wasd" ? dir.dx : 0,
        dy: up && mode === "wasd" ? dir.dy : 0,
        moveTo: up && mode === "moveto" ? target : null,
      });
      sendAt += tickMs;
    }
    while (tickIndex * tickMs <= now + 1e-4) {
      const serverTime = tickIndex * tickMs;
      while (inputs.length && inputs[0].at <= serverTime + 1e-4) arrived = inputs.shift();
      if (arrived && serverTime + 1e-4 >= arrived.at) {
        const step = tickMs / 1000;
        if (arrived.dx || arrived.dy) {
          const len = Math.hypot(arrived.dx, arrived.dy) || 1;
          tryMove(server, (arrived.dx / len) * pace * step, (arrived.dy / len) * pace * step, map);
        } else if (arrived.moveTo) {
          const dist = Math.hypot(arrived.moveTo.x - server.x, arrived.moveTo.y - server.y);
          if (dist > 6) moveToward(server, arrived.moveTo.x, arrived.moveTo.y, pace, step, map, 1);
        }
      }
      snaps.push({ at: serverTime + oneWayMs, x: server.x, y: server.y });
      tickIndex += 1;
    }
    while (snaps.length && snaps[0].at <= now + 1e-4) {
      const snap = snaps.shift();
      you = { x: snap.x, y: snap.y };
      noteServerSample(memory, you.x, you.y, snap.at, pace);
    }

    const beforeX = ghost.x;
    const beforeY = ghost.y;
    const released = releaseMs != null && now >= releaseMs;
    const intent = released
      ? { kind: "idle" }
      : mode === "moveto"
        ? { kind: "moveto", tx: target.x, ty: target.y, arrive: 8 }
        : { kind: "wasd", dx: dir.dx, dy: dir.dy };
    stepPrediction(ghost, you, dtMs / 1000, {
      map,
      radius,
      pace,
      speedScale: 1,
      intent,
      memory,
    });

    if (blockedCircle(map, ghost.x, ghost.y, radius)) inside += 1;
    const jump = Math.hypot(ghost.x - beforeX, ghost.y - beforeY);
    if (released && jump > releaseJump) releaseJump = jump;
    const along = (ghost.x - beforeX) * Math.sign(dir.dx || 0) + (ghost.y - beforeY) * Math.sign(dir.dy || 0);
    const back = -((ghost.x - beforeX) * (dir.dx > 0 ? 1 : 0));
    if (back > peakBack) peakBack = back;
    const sign = along > 0.2 ? 1 : along < -0.2 ? -1 : 0;
    if (sign && travelSign && sign !== travelSign) reversals += 1;
    if (sign) travelSign = sign;
    const lag = Math.hypot(ghost.x - server.x, ghost.y - server.y);
    if (!released && now > 400 && lag > maxLag) maxLag = lag;
    const serverTravel = Math.hypot(server.x - origin.x, server.y - origin.y);
    const orderLeft = mode === "moveto" && target ? Math.hypot(target.x - ghost.x, target.y - ghost.y) > 24 : true;
    if (!released && now > 450 && serverTravel > 36 && orderLeft && jump < 0.05) frozen += 1;
  }

  return { ghost, server, you, inside, frozen, releaseJump, maxLag, peakBack, reversals };
}

test("sliding along a wall never enters it, freezes, or leaps on release", () => {
  const map = southWall();
  const origin = { x: 716.42, y: 821.58 };
  assert.equal(blockedCircle(map, origin.x, origin.y, 10), false);
  assert.equal(blockedCircle(map, origin.x, 822.25, 10), true);

  for (const hz of RATES) {
    for (const rttMs of [80, 120, 160]) {
      const wasd = runContact({
        hz,
        rttMs,
        map,
        origin,
        mode: "wasd",
        dir: { dx: 1, dy: 1 },
        seconds: 2.2,
        releaseMs: 1500,
      });
      const wasdLabel = `WASD S+D ${hz}Hz ${rttMs}ms`;
      assert.equal(wasd.inside, 0, `${wasdLabel} entered the wall`);
      assert.equal(wasd.frozen, 0, `${wasdLabel} froze on ${wasd.frozen} frames`);
      assert.ok(wasd.releaseJump <= 10, `${wasdLabel} leapt ${wasd.releaseJump.toFixed(2)} on release`);
      assert.ok(wasd.maxLag < 80, `${wasdLabel} lagged ${wasd.maxLag.toFixed(1)}`);
      assert.ok(wasd.ghost.x > origin.x + 120, `${wasdLabel} did not slide`);
      assert.equal(blockedCircle(map, wasd.ghost.x, wasd.ghost.y, 10), false);

      const click = runContact({
        hz,
        rttMs,
        map,
        origin,
        mode: "moveto",
        dir: { dx: 1, dy: 1 },
        target: { x: origin.x + 520, y: origin.y + 90 },
        seconds: 2.2,
        releaseMs: 1500,
      });
      const clickLabel = `click ${hz}Hz ${rttMs}ms`;
      assert.equal(click.inside, 0, `${clickLabel} entered the wall`);
      assert.equal(click.frozen, 0, `${clickLabel} froze on ${click.frozen} frames`);
      assert.ok(click.releaseJump <= 10, `${clickLabel} leapt ${click.releaseJump.toFixed(2)} on release`);
      assert.ok(click.maxLag < 90, `${clickLabel} lagged ${click.maxLag.toFixed(1)}`);
      assert.ok(click.ghost.x > origin.x + 120, `${clickLabel} did not slide`);
      assert.equal(blockedCircle(map, click.ghost.x, click.ghost.y, 10), false);

      const along = runContact({
        hz,
        rttMs,
        map,
        origin,
        mode: "moveto",
        dir: { dx: 1, dy: 0 },
        target: { x: origin.x + 520, y: origin.y },
        seconds: 2.2,
        releaseMs: 1500,
      });
      const alongLabel = `click along ${hz}Hz ${rttMs}ms`;
      assert.equal(along.inside, 0, `${alongLabel} entered the wall`);
      assert.equal(along.frozen, 0, `${alongLabel} froze on ${along.frozen} frames`);
      assert.ok(along.releaseJump <= 10, `${alongLabel} leapt ${along.releaseJump.toFixed(2)} on release`);
    }
  }
});

test("pressing straight into a wall does not shudder", () => {
  const map = field(16);
  for (const hz of RATES) {
    for (const rttMs of [80, 120, 160]) {
      for (const originX of [480, 500]) {
        const hit = runContact({
          hz,
          rttMs,
          map,
          origin: { x: originX, y: 400 },
          mode: "wasd",
          dir: { dx: 1, dy: 0 },
          seconds: 1.6,
        });
        const label = `wall ${hz}Hz ${rttMs}ms from ${originX}`;
        assert.equal(hit.inside, 0, `${label} entered the wall`);
        assert.equal(hit.reversals, 0, `${label} reversed ${hit.reversals} times`);
        assert.ok(hit.peakBack < 0.35, `${label} stepped back ${hit.peakBack.toFixed(2)}`);
        assert.ok(Math.abs(hit.ghost.x - hit.server.x) < 12, `${label} rested ${Math.abs(hit.ghost.x - hit.server.x).toFixed(1)} apart`);
      }
    }
  }
});

test("a ghost buried in a wall is lifted out toward the server", () => {
  const map = southWall();
  const ghost = { x: 716.42, y: 822.25, speed: 0, angle: 0 };
  const server = { x: 700, y: 821.58 };
  assert.equal(blockedCircle(map, ghost.x, ghost.y, 10), true);
  stepPrediction(ghost, server, 1 / 60, {
    map,
    radius: 10,
    pace: 172,
    intent: { kind: "wasd", dx: 1, dy: 1 },
    memory: createPredictMemory(),
  });
  assert.equal(blockedCircle(map, ghost.x, ghost.y, 10), false);
  assert.ok(ghost.y < 822, `still buried at y=${ghost.y.toFixed(2)}`);
  assert.ok(Math.hypot(ghost.x - server.x, ghost.y - server.y) < 40);
});
