// Draws Grimhaven as detailed 3D models from the same angled view as before.
// The server still uses flat x,y. This file only turns those into a picture.
// People and monsters keep their painted textures, then a comic grade:
// hard light bands, hatch marks in the shadows, and black ink on edges.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneScene } from "three/addons/utils/SkeletonUtils.js";
import { T } from "/shared/tiles.js";
import { RARITY_COLORS } from "/shared/codex.js";
import { setupGear } from "./gear.js";
import { SCALE, cameraEye, worldToScreen } from "./iso.js";
import { createComposer, makeToonMaterial } from "./ink.js";
import {
  applyWeaponStyle,
  clipFor,
  combatClipNames,
  hasBakedWeapon,
  isWeaponObject,
  locomotionKind,
  resetBowDraw,
  shouldResetBowDraw,
} from "./orc-weapons.js";

const EYE = cameraEye();
const BACK = new THREE.Vector3(EYE.x, EYE.y, EYE.z);
const LIFT = SCALE / 1.35;

const BEAM = {
  common: { h: 42, light: 8 },
  magic: { h: 78, light: 14 },
  rare: { h: 120, light: 22 },
  unique: { h: 190, light: 36 },
};

const MODEL_URLS = {
  knight: "/models/knight.glb",
  orc: "/models/orc_warrior.glb",
  ogre: "/models/ogre.glb",
  rat: "/models/rat.glb",
  bram: "/models/wanderer.glb",
  lantern: "/models/lantern.glb",
  log: "/models/log.glb",
  statue: "/models/statue.glb",
};

// The Knight class is this game's warrior. That class wears the orc, whichever
// weapon they hold. Other classes, and anyone who has not chosen a class yet,
// still use the knight model. The orc's baked Weapon_* meshes and clips follow
// the equipped style. Axe is the fallback when the style is not one of the five.
const WARRIOR_CLASS = "knight";

// Multiply the usual fighter height (42) by this. The orc is broad, so 0.9
// puts the top of his helm a little under the knight. The axe scales with him.
const MODEL_SIZE = {
  orc: 0.9,
};

const TEX_URLS = {
  grass: "/textures/forest_ground_04.jpg",
  mud: "/textures/brown_mud_03.jpg",
  path: "/textures/stony_dirt_path.jpg",
  stone: "/textures/cobblestone_floor_03.jpg",
  wall: "/textures/stone_wall.jpg",
  crypt: "/textures/castle_brick_07.jpg",
  wood: "/textures/wood_planks.jpg",
  moss: "/textures/mossy_brick.jpg",
};

const STYLE_TINT = {
  sword: 0xfff1e6,
  dual: 0xf0c8a8,
  bow: 0xd5e6cf,
  magic: 0xd4d0f2,
  necro: 0xc5ddd4,
};

let renderer;
let composer;
let scene;
let camera;
let clockTime = 0;
let worldGroup;
let titleGroup;
let terrainGroup;
let propGroup;
let actorGroup;
let fxGroup;
let hemi;
let keyLight;
let playerLight;
let extraLights = [];
let templates = {};
let maps = {};
let barkMap = null;
let mapRef = null;
let labelCanvas;
let labelCtx;
let viewW = 800;
let viewH = 600;
let dpr = 1;
const actors = new Map();
const drops = new Map();
const shots = new Map();
const blobPool = [];
const flames = [];
const ropes = [];
const markPool = [];
const shared = new Map();
let ringMesh;
let cursorMesh;
let goalMesh;
let portrait = { zoom: 1, lift: 0 };

export function setPortrait(zoom, lift = 0) {
  portrait.zoom = zoom || 1;
  portrait.lift = lift || 0;
}

export function initRenderer(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setClearColor(0x14101a, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x14101a, 0.0022);
  scene.background = new THREE.Color(0x14101a);
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.4, 900);

  hemi = new THREE.HemisphereLight(0xb0a8b8, 0x3a2820, 0.95);
  scene.add(hemi);
  keyLight = new THREE.DirectionalLight(0xe4d8e8, 1.15);
  keyLight.position.set(-80, 140, -40);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 420;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);
  scene.add(keyLight.target);
  playerLight = new THREE.PointLight(0xffc090, 2400, 220, 2);
  scene.add(playerLight);
  for (let i = 0; i < 10; i++) {
    const light = new THREE.PointLight(0xffaa55, 0, 160, 2);
    light.visible = false;
    extraLights.push(light);
    scene.add(light);
  }

  worldGroup = new THREE.Group();
  terrainGroup = new THREE.Group();
  propGroup = new THREE.Group();
  actorGroup = new THREE.Group();
  fxGroup = new THREE.Group();
  worldGroup.add(terrainGroup, propGroup, actorGroup, fxGroup);
  scene.add(worldGroup);

  titleGroup = new THREE.Group();
  titleGroup.visible = false;
  scene.add(titleGroup);

  const ringGeo = new THREE.RingGeometry(10, 13, 5);
  ringGeo.rotateX(-Math.PI / 2);
  ringGeo.rotateY(Math.PI / 4);
  cursorMesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xe0c48c, side: THREE.DoubleSide }));
  cursorMesh.visible = false;
  worldGroup.add(cursorMesh);
  goalMesh = new THREE.Mesh(ringGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xffd060, side: THREE.DoubleSide }));
  goalMesh.visible = false;
  worldGroup.add(goalMesh);

  composer = createComposer(renderer, scene, camera);

  labelCanvas = document.getElementById("labels");
  labelCtx = labelCanvas.getContext("2d");

  loadTextures();
  loadModels();
  if (typeof window !== "undefined") window.__setPortrait = setPortrait;
}

export function resizeRenderer(w, h, ratio) {
  viewW = w;
  viewH = h;
  dpr = Math.min(ratio || 1, 1.2);
  if (!renderer) return;
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  const halfW = w / (2 * SCALE);
  const halfH = h / (2 * SCALE);
  camera.left = -halfW;
  camera.right = halfW;
  camera.top = halfH;
  camera.bottom = -halfH;
  camera.updateProjectionMatrix();
  if (composer) {
    composer.setPixelRatio(1);
    composer.setSize(Math.floor(w * dpr), Math.floor(h * dpr));
  }
  labelCanvas.width = Math.floor(w * (ratio || 1));
  labelCanvas.height = Math.floor(h * (ratio || 1));
  labelCtx.setTransform(ratio || 1, 0, 0, ratio || 1, 0, 0);
}

export function buildGround(map) {
  mapRef = map;
  buildTerrain(map);
  buildProps(map);
  return { ready: true };
}

export function drawTitle(time) {
  if (!renderer) return;
  worldGroup.visible = false;
  titleGroup.visible = true;
  const bob = Math.sin(time * 0.6) * 10;
  aimCamera(bob, 0, 0, time);
  composer.render();
  clearLabels();
}

export function drawWorld(view) {
  if (!renderer) return;
  titleGroup.visible = false;
  worldGroup.visible = true;
  const dt = Math.min(0.05, Math.max(0, view.time - clockTime));
  clockTime = view.time;
  const focus = view.ghost && view.ghost.ready ? view.ghost : { x: view.camera.x, y: view.camera.y };
  aimCamera(focus.x, focus.y, view.shake || 0, view.time);
  tuneMood(view);
  syncActors(view, dt);
  syncDrops(view, dt);
  syncShots(view);
  syncFx(view);
  syncMarks(view);
  flickerFlames(view.time);
  placeMarker(cursorMesh, view.cursor, view.map, false);
  placeMarker(goalMesh, view.moveTo, view.map, true);
  composer.render();
  paintLabels(view);
}

