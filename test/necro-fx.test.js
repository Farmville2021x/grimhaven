// Bone Cage follows the caster through Erupt, Hold, and Crumble.
// Soul Drain stretches between the caster and the first foe on the line.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import {
  CAGE_GAME_RADIUS,
  COMMAND_BUFF,
  CURSE_DOT,
  CURSE_GAME_RADIUS,
  DRAIN_CHANNEL,
  casterPoint,
  createNecroFx,
  drainAim,
  targetPoint,
} from "../client/necro-fx.js";
import { keepClipExtras } from "../client/orc-weapons.js";
import { playSkill } from "../client/gemfx.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function stubImages() {
  globalThis.self = globalThis;
  if (!globalThis.URL.createObjectURL) {
    globalThis.URL.createObjectURL = () => "blob:test";
    globalThis.URL.revokeObjectURL = () => {};
  }
  function fakeEl() {
    const listeners = {};
    const el = {
      style: {},
      width: 4,
      height: 4,
      addEventListener(type, fn) {
        (listeners[type] ||= []).push(fn);
      },
      removeEventListener() {},
      setAttribute() {},
      set src(value) {
        this._src = value;
        queueMicrotask(() => {
          for (const fn of listeners.load || []) fn.call(el);
        });
      },
      get src() {
        return this._src || "";
      },
    };
    return el;
  }
  globalThis.document = { createElementNS: () => fakeEl() };
  globalThis.Image = class {
    constructor() {
      this.height = 1;
      this.width = 1;
    }
    set src(_value) {
      queueMicrotask(() => this.onload && this.onload());
    }
  };
}

async function loadGlb(file) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buf = await readFile(file);
  const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((resolve, reject) => loader.parse(arrayBuffer, "", resolve, reject));
  keepClipExtras(gltf);
  gltf.scene.animations = gltf.animations;
  return gltf;
}

test("drain aim picks the first foe on the line, otherwise the beam end", () => {
  const foes = [
    { id: "near", x: 40, y: 2, radius: 10 },
    { id: "far", x: 90, y: 0, radius: 10 },
    { id: "side", x: 40, y: 40, radius: 10 },
  ];
  const hit = drainAim(0, 0, 200, 0, foes);
  assert.equal(hit.id, "near");
  assert.equal(hit.x, 40);
  const miss = drainAim(0, 0, 200, 0, [{ id: "side", x: 40, y: 40, radius: 10 }]);
  assert.equal(miss.id, null);
  assert.equal(miss.x, 200);
  const view = {
    selfId: "ada",
    ghost: { x: 12, y: 8 },
    players: new Map([["bea", { x: 3, y: 4, rx: 5, ry: 6 }]]),
  };
  assert.deepEqual(casterPoint(view, "ada", 0, 0), { x: 12, z: 8 });
  assert.deepEqual(casterPoint(view, "bea", 0, 0), { x: 5, z: 6 });
});

test("generic guard and beam flashes stay on for other gems", () => {
  const state = { players: new Map([["ada", { id: "ada", style: "sword" }]]), particles: [], bladeFx: [] };
  assert.equal(playSkill(state, { kind: "skill", gemId: "riposte", fx: "guard", id: "ada", x: 4, y: 5, radius: 28, color: "#d8c48a" }), true);
  assert.equal(state.bladeFx.length, 1);
  assert.equal(state.bladeFx[0].gemId, "riposte");
  assert.equal(playSkill(state, { kind: "skill", gemId: "scorching_beam", fx: "beam", id: "ada", x: 0, y: 0, x2: 40, y2: 0, color: "#ff7030" }), true);
  assert.ok(state.particles.length > 0);
});

test("generic curse and buff flashes stay on for other gems", () => {
  const state = { players: new Map([["ada", { id: "ada", style: "magic" }]]), particles: [], bladeFx: [] };
  assert.equal(playSkill(state, { kind: "skill", gemId: null, fx: "curse", id: "ada", x: 8, y: 9, radius: 26, color: "#6a9848" }), true);
  assert.ok(state.particles.length > 0);
  const before = state.particles.length;
  assert.equal(playSkill(state, { kind: "skill", gemId: "pyre_brand", fx: "buff", id: "ada", x: 3, y: 4, radius: 32, color: "#ff6a28" }), true);
  assert.ok(state.particles.length > before);
  const view = {
    enemies: new Map([["rat", { id: "rat", x: 11, y: 7, rx: 12, ry: 8 }]]),
  };
  assert.deepEqual(targetPoint(view, "rat", 0, 0), { x: 12, z: 8, live: true });
  assert.deepEqual(targetPoint(view, "gone", 4, 5), { x: 4, z: 5, live: false });
});

