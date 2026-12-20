// Painted swings for the blade skills.
// A few pooled meshes share geometries. Nothing new is allocated per cast,
// and hidden slots keep their materials for the next swing.
// Dread Shout, Pyre Brand, Judgment Leap, Shadow Step, Fan of Knives,
// Serrated Dance, Venom Edge, Razor Gale, Throat Cut, Tumble, and Thousand Cuts
// reuse the same slots.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { assetUrl } from "./asset-url.js";
import { bladeClipFor } from "./blade-skills.js";

const POOL = 6;
const TEX_URLS = {
  slash: "/textures/fx_slash_trail.png",
  spark: "/textures/fx_spark.png",
  dust: "/textures/fx_dust_puff.png",
  ring: "/textures/fx_ground_ring.png",
  crack: "/textures/fx_impact_crack.png",
  gust: "/textures/fx_charge_gust.png",
  bleed: "/textures/fx_bleed_splatter.png",
  parry: "/textures/fx_parry_flash.png",
  shout: "/textures/fx_shout_wave.png",
  flame: "/textures/fx_fire_flame.png",
  shock: "/textures/fx_leap_shockwave.png",
  mist: "/textures/fx_shadow_mist.png",
  dagger: "/textures/fx_thrown_dagger.png",
  poison: "/textures/fx_poison_drop.png",
  wind: "/textures/fx_wind_ribbon.png",
  flurry: "/textures/fx_flurry_slash.png",
};

const STEEL = new THREE.Color(0xf0e2c8);
const STEEL_COOL = new THREE.Color(0xd5dde4);
const AMBER = new THREE.Color(0xff8a32);
const DUST = new THREE.Color(0x9a8b78);
const STONE = new THREE.Color(0xc4b6a2);
const RING_TINT = new THREE.Color(0xb7a48a);
const CHARGE = new THREE.Color(0xe0a050);
const CRIMSON = new THREE.Color(0xa82828);
const GOLD = new THREE.Color(0xd8c48a);
const BRASS = new THREE.Color(0xc8a060);
const EMBER = new THREE.Color(0xff6a28);
const EMBER_HOT = new THREE.Color(0xffaa33);
const PALE = new THREE.Color(0xf0d080);
const SHADOW = new THREE.Color(0x8a9a88);
const KNIFE = new THREE.Color(0xc0c8b0);
const DANCE = new THREE.Color(0xb04040);
const GALE = new THREE.Color(0xd0d8e0);
const GALE_BRIGHT = new THREE.Color(0xeef3f6);
const CUT = new THREE.Color(0xe05050);
const TUMBLE_PALE = new THREE.Color(0xdce6cc);
const FLURRY = new THREE.Color(0xf0e0c0);
const FLURRY_STEEL = new THREE.Color(0xe8eef2);

const AUTHORED = {
  ram_charge: 0xe0a050,
  rending_strike: 0xa82828,
  riposte: 0xd8c48a,
  dread_shout: 0xc8a060,
  pyre_brand: 0xff6a28,
  judgment_leap: 0xf0d080,
  shadow_step: 0x8a9a88,
  fan_of_knives: 0xc0c8b0,
  serrated_dance: 0xb04040,
  venom_edge: 0x7dcc4a,
  razor_gale: 0xd0d8e0,
  throat_cut: 0xe05050,
  tumble: 0xb8c8a0,
  thousand_cuts: 0xf0e0c0,
};

const KNIFE_SHOTS = 16;
const Z_AXIS = new THREE.Vector3(0, 0, 1);

let parent = null;
let geos = null;
let textures = null;
let pool = [];
let knifeShots = [];
let liveKnives = new Map();
let built = false;
const dummy = new THREE.Object3D();
const colorScratch = new THREE.Color();

export function initBladeFx(group, opts = {}) {
  if (built && !opts.force) return;
  if (built && opts.force) {
    for (const slot of pool) slot.group.removeFromParent();
    for (const shot of knifeShots) shot.group.removeFromParent();
    pool = [];
    knifeShots = [];
    liveKnives = new Map();
    built = false;
  }
  parent = group || new THREE.Group();
  textures = opts.textures || loadFxTextures();
  geos = buildGeometries();
  pool = [];
  for (let i = 0; i < POOL; i++) pool.push(buildSlot());
  knifeShots = [];
  liveKnives = new Map();
  for (let i = 0; i < KNIFE_SHOTS; i++) knifeShots.push(buildKnifeShot());
  built = true;
}

export function clearBladeFx() {
  for (const slot of pool) hideSlot(slot);
  clearKnifeShots();
}

export function bladeFxActive() {
  return pool.filter((slot) => slot.on).length;
}

export function spawnBladeFx(spec) {
  if (!built || !spec) return null;
  const info = bladeClipFor(spec.gemId, spec.style);
  if (!info) return null;
  const slot = takeSlot();
  slot.on = true;
  slot.age = 0;
  slot.info = info;
  slot.spec = spec;
  slot.group.visible = true;
  slot.group.position.set(spec.x || 0, 0, spec.y || 0);
  slot.group.rotation.y = Math.PI / 2 - (spec.angle || 0);
  prepare(slot);
  pose(slot);
  return slot;
}

export function updateBladeFx(dt, actorOf) {
  if (!built) return;
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
  for (const slot of pool) {
    if (!slot.on) continue;
    slot.age += step;
    const actor = slot.spec.id && actorOf ? actorOf(slot.spec.id) : null;
    if (slot.spec.gemId === "ram_charge" || slot.spec.gemId === "shadow_step") {
      // Ram Charge stays on the server impact. Shadow Step stays on the
      // arrival so the departure smoke does not slide with the body.
      slot.group.position.x = slot.spec.x || 0;
      slot.group.position.z = slot.spec.y || 0;
      if (actor) slot.group.rotation.y = actor.rotation.y;
    } else if (actor) {
      slot.group.position.x = actor.position.x;
      slot.group.position.z = actor.position.z;
      slot.group.rotation.y = actor.rotation.y;
    }
    pose(slot);
    if (slot.age > slot.info.duration + 0.45) hideSlot(slot);
  }
}

function takeSlot() {
  const free = pool.find((slot) => !slot.on);
  if (free) return free;
  let oldest = pool[0];
  for (const slot of pool) if (slot.age > oldest.age) oldest = slot;
  hideSlot(oldest);
  return oldest;
}

function hideSlot(slot) {
  if (!slot) return;
  slot.on = false;
  slot.group.visible = false;
  slot.arc.visible = false;
  if (slot.arcB) slot.arcB.visible = false;
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.ground.visible = false;
  slot.sparks.visible = false;
  if (slot.gust) slot.gust.visible = false;
  if (slot.bleed) slot.bleed.visible = false;
  if (slot.parry) slot.parry.visible = false;
  if (slot.wave) slot.wave.visible = false;
  if (slot.waveB) slot.waveB.visible = false;
  if (slot.shock) slot.shock.visible = false;
  if (slot.ringB) slot.ringB.visible = false;
  if (slot.groundB) slot.groundB.visible = false;
  for (const puff of slot.dust) puff.visible = false;
  for (const flame of slot.flames || []) flame.visible = false;
  for (const puff of slot.mist || []) puff.visible = false;
  for (const knife of slot.knives || []) knife.visible = false;
  for (const streak of slot.streaks || []) streak.visible = false;
  for (const ribbon of slot.ribbons || []) ribbon.visible = false;
}

function prepare(slot) {
  const gem = slot.spec.gemId;
  resetExtras(slot);
  if (gem === "ram_charge") return prepareRam(slot);
  if (gem === "rending_strike") return prepareRend(slot);
  if (gem === "riposte") return prepareRiposte(slot);
  if (gem === "dread_shout") return prepareShout(slot);
  if (gem === "pyre_brand") return preparePyre(slot);
  if (gem === "judgment_leap") return prepareLeap(slot);
  if (gem === "shadow_step") return prepareStep(slot);
  if (gem === "fan_of_knives") return prepareKnives(slot);
  if (gem === "serrated_dance") return prepareDance(slot);
  if (gem === "venom_edge") return prepareVenom(slot);
  if (gem === "razor_gale") return prepareGale(slot);
  if (gem === "throat_cut") return prepareCut(slot);
  if (gem === "tumble") return prepareTumble(slot);
  if (gem === "thousand_cuts") return prepareFlurry(slot);
  const cleave = gem === "heavy_cleave";
  const whirl = gem === "whirling_reap";
  slot.arc.geometry = cleave ? geos.cleave : geos.basic;
  slot.arc.position.set(0, cleave ? 20 : 16, cleave ? 0 : 0);
  slot.arc.rotation.set(cleave ? 0 : -0.55, 0, 0);
  slot.arc.scale.set(1, 1, 1);
  slot.arc.visible = !whirl;
  slot.ring.visible = whirl;
  slot.ring.rotation.y = 0;
  slot.crack.visible = cleave;
  slot.ground.visible = whirl;
  slot.ground.position.set(0, 0.16, 0);
  slot.sparks.visible = true;
  const dustCount = whirl ? 4 : cleave ? 2 : 0;
  slot.dust.forEach((puff, index) => {
    puff.visible = index < dustCount;
  });
  tintSlash(slot.arc.material, cleave ? 0xe7d3b4 : 0xf3e6d2);
  tintSlash(slot.ring.material, 0xf0e0c4);
  slot.ground.material.color.copy(RING_TINT);
  slot.dustCount = dustCount;
  slot.sparksUser = sparkSeeds(slot);
}