function aimCamera(x, z, shake, time) {
  const jx = shake ? Math.sin(time * 46) * 4 * Math.min(1, shake / 0.18) : 0;
  const jz = shake ? Math.cos(time * 38) * 3 * Math.min(1, shake / 0.18) : 0;
  const tx = x + jx;
  const tz = z + jz;
  const dist = 130;
  camera.position.set(tx + BACK.x * dist, BACK.y * dist, tz + BACK.z * dist);
  camera.up.set(0, 1, 0);
  camera.lookAt(tx, portrait.lift, tz);
  camera.zoom = portrait.zoom;
  camera.updateProjectionMatrix();
  keyLight.position.set(tx - 70, 120, tz - 36);
  keyLight.target.position.set(tx, 0, tz);
  keyLight.target.updateMatrixWorld();
  const shadow = keyLight.shadow.camera;
  shadow.left = -140;
  shadow.right = 140;
  shadow.top = 140;
  shadow.bottom = -140;
  shadow.updateProjectionMatrix();
}

function tuneMood(view) {
  const tile = tileUnder(view.map, view.camera.x, view.camera.y);
  const crypt = tile === T.CRYPT;
  hemi.intensity = crypt ? 0.45 : 1.05;
  keyLight.intensity = crypt ? 0.5 : 1.05;
  keyLight.color.set(crypt ? 0x8a7898 : 0xd0c8dc);
  scene.fog.density = crypt ? 0.0048 : 0.0024;
  scene.fog.color.set(crypt ? 0x140e18 : 0x14101a);
  scene.background.set(crypt ? 0x140e18 : 0x14101a);
  renderer.setClearColor(crypt ? 0x140e18 : 0x14101a, 1);
  if (view.ghost && view.ghost.ready && !(view.you && view.you.dead)) {
    playerLight.position.set(view.ghost.x, 12, view.ghost.y);
    playerLight.position.lerp(camera.position, 0.42);
    playerLight.intensity = crypt ? 6200 : 5200;
    playerLight.distance = crypt ? 280 : 240;
    playerLight.color.set(view.you && view.you.style === "necro" ? 0x9dffc0 : view.you && view.you.style === "magic" ? 0xc8b8ff : 0xffc090);
    playerLight.visible = true;
  } else {
    playerLight.visible = false;
  }
  let n = 0;
  const add = (x, y, color, intensity, distance) => {
    if (n >= extraLights.length) return;
    const light = extraLights[n++];
    light.visible = true;
    light.position.set(x, 14, y);
    light.color.set(color);
    light.intensity = intensity;
    light.distance = distance;
  };
  if (view.map) {
    const lights = [];
    for (const prop of view.map.props) {
      if (prop.kind !== "torch" && prop.kind !== "fire") continue;
      const d = Math.hypot(prop.x - view.camera.x, prop.y - view.camera.y);
      lights.push({ d, prop });
    }
    lights.sort((a, b) => a.d - b.d);
    for (const entry of lights.slice(0, 6)) {
      const flick = 0.82 + Math.sin(view.time * 14 + entry.prop.x) * 0.16;
      const fire = entry.prop.kind === "fire";
      add(entry.prop.x, entry.prop.y, fire ? 0xff5a22 : 0xffa040, (fire ? 2600 : 1900) * flick, fire ? 150 : 120);
    }
  }
  for (const pr of view.projectiles || []) {
    if (n >= extraLights.length) break;
    const color = pr.style === "necro" ? 0x9dffb8 : pr.style === "magic" || pr.style === "bolt" ? 0xc090ff : 0;
    if (!color) continue;
    add(pr.x, pr.y, color, 900, 90);
  }
  for (const drop of view.drops || []) {
    if (n >= extraLights.length) break;
    if (drop.rarity !== "unique" && drop.rarity !== "rare" && !drop.veryRare) continue;
    add(drop.x, drop.y, colorHex(drop), drop.veryRare || drop.rarity === "unique" ? 900 : 420, 100);
  }
  for (let i = n; i < extraLights.length; i++) extraLights[i].visible = false;
}

function flickerFlames(time) {
  for (const flame of flames) {
    const s = 0.85 + Math.sin(time * 16 + flame.position.x) * 0.18;
    flame.scale.set(s, 1.05 + Math.sin(time * 22 + flame.position.z) * 0.2, s);
  }
  for (const rope of ropes) {
    rope.rotation.z = Math.sin(time * 1.3 + rope.position.x * 0.02) * 0.12;
  }
}

function syncMarks(view) {
  const marks = [];
  for (const hazard of view.hazards || []) {
    marks.push({
      kind: "ring",
      x: hazard.x,
      y: hazard.y,
      radius: hazard.radius || 16,
      color: hazard.color || "#886644",
      opacity: hazard.arm > 0 ? 0.22 : 0.5,
    });
  }
  for (const enemy of view.enemies.values()) {
    if (enemy.windup > 0 && enemy.slamRadius) {
      marks.push({ kind: "ring", x: enemy.x, y: enemy.y, radius: enemy.slamRadius, color: "#e64632", opacity: 0.72 });
    }
    if (enemy.telegraph) marks.push(enemy.telegraph);
    for (const mark of enemy.marks || []) {
      marks.push({ kind: "ring", x: mark.x, y: mark.y, radius: mark.radius || 12, color: mark.color || "#201010", opacity: 0.4 });
    }
    if (enemy.link) {
      const other = view.enemies.get(enemy.link);
      if (other && other.id > enemy.id) {
        marks.push({
          kind: "line",
          x: enemy.x,
          y: enemy.y,
          angle: Math.atan2(other.y - enemy.y, other.x - enemy.x),
          length: Math.hypot(other.x - enemy.x, other.y - enemy.y),
          color: "#dcb878",
        });
      }
    }
  }
  const shown = marks.slice(0, 48);
  shown.forEach((mark, index) => {
    const mesh = markPool[index] || makeMarkMesh();
    if (!mesh.parent) fxGroup.add(mesh);
    markPool[index] = mesh;
    placeMark(mesh, mark);
  });
  for (let i = shown.length; i < markPool.length; i++) markPool[i].visible = false;
}

function makeMarkMesh() {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1, 28),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.name = "ring";
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(1, 0.35, 1),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  bar.position.y = 0.5;
  bar.name = "bar";
  group.add(ring, bar);
  return group;
}

function placeMark(mesh, mark) {
  const ring = mesh.getObjectByName("ring");
  const bar = mesh.getObjectByName("bar");
  const color = new THREE.Color(mark.color || "#e05040");
  mesh.visible = true;
  if (mark.kind === "line" || mark.kind === "cone") {
    ring.visible = false;
    bar.visible = true;
    const length = mark.length || 70;
    const width = Math.max(4, Number(mark.width) > 3 ? Number(mark.width) / 3 : 8);
    bar.scale.set(length, 1, mark.kind === "cone" ? Math.max(width, length * 0.28) : width);
    bar.material.color.copy(color);
    const angle = mark.angle || 0;
    mesh.position.set(mark.x + Math.cos(angle) * length * 0.5, 0, mark.y + Math.sin(angle) * length * 0.5);
    mesh.rotation.y = -angle;
    return;
  }
  bar.visible = false;
  ring.visible = true;
  const radius = mark.radius || 24;
  ring.scale.set(radius, radius, 1);
  ring.material.color.copy(color);
  ring.material.opacity = mark.opacity == null ? 0.65 : mark.opacity;
  mesh.position.set(mark.x, 1.2, mark.y);
  mesh.rotation.y = 0;
}

