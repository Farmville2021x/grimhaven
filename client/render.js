// Draws Grimhaven as solid 3D models from the same angled view as before.
// The server still uses flat x,y. This file only turns those into a picture.
// Characters and props are free Kenney models. The grave rat is built here
// from simple shapes so it matches the toon ink look.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneScene } from "three/addons/utils/SkeletonUtils.js";
import { T } from "/shared/tiles.js";
import { RARITY_COLORS } from "/shared/codex.js";
import { SCALE, cameraEye, worldToScreen } from "./iso.js";

const EYE = cameraEye();
const BACK = new THREE.Vector3(EYE.x, EYE.y, EYE.z);

const BEAM = {
  common: { h: 42, light: 8 },
  magic: { h: 78, light: 14 },
  rare: { h: 120, light: 22 },
  unique: { h: 190, light: 36 },
};

const MODEL_URLS = {
  human: "/models/human.glb",
  keeper: "/models/keeper.glb",
  zombie: "/models/zombie.glb",
  vampire: "/models/vampire.glb",
  skeleton: "/models/skeleton.glb",
  cross: "/models/gravestone-cross.glb",
  round: "/models/gravestone-round.glb",
  pine: "/models/pine.glb",
  lantern: "/models/lantern.glb",
  fire: "/models/fire.glb",
  stall: "/models/stall.glb",
  banner: "/models/banner.glb",
  sword: "/models/sword.glb",
  spear: "/models/spear.glb",
};

const STYLE_PALETTE = {
  sword: { body: 0x9a3030, skin: 0xe0b090, legs: 0x2a1814 },
  dual: { body: 0x8a5428, skin: 0xe0b090, legs: 0x2a1c12 },
  bow: { body: 0x2f6a3c, skin: 0xd8a888, legs: 0x1a2418 },
  magic: { body: 0x3a3278, skin: 0xe4c0a4, legs: 0x1a1430 },
  necro: { body: 0x1c4a40, skin: 0xc8b8a4, legs: 0x101816 },
};

let renderer;
let scene;
let camera;
let clockTime = 0;
let ramp;
let outlineMaterial;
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
let modelsReady = false;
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
let ringMesh;
let cursorMesh;
let goalMesh;

export function initRenderer(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setClearColor(0x07060a, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07060a, 0.0016);
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 4000);

  ramp = makeRamp();
  outlineMaterial = makeOutlineMaterial();

  hemi = new THREE.HemisphereLight(0xb8b8c8, 0x3a2820, 0.85);
  scene.add(hemi);
  keyLight = new THREE.DirectionalLight(0xfff0d8, 1.65);
  keyLight.position.set(-80, 140, -40);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 500;
  keyLight.shadow.bias = -0.0008;
  scene.add(keyLight);
  scene.add(keyLight.target);
  playerLight = new THREE.PointLight(0xffd2a4, 900, 340, 2);
  scene.add(playerLight);
  for (let i = 0; i < 10; i++) {
    const light = new THREE.PointLight(0xffaa55, 0, 200, 2);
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

  const ringGeo = new THREE.RingGeometry(12, 15, 4);
  ringGeo.rotateX(-Math.PI / 2);
  ringGeo.rotateY(Math.PI / 4);
  cursorMesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xe0c48c, side: THREE.DoubleSide }));
  cursorMesh.visible = false;
  worldGroup.add(cursorMesh);
  goalMesh = new THREE.Mesh(ringGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xffd060, side: THREE.DoubleSide }));
  goalMesh.visible = false;
  worldGroup.add(goalMesh);

  labelCanvas = document.getElementById("labels");
  labelCtx = labelCanvas.getContext("2d");

  loadModels();
}

