// 3D shots for the bow and spell gems.
// Geometries and the steady materials are shared. Fading bursts clone a
// material each, keep it in a small pool, and never allocate past the cap.

import * as THREE from "three";

export const FX_ARROW_URL = "/models/fx/fx_arrow.glb";
export const FX_BOLT_URL = "/models/fx/fx_basic_bolt.glb";
export const FX_SKEWER_URL = "/models/fx/fx_skewer_shot.glb";
export const FX_RAIN_URL = "/models/fx/fx_arrow_rain.glb";
export const FX_EMBER_URL = "/models/fx/fx_emberburst.glb";
export const FX_PITCH_URL = "/models/fx/fx_pitch_arrow.glb";
export const FX_FROST_URL = "/models/fx/fx_hoarfrost_shot.glb";
export const FX_RIME_URL = "/models/fx/fx_rime_ring.glb";
export const FX_WYRM_URL = "/models/fx/fx_wyrmgall_arrow.glb";
export const FX_RICOCHET_URL = "/models/fx/fx_ricochet_shot.glb";
export const FX_STORM_URL = "/models/fx/fx_storm_chain.glb";
export const FX_STAR_URL = "/models/fx/fx_falling_star.glb";
export const FX_VEIL_URL = "/models/fx/fx_veil_step.glb";
export const FX_BEAM_URL = "/models/fx/fx_scorching_beam.glb";
export const FX_URLS = [
  FX_ARROW_URL, FX_BOLT_URL, FX_SKEWER_URL, FX_RAIN_URL, FX_EMBER_URL,
  FX_PITCH_URL, FX_FROST_URL, FX_RIME_URL,
  FX_WYRM_URL, FX_RICOCHET_URL, FX_STORM_URL,
  FX_STAR_URL, FX_VEIL_URL, FX_BEAM_URL,
];

// Skull tip of Weapon_Wand, in that node's glTF space (metres).
export const WAND_TIP = new THREE.Vector3(0, 0, -0.5537);

const SHOT_PARTS = {
  basic_shot: ["Arrow_basic_shot", "ArrowTrail_basic_shot"],
  split_shot: ["Arrow_split_shot", "ArrowTrail_split_shot"],
  basic_bolt: ["BoltCore", "BoltHalo", "BoltSwirl", "BoltTrail"],
  skewer_shot: ["SkewerArrow", "SkewerCore", "SkewerWindCone", "SkewerTrail"],
  emberburst: ["EmberCore", "EmberFlameHalo", "EmberSwirl", "EmberTrail"],
  pitch_arrow: ["PitchArrow", "PitchTipFlame", "PitchSmokeTrail"],
  hoarfrost_shot: ["FrostArrow", "FrostTipGlimmer", "FrostMistTrail"],
  wyrmgall_arrow: ["WyrmgallArrow", "WyrmgallTipGlow", "WyrmgallTrail"],
  ricochet_shot: ["RicochetArrow", "RicochetTrail"],
};

const SPELL_GEMS = new Set([...Object.keys(SHOT_PARTS), "arrow_rain", "rime_ring", "storm_chain", "falling_star", "veil_step", "scorching_beam"]);
const WAND_GEMS = new Set(["basic_bolt", "emberburst", "rime_ring", "storm_chain", "falling_star", "scorching_beam"]);
const BOW_GEMS = new Set(["basic_shot", "split_shot", "skewer_shot", "arrow_rain", "pitch_arrow", "hoarfrost_shot", "wyrmgall_arrow", "ricochet_shot"]);

const FLY_Y = {
  basic_shot: 18, split_shot: 18, basic_bolt: 20, skewer_shot: 18, emberburst: 20,
  pitch_arrow: 18, hoarfrost_shot: 18, wyrmgall_arrow: 18, ricochet_shot: 18,
};
const LAUNCH = 0.1;
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const NEG_Z = new THREE.Vector3(0, 0, -1);
// Batch 2, Batch 3, and Batch 4 arrows and trails are authored pointing down -Z. Batch 1 points +Z.
const NEG_Z_GEMS = new Set(["skewer_shot", "emberburst", "pitch_arrow", "hoarfrost_shot", "wyrmgall_arrow", "ricochet_shot"]);

const RAIN_RING_RADIUS = 58;
const EMBER_RING_RADIUS = 40;
const PITCH_POOL_RADIUS = 30;
const FROST_PATCH_RADIUS = 24;
const RIME_RING_RADIUS = 74;
const WYRM_SPLASH_RADIUS = 28;
const STORM_RING_RADIUS = 26;
const STAR_RING_RADIUS = 52;
const STAR_DELAY = 1;
const STAR_HEIGHT = 96;
const STAR_FALL = 0.38;
const VEIL_SMOKE_RADIUS = 36;
const BEAM_LINE = 220;
const BEAM_LIFE = 1.1;
const PITCH_BURN = 4;
const RIME_CHARGE = 0.36;
const STORM_CHARGE = 0.32;
const STAR_FLARE = 0.36;
const BOLT_LENGTH = 100;
const RAIN_COUNT = 8;
const RAIN_FALL = 0.3;
const RAIN_STAGGER = 0.055;
const RAIN_HEIGHT = 74;

const parts = new Map();
let arrowReady = false;
let boltReady = false;
let skewerReady = false;
let rainReady = false;
let emberReady = false;
let pitchReady = false;
let frostReady = false;
let rimeReady = false;
let wyrmReady = false;
let ricochetReady = false;
let stormReady = false;
let starReady = false;
let veilReady = false;
let beamReady = false;

const shotPool = new Map();
const liveShots = new Map();
const burstPool = new Map();
const liveBursts = [];
const liveRains = [];
const livePools = [];
const liveRimes = [];
const liveStorms = [];
const liveStars = [];
const liveBeams = [];
const madeShots = new Map();
const madeBursts = new Map();
const SHOT_CAP = 16;
const BURST_CAP = 16;
const RAIN_CAP = 4;
const POOL_CAP = 4;
const RIME_CAP = 4;
const STORM_CAP = 6;
const STAR_CAP = 4;
const BEAM_CAP = 4;

const castQueue = [];
const impactQueue = [];
const rainQueue = [];
const poolQueue = [];
const rimeQueue = [];
const chainQueue = [];
const stormQueue = [];
const starQueue = [];
const veilQueue = [];
const beamQueue = [];

export function spellGem(gemId) {
  return SPELL_GEMS.has(gemId);
}

export function fxReady(gemId) {
  if (gemId === "basic_bolt") return boltReady;
  if (gemId === "basic_shot" || gemId === "split_shot") return arrowReady;
  if (gemId === "skewer_shot") return skewerReady;
  if (gemId === "arrow_rain") return rainReady;
  if (gemId === "emberburst") return emberReady;
  if (gemId === "pitch_arrow") return pitchReady;
  if (gemId === "hoarfrost_shot") return frostReady;
  if (gemId === "rime_ring") return rimeReady;
  if (gemId === "wyrmgall_arrow") return wyrmReady;
  if (gemId === "ricochet_shot") return ricochetReady;
  if (gemId === "storm_chain") return stormReady;
  if (gemId === "falling_star") return starReady;
  if (gemId === "veil_step") return veilReady;
  if (gemId === "scorching_beam") return beamReady;
  return false;
}

export function tuneFxMaterial(mat, geometry) {
  if (!mat) return mat;
  if (mat.userData && mat.userData.blending === "additive") {
    mat.blending = THREE.AdditiveBlending;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.toneMapped = false;
  } else if (mat.transparent && mat.userData && mat.userData.fx) {
    mat.depthWrite = false;
    mat.toneMapped = false;
  } else if (mat.transparent && !mat.depthWrite) {
    mat.blending = THREE.AdditiveBlending;
    mat.depthWrite = false;
    mat.toneMapped = false;
  }
  if (geometry && geometry.getAttribute && geometry.getAttribute("color")) mat.vertexColors = true;
  mat.needsUpdate = true;
  return mat;
}

