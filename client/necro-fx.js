// Spawn cracks, spinning bone shards, and impact puffs.
// A few clones are reused. Nothing here changes damage or timing on the server.

import * as THREE from "three";
import { assetUrl } from "./asset-url.js";
import { BONE_VOLLEY_URL, SPAWN_FX_URL } from "./looks.js";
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
const POOL_SPAWN = 8;
const POOL_BONE = 24;
const POOL_IMPACT = 16;

const TEX = {
  burst: "/textures/fx_spawn_burst_4x4.png",
  crack: "/textures/fx_spawn_crack.png",
  wisp: "/textures/fx_spawn_wisp.png",
  trail: "/textures/fx_bone_trail.webp",
  glow: "/textures/fx_necro_glow.webp",
  impact: "/textures/fx_bone_impact_4x4.webp",
};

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
  const bones = [];
  const impacts = [];
  const boneById = new Map();
  let spawnReady = null;
  let boneReady = null;

  function fxLabel(obj) {
    let current = obj;
    while (current) {
      const name = current.name || "";
      if (name.startsWith("Burst") || name.startsWith("Crack") || name.startsWith("Wisp")) return name;
      if (name === "Glow" || name === "Trail" || name.startsWith("BoneShard")) return name;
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

  function cloneGraphic(src) {
    const root = src.clone(true);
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

  function prepareBone(src) {
    if (boneReady || !src) return;
    src.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(src);
    const size = new THREE.Vector3();
    box.getSize(size);
    const length = Math.max(size.x, size.y, size.z, 0.001);
    boneReady = { src, scale: BONE_LENGTH / length };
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

  function makeBone(src) {
    prepareBone(src);
    const root = cloneGraphic(src);
    root.scale.setScalar(boneReady.scale);
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const label = fxLabel(obj);
      if (label === "Trail" && textures.trail) obj.material.map = textures.trail;
      if (label === "Glow" && textures.glow) obj.material.map = textures.glow;
      if (label.startsWith("BoneShard") && !obj.material.map) obj.material.color.setHex(0xe4d8c4);
      obj.material.needsUpdate = true;
    });
    const rig = playClip(root, src.animations, "Spin", false);
    const group = new THREE.Group();
    group.add(root);
    group.visible = false;
    parent.add(group);
    return { group, root, rig, yaw: 0, x: 0, z: 0 };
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

  function placeBone(item, pr, now) {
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

  function syncBones(list, template, now) {
    const seen = new Set();
    for (const pr of list || []) {
      if (!pr || pr.fx !== "bone" || pr.id == null) continue;
      seen.add(pr.id);
      let item = boneById.get(pr.id);
      if (!item) {
        if (!template) continue;
        prepareBone(template);
        const used = new Set(boneById.values());
        item = bones.find((row) => !used.has(row)) || null;
        if (!item) {
          if (bones.length >= POOL_BONE) {
            const oldId = boneById.keys().next().value;
            item = boneById.get(oldId);
            boneById.delete(oldId);
            puff(item.x, item.z);
          } else {
            item = makeBone(template);
            bones.push(item);
          }
        }
        if (!item) continue;
        if (item.rig) {
          item.rig.action.reset();
          item.rig.action.setLoop(THREE.LoopRepeat, Infinity);
          item.rig.action.play();
        }
        boneById.set(pr.id, item);
      }
      placeBone(item, pr, now);
    }
    const gone = [];
    for (const [id, item] of boneById) if (!seen.has(id)) gone.push([id, item]);
    for (const [id, item] of gone) {
      puff(item.x, item.z);
      item.group.visible = false;
      boneById.delete(id);
    }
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

  function update(dt, camera, templates) {
    const spawnSrc = templates(SPAWN_FX_URL);
    const boneSrc = templates(BONE_VOLLEY_URL);
    if (spawnSrc) prepareSpawn(spawnSrc);
    if (boneSrc) prepareBone(boneSrc);
    for (const item of spawns) if (item.group.visible) stepSpawn(item, dt);
    for (const item of bones) {
      if (!item.group.visible || !item.rig) continue;
      item.rig.mixer.update(dt);
      if (!camera) continue;
      const glow = item.root.getObjectByName("Glow");
      if (glow) glow.lookAt(camera.position);
    }
    for (const item of impacts) if (item.sprite.visible) stepImpact(item, dt);
  }

  return { burst, syncBones, update, puff };
}
