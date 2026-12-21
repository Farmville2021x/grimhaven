// Spawn cracks, bone golem summoning circles, spinning bone shards, skeleton arrows,
// corpse bursts, impact puffs, Bone Cage, Soul Drain, Curse of Rot, and Grave Command.
// A few clones are reused. Nothing here changes damage or timing on the server.

import * as THREE from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { assetUrl } from "./asset-url.js";
import { BONE_CAGE_FX_URL, BONE_VOLLEY_URL, CHARNEL_FX_URL, CURSE_ROT_FX_URL, GOLEM_SPAWN_FX_URL, GRAVE_COMMAND_FX_URL, SKELETON_ARROW_URL, SOUL_DRAIN_FX_URL, SPAWN_FX_URL } from "./looks.js";
import {
  IMPACT_SHEET,
  SPAWN_BURST,
  applySheetFrame,
  remapCellToUnit,
  sheetFrame,
  windowFade,
  yawForVelocity,
} from "./necro-anim.js";

const NECRO = 0x7dffb5;
const BONE_LENGTH = 20;
const ARROW_LENGTH = 22;
// Bind-pose ring is about 2 units across. The Detonate clip opens to this radius.
const CHARNEL_AUTHORED_RADIUS = 2.35;
// Cage radius 1.2 m is 28 game units. Drain length 4.0 m uses that same scale.
export const CAGE_AUTHORED_RADIUS = 1.2;
export const CAGE_GAME_RADIUS = 28;
export const DRAIN_AUTHORED_LENGTH = 4;
export const DRAIN_CHANNEL = 1.2;
export const CAGE_GUARD = 5;
export const CURSE_AUTHORED_RADIUS = 1;
export const CURSE_GAME_RADIUS = 28;
export const CURSE_DOT = 6;
export const COMMAND_AUTHORED_RADIUS = 1;
export const COMMAND_GAME_RADIUS = 32;
export const COMMAND_BUFF = 8;
const UNIT = CAGE_GAME_RADIUS / CAGE_AUTHORED_RADIUS;
const POOL_SPAWN = 8;
const POOL_GOLEM_SPAWN = 4;
const POOL_BONE = 24;
const POOL_ARROW = 16;
const POOL_CHARNEL = 6;
const POOL_CAGE = 4;
const POOL_DRAIN = 4;
const POOL_CURSE = 8;
const POOL_COMMAND = 4;
const POOL_IMPACT = 16;
const Z_AXIS = new THREE.Vector3(0, 0, 1);

const TEX = {
  burst: "/textures/fx_spawn_burst_4x4.png",
  crack: "/textures/fx_spawn_crack.png",
  wisp: "/textures/fx_spawn_wisp.png",
  trail: "/textures/fx_bone_trail.webp",
  glow: "/textures/fx_necro_glow.webp",
  impact: "/textures/fx_bone_impact_4x4.webp",
  ring: "/textures/fx_detonation_ring.png",
  smoke: "/textures/fx_detonation_smoke.png",
  cageRing: "/textures/fx_bone_cage_ring.png",
  soulRibbon: "/textures/fx_soul_ribbon.png",
  soulOrb: "/textures/fx_soul_orb.png",
  soulVortex: "/textures/fx_soul_vortex.png",
  curseHex: "/textures/fx_curse_rot_hex.png",
  curseSkull: "/textures/fx_curse_skull.png",
  rotWisp: "/textures/fx_rot_wisp.png",
  commandRing: "/textures/fx_grave_command_ring.png",
  commandChevron: "/textures/fx_grave_chevron.png",
  golemRune: "/textures/fx_bone_golem_rune.png",
  golemVortex: "/textures/fx_bone_golem_vortex.png",
  golemShard: "/textures/fx_bone_golem_shard.png",
};

// First foe on the drain line, otherwise the beam endpoint.
export function drainAim(fromX, fromY, toX, toY, foes) {
  const dx = (Number(toX) || 0) - (Number(fromX) || 0);
  const dy = (Number(toY) || 0) - (Number(fromY) || 0);
  const reach = Math.hypot(dx, dy);
  if (!(reach > 1) || !foes) return { x: Number(toX) || 0, y: Number(toY) || 0, id: null };
  const ux = dx / reach;
  const uy = dy / reach;
  let best = null;
  let bestAlong = Infinity;
  const list = typeof foes.values === "function" ? foes.values() : foes;
  for (const foe of list || []) {
    if (!foe || foe.dead) continue;
    const ex = (foe.rx ?? foe.x) - fromX;
    const ey = (foe.ry ?? foe.y) - fromY;
    const along = ex * ux + ey * uy;
    const side = Math.abs(-ex * uy + ey * ux);
    if (along > 0 && along < reach && side < 18 + (foe.radius || 0) && along < bestAlong) {
      best = foe;
      bestAlong = along;
    }
  }
  if (!best) return { x: Number(toX) || 0, y: Number(toY) || 0, id: null };
  return { x: best.rx ?? best.x, y: best.ry ?? best.y, id: best.id ?? null };
}

export function casterPoint(view, id, fallbackX, fallbackZ) {
  if (view && id != null && id === view.selfId && view.ghost) {
    return { x: view.ghost.x, z: view.ghost.y };
  }
  const player = view && view.players && typeof view.players.get === "function" ? view.players.get(id) : null;
  if (player) return { x: player.rx ?? player.x, z: player.ry ?? player.y };
  return { x: fallbackX, z: fallbackZ };
}

export function targetPoint(view, id, fallbackX, fallbackZ) {
  const foe = view && id != null && view.enemies && typeof view.enemies.get === "function" ? view.enemies.get(id) : null;
  if (foe && !foe.dead) return { x: foe.rx ?? foe.x, z: foe.ry ?? foe.y, live: true };
  return { x: fallbackX, z: fallbackZ, live: false };
}