function buildTerrain(map) {
  while (terrainGroup.children.length) terrainGroup.remove(terrainGroup.children[0]);
  const buckets = {
    grass: [],
    mud: [],
    path: [],
    stone: [],
    water: [],
    crypt: [],
    bridge: [],
    well: [],
    wallTown: [],
    wallCrypt: [],
    wallWild: [],
  };
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const tile = map.tiles[row * map.cols + col];
      const x = (col + 0.5) * map.tileSize;
      const z = (row + 0.5) * map.tileSize;
      if (tile === T.WALL) {
        const kind = wallKind(map, col, row);
        const key = kind === "crypt" ? "wallCrypt" : kind === "town" ? "wallTown" : "wallWild";
        buckets[key].push([x, z]);
      } else if (tile === T.PATH) buckets.path.push([x, z]);
      else if (tile === T.STONE) buckets.stone.push([x, z]);
      else if (tile === T.WATER) buckets.water.push([x, z]);
      else if (tile === T.CRYPT) buckets.crypt.push([x, z]);
      else if (tile === T.BRIDGE) buckets.bridge.push([x, z]);
      else if (tile === T.WELL) buckets.well.push([x, z]);
      else if (hash(col, row) % 5 === 0) buckets.mud.push([x, z]);
      else buckets.grass.push([x, z]);
    }
  }
  const floors = {
    grass: { color: 0x7a7460, map: maps.grass, h: 3 },
    mud: { color: 0x6a5844, map: maps.mud, h: 3 },
    path: { color: 0xa08060, map: maps.path, h: 3.4 },
    stone: { color: 0xb8b0a4, map: maps.stone, h: 3.6 },
    water: { color: 0x101820, map: null, h: 2, y: -1.4 },
    crypt: { color: 0x3a303c, map: maps.crypt, h: 3.2 },
    bridge: { color: 0x5a4030, map: maps.wood, h: 4 },
    well: { color: 0x6a6860, map: maps.wall, h: 3 },
  };
  for (const [name, spec] of Object.entries(floors)) {
    addTileLayer(buckets[name], spec.color, spec.map, spec.h, spec.y || 0, false);
  }
  addTileLayer(buckets.wallTown, 0x8a8074, maps.wall, 30, 15, true);
  addTileLayer(buckets.wallCrypt, 0x4a3c50, maps.crypt, 36, 18, true);
  addTileLayer(buckets.wallWild, 0x3e4638, maps.wall, 26, 13, true);
}

function addTileLayer(spots, color, map, height, y, wall) {
  if (!spots.length) return;
  const geo = new THREE.BoxGeometry(wall ? 31 : 32, height, wall ? 31 : 32);
  const mat = toonMat(color, tiled(map, wall ? 1.2 : 2.2), wall ? 0.4 : 0.38);
  const fill = new THREE.InstancedMesh(geo, mat, spots.length);
  fill.castShadow = !!wall;
  fill.receiveShadow = true;
  fill.frustumCulled = false;
  const dummy = new THREE.Object3D();
  spots.forEach(([x, z], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    fill.setMatrixAt(i, dummy.matrix);
  });
  fill.instanceMatrix.needsUpdate = true;
  terrainGroup.add(fill);
}

function buildProps(map) {
  if (!map) return;
  while (propGroup.children.length) propGroup.remove(propGroup.children[0]);
  flames.length = 0;
  ropes.length = 0;
  const ts = map.tileSize;
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const tile = map.tiles[row * map.cols + col];
      const x = (col + 0.5) * ts;
      const z = (row + 0.5) * ts;
      const yaw = ((hash(col, row) % 8) * Math.PI) / 4;
      if (tile === T.GRAVE) propGroup.add(makeGrave(x, z, hash(col, row)));
      else if (tile === T.TREE) {
        if (hash(col, row) % 6 === 0) dropProp("log", x, z, 22, yaw);
        else propGroup.add(makeTree(x, z, hash(col, row)));
      } else if (tile === T.WELL) propGroup.add(makeWell(x, z));
    }
  }
  for (const prop of map.props) {
    if (prop.kind === "torch") dropProp("lantern", prop.x, prop.y, 18, 0);
    else if (prop.kind === "fire") propGroup.add(makeCampfire(prop.x, prop.y));
    else if (prop.kind === "stall") propGroup.add(makeStall(prop.x, prop.y));
    else if (prop.kind === "banner") propGroup.add(makeBanner(prop.x, prop.y));
    else if (prop.kind === "sign") propGroup.add(makeSign(prop.x, prop.y));
    else if (prop.kind === "exit") propGroup.add(makeArch(prop.x, prop.y, prop.name));
    else if (prop.kind === "rope") propGroup.add(makeRope(prop.x, prop.y));
    else if (prop.kind === "gibbet") propGroup.add(makeGibbet(prop.x, prop.y));
  }
  if (templates.statue && map.cols > 42 && map.rows > 36) {
    const col = 40;
    const row = 34;
    const tile = map.tiles[row * map.cols + col];
    if (tile != null && tile !== T.WALL) dropProp("statue", (col + 0.5) * ts, (row + 0.5) * ts, 46, 0.4);
  }
  buildTitleBits();
}

function dropProp(name, x, z, size, yaw) {
  const src = templates[name];
  if (!src) return;
  const obj = src.clone(true);
  gradeMeshes(obj, name === "lantern" ? 0xd8c8b0 : 0xc8b8a4, 0.22);
  const wrap = new THREE.Group();
  wrap.add(obj);
  fitMax(obj, size);
  wrap.position.set(x, 0, z);
  wrap.rotation.y = yaw || 0;
  if (name === "lantern") addFlame(wrap, size * 0.72, 1);
  propGroup.add(wrap);
  return wrap;
}

function makeGrave(x, z, n) {
  const g = new THREE.Group();
  const stone = toonMat(0xb4aa9c, tiled(maps.wall, 1.4), 0.25);
  const moss = toonMat(0x6a7058, tiled(maps.moss, 1.6), 0.3);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(11, 16, 2.2), stone);
  slab.position.y = 9;
  slab.castShadow = true;
  const top = new THREE.Mesh(new THREE.SphereGeometry(5.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), stone);
  top.scale.set(1, 0.55, 0.4);
  top.position.y = 17;
  top.castShadow = true;
  const base = new THREE.Mesh(new THREE.BoxGeometry(14, 2.2, 5), moss);
  base.position.y = 1.1;
  base.receiveShadow = true;
  g.add(slab, top, base);
  if (n % 2 === 0) {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(1.3, 7, 1.1), stone);
    upright.position.y = 20;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(5, 1.2, 1.1), stone);
    arm.position.y = 22;
    g.add(upright, arm);
  }
  g.position.set(x, 0, z);
  g.rotation.y = ((n % 5) * Math.PI) / 10;
  return g;
}

function makeTree(x, z, n) {
  const g = new THREE.Group();
  const bark = toonMat(0x5a4636, tiled(barkMap || maps.wood, 1.5), 0.2);
  const h = 34 + (n % 5) * 6;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.4, h * 0.62, 7), bark);
  trunk.position.y = h * 0.31;
  trunk.castShadow = true;
  g.add(trunk);
  const count = 5 + (n % 3);
  for (let i = 0; i < count; i++) {
    const len = 10 + (n + i) % 8;
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.1, len, 5), bark);
    const a = (i / count) * Math.PI * 2 + n;
    branch.position.set(Math.cos(a) * 2, h * 0.48 + (i % 3) * 4, Math.sin(a) * 2);
    branch.rotation.z = 0.7 + (i % 3) * 0.25;
    branch.rotation.y = a;
    branch.castShadow = true;
    g.add(branch);
  }
  g.position.set(x, 0, z);
  g.rotation.y = n;
  return g;
}

function makeWell(x, z) {
  const g = new THREE.Group();
  const stone = toonMat(0x8a8478, tiled(maps.wall, 1.5), 0.3);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 8, 12), stone);
  ring.position.y = 4;
  ring.castShadow = true;
  const water = new THREE.Mesh(new THREE.CircleGeometry(6.5, 12), new THREE.MeshBasicMaterial({ color: 0x101820 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 7.6;
  const wood = toonMat(0x5a4030, tiled(maps.wood, 1), 0.2);
  const postL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 14, 1.6), wood);
  postL.position.set(-8, 12, 0);
  const postR = postL.clone();
  postR.position.x = 8;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(20, 1.6, 8), toonMat(0x6a3030, tiled(maps.wood, 1), 0.25));
  roof.position.y = 20;
  g.add(ring, water, postL, postR, roof);
  g.position.set(x, 0, z);
  return g;
}

