import assert from "node:assert/strict";
import { test } from "node:test";
import {
  RIGS,
  advanceServerMove,
  dampAngle,
  facingAngle,
  measureStep,
  naturalSpeed,
  noteServerMove,
  pickGait,
  playRate,
} from "../client/motion.js";

test("a full-speed fighter runs, a slow one walks, and a stop idles", () => {
  const scale = 25;
  const walkN = naturalSpeed(RIGS.knight.walk, scale);
  const runN = naturalSpeed(RIGS.knight.run, scale);
  assert.ok(walkN < 40 && walkN > 20);
  assert.ok(runN > walkN);
  assert.equal(pickGait(0, "idle", walkN, runN), "idle");
  assert.equal(pickGait(172, "idle", walkN, runN), "run");
  assert.equal(pickGait(36, "idle", walkN, runN), "walk");
  assert.equal(pickGait(20, "run", walkN, runN), "walk");
  assert.equal(pickGait(8, "walk", walkN, runN), "idle");
  // Sitting between the two paces keeps the gait that is already playing.
  const between = runN * 0.9;
  assert.equal(pickGait(between, "run", walkN, runN), "run");
  assert.equal(pickGait(between, "walk", walkN, runN), "walk");
  assert.equal(pickGait(64, "idle", walkN, runN), "walk");
});

test("clip speed stays in a range that still reads as a step", () => {
  assert.equal(playRate(0, 70), 1);
  assert.ok(Math.abs(playRate(70, 70) - 1) < 0.001);
  assert.equal(playRate(400, 70), 2.45);
  assert.equal(playRate(10, 70), 0.65);
});

test("turning takes the short way and does not snap", () => {
  const step = dampAngle(0, Math.PI * 0.5, 2, 0.1);
  assert.ok(step > 0 && step < 0.3);
  assert.equal(dampAngle(0, 0.05, 10, 0.1), 0.05);
  const across = dampAngle(3, -3, 2, 0.1);
  assert.ok(across > 3 && across < 3.3);
});

test("feet face travel, and a swing faces the target", () => {
  assert.equal(facingAngle({ speed: 100, moveAngle: 1, aim: 2, attacking: false }), 1);
  assert.equal(facingAngle({ speed: 100, moveAngle: 1, aim: 2, attacking: true }), 2);
  assert.equal(facingAngle({ speed: 0, moveAngle: 1, aim: 0.4, attacking: false }), 0.4);
});

test("a big jump is a teleport, a normal step is a speed", () => {
  const still = measureStep(0, 0, 0, 0, 0.016);
  assert.equal(still.speed, 0);
  assert.equal(still.teleport, false);
  const moved = measureStep(0, 0, 1.72, 0, 0.01);
  assert.ok(Math.abs(moved.speed - 172) < 0.01);
  assert.ok(Math.abs(moved.angle) < 0.001);
  const jumped = measureStep(0, 0, 400, 0, 0.016);
  assert.equal(jumped.teleport, true);
  assert.equal(jumped.speed, 0);
});

test("remote movement glides to the next server spot and then holds", () => {
  let motion = noteServerMove(null, 0, 0, 1000);
  let pose = advanceServerMove(motion, 0.05);
  assert.equal(pose.x, 0);
  assert.equal(pose.speed, 0);

  motion = noteServerMove(motion, 10, 0, 1033, pose.x, pose.y);
  assert.ok(motion.speed > 200);
  pose = advanceServerMove(motion, 0.016);
  assert.ok(pose.x > 0 && pose.x < 10);
  pose = advanceServerMove(motion, 1);
  assert.ok(Math.abs(pose.x - 10) < 0.001);
  assert.equal(pose.speed, motion.speed);

  const shown = pose.x;
  motion = noteServerMove(motion, 10, 0, 1066, shown, pose.y);
  assert.equal(motion.speed, 0);
  pose = advanceServerMove(motion, 0.05);
  assert.ok(Math.abs(pose.x - 10) < 0.001);
});

test("a far server update snaps instead of sliding across the map", () => {
  let motion = noteServerMove(null, 0, 0, 1000);
  motion = noteServerMove(motion, 500, 0, 1033, 0, 0);
  assert.equal(motion.speed, 0);
  assert.equal(motion.toX, 500);
  const pose = advanceServerMove(motion, 0.016);
  assert.equal(pose.x, 500);
});