export function resizeRenderer(w, h, ratio) {
  viewW = w;
  viewH = h;
  dpr = ratio || 1;
  if (!renderer) return;
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  const halfW = w / (2 * SCALE);
  const halfH = h / (2 * SCALE);
  camera.left = -halfW;
  camera.right = halfW;
  camera.top = halfH;
  camera.bottom = -halfH;
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  labelCanvas.width = Math.floor(w * dpr);
  labelCanvas.height = Math.floor(h * dpr);
  labelCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

export function buildGround(map) {
  mapRef = map;
  buildTerrain(map);
  if (modelsReady) buildProps(map);
  return { ready: true };
}

export function drawTitle(time) {
  if (!renderer) return;
  worldGroup.visible = false;
  titleGroup.visible = true;
  const bob = Math.sin(time * 0.6) * 18;
  aimCamera(0 + bob, 0, 0, time);
  renderer.render(scene, camera);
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
  placeMarker(cursorMesh, view.cursor, view.map, false);
  placeMarker(goalMesh, view.moveTo, view.map, true);
  renderer.render(scene, camera);
  paintLabels(view);
}

function aimCamera(x, z, shake, time) {
  const jx = shake ? Math.sin(time * 46) * 7 * Math.min(1, shake / 0.18) : 0;
  const jz = shake ? Math.cos(time * 38) * 5 * Math.min(1, shake / 0.18) : 0;
  const tx = x + jx;
  const tz = z + jz;
  camera.position.set(tx + BACK.x * 220, BACK.y * 220, tz + BACK.z * 220);
  camera.up.set(0, 1, 0);
  camera.lookAt(tx, 0, tz);
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  keyLight.position.set(tx - 90, 150, tz - 50);
  keyLight.target.position.set(tx, 0, tz);
  keyLight.target.updateMatrixWorld();
  const shadow = keyLight.shadow.camera;
  shadow.left = -220;
  shadow.right = 220;
  shadow.top = 220;
  shadow.bottom = -220;
  shadow.updateProjectionMatrix();
}

function tuneMood(view) {
  const tile = tileUnder(view.map, view.camera.x, view.camera.y);
  const crypt = tile === T.CRYPT;
  hemi.intensity = crypt ? 0.28 : 0.85;
  keyLight.intensity = crypt ? 0.7 : 1.55;
  scene.fog.density = crypt ? 0.0034 : 0.0015;
  if (view.ghost && view.ghost.ready && !(view.you && view.you.dead)) {
    playerLight.position.set(view.ghost.x, 18, view.ghost.y);
    playerLight.intensity = crypt ? 1400 : 900;
    playerLight.distance = crypt ? 360 : 300;
    playerLight.color.set(view.you && view.you.style === "necro" ? 0xb8ffc8 : view.you && view.you.style === "magic" ? 0xd2c4ff : 0xffd2a4);
    playerLight.visible = true;
  } else {
    playerLight.visible = false;
  }
  let n = 0;
  const add = (x, y, color, intensity, distance) => {
    if (n >= extraLights.length) return;
    const light = extraLights[n++];
    light.visible = true;
    light.position.set(x, 12, y);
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
      const flick = 0.85 + Math.sin(view.time * 14 + entry.prop.x) * 0.12;
      const fire = entry.prop.kind === "fire";
      add(entry.prop.x, entry.prop.y, fire ? 0xff6a28 : 0xffa040, (fire ? 700 : 480) * flick, fire ? 220 : 180);
    }
  }
  for (const pr of view.projectiles || []) {
    if (n >= extraLights.length) break;
    const color = pr.style === "necro" ? 0x9dffb8 : pr.style === "magic" || pr.style === "bolt" ? 0xc090ff : 0;
    if (!color) continue;
    add(pr.x, pr.y, color, 400, 120);
  }
  for (const drop of view.drops || []) {
    if (n >= extraLights.length) break;
    if (drop.rarity !== "unique" && drop.rarity !== "rare" && !drop.veryRare) continue;
    add(drop.x, drop.y, colorHex(drop), drop.veryRare || drop.rarity === "unique" ? 700 : 360, 140);
  }
  for (let i = n; i < extraLights.length; i++) extraLights[i].visible = false;
}