function resetExtras(slot) {
  slot.dualArcs = false;
  slot.arcB.visible = false;
  slot.arcB.position.set(0, 16, 0);
  slot.arcB.rotation.set(0, 0, 0);
  slot.arcB.scale.set(1, 1, 1);
  slot.gust.visible = false;
  slot.gust.position.set(0, 0, 0);
  slot.gust.scale.set(1, 1, 1);
  slot.bleed.visible = false;
  slot.parry.visible = false;
  slot.ground.material.color.copy(RING_TINT);
  slot.ground.position.set(0, 0.16, 0);
  slot.crack.material.color.copy(STONE);
  slot.crack.position.set(0, 0.2, 16);
  slot.ring.scale.set(1, 1, 1);
  slot.ring.rotation.set(0, 0, 0);
  slot.ground.rotation.z = 0;
  slot.ground.scale.set(1, 1, 1);
  slot.dustScale = 1;
  slot.flameCount = 0;
  slot.knifeCount = 0;
  slot.depart = null;
  if (slot.wave) slot.wave.visible = false;
  if (slot.waveB) slot.waveB.visible = false;
  if (slot.shock) slot.shock.visible = false;
  if (slot.ringB) {
    slot.ringB.visible = false;
    slot.ringB.rotation.y = 0;
    slot.ringB.scale.set(1, 1, 1);
  }
  if (slot.groundB) {
    slot.groundB.visible = false;
    slot.groundB.position.set(0, 0.16, 0);
    slot.groundB.scale.set(1, 1, 1);
  }
  for (const flame of slot.flames || []) flame.visible = false;
  for (const puff of slot.mist || []) {
    puff.visible = false;
    puff.material.map = textures.mist || textures.dust;
    puff.material.blending = THREE.NormalBlending;
  }
  for (const knife of slot.knives || []) knife.visible = false;
  for (const streak of slot.streaks || []) {
    streak.visible = false;
    streak.material.map = textures.slash;
    streak.scale.set(1, 1, 1);
  }
  for (const ribbon of slot.ribbons || []) ribbon.visible = false;
  slot.arc.material.map = textures.slash;
  slot.arcB.material.map = textures.slash;
  slot.gust.material.map = textures.gust || textures.slash;
}

function prepareRam(slot) {
  const tint = castTint(slot, 0xe0a050);
  slot.arc.visible = false;
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.ground.visible = false;
  slot.ground.position.set(0, 0.16, 14);
  slot.sparks.visible = false;
  slot.gust.position.set(0, 0, 8);
  tintSlash(slot.gust.material, tint);
  slot.ground.material.color.setHex(tint);
  slot.dustCount = 4;
  slot.dust.forEach((puff) => {
    puff.material.color.copy(DUST);
  });
  slot.sparksUser = sparkSeeds(slot);
}

function prepareRend(slot) {
  const dual = slot.spec.style === "dual";
  const tint = castTint(slot, 0xa82828);
  slot.dualArcs = dual;
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.ground.visible = false;
  slot.sparks.visible = false;
  if (dual) {
    slot.arc.geometry = geos.basic;
    slot.arcB.geometry = geos.basic;
    slot.arc.position.set(-7, 16, 2);
    slot.arcB.position.set(7, 16, 2);
    slot.arc.rotation.set(-0.35, 0.45, 0.15);
    slot.arcB.rotation.set(-0.35, -0.45, -0.15);
  } else {
    slot.arc.geometry = geos.cleave;
    slot.arc.position.set(0, 18, 4);
    slot.arc.rotation.set(0.15, 0, 0);
    slot.arc.scale.set(1.05, 1.05, 1.05);
  }
  tintSlash(slot.arc.material, tint);
  tintSlash(slot.arcB.material, tint);
  slot.bleed.material.color.setHex(tint);
  slot.bleed.position.set(0, 14, 16);
  slot.dustCount = 0;
  slot.sparksUser = sparkSeeds(slot);
}

function prepareShout(slot) {
  const tint = castTint(slot, 0xc8a060);
  slot.arc.visible = false;
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.sparks.visible = false;
  slot.wave.position.set(0, 0.28, 0);
  slot.waveB.position.set(0, 0.42, 0);
  slot.wave.scale.set(1, 1, 1);
  slot.waveB.scale.set(1, 1, 1);
  tintSlash(slot.wave.material, tint);
  tintSlash(slot.waveB.material, tint);
  slot.ground.material.color.setHex(tint);
  slot.ground.position.set(0, 0.16, 0);
  slot.dustCount = 4;
  slot.dustScale = 1.15;
  slot.dust.forEach((puff) => {
    puff.material.color.copy(DUST);
  });
  slot.sparksUser = sparkSeeds(slot);
}

function preparePyre(slot) {
  const tint = castTint(slot, 0xff6a28);
  const hot = tint === 0xff6a28 ? 0xffaa33 : tint;
  slot.arc.geometry = geos.sweep;
  slot.arcB.geometry = geos.sweep;
  slot.arc.position.set(0, 16, 2);
  slot.arcB.position.set(0, 17, 3);
  slot.arc.rotation.set(-0.42, 0, 0);
  slot.arcB.rotation.set(-0.42, 0, 0);
  slot.arc.scale.set(1, 1, 1);
  slot.arcB.scale.set(0.78, 0.78, 0.78);
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.sparks.visible = false;
  tintSlash(slot.arc.material, tint);
  tintSlash(slot.arcB.material, hot);
  slot.ground.material.color.setHex(tint === 0xff6a28 ? 0xff3a1c : tint);
  slot.ground.position.set(0, 0.16, 6);
  slot.flameCount = slot.flames.length;
  slot.flames.forEach((flame) => {
    flame.material.color.setHex(hot);
  });
  slot.dustCount = 0;
  slot.sparksUser = sparkSeeds(slot);
}

function prepareLeap(slot) {
  const tint = castTint(slot, 0xf0d080);
  slot.arc.geometry = geos.cleave;
  slot.arc.position.set(0, 22, 6);
  slot.arc.rotation.set(-0.35, 0, 0);
  slot.arc.scale.set(1.05, 1.05, 1.05);
  slot.ring.visible = false;
  slot.sparks.visible = false;
  tintSlash(slot.arc.material, tint);
  tintSlash(slot.shock.material, tint);
  slot.shock.position.set(0, 0.34, 2);
  slot.shock.scale.set(1, 1, 1);
  slot.ground.material.color.setHex(tint);
  slot.ground.position.set(0, 0.16, 2);
  slot.crack.position.set(0, 0.22, 2);
  slot.crack.material.color.copy(STONE);
  slot.dustCount = 4;
  slot.dustScale = 1.55;
  slot.dust.forEach((puff) => {
    puff.material.color.copy(DUST);
  });
  slot.sparksUser = sparkSeeds(slot);
}

