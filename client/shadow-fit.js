// The sun only draws shadows inside its shadow camera. That camera used to be
// a fixed square that followed the player, so a hard edge walked around the
// town with them. This sizes the camera to the picture on screen, and a
// little past it, so the edge stays out of view.

import * as THREE from "three";

export const SHADOW_MAP_SIZE = 2048;
// World units past the screen. Enough for a wall just out of view to still
// throw its shadow onto the street, and for the hard edge to stay hidden.
export const SHADOW_MARGIN = 72;
// Characters, walls, and the taller town trees sit under this.
export const SHADOW_CASTER_TOP = 96;

const _cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.5, 500);
const _focus = new THREE.Vector3();
const _light = new THREE.Vector3();
const _look = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _focal = new THREE.Vector3();
const _point = new THREE.Vector3();
const _local = new THREE.Vector3();
const _rise = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _fit = {
  left: -1,
  right: 1,
  top: 1,
  bottom: -1,
  near: 1,
  far: 400,
  pull: 0,
  axisX: new THREE.Vector3(1, 0, 0),
  axisY: new THREE.Vector3(0, 1, 0),
  axisZ: new THREE.Vector3(0, 0, 1),
  texelX: 1,
  texelY: 1,
};

// focus and lightPosition are where the sun sits this frame (the light aims
// at focus). look / right / up / viewDir describe the gameplay camera.
// halfW and halfH are the visible half-size, in world units.
// The returned object is reused on the next call.
export function fitShadowCamera({
  focus,
  lightPosition,
  look,
  right,
  up,
  viewDir,
  halfW,
  halfH,
  margin = SHADOW_MARGIN,
  casterTop = SHADOW_CASTER_TOP,
  mapSize = SHADOW_MAP_SIZE,
}) {
  _focus.copy(focus);
  _light.copy(lightPosition);
  _look.copy(look);
  _right.copy(right);
  _up.copy(up);
  _dir.copy(viewDir);

  _cam.position.copy(_light);
  _cam.up.set(0, 1, 0);
  _cam.lookAt(_focus);
  _cam.updateMatrixWorld(true);
  _fit.axisX.setFromMatrixColumn(_cam.matrixWorld, 0);
  _fit.axisY.setFromMatrixColumn(_cam.matrixWorld, 1);
  _fit.axisZ.setFromMatrixColumn(_cam.matrixWorld, 2);

  const spanW = halfW + margin;
  const spanH = halfH + margin;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const consider = () => {
    _local.copy(_point).applyMatrix4(_cam.matrixWorldInverse);
    if (_local.x < minX) minX = _local.x;
    if (_local.x > maxX) maxX = _local.x;
    if (_local.y < minY) minY = _local.y;
    if (_local.y > maxY) maxY = _local.y;
    if (_local.z < minZ) minZ = _local.z;
    if (_local.z > maxZ) maxZ = _local.z;
  };
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      _focal.copy(_look).addScaledVector(_right, sx * spanW).addScaledVector(_up, sy * spanH);
      for (const height of [0, casterTop]) {
        const denom = _dir.y;
        const t = Math.abs(denom) > 1e-5 ? (height - _focal.y) / denom : 0;
        _point.copy(_focal).addScaledVector(_dir, t);
        consider();
      }
    }
  }

  // A person standing on a visible bit of ground is taller than that patch.
  // Stretch the box by their height so the top of them still casts.
  _origin.set(0, 0, 0).applyMatrix4(_cam.matrixWorldInverse);
  _rise.set(0, casterTop, 0).applyMatrix4(_cam.matrixWorldInverse).sub(_origin);
  if (_rise.x > 0) maxX += _rise.x;
  else minX += _rise.x;
  if (_rise.y > 0) maxY += _rise.y;
  else minY += _rise.y;
  if (_rise.z > 0) maxZ += _rise.z;
  else minZ += _rise.z;

  // The sun sits close to the player. Pull it back along its own view so the
  // far side of the picture is in front of the shadow camera, not behind it.
  const front = 28;
  const pull = Math.max(0, maxZ + front);
  maxZ -= pull;
  minZ -= pull;

  const pad = 8;
  _fit.left = minX - pad;
  _fit.right = maxX + pad;
  _fit.bottom = minY - pad;
  _fit.top = maxY + pad;
  _fit.near = Math.max(0.5, -maxZ - 8);
  _fit.far = Math.max(_fit.near + 20, -minZ + 24);
  _fit.pull = pull;
  _fit.texelX = (_fit.right - _fit.left) / mapSize;
  _fit.texelY = (_fit.top - _fit.bottom) / mapSize;
  return _fit;
}

// Keeps one shadow texel glued to the world as the camera moves, so shadows
// do not shimmer. Moves the light and its target together; the direction stays.
export function snapShadowFocus(position, target, fit) {
  if (!(fit.texelX > 0) || !(fit.texelY > 0)) return;
  const px = position.dot(fit.axisX);
  const py = position.dot(fit.axisY);
  const dx = Math.round(px / fit.texelX) * fit.texelX - px;
  const dy = Math.round(py / fit.texelY) * fit.texelY - py;
  if (!dx && !dy) return;
  position.addScaledVector(fit.axisX, dx);
  position.addScaledVector(fit.axisY, dy);
  target.addScaledVector(fit.axisX, dx);
  target.addScaledVector(fit.axisY, dy);
}
