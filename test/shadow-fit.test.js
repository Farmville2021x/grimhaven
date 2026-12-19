import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { CAMERA_DIST, FOV, cameraEye, screenToWorld, setCameraFrame } from "../client/iso.js";
import { fitShadowCamera, snapShadowFocus } from "../client/shadow-fit.js";

const LIGHT_OFFSET = new THREE.Vector3(-70, 120, -36);

function viewRig(viewW, viewH, focusX, focusZ) {
  const eye = cameraEye();
  const back = new THREE.Vector3(eye.x, eye.y, eye.z);
  setCameraFrame(CAMERA_DIST, 1, 0);
  const cam = new THREE.PerspectiveCamera(FOV, viewW / viewH, 0.8, 1600);
  const dist = CAMERA_DIST;
  cam.position.set(focusX + back.x * dist, back.y * dist, focusZ + back.z * dist);
  cam.up.set(0, 1, 0);
  cam.lookAt(focusX, 0, focusZ);
  cam.updateMatrixWorld(true);
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
  const viewDir = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 2).negate();
  let halfW = 1;
  let halfH = 1;
  for (const [sx, sy] of [[0, 0], [viewW, 0], [0, viewH], [viewW, viewH]]) {
    const ground = screenToWorld(sx, sy, focusX, focusZ, viewW, viewH);
    const dx = ground.x - focusX;
    const dz = ground.y - focusZ;
    halfW = Math.max(halfW, Math.abs(dx * right.x + dz * right.z));
    halfH = Math.max(halfH, Math.abs(dx * up.x + dz * up.z));
  }
  const focus = new THREE.Vector3(focusX, 0, focusZ);
  const light = focus.clone().add(LIGHT_OFFSET);
  const fit = fitShadowCamera({
    focus,
    lightPosition: light,
    look: focus,
    right,
    up,
    viewDir,
    halfW,
    halfH,
  });
  return { fit, focus, light, halfW, halfH };
}

function shadowCamera(fit, focus, light) {
  const cam = new THREE.OrthographicCamera(fit.left, fit.right, fit.top, fit.bottom, fit.near, fit.far);
  cam.position.copy(light).addScaledVector(fit.axisZ, fit.pull);
  cam.up.set(0, 1, 0);
  cam.lookAt(focus);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

function localOf(cam, x, y, z) {
  return new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse);
}

function assertInside(cam, fit, x, y, z, label) {
  const local = localOf(cam, x, y, z);
  const slack = 12;
  assert.ok(local.x > fit.left + slack && local.x < fit.right - slack, `${label} x ${local.x.toFixed(1)} outside ${fit.left.toFixed(1)}..${fit.right.toFixed(1)}`);
  assert.ok(local.y > fit.bottom + slack && local.y < fit.top - slack, `${label} y ${local.y.toFixed(1)} outside ${fit.bottom.toFixed(1)}..${fit.top.toFixed(1)}`);
  const dist = -local.z;
  assert.ok(dist > fit.near + 2 && dist < fit.far - 2, `${label} depth ${dist.toFixed(1)} outside ${fit.near.toFixed(1)}..${fit.far.toFixed(1)}`);
}

test("the shadow camera covers the whole view, not a box around the player", () => {
  const focusX = 480;
  const focusZ = 320;
  for (const [viewW, viewH] of [[1280, 720], [1440, 810], [1920, 1080], [2560, 1440]]) {
    const { fit, focus, light } = viewRig(viewW, viewH, focusX, focusZ);
    const cam = shadowCamera(fit, focus, light);
    const samples = [
      [0, 0],
      [viewW - 1, 0],
      [0, viewH - 1],
      [viewW - 1, viewH - 1],
      [viewW / 2, viewH / 2],
      [80, viewH / 2],
      [viewW - 80, viewH / 2],
    ];
    for (const [sx, sy] of samples) {
      const ground = screenToWorld(sx, sy, focusX, focusZ, viewW, viewH);
      assertInside(cam, fit, ground.x, 0, ground.y, `${viewW}x${viewH} ground`);
      assertInside(cam, fit, ground.x, 42, ground.y, `${viewW}x${viewH} head`);
      assertInside(cam, fit, ground.x, 70, ground.y, `${viewW}x${viewH} tall`);
    }
    // The old fixed square of ±140 does not reach the corners of this view.
    const old = new THREE.OrthographicCamera(-140, 140, 140, -140, 1, 420);
    old.position.copy(light);
    old.up.set(0, 1, 0);
    old.lookAt(focus);
    old.updateMatrixWorld(true);
    const corner = screenToWorld(0, 0, focusX, focusZ, viewW, viewH);
    const was = localOf(old, corner.x, 0, corner.y);
    const cutOff = was.x < -140 || was.x > 140 || was.y < -140 || was.y > 140 || was.z > -1 || was.z < -420;
    assert.ok(cutOff, `${viewW}x${viewH} old shadow box already covered the corner`);
  }
});

test("snapping the shadow light lands on a texel and stays there", () => {
  const { fit, focus, light } = viewRig(1440, 810, 500, 800);
  const position = light.clone();
  const target = focus.clone();
  if (fit.pull) position.addScaledVector(fit.axisZ, fit.pull);
  snapShadowFocus(position, target, fit);
  const snappedX = position.dot(fit.axisX);
  const snappedY = position.dot(fit.axisY);
  assert.ok(Math.abs(snappedX / fit.texelX - Math.round(snappedX / fit.texelX)) < 1e-6);
  assert.ok(Math.abs(snappedY / fit.texelY - Math.round(snappedY / fit.texelY)) < 1e-6);
  // The aim does not change: the target moved by the same amount as the light.
  const shift = position.clone().sub(light.clone().addScaledVector(fit.axisZ, fit.pull));
  const targetShift = target.clone().sub(focus);
  assert.ok(shift.distanceTo(targetShift) < 1e-6);
  const before = position.clone();
  snapShadowFocus(position, target, fit);
  assert.ok(position.distanceTo(before) < 1e-6);
  assert.ok(fit.texelX < 1, `shadow texels are ${fit.texelX.toFixed(2)} world units, which would look blocky`);
});