function localFromWorld(slot, x, y) {
  const dx = (x || 0) - (slot.spec.x || 0);
  const dz = (y || 0) - (slot.spec.y || 0);
  const yaw = slot.group.rotation.y || 0;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

function prepareStep(slot) {
  const tint = castTint(slot, 0x8a9a88);
  slot.dualArcs = true;
  slot.arc.geometry = geos.basic;
  slot.arcB.geometry = geos.basic;
  slot.arc.position.set(-6, 16, 4);
  slot.arcB.position.set(6, 16, 4);
  slot.arc.rotation.set(-0.4, 0.5, 0.12);
  slot.arcB.rotation.set(-0.4, -0.5, -0.12);
  slot.arc.scale.set(1, 1, 1);
  slot.arcB.scale.set(1, 1, 1);
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.sparks.visible = false;
  tintSlash(slot.arc.material, tint);
  tintSlash(slot.arcB.material, tint);
  slot.ground.material.color.setHex(tint);
  slot.ground.position.set(0, 0.16, 0);
  slot.groundB.material.color.setHex(tint);
  const origin = slot.spec.x2 != null && slot.spec.y2 != null
    ? localFromWorld(slot, slot.spec.x2, slot.spec.y2)
    : { x: 0, z: -10 };
  slot.depart = origin;
  slot.groundB.position.set(origin.x, 0.16, origin.z);
  (slot.mist || []).forEach((puff) => {
    puff.material.color.setHex(tint);
    puff.material.map = textures.mist || textures.dust;
  });
  slot.groundB.material.map = textures.ring;
  slot.dustCount = 0;
  slot.sparksUser = sparkSeeds(slot);
}

function prepareKnives(slot) {
  const tint = castTint(slot, 0xc0c8b0);
  slot.arc.visible = false;
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.ground.visible = false;
  slot.sparks.visible = false;
  slot.parry.material.color.setHex(tint);
  slot.parry.material.map = textures.spark;
  slot.parry.position.set(0, 16, 10);
  slot.arc.visible = false;
  slot.arcB.visible = false;
  const count = Math.max(1, Math.min(5, slot.spec.count || 5));
  slot.knifeCount = count;
  slot.knives.forEach((knife, index) => {
    knife.material.color.setHex(tint);
    knife.material.map = textures.dagger || textures.spark;
    knife.visible = false;
    const fan = count === 1 ? 0 : (index / (count - 1) - 0.5) * 0.55;
    knife.userData.fan = fan;
  });
  slot.streaks.forEach((streak) => {
    tintSlash(streak.material, tint === 0xc0c8b0 ? 0xe8eedc : tint);
  });
  slot.dustCount = 0;
  slot.sparksUser = sparkSeeds(slot);
}

function prepareDance(slot) {
  const dual = slot.spec.style === "dual";
  const tint = castTint(slot, 0xb04040);
  slot.dualArcs = dual;
  slot.arc.visible = false;
  slot.ring.geometry = geos.ring;
  slot.ring.position.set(0, 14, 0);
  slot.ring.rotation.set(0, 0, 0);
  slot.ring.scale.set(1.05, 1.05, 1.05);
  slot.ringB.geometry = geos.ring;
  slot.ringB.position.set(0, 17, 0);
  slot.ringB.rotation.set(0, 0.4, 0);
  slot.ringB.scale.set(0.82, 0.82, 0.82);
  slot.crack.visible = false;
  slot.sparks.visible = false;
  tintSlash(slot.ring.material, tint);
  tintSlash(slot.ringB.material, tint === 0xb04040 ? 0xd06060 : tint);
  slot.bleed.material.color.setHex(tint);
  slot.bleed.material.map = textures.bleed || textures.spark;
  slot.ground.material.color.setHex(tint);
  slot.ground.position.set(0, 0.16, 0);
  slot.dustCount = 0;
  slot.sparksUser = sparkSeeds(slot);
}

function prepareVenom(slot) {
  const tint = castTint(slot, 0x7dcc4a);
  slot.arc.visible = false;
  slot.arcB.visible = false;
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.sparks.visible = false;
  slot.ground.material.color.setHex(tint === 0x7dcc4a ? 0xb6e08a : tint);
  slot.ground.material.map = textures.ring;
  slot.ground.position.set(0, 0.16, 0);
  (slot.mist || []).forEach((puff) => {
    puff.material.color.setHex(tint);
    puff.material.map = textures.poison || textures.mist || textures.dust;
    puff.material.blending = THREE.NormalBlending;
  });
  slot.dustCount = 0;
  slot.sparksUser = sparkSeeds(slot);
}

function prepareGale(slot) {
  const tint = castTint(slot, 0xd0d8e0);
  slot.arc.visible = false;
  slot.ring.geometry = geos.ring;
  slot.ring.position.set(0, 14, 0);
  slot.ring.rotation.set(0, 0, 0);
  slot.ring.scale.set(1.08, 1.08, 1.08);
  slot.ringB.geometry = geos.ring;
  slot.ringB.position.set(0, 18, 0);
  slot.ringB.rotation.set(0, 0.5, 0);
  slot.ringB.scale.set(0.84, 0.84, 0.84);
  slot.crack.visible = false;
  slot.sparks.visible = false;
  tintSlash(slot.ring.material, tint);
  tintSlash(slot.ringB.material, tint === 0xd0d8e0 ? 0xeef3f6 : tint);
  slot.ground.material.color.setHex(tint);
  slot.ground.material.map = textures.ring;
  slot.ground.position.set(0, 0.16, 0);
  (slot.ribbons || []).forEach((ribbon) => {
    ribbon.material.color.setHex(tint);
    ribbon.material.map = textures.wind || textures.slash;
  });
  slot.dustCount = 0;
  slot.sparksUser = sparkSeeds(slot);
}

function prepareCut(slot) {
  const tint = castTint(slot, 0xe05050);
  slot.arc.geometry = geos.thrust;
  slot.arc.position.set(0, 17, 6);
  slot.arc.rotation.set(-0.28, 0, 0);
  slot.arc.scale.set(1.05, 1.05, 1.05);
  slot.arcB.visible = false;
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.ground.visible = false;
  slot.sparks.visible = false;
  tintSlash(slot.arc.material, tint);
  slot.parry.material.color.setHex(tint === 0xe05050 ? 0xff6a6a : tint);
  slot.parry.material.map = textures.spark;
  slot.parry.position.set(0, 18, 14);
  slot.bleed.material.color.setHex(tint);
  slot.bleed.material.map = textures.bleed || textures.spark;
  slot.bleed.position.set(0, 14, 16);
  slot.dustCount = 0;
  slot.sparksUser = sparkSeeds(slot);
}

function prepareTumble(slot) {
  const tint = castTint(slot, 0xb8c8a0);
  slot.arc.visible = false;
  slot.arcB.visible = false;
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.sparks.visible = false;
  slot.gust.position.set(0, 0, -6);
  tintSlash(slot.gust.material, tint);
  slot.gust.material.map = textures.gust || textures.slash;
  slot.ground.material.color.setHex(tint);
  slot.ground.material.map = textures.ring;
  slot.ground.position.set(0, 0.16, 0);
  const origin = slot.spec.x2 != null && slot.spec.y2 != null
    ? localFromWorld(slot, slot.spec.x2, slot.spec.y2)
    : { x: 0, z: 12 };
  slot.depart = origin;
  slot.groundB.material.color.setHex(tint);
  slot.groundB.material.map = textures.ring;
  slot.groundB.position.set(origin.x, 0.16, origin.z);
  (slot.mist || []).forEach((puff) => {
    puff.material.color.setHex(tint === 0xb8c8a0 ? TUMBLE_PALE.getHex() : tint);
    puff.material.map = textures.mist || textures.dust;
    puff.material.blending = THREE.AdditiveBlending;
  });
  (slot.ribbons || []).forEach((ribbon) => {
    ribbon.material.color.setHex(tint);
    ribbon.material.map = textures.wind || textures.slash;
  });
  slot.dustCount = 4;
  slot.dustScale = 0.92;
  slot.dust.forEach((puff) => {
    puff.material.color.copy(DUST);
    puff.material.map = textures.dust;
  });
  slot.sparksUser = sparkSeeds(slot);
}

function prepareFlurry(slot) {
  const tint = castTint(slot, 0xf0e0c0);
  const steel = tint === 0xf0e0c0 ? 0xe8eef2 : tint;
  slot.dualArcs = true;
  slot.arc.geometry = geos.basic;
  slot.arcB.geometry = geos.basic;
  slot.arc.position.set(-4, 16, 6);
  slot.arcB.position.set(5, 17, 5);
  slot.arc.rotation.set(-0.42, 0.55, 0.18);
  slot.arcB.rotation.set(-0.28, -0.62, -0.22);
  slot.arc.scale.set(1.08, 1.08, 1.08);
  slot.arcB.scale.set(0.96, 0.96, 0.96);
  slot.arc.material.map = textures.flurry || textures.slash;
  slot.arcB.material.map = textures.flurry || textures.slash;
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.sparks.visible = false;
  tintSlash(slot.arc.material, tint);
  tintSlash(slot.arcB.material, steel);
  (slot.streaks || []).forEach((streak, index) => {
    streak.material.map = textures.flurry || textures.slash;
    tintSlash(streak.material, index % 2 ? steel : tint);
    streak.scale.set(18, 8, 1);
  });
  slot.ground.material.color.setHex(tint);
  slot.ground.material.map = textures.ring;
  slot.ground.position.set(0, 0.16, 4);
  slot.dustCount = 2;
  slot.dustScale = 0.85;
  slot.dust.forEach((puff) => {
    puff.material.color.copy(DUST);
    puff.material.map = textures.dust;
  });
  slot.sparksUser = sparkSeeds(slot);
}

function prepareRiposte(slot) {
  const tint = castTint(slot, 0xd8c48a);
  slot.arc.geometry = geos.thrust;
  slot.arc.position.set(0, 16, 4);
  slot.arc.rotation.set(-0.35, 0, 0);
  slot.arc.scale.set(1, 1, 1);
  slot.arc.visible = false;
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.ground.visible = false;
  slot.ground.position.set(0, 0.16, 0);
  slot.sparks.visible = false;
  tintSlash(slot.arc.material, tint);
  slot.parry.material.color.setHex(tint);
  slot.parry.position.set(0, 18, 10);
  slot.ground.material.color.setHex(tint);
  slot.dustCount = 0;
  slot.sparksUser = sparkSeeds(slot);
}

// The gem's own color keeps the painted palette. A different color is a support tint.
function castTint(slot, fallback) {
  const raw = slot.spec && slot.spec.color;
  const base = AUTHORED[slot.spec && slot.spec.gemId];
  if (typeof raw === "string" && raw && base != null) {
    colorScratch.set(raw);
    if (colorScratch.getHex() !== base) return colorScratch.getHex();
  }
  return fallback;
}

function pose(slot) {
  const age = slot.age;
  const info = slot.info;
  const gem = slot.spec.gemId;
  if (gem === "ram_charge") return poseRam(slot, age, info);
  if (gem === "rending_strike") return poseRend(slot, age, info);
  if (gem === "riposte") return poseRiposte(slot, age, info);
  if (gem === "dread_shout") return poseShout(slot, age, info);
  if (gem === "pyre_brand") return posePyre(slot, age, info);
  if (gem === "judgment_leap") return poseLeap(slot, age, info);
  if (gem === "shadow_step") return poseStep(slot, age, info);
  if (gem === "fan_of_knives") return poseKnives(slot, age, info);
  if (gem === "serrated_dance") return poseDance(slot, age, info);
  if (gem === "venom_edge") return poseVenom(slot, age, info);
  if (gem === "razor_gale") return poseGale(slot, age, info);
  if (gem === "throat_cut") return poseCut(slot, age, info);
  if (gem === "tumble") return poseTumble(slot, age, info);
  if (gem === "thousand_cuts") return poseFlurry(slot, age, info);
  const [hit0, hit1] = info.hitWindow;
  if (gem === "whirling_reap") {
    const spin = pulse(age, hit0 - 0.02, hit1 + 0.14, 0.06, 0.12);
    showMesh(slot.ring, spin * 0.72);
    const span = Math.max(0.05, hit1 - hit0);
    slot.ring.rotation.y = ((age - hit0) / span) * Math.PI * 2;
    const ringU = Math.max(0, Math.min(1, (age - hit0) / (hit1 - hit0 + 0.2)));
    const ringSize = 16 + 8 * ringU;
    showMesh(slot.ground, pulse(age, hit0, hit1 + 0.32, 0.08, 0.18) * 0.55);
    slot.ground.scale.set(ringSize, ringSize, 1);
    poseDust(slot, age, hit0, hit1 + 0.28, true);
  } else if (gem === "heavy_cleave") {
    showMesh(slot.arc, pulse(age, hit0 - 0.06, info.impactTime + 0.18, 0.07, 0.1) * 0.85);
    const crack = pulse(age, info.impactTime - 0.02, info.impactTime + 0.62, 0.02, 0.22);
    showMesh(slot.crack, crack * 0.85);
    const punch = Math.max(0, Math.min(1, (age - info.impactTime) / 0.1));
    const crackSize = 15 * (0.72 + 0.33 * punch);
    slot.crack.scale.set(crackSize, crackSize, 1);
    poseDust(slot, age, info.impactTime, info.impactTime + 0.5, false);
  } else {
    showMesh(slot.arc, pulse(age, hit0 - 0.04, hit1 + 0.16, 0.04, 0.1) * 0.78);
  }
  poseSparks(slot, age);
}

function poseRam(slot, age, info) {
  const gust = pulse(age, 0.06, info.impactTime + 0.22, 0.08, 0.12);
  showMesh(slot.gust, gust * 0.72);
  const stretch = 0.85 + Math.min(1, age / Math.max(0.2, info.impactTime)) * 0.45;
  slot.gust.scale.set(stretch, 0.9 + gust * 0.25, 1);
  const shock = pulse(age, info.impactTime - 0.02, info.impactTime + 0.48, 0.03, 0.16);
  showMesh(slot.ground, shock * 0.7);
  const grow = Math.max(0, Math.min(1, (age - (info.impactTime - 0.02)) / 0.22));
  const ringSize = 10 + 18 * grow;
  slot.ground.scale.set(ringSize, ringSize, 1);
  poseDust(slot, age, 0.12, info.impactTime + 0.4, false, true);
  poseSparks(slot, age);
}

function poseRend(slot, age, info) {
  const [hit0, hit1] = info.hitWindow;
  const arc = pulse(age, hit0 - 0.03, hit1 + 0.14, 0.04, 0.1);
  showMesh(slot.arc, arc * 0.9);
  if (slot.dualArcs) showMesh(slot.arcB, arc * 0.88);
  else slot.arcB.visible = false;
  const burst = pulse(age, info.impactTime - 0.02, info.impactTime + 0.32, 0.02, 0.14);
  showSprite(slot.bleed, burst * 0.9);
  const grow = Math.max(0, Math.min(1, (age - (info.impactTime - 0.02)) / 0.16));
  const size = 12 + 14 * grow;
  slot.bleed.scale.set(size, size, 1);
  poseSparks(slot, age);
}

function poseRiposte(slot, age, info) {
  const brace = pulse(age, 0.08, 0.68, 0.06, 0.1);
  showSprite(slot.parry, brace * 0.92);
  const glint = 14 + 10 * Math.min(1, Math.max(0, (age - 0.08) / 0.2));
  slot.parry.scale.set(glint, glint, 1);
  const ring = pulse(age, 0.06, 0.7, 0.08, 0.12);
  showMesh(slot.ground, ring * 0.62);
  slot.ground.scale.set(20, 20, 1);
  const slash = pulse(age, info.impactTime - 0.05, info.impactTime + 0.22, 0.04, 0.1);
  showMesh(slot.arc, slash * 0.86);
  poseSparks(slot, age);
}

function poseShout(slot, age, info) {
  const impact = info.impactTime;
  const wave = pulse(age, impact - 0.02, impact + 0.62, 0.04, 0.2);
  showMesh(slot.wave, wave * 0.78);
  const grow = Math.max(0, Math.min(1, (age - (impact - 0.02)) / 0.45));
  slot.wave.scale.set(10 + 34 * grow, 10 + 34 * grow, 1);
  const second = pulse(age, impact + 0.08, impact + 0.78, 0.05, 0.22);
  showMesh(slot.waveB, second * 0.55);
  const growB = Math.max(0, Math.min(1, (age - (impact + 0.08)) / 0.5));
  slot.waveB.scale.set(8 + 46 * growB, 8 + 46 * growB, 1);
  const ring = pulse(age, impact - 0.04, impact + 0.7, 0.06, 0.18);
  const throb = 0.72 + 0.28 * Math.sin(age * 18);
  showMesh(slot.ground, ring * 0.5 * throb);
  const ringSize = 18 + 6 * Math.sin(age * 14);
  slot.ground.scale.set(ringSize, ringSize, 1);
  poseDust(slot, age, impact - 0.02, impact + 0.45, true);
  poseSparks(slot, age);
}

function posePyre(slot, age, info) {
  const [hit0, hit1] = info.hitWindow;
  const arc = pulse(age, hit0 - 0.04, hit1 + 0.18, 0.05, 0.1);
  showMesh(slot.arc, arc * 0.92);
  showMesh(slot.arcB, arc * 0.62);
  const sweepU = Math.max(0, Math.min(1, (age - (hit0 - 0.04)) / Math.max(0.05, hit1 - hit0 + 0.14)));
  poseFlames(slot, age, hit0 - 0.02, hit1 + 0.32, sweepU);
  const ring = pulse(age, info.impactTime - 0.02, info.impactTime + 0.55, 0.03, 0.18);
  showMesh(slot.ground, ring * 0.72);
  const grow = Math.max(0, Math.min(1, (age - (info.impactTime - 0.02)) / 0.2));
  const ringSize = 12 + 16 * grow;
  slot.ground.scale.set(ringSize, ringSize, 1);
  poseSparks(slot, age);
}

function poseStep(slot, age, info) {
  const impact = info.impactTime;
  const depart = slot.spec.x2 != null && slot.spec.y2 != null
    ? localFromWorld(slot, slot.spec.x2, slot.spec.y2)
    : (slot.depart || { x: 0, z: -10 });
  slot.depart = depart;
  slot.groundB.position.set(depart.x, 0.16, depart.z);
  poseMist(slot, age, 0.02, 0.42, depart, 0, 2);
  poseMist(slot, age, impact - 0.04, impact + 0.55, { x: 0, z: 0 }, 2, 4);
  const leave = pulse(age, 0.02, 0.38, 0.04, 0.12);
  showMesh(slot.groundB, leave * 0.62);
  const leaveGrow = Math.max(0, Math.min(1, age / 0.18));
  slot.groundB.scale.set(10 + 14 * leaveGrow, 10 + 14 * leaveGrow, 1);
  const arrive = pulse(age, impact - 0.04, impact + 0.55, 0.04, 0.16);
  showMesh(slot.ground, arrive * 0.7);
  const arriveGrow = Math.max(0, Math.min(1, (age - (impact - 0.04)) / 0.2));
  slot.ground.scale.set(12 + 16 * arriveGrow, 12 + 16 * arriveGrow, 1);
  const [hit0, hit1] = info.hitWindow;
  const slash = pulse(age, hit0 - 0.03, hit1 + 0.12, 0.03, 0.08);
  showMesh(slot.arc, slash * 0.9);
  showMesh(slot.arcB, slash * 0.88);
  poseSparks(slot, age);
}

function poseKnives(slot, age, info) {
  const impact = info.impactTime;
  const glint = pulse(age, impact - 0.04, impact + 0.16, 0.02, 0.08);
  showSprite(slot.parry, glint * 0.95);
  const glintSize = 10 + 8 * Math.min(1, Math.max(0, (age - (impact - 0.04)) / 0.08));
  slot.parry.scale.set(glintSize, glintSize, 1);
  const count = slot.knifeCount || 5;
  const flight = Math.max(0, age - impact);
  const flying = age >= impact - 0.02 && age <= impact + 0.42;
  slot.knives.forEach((knife, index) => {
    if (index >= count || !flying) {
      knife.visible = false;
      if (slot.streaks[index]) slot.streaks[index].visible = false;
      return;
    }
    const fan = knife.userData.fan || 0;
    const reach = 8 + flight * 78;
    knife.position.set(Math.sin(fan) * reach, 14, Math.cos(fan) * reach);
    knife.material.rotation = -fan;
    const fade = pulse(age, impact - 0.02, impact + 0.42, 0.03, 0.12);
    knife.material.opacity = 0.92 * fade;
    knife.scale.set(11, 5.5, 1);
    knife.visible = knife.material.opacity > 0.03;
    const streak = slot.streaks[index];
    if (!streak) return;
    streak.position.set(Math.sin(fan) * (reach - 7), 13.4, Math.cos(fan) * (reach - 7));
    streak.rotation.set(-Math.PI / 2, 0, -fan);
    streak.scale.set(3.2, 12 + flight * 10, 1);
    showMesh(streak, fade * 0.55);
  });
  poseSparks(slot, age);
}

function poseDance(slot, age, info) {
  const [hit0, hit1] = info.hitWindow;
  const spin = pulse(age, hit0 - 0.02, hit1 + 0.16, 0.05, 0.12);
  showMesh(slot.ring, spin * 0.82);
  showMesh(slot.ringB, spin * 0.58);
  const span = Math.max(0.05, hit1 - hit0);
  slot.ring.rotation.y = ((age - hit0) / span) * Math.PI * 2;
  slot.ringB.rotation.y = -((age - hit0) / span) * Math.PI * 2.2;
  const burst = pulse(age, info.impactTime - 0.02, info.impactTime + 0.38, 0.02, 0.16);
  showSprite(slot.bleed, burst * 0.92);
  const grow = Math.max(0, Math.min(1, (age - (info.impactTime - 0.02)) / 0.18));
  const size = 14 + 18 * grow;
  slot.bleed.scale.set(size, size, 1);
  slot.bleed.position.set(0, 12, 0);
  const swirl = pulse(age, hit0, hit1 + 0.34, 0.06, 0.18);
  showMesh(slot.ground, swirl * 0.62);
  const ringU = Math.max(0, Math.min(1, (age - hit0) / (hit1 - hit0 + 0.22)));
  const ringSize = 16 + 10 * ringU;
  slot.ground.scale.set(ringSize, ringSize, 1);
  slot.ground.rotation.z = ((age - hit0) / span) * Math.PI * 2;
  poseSparks(slot, age);
}

function poseVenom(slot, age, info) {
  const impact = info.impactTime;
  posePoison(slot, age, impact - 0.08, impact + 0.48);
  const ring = pulse(age, impact - 0.06, impact + 0.62, 0.06, 0.18);
  const throb = 0.7 + 0.3 * Math.sin(age * 16);
  showMesh(slot.ground, ring * 0.58 * throb);
  const ringSize = 14 + 8 * Math.sin(age * 12);
  slot.ground.scale.set(ringSize, ringSize, 1);
}

function poseGale(slot, age, info) {
  const [hit0, hit1] = info.hitWindow;
  const galeEnd = Math.max(hit1 + 0.5, 1.15);
  const spin = pulse(age, hit0 - 0.02, galeEnd, 0.05, 0.14);
  showMesh(slot.ring, spin * 0.8);
  showMesh(slot.ringB, spin * 0.56);
  const span = Math.max(0.05, galeEnd - hit0);
  slot.ring.rotation.y = ((age - hit0) / span) * Math.PI * 4;
  slot.ringB.rotation.y = -((age - hit0) / span) * Math.PI * 4.4;
  poseRibbons(slot, age, hit0 - 0.04, galeEnd);
  const swirl = pulse(age, hit0, galeEnd, 0.06, 0.18);
  showMesh(slot.ground, swirl * 0.6);
  const ringU = Math.max(0, Math.min(1, (age - hit0) / (galeEnd - hit0)));
  const ringSize = 16 + 12 * ringU;
  slot.ground.scale.set(ringSize, ringSize, 1);
  slot.ground.rotation.z = ((age - hit0) / span) * Math.PI * 3;
  poseSparks(slot, age);
}

function poseCut(slot, age, info) {
  const [hit0, hit1] = info.hitWindow;
  const slash = pulse(age, hit0 - 0.03, hit1 + 0.12, 0.03, 0.08);
  showMesh(slot.arc, slash * 0.94);
  const flash = pulse(age, info.impactTime - 0.03, info.impactTime + 0.16, 0.02, 0.08);
  showSprite(slot.parry, flash * 0.96);
  const glint = 10 + 10 * Math.min(1, Math.max(0, (age - (info.impactTime - 0.03)) / 0.08));
  slot.parry.scale.set(glint, glint, 1);
  const burst = pulse(age, info.impactTime - 0.02, info.impactTime + 0.34, 0.02, 0.14);
  showSprite(slot.bleed, burst * 0.92);
  const grow = Math.max(0, Math.min(1, (age - (info.impactTime - 0.02)) / 0.16));
  const size = 12 + 16 * grow;
  slot.bleed.scale.set(size, size, 1);
  poseSparks(slot, age);
}

function posePoison(slot, age, start, end) {
  const life = Math.max(0.05, end - start);
  const u = (age - start) / life;
  const inside = age >= start && age <= end;
  (slot.mist || []).forEach((puff, index) => {
    if (!inside) {
      puff.visible = false;
      return;
    }
    const fade = Math.max(0, 1 - u) * (u < 0.12 ? u / 0.12 : 1);
    const side = index < 2 ? -1 : 1;
    const local = index % 2;
    const reach = 4 + u * (8 + local * 3);
    puff.position.set(side * (6 + local * 2) + side * u * 4, 12 + local * 3 + u * 7, 6 + reach * 0.35);
    const size = 9 * (0.65 + u * 0.9);
    puff.scale.set(size, size, 1);
    puff.material.opacity = 0.72 * fade;
    puff.visible = puff.material.opacity > 0.03;
  });
}

function poseRibbons(slot, age, start, end) {
  const life = Math.max(0.05, end - start);
  const u = (age - start) / life;
  const inside = age >= start && age <= end;
  (slot.ribbons || []).forEach((ribbon, index) => {
    if (!inside) {
      ribbon.visible = false;
      return;
    }
    const fade = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    const ang = u * Math.PI * 4 + index * (Math.PI / 2);
    const reach = 10 + (index % 2) * 4;
    ribbon.position.set(Math.sin(ang) * reach, 11 + (index % 2) * 4, Math.cos(ang) * reach);
    ribbon.material.rotation = -ang;
    const size = 14 + (index % 2) * 4;
    ribbon.scale.set(size * 1.4, size * 0.45, 1);
    ribbon.material.opacity = 0.7 * fade;
    ribbon.visible = ribbon.material.opacity > 0.03;
  });
}

function poseTumble(slot, age, info) {
  const [hit0, hit1] = info.hitWindow;
  poseTumbleShimmer(slot, age, 0.04, hit1 + 0.22);
  const gust = pulse(age, hit0 - 0.04, hit1 + 0.12, 0.05, 0.12);
  showMesh(slot.gust, gust * 0.62);
  const stretch = 0.8 + Math.min(1, age / Math.max(0.2, info.impactTime)) * 0.4;
  slot.gust.scale.set(stretch, 0.85 + gust * 0.2, 1);
  poseTumbleWind(slot, age, hit0 - 0.02, hit1 + 0.16);
  const land = pulse(age, info.impactTime - 0.04, info.impactTime + 0.42, 0.04, 0.16);
  showMesh(slot.ground, land * 0.52);
  const grow = Math.max(0, Math.min(1, (age - (info.impactTime - 0.04)) / 0.2));
  const ringSize = 12 + 14 * grow;
  slot.ground.scale.set(ringSize, ringSize, 1);
  if (slot.depart) {
    const leave = pulse(age, 0.02, 0.38, 0.04, 0.14);
    showMesh(slot.groundB, leave * 0.4);
    slot.groundB.scale.set(10 + 8 * Math.min(1, age / 0.2), 10 + 8 * Math.min(1, age / 0.2), 1);
  }
  poseDust(slot, age, 0.06, hit1 + 0.2, false, true);
}

function poseTumbleShimmer(slot, age, start, end) {
  const life = Math.max(0.05, end - start);
  const u = (age - start) / life;
  const inside = age >= start && age <= end;
  (slot.mist || []).forEach((puff, index) => {
    if (!inside) {
      puff.visible = false;
      return;
    }
    const fade = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    const side = index < 2 ? -1 : 1;
    const local = index % 2;
    puff.position.set(side * (5 + local * 2), 10 + local * 4 + u * 3, -2 + local * 2);
    const size = 11 * (0.7 + fade * 0.35);
    puff.scale.set(size, size, 1);
    puff.material.opacity = 0.42 * fade;
    puff.visible = puff.material.opacity > 0.03;
  });
}

function poseTumbleWind(slot, age, start, end) {
  const life = Math.max(0.05, end - start);
  const u = (age - start) / life;
  const inside = age >= start && age <= end;
  (slot.ribbons || []).forEach((ribbon, index) => {
    if (!inside) {
      ribbon.visible = false;
      return;
    }
    const fade = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    const back = -6 - index * 4 - u * 10;
    ribbon.position.set((index - 1.5) * 3.4, 9 + (index % 2) * 3, back);
    ribbon.material.rotation = 0.15 * (index - 1.5);
    ribbon.scale.set(16 + (index % 2) * 3, 5.5, 1);
    ribbon.material.opacity = 0.62 * fade;
    ribbon.visible = ribbon.material.opacity > 0.03;
  });
}

function poseFlurry(slot, age, info) {
  const ticks = 8;
  const interval = 0.12;
  const start = 0.05;
  const meshes = [slot.arc, slot.arcB, ...(slot.streaks || [])];
  meshes.forEach((mesh) => {
    mesh.visible = false;
  });
  for (let i = 0; i < ticks; i++) {
    const born = start + i * interval;
    const slash = pulse(age, born, born + 0.11, 0.02, 0.05);
    if (!(slash > 0.03)) continue;
    const mesh = meshes[i % meshes.length];
    const yaw = -0.7 + (i % 5) * 0.35;
    const pitch = -0.5 + (i % 3) * 0.22;
    mesh.rotation.set(pitch, yaw, (i % 2 ? -1 : 1) * 0.18);
    mesh.position.set((i % 2 ? 5 : -5), 15 + (i % 3), 6 + (i % 2));
    showMesh(mesh, slash * 0.9);
  }
  const ring = pulse(age, info.hitWindow[0], info.hitWindow[1] + 0.18, 0.05, 0.14);
  showMesh(slot.ground, ring * 0.42);
  const ringU = Math.max(0, Math.min(1, (age - info.hitWindow[0]) / Math.max(0.05, info.hitWindow[1] - info.hitWindow[0])));
  const ringSize = 12 + 10 * ringU;
  slot.ground.scale.set(ringSize, ringSize, 1);
  poseDust(slot, age, info.hitWindow[0], info.hitWindow[1] + 0.12, true);
  poseSparks(slot, age);
}

function poseMist(slot, age, start, end, origin, from, to) {
  const life = Math.max(0.05, end - start);
  const u = (age - start) / life;
  const inside = age >= start && age <= end;
  (slot.mist || []).forEach((puff, index) => {
    if (index < from || index >= to || !inside) {
      if (index >= from && index < to) puff.visible = false;
      return;
    }
    const fade = Math.max(0, 1 - u) * (u < 0.1 ? u / 0.1 : 1);
    const local = index - from;
    const ang = local * 1.7 + 0.4;
    const reach = 3 + u * 8;
    puff.position.set(origin.x + Math.sin(ang) * reach, 6 + u * 8, origin.z + Math.cos(ang) * reach);
    const size = 12 * (0.7 + u * 0.8);
    puff.scale.set(size, size, 1);
    puff.material.opacity = 0.55 * fade;
    puff.visible = puff.material.opacity > 0.03;
  });
}

function poseLeap(slot, age, info) {
  const impact = info.impactTime;
  const slash = pulse(age, impact - 0.12, impact + 0.18, 0.05, 0.08);
  showMesh(slot.arc, slash * 0.92);
  const drop = Math.max(0, Math.min(1, (age - (impact - 0.12)) / 0.14));
  slot.arc.rotation.x = -0.55 + drop * 1.05;
  const shock = pulse(age, impact - 0.02, impact + 0.48, 0.03, 0.16);
  showMesh(slot.shock, shock * 0.88);
  const grow = Math.max(0, Math.min(1, (age - (impact - 0.02)) / 0.22));
  const shockSize = 14 + 34 * grow;
  slot.shock.scale.set(shockSize, shockSize, 1);
  showMesh(slot.ground, shock * 0.66);
  slot.ground.scale.set(12 + 24 * grow, 12 + 24 * grow, 1);
  const crack = pulse(age, impact, impact + 0.9, 0.02, 0.3);
  showMesh(slot.crack, crack * 0.9);
  const punch = Math.max(0, Math.min(1, (age - impact) / 0.08));
  const crackSize = 18 * (0.68 + 0.42 * punch);
  slot.crack.scale.set(crackSize, crackSize, 1);
  poseDust(slot, age, impact - 0.02, impact + 0.4, true);
  poseSparks(slot, age);
}

function poseFlames(slot, age, start, end, sweepU) {
  const life = Math.max(0.05, end - start);
  const u = (age - start) / life;
  const inside = age >= start && age <= end;
  const count = slot.flameCount || 0;
  (slot.flames || []).forEach((flame, index) => {
    if (index >= count || !inside) {
      flame.visible = false;
      return;
    }
    const along = (index + 0.5) / count;
    if (sweepU < along * 0.62) {
      flame.visible = false;
      return;
    }
    const local = Math.min(1, (sweepU - along * 0.62) / 0.38);
    const fade = Math.sin(Math.min(1, local) * Math.PI) * Math.max(0.25, 1 - u * 0.45);
    const ang = -1.2 + 2.4 * along;
    const reach = 12 + local * 8;
    flame.position.set(Math.sin(ang) * reach, 8 + local * 10 + (index % 2) * 2, Math.cos(ang) * reach);
    const size = 7 + local * 8;
    flame.scale.set(size * 0.62, size * 1.15, 1);
    flame.material.opacity = 0.88 * fade;
    flame.visible = flame.material.opacity > 0.03;
  });
}

function poseDust(slot, age, start, end, outward, trail) {
  const life = Math.max(0.05, end - start);
  const u = (age - start) / life;
  const count = slot.dustCount || 0;
  const inside = age >= start && age <= end;
  slot.dust.forEach((puff, index) => {
    if (index >= count || !inside) {
      puff.visible = false;
      return;
    }
    const fade = Math.max(0, 1 - u) * (u < 0.08 ? u / 0.08 : 1);
    const ang = outward ? (index / count) * Math.PI * 2 : index * 0.8 - 0.4;
    const reach = outward ? 6 + u * 12 : 14;
    if (trail) {
      const back = -4 - index * 3.2 - u * 14;
      puff.position.set((index - 1.5) * 3.2, 3 + (index % 2) * 2, back);
    } else {
      puff.position.set(Math.sin(ang) * reach, 3 + u * (outward ? 4 : 7), Math.cos(ang) * reach);
    }
    const size = (outward ? 9 : 11) * (0.6 + u) * (slot.dustScale || 1);
    puff.scale.set(size, size, 1);
    puff.material.opacity = 0.42 * fade;
    puff.visible = puff.material.opacity > 0.03;
  });
}

function poseSparks(slot, age) {
  const mesh = slot.sparks;
  const seeds = slot.sparksUser || [];
  let count = 0;
  for (const seed of seeds) {
    const t = age - seed.born;
    if (t < 0 || t > seed.life) continue;
    const u = t / seed.life;
    const fade = Math.sin(Math.min(1, u) * Math.PI);
    dummy.position.set(seed.x + seed.vx * t, seed.y + seed.vy * t, seed.z + seed.vz * t);
    dummy.scale.set(seed.len * (0.85 + u * 0.35), seed.wid, seed.wid);
    dummy.quaternion.setFromUnitVectors(UP_X, seed.dir);
    dummy.updateMatrix();
    mesh.setMatrixAt(count, dummy.matrix);
    colorScratch.copy(seed.color).multiplyScalar(0.35 + fade * 0.65);
    mesh.setColorAt(count, colorScratch);
    count += 1;
  }
  mesh.count = Math.max(count, 1);
  mesh.visible = count > 0;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

const UP_X = new THREE.Vector3(1, 0, 0);
const DIR = new THREE.Vector3();

function sparkSeeds(slot) {
  const gem = slot.spec.gemId;
  const info = slot.info;
  const fire = slot.spec.fx === "fire" || gem === "heavy_cleave";
  const seeds = [];
  if (gem === "whirling_reap") {
    const [hit0, hit1] = info.hitWindow;
    const n = 8;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const dir = DIR.clone().set(Math.sin(ang), 0.12, Math.cos(ang)).normalize();
      seeds.push({
        x: Math.sin(ang) * 8,
        y: 12,
        z: Math.cos(ang) * 8,
        vx: Math.sin(ang) * 18,
        vy: 4,
        vz: Math.cos(ang) * 18,
        born: hit0 + ((hit1 - hit0) * i) / n,
        life: 0.32,
        len: 5.5,
        wid: 1.15,
        color: i % 2 ? AMBER : STEEL,
        dir,
      });
    }
    return seeds;
  }
  if (gem === "heavy_cleave") {
    for (let i = 0; i < 8; i++) {
      const side = (i - 3.5) * 1.4;
      const dir = DIR.clone().set(side, 8, 5).normalize();
      seeds.push({
        x: side,
        y: 3,
        z: 16,
        vx: side * 6,
        vy: 12 + (i % 3) * 3,
        vz: 5 + (i % 2) * 3,
        born: info.impactTime,
        life: 0.3,
        len: i % 2 ? 6.2 : 4.4,
        wid: 1.2,
        color: i % 2 ? AMBER : STEEL_COOL,
        dir,
      });
    }
    return seeds;
  }
  if (gem === "ram_charge" || gem === "rending_strike" || gem === "riposte") return batch2Sparks(slot);
  if (gem === "dread_shout" || gem === "pyre_brand" || gem === "judgment_leap") return batch3Sparks(slot);
  if (gem === "shadow_step" || gem === "fan_of_knives" || gem === "serrated_dance") return batch4Sparks(slot);
  if (gem === "venom_edge" || gem === "razor_gale" || gem === "throat_cut") return batch5Sparks(slot);
  if (gem === "tumble" || gem === "thousand_cuts") return batch6Sparks(slot);
  for (let i = 0; i < 6; i++) {
    const a = -0.85 + (1.7 * i) / 5;
    const dir = DIR.clone().set(Math.sin(a), 0.25, Math.cos(a)).normalize();
    seeds.push({
      x: Math.sin(a) * 15,
      y: 16,
      z: Math.cos(a) * 15,
      vx: Math.sin(a) * 9,
      vy: 5,
      vz: Math.cos(a) * 7,
      born: info.impactTime,
      life: 0.24,
      len: 4.8,
      wid: 1.05,
      color: fire && i % 2 === 0 ? AMBER : STEEL,
      dir,
    });
  }
  return seeds;
}

function batch2Sparks(slot) {
  const gem = slot.spec.gemId;
  const info = slot.info;
  const tint = tintColor(slot);
  const seeds = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = gem === "ram_charge" ? -0.55 + (1.1 * i) / (n - 1) : gem === "riposte" ? -0.4 + (0.8 * i) / (n - 1) : -1.05 + (2.1 * i) / (n - 1);
    const dir = DIR.clone().set(Math.sin(a) * 0.45, gem === "rending_strike" ? 0.35 : 0.18, Math.cos(a)).normalize();
    const painted = gem === "ram_charge" ? (i % 2 ? CHARGE : AMBER) : gem === "riposte" ? (i % 2 ? GOLD : STEEL_COOL) : (i % 2 ? CRIMSON : STEEL);
    seeds.push({
      x: Math.sin(a) * (gem === "ram_charge" ? 6 : 12),
      y: gem === "ram_charge" ? 8 : 15,
      z: 8 + Math.cos(a) * (gem === "ram_charge" ? 10 : 8),
      vx: Math.sin(a) * 10,
      vy: 4 + (i % 3) * 2,
      vz: 8 + Math.cos(a) * 6,
      born: info.impactTime,
      life: gem === "riposte" ? 0.22 : 0.28,
      len: gem === "riposte" ? 4.2 : 5.2,
      wid: 1.05,
      color: tint || painted,
      dir,
    });
  }
  return seeds;
}

