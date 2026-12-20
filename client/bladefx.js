// Painted swings for the blade skills.
// A few pooled meshes share geometries. Nothing new is allocated per cast,
// and hidden slots keep their materials for the next swing.
// Dread Shout, Pyre Brand, and Judgment Leap reuse the same slots.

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

const AUTHORED = {
  ram_charge: 0xe0a050,
  rending_strike: 0xa82828,
  riposte: 0xd8c48a,
  dread_shout: 0xc8a060,
  pyre_brand: 0xff6a28,
  judgment_leap: 0xf0d080,
};

let parent = null;
let geos = null;
let textures = null;
let pool = [];
let built = false;
const dummy = new THREE.Object3D();
const colorScratch = new THREE.Color();

export function initBladeFx(group, opts = {}) {
  if (built && !opts.force) return;
  if (built && opts.force) {
    for (const slot of pool) slot.group.removeFromParent();
    pool = [];
    built = false;
  }
  parent = group || new THREE.Group();
  textures = opts.textures || loadFxTextures();
  geos = buildGeometries();
  pool = [];
  for (let i = 0; i < POOL; i++) pool.push(buildSlot());
  built = true;
}

export function clearBladeFx() {
  for (const slot of pool) hideSlot(slot);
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
    if (slot.spec.gemId === "ram_charge") {
      // The landing nova is authored at the server impact, even if the body
      // is still catching up to a short charge.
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
  for (const puff of slot.dust) puff.visible = false;
  for (const flame of slot.flames || []) flame.visible = false;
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
  slot.dustScale = 1;
  slot.flameCount = 0;
  if (slot.wave) slot.wave.visible = false;
  if (slot.waveB) slot.waveB.visible = false;
  if (slot.shock) slot.shock.visible = false;
  for (const flame of slot.flames || []) flame.visible = false;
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
  for (const mesh of [arc, arcB, ring, gust, crack, ground, sparks, bleed, parry, wave, waveB, shock]) {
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
    sparksUser: [],
    info: null,
    spec: null,
    dualArcs: false,
    dustScale: 1,
    flameCount: 0,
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