function buildTerrain(map) {
  while (terrainGroup.children.length) terrainGroup.remove(terrainGroup.children[0]);
  const buckets = {
    grass: [],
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
      else buckets.grass.push([x, z]);
    }
  }
  const floors = {
    grass: 0x4e6a32,
    path: 0x8a5a38,
    stone: 0xb4aa9c,
    water: 0x2a7a90,
    crypt: 0x5a3858,
    bridge: 0x8a5a38,
    well: 0x9a9488,
  };
  for (const [name, color] of Object.entries(floors)) {
    addTileLayer(buckets[name], color, name === "water" ? 3 : 7, name === "water" ? -1.2 : 0);
  }
  addTileLayer(buckets.wallTown, 0xd2c4ae, 34, 17, true);
  addTileLayer(buckets.wallCrypt, 0x6a4870, 40, 20, true);
  addTileLayer(buckets.wallWild, 0x6e7c64, 30, 15, true);
  }

function addTileLayer(spots, color, height, y, wall) {
  if (!spots.length) return;
  const geo = new THREE.BoxGeometry(wall ? 31 : 32, height, wall ? 31 : 32);
  const ink = new THREE.MeshBasicMaterial({ color: 0x100c10 });
  const inkMesh = new THREE.InstancedMesh(geo, ink, spots.length);
  const fill = new THREE.InstancedMesh(geo, toon(color), spots.length);
  fill.castShadow = !!wall;
  fill.receiveShadow = true;
  inkMesh.frustumCulled = false;
  fill.frustumCulled = false;
  const dummy = new THREE.Object3D();
  spots.forEach(([x, z], i) => {
    dummy.position.set(x, y - 0.6, z);
    dummy.scale.set(1.08, 1, 1.08);
    dummy.updateMatrix();
    inkMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y, z);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    fill.setMatrixAt(i, dummy.matrix);
  });
  inkMesh.instanceMatrix.needsUpdate = true;
  fill.instanceMatrix.needsUpdate = true;
  terrainGroup.add(inkMesh);
  terrainGroup.add(fill);
}

function buildProps(map) {
  while (propGroup.children.length) propGroup.remove(propGroup.children[0]);
  const ts = map.tileSize;
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const tile = map.tiles[row * map.cols + col];
      const x = (col + 0.5) * ts;
      const z = (row + 0.5) * ts;
      const yaw = ((hash(col, row) % 4) * Math.PI) / 2;
      if (tile === T.GRAVE) dropProp(hash(col, row) % 2 ? "round" : "cross", x, z, 22, yaw);
      else if (tile === T.TREE) dropProp(hash(col, row) % 2 ? "pine" : "pine", x, z, 56, yaw);
      else if (tile === T.WELL) propGroup.add(makeWell(x, z));
    }
  }
  for (const prop of map.props) {
    if (prop.kind === "torch") dropProp("lantern", prop.x, prop.y, 20, 0);
    else if (prop.kind === "fire") dropProp("fire", prop.x, prop.y, 16, 0);
    else if (prop.kind === "stall") dropProp("stall", prop.x, prop.y, 28, 0.4);
    else if (prop.kind === "banner") dropProp("banner", prop.x, prop.y, 42, 0);
    else if (prop.kind === "sign") propGroup.add(makeSign(prop.x, prop.y));
  }
  buildTitleBits();
}

const PROP_COLORS = {
  pine: 0x2f5a32,
  cross: 0xb4b0a6,
  round: 0xa8a49a,
  lantern: 0x5a4632,
  fire: 0xc45a28,
  stall: 0x8a3030,
  banner: 0x9a2428,
};

function dropProp(name, x, z, height, yaw) {
  const src = templates[name];
  if (!src) return;
  const obj = src.clone(true);
  toonizeProp(obj, PROP_COLORS[name] || 0xc8b8a0);
  const wrap = new THREE.Group();
  wrap.add(obj);
  fitHeight(obj, height);
  wrap.position.set(x, 0, z);
  wrap.rotation.y = yaw;
  propGroup.add(wrap);
}