function batch3Sparks(slot) {
  const gem = slot.spec.gemId;
  const info = slot.info;
  const tint = tintColor(slot);
  const seeds = [];
  const n = gem === "dread_shout" ? 6 : 8;
  for (let i = 0; i < n; i++) {
    const a = gem === "pyre_brand" ? -1.15 + (2.3 * i) / (n - 1) : (i / n) * Math.PI * 2;
    const rise = gem === "pyre_brand" ? 16 + (i % 3) * 4 : gem === "judgment_leap" ? 8 + (i % 3) * 3 : 3 + (i % 2) * 2;
    const out = gem === "dread_shout" ? 7 : gem === "judgment_leap" ? 16 : 6;
    const dir = DIR.clone().set(Math.sin(a) * 0.35, gem === "pyre_brand" ? 0.9 : 0.45, Math.cos(a) * 0.35).normalize();
    const painted = gem === "pyre_brand" ? (i % 2 ? EMBER : EMBER_HOT) : gem === "judgment_leap" ? (i % 2 ? PALE : GOLD) : (i % 2 ? BRASS : GOLD);
    seeds.push({
      x: Math.sin(a) * (gem === "pyre_brand" ? 14 : 6),
      y: gem === "pyre_brand" ? 8 : gem === "judgment_leap" ? 6 : 10,
      z: Math.cos(a) * (gem === "pyre_brand" ? 12 : 6),
      vx: Math.sin(a) * out,
      vy: rise,
      vz: Math.cos(a) * out,
      born: info.impactTime + (gem === "dread_shout" ? (i % 3) * 0.03 : 0),
      life: gem === "dread_shout" ? 0.22 : 0.32,
      len: gem === "dread_shout" ? 3.2 : gem === "judgment_leap" ? 5.6 : 4.6,
      wid: gem === "dread_shout" ? 0.7 : 1.05,
      color: tint || painted,
      dir,
    });
  }
  return seeds;
}

