// 3D shots for Basic Shot, Split Shot, and Basic Bolt.
// Geometries and the steady materials are shared. Fading bursts clone a
// material each, keep it in a small pool, and never allocate past the cap.

import * as THREE from "three";

export const FX_ARROW_URL = "/models/fx/fx_arrow.glb";
export const FX_BOLT_URL = "/models/fx/fx_basic_bolt.glb";
export const FX_URLS = [FX_ARROW_URL, FX_BOLT_URL];

// Skull tip of Weapon_Wand, in that node's glTF space (metres).
export const WAND_TIP = new THREE.Vector3(0, 0, -0.5537);

const SHOT_PARTS = {
  basic_shot: ["Arrow_basic_shot", "ArrowTrail_basic_shot"],
  split_shot: ["Arrow_split_shot", "ArrowTrail_split_shot"],
  basic_bolt: ["BoltCore", "BoltHalo", "BoltSwirl", "BoltTrail"],
};

const FLY_Y = { basic_shot: 18, split_shot: 18, basic_bolt: 20 };
const LAUNCH = 0.1;
const Z_AXIS = new THREE.Vector3(0, 0, 1);

const parts = new Map();
let arrowReady = false;
let boltReady = false;

const shotPool = new Map();
const liveShots = new Map();
const burstPool = new Map();
const liveBursts = [];
const madeShots = new Map();
const madeBursts = new Map();
const SHOT_CAP = 16;
const BURST_CAP = 8;

const castQueue = [];
const impactQueue = [];

export function spellGem(gemId) {
  return Object.prototype.hasOwnProperty.call(SHOT_PARTS, gemId);
}

export function fxReady(gemId) {
  if (gemId === "basic_bolt") return boltReady;
  if (gemId === "basic_shot" || gemId === "split_shot") return arrowReady;
  return false;
}

export function tuneFxMaterial(mat, geometry) {
  if (!mat) return mat;
  if (mat.userData && mat.userData.blending === "additive") {
    mat.blending = THREE.AdditiveBlending;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.toneMapped = false;
  }
  if (geometry && geometry.getAttribute && geometry.getAttribute("color")) mat.vertexColors = true;
  mat.needsUpdate = true;
  return mat;
}

export function adoptFxScene(scene) {
  if (!scene || typeof scene.traverse !== "function") return 0;
  let n = 0;
  scene.traverse((obj) => {
    if (!obj.isMesh || !obj.name) return;
    tuneFxMaterial(obj.material, obj.geometry);
    obj.castShadow = false;
    obj.receiveShadow = false;
    parts.set(obj.name, obj);
    n += 1;
  });
  arrowReady = SHOT_PARTS.basic_shot.every((name) => parts.has(name)) && parts.has("ArrowHitSpark") && parts.has("ArrowHitFlash");
  boltReady = SHOT_PARTS.basic_bolt.every((name) => parts.has(name)) && parts.has("SplashDecal") && parts.has("SplashFlare") && parts.has("SplashShards");
  return n;
}

// World position of the wand skull. Uses Weapon_Wand local space when that
// node exists, otherwise the same offset on hand_R_socket. Null when the
// rig has neither, so the caller can aim from the caster's feet.
export function wandTip(actor) {
  const root = actorRoot(actor);
  if (!root) return null;
  const wand = root.getObjectByName("Weapon_Wand");
  const socket = root.getObjectByName("hand_R_socket");
  const node = wand || socket;
  if (!node) return null;
  const tip = WAND_TIP.clone();
  node.updateWorldMatrix(true, false);
  return node.localToWorld(tip);
}

export function bowPoint(actor) {
  const root = actorRoot(actor);
  if (!root) return null;
  const node = root.getObjectByName("Weapon_Bow") || root.getObjectByName("hand_L_socket") || root.getObjectByName("hand_R_socket");
  if (!node) return null;
  const point = new THREE.Vector3();
  node.updateWorldMatrix(true, false);
  node.getWorldPosition(point);
  return point;
}

function actorRoot(actor) {
  if (!actor) return null;
  const bob = actor.userData && actor.userData.bob;
  if (bob && typeof bob.getObjectByName === "function") return bob;
  if (typeof actor.getObjectByName === "function") return actor;
  return null;
}

export function queueSpellFx(event) {
  if (!event || !spellGem(event.gemId) || !fxReady(event.gemId)) return false;
  if (event.kind === "skill") {
    castQueue.push(event);
    if (castQueue.length > 24) castQueue.shift();
    return true;
  }
  if (event.kind === "hit" && (event.gemId === "basic_shot" || event.gemId === "split_shot")) {
    impactQueue.push(event);
    if (impactQueue.length > 24) impactQueue.shift();
    return true;
  }
  if (event.kind === "explosion" && event.gemId === "basic_bolt") {
    impactQueue.push(event);
    if (impactQueue.length > 24) impactQueue.shift();
    return true;
  }
  return false;
}