function makeSign(x, z) {
  const g = new THREE.Group();
  const wood = toonMat(0x6a5038, tiled(maps.wood, 1), 0.2);
  const post = new THREE.Mesh(new THREE.BoxGeometry(1.6, 16, 1.6), wood);
  post.position.y = 8;
  const board = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 1.1), toonMat(0x8a6844, tiled(maps.wood, 1), 0.15));
  board.position.y = 16;
  g.add(post, board);
  g.position.set(x, 0, z);
  return g;
}

function makeStall(x, z) {
  const g = new THREE.Group();
  const wood = toonMat(0x6a4830, tiled(maps.wood, 1.2), 0.22);
  const cloth = toonMat(0x7a2430, null, 0.15);
  for (const px of [-8, 8]) {
    for (const pz of [-5, 5]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, 16, 1.4), wood);
      post.position.set(px, 8, pz);
      post.castShadow = true;
      g.add(post);
    }
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(20, 1.2, 14), cloth);
  top.position.y = 16.5;
  const counter = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 8), wood);
  counter.position.y = 8;
  g.add(top, counter);
  g.position.set(x, 0, z);
  return g;
}

function makeBanner(x, z) {
  const g = new THREE.Group();
  const wood = toonMat(0x5a4030, tiled(maps.wood, 1), 0.2);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 28, 6), wood);
  pole.position.y = 14;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(8, 14), toonMat(0x8a2428, null, 0.1));
  cloth.position.set(4.2, 18, 0);
  const mark = new THREE.Mesh(new THREE.CircleGeometry(1.6, 8), new THREE.MeshBasicMaterial({ color: 0xe0b45a }));
  mark.position.set(4.2, 20, 0.2);
  g.add(pole, cloth, mark);
  g.position.set(x, 0, z);
  return g;
}

const ARCH_GOLD = new THREE.MeshBasicMaterial({ color: 0xffd36a });

function makeArch(x, z) {
  const g = new THREE.Group();
  const left = new THREE.Mesh(new THREE.BoxGeometry(3.2, 28, 3.2), ARCH_GOLD);
  left.position.set(-12, 14, 0);
  left.castShadow = true;
  const right = left.clone();
  right.position.x = 12;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(28, 3.4, 3.2), ARCH_GOLD);
  lintel.position.y = 28;
  lintel.castShadow = true;
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 18),
    new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
  );
  glow.position.y = 14;
  g.add(left, right, lintel, glow);
  g.position.set(x, 0, z);
  g.userData.arch = true;
  return g;
}

function makeRope(x, z) {
  const g = new THREE.Group();
  const rope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 22, 5),
    toonMat(0x6a5840, null, 0.15),
  );
  rope.position.y = 20;
  const body = new THREE.Mesh(new THREE.BoxGeometry(5, 8, 3), toonMat(0xc8ccd0, null, 0.1));
  body.position.y = 7;
  g.add(rope, body);
  g.position.set(x, 0, z);
  ropes.push(g);
  return g;
}

function makeGibbet(x, z) {
  const g = new THREE.Group();
  const iron = toonMat(0x8a9098, null, 0.35);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(14, 16, 14), iron);
  cage.position.y = 16;
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 10, 5), iron);
  hook.position.y = 28;
  const body = new THREE.Mesh(new THREE.BoxGeometry(5, 8, 3), toonMat(0x6a6058, null, 0.2));
  body.position.y = 14;
  g.add(cage, hook, body);
  g.position.set(x, 0, z);
  return g;
}

function makeCampfire(x, z) {
  const g = new THREE.Group();
  const wood = toonMat(0x4a3424, tiled(barkMap || maps.wood, 1), 0.15);
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 9, 6), wood);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = i * 0.9;
    log.position.y = 1.4;
    g.add(log);
  }
  addFlame(g, 5, 2.4);
  g.position.set(x, 0, z);
  return g;
}

function addFlame(parent, y, scale) {
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(1.1 * scale, 3.2 * scale, 6),
    new THREE.MeshBasicMaterial({ color: 0xff6a22, transparent: true, opacity: 0.9 }),
  );
  flame.position.y = y;
  const core = new THREE.Mesh(
    new THREE.ConeGeometry(0.45 * scale, 2 * scale, 5),
    new THREE.MeshBasicMaterial({ color: 0xffe0a0 }),
  );
  core.position.y = y + 0.2;
  parent.add(flame, core);
  flames.push(flame);
}

function makeRat() {
  if (templates.rat === undefined) return null;
  if (!templates.rat) return makeFallback(0x6a4030, 16);
  const model = templates.rat.clone(true);
  gradeMeshes(model, 0xc4b4a4, 0.12);
  const wrap = new THREE.Group();
  wrap.add(model);
  fitMax(model, 20);
  wrap.userData.kind = "rat";
  wrap.userData.bob = model;
  wrap.userData.yaw = Math.PI;
  return wrap;
}

function makeSkeleton() {
  const bone = toonMat(0xe4dcc8, null, 0.08);
  const dark = toonMat(0x2a2420, null, 0.1);
  const g = new THREE.Group();
  const add = (geo, x, y, z, mat = bone) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  add(new THREE.CylinderGeometry(0.7, 0.8, 8, 6), 0, 10, 0);
  const skull = add(new THREE.SphereGeometry(2.3, 10, 8), 0, 16.2, 0.2);
  skull.scale.set(1, 1.15, 0.95);
  add(new THREE.SphereGeometry(0.35, 6, 5), -0.7, 16.5, 1.6, dark);
  add(new THREE.SphereGeometry(0.35, 6, 5), 0.7, 16.5, 1.6, dark);
  for (let i = 0; i < 4; i++) {
    const rib = add(new THREE.TorusGeometry(2.1 - i * 0.15, 0.16, 4, 10, Math.PI), 0, 12.2 - i * 1.15, 0.4);
    rib.rotation.y = Math.PI / 2;
    rib.rotation.x = Math.PI / 2;
  }
  add(new THREE.BoxGeometry(7, 0.7, 1.2), 0, 13.2, 0);
  add(new THREE.CylinderGeometry(0.45, 0.4, 7, 5), -3.2, 11, 0).rotation.z = 0.35;
  add(new THREE.CylinderGeometry(0.45, 0.4, 7, 5), 3.2, 11, 0).rotation.z = -0.35;
  add(new THREE.CylinderGeometry(0.5, 0.45, 8, 5), -1.3, 4.2, 0);
  add(new THREE.CylinderGeometry(0.5, 0.45, 8, 5), 1.3, 4.2, 0);
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.userData.kind = "skeleton";
  wrap.userData.bob = g;
  return wrap;
}