function batch4Sparks(slot) {
  const gem = slot.spec.gemId;
  const info = slot.info;
  const tint = tintColor(slot);
  const seeds = [];
  const n = gem === "fan_of_knives" ? 6 : 8;
  for (let i = 0; i < n; i++) {
    const fan = gem === "fan_of_knives" ? -0.28 + (0.56 * i) / Math.max(1, n - 1) : (i / n) * Math.PI * 2;
    const dual = gem === "shadow_step" ? (i < n / 2 ? -0.35 : 0.35) : 0;
    const a = gem === "shadow_step" ? dual + ((i % 4) * 0.12 - 0.18) : fan;
    const out = gem === "serrated_dance" ? 18 : gem === "fan_of_knives" ? 14 : 10;
    const dir = DIR.clone().set(Math.sin(a) * 0.4, gem === "fan_of_knives" ? 0.2 : 0.28, Math.cos(a)).normalize();
    const painted = gem === "serrated_dance" ? (i % 2 ? DANCE : CRIMSON) : gem === "fan_of_knives" ? (i % 2 ? KNIFE : STEEL_COOL) : (i % 2 ? SHADOW : STEEL_COOL);
    seeds.push({
      x: Math.sin(a) * (gem === "serrated_dance" ? 8 : 6),
      y: gem === "fan_of_knives" ? 15 : 14,
      z: gem === "serrated_dance" ? Math.cos(a) * 8 : 8 + Math.cos(a) * 4,
      vx: Math.sin(a) * out,
      vy: gem === "serrated_dance" ? 5 + (i % 3) : 4 + (i % 2) * 2,
      vz: Math.cos(a) * out,
      born: info.impactTime + (gem === "serrated_dance" ? (i % 4) * 0.02 : 0),
      life: gem === "fan_of_knives" ? 0.18 : 0.26,
      len: gem === "fan_of_knives" ? 3.6 : 5.0,
      wid: 1.0,
      color: tint || painted,
      dir,
    });
  }
  return seeds;
}

