import assert from "node:assert/strict";
import { test } from "node:test";
import { screenKeysToWorld, screenToWorld, worldToScreen } from "../client/iso.js";

test("a world point survives a trip to the screen and back", () => {
  const camX = 420;
  const camY = 260;
  const viewW = 1280;
  const viewH = 720;
  const samples = [
    [0, 0],
    [304, 400],
    [1232, 1040],
    [16, 1260],
    [1500, 20],
  ];
  for (const [x, y] of samples) {
    const screen = worldToScreen(x, y, camX, camY, viewW, viewH);
    const back = screenToWorld(screen.x, screen.y, camX, camY, viewW, viewH);
    assert.ok(Math.abs(back.x - x) < 0.001, `x ${back.x} vs ${x}`);
    assert.ok(Math.abs(back.y - y) < 0.001, `y ${back.y} vs ${y}`);
  }
});

test("the camera sits on the world point under the middle of the screen", () => {
  const back = screenToWorld(640, 360, 500, 800, 1280, 720);
  assert.ok(Math.abs(back.x - 500) < 0.001);
  assert.ok(Math.abs(back.y - 800) < 0.001);
});

test("W moves up the screen", () => {
  const step = screenKeysToWorld({ up: true });
  const here = worldToScreen(100, 100, 100, 100, 1280, 720);
  const there = worldToScreen(100 + step.dx * 20, 100 + step.dy * 20, 100, 100, 1280, 720);
  assert.ok(there.y < here.y);
  assert.ok(Math.abs(there.x - here.x) < 1.5);
});

test("D moves right on the screen", () => {
  const step = screenKeysToWorld({ right: true });
  const here = worldToScreen(100, 100, 100, 100, 1280, 720);
  const there = worldToScreen(100 + step.dx * 20, 100 + step.dy * 20, 100, 100, 1280, 720);
  assert.ok(there.x > here.x);
  assert.ok(Math.abs(there.y - here.y) < 1.5);
});

test("opposite keys cancel", () => {
  const step = screenKeysToWorld({ up: true, down: true, left: true, right: true });
  assert.equal(step.dx, 0);
  assert.equal(step.dy, 0);
});