function syncActors(view, dt) {
  const seen = new Set();
  const touch = (key, factory, x, z, facing, moving, attacking, dead, flash) => {
    seen.add(key);
    let obj = actors.get(key);
    if (!obj) {
      obj = factory();
      if (!obj) return;
      actorGroup.add(obj);
      actors.set(key, obj);
    }
    const prevX = obj.userData.px;
    const prevZ = obj.userData.pz;
    const dist = prevX != null ? Math.hypot(x - prevX, z - prevZ) : 0;
    const shifted = prevX != null && dist > 0.35;
    const speed = dt > 0 ? dist / dt : 0;
    obj.userData.px = x;
    obj.userData.pz = z;
    const life = !!obj.userData.lifeClips;
    const posedDeath = dead && life && !!actionNamed(obj.userData.actions, "death");
    const moved = moving || shifted;
    let loco = locomotionKind(moved, speed, prevX != null);
    if (!life && loco === "run") loco = "walk";
    let clip = attacking ? "attack" : loco;
    let once = !!attacking;
    let restart = false;
    if (life && !dead && attacking && !obj.userData.attackLatch) {
      const names = combatClipNames(obj.userData.style);
      const index = obj.userData.attackCursor || 0;
      const clipName = names[index % names.length];
      const atk = obj.userData.actions && obj.userData.actions[clipName];
      obj.userData.attackUntil = view.time + (atk ? atk.getClip().duration : 0.4);
      restart = true;
    }
    obj.userData.attackLatch = life && !!attacking;
    if (life && !dead && flash > 0 && !obj.userData.hitLatch && actionNamed(obj.userData.actions, "hit")) {
      const hit = actionNamed(obj.userData.actions, "hit");
      obj.userData.hitUntil = view.time + hit.getClip().duration;
      obj.userData.hitRestart = true;
    }
    obj.userData.hitLatch = life && flash > 0;
    if (dead) {
      obj.userData.attackUntil = 0;
      obj.userData.hitUntil = 0;
    }
    if (posedDeath) {
      clip = "death";
      once = true;
      restart = false;
    } else if (life && !dead && (obj.userData.attackUntil || 0) > view.time) {
      clip = "attack";
      once = true;
    } else if (life && !dead && (obj.userData.hitUntil || 0) > view.time) {
      clip = "hit";
      once = true;
      restart = !!obj.userData.hitRestart;
      obj.userData.hitRestart = false;
    }
    // A real death clip falls on its own. The tip-over is only for models without one.
    obj.position.set(x, dead && !posedDeath ? 2 : 0, z);
    obj.rotation.y = Math.PI / 2 - (facing || 0) + (obj.userData.yaw || 0);
    obj.rotation.z = dead && !posedDeath ? 1.15 : 0;
    playClip(obj, clip, dt, once, restart);
    if (obj.userData.kind === "rat" || obj.userData.kind === "skeleton") animateBob(obj, view.time, moving || shifted);
    if (flash > 0) flashActor(obj, flash);
  };

  for (const player of view.players.values()) {
    const pos = player.id === view.selfId ? view.ghost : { x: player.rx ?? player.x, y: player.ry ?? player.y };
    const moving = player.id === view.selfId ? !!view.selfMoving : !!player.moving;
    const attacking = (player.id === view.selfId ? view.localAnim : player.anim || 0) > 0;
    const templateName = player.classId === WARRIOR_CLASS ? "orc" : "knight";
    const tint = templateName === "orc" ? 0xffffff : STYLE_TINT[player.style] || STYLE_TINT.sword;
    const desat = templateName === "orc" ? 0.04 : 0.1;
    const key = "p:" + player.id;
    let existing = actors.get(key);
    if (existing && existing.userData.template !== templateName) {
      actorGroup.remove(existing);
      actors.delete(key);
    } else if (existing && existing.userData.lifeClips && existing.userData.style !== player.style) {
      applyWeaponStyle(existing, player.style);
      existing.userData.style = player.style;
      existing.userData.attackCursor = 0;
    } else if (existing && existing.userData.style !== player.style) {
      actorGroup.remove(existing);
      actors.delete(key);
    }
    touch(
      key,
      () => spawnCharacter(templateName, tint, player.style, 42, desat),
      pos.x,
      pos.y,
      player.facing || 0,
      moving,
      attacking,
      !!player.dead,
      templateName === "orc" ? player.flash || 0 : 0,
    );
  }
  for (const npc of view.map.npcs) {
    touch(
      "n:" + npc.id,
      () => spawnCharacter("bram", 0xfff6ee, null, 42, 0.06),
      npc.x,
      npc.y,
      Math.sin(view.time * 0.3) * 0.4,
      false,
      false,
      false,
      0,
    );
  }
  for (const enemy of view.enemies.values()) {
    const kind = enemy.kind === "grave_rat" ? "rat" : enemy.kind === "crypt_warden" ? "warden" : "bandit";
    touch(
      "e:" + enemy.id,
      () => {
        if (kind === "rat") return makeRat();
        if (kind === "warden") return spawnCharacter("ogre", 0x7a6880, "club", 78, 0.48);
        return spawnCharacter("knight", 0xc09080, "bandit", 40, 0.28);
      },
      enemy.rx ?? enemy.x,
      enemy.ry ?? enemy.y,
      enemy.facing || 0,
      false,
      enemy.windup > 0,
      false,
      enemy.flash || 0,
    );
  }
  for (const minion of view.minions.values()) {
    touch(
      "m:" + minion.id,
      () => makeSkeleton(),
      minion.rx ?? minion.x,
      minion.ry ?? minion.y,
      minion.facing || 0,
      false,
      false,
      false,
      0,
    );
  }
  for (const [key, obj] of actors) {
    if (seen.has(key)) continue;
    actorGroup.remove(obj);
    actors.delete(key);
  }
}

function spawnCharacter(templateName, tint, weapon, height, desat) {
  if (templates[templateName] === undefined) return null;
  const src = templates[templateName];
  if (!src) return makeFallback(tint, height);
  const model = src.animations && src.animations.length ? cloneScene(src) : src.clone(true);
  if (src.animations && src.animations.length) stripAndBind(model, src);
  const wrap = new THREE.Group();
  wrap.add(model);
  const mats = gradeMeshes(model, tint, desat);
  const setGearSlot = setupGear(model);
  const fitted = height * (MODEL_SIZE[templateName] || 1);
  // Weapons stick out past the body, so the idle body is fitted with every
  // Weapon_* mesh left out. MODEL_SIZE then scales that height. Feet stay down.
  if (hasBakedWeapon(model)) fitIdleBody(model, fitted);
  else fitHeight(model, fitted);
  if (weapon === "bandit") addCape(model);
  // The orc already holds the baked sword, daggers, bow, staff, wand, or axe.
  // A second procedural weapon would float in that hand.
  if (!hasBakedWeapon(model)) attachWeapon(model, weapon === "bandit" ? "sword" : weapon, tint);
  if (templateName === "orc") {
    applyWeaponStyle(wrap, weapon);
    poseClip(model, clipFor(weapon, "idle"));
  }
  wrap.userData.mixer = model.userData.mixer || null;
  wrap.userData.actions = model.userData.actions || null;
  wrap.userData.action = model.userData.action || null;
  wrap.userData.clip = model.userData.clip || null;
  wrap.userData.style = weapon;
  wrap.userData.attackCursor = 0;
  wrap.userData.template = templateName;
  wrap.userData.lifeClips = templateName === "orc";
  wrap.userData.setGearSlot = setGearSlot;
  wrap.userData.mats = mats;
  wrap.userData.bob = model;
  return wrap;
}

export function setGearSlot(actor, slot, equipped) {
  const fn = actor && actor.userData && actor.userData.setGearSlot;
  if (!fn) return false;
  return fn(slot, equipped);
}

function isHeldWeapon(node) {
  return isWeaponObject(node);
}

