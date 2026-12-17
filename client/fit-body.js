// Fits a posed body to a height. Baked Weapon_* meshes are left out, so a
// sword or staff that sticks past the helm does not shrink the orc.

import * as THREE from "three";
import { isWeaponObject } from "./orc-weapons.js";

export function poseClip(model, name) {
  const actions = model.userData.actions || {};
  const action = actions[name];
  const mixer = model.userData.mixer;
  if (!action || !mixer) return;
  for (const other of Object.values(actions)) {
    if (other !== action) other.stop();
  }
  action.reset().play();
  mixer.setTime(0);
  model.updateMatrixWorld(true);
  model.userData.action = action;
  model.userData.clip = action.getClip().name;
}

// Posed body, ignoring every baked Weapon_* mesh. Skinned vertices need the
// world matrices updated first, or meshopt's tiny node scale disagrees with them.
export function bodyBounds(model) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  model.traverse((obj) => {
    if (!obj.isMesh || isWeaponObject(obj)) return;
    const pos = obj.geometry && obj.geometry.getAttribute("position");
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      obj.getVertexPosition(i, v);
      v.applyMatrix4(obj.matrixWorld);
      box.expandByPoint(v);
    }
  });
  return box;
}

export function fitIdleBody(model, height, clipName) {
  model.scale.setScalar(1);
  model.position.set(0, 0, 0);
  poseClip(model, clipName);
  const box = bodyBounds(model);
  if (box.isEmpty()) {
    model.updateWorldMatrix(true, true);
    const fallback = new THREE.Box3().setFromObject(model);
    const h = Math.max(0.001, fallback.max.y - fallback.min.y);
    const s = height / h;
    model.scale.setScalar(s);
    model.position.set((-(fallback.min.x + fallback.max.x) / 2) * s, -fallback.min.y * s, (-(fallback.min.z + fallback.max.z) / 2) * s);
    model.userData.baseY = model.position.y;
    return;
  }
  const h = Math.max(0.001, box.max.y - box.min.y);
  const s = height / h;
  model.scale.setScalar(s);
  model.position.set((-(box.min.x + box.max.x) / 2) * s, -box.min.y * s, (-(box.min.z + box.max.z) / 2) * s);
  model.userData.baseY = model.position.y;
  model.updateMatrixWorld(true);
}