function meshFrom(src, material) {
  const mesh = new THREE.Mesh(src.geometry, material || src.material);
  mesh.name = src.name;
  mesh.position.copy(src.position);
  mesh.quaternion.copy(src.quaternion);
  mesh.scale.copy(src.scale);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = mesh.material && mesh.material.transparent ? 3 : 1;
  mesh.userData.rest = mesh.position.clone();
  return mesh;
}

function takeShot(gemId) {
  const names = SHOT_PARTS[gemId];
  if (!names || names.some((name) => !parts.has(name))) return null;
  const pool = shotPool.get(gemId) || [];
  shotPool.set(gemId, pool);
  const group = pool.pop();
  if (group) {
    group.visible = true;
    return group;
  }
  if ((madeShots.get(gemId) || 0) >= SHOT_CAP) return null;
  const next = new THREE.Group();
  next.name = gemId;
  for (const name of names) next.add(meshFrom(parts.get(name)));
  next.userData.gemId = gemId;
  madeShots.set(gemId, (madeShots.get(gemId) || 0) + 1);
  return next;
}

function freeShot(group) {
  if (!group) return;
  group.visible = false;
  if (group.parent) group.parent.remove(group);
  const gemId = group.userData.gemId;
  const pool = shotPool.get(gemId) || [];
  shotPool.set(gemId, pool);
  pool.push(group);
}

function takeBurst(key, names) {
  if (names.some((name) => !parts.has(name))) return null;
  const pool = burstPool.get(key) || [];
  burstPool.set(key, pool);
  let group = pool.pop();
  if (!group) {
    if ((madeBursts.get(key) || 0) >= BURST_CAP) return null;
    group = new THREE.Group();
    group.name = key;
    group.userData.poolKey = key;
    for (const name of names) {
      const src = parts.get(name);
      const mat = src.material.clone();
      mat.depthWrite = false;
      const mesh = meshFrom(src, mat);
      mesh.userData.baseOpacity = mat.opacity == null ? 1 : mat.opacity;
      group.add(mesh);
    }
    madeBursts.set(key, (madeBursts.get(key) || 0) + 1);
  }
  group.visible = true;
  group.scale.set(1, 1, 1);
  group.rotation.set(0, 0, 0);
  group.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.position.copy(obj.userData.rest || new THREE.Vector3());
    obj.scale.set(1, 1, 1);
    obj.rotation.set(0, 0, 0);
    if (obj.material) obj.material.opacity = obj.userData.baseOpacity == null ? 1 : obj.userData.baseOpacity;
  });
  return group;
}

function retireBurst(burst, poolIt) {
  const group = burst.group;
  if (!group) return;
  group.visible = false;
  if (group.parent) group.parent.remove(group);
  if (!poolIt) return;
  const pool = burstPool.get(group.userData.poolKey) || [];
  burstPool.set(group.userData.poolKey, pool);
  pool.push(group);
}

function aimPoint(event, y) {
  const angle = Number(event.angle) || 0;
  const reach = event.gemId === "basic_bolt" ? 18 : 14;
  return new THREE.Vector3(
    (Number(event.x) || 0) + Math.cos(angle) * reach,
    y,
    (Number(event.y) || 0) + Math.sin(angle) * reach,
  );
}

function casterOf(event) {
  if (!event) return null;
  return event.casterId != null ? event.casterId : event.id;
}

function placeCast(group, event, actor) {
  if (event.gemId === "basic_bolt") {
    const tip = wandTip(actor) || aimPoint(event, 22);
    group.position.copy(tip);
    return;
  }
  const bow = bowPoint(actor) || aimPoint(event, 18);
  group.position.copy(bow);
}

export function syncSpellShots(projectiles, group, actorById, now) {
  const handled = new Set();
  if (!group) return handled;
  const seen = new Set();
  for (const pr of projectiles || []) {
    if (!spellGem(pr.gemId) || !fxReady(pr.gemId)) continue;
    const id = pr.id;
    if (id == null || seen.has(id)) continue;
    let obj = liveShots.get(id);
    if (!obj) {
      obj = takeShot(pr.gemId);
      if (!obj) continue;
      obj.userData.born = now;
      obj.userData.origin = null;
      if (pr.gemId === "basic_bolt" && actorById && pr.ownerId != null) {
        const tip = wandTip(actorById(pr.ownerId));
        if (tip) obj.userData.origin = tip;
      }
      group.add(obj);
      liveShots.set(id, obj);
    }
    seen.add(id);
    handled.add(id);
    const lead = Math.min(0.05, Math.max(0, (now - (pr.at || now)) / 1000));
    const px = pr.x + (pr.vx || 0) * lead;
    const pz = pr.y + (pr.vy || 0) * lead;
    let y = FLY_Y[pr.gemId] || 18;
    let x = px;
    let z = pz;
    const origin = obj.userData.origin;
    if (origin && pr.gemId === "basic_bolt") {
      const age = Math.max(0, (now - obj.userData.born) / 1000);
      const t = Math.min(1, age / LAUNCH);
      x = origin.x + (px - origin.x) * t;
      y = origin.y + (y - origin.y) * t;
      z = origin.z + (pz - origin.z) * t;
    }
    obj.position.set(x, y, z);
    const dir = _dir.set(pr.vx || 0, 0, pr.vy || 0);
    if (dir.lengthSq() > 1) {
      dir.normalize();
      obj.quaternion.setFromUnitVectors(Z_AXIS, dir);
    }
    const swirl = obj.getObjectByName("BoltSwirl");
    if (swirl) swirl.rotation.z += 0.15;
  }
  for (const [id, obj] of liveShots) {
    if (seen.has(id)) continue;
    liveShots.delete(id);
    freeShot(obj);
  }
  return handled;
}