function batch5Sparks(slot) {
  const gem = slot.spec.gemId;
  const info = slot.info;
  const tint = tintColor(slot);
  const seeds = [];
  if (gem === "venom_edge") return seeds;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const fan = gem === "throat_cut" ? -0.22 + (0.44 * i) / Math.max(1, n - 1) : (i / n) * Math.PI * 2;
    const out = gem === "razor_gale" ? 18 : 12;
    const dir = DIR.clone().set(Math.sin(fan) * 0.4, gem === "throat_cut" ? 0.22 : 0.3, Math.cos(fan)).normalize();
    const painted = gem === "throat_cut" ? (i % 2 ? CUT : CRIMSON) : (i % 2 ? GALE_BRIGHT : GALE);
    seeds.push({
      x: Math.sin(fan) * (gem === "razor_gale" ? 8 : 5),
      y: gem === "throat_cut" ? 16 : 14,
      z: gem === "razor_gale" ? Math.cos(fan) * 8 : 10 + Math.cos(fan) * 4,
      vx: Math.sin(fan) * out,
      vy: gem === "throat_cut" ? 6 + (i % 3) : 5 + (i % 2) * 2,
      vz: Math.cos(fan) * out,
      born: info.impactTime + (gem === "razor_gale" ? (i % 4) * 0.08 : 0),
      life: gem === "throat_cut" ? 0.2 : 0.28,
      len: gem === "throat_cut" ? 4.4 : 5.2,
      wid: 1.0,
      color: tint || painted,
      dir,
    });
  }
  return seeds;
}