function makeWell(x, z) {
  const g = new THREE.Group();
  const stone = toon(0x8a8478);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(10, 11, 8, 8), stone);
  ring.position.y = 4;
  ring.castShadow = true;
  const water = new THREE.Mesh(new THREE.CircleGeometry(7, 8), new THREE.MeshBasicMaterial({ color: 0x143038 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 8.2;
  const postL = new THREE.Mesh(new THREE.BoxGeometry(2, 14, 2), stone);
  postL.position.set(-8, 12, 0);
  const postR = postL.clone();
  postR.position.x = 8;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(20, 2, 6), toon(0x8a3030));
  roof.position.y = 20;
  g.add(ring, water, postL, postR, roof);
  g.position.set(x, 0, z);
  return g;
}

function makeSign(x, z) {
  const g = new THREE.Group();
  const wood = toon(0x6a5038);
  const post = new THREE.Mesh(new THREE.BoxGeometry(2, 16, 2), wood);
  post.position.y = 8;
  const board = new THREE.Mesh(new THREE.BoxGeometry(16, 10, 1.4), toon(0x8a6844));
  board.position.y = 16;
  g.add(post, board);
  g.position.set(x, 0, z);
  return g;
}

function makeRat() {
  const g = new THREE.Group();
  const fur = toon(0x6a4030);
  const dark = toon(0x3a2418);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), fur);
  body.scale.set(1.35, 0.72, 0.85);
  body.position.y = 0.7;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), toon(0x7a4c38));
  head.position.set(1.05, 0.85, 0);
  head.castShadow = true;
  const earGeo = new THREE.ConeGeometry(0.18, 0.35, 5);
  const earL = new THREE.Mesh(earGeo, dark);
  earL.position.set(0.85, 1.25, 0.28);
  const earR = earL.clone();
  earR.position.z = -0.28;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
  eye.position.set(1.45, 0.95, 0.18);
  const eye2 = eye.clone();
  eye2.position.z = -0.18;
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.4, 5), dark);
  tail.rotation.z = Math.PI / 2.4;
  tail.position.set(-1.3, 0.55, 0);
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.45, 0.16), dark);
    leg.position.set(i < 2 ? 0.45 : -0.45, 0.22, i % 2 ? 0.35 : -0.35);
    legs.push(leg);
    g.add(leg);
  }
  g.add(body, head, earL, earR, eye, eye2, tail);
  addOutline(body);
  addOutline(head);
  g.userData.kind = "rat";
  g.userData.legs = legs;
  g.userData.tail = tail;
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.scale.setScalar(7.5);
  wrap.userData.kind = "rat";
  wrap.userData.legs = legs;
  wrap.userData.tail = tail;
  wrap.userData.mixer = null;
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
    const shifted = prevX != null && Math.hypot(x - prevX, z - prevZ) > 0.35;
    obj.userData.px = x;
    obj.userData.pz = z;
    obj.position.set(x, dead ? 2 : 0, z);
    obj.rotation.y = Math.PI / 2 - (facing || 0);
    obj.rotation.z = dead ? 1.15 : 0;
    playClip(obj, attacking ? "attack" : moving || shifted ? "walk" : "idle", dt, attacking);
    if (obj.userData.kind === "rat") animateRat(obj, view.time, moving || shifted);
    if (flash > 0) flashActor(obj, flash);
  };

  for (const player of view.players.values()) {
    const pos = player.id === view.selfId ? view.ghost : { x: player.rx ?? player.x, y: player.ry ?? player.y };
    const moving = player.id === view.selfId ? !!view.selfMoving : !!player.moving;
    const attacking = (player.id === view.selfId ? view.localAnim : player.anim || 0) > 0;
    touch(
      "p:" + player.id,
      () => spawnCharacter("human", STYLE_PALETTE[player.style] || STYLE_PALETTE.sword, player.style, 36),
      pos.x,
      pos.y,
      player.facing || 0,
      moving,
      attacking,
      !!player.dead,
      0,
    );
    const obj = actors.get("p:" + player.id);
    if (obj && obj.userData.style !== player.style) {
      actorGroup.remove(obj);
      actors.delete("p:" + player.id);
    }
  }
  for (const npc of view.map.npcs) {
    touch("n:" + npc.id, () => spawnCharacter("keeper", { body: 0x6a5438, skin: 0xd8b090, legs: 0x3a2c1c }, null, 36), npc.x, npc.y, Math.sin(view.time * 0.3) * 0.4, false, false, false, 0);
  }
  for (const enemy of view.enemies.values()) {
    const kind = enemy.kind === "grave_rat" ? "rat" : enemy.kind === "crypt_warden" ? "warden" : "bandit";
    touch(
      "e:" + enemy.id,
      () => {
        if (kind === "rat") return makeRat();
        if (kind === "warden") return spawnCharacter("vampire", { body: 0x3a1868, skin: 0x1a1020, legs: 0x140c18, horns: true }, "spear", 58);
        return spawnCharacter("zombie", { body: 0x6a2430, skin: 0xc4a080, legs: 0x2a1418 }, "sword", 36);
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
      () => spawnCharacter("skeleton", { body: 0xe6e0d4, skin: 0xe6e0d4, legs: 0xc8c2b4 }, "sword", 30),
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

function spawnCharacter(templateName, palette, weapon, height) {
  const src = templates[templateName];
  if (!src) return makeFallback(palette.body, height);
  const model = cloneScene(src);
  stripAndBind(model, src);
  const wrap = new THREE.Group();
  wrap.add(model);
  paintCharacter(model, palette);
  const box = new THREE.Box3().setFromObject(model);
  const h = Math.max(0.001, box.max.y - box.min.y);
  const s = height / h;
  model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  wrap.scale.setScalar(s);
  attachWeapon(model, weapon, palette);
  if (palette.horns) addHorns(model);
  wrap.userData.mixer = model.userData.mixer;
  wrap.userData.actions = model.userData.actions;
  wrap.userData.style = weapon;
  wrap.userData.mats = model.userData.mats;
  return wrap;
}

function stripAndBind(model, srcGltf) {
  const clips = (srcGltf.animations || []).map((clip) => {
    const tracks = clip.tracks.filter((track) => !(track.name.startsWith("root") && track.name.endsWith(".position")));
    return new THREE.AnimationClip(clip.name, clip.duration, tracks);
  });
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of clips) {
    const action = mixer.clipAction(clip);
    actions[clip.name] = action;
  }
  model.userData.mixer = mixer;
  model.userData.actions = actions;
  model.userData.clipSource = srcGltf;
}

function paintCharacter(root, palette) {
  const meshes = [];
  root.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  const mats = [];
  for (const mesh of meshes) {
    const name = (mesh.name || "").toLowerCase();
    let color = palette.body;
    if (name.includes("head")) color = palette.skin;
    else if (name.includes("leg")) color = palette.legs || palette.body;
    else if (name.includes("arm")) color = palette.skin;
    const mat = toon(color);
    mesh.material = mat;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mats.push(mat);
    addOutline(mesh);
  }
  root.userData.mats = mats;
}

function attachWeapon(model, kind, palette) {
  if (!kind) return;
  const right = model.getObjectByName("arm-right");
  const left = model.getObjectByName("arm-left");
  const host = right || model;
  if (kind === "spear" && templates.spear) {
    host.add(fitWeapon(templates.spear, 0.9));
    return;
  }
  if (kind === "sword" || kind === "dual") {
    if (templates.sword) host.add(fitWeapon(templates.sword, 0.72));
    if (kind === "dual" && left && templates.sword) left.add(fitWeapon(templates.sword, 0.62));
    return;
  }
  if (kind === "bow") {
    const bow = new THREE.Group();
    const limb = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 4, 10, Math.PI), toon(0x6a4a30));
    limb.rotation.z = Math.PI / 2;
    bow.add(limb);
    bow.position.set(0, 0.15, 0.05);
    host.add(bow);
    return;
  }
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.15, 5), toon(kind === "necro" ? 0x8a9078 : 0x3a2870));
  staff.position.set(0.05, 0.15, 0.05);
  const gem = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 6),
    new THREE.MeshBasicMaterial({ color: kind === "necro" ? 0xb8ffc8 : 0xe4d8ff }),
  );
  gem.position.y = 0.62;
  staff.add(gem);
  host.add(staff);
  if (palette) {
    /* palette keeps the staff call signature stable for style swaps */
  }
}