const _dir = new THREE.Vector3();

function spawnCast(event, parent, actor) {
  const names = event.gemId === "basic_bolt" ? ["BoltHalo", "BoltSwirl"] : ["ArrowHitFlash"];
  const group = takeBurst(event.gemId === "basic_bolt" ? "charge" : "flash", names);
  if (!group) return null;
  placeCast(group, event, actor);
  parent.add(group);
  return {
    group,
    kind: event.gemId === "basic_bolt" ? "charge" : "flash",
    life: event.gemId === "basic_bolt" ? 0.36 : 0.18,
    age: 0,
    event,
  };
}

function spawnImpact(event, parent) {
  const splash = event.kind === "explosion" && event.gemId === "basic_bolt";
  const names = splash ? ["SplashDecal", "SplashFlare", "SplashShards"] : ["ArrowHitSpark", "ArrowHitFlash"];
  const group = takeBurst(splash ? "splash" : "spark", names);
  if (!group) return null;
  const y = splash ? 0 : 16;
  group.position.set(Number(event.x) || 0, y, Number(event.y) || 0);
  parent.add(group);
  return { group, kind: splash ? "splash" : "spark", life: splash ? 0.55 : 0.26, age: 0, event };
}

function fadeMeshes(group, opacity) {
  group.traverse((obj) => {
    if (obj.isMesh && obj.material) obj.material.opacity = Math.max(0, opacity);
  });
}

function stepBurst(burst, dt, actorById) {
  burst.age += dt;
  const t = burst.life > 0 ? burst.age / burst.life : 1;
  if (t >= 1) return false;
  const fade = 1 - t;
  if (burst.kind === "charge" || burst.kind === "flash") {
    const actor = actorById && casterOf(burst.event) != null ? actorById(casterOf(burst.event)) : null;
    placeCast(burst.group, burst.event, actor);
    burst.group.scale.setScalar(burst.kind === "charge" ? 0.55 + t * 0.9 : 0.4 + t * 1.1);
    fadeMeshes(burst.group, fade);
    const swirl = burst.group.getObjectByName("BoltSwirl");
    if (swirl) swirl.rotation.z += dt * 9;
    return true;
  }
  if (burst.kind === "spark") {
    burst.group.scale.setScalar(0.45 + t * 1.15);
    fadeMeshes(burst.group, fade);
    return true;
  }
  const decal = burst.group.getObjectByName("SplashDecal");
  const flare = burst.group.getObjectByName("SplashFlare");
  const shards = burst.group.getObjectByName("SplashShards");
  if (decal) {
    const s = 0.2 + Math.min(1, t * 1.35) * 0.8;
    decal.scale.setScalar(s);
    decal.material.opacity = fade * 0.95;
  }
  if (flare) {
    flare.scale.setScalar(0.3 + t * 1.15);
    flare.material.opacity = Math.max(0, 1 - t * 1.25);
  }
  if (shards) {
    const rest = shards.userData.rest || _zero;
    shards.position.set(rest.x, rest.y + t * 10, rest.z);
    shards.scale.setScalar(0.4 + t * 0.85);
    shards.material.opacity = fade;
  }
  return true;
}

const _zero = new THREE.Vector3();

export function tickSpellFx(dt, parent, actorById) {
  if (!parent) return;
  while (castQueue.length) {
    const event = castQueue.shift();
    const actor = actorById && casterOf(event) != null ? actorById(casterOf(event)) : null;
    const burst = spawnCast(event, parent, actor);
    if (burst) liveBursts.push(burst);
  }
  while (impactQueue.length) {
    const event = impactQueue.shift();
    const burst = spawnImpact(event, parent);
    if (burst) liveBursts.push(burst);
  }
  for (let i = liveBursts.length - 1; i >= 0; i--) {
    const burst = liveBursts[i];
    if (stepBurst(burst, dt, actorById)) continue;
    liveBursts.splice(i, 1);
    retireBurst(burst, true);
  }
}

// Test hook. Drops pooled objects so one case does not leak into the next.
export function resetSpellFx() {
  for (const obj of liveShots.values()) freeShot(obj);
  liveShots.clear();
  for (const burst of liveBursts) retireBurst(burst, true);
  liveBursts.length = 0;
  castQueue.length = 0;
  impactQueue.length = 0;
}