function batch6Sparks(slot) {
  const gem = slot.spec.gemId;
  const tint = tintColor(slot);
  const seeds = [];
  if (gem === "tumble") return seeds;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const fan = -0.55 + (1.1 * i) / Math.max(1, n - 1);
    const dir = DIR.clone().set(Math.sin(fan) * 0.45, 0.22, Math.cos(fan)).normalize();
    const painted = i % 2 ? FLURRY_STEEL : FLURRY;
    seeds.push({
      x: Math.sin(fan) * 6,
      y: 15,
      z: 10 + Math.cos(fan) * 4,
      vx: Math.sin(fan) * 12,
      vy: 5 + (i % 3),
      vz: 8 + Math.cos(fan) * 5,
      born: 0.05 + i * 0.12,
      life: 0.16,
      len: 4.2,
      wid: 0.95,
      color: tint || painted,
      dir,
    });
  }
  return seeds;
}

function tintColor(slot) {
  const raw = slot.spec && slot.spec.color;
  const base = AUTHORED[slot.spec && slot.spec.gemId];
  if (typeof raw !== "string" || !raw || base == null) return null;
  const parsed = new THREE.Color(raw);
  if (parsed.getHex() === base) return null;
  return parsed;
}

function showMesh(mesh, opacity) {
  const on = opacity > 0.03;
  mesh.visible = on;
  if (on) mesh.material.opacity = opacity;
}

function showSprite(sprite, opacity) {
  const on = opacity > 0.03;
  sprite.visible = on;
  if (on) sprite.material.opacity = opacity;
}

function pulse(age, start, end, attack, release) {
  if (!(age >= start) || age > end) return 0;
  const inn = Math.min(1, (age - start) / Math.max(0.001, attack));
  const out = Math.min(1, (end - age) / Math.max(0.001, release));
  return Math.max(0, Math.min(inn, out));
}

function tintSlash(material, hex) {
  material.color.setHex(hex);
}