function fitWeapon(src, length) {
  const obj = src.clone(true);
  obj.traverse((child) => {
    if (!child.isMesh) return;
    child.material = toon(0xd5d8dc);
    child.castShadow = true;
  });
  const box = new THREE.Box3().setFromObject(obj);
  const size = Math.max(0.001, box.max.y - box.min.y, box.max.x - box.min.x);
  obj.scale.setScalar(length / size);
  obj.position.set(0.02, 0.22, 0.08);
  obj.rotation.z = 0.4;
  return obj;
}

function addHorns(model) {
  const head = model.getObjectByName("head") || model.getObjectByName("head-mesh");
  if (!head) return;
  const geo = new THREE.ConeGeometry(0.07, 0.32, 5);
  const mat = toon(0xe4dcc8);
  const left = new THREE.Mesh(geo, mat);
  left.position.set(-0.12, 0.22, 0.02);
  left.rotation.z = 0.5;
  const right = left.clone();
  right.position.x = 0.12;
  right.rotation.z = -0.5;
  head.add(left, right);
}

function playClip(obj, name, dt, once) {
  const mixer = obj.userData.mixer;
  if (mixer) mixer.update(dt);
  const actions = obj.userData.actions;
  if (!actions) return;
  const clipName = name === "attack" ? "attack-melee-right" : name === "walk" ? "walk" : "idle";
  const next = actions[clipName] || actions.idle || actions.static;
  if (!next || obj.userData.clip === clipName) return;
  const prev = obj.userData.action;
  if (prev && prev !== next) prev.fadeOut(0.12);
  next.reset().fadeIn(0.12).play();
  next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
  next.clampWhenFinished = !!once;
  obj.userData.action = next;
  obj.userData.clip = clipName;
}