// Leave the skeleton on the first frame of a clip so the fitted height matches
// the pose players see, not the bind pose.
function poseClip(model, name) {
  const actions = model.userData.actions || {};
  const action = actions[name] || actionNamed(actions, name);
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

// Height of the posed body, ignoring a weapon that is parented to the hand.
// Mesh nodes from meshopt carry a tiny scale; updateMatrixWorld has to run
// first or the skinned vertices and that scale do not agree.
function bodyBounds(model) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  model.traverse((obj) => {
    if (!obj.isMesh || isHeldWeapon(obj)) return;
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

function withoutWeapons(obj, measure) {
  const held = [];
  obj.traverse((node) => {
    if (node !== obj && isHeldWeapon(node) && !(node.parent && isHeldWeapon(node.parent))) held.push(node);
  });
  const detached = [];
  for (const node of held) {
    if (!node.parent) continue;
    detached.push({ node, parent: node.parent });
    node.parent.remove(node);
  }
  try {
    return measure();
  } finally {
    for (const item of detached) item.parent.add(item.node);
  }
}

function fitIdleBody(model, height) {
  poseClip(model, "idle");
  const box = withoutWeapons(model, () => bodyBounds(model));
  const h = Math.max(0.001, box.max.y - box.min.y);
  const s = height / h;
  model.scale.setScalar(s);
  model.position.set((-(box.min.x + box.max.x) / 2) * s, -box.min.y * s, (-(box.min.z + box.max.z) / 2) * s);
  model.userData.baseY = model.position.y;
  model.updateMatrixWorld(true);
}

function stripAndBind(model, src) {
  const clips = (src.animations || []).map((clip) => {
    const tracks = clip.tracks.filter((track) => {
      const name = track.name;
      if (name.startsWith("Pivot") || name.startsWith("rig.")) return false;
      return true;
    });
    const next = new THREE.AnimationClip(clip.name, clip.duration, tracks);
    if (clip.userData) next.userData = { ...clip.userData };
    return next;
  });
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of clips) actions[clip.name] = mixer.clipAction(clip);
  model.userData.mixer = mixer;
  model.userData.actions = actions;
}

function gradeMeshes(root, tint, desat) {
  const mats = [];
  root.traverse((child) => {
    if (!child.isMesh) return;
    const prev = child.material;
    const map = prev && prev.map ? prev.map : null;
    const normalMap = prev && prev.normalMap ? prev.normalMap : null;
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    const mat = makeToonMaterial({ color: tint, map, normalMap, desat });
    if (prev && prev.side != null) mat.side = prev.side;
    child.material = mat;
    child.castShadow = true;
    child.receiveShadow = true;
    mats.push(mat);
  });
  root.userData.mats = mats;
  return mats;
}

function attachWeapon(model, kind, tint) {
  if (!kind || kind === "club") {
    const hand = model.getObjectByName("hand_R");
    if (kind === "club" && hand) {
      const club = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.1, 6), toonMat(0x4a3424, tiled(maps.wood, 1), 0.15));
      club.position.set(0, 0.45, 0);
      hand.add(club);
    }
    return;
  }
  const right = model.getObjectByName("hand_R");
  const left = model.getObjectByName("hand_L");
  const put = (hand, obj) => {
    if (!hand) return;
    obj.position.set(0.02, 0.06, 0.04);
    obj.rotation.set(1.2, 0.2, 0.4);
    hand.add(obj);
  };
  if (kind === "sword" || kind === "dual") {
    put(right, makeBlade(0.72, tint));
    if (kind === "dual") put(left, makeBlade(0.6, tint));
    return;
  }
  if (kind === "bow" && right) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.02, 6, 12, Math.PI), toonMat(0x6a4a30, null, 0.15));
    bow.rotation.z = Math.PI / 2;
    put(right, bow);
    return;
  }
  if ((kind === "magic" || kind === "necro") && right) {
    const staff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.045, 1.35, 6),
      toonMat(kind === "necro" ? 0x8a9078 : 0x3a2870, null, 0.1),
    );
    const gem = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 6),
      new THREE.MeshBasicMaterial({ color: kind === "necro" ? 0xb8ffc8 : 0xe4d8ff }),
    );
    gem.position.y = 0.72;
    staff.add(gem);
    put(right, staff);
  }
}

function makeBlade(len, tint) {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, len, 0.014), new THREE.MeshBasicMaterial({ color: 0xd5dbe2 }));
  blade.position.y = len * 0.42;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.04), toonMat(tint, null, 0.1));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.16, 6), toonMat(0x2a1812, null, 0.1));
  grip.position.y = -0.1;
  g.add(blade, guard, grip);
  return g;
}

function addCape(model) {
  const chest = model.getObjectByName("chest") || model.getObjectByName("spine2");
  if (!chest) return;
  const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.9), toonMat(0x3a1418, null, 0.15));
  cape.position.set(0, -0.15, -0.16);
  cape.castShadow = true;
  chest.add(cape);
}

function playClip(obj, name, dt, once, restart) {
  const mixer = obj.userData.mixer;
  if (mixer) mixer.update(dt);
  const actions = obj.userData.actions;
  if (!actions) return;
  const orcStyle = obj.userData.lifeClips ? obj.userData.style : null;
  const next = pickAction(actions, name, orcStyle, obj, restart);
  const clipName = next ? next.getClip().name : name;
  if (next && (obj.userData.clip !== clipName || restart)) {
    const prev = obj.userData.action;
    if (prev && prev !== next) prev.fadeOut(0.12);
    next.reset().fadeIn(0.12).play();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = !!once;
    obj.userData.action = next;
    obj.userData.clip = clipName;
  }
  // A bow clip keys the string. Any other clip leaves the last draw in place.
  if (obj.userData.lifeClips && shouldResetBowDraw(obj.userData.clip)) resetBowDraw(obj);
}

function pickAction(actions, kind, orcStyle, actor, restart) {
  if (orcStyle) {
    const clipName = kind === "attack" ? nextAttackClip(orcStyle, actor, restart) : clipFor(orcStyle, kind);
    if (clipName && actions[clipName]) return actions[clipName];
  }
  const entries = Object.entries(actions);
  const lower = entries.map(([key, action]) => [key.toLowerCase(), action]);
  const find = (pred) => {
    const hit = lower.find(([key]) => pred(key));
    return hit ? hit[1] : null;
  };
  if (kind === "attack") return find((key) => key === "attack") || find((key) => key.includes("attack") && !key.includes("root"));
  if (kind === "walk") return find((key) => key === "walk") || find((key) => key.includes("walk") && !key.includes("root"));
  if (kind === "run") return find((key) => key === "run") || find((key) => key.includes("run") && !key.includes("root"));
  if (kind === "hit") return find((key) => key === "hit");
  if (kind === "death") return find((key) => key === "death");
  return find((key) => key === "idle") || find((key) => key.includes("idle")) || (entries[0] && entries[0][1]);
}

function nextAttackClip(style, actor, restart) {
  const names = combatClipNames(style);
  if (!restart && actor && names.includes(actor.userData.clip)) return actor.userData.clip;
  const index = actor?.userData.attackCursor || 0;
  const name = names[index % names.length];
  if (restart && actor) actor.userData.attackCursor = index + 1;
  return name;
}

function actionNamed(actions, kind) {
  if (!actions) return null;
  const hit = Object.entries(actions).find(([key]) => key.toLowerCase() === kind);
  return hit ? hit[1] : null;
}

function animateBob(obj, time, moving) {
  const inner = obj.userData.bob;
  if (!inner) return;
  inner.position.y = (moving ? Math.abs(Math.sin(time * 16)) * 0.8 : Math.sin(time * 2) * 0.25) + (inner.userData.baseY || 0);
  if (obj.userData.kind === "rat") inner.rotation.x = moving ? Math.sin(time * 14) * 0.18 : 0;
}

function flashActor(obj, flash) {
  const mats = obj.userData.mats || [];
  for (const mat of mats) {
    mat.emissive.setHex(0xfff4e8);
    mat.emissiveIntensity = Math.min(0.85, flash * 4);
  }
}

function syncDrops(view, dt) {
  const seen = new Set();
  for (const drop of view.drops) {
    seen.add(drop.id);
    let obj = drops.get(drop.id);
    if (!obj) {
      obj = makeDrop(drop);
      fxGroup.add(obj);
      drops.set(drop.id, obj);
    }
    obj.position.set(drop.x, 0, drop.y);
    obj.userData.gem.rotation.y += dt * 2.2;
    obj.userData.gem.position.y = 6 + Math.sin(view.time * 3 + drop.x) * 0.8;
  }
  for (const [id, obj] of drops) {
    if (seen.has(id)) continue;
    fxGroup.remove(obj);
    drops.delete(id);
  }
}

function makeDrop(drop) {
  const tier = drop.veryRare ? "unique" : drop.rarity;
  const spec = BEAM[tier] || BEAM.common;
  const color = new THREE.Color(RARITY_COLORS[drop.rarity] || "#ffffff");
  const g = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 3.4, spec.h, 8, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: tier === "common" ? 0.4 : 0.78, side: THREE.DoubleSide, depthWrite: false }),
  );
  beam.position.y = spec.h / 2;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(3.2, 0), new THREE.MeshBasicMaterial({ color }));
  gem.position.y = 7;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(7, 14), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.4;
  g.add(beam, gem, pool);
  g.userData.gem = gem;
  return g;
}