test("Bone Cage and Soul Drain play their authored clips", async () => {
  stubImages();
  const cageGltf = await loadGlb(path.join(root, "client/models/fx_bone_cage.glb"));
  const drainGltf = await loadGlb(path.join(root, "client/models/fx_soul_drain.glb"));
  const parent = new THREE.Group();
  const fx = createNecroFx(parent);
  fx.cage({ casterId: "ada", x: 10, z: 20, radius: CAGE_GAME_RADIUS, duration: 5 }, cageGltf.scene);
  const cage = parent.children.find((child) => child.userData.fx === "bone_cage" && child.visible);
  assert.ok(cage, "the cage should appear");
  assert.ok(Math.abs(cage.position.x - 10) < 0.01);
  fx.update(0.4, null, () => null, {
    selfId: "ada",
    ghost: { x: 16, y: 22 },
    players: new Map(),
    enemies: new Map(),
  });
  assert.ok(Math.abs(cage.position.x - 16) < 0.01, "the cage should follow the caster");

  fx.drain({
    casterId: "ada",
    x: 0,
    z: 0,
    x2: 120,
    z2: 0,
    duration: DRAIN_CHANNEL,
    foes: [{ id: "rat", x: 60, y: 0, radius: 8 }],
  }, drainGltf.scene);
  const drain = parent.children.find((child) => child.userData.fx === "soul_drain" && child.visible);
  assert.ok(drain, "the drain should appear");
  const expected = 60 / 4;
  assert.ok(Math.abs(drain.children[0].scale.z - expected) < 0.05, `drain length scale ${drain.children[0].scale.z}`);
  fx.update(DRAIN_CHANNEL + 0.05, null, () => null, {
    selfId: "ada",
    ghost: { x: 0, y: 0 },
    players: new Map(),
    enemies: new Map([["rat", { id: "rat", x: 60, y: 0, radius: 8 }]]),
  });
  assert.equal(drain.visible, false);
});

test("Curse of Rot follows the foe, and Grave Command stays on the caster", async () => {
  stubImages();
  const curseGltf = await loadGlb(path.join(root, "client/models/fx_curse_of_rot.glb"));
  const commandGltf = await loadGlb(path.join(root, "client/models/fx_grave_command.glb"));
  const parent = new THREE.Group();
  const fx = createNecroFx(parent);
  fx.curse({ targetId: "rat", x: 10, z: 20, radius: CURSE_GAME_RADIUS, duration: CURSE_DOT }, curseGltf.scene);
  const hex = parent.children.find((child) => child.userData.fx === "curse_of_rot" && child.visible);
  assert.ok(hex, "the hex should appear");
  assert.ok(Math.abs(hex.position.x - 10) < 0.01);
  fx.update(0.5, null, () => null, {
    selfId: "ada",
    ghost: { x: 0, y: 0 },
    players: new Map(),
    enemies: new Map([["rat", { id: "rat", x: 18, y: 24, rx: 18, ry: 24 }]]),
  });
  assert.ok(Math.abs(hex.position.x - 18) < 0.01, "the hex should follow the cursed foe");

  fx.command({ casterId: "ada", x: 4, z: 6, radius: 32, duration: COMMAND_BUFF }, commandGltf.scene);
  const rally = parent.children.find((child) => child.userData.fx === "grave_command" && child.visible);
  assert.ok(rally, "the rally pulse should appear");
  assert.equal(fx.commanded("ada"), true);
  fx.update(0.4, null, () => null, {
    selfId: "ada",
    ghost: { x: 9, y: 11 },
    players: new Map(),
    enemies: new Map(),
  });
  assert.ok(Math.abs(rally.position.x - 9) < 0.01, "the rally should follow the caster");
  fx.update(COMMAND_BUFF, null, () => null, {
    selfId: "ada",
    ghost: { x: 9, y: 11 },
    players: new Map(),
    enemies: new Map(),
  });
  assert.equal(rally.visible, false);
  assert.equal(fx.commanded("ada"), false);
});

test("Bone Golem summon VFX plays Spawn at the golem", async () => {
  stubImages();
  const golemGltf = await loadGlb(path.join(root, "client/models/fx_bone_golem_spawn.glb"));
  const parent = new THREE.Group();
  const fx = createNecroFx(parent);
  fx.golemBurst(14, 22, 22, golemGltf.scene);
  const circle = parent.children.find((child) => child.userData.fx === "golem_spawn" && child.visible);
  assert.ok(circle, "the golem summoning circle should appear");
  assert.ok(Math.abs(circle.position.x - 14) < 0.01);
  assert.ok(Math.abs(circle.position.z - 22) < 0.01);
  fx.update(0.4, null, (url) => (url === "/models/fx_bone_golem_spawn.glb" ? golemGltf.scene : null), null);
  assert.equal(circle.visible, true);
  fx.update(1.1, null, () => null, null);
  assert.equal(circle.visible, false);
});