function animateRat(obj, time, moving) {
  const legs = obj.userData.legs || [];
  legs.forEach((leg, i) => {
    leg.rotation.x = moving ? Math.sin(time * 14 + i) * 0.7 : Math.sin(time * 2 + i) * 0.08;
  });
  if (obj.userData.tail) obj.userData.tail.rotation.y = Math.sin(time * 6) * 0.4;
}

function flashActor(obj, flash) {
  const mats = obj.userData.mats || [];
  for (const mat of mats) {
    mat.emissive = mat.emissive || new THREE.Color();
    mat.emissive.setHex(0xffffff);
    mat.emissiveIntensity = Math.min(0.8, flash * 4);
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
    new THREE.CylinderGeometry(1.1, 3.4, spec.h, 6, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: tier === "common" ? 0.35 : 0.72, side: THREE.DoubleSide, depthWrite: false }),
  );
  beam.position.y = spec.h / 2;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(3.2, 0), new THREE.MeshBasicMaterial({ color }));
  gem.position.y = 7;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(7, 12), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false }));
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
      obj = new THREE.Mesh(new THREE.SphereGeometry(pr.style === "magic" ? 4 : 2.2, 8, 6), new THREE.MeshBasicMaterial({ color }));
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
    const color = part.color || "#ffffff";
    blob.material.color.set(color);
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
  return new THREE.Mesh(new THREE.SphereGeometry(1, 6, 5), mat);
}