function syncShots(view) {
  const now = performance.now();
  const seen = new Set();
  (view.projectiles || []).forEach((pr, index) => {
    const id = pr.id || "s" + index;
    seen.add(id);
    let obj = shots.get(id);
    if (!obj) {
      const color = pr.style === "necro" ? 0xb8ffc8 : pr.style === "magic" ? 0xe4d8ff : pr.style === "bolt" ? 0xd090ff : 0xf0e2c0;
      obj = new THREE.Mesh(new THREE.SphereGeometry(pr.style === "magic" ? 4 : 2.2, 10, 8), new THREE.MeshBasicMaterial({ color }));
      fxGroup.add(obj);
      shots.set(id, obj);
    }
    const age = Math.min(0.05, (now - (pr.at || now)) / 1000);
    obj.position.set(pr.x + pr.vx * age, 12, pr.y + pr.vy * age);
  });
  for (const [id, obj] of shots) {
    if (seen.has(id)) continue;
    fxGroup.remove(obj);
    shots.delete(id);
  }
}

function syncFx(view) {
  let used = 0;
  for (const part of view.particles) {
    if (part.kind === "text") continue;
    const blob = blobPool[used] || makeBlob();
    if (!blob.parent) fxGroup.add(blob);
    blobPool[used] = blob;
    used += 1;
    const lift = (part.lift || 0) / 1.2;
    blob.position.set(part.x, 4 + lift, part.y);
    blob.visible = true;
    blob.material.color.set(part.color || "#ffffff");
    blob.material.opacity = Math.max(0, part.life / (part.max || 1));
    const size = part.kind === "ring" ? (part.grow || 40) * (1 - part.life / (part.max || 1)) : part.size || 3;
    if (part.kind === "ring") {
      blob.scale.set(Math.max(0.2, size / 3), 0.15, Math.max(0.2, size / 3));
      blob.position.y = 1;
    } else {
      const s = (part.size || 3) * (part.kind === "blood" ? 1.4 : 1);
      blob.scale.set(s, s, s);
    }
  }
  for (let i = used; i < blobPool.length; i++) blobPool[i].visible = false;
}

function makeBlob() {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  return new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat);
}

function makeFallback(color, height) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(6, height * 0.45, 6, 10), toonMat(color, null, 0.2));
  mesh.position.y = height * 0.45;
  mesh.castShadow = true;
  const wrap = new THREE.Group();
  wrap.add(mesh);
  wrap.userData.mats = [mesh.material];
  return wrap;
}

function placeMarker(mesh, point, map, filled) {
  if (!point || !map) {
    mesh.visible = false;
    return;
  }
  const col = Math.floor(point.x / map.tileSize);
  const row = Math.floor(point.y / map.tileSize);
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  mesh.position.set((col + 0.5) * map.tileSize, 1.2, (row + 0.5) * map.tileSize);
  mesh.material.color.set(filled ? 0xffd060 : 0xe0c48c);
}

function paintLabels(view) {
  clearLabels();
  const ctx = labelCtx;
  ctx.font = "13px Georgia, serif";
  ctx.textAlign = "center";
  const put = (wx, wy, lift, draw) => {
    const p = worldToScreen(wx, wy, view.camera.x, view.camera.y, viewW, viewH);
    draw(p.x, p.y - lift);
  };
  for (const npc of view.map.npcs) {
    put(npc.x, npc.y, 92 * LIFT, (x, y) => {
      ctx.fillStyle = "#f0e6d0";
      ctx.fillText("Bram", x, y);
      ctx.fillStyle = "#a89880";
      ctx.font = "11px Georgia, serif";
      ctx.fillText("Quartermaster", x, y + 14);
      ctx.font = "13px Georgia, serif";
      if (view.you && !view.you.gotKit) {
        ctx.fillStyle = "#ffd060";
        ctx.font = "bold 18px Georgia, serif";
        ctx.fillText("!", x, y - 18 + Math.sin(view.time * 4) * 3);
        ctx.font = "13px Georgia, serif";
      }
    });
  }
  for (const player of view.players.values()) {
    const pos = player.id === view.selfId ? view.ghost : { x: player.rx ?? player.x, y: player.ry ?? player.y };
    put(pos.x, pos.y, 78 * LIFT, (x, y) => {
      const label = `${player.name}  ${player.level}`;
      const w = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(x - w / 2 - 5, y - 13, w + 10, 16);
      ctx.fillStyle = player.id === view.selfId ? "#f3e6c8" : "#d5c7a4";
      ctx.fillText(label, x, y);
      if (player.hp < player.maxHp || player.id === view.selfId) bar(ctx, x, y + 8, 42, player.hp / player.maxHp, "#8d2e2e");
    });
  }
  for (const enemy of view.enemies.values()) {
    if (!(enemy.boss || enemy.hp < enemy.maxHp || enemy.id === view.focusId)) continue;
    const def = view.enemyDefs[enemy.kind];
    const lift = (enemy.boss ? 120 : enemy.kind === "grave_rat" ? 42 : 78) * LIFT;
    put(enemy.rx ?? enemy.x, enemy.ry ?? enemy.y, lift, (x, y) => {
      ctx.fillStyle = enemy.boss ? "#e2c0f0" : enemy.nameColor || "#e4d8c4";
      ctx.fillText(def?.name || enemy.kind, x, y);
      let barY = y + 8;
      if (enemy.affixes?.length) {
        ctx.font = "11px Georgia, serif";
        ctx.fillStyle = enemy.nameColor || "#c8beb0";
        ctx.fillText(enemy.affixes.join(" · "), x, y + 14);
        ctx.font = "13px Georgia, serif";
        barY = y + 22;
      }
      bar(ctx, x, barY, enemy.boss ? 64 : 40, enemy.hp / enemy.maxHp, enemy.boss ? "#7a3ea8" : "#8d2e2e");
    });
  }
  for (const drop of view.drops) {
    const color = RARITY_COLORS[drop.rarity] || "#fff";
    const def = view.itemsById[drop.itemId];
    const label = def ? def.name : drop.itemId;
    const lines = [label, ...(drop.rolls || []).map((roll) => roll.text).filter(Boolean)];
    const stagger = (hash(Math.round(drop.x), Math.round(drop.y) + label.length) % 4) * 16;
    put(drop.x, drop.y, 36 + stagger + (lines.length - 1) * 12, (x, y) => {
      ctx.font = "13px Georgia, serif";
      const widths = lines.map((line, index) => {
        ctx.font = index === 0 ? "13px Georgia, serif" : "11px Georgia, serif";
        return ctx.measureText(line).width;
      });
      const w = Math.max(...widths);
      const height = 16 + (lines.length - 1) * 13;
      ctx.fillStyle = "rgba(8,6,8,0.82)";
      ctx.fillRect(x - w / 2 - 4, y - 13, w + 8, height);
      lines.forEach((line, index) => {
        ctx.font = index === 0 ? "13px Georgia, serif" : "11px Georgia, serif";
        ctx.fillStyle = index === 0 ? color : "#f0e2c8";
        ctx.fillText(line, x, y + index * 13);
      });
      ctx.font = "13px Georgia, serif";
    });
  }
  for (const part of view.particles) {
    if (part.kind !== "text") continue;
    put(part.x, part.y, 36 + (part.rise || 0), (x, y) => {
      ctx.globalAlpha = Math.max(0, part.life / (part.max || 1));
      ctx.font = "bold 15px Georgia, serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.8)";
      ctx.strokeText(part.text, x, y);
      ctx.fillStyle = part.color || "#fff";
      ctx.fillText(part.text, x, y);
      ctx.globalAlpha = 1;
    });
  }
  if (view.showMinimap) paintMinimap(view);
  paintSign(view);
}