function buildSlot() {
  const group = new THREE.Group();
  group.visible = false;
  group.frustumCulled = false;
  const arc = new THREE.Mesh(geos.basic, slashMaterial(textures.slash));
  const arcB = new THREE.Mesh(geos.basic, slashMaterial(textures.slash));
  const ring = new THREE.Mesh(geos.ring, slashMaterial(textures.slash));
  const gust = new THREE.Mesh(geos.gust, slashMaterial(textures.gust || textures.slash));
  ring.position.y = 13;
  const crack = new THREE.Mesh(geos.plane, decalMaterial(textures.crack, STONE));
  crack.rotation.x = -Math.PI / 2;
  crack.position.set(0, 0.2, 16);
  const ground = new THREE.Mesh(geos.plane, decalMaterial(textures.ring, RING_TINT));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.16;
  const sparks = new THREE.InstancedMesh(geos.spark, sparkMaterial(textures.spark), 8);
  const bleed = new THREE.Sprite(spriteMaterial(textures.bleed || textures.spark, CRIMSON));
  const parry = new THREE.Sprite(spriteMaterial(textures.parry || textures.spark, GOLD));
  const wave = new THREE.Mesh(geos.plane, slashMaterial(textures.shout || textures.ring));
  const waveB = new THREE.Mesh(geos.plane, slashMaterial(textures.shout || textures.ring));
  const shock = new THREE.Mesh(geos.plane, slashMaterial(textures.shock || textures.ring));
  wave.rotation.x = -Math.PI / 2;
  waveB.rotation.x = -Math.PI / 2;
  shock.rotation.x = -Math.PI / 2;
  bleed.material.blending = THREE.NormalBlending;
  parry.material.blending = THREE.AdditiveBlending;
  sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sparks.count = 1;
  sparks.frustumCulled = false;
  const dust = [];
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Sprite(spriteMaterial(textures.dust, DUST));
    puff.visible = false;
    puff.frustumCulled = false;
    dust.push(puff);
    group.add(puff);
  }
  const flames = [];
  for (let i = 0; i < 4; i++) {
    const flame = new THREE.Sprite(spriteMaterial(textures.flame || textures.spark, EMBER_HOT));
    flame.material.blending = THREE.AdditiveBlending;
    flame.visible = false;
    flame.frustumCulled = false;
    flames.push(flame);
    group.add(flame);
  }
  const ringB = new THREE.Mesh(geos.ring, slashMaterial(textures.slash));
  const groundB = new THREE.Mesh(geos.plane, decalMaterial(textures.ring, RING_TINT));
  groundB.rotation.x = -Math.PI / 2;
  groundB.position.y = 0.16;
  const mist = [];
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Sprite(spriteMaterial(textures.mist || textures.dust, SHADOW));
    puff.material.blending = THREE.NormalBlending;
    puff.visible = false;
    puff.frustumCulled = false;
    mist.push(puff);
    group.add(puff);
  }
  const knives = [];
  const streaks = [];
  for (let i = 0; i < 5; i++) {
    const knife = new THREE.Sprite(spriteMaterial(textures.dagger || textures.spark, KNIFE));
    knife.material.blending = THREE.NormalBlending;
    knife.visible = false;
    knife.frustumCulled = false;
    knives.push(knife);
    group.add(knife);
    const streak = new THREE.Mesh(geos.plane, slashMaterial(textures.slash));
    streak.visible = false;
    streak.frustumCulled = false;
    streaks.push(streak);
    group.add(streak);
  }
  const ribbons = [];
  for (let i = 0; i < 4; i++) {
    const ribbon = new THREE.Sprite(spriteMaterial(textures.wind || textures.slash, GALE));
    ribbon.material.blending = THREE.AdditiveBlending;
    ribbon.visible = false;
    ribbon.frustumCulled = false;
    ribbons.push(ribbon);
    group.add(ribbon);
  }
  for (const mesh of [arc, arcB, ring, ringB, gust, crack, ground, groundB, sparks, bleed, parry, wave, waveB, shock]) {
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 3;
    mesh.visible = false;
    group.add(mesh);
  }
  parent.add(group);
  return {
    on: false,
    age: 0,
    group,
    arc,
    arcB,
    ring,
    gust,
    crack,
    ground,
    sparks,
    bleed,
    parry,
    wave,
    waveB,
    shock,
    dust,
    flames,
    ringB,
    groundB,
    mist,
    knives,
    streaks,
    ribbons,
    sparksUser: [],
    info: null,
    spec: null,
    dualArcs: false,
    dustScale: 1,
    flameCount: 0,
    knifeCount: 0,
    depart: null,
  };
}

function buildGeometries() {
  return {
    basic: horizontalArc(18, 7, 2.05, 14),
    cleave: verticalArc(26, 9, 12),
    sweep: horizontalArc(24, 10, 2.7, 18),
    thrust: horizontalArc(15, 4.5, 1.15, 12),
    ring: horizontalArc(17, 6.5, Math.PI * 2, 28, true),
    plane: new THREE.PlaneGeometry(1, 1),
    gust: gustGeometry(),
    spark: sparkGeometry(),
  };
}

function gustGeometry() {
  const positions = [];
  const uvs = [];
  const index = [];
  const push = (y, z0, z1, halfWidth, lift) => {
    const base = positions.length / 3;
    positions.push(-halfWidth, y, z0, halfWidth, y + lift, z0, -halfWidth, y + 1, z1, halfWidth, y + lift + 1, z1);
    uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  };
  push(7, -8, 24, 8, 0);
  push(3, -2, 28, 11, 7);
  return geoFrom(positions, uvs, index);
}

function horizontalArc(radius, width, arc, segments, full) {
  const positions = [];
  const uvs = [];
  const index = [];
  const inner = radius - width * 0.5;
  const outer = radius + width * 0.5;
  const start = full ? 0 : -arc / 2;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = start + arc * t;
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    positions.push(sin * inner, 0, cos * inner, sin * outer, 0, cos * outer);
    const u = full ? t * 2 : 1 - t;
    uvs.push(u, 0, u, 1);
  }
  for (let i = 0; i < segments; i++) {
    const o = i * 2;
    index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  }
  return geoFrom(positions, uvs, index);
}

function verticalArc(radius, width, segments) {
  const positions = [];
  const uvs = [];
  const index = [];
  const theta0 = 0.82;
  const theta1 = 2.42;
  const pushStrip = (tilt) => {
    const base = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const theta = theta0 + (theta1 - theta0) * t;
      const y = Math.cos(theta) * radius;
      const z = Math.sin(theta) * radius;
      const hx = Math.sin(tilt) * (width * 0.5);
      const hy = Math.cos(tilt) * (width * 0.5);
      positions.push(-hx, y - hy, z, hx, y + hy, z);
      const u = 1 - t;
      uvs.push(u, 0, u, 1);
    }
    for (let i = 0; i < segments; i++) {
      const o = base + i * 2;
      index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
  };
  pushStrip(0);
  pushStrip(0.85);
  return geoFrom(positions, uvs, index);
}

function geoFrom(positions, uvs, index) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function sparkGeometry() {
  const along = new THREE.PlaneGeometry(1, 0.32);
  along.translate(0.5, 0, 0);
  const flat = along.clone();
  flat.rotateX(Math.PI / 2);
  return mergeGeometries([along, flat]);
}

function slashMaterial(map) {
  return new THREE.MeshBasicMaterial({
    map,
    color: 0xf3e6d2,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

function decalMaterial(map, color) {
  return new THREE.MeshBasicMaterial({
    map,
    color,
    transparent: true,
    depthWrite: false,
    opacity: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
  });
}

function sparkMaterial(map) {
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

function spriteMaterial(map, color) {
  return new THREE.SpriteMaterial({
    map,
    color,
    transparent: true,
    depthWrite: false,
    opacity: 0,
    toneMapped: false,
  });
}

function isKnifeShot(pr) {
  return !!(pr && (pr.gemId === "fan_of_knives" || pr.fx === "knives"));
}

function buildKnifeShot() {
  const group = new THREE.Group();
  group.visible = false;
  group.frustumCulled = false;
  const blade = new THREE.Mesh(geos.plane, new THREE.MeshBasicMaterial({
    map: textures.dagger || textures.spark,
    color: 0xf4f0e4,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  }));
  blade.scale.set(12, 5.2, 1);
  const streak = new THREE.Mesh(geos.plane, slashMaterial(textures.slash));
  streak.scale.set(3.4, 14, 1);
  streak.position.z = -8;
  streak.material.opacity = 0.55;
  for (const mesh of [blade, streak]) {
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 3;
    group.add(mesh);
  }
  parent.add(group);
  return { on: false, group, blade, streak, id: null };
}

function takeKnifeShot() {
  const free = knifeShots.find((shot) => !shot.on);
  if (free) return free;
  const oldest = knifeShots[0];
  hideKnifeShot(oldest);
  return oldest;
}

function hideKnifeShot(shot) {
  if (!shot) return;
  if (shot.id != null) liveKnives.delete(shot.id);
  shot.on = false;
  shot.id = null;
  shot.group.visible = false;
}

function clearKnifeShots() {
  for (const shot of knifeShots) hideKnifeShot(shot);
  liveKnives.clear();
}

export function knifeShotCount() {
  return knifeShots.filter((shot) => shot.on).length;
}

export function syncKnifeShots(projectiles, now) {
  const handled = new Set();
  if (!built) return handled;
  const seen = new Set();
  const stamp = Number.isFinite(now) ? now : 0;
  for (const pr of projectiles || []) {
    if (!isKnifeShot(pr) || pr.id == null || seen.has(pr.id)) continue;
    let shot = liveKnives.get(pr.id);
    if (!shot) {
      shot = takeKnifeShot();
      shot.on = true;
      shot.id = pr.id;
      shot.group.visible = true;
      liveKnives.set(pr.id, shot);
    }
    seen.add(pr.id);
    handled.add(pr.id);
    const lead = Math.min(0.05, Math.max(0, (stamp - (pr.at || stamp)) / 1000));
    const x = (pr.x || 0) + (pr.vx || 0) * lead;
    const z = (pr.y || 0) + (pr.vy || 0) * lead;
    shot.group.position.set(x, 12, z);
    const dir = DIR.set(pr.vx || 0, 0, pr.vy || 0);
    if (dir.lengthSq() > 1) {
      dir.normalize();
      shot.group.quaternion.setFromUnitVectors(Z_AXIS, dir);
    }
    const tint = pr.color ? new THREE.Color(pr.color) : KNIFE;
    shot.blade.material.color.copy(tint);
    shot.streak.material.color.copy(tint);
  }
  for (const shot of knifeShots) {
    if (!shot.on || seen.has(shot.id)) continue;
    hideKnifeShot(shot);
  }
  return handled;
}

function loadFxTextures() {
  const loader = new THREE.TextureLoader();
  const out = {};
  for (const [name, url] of Object.entries(TEX_URLS)) {
    const tex = loader.load(assetUrl(url));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = name === "slash" ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    out[name] = tex;
  }
  return out;
}
