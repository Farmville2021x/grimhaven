// Painted swings for Basic Swing, Heavy Cleave, and Whirling Reap.
// A few pooled meshes share geometries. Nothing new is allocated per cast,
// and hidden slots keep their materials for the next swing.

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
};

const STEEL = new THREE.Color(0xf0e2c8);
const STEEL_COOL = new THREE.Color(0xd5dde4);
const AMBER = new THREE.Color(0xff8a32);
const DUST = new THREE.Color(0x9a8b78);
const STONE = new THREE.Color(0xc4b6a2);
const RING_TINT = new THREE.Color(0xb7a48a);

let parent = null;
let geos = null;
let textures = null;
let pool = [];
let built = false;
const dummy = new THREE.Object3D();
const colorScratch = new THREE.Color();

export function initBladeFx(group, opts = {}) {
  if (built) return;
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
    if (actor) {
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
  slot.ring.visible = false;
  slot.crack.visible = false;
  slot.ground.visible = false;
  slot.sparks.visible = false;
  for (const puff of slot.dust) puff.visible = false;
}

function prepare(slot) {
  const gem = slot.spec.gemId;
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
  slot.sparks.visible = true;
  const dustCount = whirl ? 4 : cleave ? 2 : 0;
  slot.dust.forEach((puff, index) => {
    puff.visible = index < dustCount;
  });
  tintSlash(slot.arc.material, cleave ? 0xe7d3b4 : 0xf3e6d2);
  tintSlash(slot.ring.material, 0xf0e0c4);
  slot.dustCount = dustCount;
  slot.sparksUser = sparkSeeds(slot);
}

function pose(slot) {
  const age = slot.age;
  const info = slot.info;
  const gem = slot.spec.gemId;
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

function poseDust(slot, age, start, end, outward) {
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
    puff.position.set(Math.sin(ang) * reach, 3 + u * (outward ? 4 : 7), Math.cos(ang) * reach);
    const size = (outward ? 9 : 11) * (0.6 + u);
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

function showMesh(mesh, opacity) {
  const on = opacity > 0.03;
  mesh.visible = on;
  if (on) mesh.material.opacity = opacity;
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
  const ring = new THREE.Mesh(geos.ring, slashMaterial(textures.slash));
  ring.position.y = 13;
  const crack = new THREE.Mesh(geos.plane, decalMaterial(textures.crack, STONE));
  crack.rotation.x = -Math.PI / 2;
  crack.position.set(0, 0.2, 16);
  const ground = new THREE.Mesh(geos.plane, decalMaterial(textures.ring, RING_TINT));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.16;
  const sparks = new THREE.InstancedMesh(geos.spark, sparkMaterial(textures.spark), 8);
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
  for (const mesh of [arc, ring, crack, ground, sparks]) {
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 3;
    mesh.visible = false;
    group.add(mesh);
  }
  parent.add(group);
  return { on: false, age: 0, group, arc, ring, crack, ground, sparks, dust, sparksUser: [], info: null, spec: null };
}

function buildGeometries() {
  return {
    basic: horizontalArc(18, 7, 2.05, 14),
    cleave: verticalArc(26, 9, 12),
    ring: horizontalArc(17, 6.5, Math.PI * 2, 28, true),
    plane: new THREE.PlaneGeometry(1, 1),
    spark: sparkGeometry(),
  };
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