function paintSign(view) {
  if (!view.ghost || !view.ghost.ready) return;
  let near = null;
  let best = 78;
  for (const prop of view.map.props) {
    if (prop.kind !== "sign" || !prop.text) continue;
    const d = Math.hypot(prop.x - view.ghost.x, prop.y - view.ghost.y);
    if (d < best) {
      near = prop;
      best = d;
    }
  }
  if (!near) return;
  const p = worldToScreen(near.x, near.y, view.camera.x, view.camera.y, viewW, viewH);
  const lines = near.text.split("\n");
  labelCtx.font = "13px Georgia, serif";
  const width = Math.max(...lines.map((line) => labelCtx.measureText(line).width)) + 16;
  const top = p.y - lines.length * 16 - 48;
  labelCtx.fillStyle = "rgba(12, 8, 10, 0.92)";
  labelCtx.fillRect(p.x - width / 2, top, width, lines.length * 16 + 12);
  labelCtx.strokeStyle = "#8a7044";
  labelCtx.strokeRect(p.x - width / 2, top, width, lines.length * 16 + 12);
  labelCtx.fillStyle = "#f0e2c8";
  labelCtx.textAlign = "center";
  lines.forEach((line, i) => labelCtx.fillText(line, p.x, top + 16 + i * 16));
}

function paintMinimap(view) {
  const { map } = view;
  const fit = Math.max(map.cols, map.rows);
  const scale = Math.max(1, Math.min(3, Math.floor(168 / fit)));
  const step = map.cols > 80 ? 2 : 1;
  const mw = map.cols * scale;
  const mh = map.rows * scale;
  const ox = viewW - mw - 14;
  const oy = 64;
  const ctx = labelCtx;
  if (view.zoneName) {
    ctx.font = "12px Georgia, serif";
    ctx.textAlign = "right";
    ctx.fillStyle = "#f3e6c8";
    ctx.fillText(view.zoneName, ox + mw, oy - 8);
  }
  ctx.fillStyle = "rgba(8, 6, 10, 0.82)";
  ctx.fillRect(ox - 4, oy - 4, mw + 8, mh + 8);
  ctx.strokeStyle = "#c4a46a";
  ctx.strokeRect(ox - 4, oy - 4, mw + 8, mh + 8);
  for (let row = 0; row < map.rows; row += step) {
    for (let col = 0; col < map.cols; col += step) {
      const tile = map.tiles[row * map.cols + col];
      ctx.fillStyle = tile === T.STONE ? "#5a574e" : tile === T.WALL ? "#2a241e" : tile === T.WATER ? "#1a3848" : tile === T.CRYPT ? "#3a2430" : tile === T.PATH || tile === T.BRIDGE ? "#6a5040" : tile === T.GRAVE ? "#4a4038" : "#243222";
      ctx.fillRect(ox + col * scale, oy + row * scale, scale * step, scale * step);
    }
  }
  const dot = (wx, wy, color, r) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + (wx / map.tileSize) * scale - r, oy + (wy / map.tileSize) * scale - r, r * 2, r * 2);
  };
  for (const prop of map.props || []) {
    if (prop.kind === "exit") dot(prop.x, prop.y, "#e0b040", 2);
  }
  for (const enemy of view.enemies.values()) dot(enemy.x, enemy.y, enemy.boss ? "#d070ff" : "#c45050", enemy.boss ? 2 : 1);
  for (const player of view.players.values()) {
    const pos = player.id === view.selfId ? view.ghost : player;
    dot(pos.x, pos.y, player.id === view.selfId ? "#ffd060" : "#8ec8ff", 2);
  }
}

function bar(ctx, x, y, w, ratio, color) {
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.fillRect(x - w / 2, y, w, 5);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y, Math.max(0, w * ratio), 5);
}

function clearLabels() {
  labelCtx.clearRect(0, 0, viewW, viewH);
}

function loadTextures() {
  const loader = new THREE.TextureLoader();
  let left = Object.keys(TEX_URLS).length;
  for (const [name, url] of Object.entries(TEX_URLS)) {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4;
        maps[name] = tex;
        left -= 1;
        if (left === 0 && mapRef) buildTerrain(mapRef);
      },
      undefined,
      () => {
        left -= 1;
        if (left === 0 && mapRef) buildTerrain(mapRef);
      },
    );
  }
}

function loadModels() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const names = Object.keys(MODEL_URLS);
  let left = names.length;
  for (const name of names) {
    loader.load(
      MODEL_URLS[name],
      (gltf) => {
        templates[name] = gltf.scene;
        templates[name].animations = gltf.animations;
        const defs = (gltf.parser && gltf.parser.json && gltf.parser.json.animations) || [];
        for (const clip of gltf.animations) {
          const row = defs.find((def) => def.name === clip.name);
          if (row && row.extras) clip.userData = { ...row.extras };
        }
        if (name === "log") barkMap = firstMap(gltf.scene);
        finishModel(left);
        left -= 1;
      },
      undefined,
      () => {
        templates[name] = null;
        left -= 1;
        finishModel(left);
      },
    );
  }
}

function finishModel(leftAfter) {
  if (leftAfter !== 1) return;
  if (mapRef) buildProps(mapRef);
  buildTitleBits();
}

function buildTitleBits() {
  while (titleGroup.children.length) titleGroup.remove(titleGroup.children[0]);
  if (templates.statue) {
    const stone = templates.statue.clone(true);
    gradeMeshes(stone, 0xc8c0b4, 0.2);
    const wrap = new THREE.Group();
    wrap.add(stone);
    fitHeight(stone, 42);
    wrap.position.set(-70, 0, 20);
    titleGroup.add(wrap);
  }
  const figure = spawnCharacter("knight", STYLE_TINT.sword, "sword", 40, 0.18);
  if (figure) {
    figure.position.set(0, 0, 0);
    titleGroup.add(figure);
    const idle = figure.userData.actions && (figure.userData.actions.Idle || figure.userData.actions.idle);
    if (idle) idle.play();
  }
}

function firstMap(root) {
  let map = null;
  root.traverse((child) => {
    if (!map && child.isMesh && child.material && child.material.map) map = child.material.map;
  });
  return map;
}

function tiled(map, repeat) {
  if (!map) return null;
  const key = `${map.uuid}:${repeat}`;
  if (shared.has(key)) return shared.get(key);
  const tex = map.clone();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  shared.set(key, tex);
  return tex;
}

function toonMat(color, map, desat) {
  const key = `${color}|${map ? map.uuid : "flat"}|${desat}`;
  if (shared.has(key)) return shared.get(key);
  const mat = makeToonMaterial({ color, map, desat });
  shared.set(key, mat);
  return mat;
}

function fitHeight(obj, height) {
  obj.scale.setScalar(1);
  obj.position.set(0, 0, 0);
  obj.updateWorldMatrix(true, true);
  const box = withoutWeapons(obj, () => new THREE.Box3().setFromObject(obj));
  const h = Math.max(0.001, box.max.y - box.min.y);
  const s = height / h;
  obj.scale.setScalar(s);
  obj.position.set((-(box.min.x + box.max.x) / 2) * s, -box.min.y * s, (-(box.min.z + box.max.z) / 2) * s);
  obj.userData.baseY = obj.position.y;
}

function fitMax(obj, size) {
  obj.scale.setScalar(1);
  obj.position.set(0, 0, 0);
  obj.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(obj);
  const span = new THREE.Vector3();
  box.getSize(span);
  const m = Math.max(span.x, span.y, span.z, 0.001);
  const s = size / m;
  obj.scale.setScalar(s);
  obj.position.set((-(box.min.x + box.max.x) / 2) * s, -box.min.y * s, (-(box.min.z + box.max.z) / 2) * s);
  obj.userData.baseY = obj.position.y;
}

function wallKind(map, col, row) {
  const around = [at(map, col, row + 1), at(map, col + 1, row), at(map, col - 1, row), at(map, col, row - 1)];
  if (around.includes(T.CRYPT)) return "crypt";
  if (around.includes(T.STONE)) return "town";
  return "wild";
}

function at(map, col, row) {
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null;
  return map.tiles[row * map.cols + col];
}

function tileUnder(map, x, y) {
  if (!map) return null;
  return at(map, Math.floor(x / map.tileSize), Math.floor(y / map.tileSize));
}

function colorHex(drop) {
  return RARITY_COLORS[drop.rarity] || "#ffffff";
}

function hash(col, row) {
  return (Math.imul(col, 374761393) ^ Math.imul(row, 668265263)) >>> 0;
}