function tunePart(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (!child.isMesh) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      tuneFxMaterial(mat, child.geometry);
      if ((child.name === "EmberFlamePetals" || child.name === "PitchPoolFlames" || child.name === "RimeFrostMist" || child.name === "FrostImpactBurst" || child.name === "WyrmgallBurst" || child.name === "WyrmgallDroplets" || child.name === "StormChargeArcs" || child.name === "StormHitBurst" || child.name === "StarImpactBurst" || child.name === "StarEmbers" || child.name === "StarMeteorTail" || child.name === "VeilSmokeCloud" || child.name === "VeilArriveWisps" || child.name === "BeamOuterFlame" || child.name === "BeamHitBurst" || child.name === "BeamSparks") && mat) {
        mat.blending = THREE.AdditiveBlending;
        mat.transparent = true;
        mat.depthWrite = false;
        mat.toneMapped = false;
        mat.needsUpdate = true;
      }
    }
    child.castShadow = false;
    child.receiveShadow = false;
  });
}

export function adoptFxScene(scene) {
  if (!scene || typeof scene.traverse !== "function") return 0;
  let n = 0;
  scene.traverse((obj) => {
    if (!obj.name || obj === scene) return;
    if (obj.isMesh || (obj.children && obj.children.length && !obj.isMesh)) {
      tunePart(obj);
      parts.set(obj.name, obj);
      n += 1;
    }
  });
  arrowReady = SHOT_PARTS.basic_shot.every((name) => parts.has(name)) && parts.has("ArrowHitSpark") && parts.has("ArrowHitFlash");
  boltReady = SHOT_PARTS.basic_bolt.every((name) => parts.has(name)) && parts.has("SplashDecal") && parts.has("SplashFlare") && parts.has("SplashShards");
  skewerReady = SHOT_PARTS.skewer_shot.every((name) => parts.has(name)) && parts.has("SkewerMuzzleFlash") && parts.has("SkewerPierceSpark");
  rainReady = ["RainArrow", "RainStreak", "RainTargetRing", "RainImpactPuff", "RainLaunchFlash"].every((name) => parts.has(name));
  emberReady = SHOT_PARTS.emberburst.every((name) => parts.has(name))
    && ["EmberScorchRing", "EmberBurstFlare", "EmberFlamePetals", "EmberSparks"].every((name) => parts.has(name));
  pitchReady = SHOT_PARTS.pitch_arrow.every((name) => parts.has(name))
    && ["PitchReleaseFlash", "PitchPoolDecal", "PitchPoolFlames", "PitchPoolEmbers"].every((name) => parts.has(name));
  frostReady = SHOT_PARTS.hoarfrost_shot.every((name) => parts.has(name))
    && ["FrostReleaseFlash", "FrostImpactBurst", "FrostShatterShards", "FrostGroundPatch"].every((name) => parts.has(name));
  rimeReady = ["RimeChargeCore", "RimeChargeSwirl", "RimeRuneRing", "RimeShockwave", "RimeIceSpikes", "RimeFrostMist"].every((name) => parts.has(name));
  wyrmReady = SHOT_PARTS.wyrmgall_arrow.every((name) => parts.has(name))
    && ["WyrmgallReleaseFlash", "WyrmgallSplashDecal", "WyrmgallBurst", "WyrmgallDroplets"].every((name) => parts.has(name));
  ricochetReady = SHOT_PARTS.ricochet_shot.every((name) => parts.has(name))
    && ["RicochetReleaseFlash", "RicochetBounceSpark", "RicochetArcTrail"].every((name) => parts.has(name));
  stormReady = ["StormChargeCore", "StormChargeArcs", "StormBoltMain", "StormBoltFork", "StormHitBurst", "StormGroundRing"].every((name) => parts.has(name));
  starReady = ["StarWandFlare", "StarTargetRing", "StarMeteor", "StarMeteorTail", "StarShockwave", "StarCraterDecal", "StarImpactBurst", "StarEmbers"].every((name) => parts.has(name));
  veilReady = ["VeilDepartRing", "VeilSmokeCloud", "VeilBlinkStreak", "VeilArriveRing", "VeilArriveWisps"].every((name) => parts.has(name));
  beamReady = ["BeamMuzzleFlare", "BeamCore", "BeamOuterFlame", "BeamHitBurst", "BeamScorchDecal", "BeamSparks"].every((name) => parts.has(name));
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

function rainImpact(event) {
  return event && event.gemId === "arrow_rain" && event.kind === "skill" && Number(event.radius) > 0;
}

export function queueSpellFx(event) {
  if (!event || !spellGem(event.gemId) || !fxReady(event.gemId)) return false;
  if (event.kind === "skill") {
    if (rainImpact(event)) {
      rainQueue.push(event);
      if (rainQueue.length > 12) rainQueue.shift();
      return true;
    }
    // Burn ticks keep the pool lit. They are not another draw of the bow.
    if (event.gemId === "pitch_arrow" && Number(event.radius) > 0) return true;
    if (event.gemId === "ricochet_shot" && event.x2 != null) {
      chainQueue.push(event);
      if (chainQueue.length > 12) chainQueue.shift();
      return true;
    }
    if (event.gemId === "storm_chain") {
      stormQueue.push(event);
      if (stormQueue.length > 12) stormQueue.shift();
      return true;
    }
    if (event.gemId === "falling_star") {
      starQueue.push(event);
      if (starQueue.length > 12) starQueue.shift();
      return true;
    }
    if (event.gemId === "veil_step") {
      veilQueue.push(event);
      if (veilQueue.length > 8) veilQueue.shift();
      return true;
    }
    if (event.gemId === "scorching_beam") {
      beamQueue.push(event);
      if (beamQueue.length > 12) beamQueue.shift();
      return true;
    }
    castQueue.push(event);
    if (castQueue.length > 24) castQueue.shift();
    if (event.gemId === "rime_ring") {
      rimeQueue.push(event);
      if (rimeQueue.length > 8) rimeQueue.shift();
    }
    return true;
  }
  if (event.kind === "mark" && event.gemId === "arrow_rain") {
    rainQueue.push(event);
    if (rainQueue.length > 12) rainQueue.shift();
    return true;
  }
  if (event.kind === "mark" && event.gemId === "falling_star") {
    starQueue.push(event);
    if (starQueue.length > 12) starQueue.shift();
    return true;
  }
  if (event.kind === "hit" && (event.gemId === "basic_shot" || event.gemId === "split_shot" || event.gemId === "skewer_shot" || event.gemId === "hoarfrost_shot" || event.gemId === "wyrmgall_arrow" || event.gemId === "ricochet_shot")) {
    impactQueue.push(event);
    if (impactQueue.length > 24) impactQueue.shift();
    return true;
  }
  if (event.kind === "explosion" && (event.gemId === "basic_bolt" || event.gemId === "emberburst" || event.gemId === "pitch_arrow")) {
    impactQueue.push(event);
    if (impactQueue.length > 24) impactQueue.shift();
    if (event.gemId === "pitch_arrow") {
      poolQueue.push(event);
      if (poolQueue.length > 8) poolQueue.shift();
    }
    return true;
  }
  if (event.kind === "explosion" && event.gemId === "rime_ring") {
    rimeQueue.push(event);
    if (rimeQueue.length > 8) rimeQueue.shift();
    return true;
  }
  if (event.kind === "burn" && event.gemId === "pitch_arrow") {
    poolQueue.push(event);
    if (poolQueue.length > 8) poolQueue.shift();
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

function cloneFadeMaterial(src) {
  const mat = src.material.clone();
  mat.depthWrite = false;
  return mat;
}

function partFrom(src, fade) {
  if (!src) return null;
  if (src.isMesh) {
    const mat = fade ? cloneFadeMaterial(src) : src.material;
    const mesh = meshFrom(src, mat);
    if (fade) mesh.userData.baseOpacity = mat.opacity == null ? 1 : mat.opacity;
    return mesh;
  }
  const group = new THREE.Group();
  group.name = src.name;
  group.position.copy(src.position);
  group.quaternion.copy(src.quaternion);
  group.scale.copy(src.scale);
  src.traverse((child) => {
    if (!child.isMesh) return;
    const mat = fade ? cloneFadeMaterial(child) : child.material;
    const mesh = meshFrom(child, mat);
    if (fade) mesh.userData.baseOpacity = mat.opacity == null ? 1 : mat.opacity;
    group.add(mesh);
  });
  group.userData.rest = group.position.clone();
  return group;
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
  for (const name of names) next.add(partFrom(parts.get(name), false));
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
    for (const name of names) group.add(partFrom(parts.get(name), true));
    madeBursts.set(key, (madeBursts.get(key) || 0) + 1);
  }
  group.visible = true;
  group.scale.set(1, 1, 1);
  group.rotation.set(0, 0, 0);
  group.quaternion.identity();
  group.traverse((obj) => {
    if (!obj.isMesh && obj !== group) {
      obj.position.copy(obj.userData.rest || new THREE.Vector3());
      obj.scale.set(1, 1, 1);
      obj.rotation.set(0, 0, 0);
    }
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
  const reach = WAND_GEMS.has(event.gemId) ? 18 : 14;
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
  if (WAND_GEMS.has(event.gemId)) {
    const tip = wandTip(actor) || aimPoint(event, 22);
    group.position.copy(tip);
    return;
  }
  const bow = bowPoint(actor) || aimPoint(event, 18);
  group.position.copy(bow);
}

function forwardOf(gemId) {
  return NEG_Z_GEMS.has(gemId) ? NEG_Z : Z_AXIS;
}

function orient(obj, dir, gemId) {
  if (!obj || dir.lengthSq() <= 1) return;
  dir.normalize();
  obj.quaternion.setFromUnitVectors(forwardOf(gemId), dir);
}

export function syncSpellShots(projectiles, group, actorById, now) {
  const handled = new Set();
  if (!group) return handled;
  const seen = new Set();
  for (const pr of projectiles || []) {
    if (!SHOT_PARTS[pr.gemId] || !fxReady(pr.gemId)) continue;
    const id = pr.id;
    if (id == null || seen.has(id)) continue;
    let obj = liveShots.get(id);
    if (!obj) {
      obj = takeShot(pr.gemId);
      if (!obj) continue;
      obj.userData.born = now;
      obj.userData.origin = null;
      if (WAND_GEMS.has(pr.gemId) && actorById && pr.ownerId != null) {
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
    if (origin && WAND_GEMS.has(pr.gemId)) {
      const age = Math.max(0, (now - obj.userData.born) / 1000);
      const t = Math.min(1, age / LAUNCH);
      x = origin.x + (px - origin.x) * t;
      y = origin.y + (y - origin.y) * t;
      z = origin.z + (pz - origin.z) * t;
    }
    obj.position.set(x, y, z);
    orient(obj, _dir.set(pr.vx || 0, 0, pr.vy || 0), pr.gemId);
    const swirl = obj.getObjectByName("BoltSwirl") || obj.getObjectByName("EmberSwirl");
    if (swirl) swirl.rotation.z += 0.15;
    const flame = obj.getObjectByName("PitchTipFlame") || obj.getObjectByName("FrostTipGlimmer") || obj.getObjectByName("WyrmgallTipGlow");
    if (flame) {
      const pulse = 0.85 + Math.sin((now || 0) * 0.02) * 0.18;
      flame.scale.setScalar(pulse);
    }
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
  if (event.gemId === "arrow_rain") return spawnRainLaunch(event, parent, actor);
  const wand = WAND_GEMS.has(event.gemId);
  const names = event.gemId === "rime_ring"
    ? ["RimeChargeCore", "RimeChargeSwirl"]
    : event.gemId === "emberburst"
      ? ["EmberFlameHalo", "EmberSwirl"]
      : event.gemId === "basic_bolt"
        ? ["BoltHalo", "BoltSwirl"]
        : event.gemId === "skewer_shot"
          ? ["SkewerMuzzleFlash"]
          : event.gemId === "pitch_arrow"
            ? ["PitchReleaseFlash"]
            : event.gemId === "hoarfrost_shot"
              ? ["FrostReleaseFlash"]
              : event.gemId === "wyrmgall_arrow"
                ? ["WyrmgallReleaseFlash"]
                : event.gemId === "ricochet_shot"
                  ? ["RicochetReleaseFlash"]
                  : ["ArrowHitFlash"];
  const key = event.gemId === "rime_ring"
    ? "rime-charge"
    : wand
      ? (event.gemId === "emberburst" ? "ember-charge" : "charge")
      : event.gemId === "skewer_shot"
        ? "skewer-flash"
        : event.gemId === "pitch_arrow"
          ? "pitch-flash"
          : event.gemId === "hoarfrost_shot"
            ? "frost-flash"
            : event.gemId === "wyrmgall_arrow"
              ? "wyrm-flash"
              : event.gemId === "ricochet_shot"
                ? "ricochet-flash"
                : "flash";
  const group = takeBurst(key, names);
  if (!group) return null;
  placeCast(group, event, actor);
  parent.add(group);
  return {
    group,
    kind: wand ? "charge" : "flash",
    life: wand ? (event.gemId === "rime_ring" ? RIME_CHARGE : 0.36) : 0.18,
    age: 0,
    event,
  };
}

function spawnRainLaunch(event, parent, actor) {
  const flash = takeBurst("rain-flash", ["RainLaunchFlash"]);
  if (!flash) return null;
  placeCast(flash, event, actor);
  parent.add(flash);
  const streaks = [];
  for (let i = 0; i < 3; i++) {
    const streak = takeBurst("rain-up", ["RainStreak"]);
    if (!streak) break;
    placeCast(streak, event, actor);
    streak.position.x += (i - 1) * 3;
    streak.quaternion.setFromUnitVectors(NEG_Z, _up);
    parent.add(streak);
    streaks.push(streak);
  }
  return {
    group: flash,
    extras: streaks,
    kind: "rain-launch",
    life: 0.28,
    age: 0,
    event,
  };
}

const _up = new THREE.Vector3(0, 1, 0);
const _down = new THREE.Vector3(0, -1, 0);

function spawnImpact(event, parent) {
  if (event.gemId === "wyrmgall_arrow") {
    const group = takeBurst("wyrm-splash", ["WyrmgallSplashDecal", "WyrmgallBurst", "WyrmgallDroplets"]);
    if (!group) return null;
    group.position.set(Number(event.x) || 0, 0, Number(event.y) || 0);
    parent.add(group);
    return { group, kind: "wyrm-splash", life: 0.62, age: 0, event };
  }
  if (event.gemId === "ricochet_shot") {
    const group = takeBurst("ricochet-spark", ["RicochetBounceSpark"]);
    if (!group) return null;
    group.position.set(Number(event.x) || 0, 16, Number(event.y) || 0);
    parent.add(group);
    return { group, kind: "spark", life: 0.26, age: 0, event };
  }
  if (event.gemId === "hoarfrost_shot") {
    const group = takeBurst("frost-shatter", ["FrostImpactBurst", "FrostShatterShards", "FrostGroundPatch"]);
    if (!group) return null;
    group.position.set(Number(event.x) || 0, 0, Number(event.y) || 0);
    parent.add(group);
    return { group, kind: "frost-shatter", life: 0.58, age: 0, event };
  }
  if (event.kind === "explosion" && event.gemId === "pitch_arrow") {
    return null;
  }
  if (event.kind === "explosion" && event.gemId === "emberburst") {
    const group = takeBurst("ember-splash", ["EmberScorchRing", "EmberBurstFlare", "EmberFlamePetals", "EmberSparks"]);
    if (!group) return null;
    group.position.set(Number(event.x) || 0, 0, Number(event.y) || 0);
    parent.add(group);
    return { group, kind: "ember-splash", life: 0.62, age: 0, event };
  }
  if (event.gemId === "skewer_shot") {
    const group = takeBurst("skewer-spark", ["SkewerPierceSpark"]);
    if (!group) return null;
    group.position.set(Number(event.x) || 0, 16, Number(event.y) || 0);
    const angle = Number(event.angle);
    if (Number.isFinite(angle)) {
      group.quaternion.setFromUnitVectors(Z_AXIS, _dir.set(Math.cos(angle), 0, Math.sin(angle)));
    }
    parent.add(group);
    return { group, kind: "spark", life: 0.26, age: 0, event };
  }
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

function rainKey(event) {
  const id = casterOf(event);
  const x = Math.round(Number(event.x2 != null ? event.x2 : event.x) || 0);
  const y = Math.round(Number(event.y2 != null ? event.y2 : event.y) || 0);
  return `${id || "?"}:${x}:${y}`;
}

function findRain(event) {
  const key = rainKey(event);
  return liveRains.find((rain) => rain.key === key) || null;
}

function startRain(event, parent) {
  if (liveRains.length >= RAIN_CAP) {
    const old = liveRains.shift();
    retireRain(old);
  }
  const x = Number(event.x2 != null && event.kind === "skill" && !rainImpact(event) ? event.x2 : event.x) || 0;
  const y = Number(event.y2 != null && event.kind === "skill" && !rainImpact(event) ? event.y2 : event.y) || 0;
  const radius = Number(event.radius) > 0 ? Number(event.radius) : RAIN_RING_RADIUS;
  const delay = rainImpact(event) ? 0 : Math.max(0, Number(event.delay) || 0.55);
  let rain = findRain({ ...event, x, y, x2: x, y2: y });
  if (rain) {
    if (rainImpact(event)) rain.delay = Math.min(rain.delay, rain.age);
    return rain;
  }
  const ring = takeBurst("rain-ring", ["RainTargetRing"]);
  if (!ring) return null;
  ring.position.set(x, 0.4, y);
  ring.scale.setScalar(radius / RAIN_RING_RADIUS);
  parent.add(ring);
  rain = {
    key: rainKey({ ...event, x, y, x2: x, y2: y }),
    group: ring,
    x,
    y,
    radius,
    delay,
    age: 0,
    spawned: 0,
    arrows: [],
    parent,
    event,
  };
  liveRains.push(rain);
  return rain;
}

function spawnRainArrow(rain) {
  const arrow = takeBurst("rain-arrow", ["RainArrow", "RainStreak"]);
  if (!arrow) return;
  const i = rain.spawned;
  const ang = (i / RAIN_COUNT) * Math.PI * 2 + 0.4;
  const dist = rain.radius * (0.18 + (i % 3) * 0.22);
  const x = rain.x + Math.cos(ang) * dist;
  const z = rain.y + Math.sin(ang) * dist;
  arrow.position.set(x, RAIN_HEIGHT, z);
  arrow.quaternion.setFromUnitVectors(NEG_Z, _down);
  rain.parent.add(arrow);
  rain.arrows.push({ group: arrow, x, z, age: 0, landed: false });
}

function retireRain(rain) {
  if (!rain) return;
  if (rain.group) {
    rain.group.visible = false;
    if (rain.group.parent) rain.group.parent.remove(rain.group);
    const pool = burstPool.get("rain-ring") || [];
    burstPool.set("rain-ring", pool);
    pool.push(rain.group);
  }
  for (const shot of rain.arrows) {
    if (!shot.group) continue;
    shot.group.visible = false;
    if (shot.group.parent) shot.group.parent.remove(shot.group);
    const pool = burstPool.get("rain-arrow") || [];
    burstPool.set("rain-arrow", pool);
    pool.push(shot.group);
  }
}

function stepRain(rain, dt) {
  rain.age += dt;
  const ringLife = rain.delay + RAIN_COUNT * RAIN_STAGGER + RAIN_FALL + 0.35;
  if (rain.group) {
    const fade = Math.max(0, 1 - rain.age / ringLife);
    fadeMeshes(rain.group, fade);
    rain.group.rotation.y += dt * 0.6;
  }
  if (rain.age >= rain.delay && rain.spawned < RAIN_COUNT) {
    const due = Math.min(RAIN_COUNT, 1 + Math.floor((rain.age - rain.delay) / RAIN_STAGGER));
    while (rain.spawned < due) {
      spawnRainArrow(rain);
      rain.spawned += 1;
    }
  }
  for (const shot of rain.arrows) {
    if (shot.landed) continue;
    shot.age += dt;
    const t = Math.min(1, shot.age / RAIN_FALL);
    shot.group.position.y = RAIN_HEIGHT * (1 - t);
    fadeMeshes(shot.group, 1);
    if (t < 1) continue;
    shot.landed = true;
    shot.group.visible = false;
    const puff = takeBurst("rain-puff", ["RainImpactPuff"]);
    if (puff) {
      puff.position.set(shot.x, 0, shot.z);
      rain.parent.add(puff);
      liveBursts.push({ group: puff, kind: "rain-puff", life: 0.32, age: 0, event: rain.event });
    }
  }
  const flying = rain.arrows.some((shot) => !shot.landed);
  return rain.age < ringLife || flying || rain.spawned < RAIN_COUNT;
}

function stepBurst(burst, dt, actorById) {
  burst.age += dt;
  const t = burst.life > 0 ? burst.age / burst.life : 1;
  if (t >= 1) return false;
  const fade = 1 - t;
  if (burst.kind === "charge" || burst.kind === "flash" || burst.kind === "rain-launch") {
    const actor = actorById && casterOf(burst.event) != null ? actorById(casterOf(burst.event)) : null;
    placeCast(burst.group, burst.event, actor);
    burst.group.scale.setScalar(burst.kind === "charge" ? 0.55 + t * 0.9 : 0.4 + t * 1.1);
    fadeMeshes(burst.group, fade);
    const swirl = burst.group.getObjectByName("BoltSwirl") || burst.group.getObjectByName("EmberSwirl") || burst.group.getObjectByName("RimeChargeSwirl") || burst.group.getObjectByName("StormChargeArcs");
    if (swirl) swirl.rotation.z += dt * 9;
    if (burst.extras) {
      for (const extra of burst.extras) {
        placeCast(extra, burst.event, actor);
        extra.position.y += t * 18;
        extra.quaternion.setFromUnitVectors(NEG_Z, _up);
        fadeMeshes(extra, fade);
      }
    }
    return true;
  }
  if (burst.kind === "spark" || burst.kind === "rain-puff") {
    burst.group.scale.setScalar(0.45 + t * 1.15);
    fadeMeshes(burst.group, fade);
    return true;
  }
  if (burst.kind === "chain-arc") {
    fadeMeshes(burst.group, fade);
    return true;
  }
  if (burst.kind === "star-impact") {
    const wave = burst.group.getObjectByName("StarShockwave");
    const crater = burst.group.getObjectByName("StarCraterDecal");
    const boom = burst.group.getObjectByName("StarImpactBurst");
    const embers = burst.group.getObjectByName("StarEmbers");
    if (wave) {
      wave.scale.setScalar(0.25 + Math.min(1, t * 1.4) * 0.75);
      fadeMeshes(wave, Math.max(0, 1 - t * 1.15));
    }
    if (crater) {
      crater.scale.setScalar(0.3 + Math.min(1, t * 1.3) * 0.7);
      fadeMeshes(crater, fade * 0.95);
    }
    if (boom) {
      boom.scale.setScalar(0.35 + t * 1.15);
      fadeMeshes(boom, fade);
    }
    if (embers) {
      embers.scale.setScalar(0.4 + t * 0.9);
      embers.rotation.y += dt * 1.8;
      fadeMeshes(embers, fade);
    }
    return true;
  }
  if (burst.kind === "veil-depart") {
    const ring = burst.group.getObjectByName("VeilDepartRing");
    const smoke = burst.group.getObjectByName("VeilSmokeCloud");
    if (ring) {
      ring.scale.setScalar(0.35 + Math.min(1, t * 1.4) * 0.65);
      fadeMeshes(ring, fade);
    }
    if (smoke) {
      smoke.scale.setScalar(0.45 + t * 0.9);
      smoke.rotation.y += dt * 1.6;
      fadeMeshes(smoke, fade);
    }
    return true;
  }
  if (burst.kind === "veil-arrive") {
    const ring = burst.group.getObjectByName("VeilArriveRing");
    const wisps = burst.group.getObjectByName("VeilArriveWisps");
    if (ring) {
      ring.scale.setScalar(0.3 + Math.min(1, t * 1.5) * 0.7);
      fadeMeshes(ring, fade);
    }
    if (wisps) {
      wisps.scale.setScalar(0.4 + t * 0.85);
      wisps.rotation.y += dt * 2.2;
      fadeMeshes(wisps, fade);
    }
    return true;
  }
  if (burst.kind === "beam-hit") {
    const boom = burst.group.getObjectByName("BeamHitBurst");
    const sparks = burst.group.getObjectByName("BeamSparks");
    if (boom) {
      boom.scale.setScalar(0.4 + t * 1.1);
      fadeMeshes(boom, fade);
    }
    if (sparks) {
      sparks.scale.setScalar(0.45 + t * 0.9);
      fadeMeshes(sparks, fade);
    }
    return true;
  }
  if (burst.kind === "storm-hit") {
    const boom = burst.group.getObjectByName("StormHitBurst");
    const ring = burst.group.getObjectByName("StormGroundRing");
    if (boom) {
      boom.scale.setScalar(0.4 + t * 1.15);
      fadeMeshes(boom, Math.max(0, 1 - t * 1.2));
    }
    if (ring) {
      ring.scale.setScalar(0.3 + Math.min(1, t * 1.4) * 0.7);
      fadeMeshes(ring, fade * 0.95);
    }
    return true;
  }
  if (burst.kind === "wyrm-splash") {
    const decal = burst.group.getObjectByName("WyrmgallSplashDecal");
    const boom = burst.group.getObjectByName("WyrmgallBurst");
    const drops = burst.group.getObjectByName("WyrmgallDroplets");
    if (decal) {
      const s = 0.3 + Math.min(1, t * 1.4) * 0.7;
      decal.scale.setScalar(s);
      fadeMeshes(decal, fade * 0.95);
    }
    if (boom) {
      boom.scale.setScalar(0.35 + t * 1.15);
      boom.position.y = (boom.userData.rest ? boom.userData.rest.y : 0) + t * 10;
      fadeMeshes(boom, fade);
    }
    if (drops) {
      drops.scale.setScalar(0.4 + t * 0.95);
      drops.rotation.y += dt * 2.2;
      fadeMeshes(drops, fade);
    }
    return true;
  }
  if (burst.kind === "frost-shatter") {
    const patch = burst.group.getObjectByName("FrostGroundPatch");
    const shards = burst.group.getObjectByName("FrostShatterShards");
    const boom = burst.group.getObjectByName("FrostImpactBurst");
    if (patch) {
      const s = (FROST_PATCH_RADIUS / FROST_PATCH_RADIUS) * (0.35 + Math.min(1, t * 1.4) * 0.65);
      patch.scale.setScalar(s);
      if (patch.material) patch.material.opacity = fade * 0.95;
      else fadeMeshes(patch, fade * 0.95);
    }
    if (shards) {
      shards.scale.setScalar(0.35 + t * 1.15);
      shards.rotation.y += dt * 2.4;
      fadeMeshes(shards, fade);
    }
    if (boom) {
      boom.scale.setScalar(0.4 + t * 1.2);
      fadeMeshes(boom, Math.max(0, 1 - t * 1.2));
    }
    return true;
  }
  if (burst.kind === "ember-splash") {
    const radius = Number(burst.event && burst.event.radius) > 0 ? Number(burst.event.radius) : EMBER_RING_RADIUS;
    const ring = burst.group.getObjectByName("EmberScorchRing");
    const flare = burst.group.getObjectByName("EmberBurstFlare");
    const petals = burst.group.getObjectByName("EmberFlamePetals");
    const sparks = burst.group.getObjectByName("EmberSparks");
    if (ring) {
      const s = (radius / EMBER_RING_RADIUS) * (0.25 + Math.min(1, t * 1.35) * 0.75);
      ring.scale.setScalar(s);
      ring.material.opacity = fade * 0.95;
    }
    if (flare) {
      flare.scale.setScalar(0.3 + t * 1.15);
      flare.material.opacity = Math.max(0, 1 - t * 1.25);
    }
    if (petals) {
      petals.scale.setScalar(0.35 + t * 0.9);
      petals.material.opacity = fade;
    }
    if (sparks) {
      const rest = sparks.userData.rest || _zero;
      sparks.position.set(rest.x, rest.y + t * 14, rest.z);
      sparks.scale.setScalar(0.4 + t * 0.85);
      sparks.material.opacity = fade;
    }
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
const _starTo = new THREE.Vector3();

function retireLaunch(burst) {
  retireBurst(burst, true);
  if (!burst.extras) return;
  for (const extra of burst.extras) {
    extra.visible = false;
    if (extra.parent) extra.parent.remove(extra);
    const pool = burstPool.get("rain-up") || [];
    burstPool.set("rain-up", pool);
    pool.push(extra);
  }
}

function poolKey(event) {
  const x = Math.round(Number(event.x) || 0);
  const y = Math.round(Number(event.y) || 0);
  return `${casterOf(event) || "?"}:${x}:${y}`;
}

function retirePool(pool) {
  if (!pool || !pool.group) return;
  pool.group.visible = false;
  if (pool.group.parent) pool.group.parent.remove(pool.group);
  const bag = burstPool.get("pitch-pool") || [];
  burstPool.set("pitch-pool", bag);
  bag.push(pool.group);
}

function startPool(event, parent) {
  const key = poolKey(event);
  const existing = livePools.find((row) => row.key === key);
  const duration = Number(event.burnGround) > 0 ? Number(event.burnGround) : Number(event.duration) > 0 ? Number(event.duration) : PITCH_BURN;
  if (existing) {
    existing.life = Math.max(existing.life, duration);
    return existing;
  }
  if (livePools.length >= POOL_CAP) retirePool(livePools.shift());
  const group = takeBurst("pitch-pool", ["PitchPoolDecal", "PitchPoolFlames", "PitchPoolEmbers"]);
  if (!group) return null;
  const radius = Number(event.radius) > 0 ? Number(event.radius) : PITCH_POOL_RADIUS;
  group.position.set(Number(event.x) || 0, 0, Number(event.y) || 0);
  group.scale.setScalar(radius / PITCH_POOL_RADIUS);
  parent.add(group);
  const pool = { key, group, age: 0, life: duration, event };
  livePools.push(pool);
  return pool;
}

function stepPool(pool, dt) {
  pool.age += dt;
  if (pool.age >= pool.life) return false;
  const fade = pool.age > pool.life - 0.45 ? Math.max(0, (pool.life - pool.age) / 0.45) : 1;
  const flicker = 0.82 + Math.sin(pool.age * 14) * 0.18;
  const decal = pool.group.getObjectByName("PitchPoolDecal");
  const flames = pool.group.getObjectByName("PitchPoolFlames");
  const embers = pool.group.getObjectByName("PitchPoolEmbers");
  if (decal) {
    if (decal.material) decal.material.opacity = fade * 0.95;
    else fadeMeshes(decal, fade * 0.95);
  }
  if (flames) {
    flames.scale.setScalar(0.9 + flicker * 0.18);
    fadeMeshes(flames, fade * flicker);
  }
  if (embers) {
    const rest = embers.userData.rest || _zero;
    embers.position.set(rest.x, rest.y + ((pool.age * 10) % 12), rest.z);
    embers.rotation.y += dt * 1.4;
    fadeMeshes(embers, fade);
  }
  return true;
}

function rimeKey(event) {
  return `${casterOf(event) || "?"}:${Math.round(Number(event.x) || 0)}:${Math.round(Number(event.y) || 0)}`;
}

function retireRime(rime) {
  if (!rime || !rime.group) return;
  rime.group.visible = false;
  if (rime.group.parent) rime.group.parent.remove(rime.group);
  const bag = burstPool.get("rime-nova") || [];
  burstPool.set("rime-nova", bag);
  bag.push(rime.group);
}

function startRime(event, parent, actorById) {
  const key = rimeKey(event);
  if (liveRimes.some((row) => row.key === key || (casterOf(event) != null && row.casterId === casterOf(event) && row.age < 0.2))) {
    return liveRimes.find((row) => row.casterId === casterOf(event)) || null;
  }
  if (liveRimes.length >= RIME_CAP) retireRime(liveRimes.shift());
  const group = takeBurst("rime-nova", ["RimeRuneRing", "RimeShockwave", "RimeIceSpikes", "RimeFrostMist"]);
  if (!group) return null;
  const actor = actorById && casterOf(event) != null ? actorById(casterOf(event)) : null;
  const x = actor ? actor.position.x : Number(event.x) || 0;
  const z = actor ? actor.position.z : Number(event.y) || 0;
  const radius = Number(event.radius) > 0 ? Number(event.radius) : RIME_RING_RADIUS;
  group.position.set(x, 0, z);
  parent.add(group);
  const rime = {
    key,
    casterId: casterOf(event),
    group,
    age: 0,
    wait: event.kind === "skill" ? RIME_CHARGE : 0,
    life: 0.85,
    radius,
    event,
  };
  liveRimes.push(rime);
  return rime;
}

function stepRime(rime, dt, actorById) {
  rime.age += dt;
  if (rime.age < rime.wait) {
    rime.group.visible = false;
    return true;
  }
  rime.group.visible = true;
  const t = Math.min(1, (rime.age - rime.wait) / rime.life);
  if (t >= 1) return false;
  const actor = actorById && rime.casterId != null ? actorById(rime.casterId) : null;
  if (actor) rime.group.position.set(actor.position.x, 0, actor.position.z);
  const fade = 1 - t;
  const scale = rime.radius / RIME_RING_RADIUS;
  const ring = rime.group.getObjectByName("RimeRuneRing");
  const wave = rime.group.getObjectByName("RimeShockwave");
  const spikes = rime.group.getObjectByName("RimeIceSpikes");
  const mist = rime.group.getObjectByName("RimeFrostMist");
  if (ring) {
    ring.scale.setScalar(scale * (0.35 + Math.min(1, t * 1.5) * 0.65));
    ring.rotation.y += dt * 0.8;
    fadeMeshes(ring, fade * 0.95);
  }
  if (wave) {
    wave.scale.setScalar(scale * (0.2 + t * 1.05));
    fadeMeshes(wave, Math.max(0, 1 - t * 1.15));
  }
  if (spikes) {
    spikes.scale.set(scale, scale * (0.25 + Math.min(1, t * 2.2) * 0.75), scale);
    fadeMeshes(spikes, fade);
  }
  if (mist) {
    mist.rotation.y += dt * 1.6;
    mist.scale.setScalar(scale * (0.55 + t * 0.55));
    fadeMeshes(mist, fade);
  }
  return true;
}

function stretchBolt(group, from, to, plusZ) {
  const dir = _dir.set(to.x - from.x, to.y - from.y, to.z - from.z);
  const dist = Math.max(8, dir.length());
  group.position.copy(from);
  if (dir.lengthSq() > 1) {
    dir.normalize();
    group.quaternion.setFromUnitVectors(plusZ ? Z_AXIS : NEG_Z, dir);
  }
  group.scale.set(1, 1, dist / BOLT_LENGTH);
}

function starKey(event) {
  const id = casterOf(event);
  const x = Math.round(Number(event.x2 != null && event.kind === "skill" && !(Number(event.radius) > 0) ? event.x2 : event.x) || 0);
  const y = Math.round(Number(event.y2 != null && event.kind === "skill" && !(Number(event.radius) > 0) ? event.y2 : event.y) || 0);
  return `${id || "?"}:${x}:${y}`;
}

function starLand(event) {
  return event && event.gemId === "falling_star" && event.kind === "skill" && Number(event.radius) > 0;
}

function retireStar(star) {
  if (!star) return;
  if (star.ring) {
    star.ring.visible = false;
    if (star.ring.parent) star.ring.parent.remove(star.ring);
    const pool = burstPool.get("star-ring") || [];
    burstPool.set("star-ring", pool);
    pool.push(star.ring);
  }
  if (star.meteor) {
    star.meteor.visible = false;
    if (star.meteor.parent) star.meteor.parent.remove(star.meteor);
    const pool = burstPool.get("star-meteor") || [];
    burstPool.set("star-meteor", pool);
    pool.push(star.meteor);
  }
}

function startStar(event, parent, actorById) {
  const land = starLand(event);
  const x = Number(land || event.kind === "mark" ? event.x : (event.x2 != null ? event.x2 : event.x)) || 0;
  const y = Number(land || event.kind === "mark" ? event.y : (event.y2 != null ? event.y2 : event.y)) || 0;
  const radius = Number(event.radius) > 0 ? Number(event.radius) : STAR_RING_RADIUS;
  const delay = land ? 0 : Math.max(0, Number(event.delay) || STAR_DELAY);
  const key = starKey({ ...event, x, y, x2: x, y2: y, radius: land ? radius : 0, kind: land ? "skill" : event.kind });
  let star = liveStars.find((row) => row.key === key) || liveStars.find((row) => row.casterId === casterOf(event) && row.age < 0.25);
  if (event.kind === "skill" && !land) {
    const actor = actorById && casterOf(event) != null ? actorById(casterOf(event)) : null;
    const flare = takeBurst("star-flare", ["StarWandFlare"]);
    if (flare) {
      placeCast(flare, event, actor);
      parent.add(flare);
      liveBursts.push({ group: flare, kind: "charge", life: STAR_FLARE, age: 0, event });
    }
  }
  if (star) {
    if (land) star.delay = Math.min(star.delay, star.age);
    return star;
  }
  if (liveStars.length >= STAR_CAP) retireStar(liveStars.shift());
  const ring = takeBurst("star-ring", ["StarTargetRing"]);
  if (!ring) return null;
  ring.position.set(x, 0.4, y);
  ring.scale.setScalar(radius / STAR_RING_RADIUS);
  parent.add(ring);
  star = {
    key,
    casterId: casterOf(event),
    ring,
    meteor: null,
    x,
    y,
    radius,
    delay,
    age: 0,
    dropped: false,
    landed: false,
    parent,
    event,
  };
  liveStars.push(star);
  return star;
}

function dropStar(star) {
  if (!star || star.dropped) return;
  const meteor = takeBurst("star-meteor", ["StarMeteor", "StarMeteorTail"]);
  if (!meteor) return;
  const from = new THREE.Vector3(star.x + 6, STAR_HEIGHT, star.y - 4);
  const to = new THREE.Vector3(star.x, 0, star.y);
  meteor.position.copy(from);
  const dir = _dir.set(to.x - from.x, to.y - from.y, to.z - from.z);
  if (dir.lengthSq() > 1) {
    dir.normalize();
    meteor.quaternion.setFromUnitVectors(Z_AXIS, dir);
  }
  star.parent.add(meteor);
  star.meteor = meteor;
  star.dropped = true;
  star.fallAge = 0;
  star.from = from;
}

function impactStar(star) {
  if (!star || star.landed) return;
  star.landed = true;
  if (star.meteor) {
    star.meteor.visible = false;
    if (star.meteor.parent) star.meteor.parent.remove(star.meteor);
    const pool = burstPool.get("star-meteor") || [];
    burstPool.set("star-meteor", pool);
    pool.push(star.meteor);
    star.meteor = null;
  }
  const boom = takeBurst("star-impact", ["StarShockwave", "StarCraterDecal", "StarImpactBurst", "StarEmbers"]);
  if (!boom) return;
  boom.position.set(star.x, 0, star.y);
  boom.scale.setScalar(star.radius / STAR_RING_RADIUS);
  star.parent.add(boom);
  liveBursts.push({ group: boom, kind: "star-impact", life: 0.7, age: 0, event: star.event });
}

function stepStar(star, dt) {
  star.age += dt;
  if (star.ring) {
    const pulse = 0.92 + Math.sin(star.age * 8) * 0.08;
    star.ring.scale.setScalar((star.radius / STAR_RING_RADIUS) * pulse);
    star.ring.rotation.y += dt * 0.7;
    const fade = star.landed ? Math.max(0, 1 - (star.age - star.delay) / 0.45) : 1;
    fadeMeshes(star.ring, fade);
  }
  if (!star.dropped && star.age >= star.delay) dropStar(star);
  if (star.dropped && !star.landed && star.meteor) {
    star.fallAge += dt;
    const t = Math.min(1, star.fallAge / STAR_FALL);
    star.meteor.position.lerpVectors(star.from, _starTo.set(star.x, 0, star.y), t);
    fadeMeshes(star.meteor, 1);
    if (t >= 1) impactStar(star);
  }
  if (star.landed && star.age > star.delay + STAR_FALL + 0.5) return false;
  return true;
}

function startVeil(event, parent) {
  const arriveX = Number(event.x) || 0;
  const arriveY = Number(event.y) || 0;
  const departX = Number(event.x2 != null ? event.x2 : event.x) || 0;
  const departY = Number(event.y2 != null ? event.y2 : event.y) || 0;
  const depart = takeBurst("veil-depart", ["VeilDepartRing", "VeilSmokeCloud"]);
  if (depart) {
    depart.position.set(departX, 0, departY);
    parent.add(depart);
    liveBursts.push({ group: depart, kind: "veil-depart", life: 0.55, age: 0, event });
  }
  const streak = takeBurst("veil-streak", ["VeilBlinkStreak"]);
  if (streak) {
    const from = new THREE.Vector3(departX, 12, departY);
    const to = new THREE.Vector3(arriveX, 12, arriveY);
    stretchBolt(streak, from, to, true);
    parent.add(streak);
    liveBursts.push({ group: streak, kind: "chain-arc", life: 0.28, age: 0, event });
  }
  const arrive = takeBurst("veil-arrive", ["VeilArriveRing", "VeilArriveWisps"]);
  if (arrive) {
    arrive.position.set(arriveX, 0, arriveY);
    const radius = Number(event.radius) > 0 ? Number(event.radius) : VEIL_SMOKE_RADIUS;
    arrive.scale.setScalar(radius / VEIL_SMOKE_RADIUS);
    parent.add(arrive);
    liveBursts.push({ group: arrive, kind: "veil-arrive", life: 0.58, age: 0, event });
  }
}

function beamEnd(event, actor) {
  if (event.x2 != null && event.y2 != null) {
    return new THREE.Vector3(Number(event.x2) || 0, 16, Number(event.y2) || 0);
  }
  const angle = Number(event.angle) || 0;
  const reach = BEAM_LINE;
  const origin = actor ? actor.position : null;
  const x = origin ? origin.x : Number(event.x) || 0;
  const z = origin ? origin.z : Number(event.y) || 0;
  return new THREE.Vector3(x + Math.cos(angle) * reach, 16, z + Math.sin(angle) * reach);
}

function retireBeam(beam) {
  if (!beam) return;
  for (const key of ["muzzle", "core", "flame", "scorch"]) {
    const group = beam[key];
    if (!group) continue;
    group.visible = false;
    if (group.parent) group.parent.remove(group);
    const pool = burstPool.get(group.userData.poolKey) || [];
    burstPool.set(group.userData.poolKey, pool);
    pool.push(group);
  }
}

function startBeam(event, parent, actorById) {
  const casterId = casterOf(event);
  const tick = event.x2 != null;
  let beam = liveBeams.find((row) => row.casterId === casterId);
  const actor = actorById && casterId != null ? actorById(casterId) : null;
  const tip = wandTip(actor) || new THREE.Vector3(Number(event.x) || 0, 22, Number(event.y) || 0);
  const to = beamEnd(event, actor);
  if (!beam) {
    if (liveBeams.length >= BEAM_CAP) retireBeam(liveBeams.shift());
    const muzzle = takeBurst("beam-muzzle", ["BeamMuzzleFlare"]);
    const core = takeBurst("beam-core", ["BeamCore"]);
    const flame = takeBurst("beam-flame", ["BeamOuterFlame"]);
    const scorch = takeBurst("beam-scorch", ["BeamScorchDecal"]);
    if (muzzle) parent.add(muzzle);
    if (core) parent.add(core);
    if (flame) parent.add(flame);
    if (scorch) parent.add(scorch);
    beam = { casterId, muzzle, core, flame, scorch, age: 0, life: BEAM_LIFE, event, tip, to, parent };
    liveBeams.push(beam);
  } else if (tick) {
    beam.life = Math.max(beam.life, beam.age + 0.28);
    beam.event = event;
  }
  beam.tip = tip;
  beam.to = to;
  if (beam.muzzle) {
    beam.muzzle.position.copy(tip);
    const dir = _dir.set(to.x - tip.x, to.y - tip.y, to.z - tip.z);
    if (dir.lengthSq() > 1) {
      dir.normalize();
      beam.muzzle.quaternion.setFromUnitVectors(Z_AXIS, dir);
    }
    beam.muzzle.scale.set(1, 1, 1);
  }
  if (beam.core) stretchBolt(beam.core, tip, to, true);
  if (beam.flame) stretchBolt(beam.flame, tip, to, true);
  if (beam.scorch) {
    const groundFrom = new THREE.Vector3(tip.x, 0.2, tip.z);
    const groundTo = new THREE.Vector3(to.x, 0.2, to.z);
    stretchBolt(beam.scorch, groundFrom, groundTo, true);
  }
  if (tick || !beam.hitOnce) {
    const hit = takeBurst("beam-hit", ["BeamHitBurst", "BeamSparks"]);
    if (hit) {
      hit.position.set(to.x, 0, to.z);
      parent.add(hit);
      liveBursts.push({ group: hit, kind: "beam-hit", life: 0.32, age: 0, event });
    }
    beam.hitOnce = true;
  }
  return beam;
}

function stepBeam(beam, dt, actorById) {
  beam.age += dt;
  if (beam.age >= beam.life) return false;
  const actor = actorById && beam.casterId != null ? actorById(beam.casterId) : null;
  const tip = wandTip(actor) || beam.tip;
  const to = beam.to;
  const fade = beam.age > beam.life - 0.2 ? Math.max(0, (beam.life - beam.age) / 0.2) : 1;
  if (beam.muzzle) {
    beam.muzzle.position.copy(tip);
    fadeMeshes(beam.muzzle, fade);
  }
  if (beam.core) {
    stretchBolt(beam.core, tip, to, true);
    fadeMeshes(beam.core, fade);
  }
  if (beam.flame) {
    stretchBolt(beam.flame, tip, to, true);
    fadeMeshes(beam.flame, fade * 0.9);
  }
  if (beam.scorch) {
    stretchBolt(beam.scorch, new THREE.Vector3(tip.x, 0.2, tip.z), new THREE.Vector3(to.x, 0.2, to.z), true);
    fadeMeshes(beam.scorch, fade * 0.85);
  }
  return true;
}

function spawnChainArc(event, parent) {
  const spark = takeBurst("ricochet-spark", ["RicochetBounceSpark"]);
  if (spark) {
    spark.position.set(Number(event.x) || 0, 16, Number(event.y) || 0);
    parent.add(spark);
    liveBursts.push({ group: spark, kind: "spark", life: 0.26, age: 0, event });
  }
  const trail = takeBurst("ricochet-arc", ["RicochetArcTrail"]);
  if (!trail) return;
  const from = new THREE.Vector3(Number(event.x) || 0, 16, Number(event.y) || 0);
  const to = new THREE.Vector3(Number(event.x2) || 0, 16, Number(event.y2) || 0);
  stretchBolt(trail, from, to, true);
  parent.add(trail);
  liveBursts.push({ group: trail, kind: "chain-arc", life: 0.28, age: 0, event });
}

function stormKey(event) {
  return `${casterOf(event) || "?"}:${Math.round(Number(event.x) || 0)}:${Math.round(Number(event.y) || 0)}:${Math.round(Number(event.x2) || 0)}:${Math.round(Number(event.y2) || 0)}`;
}

function startStorm(event, parent, actorById) {
  const casterId = casterOf(event);
  const recent = liveStorms.find((row) => row.casterId === casterId && row.age < 0.2);
  if (!recent) {
    const actor = actorById && casterId != null ? actorById(casterId) : null;
    const charge = takeBurst("storm-charge", ["StormChargeCore", "StormChargeArcs"]);
    if (charge) {
      placeCast(charge, event, actor);
      parent.add(charge);
      liveBursts.push({
        group: charge,
        kind: "charge",
        life: STORM_CHARGE,
        age: 0,
        event,
      });
    }
  }
  const actor = actorById && casterId != null ? actorById(casterId) : null;
  const tip = wandTip(actor);
  const from = recent
    ? new THREE.Vector3(Number(event.x) || 0, 16, Number(event.y) || 0)
    : (tip ? tip.clone() : new THREE.Vector3(Number(event.x) || 0, 20, Number(event.y) || 0));
  const to = new THREE.Vector3(
    Number(event.x2 != null ? event.x2 : event.x) || 0,
    16,
    Number(event.y2 != null ? event.y2 : event.y) || 0,
  );
  const bolt = takeBurst("storm-bolt", ["StormBoltMain", "StormBoltFork"]);
  if (bolt) {
    stretchBolt(bolt, from, to, true);
    parent.add(bolt);
    liveBursts.push({ group: bolt, kind: "chain-arc", life: 0.3, age: 0, event });
  }
  const hit = takeBurst("storm-hit", ["StormHitBurst", "StormGroundRing"]);
  if (hit) {
    hit.position.set(to.x, 0, to.z);
    parent.add(hit);
    liveBursts.push({ group: hit, kind: "storm-hit", life: 0.42, age: 0, event });
  }
  liveStorms.push({ key: stormKey(event), casterId, age: 0 });
  if (liveStorms.length > STORM_CAP) liveStorms.shift();
}

export function tickSpellFx(dt, parent, actorById) {
  if (!parent) return;
  while (castQueue.length) {
    const event = castQueue.shift();
    const actor = actorById && casterOf(event) != null ? actorById(casterOf(event)) : null;
    const burst = spawnCast(event, parent, actor);
    if (burst) liveBursts.push(burst);
  }
  while (rainQueue.length) {
    startRain(rainQueue.shift(), parent);
  }
  while (poolQueue.length) {
    startPool(poolQueue.shift(), parent);
  }
  while (rimeQueue.length) {
    startRime(rimeQueue.shift(), parent, actorById);
  }
  while (chainQueue.length) {
    spawnChainArc(chainQueue.shift(), parent);
  }
  while (stormQueue.length) {
    startStorm(stormQueue.shift(), parent, actorById);
  }
  while (starQueue.length) {
    startStar(starQueue.shift(), parent, actorById);
  }
  while (veilQueue.length) {
    startVeil(veilQueue.shift(), parent);
  }
  while (beamQueue.length) {
    startBeam(beamQueue.shift(), parent, actorById);
  }
  while (impactQueue.length) {
    const event = impactQueue.shift();
    const burst = spawnImpact(event, parent);
    if (burst) liveBursts.push(burst);
  }
  for (let i = liveStorms.length - 1; i >= 0; i--) {
    liveStorms[i].age += dt;
    if (liveStorms[i].age > 1.2) liveStorms.splice(i, 1);
  }
  for (let i = liveRains.length - 1; i >= 0; i--) {
    const rain = liveRains[i];
    if (stepRain(rain, dt)) continue;
    liveRains.splice(i, 1);
    retireRain(rain);
  }
  for (let i = livePools.length - 1; i >= 0; i--) {
    const pool = livePools[i];
    if (stepPool(pool, dt)) continue;
    livePools.splice(i, 1);
    retirePool(pool);
  }
  for (let i = liveRimes.length - 1; i >= 0; i--) {
    const rime = liveRimes[i];
    if (stepRime(rime, dt, actorById)) continue;
    liveRimes.splice(i, 1);
    retireRime(rime);
  }
  for (let i = liveStars.length - 1; i >= 0; i--) {
    const star = liveStars[i];
    if (stepStar(star, dt)) continue;
    liveStars.splice(i, 1);
    retireStar(star);
  }
  for (let i = liveBeams.length - 1; i >= 0; i--) {
    const beam = liveBeams[i];
    if (stepBeam(beam, dt, actorById)) continue;
    liveBeams.splice(i, 1);
    retireBeam(beam);
  }
  for (let i = liveBursts.length - 1; i >= 0; i--) {
    const burst = liveBursts[i];
    if (stepBurst(burst, dt, actorById)) continue;
    liveBursts.splice(i, 1);
    if (burst.kind === "rain-launch") retireLaunch(burst);
    else retireBurst(burst, true);
  }
}

// Test hook. Drops pooled objects so one case does not leak into the next.
export function resetSpellFx() {
  for (const obj of liveShots.values()) freeShot(obj);
  liveShots.clear();
  for (const burst of liveBursts) {
    if (burst.kind === "rain-launch") retireLaunch(burst);
    else retireBurst(burst, true);
  }
  liveBursts.length = 0;
  for (const rain of liveRains) retireRain(rain);
  liveRains.length = 0;
  for (const pool of livePools) retirePool(pool);
  livePools.length = 0;
  for (const rime of liveRimes) retireRime(rime);
  liveRimes.length = 0;
  liveStorms.length = 0;
  for (const star of liveStars) retireStar(star);
  liveStars.length = 0;
  for (const beam of liveBeams) retireBeam(beam);
  liveBeams.length = 0;
  castQueue.length = 0;
  impactQueue.length = 0;
  rainQueue.length = 0;
  poolQueue.length = 0;
  rimeQueue.length = 0;
  chainQueue.length = 0;
  stormQueue.length = 0;
  starQueue.length = 0;
  veilQueue.length = 0;
  beamQueue.length = 0;
}