function makeFallback(color, height) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(6, height * 0.45, 4, 8), toon(color));
  mesh.position.y = height * 0.45;
  mesh.castShadow = true;
  const wrap = new THREE.Group();
  wrap.add(mesh);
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
  ctx.font = "12px Georgia, serif";
  ctx.textAlign = "center";
  const put = (wx, wy, lift, draw) => {
    const p = worldToScreen(wx, wy, view.camera.x, view.camera.y, viewW, viewH);
    draw(p.x, p.y - lift);
  };
  for (const npc of view.map.npcs) {
    put(npc.x, npc.y, 78, (x, y) => {
      ctx.fillStyle = "#f0e6d0";
      ctx.fillText("Bram", x, y);
      ctx.fillStyle = "#a89880";
      ctx.font = "10px Georgia, serif";
      ctx.fillText("Quartermaster", x, y + 12);
      ctx.font = "12px Georgia, serif";
      if (view.you && !view.you.gotKit) {
        ctx.fillStyle = "#ffd060";
        ctx.font = "bold 16px Georgia, serif";
        ctx.fillText("!", x, y - 16 + Math.sin(view.time * 4) * 3);
        ctx.font = "12px Georgia, serif";
      }
    });
  }
  for (const player of view.players.values()) {
    const pos = player.id === view.selfId ? view.ghost : { x: player.rx ?? player.x, y: player.ry ?? player.y };
    put(pos.x, pos.y, 64, (x, y) => {
      const label = `${player.name}  ${player.level}`;
      const w = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(x - w / 2 - 4, y - 12, w + 8, 14);
      ctx.fillStyle = player.id === view.selfId ? "#f3e6c8" : "#d5c7a4";
      ctx.fillText(label, x, y);
      if (player.hp < player.maxHp || player.id === view.selfId) bar(ctx, x, y + 8, 36, player.hp / player.maxHp, "#8d2e2e");
    });
  }
  for (const enemy of view.enemies.values()) {
    if (!(enemy.boss || enemy.hp < enemy.maxHp || enemy.id === view.focusId)) continue;
    const def = view.enemyDefs[enemy.kind];
    const lift = enemy.boss ? 96 : enemy.kind === "grave_rat" ? 36 : 62;
    put(enemy.rx ?? enemy.x, enemy.ry ?? enemy.y, lift, (x, y) => {
      ctx.fillStyle = enemy.boss ? "#e2c0f0" : "#e4d8c4";
      ctx.fillText(def?.name || enemy.kind, x, y);
      bar(ctx, x, y + 8, enemy.boss ? 52 : 34, enemy.hp / enemy.maxHp, enemy.boss ? "#7a3ea8" : "#8d2e2e");
    });
  }
  for (const drop of view.drops) {
    const color = RARITY_COLORS[drop.rarity] || "#fff";
    const def = view.itemsById[drop.itemId];
    const label = def ? def.name : drop.itemId;
    const stagger = (hash(Math.round(drop.x), Math.round(drop.y) + label.length) % 3) * 14;
    put(drop.x, drop.y, 28 + stagger, (x, y) => {
      ctx.font = "12px Georgia, serif";
      const w = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(8,6,8,0.78)";
      ctx.fillRect(x - w / 2 - 4, y - 12, w + 8, 15);
      ctx.fillStyle = color;
      ctx.fillText(label, x, y);
    });
  }
  for (const part of view.particles) {
    if (part.kind !== "text") continue;
    put(part.x, part.y, 30 + (part.rise || 0), (x, y) => {
      ctx.globalAlpha = Math.max(0, part.life / (part.max || 1));
      ctx.font = "bold 14px Georgia, serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.75)";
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
  const top = p.y - lines.length * 16 - 36;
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
  const scale = 3;
  const mw = map.cols * scale;
  const mh = map.rows * scale;
  const ox = viewW - mw - 14;
  const oy = 64;
  const ctx = labelCtx;
  ctx.fillStyle = "rgba(8, 6, 10, 0.82)";
  ctx.fillRect(ox - 4, oy - 4, mw + 8, mh + 8);
  ctx.strokeStyle = "#c4a46a";
  ctx.strokeRect(ox - 4, oy - 4, mw + 8, mh + 8);
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const tile = map.tiles[row * map.cols + col];
      ctx.fillStyle = tile === T.STONE ? "#5a574e" : tile === T.WALL ? "#2a241e" : tile === T.WATER ? "#1a3848" : tile === T.CRYPT ? "#3a2430" : tile === T.PATH || tile === T.BRIDGE ? "#6a5040" : "#243222";
      ctx.fillRect(ox + col * scale, oy + row * scale, scale, scale);
    }
  }
  const dot = (wx, wy, color, r) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + (wx / map.tileSize) * scale - r, oy + (wy / map.tileSize) * scale - r, r * 2, r * 2);
  };
  for (const enemy of view.enemies.values()) dot(enemy.x, enemy.y, enemy.boss ? "#d070ff" : "#c45050", enemy.boss ? 2 : 1);
  for (const player of view.players.values()) {
    const pos = player.id === view.selfId ? view.ghost : player;
    dot(pos.x, pos.y, player.id === view.selfId ? "#ffd060" : "#8ec8ff", 2);
  }
}