export function createNecroFx(parent) {
  const textures = {};
  const loader = new THREE.TextureLoader();
  for (const [name, url] of Object.entries(TEX)) {
    loader.load(assetUrl(url), (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      textures[name] = tex;
    });
  }

  const spawns = [];
  const golemSpawns = [];
  const bones = [];
  const arrows = [];
  const charnels = [];
  const cages = [];
  const drains = [];
  const curses = [];
  const commands = [];
  const impacts = [];
  const boneById = new Map();
  const arrowById = new Map();
  const cageByCaster = new Map();
  const drainByCaster = new Map();
  const curseByTarget = new Map();
  const commandByCaster = new Map();
  let spawnReady = null;
  let golemSpawnReady = null;
  let boneReady = null;
  let arrowReady = null;
  let charnelReady = null;
  let cageReady = null;
  let drainReady = null;
  let curseReady = null;
  let commandReady = null;

  function fxLabel(obj) {
    let current = obj;
    while (current) {
      const name = current.name || "";
      if (name.startsWith("Burst") || name.startsWith("Crack") || name.startsWith("Wisp")) return name;
      if (name === "Glow" || name === "Trail" || name.startsWith("BoneShard")) return name;
      if (name === "ArrowGlow" || name === "ArrowTrail" || name.startsWith("BoneArrow")) return name;
      if (name === "ShockwaveRing" || name === "CoreBurst" || name === "CenterGlow") return name;
      if (name.startsWith("Mist_") || name.startsWith("Splinter_")) return name;
      if (name === "CageRing" || name === "CageGlow" || name.startsWith("CageChains") || name.startsWith("Rib_")) return name;
      if (name.startsWith("Soul")) return name;
      if (name.startsWith("Curse")) return name;
      if (name.startsWith("Command")) return name;
      if (name === "RuneCircle" || name === "RunePulse" || name.startsWith("VortexRibbon") || name.startsWith("BoneShard")) return name;
      current = current.parent;
    }
    return "";
  }

  function tuneMaterial(mat) {
    if (!mat) return mat;
    const extra = mat.userData || {};
    if (extra.blending === "additive" || extra.depthWrite === false) {
      mat.transparent = true;
      mat.depthWrite = false;
    }
    if (extra.blending === "additive") mat.blending = THREE.AdditiveBlending;
    if (extra.fx) mat.side = THREE.DoubleSide;
    mat.needsUpdate = true;
    return mat;
  }

  function cloneGraphic(src, skinned) {
    const root = skinned ? cloneSkinned(src) : src.clone(true);
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.geometry) obj.geometry = obj.geometry.clone();
      if (obj.material) obj.material = tuneMaterial(obj.material.clone());
    });
    return root;
  }

  function playClip(root, clips, name, once) {
    const clip = (clips || []).find((row) => row.name === name);
    if (!clip) return null;
    const mixer = new THREE.AnimationMixer(root);
    const action = mixer.clipAction(clip);
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    action.clampWhenFinished = !!once;
    action.play();
    return { mixer, action };
  }

  function prepareSpawn(src) {
    if (spawnReady || !src) return;
    src.traverse((obj) => {
      if (!obj.isMesh || !fxLabel(obj).startsWith("Burst")) return;
      const uv = obj.geometry && obj.geometry.getAttribute("uv");
      if (uv) remapCellToUnit(uv);
    });
    spawnReady = src;
  }

  function prepareGolemSpawn(src) {
    if (golemSpawnReady || !src) return;
    golemSpawnReady = src;
  }

  function paintGolemSpawn(root) {
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const label = fxLabel(obj);
      if ((label === "RuneCircle" || label === "RunePulse") && textures.golemRune) obj.material.map = textures.golemRune;
      if (label.startsWith("VortexRibbon") && textures.golemVortex) obj.material.map = textures.golemVortex;
      if (label.startsWith("BoneShard") && textures.golemShard) obj.material.map = textures.golemShard;
      obj.material.needsUpdate = true;
    });
  }

  function fitLength(src, length) {
    src.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(src);
    const size = new THREE.Vector3();
    box.getSize(size);
    const span = Math.max(size.x, size.y, size.z, 0.001);
    return length / span;
  }

  function prepareBone(src) {
    if (boneReady || !src) return;
    boneReady = { src, scale: fitLength(src, BONE_LENGTH) };
  }

  function prepareArrow(src) {
    if (arrowReady || !src) return;
    arrowReady = { src, scale: fitLength(src, ARROW_LENGTH) };
  }

  function prepareCharnel(src) {
    if (charnelReady || !src) return;
    charnelReady = src;
  }

  function prepareCage(src) {
    if (cageReady || !src) return;
    cageReady = src;
  }

  function prepareDrain(src) {
    if (drainReady || !src) return;
    drainReady = src;
  }

  function prepareCurse(src) {
    if (curseReady || !src) return;
    curseReady = src;
  }

  function prepareCommand(src) {
    if (commandReady || !src) return;
    commandReady = src;
  }

  function paintCage(root) {
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const label = fxLabel(obj);
      if (label === "CageRing" && textures.cageRing) obj.material.map = textures.cageRing;
      if (label === "CageGlow" && textures.glow) obj.material.map = textures.glow;
      if (label === "CageChains_1" && textures.soulRibbon) obj.material.map = textures.soulRibbon;
      if (label === "CageChains_2" && textures.smoke) obj.material.map = textures.smoke;
      obj.material.needsUpdate = true;
    });
  }

  function paintDrain(root) {
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const label = fxLabel(obj);
      if ((label === "SoulRibbon_A" || label === "SoulRibbon_B") && textures.soulRibbon) obj.material.map = textures.soulRibbon;
      if ((label === "SoulAbsorb_Caster" || label.startsWith("SoulMote_")) && textures.soulOrb) obj.material.map = textures.soulOrb;
      if (label === "SoulVortex_Target" && textures.soulVortex) obj.material.map = textures.soulVortex;
      if (label === "SoulShadowWisp" && textures.smoke) obj.material.map = textures.smoke;
      obj.material.needsUpdate = true;
    });
  }

  function paintCurse(root) {
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const label = fxLabel(obj);
      if (label === "CurseHex" && textures.curseHex) obj.material.map = textures.curseHex;
      if (label === "CurseSigil" && textures.curseSkull) obj.material.map = textures.curseSkull;
      if (label === "CurseWisps" && textures.rotWisp) obj.material.map = textures.rotWisp;
      if (label === "CurseGlow" && textures.glow) obj.material.map = textures.glow;
      if (label === "CurseSpiral" && textures.soulRibbon) obj.material.map = textures.soulRibbon;
      obj.material.needsUpdate = true;
    });
  }

  function paintCommand(root) {
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const label = fxLabel(obj);
      if (label === "CommandRing" && textures.commandRing) obj.material.map = textures.commandRing;
      if (label === "CommandChevrons" && textures.commandChevron) obj.material.map = textures.commandChevron;
      if ((label === "CommandGlow" || label === "CommandWisps" || label === "CommandBurst") && textures.glow) obj.material.map = textures.glow;
      if (label === "CommandWave" && textures.soulRibbon) obj.material.map = textures.soulRibbon;
      obj.material.needsUpdate = true;
    });
  }

  function switchClip(item, name, once) {
    if (!item || !item.rig || !item.clips) return;
    const clip = item.clips.find((row) => row.name === name);
    if (!clip) return;
    const next = item.rig.mixer.clipAction(clip);
    if (item.rig.action && item.rig.action !== next) item.rig.action.fadeOut(0.08);
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = !!once;
    next.fadeIn(0.08);
    next.play();
    item.rig.action = next;
    item.clipName = name;
  }

  function makeSpawn(src) {
    prepareSpawn(src);
    const root = cloneGraphic(src);
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mat = obj.material;
      const label = fxLabel(obj);
      if (label.startsWith("Burst") && textures.burst) {
        mat.map = textures.burst.clone();
        mat.map.flipY = false;
        mat.map.colorSpace = THREE.SRGBColorSpace;
        applySheetFrame(mat.map, 0, SPAWN_BURST.cols, SPAWN_BURST.rows);
      } else if (label.startsWith("Crack") && textures.crack) {
        mat.map = textures.crack;
      } else if (label.startsWith("Wisp") && textures.wisp) {
        mat.map = textures.wisp;
      }
      mat.needsUpdate = true;
    });
    const rig = playClip(root, src.animations, "Spawn_FX", true);
    const group = new THREE.Group();
    group.add(root);
    group.visible = false;
    group.userData.fx = "spawn";
    parent.add(group);
    return { group, root, rig, age: 0 };
  }

  function makeGolemSpawn(src) {
    prepareGolemSpawn(src);
    const root = cloneGraphic(src);
    paintGolemSpawn(root);
    const rig = playClip(root, src.animations, "Spawn", true);
    const group = new THREE.Group();
    group.add(root);
    group.visible = false;
    group.userData.fx = "golem_spawn";
    parent.add(group);
    return { group, root, rig, age: 0 };
  }

  function paintShot(root, glowName, trailName, corePrefix) {
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const label = fxLabel(obj);
      if (label === trailName && textures.trail) obj.material.map = textures.trail;
      if (label === glowName && textures.glow) obj.material.map = textures.glow;
      if (label.startsWith(corePrefix) && !obj.material.map) obj.material.color.setHex(0xe4d8c4);
      obj.material.needsUpdate = true;
    });
  }

  function makeBone(src) {
    prepareBone(src);
    const root = cloneGraphic(src);
    root.scale.setScalar(boneReady.scale);
    paintShot(root, "Glow", "Trail", "BoneShard");
    const rig = playClip(root, src.animations, "Spin", false);
    const group = new THREE.Group();
    group.add(root);
    group.visible = false;
    parent.add(group);
    return { group, root, rig, yaw: 0, x: 0, z: 0 };
  }

  function makeArrow(src) {
    prepareArrow(src);
    const root = cloneGraphic(src);
    root.scale.setScalar(arrowReady.scale);
    paintShot(root, "ArrowGlow", "ArrowTrail", "BoneArrow");
    const rig = playClip(root, src.animations, "Spin", false);
    const group = new THREE.Group();
    group.add(root);
    group.visible = false;
    parent.add(group);
    return { group, root, rig, yaw: 0, x: 0, z: 0 };
  }

  function makeCharnel(src) {
    prepareCharnel(src);
    const root = cloneGraphic(src, true);
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const label = fxLabel(obj);
      if (label === "ShockwaveRing" && textures.ring) obj.material.map = textures.ring;
      if (label.startsWith("Mist_") && textures.smoke) obj.material.map = textures.smoke;
      if (label === "CenterGlow" && textures.glow) obj.material.map = textures.glow;
      obj.material.needsUpdate = true;
    });
    const rig = playClip(root, src.animations, "Detonate", true);
    const group = new THREE.Group();
    group.add(root);
    group.visible = false;
    group.userData.fx = "charnel";
    parent.add(group);
    return { group, root, rig, age: 0 };
  }

  function makeCage(src) {
    prepareCage(src);
    const root = cloneGraphic(src, true);
    paintCage(root);
    const rig = playClip(root, src.animations, "Erupt", true);
    const group = new THREE.Group();
    group.add(root);
    group.visible = false;
    group.userData.fx = "bone_cage";
    parent.add(group);
    return { group, root, rig, clips: src.animations || [], clipName: "Erupt", age: 0, hold: CAGE_GUARD, casterId: null, x: 0, z: 0 };
  }

  function makeDrain(src) {
    prepareDrain(src);
    const root = cloneGraphic(src, true);
    paintDrain(root);
    const rig = playClip(root, src.animations, "Drain", false);
    const group = new THREE.Group();
    group.add(root);
    group.visible = false;
    group.userData.fx = "soul_drain";
    parent.add(group);
    return {
      group,
      root,
      rig,
      clips: src.animations || [],
      clipName: "Drain",
      age: 0,
      left: DRAIN_CHANNEL,
      casterId: null,
      targetId: null,
      x: 0,
      z: 0,
      x2: 0,
      z2: 0,
      beamX: 0,
      beamZ: 0,
    };
  }

  function makeCurse(src) {
    prepareCurse(src);
    const root = cloneGraphic(src, true);
    paintCurse(root);
    const rig = playClip(root, src.animations, "Apply", true);
    const group = new THREE.Group();
    group.add(root);
    group.visible = false;
    group.userData.fx = "curse_of_rot";
    parent.add(group);
    return {
      group,
      root,
      rig,
      clips: src.animations || [],
      clipName: "Apply",
      age: 0,
      hold: CURSE_DOT,
      targetId: null,
      key: null,
      x: 0,
      z: 0,
      phase: "apply",
    };
  }

  function makeCommand(src) {
    prepareCommand(src);
    const root = cloneGraphic(src, true);
    paintCommand(root);
    const rig = playClip(root, src.animations, "Command", true);
    const group = new THREE.Group();
    group.add(root);
    group.visible = false;
    group.userData.fx = "grave_command";
    parent.add(group);
    return {
      group,
      root,
      rig,
      clips: src.animations || [],
      clipName: "Command",
      age: 0,
      hold: COMMAND_BUFF,
      casterId: null,
      x: 0,
      z: 0,
      phase: "command",
    };
  }

  function makeImpact() {
    const map = textures.impact ? textures.impact.clone() : null;
    if (map) {
      map.flipY = false;
      map.colorSpace = THREE.SRGBColorSpace;
      applySheetFrame(map, 0, IMPACT_SHEET.cols, IMPACT_SHEET.rows);
    }
    const mat = new THREE.SpriteMaterial({
      map,
      color: map ? 0xffffff : NECRO,
      transparent: true,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.setScalar(16);
    sprite.visible = false;
    parent.add(sprite);
    return { sprite, age: 0 };
  }

  function take(list, make) {
    for (const item of list) {
      if (!item.group && !item.sprite) continue;
      const node = item.group || item.sprite;
      if (!node.visible) return item;
    }
    if (!make) return null;
    const fresh = make();
    list.push(fresh);
    return fresh;
  }

  function burst(x, z, scale, template) {
    if (!template) return;
    prepareSpawn(template);
    let item = take(spawns, null);
    if (!item) {
      if (spawns.length >= POOL_SPAWN) item = spawns[0];
      else item = take(spawns, () => makeSpawn(template));
    }
    if (!item) return;
    if (textures.burst) {
      item.root.traverse((obj) => {
        if (obj.isMesh && fxLabel(obj).startsWith("Burst") && obj.material && textures.burst) {
          if (!obj.material.map || obj.material.map.image !== textures.burst.image) {
            obj.material.map = textures.burst.clone();
            obj.material.map.flipY = false;
            obj.material.map.colorSpace = THREE.SRGBColorSpace;
          }
        }
      });
    }
    const fit = Number.isFinite(scale) && scale > 0 ? scale : 22;
    item.root.scale.setScalar(fit);
    item.root.position.set(0, 0, 0);
    item.group.position.set(x, 0.2, z);
    item.group.visible = true;
    item.age = 0;
    if (item.rig) {
      item.rig.action.reset();
      item.rig.action.setLoop(THREE.LoopOnce, 1);
      item.rig.action.clampWhenFinished = true;
      item.rig.action.play();
    }
    spawns.splice(spawns.indexOf(item), 1);
    spawns.push(item);
  }

  function golemBurst(x, z, scale, template) {
    if (!template) return;
    prepareGolemSpawn(template);
    let item = take(golemSpawns, null);
    if (!item) {
      if (golemSpawns.length >= POOL_GOLEM_SPAWN) item = golemSpawns[0];
      else item = take(golemSpawns, () => makeGolemSpawn(template));
    }
    if (!item) return;
    paintGolemSpawn(item.root);
    const fit = Number.isFinite(scale) && scale > 0 ? scale : 22;
    item.root.scale.setScalar(fit);
    item.root.position.set(0, 0, 0);
    item.group.position.set(x, 0.2, z);
    item.group.visible = true;
    item.age = 0;
    if (item.rig) {
      item.rig.action.reset();
      item.rig.action.setLoop(THREE.LoopOnce, 1);
      item.rig.action.clampWhenFinished = true;
      item.rig.action.play();
    }
    golemSpawns.splice(golemSpawns.indexOf(item), 1);
    golemSpawns.push(item);
  }

  function detonate(x, z, radius, template) {
    if (!template || !Number.isFinite(x) || !Number.isFinite(z)) return;
    prepareCharnel(template);
    let item = take(charnels, null);
    if (!item) {
      if (charnels.length >= POOL_CHARNEL) item = charnels[0];
      else item = take(charnels, () => makeCharnel(template));
    }
    if (!item) return;
    if (textures.ring || textures.smoke || textures.glow) {
      item.root.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const label = fxLabel(obj);
        if (label === "ShockwaveRing" && textures.ring) obj.material.map = textures.ring;
        if (label.startsWith("Mist_") && textures.smoke) obj.material.map = textures.smoke;
        if (label === "CenterGlow" && textures.glow) obj.material.map = textures.glow;
        obj.material.needsUpdate = true;
      });
    }
    const reach = Number.isFinite(radius) && radius > 0 ? radius : 56;
    item.root.scale.setScalar(reach / CHARNEL_AUTHORED_RADIUS);
    item.root.position.set(0, 0, 0);
    item.group.position.set(x, 0.2, z);
    item.group.visible = true;
    item.age = 0;
    if (item.rig) {
      item.rig.action.reset();
      item.rig.action.setLoop(THREE.LoopOnce, 1);
      item.rig.action.clampWhenFinished = true;
      item.rig.action.play();
    }
    charnels.splice(charnels.indexOf(item), 1);
    charnels.push(item);
  }

  function stepSpawn(item, dt) {
    item.age += dt;
    if (item.rig) item.rig.mixer.update(dt);
    const time = item.rig ? item.rig.action.time : item.age;
    const frame = sheetFrame(time, SPAWN_BURST.start, SPAWN_BURST.end, SPAWN_BURST.frames);
    const clip = item.rig && item.rig.action.getClip();
    const extras = (clip && clip.userData) || {};
    item.root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const label = fxLabel(obj);
      if (label.startsWith("Burst")) {
        applySheetFrame(obj.material.map, frame, SPAWN_BURST.cols, SPAWN_BURST.rows);
        obj.material.opacity = 1;
      } else if (label.startsWith("Crack")) {
        obj.material.opacity = windowFade(time, extras.crackFadeOut || [0.72, 1]);
      } else if (label.startsWith("Wisp")) {
        obj.material.opacity = windowFade(time, extras.wispFadeOut || [0.69, 0.94]);
      }
    });
    const dur = clip && clip.duration ? clip.duration : 1.2;
    if (time >= dur - 0.001 || item.age > dur + 0.05) item.group.visible = false;
  }

  function stepGolemSpawn(item, dt) {
    item.age += dt;
    if (item.rig) item.rig.mixer.update(dt);
    const time = item.rig ? item.rig.action.time : item.age;
    const clip = item.rig && item.rig.action.getClip();
    const dur = clip && clip.duration ? clip.duration : 1.333;
    if (time >= dur - 0.001 || item.age > dur + 0.05) item.group.visible = false;
  }

  function stepCharnel(item, dt, camera) {
    item.age += dt;
    if (item.rig) item.rig.mixer.update(dt);
    const time = item.rig ? item.rig.action.time : item.age;
    const clip = item.rig && item.rig.action.getClip();
    const extras = (clip && clip.userData) || {};
    const fade = windowFade(time, extras.hitWindow ? [extras.hitWindow[1], clip.duration] : [0.55, 0.93]);
    item.root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const label = fxLabel(obj);
      if (label === "ShockwaveRing" || label.startsWith("Mist_") || label === "CenterGlow") {
        obj.material.transparent = true;
        obj.material.opacity = Math.max(0.15, fade);
      }
      if (camera && (label === "CenterGlow" || label.startsWith("Mist_"))) obj.lookAt(camera.position);
    });
    const dur = clip && clip.duration ? clip.duration : 0.933;
    if (time >= dur - 0.001 || item.age > dur + 0.05) item.group.visible = false;
  }

  function placeShot(item, pr, now) {
    const age = Math.min(0.05, Math.max(0, (now - (pr.at || now)) / 1000));
    const x = pr.x + (pr.vx || 0) * age;
    const z = pr.y + (pr.vy || 0) * age;
    item.group.position.set(x, 13, z);
    item.group.visible = true;
    item.x = x;
    item.z = z;
    const yaw = yawForVelocity(pr.vx || 0, pr.vy || 0);
    if (yaw != null) item.yaw = yaw;
    item.group.rotation.set(0, item.yaw, 0);
  }

  function syncShots(list, template, now, fxName, pool, byId, prepare, make, poolMax) {
    const seen = new Set();
    for (const pr of list || []) {
      if (!pr || pr.fx !== fxName || pr.id == null) continue;
      seen.add(pr.id);
      let item = byId.get(pr.id);
      if (!item) {
        if (!template) continue;
        prepare(template);
        const used = new Set(byId.values());
        item = pool.find((row) => !used.has(row)) || null;
        if (!item) {
          if (pool.length >= poolMax) {
            const oldId = byId.keys().next().value;
            item = byId.get(oldId);
            byId.delete(oldId);
            puff(item.x, item.z);
          } else {
            item = make(template);
            pool.push(item);
          }
        }
        if (!item) continue;
        if (item.rig) {
          item.rig.action.reset();
          item.rig.action.setLoop(THREE.LoopRepeat, Infinity);
          item.rig.action.play();
        }
        byId.set(pr.id, item);
      }
      placeShot(item, pr, now);
    }
    const gone = [];
    for (const [id, item] of byId) if (!seen.has(id)) gone.push([id, item]);
    for (const [id, item] of gone) {
      puff(item.x, item.z);
      item.group.visible = false;
      byId.delete(id);
    }
  }

  function syncBones(list, template, now) {
    syncShots(list, template, now, "bone", bones, boneById, prepareBone, makeBone, POOL_BONE);
  }

  function syncArrows(list, template, now) {
    syncShots(list, template, now, "arrow", arrows, arrowById, prepareArrow, makeArrow, POOL_ARROW);
  }

  function puff(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    let item = impacts.find((row) => !row.sprite.visible);
    if (!item) {
      if (impacts.length >= POOL_IMPACT) item = impacts[0];
      else {
        item = makeImpact();
        impacts.push(item);
      }
    }
    if (textures.impact && item.sprite.material.map !== textures.impact && (!item.sprite.material.map || item.sprite.material.map.image !== textures.impact.image)) {
      const map = textures.impact.clone();
      map.flipY = false;
      map.colorSpace = THREE.SRGBColorSpace;
      item.sprite.material.map = map;
      item.sprite.material.needsUpdate = true;
    }
    item.age = 0;
    item.sprite.position.set(x, 10, z);
    item.sprite.visible = true;
    item.sprite.material.opacity = 1;
    item.sprite.material.color.setHex(item.sprite.material.map ? 0xffffff : NECRO);
    applySheetFrame(item.sprite.material.map, 0, IMPACT_SHEET.cols, IMPACT_SHEET.rows);
    impacts.splice(impacts.indexOf(item), 1);
    impacts.push(item);
  }

  function stepImpact(item, dt) {
    item.age += dt;
    if (textures.impact && (!item.sprite.material.map || item.sprite.material.map.image !== textures.impact.image)) {
      const map = textures.impact.clone();
      map.flipY = false;
      map.colorSpace = THREE.SRGBColorSpace;
      item.sprite.material.map = map;
      item.sprite.material.color.setHex(0xffffff);
      item.sprite.material.needsUpdate = true;
    }
    const frame = sheetFrame(item.age, 0, IMPACT_SHEET.duration, IMPACT_SHEET.frames);
    applySheetFrame(item.sprite.material.map, frame, IMPACT_SHEET.cols, IMPACT_SHEET.rows);
    const fade = item.age > IMPACT_SHEET.duration * 0.6
      ? 1 - (item.age - IMPACT_SHEET.duration * 0.6) / (IMPACT_SHEET.duration * 0.4)
      : 1;
    item.sprite.material.opacity = Math.max(0, Math.min(1, fade));
    if (item.age >= IMPACT_SHEET.duration) item.sprite.visible = false;
  }

  function stepFlight(list, dt, camera, glowName) {
    for (const item of list) {
      if (!item.group.visible || !item.rig) continue;
      item.rig.mixer.update(dt);
      if (!camera) continue;
      const glow = item.root.getObjectByName(glowName);
      if (glow) glow.lookAt(camera.position);
    }
  }

  function placeCage(item, x, z, radius) {
    const reach = Number.isFinite(radius) && radius > 0 ? radius : CAGE_GAME_RADIUS;
    item.root.scale.setScalar(reach / CAGE_AUTHORED_RADIUS);
    item.root.position.set(0, 0, 0);
    item.group.position.set(x, 0.2, z);
    item.group.rotation.set(0, 0, 0);
    item.x = x;
    item.z = z;
  }

  function placeDrain(item, x, z, x2, z2) {
    const dx = x2 - x;
    const dz = z2 - z;
    const dist = Math.max(8, Math.hypot(dx, dz));
    item.group.position.set(x, 0, z);
    item.root.position.set(0, 0, 0);
    item.root.scale.set(UNIT, UNIT, dist / DRAIN_AUTHORED_LENGTH);
    if (dx * dx + dz * dz > 1) {
      item.group.quaternion.setFromUnitVectors(Z_AXIS, _drainDir.set(dx, 0, dz).normalize());
    }
    item.x = x;
    item.z = z;
    item.x2 = x2;
    item.z2 = z2;
  }

  function placeCurse(item, x, z, radius) {
    const reach = Number.isFinite(radius) && radius > 0 ? radius : CURSE_GAME_RADIUS;
    item.root.scale.setScalar(reach / CURSE_AUTHORED_RADIUS);
    item.root.position.set(0, 0, 0);
    item.group.position.set(x, 0.2, z);
    item.group.rotation.set(0, 0, 0);
    item.x = x;
    item.z = z;
  }

  function placeCommand(item, x, z, radius) {
    const reach = Number.isFinite(radius) && radius > 0 ? radius : COMMAND_GAME_RADIUS;
    item.root.scale.setScalar(reach / COMMAND_AUTHORED_RADIUS);
    item.root.position.set(0, 0, 0);
    item.group.position.set(x, 0.2, z);
    item.group.rotation.set(0, 0, 0);
    item.x = x;
    item.z = z;
  }

  function takePool(list, poolMax, make, template) {
    let item = take(list, null);
    if (!item) {
      if (list.length >= poolMax) item = list[0];
      else item = take(list, () => make(template));
    }
    return item;
  }

  function cage(spec, template) {
    if (!template || !spec || !Number.isFinite(spec.x) || !Number.isFinite(spec.z)) return;
    prepareCage(template);
    const casterId = spec.casterId != null ? spec.casterId : spec.id;
    let item = casterId != null ? cageByCaster.get(casterId) : null;
    if (!item) {
      item = takePool(cages, POOL_CAGE, makeCage, template);
      if (!item) return;
      if (item.casterId != null) cageByCaster.delete(item.casterId);
    }
    paintCage(item.root);
    item.casterId = casterId;
    item.hold = Number(spec.duration) > 0 ? Number(spec.duration) : CAGE_GUARD;
    item.age = 0;
    item.phase = "erupt";
    placeCage(item, spec.x, spec.z, spec.radius);
    item.group.visible = true;
    switchClip(item, "Erupt", true);
    if (casterId != null) cageByCaster.set(casterId, item);
    cages.splice(cages.indexOf(item), 1);
    cages.push(item);
  }

  function drain(spec, template) {
    if (!template || !spec || !Number.isFinite(spec.x) || !Number.isFinite(spec.z)) return;
    prepareDrain(template);
    const casterId = spec.casterId != null ? spec.casterId : spec.id;
    let item = casterId != null ? drainByCaster.get(casterId) : null;
    const fresh = !item;
    if (!item) {
      item = takePool(drains, POOL_DRAIN, makeDrain, template);
      if (!item) return;
      if (item.casterId != null) drainByCaster.delete(item.casterId);
    }
    paintDrain(item.root);
    item.casterId = casterId;
    item.targetId = spec.targetId ?? item.targetId ?? null;
    const channel = Number(spec.duration) > 0 ? Number(spec.duration) : DRAIN_CHANNEL;
    item.left = fresh ? channel : Math.max(item.left, 0.28);
    if (fresh) item.age = 0;
    const beamX = Number.isFinite(spec.x2) ? spec.x2 : spec.x + Math.cos(spec.angle || 0) * 200;
    const beamZ = Number.isFinite(spec.z2) ? spec.z2 : spec.z + Math.sin(spec.angle || 0) * 200;
    item.beamX = beamX;
    item.beamZ = beamZ;
    const aim = spec.foes ? drainAim(spec.x, spec.z, beamX, beamZ, spec.foes) : { x: beamX, y: beamZ, id: spec.targetId ?? null };
    item.targetId = aim.id ?? spec.targetId ?? item.targetId ?? null;
    placeDrain(item, spec.x, spec.z, aim.x, aim.y);
    item.group.visible = true;
    if (fresh && item.rig) {
      item.rig.action.reset();
      item.rig.action.setLoop(THREE.LoopRepeat, Infinity);
      item.rig.action.play();
    }
    if (casterId != null) drainByCaster.set(casterId, item);
    drains.splice(drains.indexOf(item), 1);
    drains.push(item);
  }

  function curseKey(spec) {
    if (spec.targetId != null) return `t:${spec.targetId}`;
    return `p:${Math.round(spec.x)}:${Math.round(spec.z)}`;
  }

  function curse(spec, template) {
    if (!template || !spec || !Number.isFinite(spec.x) || !Number.isFinite(spec.z)) return;
    prepareCurse(template);
    const key = curseKey(spec);
    let item = curseByTarget.get(key);
    if (!item) {
      item = takePool(curses, POOL_CURSE, makeCurse, template);
      if (!item) return;
      if (item.key) curseByTarget.delete(item.key);
    }
    paintCurse(item.root);
    item.key = key;
    item.targetId = spec.targetId ?? null;
    item.hold = Number(spec.duration) > 0 ? Number(spec.duration) : CURSE_DOT;
    item.age = 0;
    item.phase = "apply";
    placeCurse(item, spec.x, spec.z, spec.radius);
    item.group.visible = true;
    switchClip(item, "Apply", true);
    curseByTarget.set(key, item);
    curses.splice(curses.indexOf(item), 1);
    curses.push(item);
  }

  function command(spec, template) {
    if (!template || !spec || !Number.isFinite(spec.x) || !Number.isFinite(spec.z)) return;
    prepareCommand(template);
    const casterId = spec.casterId != null ? spec.casterId : spec.id;
    let item = casterId != null ? commandByCaster.get(casterId) : null;
    if (!item) {
      item = takePool(commands, POOL_COMMAND, makeCommand, template);
      if (!item) return;
      if (item.casterId != null) commandByCaster.delete(item.casterId);
    }
    paintCommand(item.root);
    item.casterId = casterId;
    item.hold = Number(spec.duration) > 0 ? Number(spec.duration) : COMMAND_BUFF;
    item.age = 0;
    item.phase = "command";
    placeCommand(item, spec.x, spec.z, spec.radius);
    item.group.visible = true;
    switchClip(item, "Command", true);
    if (casterId != null) commandByCaster.set(casterId, item);
    commands.splice(commands.indexOf(item), 1);
    commands.push(item);
  }

  function commanded(casterId) {
    if (casterId == null) return false;
    const item = commandByCaster.get(casterId);
    return !!(item && item.group.visible && item.phase !== "done");
  }

  function follow(view) {
    for (const item of cages) {
      if (!item.group.visible) continue;
      const at = casterPoint(view, item.casterId, item.x, item.z);
      item.group.position.x = at.x;
      item.group.position.z = at.z;
      item.x = at.x;
      item.z = at.z;
    }
    for (const item of drains) {
      if (!item.group.visible) continue;
      const at = casterPoint(view, item.casterId, item.x, item.z);
      let x2 = item.x2;
      let z2 = item.z2;
      const foe = item.targetId != null && view && view.enemies && view.enemies.get(item.targetId);
      if (foe && !foe.dead) {
        x2 = foe.rx ?? foe.x;
        z2 = foe.ry ?? foe.y;
      } else if (view) {
        const aim = drainAim(at.x, at.z, item.beamX ?? item.x2, item.beamZ ?? item.z2, view.enemies);
        x2 = aim.x;
        z2 = aim.y;
        item.targetId = aim.id;
      }
      placeDrain(item, at.x, at.z, x2, z2);
    }
    for (const item of curses) {
      if (!item.group.visible) continue;
      const at = targetPoint(view, item.targetId, item.x, item.z);
      item.group.position.x = at.x;
      item.group.position.z = at.z;
      item.x = at.x;
      item.z = at.z;
      if (item.targetId != null && !at.live && item.phase !== "fade") {
        item.phase = "fade";
        switchClip(item, "Fade", true);
        item.fadeAt = item.age;
      }
    }
    for (const item of commands) {
      if (!item.group.visible) continue;
      const at = casterPoint(view, item.casterId, item.x, item.z);
      item.group.position.x = at.x;
      item.group.position.z = at.z;
      item.x = at.x;
      item.z = at.z;
    }
  }

  function stepCage(item, dt) {
    item.age += dt;
    if (item.rig) item.rig.mixer.update(dt);
    const erupt = item.clips.find((clip) => clip.name === "Erupt");
    const crumble = item.clips.find((clip) => clip.name === "Crumble");
    const eruptDur = erupt && erupt.duration ? erupt.duration : 0.367;
    const crumbleDur = crumble && crumble.duration ? crumble.duration : 0.467;
    if (item.phase === "erupt" && item.age >= eruptDur - 0.001) {
      item.phase = "hold";
      switchClip(item, "Hold", false);
    }
    if (item.phase !== "crumble" && item.age >= item.hold) {
      item.phase = "crumble";
      switchClip(item, "Crumble", true);
    }
    if (item.phase === "crumble" && item.age >= item.hold + crumbleDur - 0.001) {
      item.group.visible = false;
      if (item.casterId != null) cageByCaster.delete(item.casterId);
    }
  }

  function stepDrain(item, dt) {
    item.age += dt;
    item.left -= dt;
    if (item.rig) item.rig.mixer.update(dt);
    if (item.left <= 0) {
      item.group.visible = false;
      if (item.casterId != null) drainByCaster.delete(item.casterId);
    }
  }

  function stepCurse(item, dt) {
    item.age += dt;
    if (item.rig) item.rig.mixer.update(dt);
    const apply = item.clips.find((clip) => clip.name === "Apply");
    const fade = item.clips.find((clip) => clip.name === "Fade");
    const applyDur = apply && apply.duration ? apply.duration : 0.467;
    const fadeDur = fade && fade.duration ? fade.duration : 0.4;
    if (item.phase === "apply" && item.age >= applyDur - 0.001) {
      item.phase = "loop";
      switchClip(item, "Loop", false);
    }
    if (item.phase !== "fade" && item.age >= item.hold) {
      item.phase = "fade";
      item.fadeAt = item.age;
      switchClip(item, "Fade", true);
    }
    if (item.phase === "fade" && item.age >= (item.fadeAt ?? item.hold) + fadeDur - 0.001) {
      item.group.visible = false;
      if (item.key) curseByTarget.delete(item.key);
    }
  }

  function stepCommand(item, dt) {
    item.age += dt;
    if (item.rig) item.rig.mixer.update(dt);
    const pulse = item.clips.find((clip) => clip.name === "Command");
    const pulseDur = pulse && pulse.duration ? pulse.duration : 0.933;
    if (item.phase === "command" && item.age >= pulseDur - 0.001) {
      item.phase = "loop";
      switchClip(item, "Loop", false);
    }
    if (item.age >= item.hold) {
      item.group.visible = false;
      item.phase = "done";
      if (item.casterId != null) commandByCaster.delete(item.casterId);
    }
  }

  function clear() {
    for (const item of cages) {
      item.group.visible = false;
    }
    for (const item of drains) {
      item.group.visible = false;
    }
    for (const item of curses) {
      item.group.visible = false;
    }
    for (const item of commands) {
      item.group.visible = false;
    }
    cageByCaster.clear();
    drainByCaster.clear();
    curseByTarget.clear();
    commandByCaster.clear();
  }

  function update(dt, camera, templates, view) {
    const spawnSrc = templates(SPAWN_FX_URL);
    const golemSpawnSrc = templates(GOLEM_SPAWN_FX_URL);
    const boneSrc = templates(BONE_VOLLEY_URL);
    const arrowSrc = templates(SKELETON_ARROW_URL);
    const charnelSrc = templates(CHARNEL_FX_URL);
    const cageSrc = templates(BONE_CAGE_FX_URL);
    const drainSrc = templates(SOUL_DRAIN_FX_URL);
    const curseSrc = templates(CURSE_ROT_FX_URL);
    const commandSrc = templates(GRAVE_COMMAND_FX_URL);
    if (spawnSrc) prepareSpawn(spawnSrc);
    if (golemSpawnSrc) prepareGolemSpawn(golemSpawnSrc);
    if (boneSrc) prepareBone(boneSrc);
    if (arrowSrc) prepareArrow(arrowSrc);
    if (charnelSrc) prepareCharnel(charnelSrc);
    if (cageSrc) prepareCage(cageSrc);
    if (drainSrc) prepareDrain(drainSrc);
    if (curseSrc) prepareCurse(curseSrc);
    if (commandSrc) prepareCommand(commandSrc);
    if (view) follow(view);
    for (const item of spawns) if (item.group.visible) stepSpawn(item, dt);
    for (const item of golemSpawns) if (item.group.visible) stepGolemSpawn(item, dt);
    for (const item of charnels) if (item.group.visible) stepCharnel(item, dt, camera);
    for (const item of cages) if (item.group.visible) stepCage(item, dt);
    for (const item of drains) if (item.group.visible) stepDrain(item, dt);
    for (const item of curses) if (item.group.visible) stepCurse(item, dt);
    for (const item of commands) if (item.group.visible) stepCommand(item, dt);
    stepFlight(bones, dt, camera, "Glow");
    stepFlight(arrows, dt, camera, "ArrowGlow");
    for (const item of impacts) if (item.sprite.visible) stepImpact(item, dt);
  }

  return { burst, golemBurst, detonate, cage, drain, curse, command, commanded, follow, clear, syncBones, syncArrows, update, puff };
}

const _drainDir = new THREE.Vector3();