function bar(ctx, x, y, w, ratio, color) {
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(x - w / 2, y, w, 4);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y, Math.max(0, w * ratio), 4);
}

function clearLabels() {
  labelCtx.clearRect(0, 0, viewW, viewH);
}

function loadModels() {
  const loader = new GLTFLoader();
  const names = Object.keys(MODEL_URLS);
  let left = names.length;
  for (const name of names) {
    fetch(MODEL_URLS[name])
      .then((res) => res.arrayBuffer())
      .then((buf) => new Promise((resolve, reject) => loader.parse(buf, "", resolve, reject)))
      .then((gltf) => {
        templates[name] = gltf.scene;
        templates[name].animations = gltf.animations;
        gltf.scene.animations = gltf.animations;
      })
      .catch(() => {
        templates[name] = null;
      })
      .finally(() => {
        left -= 1;
        if (left === 0) {
          modelsReady = true;
          if (mapRef) buildProps(mapRef);
          buildTitleBits();
        }
      });
  }
}

function buildTitleBits() {
  while (titleGroup.children.length) titleGroup.remove(titleGroup.children[0]);
  if (!templates.cross) return;
  for (let i = 0; i < 6; i++) {
    const stone = templates.cross.clone(true);
    toonizeProp(stone, PROP_COLORS.cross);
    const wrap = new THREE.Group();
    wrap.add(stone);
    fitHeight(stone, 28);
    const side = i < 3 ? -1 : 1;
    wrap.position.set(side * (380 + (i % 3) * 40), 0, (i % 3) * 48);
    titleGroup.add(wrap);
  }
  if (templates.vampire) {
    const figure = spawnCharacter("vampire", { body: 0x6a2434, skin: 0xe0b090, legs: 0x2a1418 }, "sword", 40);
    if (figure) {
      figure.position.set(0, 0, -6);
      titleGroup.add(figure);
      const idle = figure.userData.actions && figure.userData.actions.idle;
      if (idle) idle.play();
    }
  }
}

function toonizeProp(root, color) {
  const meshes = [];
  root.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  for (const mesh of meshes) {
    mesh.material = toon(color);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    addOutline(mesh);
  }
}

function fitHeight(obj, height) {
  obj.scale.setScalar(1);
  obj.position.set(0, 0, 0);
  obj.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(obj);
  const h = Math.max(0.001, box.max.y - box.min.y);
  const s = height / h;
  obj.scale.setScalar(s);
  obj.position.set((-(box.min.x + box.max.x) / 2) * s, -box.min.y * s, (-(box.min.z + box.max.z) / 2) * s);
}

function toon(color) {
  const mat = new THREE.MeshToonMaterial({ color, gradientMap: ramp });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float ink = step(0.88, fract(gl_FragCoord.y * 0.5));
       diffuseColor.rgb *= mix(1.0, 0.9, ink);
       #include <opaque_fragment>`,
    );
  };
  return mat;
}

function addOutline(mesh) {
  if (mesh.isSkinnedMesh) {
    const shell = new THREE.SkinnedMesh(mesh.geometry, outlineMaterial);
    shell.bind(mesh.skeleton, mesh.bindMatrix);
    shell.frustumCulled = false;
    shell.castShadow = false;
    mesh.parent.add(shell);
    return;
  }
  const shell = new THREE.Mesh(mesh.geometry, outlineMaterial);
  shell.castShadow = false;
  mesh.add(shell);
}

function makeOutlineMaterial() {
  const mat = new THREE.MeshBasicMaterial({ color: 0x07060a, side: THREE.BackSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       float ms = length(modelMatrix[0].xyz);
       transformed += normalize(normal) * (4.0 / max(ms, 0.001));`,
    );
  };
  return mat;
}

function makeRamp() {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 1;
  const g = canvas.getContext("2d");
  ["#3a3028", "#7a6248", "#e0c49a", "#fff8ee"].forEach((color, i) => {
    g.fillStyle = color;
    g.fillRect(i, 0, 1, 1);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function wallKind(map, col, row) {
  const around = [
    at(map, col, row + 1),
    at(map, col + 1, row),
    at(map, col - 1, row),
    at(map, col, row - 1),
  ];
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
