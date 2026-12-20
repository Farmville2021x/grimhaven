// Draws Grimhaven from the same angled view as before.
// The server still uses flat x,y. This file only turns those into a picture.
// Figures keep the colors painted into their own textures. Light is soft:
// a warm sun, a cool fill, and torch light. No ink, no toon bands.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneScene } from "three/addons/utils/SkeletonUtils.js";
import { T, isSolid } from "/shared/tiles.js";
import { RARITY_COLORS } from "/shared/codex.js";
import { enemyIsTrivial, enemyNameplate } from "/shared/balance.js";
import { stepActor } from "./animate.js";
import { attachBladeClips, bladeClipFor, isBladeGem } from "./blade-skills.js";
import { clearBladeFx, initBladeFx, spawnBladeFx, syncKnifeShots, updateBladeFx } from "./bladefx.js";
import { fitIdleBody } from "./fit-body.js";
import { setupGear } from "./gear.js";
import { CAMERA_DIST, FOV, SCALE, cameraEye, screenToWorld, setCameraFrame, worldToScreen } from "./iso.js";
import { worldToMinimap } from "/shared/minimap.js";
import { SHADOW_MAP_SIZE, fitShadowCamera, snapShadowFocus } from "./shadow-fit.js";
import { assetUrl } from "./asset-url.js";
import { applySouthGateOpacity, isSouthYardGate, southGateOpacity } from "./gate-fade.js";
import { createLoadGate } from "./model-load.js";
import {
  applyTextureBudget,
  capSceneMaps,
  classifyGpu,
  markMapsDirty,
  readGpuInfo,
} from "./tex-budget.js";
import { ACTORS, BONE_CAGE_FX_URL, BONE_VOLLEY_URL, CHARNEL_FX_URL, NECRO_CLIPS_URL, PROP_URLS, SKELETON_ARROW_URL, SOUL_DRAIN_FX_URL, SPAWN_FX_URL, lookForEnemy, lookForMinion, lookForNpc, modelUrls, resolveClassLook, risenMinionRig, styleForLook, titleModelUrls } from "./looks.js";
import { createNecroFx } from "./necro-fx.js";
import { measureStep } from "./motion.js";
import { stepTownNpc, townNpcAim } from "./npc-anim.js";
import {
  applyWeaponStyle,
  clipFor,
  equippedWeaponStyle,
  hasBakedWeapon,
  keepClipExtras,
  resolveWeaponStyle,
} from "./orc-weapons.js";
import { tracksForRig } from "./rig-clips.js";
import { bindReadySkillClips, markOrcSkeleton, registerSkillClips, SKILL_CLIP_URL } from "./skill-clips.js";
import { adoptFxScene, FX_URLS, syncSpellShots, tickSpellFx } from "./skillfx.js";
import {
  UNIQUE_DROP_SCALE,
  applyGlowPulse,
  attachUniqueFlask,
  attachUniqueModel,
  collectGlow,
  findHandSocket,
  findHipSocket,
  glowPhase,
  normalizeVisual,
  restoreBuiltInWeapons,
  suppressBuiltInWeapons,
} from "./uniques.js";

const EYE = cameraEye();
const BACK = new THREE.Vector3(EYE.x, EYE.y, EYE.z);
const LIFT = SCALE / 1.35;

const BEAM = {
  common: { h: 42, light: 8 },
  magic: { h: 78, light: 14 },
  rare: { h: 120, light: 22 },
  unique: { h: 190, light: 36 },
};

const TEX_URLS = {
  grass: "/textures/grass.png",
  mud: "/textures/mud.png",
  path: "/textures/dirt.png",
  stone: "/textures/cobble.png",
  wall: "/textures/crypt.png",
  crypt: "/textures/crypt.png",
  cryptFloor: "/textures/crypt_flag_albedo.jpg",
  cryptFlag: "/textures/crypt_flag_albedo.jpg",
  cryptFlagN: "/textures/crypt_flag_normal.jpg",
  cryptFlagR: "/textures/crypt_flag_rough.png",
  cryptFlagAO: "/textures/crypt_flag_ao.png",
  cryptFlagH: "/textures/crypt_flag_height.png",
  cryptMortar: "/textures/crypt_mortar_albedo.jpg",
  cryptMortarN: "/textures/crypt_mortar_normal.jpg",
  cryptMortarR: "/textures/crypt_mortar_rough.png",
  cryptMortarAO: "/textures/crypt_mortar_ao.png",
  cryptWall: "/textures/crypt_wall_albedo.jpg",
  cryptWallN: "/textures/crypt_wall_normal.jpg",
  cryptWallR: "/textures/crypt_wall_rough.png",
  cryptWallAO: "/textures/crypt_wall_ao.png",
  cryptMoss: "/textures/crypt_moss_albedo.jpg",
  cryptMossN: "/textures/crypt_moss_normal.jpg",
  wood: "/textures/wood.png",
  moss: "/textures/moss.png",
  graveyard: "/textures/yard_earth_albedo.jpg",
  yardEarthN: "/textures/yard_earth_normal.jpg",
  yardEarthR: "/textures/yard_earth_rough.png",
  yardEarthH: "/textures/yard_earth_height.png",
  yardPath: "/textures/yard_path_albedo.jpg",
  yardPathN: "/textures/yard_path_normal.jpg",
  yardPathR: "/textures/yard_path_rough.png",
  yardPathH: "/textures/yard_path_height.png",
  yardMoss: "/textures/yard_moss_albedo.jpg",
  yardMossH: "/textures/yard_moss_height.png",
  yardStone: "/textures/yard_stone_albedo.jpg",
  yardStoneN: "/textures/yard_stone_normal.jpg",
  yardStoneR: "/textures/yard_stone_rough.png",
  yardStoneH: "/textures/yard_stone_height.png",
  barrowEarth: "/textures/barrow_earth_albedo.jpg",
  barrowEarthN: "/textures/barrow_earth_normal.jpg",
  barrowEarthR: "/textures/barrow_earth_rough.png",
  barrowEarthH: "/textures/barrow_earth_height.png",
  barrowPath: "/textures/barrow_path_albedo.jpg",
  barrowPathN: "/textures/barrow_path_normal.jpg",
  barrowPathR: "/textures/barrow_path_rough.png",
  barrowPathH: "/textures/barrow_path_height.png",
  barrowMoss: "/textures/barrow_moss_albedo.jpg",
  barrowMossH: "/textures/barrow_moss_height.png",
  barrowStone: "/textures/barrow_stone_albedo.jpg",
  barrowStoneN: "/textures/barrow_stone_normal.jpg",
  barrowStoneR: "/textures/barrow_stone_rough.png",
  barrowStoneH: "/textures/barrow_stone_height.png",
  cliff: "/textures/cliff.png",
  moor: "/textures/moor.png",
  millFlood: "/textures/mill_flood.png",
  townCobble: "/textures/town_cobble_albedo.jpg",
  townCobbleN: "/textures/town_cobble_normal.jpg",
  townCobbleR: "/textures/town_cobble_rough.png",
  townCobbleH: "/textures/town_cobble_height.png",
  townCobbleAO: "/textures/town_cobble_ao.png",
  townDirt: "/textures/town_dirt_albedo.jpg",
  townDirtN: "/textures/town_dirt_normal.jpg",
  townDirtR: "/textures/town_dirt_rough.png",
  townDirtH: "/textures/town_dirt_height.png",
  townDirtAO: "/textures/town_dirt_ao.png",
  townEarth: "/textures/town_earth_albedo.jpg",
  townEarthN: "/textures/town_earth_normal.jpg",
  townEarthR: "/textures/town_earth_rough.png",
  townEarthH: "/textures/town_earth_height.png",
  townEarthAO: "/textures/town_earth_ao.png",
  townMud: "/textures/town_mud_albedo.jpg",
  townMudN: "/textures/town_mud_normal.jpg",
  townMudR: "/textures/town_mud_rough.png",
  roadGrass: "/textures/road_grass_albedo.jpg",
  roadGrassN: "/textures/road_grass_normal.jpg",
  roadGrassR: "/textures/road_grass_rough.png",
  roadGrassH: "/textures/road_grass_height.png",
  roadMud: "/textures/road_mud_albedo.jpg",
  roadMudN: "/textures/road_mud_normal.jpg",
  roadMudR: "/textures/road_mud_rough.png",
  roadMudH: "/textures/road_mud_height.png",
  roadBank: "/textures/road_bank_albedo.jpg",
  roadBankN: "/textures/road_bank_normal.jpg",
  roadBankR: "/textures/road_bank_rough.png",
  roadBankH: "/textures/road_bank_height.png",
  roadStone: "/textures/road_stone_albedo.jpg",
  roadStoneN: "/textures/road_stone_normal.jpg",
  roadStoneR: "/textures/road_stone_rough.png",
  roadStoneH: "/textures/road_stone_height.png",
  roadWaterN: "/textures/road_water_normal.jpg",
  townAtlas: "/models/env/kit_atlas_town.jpg",
  townAtlasN: "/models/env/kit_atlas_town_n.png",
  townAtlasR: "/models/env/kit_atlas_town_r.png",
};

let renderer;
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
let sunX = -70;
let sunZ = -36;
let camDist = 130;
// The 3D view used to lock onto the raw drawn position, so a one-unit
// reconciliation moved the whole picture. This follows that position.
let viewFocus = null;
let viewFocusMap = null;
let playerLight;
let rimLight;
let extraLights = [];
const templates = new Map();
const uniqueWaiters = new Map();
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
const portals = new Map();
const shots = new Map();
const blobPool = [];
const flames = [];
const smokes = [];
const ropes = [];
const shrineGems = [];
const warmSpots = [];
const markPool = [];
const shared = new Map();
let ringMesh;
let cursorMesh;
let goalMesh;
let titleFigure = null;
let titleTime = 0;
let portrait = { zoom: 1, lift: 0 };
let gpuBudget = classifyGpu();
const textureCache = new WeakMap();
const loadGate = createLoadGate();
let southGateRoot = null;
let southGateSpot = null;
let contextLost = false;

export function setPortrait(zoom, lift = 0) {
  portrait.zoom = zoom || 1;
  portrait.lift = lift || 0;
}

function installMetalEnvironment() {
  // A small dark-sky probe so plate armor can catch a steel highlight.
  // Without it, high metalness reads as a flat black cut-out.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1a222c);
  envScene.add(new THREE.HemisphereLight(0x93a6bc, 0x2a2218, 1.15));
  const key = new THREE.DirectionalLight(0xd5deea, 1.6);
  key.position.set(-2.4, 3.2, -1.6);
  envScene.add(key);
  const torch = new THREE.PointLight(0xffb070, 18, 16, 1.6);
  torch.position.set(1.8, 1.4, 1.2);
  envScene.add(torch);
  const rim = new THREE.DirectionalLight(0x8ea4c4, 0.7);
  rim.position.set(2.2, 1.6, 2.4);
  envScene.add(rim);
  const target = pmrem.fromScene(envScene, 0.06);
  scene.environment = target.texture;
  pmrem.dispose();
}

export function initRenderer(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  gpuBudget = classifyGpu(readGpuInfo(renderer));
  renderer.setClearColor(0x141820, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = gpuBudget.tier !== "software";
  renderer.shadowMap.type = gpuBudget.tier === "full" ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    contextLost = true;
  }, false);
  canvas.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    restoreGpuResources();
  }, false);

  scene = new THREE.Scene();
  installMetalEnvironment();
  scene.fog = new THREE.FogExp2(0x141820, 0.002);
  scene.background = new THREE.Color(0x141820);
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.8, 1600);

  hemi = new THREE.HemisphereLight(0x6e86b0, 0x2a2018, 0.38);
  scene.add(hemi);
  keyLight = new THREE.DirectionalLight(0xffd2a4, 0.42);
  keyLight.position.set(-80, 140, -40);
  keyLight.castShadow = gpuBudget.tier !== "software";
  keyLight.shadow.mapSize.set(gpuBudget.shadowMapSize || SHADOW_MAP_SIZE, gpuBudget.shadowMapSize || SHADOW_MAP_SIZE);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 420;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.04;
  scene.add(keyLight);
  scene.add(keyLight.target);
  playerLight = new THREE.PointLight(0x9eb4d4, 0, 90, 2);
  scene.add(playerLight);
  rimLight = new THREE.DirectionalLight(0xd5e2f2, 0);
  rimLight.position.set(70, 90, 80);
  scene.add(rimLight);
  scene.add(rimLight.target);
  for (let i = 0; i < 14; i++) {
    const light = new THREE.PointLight(0xffaa55, 0, 150, 2);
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
  initBladeFx(fxGroup);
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

  labelCanvas = document.getElementById("labels");
  labelCtx = labelCanvas.getContext("2d");

  loadTextures();
  loadTitleModels();
  if (typeof window !== "undefined") window.__setPortrait = setPortrait;
}

export function resizeRenderer(w, h, ratio) {
  viewW = w;
  viewH = h;
  dpr = Math.min(ratio || 1, 1.2);
  if (!renderer) return;
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.fov = FOV;
  camera.updateProjectionMatrix();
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
  if (!renderer || contextLost) return;
  worldGroup.visible = false;
  titleGroup.visible = true;
  const dt = titleTime ? Math.min(0.05, Math.max(0, time - titleTime)) : 0.016;
  titleTime = time;
  if (titleFigure && titleFigure.userData.mixer) titleFigure.userData.mixer.update(dt);
  const bob = Math.sin(time * 0.6) * 10;
  camDist = CAMERA_DIST;
  camera.far = 1600;
  setCameraFrame(camDist, portrait.zoom, portrait.lift);
  aimCamera(bob, 0, 0, time);
  renderer.render(scene, camera);
  clearLabels();
}

// Critically damped exponential follow: no overshoot, about 22/sec, so a
// sprint lags by only a few units. A zone change or a real teleport snaps.
const VIEW_FOLLOW = 22;
const VIEW_SNAP = 180;

function followDrawn(x, y, dt, mapId, snap) {
  const zoneChanged = viewFocusMap != null && mapId != null && mapId !== viewFocusMap;
  const dx = viewFocus ? x - viewFocus.x : 0;
  const dy = viewFocus ? y - viewFocus.y : 0;
  const far = viewFocus ? Math.hypot(dx, dy) > VIEW_SNAP : true;
  if (!viewFocus || snap || zoneChanged || far || !(dt > 0)) {
    viewFocus = { x, y };
    viewFocusMap = mapId ?? viewFocusMap;
    return viewFocus;
  }
  const k = 1 - Math.exp(-VIEW_FOLLOW * dt);
  viewFocus.x += dx * k;
  viewFocus.y += dy * k;
  viewFocusMap = mapId ?? viewFocusMap;
  return viewFocus;
}

export function drawWorld(view) {
  if (!renderer || contextLost) return;
  titleGroup.visible = false;
  worldGroup.visible = true;
  const dt = view.frameDt > 0 ? view.frameDt : Math.min(0.05, Math.max(0, view.time - clockTime));
  clockTime = view.time;
  const raw = view.ghost && view.ghost.ready ? view.ghost : view.camera;
  const focus = followDrawn(raw.x, raw.y, dt, view.map && view.map.id, !!view.snapCamera);
  // Labels and clicks read view.camera. Keep them on the picture, not on
  // the slower stepCamera lag and not on the raw ghost.
  if (view.camera) {
    view.camera.x = focus.x;
    view.camera.y = focus.y;
  }
  const kitTown = view.map && view.map.art === "kit";
  const yard = view.map && view.map.art === "graveyard";
  const road = view.map && view.map.art === "road";
  const cryptZone = view.map && view.map.art === "crypt";
  const barrow = view.map && view.map.art === "barrow";
  const mill = view.map && view.map.art === "mill";
  const gallows = view.map && view.map.art === "gallows";
  // Front-left sun, so headstones, trunks, and the bridge face read instead of sitting in shadow.
  sunX = kitTown || yard || road || cryptZone || barrow || mill || gallows ? -60 : -70;
  sunZ = kitTown || yard || road || cryptZone || barrow || mill || gallows ? 40 : -36;
  // Perspective framing stays fixed. Distance sets how close the player reads,
  // and the far plane still clears the chapel roof and the crypt hall.
  camDist = CAMERA_DIST;
  camera.far = 1600;
  camera.near = 0.8;
  setCameraFrame(camDist, portrait.zoom, portrait.lift);
  aimCamera(focus.x, focus.y, view.shake || 0, view.time);
  tuneMood(view);
  pulseShrines(view.time, view.checkpoint);
  syncActors(view, dt);
  syncBladeFx(view, dt);
  syncCharnelFx(view);
  syncBoneCageFx(view);
  syncSoulDrainFx(view);
  syncDrops(view, dt);
  syncPortals(view, dt);
  pulseUniqueGlow(view.time);
  syncShots(view);
  necroEffects().update(dt, camera, (url) => templates.get(url) || null, view);
  tickSpellFx(dt, fxGroup, (id) => actors.get("p:" + id));
  syncFx(view);
  syncMarks(view);
  flickerFlames(view.time);
  placeMarker(cursorMesh, view.cursor, view.map, false);
  placeMarker(goalMesh, view.moveTo, view.map, true);
  fadeSouthGate(view);
  renderer.render(scene, camera);
  paintLabels(view);
  const selfActor = actors.get("p:" + view.selfId);
  if (selfActor && typeof window !== "undefined" && window.__grim) {
    window.__grim.gait = selfActor.userData.gait || "idle";
  }
}

function aimCamera(x, z, shake, time) {
  const jx = shake ? Math.sin(time * 46) * 4 * Math.min(1, shake / 0.18) : 0;
  const jz = shake ? Math.cos(time * 38) * 3 * Math.min(1, shake / 0.18) : 0;
  const tx = x + jx;
  const tz = z + jz;
  // Town roofs are tall. The old camera sat inside them, so the near plane
  // cut the cones and gables open and you looked into the shell. Pull back
  // along the same view axis (orthographic, so the ground does not move).
  const dist = camDist;
  const pull = dist / Math.max(0.01, portrait.zoom);
  camera.position.set(tx + BACK.x * pull, BACK.y * pull, tz + BACK.z * pull);
  camera.up.set(0, 1, 0);
  camera.lookAt(tx, portrait.lift, tz);
  camera.fov = FOV;
  camera.updateProjectionMatrix();
  const townSun = view.map && view.map.art === "kit";
  const roadSun = view.map && view.map.art === "road";
  keyLight.position.set(tx + (townSun ? -90 : sunX), townSun ? 58 : roadSun ? 52 : 120, tz + (townSun ? 48 : sunZ));
  keyLight.target.position.set(tx, 0, tz);
  keyLight.target.updateMatrixWorld();
  fitKeyShadow(tx, portrait.lift, tz);
}

const shadowRight = new THREE.Vector3();
const shadowUp = new THREE.Vector3();
const shadowDir = new THREE.Vector3();
const shadowLook = new THREE.Vector3();

function viewHalfExtents(lookX, lookZ) {
  let maxR = 1;
  let maxU = 1;
  const corners = [
    [0, 0],
    [viewW, 0],
    [0, viewH],
    [viewW, viewH],
  ];
  for (const [sx, sy] of corners) {
    const ground = screenToWorld(sx, sy, lookX, lookZ, viewW, viewH);
    const dx = ground.x - lookX;
    const dz = ground.y - lookZ;
    const right = Math.abs(dx * shadowRight.x + dz * shadowRight.z);
    const up = Math.abs(dx * shadowUp.x + dz * shadowUp.z);
    if (right > maxR) maxR = right;
    if (up > maxU) maxU = up;
  }
  return { w: maxR, h: maxU };
}

function fitKeyShadow(lookX, lookY, lookZ) {
  camera.updateMatrixWorld(true);
  shadowRight.setFromMatrixColumn(camera.matrixWorld, 0);
  shadowUp.setFromMatrixColumn(camera.matrixWorld, 1);
  shadowDir.setFromMatrixColumn(camera.matrixWorld, 2).negate();
  const half = viewHalfExtents(lookX, lookZ);
  const halfW = half.w;
  const halfH = half.h;
  if (!(halfW > 1 && halfH > 1)) return;
  const fit = fitShadowCamera({
    focus: keyLight.target.position,
    lightPosition: keyLight.position,
    look: shadowLook.set(lookX, lookY, lookZ),
    right: shadowRight,
    up: shadowUp,
    viewDir: shadowDir,
    halfW,
    halfH,
    mapSize: keyLight.shadow.mapSize.x,
  });
  const shadow = keyLight.shadow.camera;
  shadow.left = fit.left;
  shadow.right = fit.right;
  shadow.top = fit.top;
  shadow.bottom = fit.bottom;
  shadow.near = fit.near;
  shadow.far = fit.far;
  shadow.updateProjectionMatrix();
  if (fit.pull) keyLight.position.addScaledVector(fit.axisZ, fit.pull);
  snapShadowFocus(keyLight.position, keyLight.target.position, fit);
  keyLight.target.updateMatrixWorld();
  // Bias is in shadow-map units. Keep it about the same distance in the world
  // when the fitted depth changes with the window.
  keyLight.shadow.bias = -0.16 / Math.max(1, fit.far - fit.near);
}

function tuneMood(view) {
  const tile = tileUnder(view.map, view.camera.x, view.camera.y);
  const cryptZone = view.map && view.map.art === "crypt";
  const crypt = !cryptZone && tile === T.CRYPT;
  const kit = view.map && view.map.art === "kit";
  const yard = view.map && view.map.art === "graveyard";
  const road = view.map && view.map.art === "road";
  const barrow = view.map && view.map.art === "barrow";
  const mill = view.map && view.map.art === "mill";
  const gallows = view.map && view.map.art === "gallows";
  const town = kit || tile === T.STONE;
  // The graveyard is the first fight, so it stays a little brighter than the later wilds.
  // The road is moonlit country: cool fog, and warm light only from fires and lanterns.
  // The crypt is a cool slate hall. Braziers carry the warm pools.
  // The downs are a darker slate moor. The shrine and a few torches are the warm notes.
  // The mill hall is damp earth and timber. A dried riverbed runs under the fallen wheel.
  // Gallows Road is dusk-wood: cool fog, a dark lane, warm lanterns.
  // Town is an overcast sanctuary: cool sky, grounded shadows, warm firelight, still readable.
  const fog = gallows ? 0x1c2630 : mill ? 0x2a3330 : barrow ? 0x243444 : cryptZone ? 0x141c26 : road ? 0x243848 : yard ? 0x243444 : crypt ? 0x1a1824 : town ? 0x243140 : 0x243848;
  hemi.intensity = gallows ? 0.92 : mill ? 1.0 : barrow ? 0.92 : cryptZone ? 0.58 : road ? 0.96 : yard ? 0.94 : crypt ? 0.45 : town ? 0.78 : 0.85;
  hemi.color.set(gallows ? 0x96a8b8 : mill ? 0xd2c4ae : barrow ? 0x9aadc0 : cryptZone ? 0xb7c4dc : road ? 0xb4c8dc : yard ? 0x8aa0b4 : crypt ? 0x8a84b0 : town ? 0x6a7e96 : 0xa4c4ec);
  hemi.groundColor.set(gallows ? 0x241c16 : mill ? 0x3a2c20 : barrow ? 0x2a241c : cryptZone ? 0x3a3024 : road ? 0x2c2822 : yard ? 0x3a3228 : town ? 0x3a3228 : crypt ? 0x2c261e : 0x3a3026);
  keyLight.intensity = gallows ? 1.05 : mill ? 1.08 : barrow ? 1.10 : cryptZone ? 0.68 : road ? 1.22 : yard ? 1.12 : crypt ? 0.5 : town ? 1.08 : 1.05;
  if (rimLight) {
    rimLight.intensity = cryptZone ? 0.42 : town ? 0.22 : 0.15;
    rimLight.position.set(view.camera.x + 80, 110, view.camera.y + 70);
    rimLight.target.position.set(view.camera.x, 0, view.camera.y);
    rimLight.target.updateMatrixWorld();
  }
  keyLight.color.set(gallows ? 0xc3d0de : mill ? 0xffe2c4 : barrow ? 0xd0dae6 : cryptZone ? 0xe4eaf6 : road ? 0xd0deee : yard ? 0xc5d4e6 : crypt ? 0xd0c4e8 : town ? 0xc5d4e6 : 0xb7d4f4);
  if (renderer) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.fog.density = gallows ? 0.00132 : mill ? 0.00048 : barrow ? 0.00135 : cryptZone ? 0.00092 : road ? 0.00098 : yard ? 0.00105 : crypt ? 0.0024 : town ? 0.00118 : 0.00105;
  if (renderer) {
    renderer.toneMapping = town || cryptZone || yard || road || barrow ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    renderer.toneMappingExposure = town ? 1.18 : cryptZone ? 1.08 : yard ? 1.16 : road ? 1.12 : barrow ? 1.08 : 1;
  }
  scene.fog.color.set(fog);
  scene.background.set(fog);
  renderer.setClearColor(fog, 1);
  if (view.ghost && view.ghost.ready && !(view.you && view.you.dead)) {
    playerLight.position.set(view.ghost.x, 18, view.ghost.y);
    playerLight.intensity = town ? 0 : gallows ? 150 : mill ? 130 : barrow ? 160 : cryptZone ? 180 : road ? 190 : yard ? 140 : crypt ? 280 : 420;
    playerLight.distance = yard || road || cryptZone || barrow || mill || gallows ? 150 : 80;
    playerLight.decay = yard || road || cryptZone || barrow || mill || gallows ? 1.35 : 2;
    playerLight.color.set(town ? 0xffc090 : gallows ? 0xa9b7c6 : mill ? 0xe4d2b8 : barrow ? 0xa8b8cc : cryptZone ? 0xb9c6e2 : road ? 0xb7c6de : yard ? 0xc5d6ee : 0x9eb6dc);
    playerLight.visible = !town;
  } else {
    playerLight.visible = false;
  }
  let n = 0;
  const add = (x, y, color, intensity, distance, decay, height) => {
    if (n >= extraLights.length) return;
    const light = extraLights[n++];
    light.visible = true;
    light.position.set(x, height || 14, y);
    light.color.set(color);
    light.intensity = intensity;
    light.distance = distance;
    light.decay = decay || 2;
  };
  if (view.checkpoint && view.checkpoint.active) {
    const flick = 0.85 + Math.sin(view.time * 3) * 0.15;
    add(view.checkpoint.x, view.checkpoint.y, 0x9fd8ff, 5600 * flick, 220);
  }
  if (view.map) {
    const lights = [];
    const spots = warmSpots.length
      ? warmSpots
      : (view.map.props || [])
          .filter((prop) => prop.kind === "torch" || prop.kind === "fire")
          .map((prop) => ({ x: prop.x, z: prop.y, fire: prop.kind === "fire" }));
    for (const spot of spots) {
      const d = Math.hypot(spot.x - view.camera.x, spot.z - view.camera.y);
      lights.push({ d, spot });
    }
    lights.sort((a, b) => a.d - b.d);
    for (const entry of lights.slice(0, 12)) {
      const fire = entry.spot.fire;
      const candle = entry.spot.candle;
      if (entry.spot.shrine) {
        add(entry.spot.x, entry.spot.z, 0x9fd4ff, 1500, 190, 1.45, 42);
        continue;
      }
      const cozy = (kit || yard || road || cryptZone || barrow || mill || gallows) && (entry.spot.lantern || entry.spot.torch || fire);
      if (cozy) {
        const flick = 0.9 + Math.sin(view.time * 2.2 + entry.spot.x * 0.013) * 0.1;
        const lantern = entry.spot.lantern && !fire;
        const litPhoto = town || yard || road || barrow || cryptZone;
        const intensity = (lantern ? (gallows ? 3400 : mill ? 3600 : litPhoto ? 5200 : 2800) : litPhoto ? 6400 : 3200) * flick;
        const color = lantern ? 0xff7820 : 0xff7820;
        add(entry.spot.x, entry.spot.z, color, intensity, litPhoto ? 260 : 220, 1.35, (yard || road || barrow) && lantern ? 40 : litPhoto ? 36 : lantern ? 50 : 64);
        if (town && n <= 3) {
          const fireLight = extraLights[n - 1];
          fireLight.castShadow = true;
          fireLight.shadow.mapSize.set(1024, 1024);
          fireLight.shadow.bias = -0.002;
          fireLight.shadow.normalBias = 0.04;
          fireLight.shadow.camera.near = 8;
          fireLight.shadow.camera.far = 220;
        }
        continue;
      }
      const flick = 0.78 + Math.sin(view.time * 14 + entry.spot.x) * 0.22;
      const intensity = (fire ? 9000 : candle ? 2800 : 7600) * flick;
      const distance = fire ? 170 : candle ? 70 : 160;
      add(entry.spot.x, entry.spot.z, fire ? 0xff5a28 : 0xffb060, intensity, distance, 2, 14);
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
  for (const puff of smokes) {
    const t = (time * 0.18 + puff.userData.phase) % 1;
    puff.position.y = puff.userData.base + t * 2.4;
    puff.position.x = 4.5 + Math.sin(time * 0.7 + puff.userData.phase * 6) * 0.18;
    puff.scale.setScalar(1.35 + t * 1.7);
    puff.material.opacity = (1 - t) * 0.5;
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

function smoothRiver(map) {
  const raw = [];
  for (let col = 0; col < map.cols; col++) {
    let min = 1e9;
    let max = -1;
    for (let row = 0; row < map.rows; row++) {
      if (map.tiles[row * map.cols + col] === T.WATER) {
        if (row < min) min = row;
        if (row > max) max = row;
      }
    }
    raw[col] = min <= max ? { mid: (min + max) / 2, half: (max - min + 1) / 2 } : null;
  }
  const filled = raw.slice();
  for (let col = 1; col < map.cols - 1; col++) {
    if (filled[col]) continue;
    let prev = col - 1;
    while (prev >= 0 && !raw[prev]) prev -= 1;
    let next = col + 1;
    while (next < map.cols && !raw[next]) next += 1;
    if (prev >= 0 && next < map.cols && next - prev < 14 && raw[prev] && raw[next]) {
      const t = (col - prev) / (next - prev);
      filled[col] = {
        mid: raw[prev].mid + (raw[next].mid - raw[prev].mid) * t,
        half: raw[prev].half + (raw[next].half - raw[prev].half) * t,
      };
    }
  }
  return filled.map((sample, col) => {
    if (!sample) return null;
    let mid = 0;
    let half = 0;
    let weight = 0;
    for (let k = -7; k <= 7; k++) {
      const other = filled[col + k];
      if (!other) continue;
      const w = Math.exp(-(k * k) / 20);
      mid += other.mid * w;
      half += other.half * w;
      weight += w;
    }
    if (!weight) return null;
    return { mid: mid / weight, half: half / weight };
  });
}

function millNoise(ix, iy) {
  const s = Math.sin(ix * 12.9898 + iy * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function millValue(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = millNoise(x0, y0);
  const b = millNoise(x0 + 1, y0);
  const c = millNoise(x0, y0 + 1);
  const d = millNoise(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

let millWheel = null;

function wheelPool(map, col, row) {
  if (!millWheel || !map) return false;
  const dx = (col + 0.5) * map.tileSize - millWheel.x;
  const dz = (row + 0.5) * map.tileSize - millWheel.y;
  const rx = 4.55 * 21;
  const rz = 3.85 * 21;
  return (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz) <= 1.08;
}

function millRace(c, r) {
  if (c < 66 || c > 94) return 0;
  const mid = 43.05 + Math.sin((c - 77) * 0.07) * 0.9 + Math.sin(c * 0.14 + 0.4) * 0.38;
  const half = 3.25 + Math.sin(c * 0.19 + 0.2) * 0.4;
  const wobble = (millValue(c * 0.33 + 1.7, r * 0.19) - 0.5) * 0.75;
  const edge = Math.abs(r - mid) - (half + wobble);
  if (edge > 2.7) return 0;
  const t = Math.max(0, Math.min(1, (2.7 - edge) / 2.7));
  return t * t * (3 - 2 * t);
}

function onDeckCorner(map, col, row) {
  for (const [dc, dr] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
    const c = col + dc;
    const r = row + dr;
    if (c < 0 || r < 0 || c >= map.cols || r >= map.rows) continue;
    if (map.tiles[r * map.cols + c] === T.BRIDGE) return true;
  }
  return false;
}

function roadTileAt(map, col, row) {
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return T.WALL;
  return map.tiles[row * map.cols + col];
}

function roadWalkTile(tile) {
  return tile !== T.WALL && tile !== T.WELL && tile !== T.WATER;
}

function roadHash(x, z) {
  const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function roadChannel(map, col, row) {
  const tile = roadTileAt(map, col, row);
  if (tile === T.WATER) return true;
  if (tile === T.BRIDGE) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (roadTileAt(map, col + dx, row + dz) === T.WATER) return true;
      }
    }
    return false;
  }
  let besideBridge = false;
  let besideWater = false;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const near = roadTileAt(map, col + dx, row + dz);
      if (near === T.BRIDGE) besideBridge = true;
      if (near === T.WATER) besideWater = true;
    }
  }
  return besideBridge && besideWater;
}

let roadHeightCache = null;

function buildRoadHeights(map) {
  const ts = map.tileSize;
  const subdiv = 4;
  const step = ts / subdiv;
  const gw = map.cols * subdiv + 1;
  const gh = map.rows * subdiv + 1;
  let raw = new Float32Array(gw * gh);
  const bed = -3.05 * 21;
  const slope = 2.4 * ts;
  for (let gz = 0; gz < gh; gz++) {
    for (let gx = 0; gx < gw; gx++) {
      const x = gx * step;
      const z = gz * step;
      const col = Math.max(0, Math.min(map.cols - 1, Math.floor(x / ts)));
      const row = Math.max(0, Math.min(map.rows - 1, Math.floor(z / ts)));
      let h = 0;
      if (roadChannel(map, col, row)) {
        let best = slope;
        for (let dz = -4; dz <= 4; dz++) {
          for (let dx = -4; dx <= 4; dx++) {
            if (roadChannel(map, col + dx, row + dz)) continue;
            best = Math.min(best, Math.hypot(x - (col + dx + 0.5) * ts, z - (row + dz + 0.5) * ts));
          }
        }
        const t = Math.max(0, Math.min(1, best / slope));
        h = bed * (0.5 - 0.5 * Math.cos(t * Math.PI));
      } else if (!roadWalkTile(roadTileAt(map, col, row))) {
        let near = 99;
        for (let dz = -5; dz <= 5; dz++) {
          for (let dx = -5; dx <= 5; dx++) {
            if (roadWalkTile(roadTileAt(map, col + dx, row + dz))) near = Math.min(near, Math.hypot(dx, dz));
          }
        }
        let rise = Math.max(0, Math.min(1, (near - 1.2) / 3.6));
        rise = rise * rise * (3 - 2 * rise);
        h = rise * 0.85 * 21;
      }
      raw[gz * gw + gx] = h;
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    const next = raw.slice();
    for (let gz = 1; gz < gh - 1; gz++) {
      for (let gx = 1; gx < gw - 1; gx++) {
        let sum = 0;
        for (let oz = -1; oz <= 1; oz++) {
          for (let ox = -1; ox <= 1; ox++) sum += raw[(gz + oz) * gw + gx + ox];
        }
        next[gz * gw + gx] = sum / 9;
      }
    }
    raw = next;
  }
  for (let gz = 0; gz < gh; gz++) {
    for (let gx = 0; gx < gw; gx++) {
      const x = gx * step;
      const z = gz * step;
      const col = Math.max(0, Math.min(map.cols - 1, Math.floor(x / ts)));
      const row = Math.max(0, Math.min(map.rows - 1, Math.floor(z / ts)));
      if (roadWalkTile(roadTileAt(map, col, row)) && !roadChannel(map, col, row)) raw[gz * gw + gx] = 0;
    }
  }
  roadHeightCache = { raw, gw, gh, step };
}

function roadPropGround(map, prop) {
  const ts = map.tileSize;
  const tile = roadTileAt(map, Math.floor(prop.x / ts), Math.floor(prop.y / ts));
  if (prop.model === "bridge_stone" || tile === T.PATH || tile === T.BRIDGE) return 0;
  return roadHeightAt(map, prop.x, prop.y);
}

function roadHeightAt(map, x, z) {
  if (!roadHeightCache) buildRoadHeights(map);
  const { raw, gw, gh, step } = roadHeightCache;
  const gx = Math.max(0, Math.min(gw - 1, x / step));
  const gz = Math.max(0, Math.min(gh - 1, z / step));
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const x1 = Math.min(x0 + 1, gw - 1);
  const z1 = Math.min(z0 + 1, gh - 1);
  const tx = gx - x0;
  const tz = gz - z0;
  const h00 = raw[z0 * gw + x0];
  const h10 = raw[z0 * gw + x1];
  const h01 = raw[z1 * gw + x0];
  const h11 = raw[z1 * gw + x1];
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

function buildRoadTerrain(map) {
  buildRoadHeights(map);
  const ts = map.tileSize;
  const subdiv = 4;
  const positions = [];
  const blends = [];
  const rivers = [];
  const indices = [];
  const lookup = new Map();
  const vert = (x, z, col, row) => {
    const key = `${x.toFixed(2)},${z.toFixed(2)}`;
    const found = lookup.get(key);
    if (found != null) return found;
    const id = positions.length / 3;
    lookup.set(key, id);
    const y = roadHeightAt(map, x, z);
    positions.push(x, y, z);
    blends.push(...blendAt(map, col, row));
    rivers.push(y < -1 ? 1 : 0);
    return id;
  };
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      for (let sy = 0; sy < subdiv; sy++) {
        for (let sx = 0; sx < subdiv; sx++) {
          const x0 = (col + sx / subdiv) * ts;
          const z0 = (row + sy / subdiv) * ts;
          const x1 = (col + (sx + 1) / subdiv) * ts;
          const z1 = (row + (sy + 1) / subdiv) * ts;
          const a = vert(x0, z0, col, row);
          const b = vert(x1, z0, col, row);
          const c = vert(x1, z1, col, row);
          const d = vert(x0, z1, col, row);
          indices.push(a, d, c, a, c, b);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("aBlend", new THREE.Float32BufferAttribute(blends, 4));
  geo.setAttribute("aRiver", new THREE.Float32BufferAttribute(rivers, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, makeGroundMaterial(42, "road", null));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  terrainGroup.add(mesh);

  const waterPos = [];
  const waterIdx = [];
  let wi = 0;
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (!roadChannel(map, col, row)) continue;
      const x0 = col * ts;
      const z0 = row * ts;
      const y = -1.55 * 21;
      waterPos.push(x0 - 2, y, z0 - 2, x0 + ts + 2, y, z0 - 2, x0 + ts + 2, y, z0 + ts + 2, x0 - 2, y, z0 + ts + 2);
      waterIdx.push(wi, wi + 3, wi + 2, wi, wi + 2, wi + 1);
      wi += 4;
    }
  }
  if (waterIdx.length) {
    const waterGeo = new THREE.BufferGeometry();
    waterGeo.setAttribute("position", new THREE.Float32BufferAttribute(waterPos, 3));
    waterGeo.setIndex(waterIdx);
    waterGeo.computeVertexNormals();
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0c181c,
      roughness: 0.06,
      metalness: 0.04,
      transparent: true,
      opacity: 0.9,
      normalMap: maps.roadWaterN || null,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.receiveShadow = true;
    water.frustumCulled = false;
    terrainGroup.add(water);
  }
  scatterRoadGrass(map);
}

function roadValueNoise(x, z) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  let tx = x - x0;
  let tz = z - z0;
  tx = tx * tx * (3 - 2 * tx);
  tz = tz * tz * (3 - 2 * tz);
  const a = roadHash(x0, z0);
  const b = roadHash(x0 + 1, z0);
  const c = roadHash(x0, z0 + 1);
  const d = roadHash(x0 + 1, z0 + 1);
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

function roadFbm(x, z) {
  let sum = 0;
  let amp = 0.52;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < 4; i++) {
    sum += roadValueNoise(x * freq, z * freq) * amp;
    norm += amp;
    freq *= 2.07;
    amp *= 0.5;
  }
  return sum / norm;
}

function roadBladeColor(t, straw, yard = false) {
  const root = yard ? [0.10, 0.12, 0.06] : [0.07, 0.08, 0.04];
  const mid = yard ? (straw ? [0.34, 0.28, 0.14] : [0.28, 0.34, 0.16]) : (straw ? [0.26, 0.2, 0.1] : [0.2, 0.24, 0.11]);
  const tip = yard ? (straw ? [0.50, 0.40, 0.20] : [0.42, 0.46, 0.22]) : (straw ? [0.42, 0.33, 0.16] : [0.32, 0.34, 0.16]);
  const a = t < 0.45 ? root : mid;
  const b = t < 0.45 ? mid : tip;
  const u = t < 0.45 ? t / 0.45 : (t - 0.45) / 0.55;
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

function roadGrassClumpGeometry(kind, yard = false) {
  const positions = [];
  const colors = [];
  const normals = [];
  const blades = kind === 0 ? 9 : kind === 1 ? 11 : 14;
  const push = (p, c, n) => {
    positions.push(p[0], p[1], p[2]);
    colors.push(c[0], c[1], c[2]);
    normals.push(n[0], n[1], n[2]);
  };
  for (let i = 0; i < blades; i++) {
    const hx = roadHash(kind * 3.1 + i, 1.7);
    const hz = roadHash(i * 2.4, kind + 4.2);
    const outer = i >= Math.floor(blades * 0.45);
    const straw = hz > 0.82;
    const yaw = (i / blades) * Math.PI * 2 + hx * 0.35;
    let length = outer ? 11.5 + hz * 4.2 : 7.4 + hx * 2.2;
    if (kind === 2) length *= 1.16;
    const width = (outer ? 1.2 + hz * 0.35 : 0.95 + hx * 0.28) * 0.35
      const droop = outer ? 7.4 + hz * 2.8 : 4.2 + hx * 1.8;
    const twist = (hx - 0.5) * 0.7;
    const rings = [];
    for (let step = 0; step < 5; step++) {
      const t = step / 4;
      const bendYaw = yaw + twist * t;
      const c = Math.cos(bendYaw);
      const s = Math.sin(bendYaw);
      const outward = droop * t * t;
      const rise = length * (t - 0.32 * t * t * t);
      const half = width * (1 - t * 0.92);
      const mid = [c * outward, rise, s * outward];
      const n = [s * 0.35, 0.9, -c * 0.35];
      const len = Math.hypot(n[0], n[1], n[2]) || 1;
      rings.push({
        left: [mid[0] + s * half, mid[1], mid[2] - c * half],
        right: [mid[0] - s * half, mid[1], mid[2] + c * half],
        color: roadBladeColor(t, straw, yard),
        normal: [n[0] / len, n[1] / len, n[2] / len],
      });
    }
    for (let step = 0; step < 4; step++) {
      const a = rings[step];
      const b = rings[step + 1];
      push(a.left, a.color, a.normal);
      push(a.right, a.color, a.normal);
      push(b.right, b.color, b.normal);
      push(a.left, a.color, a.normal);
      push(b.right, b.color, b.normal);
      push(b.left, b.color, b.normal);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

function roadNearTile(map, x, z, tile, radius) {
  const ts = map.tileSize;
  const col = Math.floor(x / ts);
  const row = Math.floor(z / ts);
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (roadTileAt(map, col + dx, row + dz) === tile) return true;
    }
  }
  return false;
}

function roadNearWalkable(map, col, row, radius) {
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (!isSolid(roadTileAt(map, col + dx, row + dz))) return true;
    }
  }
  return false;
}

function roadAnchorModel(name) {
  return name.startsWith("road_rock") || name.startsWith("road_dead") || name === "road_snag" || name === "road_alder" || name === "road_beech" || name === "road_cart" || name === "road_wheel";
}

function scatterRoadGrass(map) {
  const clumps = [[], [], []];
  const pebbles = [];
  const stones = [];
  const twigs = [];
  const chips = [];
  const leaves = [];
  const moss = [];
  const ferns = [];
  const reeds = [];
  const sedges = [];
  const anchors = (map.props || []).filter((prop) => roadAnchorModel(String(prop.model || "")));
  const anchorCell = 48;
  const anchorBins = new Map();
  for (const prop of anchors) {
    const key = `${Math.floor(prop.x / anchorCell)}:${Math.floor(prop.y / anchorCell)}`;
    const bucket = anchorBins.get(key) || [];
    bucket.push(prop);
    anchorBins.set(key, bucket);
  }
  const nearAnchor = (x, z, radius) => {
    const r2 = radius * radius;
    const cx = Math.floor(x / anchorCell);
    const cz = Math.floor(z / anchorCell);
    const reach = Math.ceil(radius / anchorCell);
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const bucket = anchorBins.get(`${cx + dx}:${cz + dz}`);
        if (!bucket) continue;
        for (const prop of bucket) {
          const ddx = x - prop.x;
          const ddz = z - prop.y;
          if (ddx * ddx + ddz * ddz <= r2) return true;
        }
      }
    }
    return false;
  };
  const ts = map.tileSize;
  const step = 20;
  for (let x = step; x < (map.cols - 1) * ts; x += step) {
    for (let z = step; z < (map.rows - 1) * ts; z += step) {
      const col = Math.floor(x / ts);
      const row = Math.floor(z / ts);
      const tile = roadTileAt(map, col, row);
      if (tile === T.WATER || tile === T.BRIDGE) continue;
      const border = col <= 1 || row <= 1 || col >= map.cols - 2 || row >= map.rows - 2;
      if (border && isSolid(tile)) continue;
      if (isSolid(tile) && !roadNearWalkable(map, col, row, 1)) continue;
      const y = roadHeightAt(map, x, z);
      if (y < -0.4) continue;
      const patch = roadFbm(x / 86, z / 86);
      const drift = roadFbm(x / 31 + 8, z / 31 - 3);
      const nearWater = roadNearTile(map, x, z, T.WATER, 2);
      const nearPath = roadNearTile(map, x, z, T.PATH, 1);
      const nearWall = roadNearTile(map, x, z, T.WALL, 1) || roadNearTile(map, x, z, T.TREE, 1);
      const anchored = nearAnchor(x, z, 46);
      const verge = tile === T.PATH;
      let cover = patch * 0.62 + drift * 0.38;
      if (anchored) cover += 0.16;
      if (nearPath && !verge) cover += 0.1;
      if (nearWater) cover += 0.08;
      const hx = roadHash(x * 0.17, z * 0.13);
      const hz = roadHash(z * 0.19, x * 0.11);
      const px = x + (hx - 0.5) * step * 0.85;
      const pz = z + (hz - 0.5) * step * 0.85;
      const py = roadHeightAt(map, px, pz);
      if (py < -0.4) continue;
      if (verge) {
        const lx = (px % ts) / ts;
        const lz = (pz % ts) / ts;
        const edge = lx < 0.22 || lx > 0.78 || lz < 0.22 || lz > 0.78;
        if (edge && hx > 0.64) pebbles.push([px, py, pz, hx * Math.PI * 2, 1.05 + hz * 0.7]);
        if (edge && hz > 0.9) clumps[0].push([px, py, pz, hz * Math.PI * 2, 0.42, 0.28, 1]);
        continue;
      }
      const feature = anchored || nearWater || nearPath || nearWall;
      if (!feature) continue;
      const accent = anchored || nearWater || nearWall || (nearPath && cover > 0.52);
      if (accent && cover > 0.52 && hx > 0.36) {
        const kind = drift < 0.42 ? 0 : drift > 0.68 ? 2 : 1;
        const sc = 0.95 + hx * 0.75;
        clumps[kind].push([px, py, pz, hx * Math.PI * 2, sc, sc * (0.95 + hz * 0.3) * 0.72, 0.9 + hx * 0.12]);
      }
      if (cover > 0.5 && anchored && hz > 0.74) ferns.push([px + 8, py, pz - 6, hz * Math.PI * 2, 0.42 + hx * 0.18]);
      if (cover <= 0.5 && hx > 0.86) {
        moss.push([px, py + 0.15, pz, hz * Math.PI * 2, 1.1 + hx]);
      }
      if ((nearPath || anchored || nearWall) && hx > 0.6) pebbles.push([px + 4, py, pz - 3, hz * Math.PI * 2, 1.7 + hz * 1.1]);
      if (nearPath && drift > 0.66 && hz > 0.58) stones.push([px - 5, py, pz + 4, hx * Math.PI * 2, 1.3 + hz]);
      if (hx > 0.76 && !nearWater) twigs.push([px, py + 0.35, pz, hz * Math.PI * 2, 1.15 + hx * 0.6]);
      if (anchored && hz > 0.82) chips.push([px + 3, py + 0.2, pz + 2, hx * Math.PI * 2, 0.9 + hz]);
      if (hz > 0.66) leaves.push([px - 2, py + 0.12, pz + 3, hx * Math.PI * 2, 1.5 + hx * 0.7]);
      if (nearWater && cover > 0.52 && hx > 0.52) {
        reeds.push([px, py, pz, hx * Math.PI * 2, 0.55 + hz * 0.25]);
        sedges.push([px + 5, py, pz + 4, hz * Math.PI * 2, 0.8 + hx * 0.4, (1 + hz * 0.45) * 0.72, 1]);
      }
    }
  }
  const add = (geo, mat, spots, mode) => {
    if (!spots.length) return;
    const inst = new THREE.InstancedMesh(geo, mat, spots.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    spots.forEach((spot, i) => {
      dummy.position.set(spot[0], spot[1], spot[2]);
      const flat = mode === "chip" || mode === "leaf" || mode === "moss";
      dummy.rotation.set(mode === "twig" ? 1.25 : flat ? -Math.PI / 2 : 0, spot[3], 0);
      if (mode === "clump") dummy.scale.set(spot[4], spot[5], spot[4]);
      else if (mode === "pebble" || mode === "stone") dummy.scale.set(spot[4], spot[4] * 0.42, spot[4] * 0.8);
      else dummy.scale.setScalar(spot[4] || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (mode === "clump") {
        color.setRGB(spot[6], spot[6], spot[6] * 0.9);
        inst.setColorAt(i, color);
      }
    });
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    terrainGroup.add(inst);
  };
  const grassMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.94, side: THREE.DoubleSide });
  add(roadGrassClumpGeometry(0), grassMat(), clumps[0], "clump");
  add(roadGrassClumpGeometry(1), grassMat(), clumps[1], "clump");
  add(roadGrassClumpGeometry(2), grassMat(), clumps[2], "clump");
  add(roadGrassClumpGeometry(2), grassMat(), sedges, "clump");
  add(new THREE.SphereGeometry(1.15, 6, 4), new THREE.MeshStandardMaterial({ color: 0x574f45, roughness: 0.94 }), pebbles, "pebble");
  add(new THREE.SphereGeometry(1.7, 6, 4), new THREE.MeshStandardMaterial({ color: 0x4c463e, roughness: 0.94 }), stones, "stone");
  add(new THREE.CylinderGeometry(0.06, 0.16, 5.2, 5), new THREE.MeshStandardMaterial({ color: 0x3d2b1a, roughness: 0.9 }), twigs, "twig");
  add(new THREE.CircleGeometry(1.1, 5), new THREE.MeshStandardMaterial({ color: 0x332418, roughness: 0.92, side: THREE.DoubleSide }), chips, "chip");
  add(new THREE.CircleGeometry(1.2, 5), new THREE.MeshStandardMaterial({ color: 0x66421e, roughness: 0.9, side: THREE.DoubleSide }), leaves, "leaf");
  add(new THREE.CircleGeometry(1.5, 6), new THREE.MeshStandardMaterial({ color: 0x1f2914, roughness: 0.96, side: THREE.DoubleSide }), moss, "moss");
  terrainGroup.userData.roadFerns = ferns;
  terrainGroup.userData.roadReeds = reeds;
  placeRoadPlantScatter(map);
}

function placeRoadPlantScatter(map) {
  if (terrainGroup.userData.roadScatterWait) return;
  const ferns = terrainGroup.userData.roadFerns || [];
  const reeds = terrainGroup.userData.roadReeds || [];
  const jobs = [
    ["road_fern", ferns],
    ["road_reed", reeds],
  ];
  const waiting = [];
  const placed = terrainGroup.userData.roadScatterPlaced || {};
  for (const [model, spots] of jobs) {
    if (!spots.length || placed[model]) continue;
    const url = envUrl(model);
    const src = templates.get(url);
    if (!src) {
      if (!templates.has(url)) waiting.push(url);
      continue;
    }
    src.updateMatrixWorld(true);
    const meshes = [];
    src.traverse((child) => {
      if (child.isMesh) meshes.push(child);
    });
    const dummy = new THREE.Object3D();
    const final = new THREE.Matrix4();
    for (const mesh of meshes) {
      const prev = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const mat = standardFrom(prev, mesh);
      const inst = new THREE.InstancedMesh(mesh.geometry, mat, spots.length);
      const local = mesh.matrixWorld.clone();
      spots.forEach((spot, i) => {
        dummy.position.set(spot[0], spot[1], spot[2]);
        dummy.rotation.set(0, spot[3], 0);
        dummy.scale.setScalar(21 * spot[4]);
        dummy.updateMatrix();
        final.multiplyMatrices(dummy.matrix, local);
        inst.setMatrixAt(i, final);
      });
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      terrainGroup.add(inst);
    }
    placed[model] = true;
  }
  terrainGroup.userData.roadScatterPlaced = placed;
  if (waiting.length) {
    terrainGroup.userData.roadScatterWait = true;
    loadUrls(waiting, () => {
      terrainGroup.userData.roadScatterWait = false;
      if (mapRef === map) placeRoadPlantScatter(map);
    });
  }
}

function yardAnchorModel(name) {
  return name.startsWith("headstone") || name.startsWith("yard_rock") || name.startsWith("yard_dead") || name === "yard_yew" || name === "mausoleum" || name === "iron_fence" || name === "yard_rail" || name === "yard_gate" || name === "yard_sarcophagus" || name === "yard_column" || name === "grave_open" || name.startsWith("yard_cliff");
}

function yardPathRim(map, col, row) {
  if (yardTileAt(map, col, row) !== T.PATH) return false;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      if (yardTileAt(map, col + dx, row + dz) !== T.PATH) return true;
    }
  }
  return false;
}

function yardTileAt(map, col, row) {
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return T.WALL;
  return map.tiles[row * map.cols + col];
}

function scatterYardGrass(map) {
  const clumps = [[], [], []];
  const pebbles = [];
  const stones = [];
  const twigs = [];
  const branches = [];
  const chips = [];
  const stoneChips = [];
  const moss = [];
  const ferns = [];
  const anchors = (map.props || []).filter((prop) => yardAnchorModel(prop.model || ""));
  const nearAnchor = (x, z, radius) => anchors.some((prop) => {
    const dx = x - prop.x;
    const dz = z - prop.y;
    return dx * dx + dz * dz <= radius * radius;
  });
  const ts = map.tileSize;
  const step = 11;
  for (let x = step; x < (map.cols - 1) * ts; x += step) {
    for (let z = step; z < (map.rows - 1) * ts; z += step) {
      const col = Math.floor(x / ts);
      const row = Math.floor(z / ts);
      const tile = yardTileAt(map, col, row);
      if (tile === T.WALL || tile === T.WELL || tile === T.WATER || tile === T.TREE) continue;
      const patch = roadFbm(x / 86, z / 86);
      const drift = roadFbm(x / 31 + 8, z / 31 - 3);
      const onPath = tile === T.PATH;
      const pathBorder = !onPath && roadNearTile(map, x, z, T.PATH, 1);
      const nearWall = roadNearTile(map, x, z, T.WALL, 1) || roadNearTile(map, x, z, T.TREE, 1);
      const anchored = nearAnchor(x, z, 78);
      let cover = patch * 0.62 + drift * 0.38;
      if (anchored || nearWall) cover += 0.16;
      if (pathBorder) cover += 0.10;
      const hx = roadHash(x * 0.17, z * 0.13);
      const hz = roadHash(z * 0.19, x * 0.11);
      const px = x + (hx - 0.5) * step * 0.85;
      const pz = z + (hz - 0.5) * step * 0.85;
      const placed = yardTileAt(map, Math.floor(px / ts), Math.floor(pz / ts));
      if (placed === T.WALL || placed === T.WELL || placed === T.WATER || placed === T.TREE) continue;
      const placedCol = Math.floor(px / ts);
      const placedRow = Math.floor(pz / ts);
      const pathRim = placed === T.PATH && yardPathRim(map, placedCol, placedRow);
      if (placed === T.PATH && !pathRim) continue;
      if (pathRim) {
        if (hx > 0.24) pebbles.push([px, 0, pz, hx * Math.PI * 2, 2.3 + hz * 0.9]);
        if (hz > 0.40) stoneChips.push([px + 3, 0.02, pz - 2, hz * Math.PI * 2, 1.45 + hx * 0.5]);
        if (drift > 0.58 && hx > 0.58) stones.push([px - 4, 0, pz + 3, hx * Math.PI * 2, 1.7 + hz * 0.5]);
        if (hz > 0.80) clumps[0].push([px, 0, pz, hz * Math.PI * 2, 0.46, 0.28, 0.76]);
        if (hx > 0.56) twigs.push([px, 0.26, pz, hz * Math.PI * 2, 1.45 + hx * 0.4]);
        continue;
      }
      const verge = pathBorder || nearWall || anchored;
      const driftBand = drift > 0.40 && drift < 0.74;
      const grassGate = verge ? 0.42 : 0.70;
      if ((verge || (driftBand && cover > 0.50)) && hx > grassGate) {
        const kind = drift < 0.42 ? 0 : drift > 0.68 ? 2 : 1;
        const sc = 0.86 + hx * 0.55;
        clumps[kind].push([px, 0, pz, hx * Math.PI * 2, sc, sc * (0.90 + hz * 0.24) * 0.68, 0.76 + hx * 0.08]);
      }
      if ((verge || driftBand) && hz > (verge ? 0.56 : 0.82)) ferns.push([px + 7, 0, pz - 5, hz * Math.PI * 2, 0.40 + hx * 0.16]);
      if (cover <= 0.48 && hx > 0.74) moss.push([px, 0.10, pz, hz * Math.PI * 2, 1.15 + hx]);
      if (hx > (verge ? 0.32 : 0.74)) pebbles.push([px + 4, 0, pz - 3, hz * Math.PI * 2, 2.15 + hz * 1.0]);
      if ((verge || drift > 0.60) && hz > (verge ? 0.46 : 0.78)) stones.push([px - 5, 0, pz + 4, hz * Math.PI * 2, 1.7 + hz * 0.55]);
      if ((verge || hx > 0.80) && hz > 0.50) stoneChips.push([px + 2, 0.02, pz + 2, hz * Math.PI * 2, 1.35 + hz * 0.45]);
      if (hx > (verge ? 0.46 : 0.84)) twigs.push([px, 0.28, pz, hz * Math.PI * 2, 1.45 + hx * 0.45]);
      if (verge && hz > 0.70) branches.push([px - 3, 0.30, pz + 2, hz * Math.PI * 2, 1.55 + hz * 0.35]);
      if (anchored && hz > 0.74) chips.push([px + 3, 0.14, pz + 2, hx * Math.PI * 2, 0.95 + hz]);
    }
  }
  const add = (geo, mat, spots, mode) => {
    if (!spots.length) return;
    const inst = new THREE.InstancedMesh(geo, mat, spots.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    spots.forEach((spot, i) => {
      dummy.position.set(spot[0], spot[1], spot[2]);
      const flat = mode === "chip" || mode === "moss" || mode === "stonechip";
      dummy.rotation.set(mode === "twig" || mode === "branch" ? 1.25 : flat ? -Math.PI / 2 : 0, spot[3], 0);
      if (mode === "clump") dummy.scale.set(spot[4], spot[5], spot[4]);
      else if (mode === "pebble" || mode === "stone") dummy.scale.set(spot[4], spot[4] * 0.36, spot[4] * 0.78);
      else dummy.scale.setScalar(spot[4] || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (mode === "clump") {
        color.setRGB(spot[6] * 0.72, spot[6] * 0.78, spot[6] * 0.52);
        inst.setColorAt(i, color);
      }
    });
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    terrainGroup.add(inst);
  };
  const grassMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.94, side: THREE.DoubleSide });
  add(roadGrassClumpGeometry(0, true), grassMat(), clumps[0], "clump");
  add(roadGrassClumpGeometry(1, true), grassMat(), clumps[1], "clump");
  add(roadGrassClumpGeometry(2, true), grassMat(), clumps[2], "clump");
  add(new THREE.SphereGeometry(1.35, 6, 4), new THREE.MeshStandardMaterial({ color: 0x666056, roughness: 0.94 }), pebbles, "pebble");
  add(new THREE.SphereGeometry(1.9, 6, 4), new THREE.MeshStandardMaterial({ color: 0x55584c, roughness: 0.94 }), stones, "stone");
  add(new THREE.CylinderGeometry(0.07, 0.18, 5.6, 5), new THREE.MeshStandardMaterial({ color: 0x5c4630, roughness: 0.9 }), twigs, "twig");
  add(new THREE.CylinderGeometry(0.08, 0.2, 7.2, 5), new THREE.MeshStandardMaterial({ color: 0x57402a, roughness: 0.9 }), branches, "branch");
  add(new THREE.CircleGeometry(1.1, 5), new THREE.MeshStandardMaterial({ color: 0x332418, roughness: 0.92, side: THREE.DoubleSide }), chips, "chip");
  add(new THREE.CircleGeometry(1.2, 5), new THREE.MeshStandardMaterial({ color: 0x5c574e, roughness: 0.96, side: THREE.DoubleSide }), stoneChips, "stonechip");
  add(new THREE.CircleGeometry(1.5, 6), new THREE.MeshStandardMaterial({ color: 0x1a2412, roughness: 0.96, side: THREE.DoubleSide }), moss, "moss");
  terrainGroup.userData.yardFerns = ferns;
  placeYardPlantScatter(map);
}

function barrowAnchorModel(name) {
  return name === "burial_mound" || name === "standing_stone" || name === "standing_stone_pair" || name.startsWith("rock_") || name === "outcrop" || name.startsWith("cliff_") || name === "tree_dead" || name === "tree_pine" || name === "yard_dead" || name === "yard_dead_b" || name.startsWith("yard_rock") || name.startsWith("yard_cliff");
}

function barrowPathRim(map, col, row) {
  if (yardTileAt(map, col, row) !== T.PATH) return false;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      if (yardTileAt(map, col + dx, row + dz) !== T.PATH) return true;
    }
  }
  return false;
}

function scatterBarrowGrass(map) {
  const clumps = [[], [], []];
  const pebbles = [];
  const stones = [];
  const twigs = [];
  const branches = [];
  const chips = [];
  const stoneChips = [];
  const moss = [];
  const ferns = [];
  const anchors = (map.props || []).filter((prop) => barrowAnchorModel(prop.model || ""));
  const nearAnchor = (x, z, radius) => anchors.some((prop) => {
    const dx = x - prop.x;
    const dz = z - prop.y;
    return dx * dx + dz * dz <= radius * radius;
  });
  const ts = map.tileSize;
  const step = 11;
  for (let x = step; x < (map.cols - 1) * ts; x += step) {
    for (let z = step; z < (map.rows - 1) * ts; z += step) {
      const col = Math.floor(x / ts);
      const row = Math.floor(z / ts);
      const tile = yardTileAt(map, col, row);
      if (tile === T.WALL || tile === T.WELL || tile === T.WATER || tile === T.TREE) continue;
      const patch = roadFbm(x / 86, z / 86);
      const drift = roadFbm(x / 31 + 8, z / 31 - 3);
      const onPath = tile === T.PATH;
      const pathBorder = !onPath && roadNearTile(map, x, z, T.PATH, 1);
      const nearWall = roadNearTile(map, x, z, T.WALL, 1) || roadNearTile(map, x, z, T.TREE, 1);
      const anchored = nearAnchor(x, z, 82);
      let cover = patch * 0.62 + drift * 0.38;
      if (anchored || nearWall) cover += 0.16;
      if (pathBorder) cover += 0.10;
      const hx = roadHash(x * 0.17, z * 0.13);
      const hz = roadHash(z * 0.19, x * 0.11);
      const px = x + (hx - 0.5) * step * 0.85;
      const pz = z + (hz - 0.5) * step * 0.85;
      const placed = yardTileAt(map, Math.floor(px / ts), Math.floor(pz / ts));
      if (placed === T.WALL || placed === T.WELL || placed === T.WATER || placed === T.TREE) continue;
      const placedCol = Math.floor(px / ts);
      const placedRow = Math.floor(pz / ts);
      const pathRim = placed === T.PATH && barrowPathRim(map, placedCol, placedRow);
      if (placed === T.PATH && !pathRim) continue;
      if (pathRim) {
        if (hx > 0.24) pebbles.push([px, 0, pz, hx * Math.PI * 2, 2.3 + hz * 0.9]);
        if (hz > 0.40) stoneChips.push([px + 3, 0.02, pz - 2, hz * Math.PI * 2, 1.45 + hx * 0.5]);
        if (drift > 0.58 && hx > 0.58) stones.push([px - 4, 0, pz + 3, hx * Math.PI * 2, 1.7 + hz * 0.5]);
        if (hz > 0.86) clumps[0].push([px, 0, pz, hz * Math.PI * 2, 0.46, 0.28, 0.76]);
        if (hx > 0.56) twigs.push([px, 0.26, pz, hz * Math.PI * 2, 1.45 + hx * 0.4]);
        continue;
      }
      const verge = pathBorder || nearWall || anchored;
      const driftBand = drift > 0.48 && drift < 0.68;
      const grassGate = verge ? 0.64 : 0.86;
      if ((verge || (driftBand && cover > 0.56)) && hx > grassGate) {
        const kind = drift < 0.42 ? 0 : drift > 0.68 ? 2 : 1;
        const sc = 0.86 + hx * 0.55;
        clumps[kind].push([px, 0, pz, hx * Math.PI * 2, sc, sc * (0.90 + hz * 0.24) * 0.68, 0.76 + hx * 0.08]);
      }
      if ((verge || driftBand) && hz > (verge ? 0.62 : 0.86)) ferns.push([px + 7, 0, pz - 5, hz * Math.PI * 2, 0.40 + hx * 0.16]);
      if (cover <= 0.48 && hx > 0.74) moss.push([px, 0.10, pz, hz * Math.PI * 2, 1.15 + hx]);
      if (hx > (verge ? 0.32 : 0.74)) pebbles.push([px + 4, 0, pz - 3, hz * Math.PI * 2, 2.15 + hz * 1.0]);
      if ((verge || drift > 0.60) && hz > (verge ? 0.46 : 0.78)) stones.push([px - 5, 0, pz + 4, hz * Math.PI * 2, 1.7 + hz * 0.55]);
      if ((verge || hx > 0.80) && hz > 0.50) stoneChips.push([px + 2, 0.02, pz + 2, hz * Math.PI * 2, 1.35 + hz * 0.45]);
      if (hx > (verge ? 0.46 : 0.84)) twigs.push([px, 0.28, pz, hz * Math.PI * 2, 1.45 + hx * 0.45]);
      if (verge && hz > 0.70) branches.push([px - 3, 0.30, pz + 2, hz * Math.PI * 2, 1.55 + hz * 0.35]);
      if (anchored && hz > 0.74) chips.push([px + 3, 0.14, pz + 2, hx * Math.PI * 2, 0.95 + hz]);
    }
  }
  const add = (geo, mat, spots, mode) => {
    if (!spots.length) return;
    const inst = new THREE.InstancedMesh(geo, mat, spots.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    spots.forEach((spot, i) => {
      dummy.position.set(spot[0], spot[1], spot[2]);
      const flat = mode === "chip" || mode === "moss" || mode === "stonechip";
      dummy.rotation.set(mode === "twig" || mode === "branch" ? 1.25 : flat ? -Math.PI / 2 : 0, spot[3], 0);
      if (mode === "clump") dummy.scale.set(spot[4], spot[5], spot[4]);
      else if (mode === "pebble" || mode === "stone") dummy.scale.set(spot[4], spot[4] * 0.36, spot[4] * 0.78);
      else dummy.scale.setScalar(spot[4] || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (mode === "clump") {
        color.setRGB(spot[6] * 0.72, spot[6] * 0.78, spot[6] * 0.52);
        inst.setColorAt(i, color);
      }
    });
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    terrainGroup.add(inst);
  };
  const grassMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.94, side: THREE.DoubleSide });
  add(roadGrassClumpGeometry(0, true), grassMat(), clumps[0], "clump");
  add(roadGrassClumpGeometry(1, true), grassMat(), clumps[1], "clump");
  add(roadGrassClumpGeometry(2, true), grassMat(), clumps[2], "clump");
  add(new THREE.SphereGeometry(1.35, 6, 4), new THREE.MeshStandardMaterial({ color: 0x666056, roughness: 0.94 }), pebbles, "pebble");
  add(new THREE.SphereGeometry(1.9, 6, 4), new THREE.MeshStandardMaterial({ color: 0x55584c, roughness: 0.94 }), stones, "stone");
  add(new THREE.CylinderGeometry(0.07, 0.18, 5.6, 5), new THREE.MeshStandardMaterial({ color: 0x5c4630, roughness: 0.9 }), twigs, "twig");
  add(new THREE.CylinderGeometry(0.08, 0.2, 7.2, 5), new THREE.MeshStandardMaterial({ color: 0x57402a, roughness: 0.9 }), branches, "branch");
  add(new THREE.CircleGeometry(1.1, 5), new THREE.MeshStandardMaterial({ color: 0x332418, roughness: 0.92, side: THREE.DoubleSide }), chips, "chip");
  add(new THREE.CircleGeometry(1.2, 5), new THREE.MeshStandardMaterial({ color: 0x5c574e, roughness: 0.96, side: THREE.DoubleSide }), stoneChips, "stonechip");
  add(new THREE.CircleGeometry(1.5, 6), new THREE.MeshStandardMaterial({ color: 0x1a2412, roughness: 0.96, side: THREE.DoubleSide }), moss, "moss");
  terrainGroup.userData.barrowFerns = ferns;
  placeBarrowPlantScatter(map);
}

function placeBarrowPlantScatter(map) {
  if (terrainGroup.userData.barrowFernsPlaced || terrainGroup.userData.barrowFernsWait) return;
  const ferns = terrainGroup.userData.barrowFerns || [];
  if (!ferns.length) return;
  const url = envUrl("yard_fern");
  const src = templates.get(url);
  if (!src) {
    if (!templates.has(url)) {
      terrainGroup.userData.barrowFernsWait = true;
      loadUrls([url], () => {
        terrainGroup.userData.barrowFernsWait = false;
        if (mapRef === map) placeBarrowPlantScatter(map);
      });
    }
    return;
  }
  src.updateMatrixWorld(true);
  const meshes = [];
  src.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  const dummy = new THREE.Object3D();
  const final = new THREE.Matrix4();
  for (const mesh of meshes) {
    const prev = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = standardFrom(prev, mesh);
    mat.alphaTest = Math.max(mat.alphaTest || 0, 0.45);
    mat.side = THREE.DoubleSide;
    mat.transparent = false;
    mat.depthWrite = true;
    mat.color = new THREE.Color(0.16, 0.20, 0.12);
    const inst = new THREE.InstancedMesh(mesh.geometry, mat, ferns.length);
    const local = mesh.matrixWorld.clone();
    ferns.forEach((spot, i) => {
      dummy.position.set(spot[0], spot[1], spot[2]);
      dummy.rotation.set(0, spot[3], 0);
      dummy.scale.setScalar(21 * spot[4]);
      dummy.updateMatrix();
      final.multiplyMatrices(dummy.matrix, local);
      inst.setMatrixAt(i, final);
    });
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    terrainGroup.add(inst);
  }
  terrainGroup.userData.barrowFernsPlaced = true;
}

function placeYardPlantScatter(map) {
  if (terrainGroup.userData.yardFernsPlaced || terrainGroup.userData.yardFernsWait) return;
  const ferns = terrainGroup.userData.yardFerns || [];
  if (!ferns.length) return;
  const url = envUrl("yard_fern");
  const src = templates.get(url);
  if (!src) {
    if (!templates.has(url)) {
      terrainGroup.userData.yardFernsWait = true;
      loadUrls([url], () => {
        terrainGroup.userData.yardFernsWait = false;
        if (mapRef === map) placeYardPlantScatter(map);
      });
    }
    return;
  }
  src.updateMatrixWorld(true);
  const meshes = [];
  src.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  const dummy = new THREE.Object3D();
  const final = new THREE.Matrix4();
  for (const mesh of meshes) {
    const prev = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = standardFrom(prev, mesh);
    const inst = new THREE.InstancedMesh(mesh.geometry, mat, ferns.length);
    const local = mesh.matrixWorld.clone();
    ferns.forEach((spot, i) => {
      dummy.position.set(spot[0], spot[1], spot[2]);
      dummy.rotation.set(0, spot[3], 0);
      dummy.scale.setScalar(21 * spot[4]);
      dummy.updateMatrix();
      final.multiplyMatrices(dummy.matrix, local);
      inst.setMatrixAt(i, final);
    });
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    terrainGroup.add(inst);
  }
  terrainGroup.userData.yardFernsPlaced = true;
}

function townAnchorModel(name) {
  return name.startsWith("tree_") || name.startsWith("rock_") || name.startsWith("bush_") || name.startsWith("house_") || name === "inn" || name === "chapel" || name === "town_wall" || name === "town_gate" || name === "well" || name === "market_stall" || name === "road_beech" || name === "road_alder" || name.startsWith("road_rock");
}

function scatterTownGrass(map) {
  const clumps = [[], [], []];
  const pebbles = [];
  const stones = [];
  const twigs = [];
  const moss = [];
  const ferns = [];
  const well = townProp(map, "well");
  const plaza = well || map.spawn || { x: 0, y: 0 };
  const anchors = (map.props || []).filter((prop) => townAnchorModel(String(prop.model || "")));
  const nearAnchor = (x, z, radius) => anchors.some((prop) => {
    const dx = x - prop.x;
    const dz = z - prop.y;
    return dx * dx + dz * dz <= radius * radius;
  });
  const ts = map.tileSize;
  const step = 20;
  for (let x = step; x < (map.cols - 1) * ts; x += step) {
    for (let z = step; z < (map.rows - 1) * ts; z += step) {
      const col = Math.floor(x / ts);
      const row = Math.floor(z / ts);
      const tile = map.tiles[row * map.cols + col];
      if (tile !== T.STONE && tile !== T.BRIDGE) continue;
      const patch = roadFbm(x / 78, z / 78);
      const drift = roadFbm(x / 29 + 5, z / 29 - 2);
      const nearWall = townNearWall(map, col, row, 2);
      const anchored = nearAnchor(x, z, 38);
      const plazaDist = Math.hypot(x - plaza.x, z - plaza.y);
      const hx = roadHash(x * 0.17, z * 0.13);
      const hz = roadHash(z * 0.19, x * 0.11);
      const px = x + (hx - 0.5) * step * 0.8;
      const pz = z + (hz - 0.5) * step * 0.8;
      let cover = patch * 0.58 + drift * 0.42;
      if (nearWall) cover += 0.12;
      if (anchored) cover += 0.1;
      if (plazaDist < 250) continue;
      const accent = nearWall || anchored;
      if (accent && cover > 0.56 && hx > 0.58) {
        const kind = drift < 0.42 ? 0 : drift > 0.68 ? 2 : 1;
        const sc = 0.62 + hx * 0.38;
        clumps[kind].push([px, 0, pz, hx * Math.PI * 2, sc, sc * (0.88 + hz * 0.18) * 0.62, 0.92 + hx * 0.1]);
      }
      if (cover > 0.58 && accent && hz > 0.84) ferns.push([px + 7, 0, pz - 5, hz * Math.PI * 2, 0.36 + hx * 0.12]);
      if (cover <= 0.46 && hx > 0.86) moss.push([px, 0.12, pz, hz * Math.PI * 2, 0.9 + hx]);
      if (accent && hx > 0.62) pebbles.push([px + 3, 0, pz - 2, hz * Math.PI * 2, 1.25 + hz * 0.7]);
      if (nearWall && drift > 0.66 && hz > 0.58) stones.push([px - 4, 0, pz + 3, hx * Math.PI * 2, 1.1 + hz]);
      if (hx > 0.78 && anchored) twigs.push([px, 0.28, pz, hz * Math.PI * 2, 0.95 + hx * 0.4]);
    }
  }
  const add = (geo, mat, spots, mode) => {
    if (!spots.length) return;
    const inst = new THREE.InstancedMesh(geo, mat, spots.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    spots.forEach((spot, i) => {
      dummy.position.set(spot[0], spot[1], spot[2]);
      dummy.rotation.set(mode === "twig" ? 1.25 : mode === "moss" ? -Math.PI / 2 : 0, spot[3], 0);
      if (mode === "clump") dummy.scale.set(spot[4], spot[5], spot[4]);
      else if (mode === "pebble" || mode === "stone") dummy.scale.set(spot[4], spot[4] * 0.42, spot[4] * 0.8);
      else dummy.scale.setScalar(spot[4] || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (mode === "clump") {
        color.setRGB(spot[6], spot[6], spot[6] * 0.9);
        inst.setColorAt(i, color);
      }
    });
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    terrainGroup.add(inst);
  };
  const grassMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.94, side: THREE.DoubleSide });
  add(roadGrassClumpGeometry(0), grassMat(), clumps[0], "clump");
  add(roadGrassClumpGeometry(1), grassMat(), clumps[1], "clump");
  add(roadGrassClumpGeometry(2), grassMat(), clumps[2], "clump");
  add(new THREE.SphereGeometry(1.15, 6, 4), new THREE.MeshStandardMaterial({ color: 0x574f45, roughness: 0.94 }), pebbles, "pebble");
  add(new THREE.SphereGeometry(1.7, 6, 4), new THREE.MeshStandardMaterial({ color: 0x4c463e, roughness: 0.94 }), stones, "stone");
  add(new THREE.CylinderGeometry(0.06, 0.16, 5.2, 5), new THREE.MeshStandardMaterial({ color: 0x3d2b1a, roughness: 0.9 }), twigs, "twig");
  add(new THREE.CircleGeometry(1.5, 6), new THREE.MeshStandardMaterial({ color: 0x1f2914, roughness: 0.96, side: THREE.DoubleSide }), moss, "moss");
  terrainGroup.userData.townFerns = ferns;
  placeTownPlantScatter(map);
}

function placeTownPlantScatter(map) {
  if (terrainGroup.userData.townFernsPlaced || terrainGroup.userData.townFernsWait) return;
  const ferns = terrainGroup.userData.townFerns || [];
  if (!ferns.length) return;
  const url = envUrl("road_fern");
  const src = templates.get(url);
  if (!src) {
    if (!templates.has(url)) {
      terrainGroup.userData.townFernsWait = true;
      loadUrls([url], () => {
        terrainGroup.userData.townFernsWait = false;
        if (mapRef === map) placeTownPlantScatter(map);
      });
    }
    return;
  }
  src.updateMatrixWorld(true);
  const meshes = [];
  src.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  const dummy = new THREE.Object3D();
  const final = new THREE.Matrix4();
  for (const mesh of meshes) {
    const prev = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = standardFrom(prev, mesh);
    mat.alphaTest = Math.max(mat.alphaTest || 0, 0.45);
    mat.side = THREE.DoubleSide;
    mat.transparent = false;
    mat.depthWrite = true;
    const inst = new THREE.InstancedMesh(mesh.geometry, mat, ferns.length);
    const local = mesh.matrixWorld.clone();
    ferns.forEach((spot, i) => {
      dummy.position.set(spot[0], spot[1], spot[2]);
      dummy.rotation.set(0, spot[3], 0);
      dummy.scale.setScalar(21 * spot[4]);
      dummy.updateMatrix();
      final.multiplyMatrices(dummy.matrix, local);
      inst.setMatrixAt(i, final);
    });
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    terrainGroup.add(inst);
  }
  terrainGroup.userData.townFernsPlaced = true;
}

function resetScatterFlags() {
  if (!terrainGroup) return;
  terrainGroup.userData.townFernsPlaced = false;
  terrainGroup.userData.townFernsWait = false;
  terrainGroup.userData.yardFernsPlaced = false;
  terrainGroup.userData.yardFernsWait = false;
  terrainGroup.userData.barrowFernsPlaced = false;
  terrainGroup.userData.barrowFernsWait = false;
  terrainGroup.userData.roadScatterPlaced = {};
  terrainGroup.userData.roadScatterWait = false;
}

function scatterCryptClutter(map) {
  const pebbles = [];
  const shards = [];
  const rubble = [];
  const moss = [];
  const roots = [];
  const bones = [];
  const ts = map.tileSize;
  const step = 18;
  const boss = map.boss || { col: map.cols / 2, row: map.rows / 2 };
  const nearWall = (col, row, radius) => {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const nc = col + dx;
        const nr = row + dz;
        if (nc < 0 || nr < 0 || nc >= map.cols || nr >= map.rows) continue;
        const tile = map.tiles[nr * map.cols + nc];
        if (tile === T.WALL || tile === T.WELL) return true;
      }
    }
    return false;
  };
  for (let x = step; x < (map.cols - 1) * ts; x += step) {
    for (let z = step; z < (map.rows - 1) * ts; z += step) {
      const col = Math.floor(x / ts);
      const row = Math.floor(z / ts);
      const tile = map.tiles[row * map.cols + col];
      if (tile === T.WALL || tile === T.WELL || tile === T.BRIDGE) continue;
      if (!nearWall(col, row, 1)) continue;
      const hx = roadHash(x * 0.17, z * 0.13);
      const hz = roadHash(z * 0.19, x * 0.11);
      const px = x + (hx - 0.5) * step * 0.7;
      const pz = z + (hz - 0.5) * step * 0.7;
      const pcol = Math.floor(px / ts);
      const prow = Math.floor(pz / ts);
      if (pcol < 1 || prow < 1 || pcol >= map.cols - 1 || prow >= map.rows - 1) continue;
      if (map.tiles[prow * map.cols + pcol] === T.WALL) continue;
      const bossDist = Math.hypot(pcol - boss.col, prow - boss.row);
      if (bossDist < 6.4) continue;
      if (hx > 0.42) pebbles.push([px, 0.55, pz, hz * Math.PI * 2, 2.4 + hz * 1.2]);
      if (hz > 0.55) shards.push([px + 3, 0.12, pz - 2, hx * Math.PI * 2, 2.6 + hx * 1.1]);
      if (hx > 0.68) rubble.push([px - 2, 0.7, pz + 3, hz * Math.PI * 2, 3.1 + hz]);
      if (hz > 0.48) moss.push([px, 0.42, pz, hx * Math.PI * 2, 2.1 + hx]);
      if (hx > 0.74) roots.push([px + 1, 0.55, pz - 1, hz * Math.PI * 2, 1.6 + hz * 0.6]);
      if (hz > 0.82) bones.push([px - 3, 0.28, pz + 2, hx * Math.PI * 2, 1.5 + hx * 0.5]);
    }
  }
  const add = (geo, mat, spots, mode) => {
    if (!spots.length) return;
    const inst = new THREE.InstancedMesh(geo, mat, spots.length);
    const dummy = new THREE.Object3D();
    spots.forEach((spot, i) => {
      dummy.position.set(spot[0], spot[1], spot[2]);
      dummy.rotation.set(mode === "root" ? 1.15 : 0, spot[3], 0);
      if (mode === "pebble" || mode === "rubble" || mode === "moss") dummy.scale.set(spot[4], spot[4] * (mode === "moss" ? 0.38 : 0.42), spot[4] * 0.8);
      else if (mode === "shard") dummy.scale.set(spot[4], spot[4] * 0.22, spot[4] * 0.72);
      else dummy.scale.setScalar(spot[4]);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    terrainGroup.add(inst);
  };
  add(new THREE.SphereGeometry(1.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0x3a3834, roughness: 0.94 }), pebbles, "pebble");
  add(new THREE.BoxGeometry(1.6, 0.28, 1.1), new THREE.MeshStandardMaterial({ color: 0x45423c, roughness: 0.9 }), shards, "shard");
  add(new THREE.DodecahedronGeometry(1.15, 0), new THREE.MeshStandardMaterial({ color: 0x32302c, roughness: 0.96 }), rubble, "rubble");
  add(new THREE.SphereGeometry(1.15, 7, 5), new THREE.MeshStandardMaterial({ color: 0x243022, roughness: 0.97 }), moss, "moss");
  add(new THREE.CylinderGeometry(0.08, 0.16, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0x2a2418, roughness: 0.92 }), roots, "root");
  add(new THREE.CapsuleGeometry(0.16, 1.4, 4, 7), new THREE.MeshStandardMaterial({ color: 0x6a6558, roughness: 0.78 }), bones, "bone");
}

function buildTerrain(map) {
  while (terrainGroup.children.length) terrainGroup.remove(terrainGroup.children[0]);
  resetScatterFlags();
  const wallTown = [];
  const wallCrypt = [];
  const wallWild = [];
  const positions = [];
  const blends = [];
  const rivers = [];
  const indices = [];
  const water = [];
  const lookup = new Map();
  const ts = map.tileSize;
  const road = map.art === "road";
  if (road) {
    roadHeightCache = null;
    while (terrainGroup.children.length) terrainGroup.remove(terrainGroup.children[0]);
    resetScatterFlags();
    buildRoadTerrain(map);
    return;
  }
  const cryptZone = map.art === "crypt";
  const millZone = map.art === "mill";
  const gallowsZone = map.art === "gallows";
  millWheel = millZone ? (map.props || []).find((prop) => prop.model === "mill_wheel_broken") : null;
  const river = road ? smoothRiver(map) : null;
  const floods = [];
  const vert = (c, r) => {
    const key = `${c},${r}`;
    const found = lookup.get(key);
    if (found != null) return found;
    const id = positions.length / 3;
    lookup.set(key, id);
    let y = road || map.art === "graveyard" || map.art === "kit" || map.art === "barrow" ? 0 : gallowsZone ? 0.04 : 0.08;
    let wet = 0;
    let flood = 0;
    if (millZone) {
      flood = millRace(c, r);
      y = 0.05 - flood * 0.08;
    }
    if (road) {
      y = roadHeightAt(map, c * ts, r * ts);
      wet = y < -1 ? 1 : 0;
    } else if (river) {
      const sample = river[Math.max(0, Math.min(river.length - 1, Math.round(c)))];
      if (sample && !onDeckCorner(map, c, r)) {
        const edge = Math.abs(r - sample.mid) - (sample.half - 0.45);
        if (edge < 1.7) {
          const t = Math.max(0, Math.min(1, (1.7 - edge) / 1.7));
          wet = t * t * (3 - 2 * t);
        }
      }
    }
    positions.push(c * ts, y, r * ts);
    blends.push(...blendAt(map, c, r));
    rivers.push(wet);
    floods.push(flood);
    return id;
  };
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const tile = map.tiles[row * map.cols + col];
      const x = (col + 0.5) * ts;
      const z = (row + 0.5) * ts;
      if (tile === T.WALL) {
        const kind = wallKind(map, col, row);
        const bucket = kind === "crypt" ? wallCrypt : kind === "town" ? wallTown : wallWild;
        bucket.push([x, z, wallRotation(col, row)]);
      }
      if (tile === T.WATER && !road) {
        water.push([x, z]);
        continue;
      }
      const a = vert(col, row);
      const b = vert(col + 1, row);
      const c = vert(col + 1, row + 1);
      const d = vert(col, row + 1);
      indices.push(a, d, c, a, c, b);
    }
  }
  if (indices.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("aBlend", new THREE.Float32BufferAttribute(blends, 4));
    if (road) geo.setAttribute("aRiver", new THREE.Float32BufferAttribute(rivers, 1));
    if (millZone) geo.setAttribute("aFlood", new THREE.Float32BufferAttribute(floods, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const yard = map.art === "graveyard";
    const barrowZone = map.art === "barrow";
    const mode = yard ? "graveyard" : road ? "road" : cryptZone ? "crypt" : barrowZone ? "barrow" : millZone ? "mill" : gallowsZone ? "gallows" : map.art === "kit" ? "kit" : "";
    const wheelProp = millZone ? (map.props || []).find((prop) => prop.model === "mill_wheel_broken") : null;
    const mesh = new THREE.Mesh(geo, makeGroundMaterial(yard ? 28 : cryptZone ? 64 : map.art === "kit" ? 17 : 42, mode, wheelProp));
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    terrainGroup.add(mesh);
  }
  if (map.art === "graveyard") scatterYardGrass(map);
  if (map.art === "barrow") scatterBarrowGrass(map);
  if (map.art === "kit") scatterTownGrass(map);
  if (map.art === "crypt") scatterCryptClutter(map);
  if (water.length) addTileLayer(water, 0x163040, null, 1.2, -1.1, false, 1);
  if (map.art !== "kit" && map.art !== "graveyard" && map.art !== "road" && map.art !== "crypt" && map.art !== "barrow" && map.art !== "mill" && map.art !== "gallows") {
    if (!addWallLayer(wallTown, "wall")) addTileLayer(wallTown.map(([x, z]) => [x, z]), 0x8a8680, maps.crypt, 34, 17, true, 1);
    if (!addWallLayer(wallCrypt, "wall")) addTileLayer(wallCrypt.map(([x, z]) => [x, z]), 0x6a6470, maps.crypt, 36, 18, true, 1);
    if (!addWallLayer(wallWild, "wall_broken") && !addWallLayer(wallWild, "wall")) {
      addTileLayer(wallWild.map(([x, z]) => [x, z]), 0x6a6860, maps.crypt, 28, 14, true, 1);
    }
  }
}

function townProp(map, model) {
  return (map.props || []).find((prop) => prop.model === model) || null;
}

function townNearWall(map, col, row, radius) {
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const c = col + dx;
      const r = row + dz;
      if (c < 0 || r < 0 || c >= map.cols || r >= map.rows) return true;
      if (map.tiles[r * map.cols + c] === T.WALL) return true;
    }
  }
  return false;
}

function townVisualBlend(map, col, row, tile) {
  const ts = map.tileSize;
  const x = (col + 0.5) * ts;
  const z = (row + 0.5) * ts;
  const well = townProp(map, "well");
  const gate = townProp(map, "town_gate");
  const plaza = well || map.spawn || { x, y: z };
  const distPlaza = Math.hypot(x - plaza.x, z - plaza.y);
  const distGate = gate ? Math.hypot(x - gate.x, z - gate.y) : 9999;
  let dirt = 0.16;
  let cobble = 0.84;
  let earth = 0;
  if (distPlaza < 150) {
    cobble = 1;
    dirt = 0.06;
  } else if (distPlaza < 250) {
    cobble = 0.64;
    dirt = 0.36;
  } else {
    cobble = 0.4;
    dirt = 0.52;
  }
  if (distGate < 168 || tile === T.BRIDGE) {
    dirt = Math.max(dirt, 0.74);
    cobble = Math.min(cobble, 0.36);
  }
  if (townNearWall(map, col, row, 2)) {
    earth = 0.78;
    cobble *= 0.32;
    dirt *= 0.42;
  }
  if (tile === T.WALL) {
    earth = 0.58;
    cobble = 0.42;
    dirt = 0.1;
  }
  return [dirt, cobble, earth, 0];
}

function cellBlend(tile, map, col, row) {
  if (map.art === "kit") return townVisualBlend(map, col, row, tile);
  if (tile === T.PATH) return [1, 0, 0, 0];
  if (tile === T.STONE || tile === T.WELL) return [0, 1, 0, 0];
  if (tile === T.CRYPT) return [0, 0, 1, 0];
  if (tile === T.BRIDGE) {
    if (map.art === "kit") return [1, 0, 0, 0];
    if (map.art === "graveyard") return [0.2, 0.65, 0, 0];
    if (map.art === "road") return [0, 1, 0, 0];
    if (map.art === "crypt") return [0.55, 0.15, 0.3, 0];
    if (map.art === "mill") return [0.15, 0.35, 0, 0.7];
    return [0, 0, 0, 1];
  }
  if (map.art === "mill") {
    if (tile === T.WALL && wheelPool(map, col, row)) return [0.08, 0.16, 0.2, 0];
    if (tile === T.PATH) return [1, 0.08, 0, 0];
    if (tile === T.STONE) return [0.12, 0.82, 0, 0];
    if (tile === T.CRYPT) return [0.08, 0.16, 0.2, 0];
  }
  if (tile === T.WALL) {
    const kind = wallKind(map, col, row);
    if (kind === "crypt") return [0, 0, 1, 0];
    if (kind === "town") return [0, 1, 0, 0];
  }
  return [0, 0, 0, 0];
}

function blendAt(map, c, r) {
  const acc = [0, 0, 0, 0];
  let n = 0;
  for (const [dc, dr] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
    const col = c + dc;
    const row = r + dr;
    if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) continue;
    const tile = map.tiles[row * map.cols + col];
    if (tile === T.WATER) continue;
    const sample = cellBlend(tile, map, col, row);
    for (let i = 0; i < 4; i++) acc[i] += sample[i];
    n += 1;
  }
  if (!n) return acc;
  for (let i = 0; i < 4; i++) acc[i] /= n;
  return acc;
}

function makeGroundMaterial(stoneScale, mode, wheel) {
  const yard = mode === "graveyard";
  const road = mode === "road";
  const cryptZone = mode === "crypt";
  const barrow = mode === "barrow";
  const mill = mode === "mill";
  const gallows = mode === "gallows";
  const kit = mode === "kit";
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: kit || yard || road || barrow || cryptZone ? 0.78 : 0.96,
    metalness: 0,
    normalMap: kit ? maps.townCobbleN || null : yard ? maps.yardEarthN || null : road ? maps.roadGrassN || null : barrow ? maps.barrowEarthN || null : cryptZone ? maps.cryptFlagN || null : null,
    roughnessMap: kit ? maps.townCobbleR || null : yard ? maps.yardEarthR || null : road ? maps.roadGrassR || null : barrow ? maps.barrowEarthR || null : cryptZone ? maps.cryptFlagR || null : null,
  });
  if (mat.normalMap) {
    mat.normalMap.colorSpace = THREE.NoColorSpace;
    mat.normalScale = new THREE.Vector2(kit || cryptZone ? 2.15 : yard || road || barrow ? 1.35 : 0.85, kit || cryptZone ? 2.15 : yard || road || barrow ? 1.35 : 0.85);
  }
  if (mat.roughnessMap) mat.roughnessMap.colorSpace = THREE.NoColorSpace;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrass = { value: maps.grass || null };
    shader.uniforms.uDirt = { value: maps.dirt || maps.path || null };
    shader.uniforms.uStone = { value: maps.cobble || maps.stone || null };
    shader.uniforms.uCrypt = { value: maps.crypt || null };
    shader.uniforms.uWood = { value: maps.wood || null };
    shader.uniforms.uGrave = { value: maps.graveyard || null };
    shader.uniforms.uMud = { value: maps.mud || null };
    shader.uniforms.uMoss = { value: maps.moss || null };
    shader.uniforms.uCliff = { value: maps.cliff || null };
    shader.uniforms.uCryptFloor = { value: maps.cryptFlag || maps.cryptFloor || maps.crypt || null };
    shader.uniforms.uCryptFlagN = { value: maps.cryptFlagN || null };
    shader.uniforms.uCryptMortar = { value: maps.cryptMortar || maps.cryptFlag || null };
    shader.uniforms.uCryptMortarN = { value: maps.cryptMortarN || null };
    shader.uniforms.uCryptFlagAO = { value: maps.cryptFlagAO || maps.cryptFlag || null };
    shader.uniforms.uCryptMortarAO = { value: maps.cryptMortarAO || maps.cryptMortar || null };
    shader.uniforms.uCryptFlagH = { value: maps.cryptFlagH || maps.cryptFlag || null };
    shader.uniforms.uCryptMortarH = { value: maps.cryptMortarH || maps.cryptMortar || null };
    shader.uniforms.uMoor = { value: maps.moor || maps.moss || null };
    shader.uniforms.uMillFlood = { value: maps.millFlood || maps.mud || null };
    shader.uniforms.uTownCobble = { value: maps.townCobble || maps.cobble || maps.stone || null };
    shader.uniforms.uTownMud = { value: maps.townMud || maps.mud || null };
    shader.uniforms.uTownDirt = { value: maps.townDirt || maps.townMud || maps.mud || null };
    shader.uniforms.uTownEarth = { value: maps.townEarth || maps.grass || null };
    shader.uniforms.uTownCobbleH = { value: maps.townCobbleH || maps.townCobble || null };
    shader.uniforms.uTownDirtH = { value: maps.townDirtH || maps.townDirt || null };
    shader.uniforms.uTownEarthH = { value: maps.townEarthH || maps.townEarth || null };
    shader.uniforms.uTownCobbleN = { value: maps.townCobbleN || null };
    shader.uniforms.uTownDirtN = { value: maps.townDirtN || null };
    shader.uniforms.uTownEarthN = { value: maps.townEarthN || null };
    shader.uniforms.uTownCobbleAO = { value: maps.townCobbleAO || maps.townCobble || null };
    shader.uniforms.uTownDirtAO = { value: maps.townDirtAO || maps.townDirt || null };
    shader.uniforms.uTownEarthAO = { value: maps.townEarthAO || maps.townEarth || null };
    shader.uniforms.uYardPath = { value: maps.yardPath || maps.graveyard || null };
    shader.uniforms.uYardStone = { value: maps.yardStone || maps.cobble || null };
    shader.uniforms.uYardMoss = { value: maps.yardMoss || maps.graveyard || null };
    shader.uniforms.uBarrowEarth = { value: maps.barrowEarth || maps.moor || null };
    shader.uniforms.uBarrowPath = { value: maps.barrowPath || maps.mud || null };
    shader.uniforms.uBarrowMoss = { value: maps.barrowMoss || maps.moss || null };
    shader.uniforms.uBarrowStone = { value: maps.barrowStone || maps.cobble || null };
    shader.uniforms.uRoadGrass = { value: maps.roadGrass || maps.grass || null };
    shader.uniforms.uRoadMud = { value: maps.roadMud || maps.mud || null };
    shader.uniforms.uRoadBank = { value: maps.roadBank || maps.moss || null };
    shader.uniforms.uRoadStone = { value: maps.roadStone || maps.cobble || null };
    shader.uniforms.uRoadGrassH = { value: maps.roadGrassH || maps.roadGrass || null };
    shader.uniforms.uRoadMudH = { value: maps.roadMudH || maps.roadMud || null };
    shader.uniforms.uRoadBankH = { value: maps.roadBankH || maps.roadBank || null };
    shader.uniforms.uRoadStoneH = { value: maps.roadStoneH || maps.roadStone || null };
    shader.uniforms.uRoadWaterN = { value: maps.roadWaterN || maps.roadBankN || null };
    shader.uniforms.uYard = { value: yard ? 1 : 0 };
    shader.uniforms.uRoad = { value: road ? 1 : 0 };
    shader.uniforms.uCryptZone = { value: cryptZone ? 1 : 0 };
    shader.uniforms.uBarrow = { value: barrow ? 1 : 0 };
    shader.uniforms.uMill = { value: mill ? 1 : 0 };
    shader.uniforms.uGallows = { value: gallows ? 1 : 0 };
    shader.uniforms.uKit = { value: kit ? 1 : 0 };
    shader.uniforms.uWheel = { value: new THREE.Vector2(wheel ? wheel.x : 0, wheel ? wheel.y : 0) };
    shader.uniforms.uWheelR = { value: new THREE.Vector2(4.55 * 21, 3.85 * 21) };
    shader.uniforms.uStoneScale = { value: stoneScale || 42 };
    const riverAttr = road ? "attribute float aRiver;\n" : "";
    const floodAttr = mill ? "attribute float aFlood;\n" : "";
    const riverVary = road ? "vRiver = aRiver;\n" : "vRiver = 0.0;\n";
    const floodVary = mill ? "vFlood = aFlood;\n" : "vFlood = 0.0;\n";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 aBlend;\n${riverAttr}${floodAttr}varying vec4 vBlend;\nvarying vec2 vWorld;\nvarying float vRiver;\nvarying float vFlood;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvBlend = aBlend;\n${riverVary}${floodVary}vWorld = (modelMatrix * vec4(position, 1.0)).xz;`);
    const groundSamplers = yard
      ? `uniform sampler2D uGrave;
uniform sampler2D uYardPath;
uniform sampler2D uYardStone;
uniform sampler2D uYardMoss;`
      : `uniform sampler2D uGrass;
uniform sampler2D uDirt;
uniform sampler2D uStone;
uniform sampler2D uCrypt;
uniform sampler2D uWood;
uniform sampler2D uGrave;
uniform sampler2D uMud;
uniform sampler2D uMoss;
uniform sampler2D uCliff;
uniform sampler2D uCryptFloor;
uniform sampler2D uCryptFlagN;
uniform sampler2D uCryptMortar;
uniform sampler2D uCryptMortarN;
uniform sampler2D uCryptFlagAO;
uniform sampler2D uCryptMortarAO;
uniform sampler2D uCryptFlagH;
uniform sampler2D uCryptMortarH;
uniform sampler2D uCryptFlagN;
uniform sampler2D uCryptMortar;
uniform sampler2D uCryptMortarN;
uniform sampler2D uCryptFlagAO;
uniform sampler2D uCryptMortarAO;
uniform sampler2D uCryptFlagH;
uniform sampler2D uCryptMortarH;
uniform sampler2D uMoor;
uniform sampler2D uMillFlood;
uniform sampler2D uTownCobble;
uniform sampler2D uTownMud;
uniform sampler2D uTownDirt;
uniform sampler2D uTownEarth;
uniform sampler2D uTownCobbleH;
uniform sampler2D uTownDirtH;
uniform sampler2D uTownEarthH;
uniform sampler2D uTownCobbleN;
uniform sampler2D uTownDirtN;
uniform sampler2D uTownEarthN;
uniform sampler2D uTownCobbleAO;
uniform sampler2D uTownDirtAO;
uniform sampler2D uTownEarthAO;
uniform sampler2D uYardPath;
uniform sampler2D uYardStone;
uniform sampler2D uYardMoss;
uniform sampler2D uBarrowEarth;
uniform sampler2D uBarrowPath;
uniform sampler2D uBarrowMoss;
uniform sampler2D uBarrowStone;
uniform sampler2D uRoadGrass;
uniform sampler2D uRoadMud;
uniform sampler2D uRoadBank;
uniform sampler2D uRoadStone;
uniform sampler2D uRoadGrassH;
uniform sampler2D uRoadMudH;
uniform sampler2D uRoadBankH;
uniform sampler2D uRoadStoneH;
uniform sampler2D uRoadWaterN;`;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
${groundSamplers}
uniform float uYard;
uniform float uRoad;
uniform float uCryptZone;
uniform float uBarrow;
uniform float uMill;
uniform float uGallows;
uniform float uKit;
uniform vec2 uWheel;
uniform vec2 uWheelR;
uniform float uStoneScale;
varying vec4 vBlend;
varying vec2 vWorld;
varying float vRiver;
varying float vFlood;
float yardHash(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float yardNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = yardHash(i);
  float b = yardHash(i + vec2(1.0, 0.0));
  float c = yardHash(i + vec2(0.0, 1.0));
  float d = yardHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`)
      .replace("#include <color_fragment>", yard ? `#include <color_fragment>
vec3 stone = vec3(0.28, 0.28, 0.26);
vec2 yardA = vWorld / 96.0;
vec2 yardB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 206.0);
vec2 yardC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 58.0);
vec3 earth = texture2D(uGrave, yardA).rgb * 0.58
  + texture2D(uGrave, yardB).rgb * 0.28
  + texture2D(uGrave, yardC).rgb * 0.14;
earth *= vec3(1.05, 1.08, 0.96);
vec2 pA = vWorld / 88.0;
vec2 pB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 188.0);
vec3 mud = texture2D(uYardPath, pA).rgb * 0.64 + texture2D(uYardPath, pB).rgb * 0.36;
mud *= vec3(1.18, 1.02, 0.80);
vec2 mA = vWorld / 92.0;
vec3 mossYard = texture2D(uYardMoss, mA).rgb * vec3(0.92, 0.98, 0.82);
vec2 sA = vWorld / 80.0;
vec2 sB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 172.0);
stone = texture2D(uYardStone, sA).rgb * 0.62 + texture2D(uYardStone, sB).rgb * 0.38;
stone *= vec3(0.96, 0.98, 0.92);
vec2 warp = vWorld + vec2(yardNoise(vWorld / 70.0) - 0.5, yardNoise(vWorld.yx / 64.0) - 0.5) * 150.0;
float fbm = yardNoise(warp / 22.0) * 0.52 + yardNoise(warp / 11.0) * 0.30 + yardNoise(warp / 6.0) * 0.18;
float pathMask = clamp(vBlend.x + (fbm - 0.5) * 1.55, 0.0, 1.0);
float mossT = smoothstep(0.38, 0.62, yardNoise(vWorld / 48.0));
vec3 col = mix(earth, mossYard, mossT * (1.0 - pathMask));
col = mix(col, mud, smoothstep(0.18, 0.82, pathMask));
col = mix(col, stone, smoothstep(0.18, 0.82, vBlend.y));
float flags = smoothstep(0.40, 0.68, pathMask) * smoothstep(0.36, 0.62, yardNoise(vWorld / 36.0));
col = mix(col, stone * vec3(0.78, 0.80, 0.74), flags * 0.55);
col *= mix(vec3(1.0), vec3(0.72, 0.78, 0.84), smoothstep(0.38, 0.72, yardNoise(vWorld / 58.0)) * 0.40);
float puddle = smoothstep(0.58, 0.78, yardNoise(vWorld / 54.0)) * pathMask;
col = mix(col, col * vec3(0.55, 0.60, 0.64), puddle);
diffuseColor.rgb = col;` : `#include <color_fragment>
${road ? `vec3 grass = vec3(0.12, 0.14, 0.10);
vec3 dirt = vec3(0.16, 0.12, 0.08);
vec3 stone = vec3(0.28, 0.28, 0.26);
vec3 cryptC = vec3(0.18, 0.19, 0.20);
vec3 wood = vec3(0.16, 0.11, 0.07);` : `vec3 grass = texture2D(uGrass, vWorld / 70.0).rgb;
vec2 macroUv = mat2(0.82, -0.57, 0.57, 0.82) * (vWorld / 600.0);
float macro = texture2D(uGrass, macroUv).r;
float shade = (macro - 0.5) * 0.24;
grass *= (1.0 + shade) * mix(vec3(0.94, 0.98, 1.03), vec3(1.04, 1.0, 0.94), macro);
vec3 dirt = texture2D(uDirt, vWorld / 52.0).rgb;
vec3 stone = texture2D(uStone, vWorld / uStoneScale).rgb;
vec3 cryptC = texture2D(uCrypt, vWorld / 46.0).rgb;
vec3 wood = texture2D(uWood, vWorld / 36.0).rgb;`}
vec3 ground = grass;
vec3 path = dirt;
if (uYard > 0.5) {
  vec2 yardA = vWorld / 78.0;
  vec2 yardB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 168.0);
  vec2 yardC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 48.0);
  vec3 earth = texture2D(uGrave, yardA).rgb * 0.58
    + texture2D(uGrave, yardB).rgb * 0.28
    + texture2D(uGrave, yardC).rgb * 0.14;
  earth *= vec3(0.92, 0.96, 0.84);
  vec2 pA = vWorld / 70.0;
  vec2 pB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 150.0);
  vec3 mud = texture2D(uYardPath, pA).rgb * 0.64 + texture2D(uYardPath, pB).rgb * 0.36;
  mud *= vec3(1.12, 0.96, 0.74);
  vec2 mA = vWorld / 74.0;
  vec2 mB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 160.0);
  vec3 mossYard = texture2D(uYardMoss, mA).rgb * 0.62 + texture2D(uYardMoss, mB).rgb * 0.38;
  mossYard *= vec3(0.84, 0.90, 0.74);
  vec2 sA = vWorld / 64.0;
  vec2 sB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 138.0);
  vec2 sC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 40.0);
  stone = texture2D(uYardStone, sA).rgb * 0.58
    + texture2D(uYardStone, sB).rgb * 0.28
    + texture2D(uYardStone, sC).rgb * 0.14;
  stone *= vec3(0.90, 0.92, 0.86);
  ground = mix(earth, mossYard, smoothstep(0.38, 0.62, yardNoise(vWorld / 48.0)));
  path = mud;
}
if (uRoad > 0.5) {
  vec2 gA = vWorld / 92.0;
  vec2 gB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 210.0);
  vec2 gC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 54.0);
  vec2 gD = mat2(0.28, -0.96, 0.96, 0.28) * (vWorld / 147.0);
  vec3 meadow = texture2D(uRoadGrass, gA).rgb * 0.58
    + texture2D(uRoadGrass, gB).rgb * 0.28
    + texture2D(uRoadGrass, gC).rgb * 0.14;
  meadow = mix(meadow, texture2D(uRoadGrass, gD).rgb, 0.22 + 0.16 * yardNoise(vWorld / 73.0));
  float rWide = yardNoise(vWorld / 280.0);
  float rMid = yardNoise(mat2(0.66, -0.75, 0.75, 0.66) * (vWorld / 110.0));
  meadow *= mix(vec3(0.78, 0.92, 0.70), vec3(0.96, 1.02, 0.78), smoothstep(0.28, 0.72, rWide));
  meadow *= 0.96 + (rMid - 0.5) * 0.10;
  vec2 mA = vWorld / 84.0;
  vec2 mB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 196.0);
  vec3 mud = texture2D(uRoadMud, mA).rgb * 0.64 + texture2D(uRoadMud, mB).rgb * 0.36;
  float wetMud = yardNoise(vWorld / 64.0);
  mud *= mix(vec3(1.18, 0.92, 0.62), vec3(0.78, 0.70, 0.58), smoothstep(0.40, 0.72, wetMud));
  float along = vWorld.x * 0.35 + vWorld.y * 0.94;
  float across = -vWorld.x * 0.94 + vWorld.y * 0.35;
  float rut = yardNoise(vec2(across / 26.0, along / 140.0));
  mud = mix(mud, mud * vec3(0.55, 0.50, 0.44), smoothstep(0.42, 0.64, rut) * 0.62);
  ground = meadow;
  path = mud;
  vec2 sA = vWorld / 92.0;
  vec2 sB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 210.0);
  vec2 sC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 54.0);
  stone = texture2D(uRoadStone, sA).rgb * 0.58
    + texture2D(uRoadStone, sB).rgb * 0.28
    + texture2D(uRoadStone, sC).rgb * 0.14;
  stone *= vec3(0.78, 0.80, 0.76);
}
if (uBarrow > 0.5) {
  vec2 hA = vWorld / 94.0;
  vec2 hB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 202.0);
  vec2 hC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 58.0);
  vec3 heath = texture2D(uBarrowEarth, hA).rgb * 0.58
    + texture2D(uBarrowEarth, hB).rgb * 0.28
    + texture2D(uBarrowEarth, hC).rgb * 0.14;
  heath *= vec3(0.90, 0.94, 0.82);
  vec2 pA = vWorld / 86.0;
  vec2 pB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 184.0);
  vec3 peat = texture2D(uBarrowPath, pA).rgb * 0.64 + texture2D(uBarrowPath, pB).rgb * 0.36;
  peat *= vec3(1.22, 1.02, 0.76);
  vec2 mA = vWorld / 90.0;
  vec2 mB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 194.0);
  vec3 mossMoor = texture2D(uBarrowMoss, mA).rgb * 0.62 + texture2D(uBarrowMoss, mB).rgb * 0.38;
  mossMoor *= vec3(0.82, 0.88, 0.72);
  vec2 sA = vWorld / 78.0;
  vec2 sB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 168.0);
  vec2 sC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 48.0);
  stone = texture2D(uBarrowStone, sA).rgb * 0.58
    + texture2D(uBarrowStone, sB).rgb * 0.28
    + texture2D(uBarrowStone, sC).rgb * 0.14;
  stone *= vec3(0.88, 0.90, 0.84);
  ground = mix(heath, mossMoor, smoothstep(0.36, 0.64, yardNoise(vWorld / 46.0)));
  path = peat;
}
if (uGallows > 0.5) {
  vec2 fA = vWorld / 168.0;
  vec2 fB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 390.0);
  vec2 fC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 92.0);
  vec3 floorC = texture2D(uMoss, fA).rgb * 0.46
    + texture2D(uGrave, fB).rgb * 0.36
    + texture2D(uMoss, fC).rgb * 0.18;
  float gWide = yardNoise(vWorld / 460.0);
  float gMid = yardNoise(mat2(0.66, -0.75, 0.75, 0.66) * (vWorld / 170.0));
  floorC *= mix(vec3(0.72, 0.82, 0.76), vec3(0.96, 0.9, 0.82), smoothstep(0.28, 0.74, gWide));
  floorC *= 0.62 + (gMid - 0.5) * 0.05;
  float fLum = dot(floorC, vec3(0.30, 0.52, 0.18));
  floorC = mix(vec3(fLum), floorC, 0.42);
  vec2 dA = vWorld / 78.0;
  vec2 dB = mat2(0.84, -0.54, 0.54, 0.84) * (vWorld / 190.0);
  vec3 mud = texture2D(uMud, dA).rgb * 0.62 + texture2D(uDirt, dB).rgb * 0.38;
  float mLum = dot(mud, vec3(0.30, 0.52, 0.18));
  mud = mix(vec3(mLum), mud, 0.5);
  mud *= vec3(1.25, 0.92, 0.62);
  float along = vWorld.x * 0.35 + vWorld.y * 0.94;
  float across = -vWorld.x * 0.94 + vWorld.y * 0.35;
  float rut = yardNoise(vec2(across / 26.0, along / 140.0));
  float rutB = yardNoise(vec2(across / 15.0 + 4.0, along / 80.0));
  mud = mix(mud, mud * vec3(0.55, 0.5, 0.44), smoothstep(0.42, 0.62, rut) * 0.7);
  mud = mix(mud, mud * vec3(0.7, 0.64, 0.55), smoothstep(0.55, 0.75, rutB) * 0.45);
  ground = floorC;
  path = mud;
}
float mottle = ${yard || road || barrow ? "0.5" : "texture2D(uGrass, vWorld / 150.0).r"};
vec3 col = (uYard > 0.5 || uRoad > 0.5 || uBarrow > 0.5 || uGallows > 0.5) ? ground : mix(ground, path, smoothstep(0.34, 0.66, mottle) * 0.42);
float roadMask = vBlend.x;
if (uGallows > 0.5) roadMask = clamp(vBlend.x + (yardNoise(vWorld / 120.0) - 0.5) * 0.55, 0.0, 1.0);
if (uYard > 0.5 || uBarrow > 0.5) {
  vec2 warp = vWorld + vec2(yardNoise(vWorld / 70.0) - 0.5, yardNoise(vWorld.yx / 64.0) - 0.5) * 150.0;
  float fbm = yardNoise(warp / 22.0) * 0.52 + yardNoise(warp / 11.0) * 0.30 + yardNoise(warp / 6.0) * 0.18;
  roadMask = clamp(vBlend.x + (fbm - 0.5) * 1.55, 0.0, 1.0);
  vec3 earthSample = mix(texture2D(uGrave, vWorld / 78.0).rgb, texture2D(uBarrowEarth, vWorld / 78.0).rgb, step(0.5, uBarrow));
  vec3 pathSample = mix(texture2D(uYardPath, vWorld / 70.0).rgb, texture2D(uBarrowPath, vWorld / 70.0).rgb, step(0.5, uBarrow));
  vec3 mossSample = mix(texture2D(uYardMoss, vWorld / 74.0).rgb, texture2D(uBarrowMoss, vWorld / 74.0).rgb, step(0.5, uBarrow));
  float eh = dot(earthSample, vec3(0.30, 0.52, 0.18));
  float ph = dot(pathSample, vec3(0.30, 0.52, 0.18));
  float mh = dot(mossSample, vec3(0.30, 0.52, 0.18));
  float sh = dot(stone, vec3(0.30, 0.52, 0.18));
  float mossT = smoothstep(0.38, 0.62, yardNoise(vWorld / 48.0));
  float waM = eh + (1.0 - mossT);
  float wbM = mh + mossT;
  float hmM = max(waM, wbM) - 0.18;
  mossT = max(wbM - hmM, 0.0) / max(max(waM - hmM, 0.0) + max(wbM - hmM, 0.0), 1e-4);
  vec3 mossTint = uBarrow > 0.5
    ? texture2D(uBarrowMoss, vWorld / 74.0).rgb * vec3(0.70, 0.76, 0.62)
    : texture2D(uYardMoss, vWorld / 74.0).rgb * vec3(0.70, 0.76, 0.62);
  col = mix(ground, mossTint, mossT * (1.0 - roadMask));
  float pathT = smoothstep(0.18, 0.82, roadMask);
  float wa = mix(eh, mh, mossT) + (1.0 - pathT);
  float wb = ph + pathT;
  float hm = max(wa, wb) - 0.18;
  pathT = max(wb - hm, 0.0) / max(max(wa - hm, 0.0) + max(wb - hm, 0.0), 1e-4);
  col = mix(col, path, pathT);
  float cobbleT = smoothstep(0.18, 0.82, vBlend.y);
  col = mix(col, stone, cobbleT);
  float flags = smoothstep(0.40, 0.68, pathT) * smoothstep(0.36, 0.62, yardNoise(vWorld / 36.0)) * (1.0 - cobbleT);
  col = mix(col, stone * vec3(0.70, 0.72, 0.68), flags * 0.7);
  col *= mix(vec3(1.0), vec3(0.62, 0.68, 0.74), smoothstep(0.38, 0.72, yardNoise(vWorld / 58.0)) * 0.55);
  float puddle = smoothstep(0.58, 0.78, yardNoise(vWorld / 54.0)) * pathT * (1.0 - cobbleT);
  puddle *= smoothstep(0.35, 0.62, 1.0 - ph);
  col = mix(col, col * vec3(0.42, 0.48, 0.52), puddle);
  col *= mix(0.84, 1.0, mix(eh, ph, pathT));
} else {
  col = mix(col, path, smoothstep(0.15, 0.85, roadMask));
}
col = mix(col, stone, smoothstep(0.15, 0.85, vBlend.y));
col = mix(col, cryptC, smoothstep(0.15, 0.85, vBlend.z));
col = mix(col, wood, smoothstep(0.15, 0.85, vBlend.w));
if (uRoad > 0.5) {
  vec2 warp = vWorld + vec2(yardNoise(vWorld / 70.0) - 0.5, yardNoise(vWorld.yx / 64.0) - 0.5) * 160.0;
  float fbm = yardNoise(warp / 28.0) * 0.52 + yardNoise(warp / 13.0) * 0.30 + yardNoise(warp / 7.0) * 0.18;
  float roadMask = clamp(vBlend.x + (fbm - 0.5) * 1.7, 0.0, 1.0);
  float gh = texture2D(uRoadGrassH, vWorld / 78.0).r;
  float mh = texture2D(uRoadMudH, vWorld / 70.0).r;
  float sh = texture2D(uRoadStoneH, vWorld / 64.0).r;
  float bh = texture2D(uRoadBankH, vWorld / 74.0).r;
  float roadT = smoothstep(0.12, 0.78, roadMask);
  float wa = gh + (1.0 - roadT);
  float wb = mh + roadT;
  float hm = max(wa, wb) - 0.18;
  roadT = max(wb - hm, 0.0) / max(max(wa - hm, 0.0) + max(wb - hm, 0.0), 1e-4);
  col = mix(ground * vec3(0.92, 0.98, 0.78), path * vec3(1.15, 0.92, 0.68), roadT);
  float cobbleT = smoothstep(0.18, 0.82, vBlend.y);
  col = mix(col, stone * vec3(0.70, 0.72, 0.68), cobbleT);
  vec3 bank = texture2D(uRoadBank, vWorld / 74.0).rgb * vec3(0.58, 0.62, 0.54);
  float shore = smoothstep(0.02, 0.55, vRiver + (yardNoise(vWorld / 46.0) - 0.5) * 0.35);
  col = mix(col, bank, shore * (1.0 - cobbleT));
  float puddle = smoothstep(0.58, 0.78, yardNoise(vWorld / 54.0)) * roadT * (1.0 - cobbleT) * (1.0 - smoothstep(0.2, 0.6, vRiver));
  puddle *= smoothstep(0.35, 0.62, 1.0 - mh);
  col = mix(col, col * vec3(0.42, 0.48, 0.52), puddle);
  vec3 nA = texture2D(uRoadWaterN, vWorld / 86.0).rgb;
  vec3 deep = vec3(0.035, 0.07, 0.08) + vec3(0.03, 0.05, 0.055) * (nA.r - 0.5);
  col = mix(col, deep, smoothstep(0.18, 0.72, vRiver));
  col *= mix(0.78, 1.0, mix(gh, mh, roadT));
}
if (uCryptZone > 0.5) {
  vec2 cA = vWorld / 86.0;
  vec2 cB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 168.0);
  vec2 cC = mat2(-0.46, 0.89, -0.89, -0.46) * (vWorld / 48.0);
  vec3 flag = texture2D(uCryptFloor, cA).rgb * 0.58
    + texture2D(uCryptFloor, cB).rgb * 0.27
    + texture2D(uCryptFloor, cC).rgb * 0.15;
  vec3 mortar = texture2D(uCryptMortar, vWorld / 72.0).rgb * 0.62
    + texture2D(uCryptMortar, mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 140.0)).rgb * 0.38;
  float fh = texture2D(uCryptFlagH, vWorld / 86.0).r;
  float mh = texture2D(uCryptMortarH, vWorld / 72.0).r;
  float seam = smoothstep(0.28, 0.62, yardNoise(vWorld / 34.0) + (mh - fh) * 0.55);
  col = mix(flag * vec3(0.96, 0.98, 0.94), mortar * vec3(0.82, 0.84, 0.74), seam * 0.55);
  float ao = mix(texture2D(uCryptFlagAO, vWorld / 86.0).r, texture2D(uCryptMortarAO, vWorld / 72.0).r, seam);
  col *= mix(0.82, 1.0, ao);
  float damp = smoothstep(0.42, 0.74, yardNoise(vWorld / 58.0));
  col *= mix(vec3(1.0), vec3(0.72, 0.78, 0.82), damp * 0.42);
  vec3 ring = col * vec3(1.08, 1.02, 0.94);
  col = mix(col, ring, smoothstep(0.2, 0.75, vBlend.x));
}
if (uKit > 0.5) {
  vec2 cA = vWorld / 78.0;
  vec2 cB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 168.0);
  vec2 cC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 48.0);
  vec3 cobble = texture2D(uTownCobble, cA).rgb * 0.58
    + texture2D(uTownCobble, cB).rgb * 0.28
    + texture2D(uTownCobble, cC).rgb * 0.14;
  cobble *= vec3(0.92, 0.94, 0.90);
  vec2 dA = vWorld / 70.0;
  vec2 dB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 150.0);
  vec3 dirt = texture2D(uTownDirt, dA).rgb * 0.64 + texture2D(uTownDirt, dB).rgb * 0.36;
  dirt *= vec3(1.16, 0.98, 0.74);
  vec2 eA = vWorld / 74.0;
  vec2 eB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 158.0);
  vec3 earth = texture2D(uTownEarth, eA).rgb * 0.62 + texture2D(uTownEarth, eB).rgb * 0.38;
  earth *= vec3(0.84, 0.88, 0.72);
  vec2 warp = vWorld + vec2(yardNoise(vWorld / 70.0) - 0.5, yardNoise(vWorld.yx / 64.0) - 0.5) * 140.0;
  float fbm = yardNoise(warp / 24.0) * 0.52 + yardNoise(warp / 11.0) * 0.30 + yardNoise(warp / 6.0) * 0.18;
  float dirtMask = clamp(vBlend.x + (fbm - 0.5) * 1.35, 0.0, 1.0);
  float cobbleMask = clamp(vBlend.y + (yardNoise(warp / 28.0) - 0.5) * 0.85, 0.0, 1.0);
  float earthMask = clamp(vBlend.z + (fbm - 0.5) * 1.25, 0.0, 1.0);
  float ch = texture2D(uTownCobbleH, vWorld / 78.0).r;
  float dh = texture2D(uTownDirtH, vWorld / 70.0).r;
  float eh = texture2D(uTownEarthH, vWorld / 74.0).r;
  float dirtT = smoothstep(0.16, 0.84, dirtMask);
  float wa = ch + (1.0 - dirtT);
  float wb = dh + dirtT;
  float hm = max(wa, wb) - 0.18;
  dirtT = max(wb - hm, 0.0) / max(max(wa - hm, 0.0) + max(wb - hm, 0.0), 1e-4);
  col = mix(cobble, dirt, dirtT);
  float earthT = smoothstep(0.14, 0.82, earthMask);
  float ea = mix(ch, dh, dirtT) + (1.0 - earthT);
  float eb = eh + earthT;
  float em = max(ea, eb) - 0.18;
  earthT = max(eb - em, 0.0) / max(max(ea - em, 0.0) + max(eb - em, 0.0), 1e-4);
  col = mix(col, earth, earthT);
  float wear = yardNoise(vec2((-vWorld.x * 0.92 + vWorld.y * 0.38) / 30.0, (vWorld.x * 0.38 + vWorld.y * 0.92) / 140.0));
  col = mix(col, col * vec3(0.64, 0.58, 0.50), smoothstep(0.50, 0.72, wear) * dirtT * (1.0 - earthT) * 0.45);
  float wet = smoothstep(0.42, 0.74, yardNoise(vWorld / 58.0));
  float puddle = wet * dirtT * (1.0 - cobbleMask * 0.55) * (1.0 - earthT * 0.4);
  puddle *= smoothstep(0.32, 0.62, 1.0 - dh);
  col = mix(col, col * vec3(0.46, 0.52, 0.58), puddle);
  col *= mix(vec3(1.0), vec3(0.78, 0.82, 0.88), wet * 0.38);
  float ao = mix(texture2D(uTownCobbleAO, vWorld / 78.0).r, texture2D(uTownDirtAO, vWorld / 70.0).r, dirtT);
  ao = mix(ao, texture2D(uTownEarthAO, vWorld / 74.0).r, earthT);
  col *= mix(0.84, 1.0, ao);
}
if (uMill > 0.5) {
  float nWide = yardNoise(vWorld / 260.0);
  float nMid = yardNoise(mat2(0.7, -0.72, 0.72, 0.7) * (vWorld / 92.0));
  vec2 mA = vWorld / 96.0;
  vec2 mB = mat2(0.8, -0.6, 0.6, 0.8) * (vWorld / 230.0);
  vec3 mud = texture2D(uMud, mA).rgb * 0.62 + texture2D(uMillFlood, mB).rgb * 0.38;
  mud *= mix(vec3(1.2, 0.9, 0.62), vec3(0.95, 0.82, 0.66), smoothstep(0.3, 0.72, nWide));
  mud *= 0.82 + (nMid - 0.5) * 0.08;
  vec2 sA = vWorld / 170.0;
  vec2 sB = mat2(0.82, -0.57, 0.57, 0.82) * (vWorld / 320.0);
  vec3 flagM = texture2D(uCryptFloor, sA).rgb * 0.58 + texture2D(uMoss, sB).rgb * 0.42;
  flagM *= vec3(0.78, 0.84, 0.72);
  float stones = yardNoise(mat2(0.66, -0.75, 0.75, 0.66) * (vWorld / 54.0));
  vec3 earth = mix(mud, flagM, smoothstep(0.42, 0.72, stones) * 0.72);
  vec2 warp = vWorld + vec2(yardNoise(vWorld / 140.0) - 0.5, yardNoise(vWorld.yx / 120.0) - 0.5) * 48.0;
  float along = warp.x * 0.55 + warp.y * 0.84;
  float across = -warp.x * 0.84 + warp.y * 0.55;
  vec3 plank = texture2D(uWood, vec2(along / 46.0, across / 20.0)).rgb;
  plank *= vec3(1.05, 0.78, 0.5);
  float board = yardNoise(vec2(along / 70.0, across / 18.0));
  float plankMask = smoothstep(0.25, 0.75, vBlend.x) * smoothstep(0.34, 0.68, board);
  earth = mix(earth, plank, plankMask * 0.85);
  earth *= vec3(0.78, 0.7, 0.6);
  float race = clamp(vFlood, 0.0, 1.0);
  vec2 bedA = vWorld / 78.0;
  vec2 bedB = mat2(0.84, -0.54, 0.54, 0.84) * (vWorld / 36.0);
  vec3 silt = texture2D(uMud, bedA).rgb * 0.7 + texture2D(uMillFlood, bedB).rgb * 0.3;
  silt *= vec3(1.45, 1.18, 0.78);
  float crack = yardNoise(vWorld / 13.0);
  float crackB = yardNoise(mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 8.5));
  float fissure = smoothstep(0.47, 0.53, crack) * smoothstep(0.42, 0.58, crackB);
  silt = mix(silt, silt * vec3(0.42, 0.36, 0.3), fissure * 0.7);
  float peb = yardNoise(vWorld / 6.8 + vec2(2.0, 5.0));
  float pebB = yardNoise(vWorld / 3.6);
  float cobble = smoothstep(0.64, 0.8, peb) * smoothstep(0.35, 0.7, pebB);
  vec3 cob = texture2D(uCryptFloor, vWorld / 34.0).rgb * vec3(0.9, 0.84, 0.72);
  silt = mix(silt, cob, cobble * race * 0.6);
  vec3 mossBed = texture2D(uMoss, vWorld / 52.0).rgb * vec3(0.62, 0.78, 0.52);
  float bankMoss = smoothstep(0.12, 0.42, race) * (1.0 - smoothstep(0.58, 0.9, race));
  vec3 bed = mix(silt, mossBed, bankMoss * 0.5);
  bed *= 0.78 + (nMid - 0.5) * 0.06;
  vec3 bankMud = earth * vec3(0.88, 0.92, 0.84);
  float bank = smoothstep(0.04, 0.36, race);
  float channel = smoothstep(0.28, 0.72, race);
  col = mix(earth, mix(bankMud, bed, channel), bank);
  col *= 0.96;
}
diffuseColor.rgb = col;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
if (uKit > 0.5 || uYard > 0.5 || uRoad > 0.5 || uBarrow > 0.5) {
  float wetPatch = smoothstep(0.32, 0.72, yardNoise(vWorld / 64.0));
  float wetAmt = uRoad > 0.5 ? max(wetPatch, vRiver) : wetPatch;
  float roadPuddle = uRoad > 0.5 || uBarrow > 0.5 ? smoothstep(0.58, 0.78, yardNoise(vWorld / 54.0)) : 0.0;
  roughnessFactor = mix(roughnessFactor, uRoad > 0.5 || uBarrow > 0.5 ? 0.08 : ((uYard > 0.5) ? 0.14 : 0.24), max(wetAmt, roadPuddle) * ((uYard > 0.5 || uRoad > 0.5 || uBarrow > 0.5) ? 0.9 : 0.72));
}`);
  };
  return mat;
}

function addWallLayer(spots, name) {
  const src = templates.get(PROP_URLS[name]);
  if (!src || !spots.length) return false;
  let mesh = null;
  src.traverse((child) => {
    if (!mesh && child.isMesh) mesh = child;
  });
  if (!mesh) return false;
  const mat = standardFrom(mesh.material, mesh);
  const fill = new THREE.InstancedMesh(mesh.geometry, mat, spots.length);
  fill.castShadow = true;
  fill.receiveShadow = true;
  fill.frustumCulled = false;
  const dummy = new THREE.Object3D();
  spots.forEach(([x, z], i) => {
    const col = Math.floor(x / 32);
    const row = Math.floor(z / 32);
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, wallRotation(col, row), 0);
    dummy.scale.set(8, 11, 8);
    dummy.updateMatrix();
    fill.setMatrixAt(i, dummy.matrix);
  });
  fill.instanceMatrix.needsUpdate = true;
  terrainGroup.add(fill);
  return true;
}

function wallRotation(col, row) {
  if (!mapRef) return 0;
  const open = (dc, dr) => {
    const tile = at(mapRef, col + dc, row + dr);
    return tile != null && tile !== T.WALL;
  };
  const north = open(0, -1);
  const south = open(0, 1);
  const east = open(1, 0);
  const west = open(-1, 0);
  if ((east || west) && !(north || south)) return Math.PI / 2;
  if (east && south) return Math.PI / 4;
  if (west && south) return -Math.PI / 4;
  return 0;
}

function addTileLayer(spots, color, map, height, y, wall, repeat) {
  if (!spots.length) return;
  const geo = new THREE.BoxGeometry(wall ? 31 : 32, height, wall ? 31 : 32);
  const mat = paintMat(color, tiled(map, repeat || (wall ? 1 : 1.1)));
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
  smokes.length = 0;
  ropes.length = 0;
  shrineGems.length = 0;
  warmSpots.length = 0;
  southGateRoot = null;
  southGateSpot = null;
  if (map.art === "graveyard" || map.art === "road" || map.art === "crypt" || map.art === "barrow" || map.art === "mill" || map.art === "gallows") {
    buildKitProps(map);
    return;
  }
  const ts = map.tileSize;
  const piles = {
    graveA: [],
    graveB: [],
    gravestone: [],
    coffin: [],
    candle: [],
    skull: [],
    fence: [],
    fenceBroken: [],
    post: [],
    treeS: [],
    treeM: [],
    treeL: [],
    crypt: [],
  };
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const tile = map.tiles[row * map.cols + col];
      const x = (col + 0.5) * ts;
      const z = (row + 0.5) * ts;
      const n = hash(col, row);
      if (tile === T.GRAVE) {
        const yaw = ((n % 9) - 4) * 0.08;
        if (n % 5 === 0) piles.gravestone.push([x, z, yaw, 11]);
        else if (n % 2 === 0) piles.graveA.push([x, z, yaw, 8]);
        else piles.graveB.push([x, z, yaw + 0.2, 8]);
        if (n % 3 === 0) piles.candle.push([x + 7, z + 5, yaw, 7]);
        if (n % 4 === 1) piles.skull.push([x - 6, z + 2, yaw, 7]);
        if (n % 8 === 0) piles.coffin.push([x, z + 6, yaw + 0.6, 6]);
        if (at(map, col + 1, row) != null && at(map, col + 1, row) !== T.GRAVE && at(map, col + 1, row) !== T.WALL) {
          const lean = ((hash(col + 2, row) % 5) - 2) * 0.06;
          const edge = n % 4 === 0 ? piles.fenceBroken : piles.fence;
          edge.push([(col + 1) * ts, z, Math.PI / 2 + lean, 8]);
        }
        if (at(map, col, row + 1) != null && at(map, col, row + 1) !== T.GRAVE && at(map, col, row + 1) !== T.WALL) {
          const lean = ((hash(col, row + 3) % 5) - 2) * 0.06;
          const edge = n % 5 === 0 ? piles.fenceBroken : piles.fence;
          edge.push([x, (row + 1) * ts, lean, 8]);
          if (n % 6 === 0) piles.post.push([(col + 1) * ts, (row + 1) * ts, lean, 8]);
        }
      } else if (tile === T.TREE) {
        const yaw = n * 0.17;
        const lean = ((n % 7) - 3) * 0.04;
        if (n % 41 === 0) piles.crypt.push([x, z, yaw, 5.4]);
        else if (n % 3 === 0) piles.treeL.push([x, z, yaw, 9.5, lean]);
        else if (n % 3 === 1) piles.treeM.push([x, z, yaw, 9, lean]);
        else piles.treeS.push([x, z, yaw, 8.5, lean]);
      } else if (tile === T.WELL) propGroup.add(makeWell(x, z));
    }
  }
  lay("graveA", piles.graveA);
  lay("graveB", piles.graveB);
  lay("gravestone", piles.gravestone);
  lay("coffin", piles.coffin);
  lay("candles", piles.candle);
  lay("skullCandle", piles.skull);
  lay("fence", piles.fence);
  lay("fenceBroken", piles.fenceBroken);
  lay("fencePost", piles.post);
  lay("treeSmall", piles.treeS);
  lay("treeMedium", piles.treeM);
  lay("treeLarge", piles.treeL);
  lay("mausoleum", piles.crypt);
  for (const spot of piles.candle.concat(piles.skull)) warmSpots.push({ x: spot[0], z: spot[1], candle: true });
  for (const prop of map.props) {
    if (map.art === "kit" && prop.model === "grass_tufts") continue;
    if (skipYardWeed(map, prop.model)) continue;
    if (prop.model) {
      const drawn = placeKit(prop);
      if (prop.light === "lantern" || prop.light === "torch") {
        warmSpots.push({
          x: prop.x,
          z: prop.y,
          lantern: prop.light === "lantern",
          torch: prop.light === "torch",
        });
      }
      if (!drawn && prop.kind === "sign") propGroup.add(makeSign(prop.x, prop.y));
      else if (!drawn && prop.kind === "well") propGroup.add(makeWell(prop.x, prop.y));
      continue;
    }
    if (prop.kind === "torch") {
      warmSpots.push({ x: prop.x, z: prop.y, fire: false });
      if (!dropProp("torch", prop.x, prop.y, 22, 0.2)) propGroup.add(makeCampfire(prop.x, prop.y));
    } else if (prop.kind === "fire") {
      warmSpots.push({ x: prop.x, z: prop.y, fire: true });
      propGroup.add(makeCampfire(prop.x, prop.y));
    } else if (prop.kind === "stall") propGroup.add(makeStall(prop.x, prop.y));
    else if (prop.kind === "banner") {
      if (!dropProp("banner", prop.x, prop.y, 28, 0.4)) propGroup.add(makeBanner(prop.x, prop.y));
    } else if (prop.kind === "sign") propGroup.add(makeSign(prop.x, prop.y));
    else if (prop.kind === "exit") propGroup.add(makeArch(prop.x, prop.y, prop.name));
    else if (prop.kind === "rope") propGroup.add(makeRope(prop.x, prop.y));
    else if (prop.kind === "gibbet") propGroup.add(makeGibbet(prop.x, prop.y));
    else if (prop.kind === "shrine") propGroup.add(makeShrine(prop.x, prop.y));
  }
  if (map.art === "kit") {
    addTownMist(map);
    placeTownPlantScatter(map);
  }
  if (map.art !== "kit" && templates.get(PROP_URLS.pillar) && map.cols > 42 && map.rows > 36) {
    const col = 40;
    const row = 34;
    const tile = map.tiles[row * map.cols + col];
    if (tile != null && tile !== T.WALL) dropProp("pillar", (col + 0.5) * ts, (row + 0.5) * ts, 46, 0.4);
  }
  const waiting = [];
  for (const prop of map.props || []) {
    if (!prop.model) continue;
    const url = envUrl(townMesh(prop.model, map.art === "kit", prop));
    if (templates.has(url) || modelLoading.has(url) || waiting.includes(url)) continue;
    waiting.push(url);
  }
  if (waiting.length) loadUrls(waiting, () => { if (mapRef === map) buildProps(map); });
  buildTitleBits();
}

function buildKitProps(map) {
  const groups = new Map();
  const mists = [];
  for (const prop of map.props || []) {
    if (prop.kind === "mist") {
      mists.push(prop);
      continue;
    }
    if (!prop.model) continue;
    if (map.art === "kit" && prop.model === "grass_tufts") continue;
    if (skipYardWeed(map, prop.model) || skipBarrowWeed(map, prop.model)) continue;
    if (prop.light === "lantern" || prop.light === "torch" || prop.light === "shrine" || prop.light === "fire") {
      warmSpots.push({
        x: prop.x,
        z: prop.y,
        lantern: prop.light === "lantern",
        torch: prop.light === "torch",
        shrine: prop.light === "shrine",
        fire: prop.light === "fire",
      });
    }
    const groupKey = map.art === "barrow" ? `${prop.model}|${barrowMesh(prop.model, prop)}` : prop.model;
    const list = groups.get(groupKey) || [];
    list.push(prop);
    groups.set(groupKey, list);
  }
  const waiting = [];
  for (const [groupKey, list] of groups) {
    const model = map.art === "barrow" ? String(list[0].model) : groupKey;
    const drawn = map.art === "kit" ? townMesh(model, true, list[0]) : map.art === "barrow" ? barrowMesh(model, list[0]) : model;
    const url = envUrl(drawn);
    const src = templates.get(url);
    if (src) {
      if (map.art === "graveyard" && model === "yard_gate") {
        const batched = [];
        for (const prop of list) {
          if (isSouthYardGate(prop)) placeSouthGate(prop);
          else batched.push(prop);
        }
        if (batched.length) instanceKit(src, batched, false, true);
      } else {
        instanceKit(src, list, map.art === "kit", map.art === "graveyard" || map.art === "road" || map.art === "barrow");
      }
      continue;
    }
    if (!templates.has(url) && !modelLoading.has(url) && !waiting.includes(url)) waiting.push(url);
  }
  if (waiting.length) loadUrls(waiting, () => { if (mapRef === map) buildProps(map); });
  if (mists.length) addMoorMist(mists);
  if (map.art === "kit") placeTownPlantScatter(map);
  if (map.art === "barrow") placeBarrowPlantScatter(map);
}

function moorMistMaterial() {
  if (moorMistMaterial.mat) return moorMistMaterial.mat;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  const rad = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  rad.addColorStop(0, "rgba(198, 210, 220, 0.34)");
  rad.addColorStop(0.45, "rgba(170, 186, 198, 0.16)");
  rad.addColorStop(1, "rgba(150, 168, 182, 0)");
  g.fillStyle = rad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  moorMistMaterial.mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    color: 0xc5d0dc,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  return moorMistMaterial.mat;
}

function addTownMist(map) {
  const mat = moorMistMaterial();
  const spots = [
    [map.spawn.x - 80, map.spawn.y + 40],
    [map.spawn.x + 120, map.spawn.y - 60],
    [map.spawn.x - 40, map.spawn.y - 140],
  ];
  for (const [x, z] of spots) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(280, 160), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 6, z);
    mesh.frustumCulled = false;
    propGroup.add(mesh);
  }
}

function addMoorMist(mists) {
  const mat = moorMistMaterial();
  for (const prop of mists) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(prop.w || 520, prop.h || 280), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(prop.x, prop.lift || 5, prop.y);
    mesh.frustumCulled = false;
    propGroup.add(mesh);
  }
}

function instanceKit(src, list, town, yard) {
  if (!town && !yard && !src.userData.roofsBright) {
    brightenRoofs(src);
    src.userData.roofsBright = true;
  }
  src.updateMatrixWorld(true);
  const dummy = new THREE.Object3D();
  const final = new THREE.Matrix4();
  const meshes = [];
  src.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  for (const mesh of meshes) {
    const prev = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const modelName = String(list[0] && list[0].model || "");
    const cryptWall = mapRef && mapRef.art === "crypt" && /crypt_(face|corner|cap)/.test(modelName);
    const cryptGrate = mapRef && mapRef.art === "crypt" && modelName === "iron_grate";
    const mat = town ? townKitMaterial(prev, mesh) : cryptWall ? cryptWallMaterial(modelName.startsWith("crypt_cap")) : cryptGrate ? cryptGrateMaterial() : standardFrom(prev, mesh);
    if (mapRef && mapRef.art === "barrow" && /rock_|cliff_|outcrop/.test(modelName) && mat.color) mat.color.setRGB(0.40, 0.44, 0.36);
    const inst = new THREE.InstancedMesh(mesh.geometry, mat, list.length);
    const fireBowl = (town || yard) && /bowl|ember|brazier|torch|lantern/.test(mesh.name || "");
    inst.castShadow = !fireBowl;
    inst.receiveShadow = !fireBowl;
    inst.frustumCulled = false;
    const local = mesh.matrixWorld.clone();
    list.forEach((prop, i) => {
      const groundY = mapRef && mapRef.art === "road" ? roadPropGround(mapRef, prop) : 0;
      dummy.position.set(prop.x, (prop.lift || 0) + groundY, prop.y);
      dummy.rotation.set(0, prop.yaw || 0, 0);
      const drawScale = mapRef && mapRef.art === "barrow" ? barrowDrawScale(prop.model, prop.scale) : (prop.scale || 1);
      dummy.scale.setScalar(21 * drawScale);
      dummy.updateMatrix();
      final.multiplyMatrices(dummy.matrix, local);
      inst.setMatrixAt(i, final);
    });
    inst.instanceMatrix.needsUpdate = true;
    propGroup.add(inst);
  }
}

function cryptWallMaterial(cap) {
  const mat = new THREE.MeshStandardMaterial({
    color: cap ? 0x2e3032 : 0x9aa2a8,
    map: maps.cryptWall || maps.crypt || null,
    normalMap: maps.cryptWallN || null,
    roughnessMap: maps.cryptWallR || null,
    aoMap: maps.cryptWallAO || null,
    roughness: 0.9,
    metalness: 0,
  });
  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
  if (mat.normalMap) {
    mat.normalMap.colorSpace = THREE.NoColorSpace;
    mat.normalScale = new THREE.Vector2(1.8, 1.8);
  }
  if (mat.roughnessMap) mat.roughnessMap.colorSpace = THREE.NoColorSpace;
  if (mat.aoMap) mat.aoMap.colorSpace = THREE.NoColorSpace;
  return mat;
}

function cryptGrateMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0x2a2826,
    roughness: 0.72,
    metalness: 0.55,
  });
}

const ENV_ROOT = "/models/env/";

function envUrl(name) {
  return `${ENV_ROOT}${name}.glb`;
}

const TOWN_MESH = {
  lantern_post: "town_brazier",
  torch_post: "town_torch",
  barrel: "town_barrel",
  crate: "town_crate",
  chest: "town_crate",
  signpost: "town_notice",
  banner: "town_banner",
  rock_a: "road_rock_a",
  rock_c: "road_rock_c",
  tree_oak: "road_beech",
  tree_pine: "road_alder",
  bush_a: "road_bush_a",
  bush_b: "road_bush_b",
};

function townMesh(model, town, prop) {
  if (!town) return model;
  if (model === "market_stall" && prop && ((Math.round(prop.x) + Math.round(prop.y)) & 1)) return "market_stall_b";
  return TOWN_MESH[model] || model;
}

const BARROW_MESH = {
  tree_pine: "road_dead_b",
  tree_dead: "yard_dead",
  rock_a: "road_rock_a",
  rock_b: "yard_rock_b",
  rock_c: "road_rock_c",
  outcrop: "yard_rock_a",
  cliff_a: "road_rock_a",
  cliff_b: "yard_rock_a",
  cliff_end: "road_rock_b",
  torch_post: "yard_brazier",
  lantern_post: "yard_lantern",
};

function barrowMesh(model, prop) {
  if (model === "tree_dead" && prop && ((Math.round(prop.x) + Math.round(prop.y)) & 1)) return "road_dead";
  if (model === "rock_b" && prop && ((Math.round(prop.x * 0.1) + Math.round(prop.y * 0.1)) & 1)) return "road_rock_b";
  if (model === "rock_c" && prop && ((Math.round(prop.x * 0.07) + Math.round(prop.y * 0.13)) & 1)) return "yard_rock_c";
  return BARROW_MESH[model] || model;
}

function barrowDrawScale(model, scale) {
  if (model === "cliff_a" || model === "cliff_b" || model === "cliff_end") return (scale || 1) * 2.35;
  if (model === "outcrop") return (scale || 1) * 1.55;
  if (model === "tree_dead" || model === "tree_pine") return (scale || 1) * 1.12;
  return scale || 1;
}

function placeKit(prop) {
  const town = mapRef && mapRef.art === "kit";
  const barrow = mapRef && mapRef.art === "barrow";
  const src = templates.get(envUrl(town ? townMesh(prop.model, true, prop) : barrow ? barrowMesh(prop.model, prop) : prop.model));
  if (!src) return false;
  // Geometry is shared by every copy, so the roof paint runs once.
  // Town keeps the darker slate; the old lift made those roofs read as pale holes.
  const yard = mapRef && mapRef.art === "graveyard";
  const road = mapRef && mapRef.art === "road";
  if (!town && !yard && !road && !barrow && !src.userData.roofsBright) {
    brightenRoofs(src);
    src.userData.roofsBright = true;
  }
  const obj = src.clone(true);
  if (town) {
    obj.traverse((child) => {
      if (!child.isMesh) return;
      const list = Array.isArray(child.material) ? child.material : [child.material];
      const next = list.map((prev) => townKitMaterial(prev, child));
      child.material = Array.isArray(child.material) ? next : next[0];
    });
  } else {
    adoptMaps(obj);
    if (barrow && /rock_|cliff_|outcrop/.test(prop.model || "")) {
      obj.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const rockMat of mats) if (rockMat.color) rockMat.color.setRGB(0.40, 0.44, 0.36);
      });
    }
  }
  const wrap = new THREE.Group();
  wrap.add(obj);
  wrap.scale.setScalar(21 * (barrow ? barrowDrawScale(prop.model, prop.scale) : (prop.scale || 1)));
  wrap.rotation.y = prop.yaw || 0;
  wrap.position.set(prop.x, mapRef && mapRef.art === "road" ? roadPropGround(mapRef, prop) : 0, prop.y);
  wrap.traverse((child) => {
    child.frustumCulled = false;
    if (child.isMesh) {
      // The fire bowl sits around its own point light. Letting that rim cast
      // shadows stamps a hard dark ring on the flagstones.
      const fireBowl = (town || yard || road || barrow) && (prop.light === "lantern" || prop.light === "torch" || prop.light === "fire") && /bowl|ember|brazier|torch|lantern/.test(child.name || "");
      child.castShadow = !fireBowl;
      child.receiveShadow = !fireBowl;
    }
  });
  if (prop.smoke) addChimneySmoke(wrap);
  if ((yard && prop.model === "yard_brazier") || (road && prop.model === "road_brazier") || (barrow && (prop.model === "torch_post" || prop.model === "yard_brazier"))) addYardFire(wrap);
  if ((yard && prop.model === "yard_lantern") || (road && prop.model === "road_lantern") || (barrow && (prop.model === "lantern_post" || prop.model === "yard_lantern"))) addYardLanternGlow(wrap);
  if (yard && isSouthYardGate(prop)) {
    wrap.userData.southGate = true;
    southGateRoot = wrap;
    southGateSpot = { x: prop.x, z: prop.y };
  }
  propGroup.add(wrap);
  return true;
}

function placeSouthGate(prop) {
  placeKit(prop);
}

function fadeSouthGate(view) {
  if (!southGateRoot || !southGateSpot || !view || !view.map || view.map.art !== "graveyard") return;
  const focus = view.camera || viewFocus;
  if (!focus) return;
  applySouthGateOpacity(southGateRoot, southGateOpacity(focus.x, focus.y, southGateSpot.x, southGateSpot.z));
}

function restoreGpuResources() {
  if (!renderer) return;
  for (const tex of Object.values(maps)) {
    if (tex) tex.needsUpdate = true;
  }
  for (const scene of templates.values()) {
    if (scene) markMapsDirty(scene);
  }
  if (scene) markMapsDirty(scene);
  if (mapRef) {
    buildTerrain(mapRef);
    buildProps(mapRef);
  }
}

function addYardFire(parent) {
  const coal = new THREE.MeshBasicMaterial({ color: 0xff6a18 });
  for (let i = 0; i < 5; i++) {
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 4), coal);
    ember.position.set(Math.cos(i * 1.3) * 0.11, 1.16, Math.sin(i * 1.3) * 0.11);
    ember.castShadow = false;
    parent.add(ember);
  }
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xff6a22,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 3; i++) {
    for (const yaw of [0, Math.PI / 2]) {
      const wisp = new THREE.Mesh(new THREE.PlaneGeometry(0.28 - i * 0.04, 0.62 - i * 0.08), wispMat);
      wisp.position.set((i - 1) * 0.05, 1.36 + i * 0.03, 0);
      wisp.rotation.y = yaw;
      wisp.castShadow = false;
      parent.add(wisp);
      flames.push(wisp);
    }
  }
}

function addYardLanternGlow(parent) {
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffb45a }),
  );
  glow.position.set(0.42, 1.92, 0);
  glow.castShadow = false;
  parent.add(glow);
}

// Slate and thatch were painted very dark, then multiplied by shadow vertex
// colours, so cones and house roofs went flat black and read as holes.
// Lift that paint, tip the roof normals up so they catch the sun, and keep
// the material opaque. There is no roof-hiding: every roof stays visible.
function roofKind(u, v) {
  if (u < 0.27 && v > 0.22 && v < 0.53) return "slate";
  if (u > 0.73 && v < 0.28) return "thatch";
  // The cone lip sits on the stone cell and was left nearly black.
  if (u >= 0.24 && u < 0.52 && v > 0.2 && v < 0.42) return "lip";
  return "";
}

function brightenRoofs(root) {
  const slate = new THREE.Color(0.64, 0.68, 0.74);
  const thatch = new THREE.Color(0.66, 0.54, 0.38);
  const rim = new THREE.Color(0.9, 0.93, 0.96);
  root.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    const geo = child.geometry;
    const uv = geo.getAttribute("uv");
    const col = geo.getAttribute("color");
    const nrm = geo.getAttribute("normal");
    const pos = geo.getAttribute("position");
    if (!uv || !col || !nrm || !pos) return;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const span = Math.max(0.001, maxY - minY);
    let changed = false;
    for (let i = 0; i < pos.count; i++) {
      const kind = roofKind(uv.getX(i), uv.getY(i));
      if (!kind) continue;
      const height = (pos.getY(i) - minY) / span;
      if (kind === "lip" && height < 0.55) continue;
      changed = true;
      const paint = kind === "thatch" ? "thatch" : "slate";
      const color = new THREE.Color(col.getX(i), col.getY(i), col.getZ(i));
      const lum = (color.r + color.g + color.b) / 3;
      const target = paint === "slate" ? slate : thatch;
      const floor = paint === "slate" ? 0.82 : 0.58;
      if (lum < floor) color.multiplyScalar(floor / Math.max(0.08, lum));
      color.lerp(target, paint === "slate" ? 0.55 : 0.22);
      if (height > 0.62) color.lerp(rim, (height - 0.62) * (paint === "slate" ? 0.85 : 0.35));
      col.setXYZ(i, Math.min(1, color.r), Math.min(1, color.g), Math.min(1, color.b));
      if (paint === "slate") {
        const nx = nrm.getX(i);
        const ny = Math.max(nrm.getY(i), 0.62);
        const nz = nrm.getZ(i);
        const len = Math.hypot(nx, ny, nz) || 1;
        nrm.setXYZ(i, nx / len, ny / len, nz / len);
      }
    }
    if (changed) {
      col.needsUpdate = true;
      nrm.needsUpdate = true;
    }
    const mat = child.material;
    if (!mat) return;
    const list = Array.isArray(mat) ? mat : [mat];
    for (const one of list) {
      if (one.map && one.map.name && !String(one.map.name).includes("kit_atlas") && one.name && String(one.name).startsWith("town_")) continue;
      one.transparent = false;
      one.opacity = 1;
      one.alphaTest = 0;
      one.depthWrite = true;
      one.side = THREE.DoubleSide;
    }
  });
}

function chimneySmokeMaterial() {
  if (chimneySmokeMaterial.mat) return chimneySmokeMaterial.mat;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext("2d");
  const rad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  rad.addColorStop(0, "rgba(236, 228, 216, 0.6)");
  rad.addColorStop(0.45, "rgba(186, 176, 164, 0.22)");
  rad.addColorStop(1, "rgba(160, 150, 140, 0)");
  g.fillStyle = rad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  chimneySmokeMaterial.mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  return chimneySmokeMaterial.mat;
}

function addChimneySmoke(wrap) {
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Sprite(chimneySmokeMaterial().clone());
    puff.position.set(4.5, 10.6, 0.6);
    puff.userData.base = 10.6;
    puff.userData.phase = i * 0.25;
    puff.scale.setScalar(1.5);
    wrap.add(puff);
    smokes.push(puff);
  }
}

function lay(name, places) {
  if (!places.length) return;
  const src = templates.get(PROP_URLS[name]);
  if (!src) return;
  let mesh = null;
  src.traverse((child) => {
    if (!mesh && child.isMesh) mesh = child;
  });
  if (!mesh) return;
  const mat = standardFrom(mesh.material, mesh);
  const inst = new THREE.InstancedMesh(mesh.geometry, mat, places.length);
  inst.castShadow = true;
  inst.receiveShadow = true;
  inst.frustumCulled = false;
  const dummy = new THREE.Object3D();
  places.forEach(([x, z, yaw, scale, lean], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(lean || 0, yaw || 0, 0);
    dummy.scale.setScalar(scale || 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  propGroup.add(inst);
}

function dropProp(name, x, z, size, yaw) {
  const src = templates.get(PROP_URLS[name]);
  if (!src) return null;
  const obj = src.clone(true);
  adoptMaps(obj);
  const wrap = new THREE.Group();
  wrap.add(obj);
  fitMax(obj, size);
  wrap.position.set(x, 0, z);
  wrap.rotation.y = yaw || 0;
  propGroup.add(wrap);
  return wrap;
}

function makeGrave(x, z, n) {
  const g = new THREE.Group();
  const stone = paintMat(0xffffff, tiled(maps.crypt || maps.wall, 0.8));
  const moss = paintMat(0xffffff, tiled(maps.moss, 1));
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
  const bark = paintMat(0xffffff, tiled(maps.wood, 0.8));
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
  const canopy = paintMat(0x5c7848, null);
  const shade = paintMat(0x3e5834, null);
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(7 + (n + i) % 4, 8, 6), i % 2 ? canopy : shade);
    const a = n + i * 1.6;
    puff.position.set(Math.cos(a) * 3, h * 0.62 + (i % 2) * 4, Math.sin(a) * 3);
    puff.castShadow = true;
    g.add(puff);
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

function makeShrine(x, z) {
  const g = new THREE.Group();
  const stone = toonMat(0x8a9098, null, 0.2);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(5, 6.5, 3, 7), stone);
  base.position.y = 1.5;
  base.castShadow = true;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.4, 16, 6), stone);
  pillar.position.y = 10;
  pillar.castShadow = true;
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.4),
    new THREE.MeshBasicMaterial({ color: 0xd7f4ff }),
  );
  gem.position.y = 28;
  shrineGems.push(gem);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(7, 10, 6),
    new THREE.MeshBasicMaterial({ color: 0x9fd8ff, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.4;
  pillar.scale.y = 1.5;
  pillar.position.y = 14;
  g.add(base, pillar, gem, ring);
  g.position.set(x, 0, z);
  return g;
}

function pulseShrines(time, checkpoint) {
  const active = !!(checkpoint && checkpoint.active);
  for (const gem of shrineGems) {
    const pulse = 0.75 + Math.sin(time * 3) * 0.25;
    gem.scale.setScalar(active ? 1.25 + pulse * 0.4 : 0.85 + pulse * 0.1);
  }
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

function makeBird() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(3.2, 8, 6), paintMat(0x2c2e34, null));
  body.scale.set(1, 0.65, 1.35);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(7, 0.35, 3.2), paintMat(0x3a3e48, null));
  wingL.position.set(-4.2, 0.4, 0);
  wingL.name = "wing_L";
  const wingR = wingL.clone();
  wingR.position.x = 4.2;
  wingR.name = "wing_R";
  g.add(body, wingL, wingR);
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.userData.kind = "bird";
  wrap.userData.bob = g;
  wrap.userData.mats = [body.material, wingL.material];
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
  const limb = (x, y, length, radius, tilt) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    pivot.rotation.z = tilt || 0;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius, length, 5), bone);
    mesh.position.y = -length / 2;
    mesh.castShadow = true;
    pivot.add(mesh);
    g.add(pivot);
    return pivot;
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
  const armL = limb(-3.2, 14.2, 7, 0.45, 0.35);
  const armR = limb(3.2, 14.2, 7, 0.45, -0.35);
  const legL = limb(-1.3, 8.2, 8, 0.5, 0);
  const legR = limb(1.3, 8.2, 8, 0.5, 0);
  const wrap = new THREE.Group();
  wrap.add(g);
  wrap.userData.kind = "skeleton";
  wrap.userData.bob = g;
  wrap.userData.limbs = { armL, armR, legL, legR };
  return wrap;
}

function syncActors(view, dt) {
  const seen = new Set();
  const touch = (key, factory, x, z, spec) => {
    seen.add(key);
    let obj = actors.get(key);
    if (!obj) {
      obj = factory();
      if (!obj) return;
      actorGroup.add(obj);
      actors.set(key, obj);
    }
    const measured = measureStep(obj.userData.px, obj.userData.pz, x, z, dt);
    obj.userData.px = x;
    obj.userData.pz = z;
    obj.position.set(x, spec.dead ? 2 : 0, z);

    let speed = spec.speed;
    let moveAngle = spec.moveAngle;
    if (speed == null) {
      speed = measured.speed;
      if (measured.angle != null) moveAngle = measured.angle;
      if (spec.intent === false && speed < 140) speed = 0;
    }
    if (measured.teleport && spec.speed == null) speed = 0;
    const attackGen = spec.attackGen || 0;
    const attackRestart = !!spec.attacking && attackGen !== (obj.userData.seenAttack || 0);
    if (spec.attacking) obj.userData.seenAttack = attackGen;
    const skillGen = spec.skillGen || 0;
    const skillActive = (spec.skillLeft || 0) > 0 && !!spec.skillGem;
    const skillRestart = skillActive && skillGen !== (obj.userData.seenBowSkill || 0);
    if (skillActive) obj.userData.seenBowSkill = skillGen;

    stepActor(
      obj,
      {
        time: view.time,
        speed,
        moveAngle,
        aim: spec.aim,
        attacking: spec.attacking,
        attackLeft: spec.attackLeft || 0,
        attackShow: spec.attackShow || spec.attackLeft || 0,
        attackRestart,
        skillGem: skillActive ? spec.skillGem : null,
        skillLeft: skillActive ? spec.skillLeft : 0,
        skillRate: spec.skillRate || 1,
        skillRestart,
        slam: spec.slam,
        windupMax: spec.windupMax,
        dead: spec.dead,
        teleport: measured.teleport,
        skill: spec.skill || null,
        skillClips: spec.skillClips || null,
      },
      dt,
    );
    if (spec.flash > 0) flashActor(obj, spec.flash);
  };

  for (const player of view.players.values()) {
    const self = player.id === view.selfId;
    const pos = self ? view.ghost : { x: player.rx ?? player.x, y: player.ry ?? player.y };
    const attackLeft = self ? view.localAnim : player.anim || 0;
    const skillLeft = self ? view.localSkillLeft || 0 : player.skillLeft || 0;
    const skillGem = skillLeft > 0 ? (self ? view.localSkillGem : player.skillGem) : null;
    const classId = self ? (view.you && view.you.classId) || player.classId || null : player.classId || null;
    const look = resolveClassLook(classId, modelState);
    const reported = player.style || (self && view.you && view.you.style) || "";
    const weaponId = player.weaponId || (self && view.you && view.you.weaponId) || "";
    const unarmed = look && (look.weapon || look.weaponStyle);
    const style = equippedWeaponStyle(styleForLook(look, reported) || reported, { armed: !!weaponId, unarmed });
    const key = "p:" + player.id;
    let existing = actors.get(key);
    if (existing && look && existing.userData.lookKey !== look.key) {
      actorGroup.remove(existing);
      actors.delete(key);
      existing = null;
    }
    if (existing && existing.userData.bakedWeapons && existing.userData.weaponStyle !== resolveWeaponStyle(style)) {
      applyWeaponStyle(existing, style);
      existing.userData.weaponStyle = resolveWeaponStyle(style);
      existing.userData.attackCursor = 0;
      existing.userData.attackClip = null;
    }
    const visuals = uniqueVisuals(player, view, self);
    const uniqueKey = `${visuals.main?.equippedUrl || ""}|${visuals.main?.equippedLeftUrl || ""}|${visuals.off?.equippedUrl || ""}|${visuals.flask?.equippedUrl || ""}`;
    touch(
      key,
      () => (look ? spawnFromLook(look, style) : null),
      pos.x,
      pos.y,
      {
        speed: self ? view.ghost?.speed || 0 : player.speed || 0,
        moveAngle: self ? view.ghost?.angle : Math.atan2(player.vy || 0, player.vx || 0),
        aim: self ? view.aim : player.facing || 0,
        attacking: attackLeft > 0,
        attackLeft,
        attackShow: self ? (view.you?.cooldown || attackLeft) : (player.swing || attackLeft),
        attackGen: self ? view.attackGen || 0 : player.attackGen || 0,
        skillGem,
        skillLeft,
        skillRate: self ? view.localSkillRate || 1 : player.skillRate || 1,
        skillGen: self ? view.localSkillGen || 0 : player.skillGen || 0,
        dead: !!player.dead,
        intent: self ? !!view.selfIntent : true,
        flash: player.flash || 0,
        skill: bladeSkillSpec(player),
      },
    );
    const actor = actors.get(key);
    if (actor) ensureActorUnique(actor, visuals, uniqueKey);
  }
  const stand = view.ghost && view.ghost.ready ? view.ghost : view.you;
  for (const npc of view.map.npcs) {
    const look = lookForNpc(npc);
    touch("n:" + npc.id, () => spawnFromLook(look), npc.x, npc.y, {
      speed: 0,
      aim: look.town ? townNpcAim(npc, stand, { talking: view.talkNpcId === npc.id }) : Math.sin(view.time * 0.35) * 0.45,
      attacking: false,
      flash: 0,
    });
    if (!look.town) continue;
    const obj = actors.get("n:" + npc.id);
    if (obj) stepTownNpc(obj, dt, { id: npc.id, talking: view.talkNpcId === npc.id });
  }
  for (const enemy of view.enemies.values()) {
    const look = lookForEnemy(enemy.kind);
    const sized = look.procedural ? look : { ...look, height: (look.height || 40) * (enemy.scale || 1) };
    const winding = (enemy.windup || 0) > 0.05;
    const attackLeft = winding ? enemy.windup : enemy.anim || 0;
    touch(
      "e:" + enemy.id,
      () => spawnEnemy(sized),
      enemy.rx ?? enemy.x,
      enemy.ry ?? enemy.y,
      {
        speed: enemy.speed || 0,
        moveAngle: Math.atan2(enemy.vy || 0, enemy.vx || 0),
        aim: enemy.facing || 0,
        attacking: attackLeft > 0,
        attackLeft,
        attackGen: enemy.attackGen || 0,
        slam: winding,
        windupMax: enemy.windupMax || 0.62,
        flash: enemy.flash || 0,
      },
    );
  }
  for (const minion of view.minions.values()) {
    const look = lookForMinion(minion.kind);
    const key = "m:" + minion.id;
    const existing = actors.get(key);
    if (existing && existing.userData.lookKey !== look.key && modelState(look.url) === "ready") {
      actorGroup.remove(existing);
      actors.delete(key);
    }
    const x = minion.rx ?? minion.x;
    const z = minion.ry ?? minion.y;
    touch(key, () => spawnFromLook(look) || makeSkeleton(), x, z, {
      speed: minion.dead ? 0 : minion.speed || 0,
      moveAngle: Math.atan2(minion.vy || 0, minion.vx || 0),
      aim: minion.facing || 0,
      attacking: (minion.anim || 0) > 0 || (minion.swing || 0) > 0,
      attackLeft: minion.anim || minion.swing || 0,
      attackGen: minion.attackGen || 0,
      dead: !!minion.dead,
      flash: 0,
    });
    const born = actors.get(key);
    if (born && risenMinionRig(born.userData.rig) && !born.userData.spawnMarked && !minion.dead) {
      const fx = templates.get(SPAWN_FX_URL);
      if (fx) {
        born.userData.spawnMarked = true;
        necroEffects().burst(x, z, born.userData.modelScale, fx);
      } else if (modelState(SPAWN_FX_URL) === "missing") {
        born.userData.spawnMarked = true;
      }
    }
  }
  for (const [key, obj] of actors) {
    if (seen.has(key)) continue;
    actorGroup.remove(obj);
    actors.delete(key);
  }
}

let necroFx = null;

function necroEffects() {
  if (!necroFx) necroFx = createNecroFx(fxGroup);
  return necroFx;
}

function modelState(url) {
  if (!templates.has(url)) return "loading";
  return templates.get(url) ? "ready" : "missing";
}

function spawnEnemy(look) {
  if (!look) return null;
  if (look.procedural === "bird") return makeBird();
  if (look.procedural === "tree") {
    const tree = makeTree(0, 0, 4);
    tree.userData.bob = tree;
    return tree;
  }
  if (look.procedural === "pillar") return spawnFromLook({ url: PROP_URLS.pillar, height: 48, fit: "max", key: "pillar" }) || makeFallback(0x8a8880, 48);
  return spawnFromLook(look);
}

function spawnFromLook(look, style) {
  if (!look || !look.url) return null;
  const state = modelState(look.url);
  if (state === "loading") return null;
  const src = templates.get(look.url);
  if (!src) return makeFallback(0xc4b4a4, look.height || 42);
  let skinned = false;
  src.traverse((child) => {
    if (child.isSkinnedMesh) skinned = true;
  });
  const model = skinned || (src.animations && src.animations.length) ? cloneScene(src) : src.clone(true);
  if (src.animations && src.animations.length) stripAndBind(model, src);
  const orcSkeleton = markOrcSkeleton(model);
  if (orcSkeleton) bindReadySkillClips(model);
  hideNodes(model, look.hide);
  const wrap = new THREE.Group();
  wrap.add(model);
  const mats = adoptMaps(model);
  const setSlot = setupGear(model);
  const baked = hasBakedWeapon(model);
  const held = styleForLook(look, style) || (look && look.weapon) || style;
  // The orc's height in looks.js is already the fighter height times
  // MODEL_SIZE.orc (0.9). Weapons stick out past that body, so they are
  // left out of the fit. A second procedural weapon is not added on top.
  if (look.fit === "max") fitMax(model, look.height || 20);
  else if (baked) fitIdleBody(model, look.height || 42, clipFor(held, "idle"));
  else if (risenMinionRig(look.rig)) fitIdleBody(model, look.height || 40, "Idle");
  else fitHeight(model, look.height || 42);
  if (baked) applyWeaponStyle(wrap, held);
  wrap.userData.mixer = model.userData.mixer || null;
  wrap.userData.actions = model.userData.actions || null;
  wrap.userData.action = model.userData.action || null;
  wrap.userData.clip = model.userData.clip || null;
  wrap.userData.rig = look.rig || null;
  wrap.userData.modelScale = model.scale.x;
  wrap.userData.setGearSlot = setSlot;
  wrap.userData.bakedWeapons = baked;
  wrap.userData.orcSkeleton = orcSkeleton;
  wrap.userData.weaponStyle = baked ? resolveWeaponStyle(held) : null;
  wrap.userData.attackCursor = 0;
  wrap.userData.lookKey = look.key || look.url;
  wrap.userData.mats = mats;
  wrap.userData.bob = model;
  wrap.userData.modelYaw = look.yaw || 0;
  wrap.userData.kind = look.kind || null;
  wrap.userData.clipDriver = look.town ? "town" : null;
  if (bladeClips && bladeClips.length) attachBladeClips(wrap, bladeClips);
  return wrap;
}

function bladeSkillSpec(player) {
  const cast = player && player.skillCast;
  if (!cast || !isBladeGem(cast.gemId)) return null;
  const info = bladeClipFor(cast.gemId, cast.style || player.style || "sword");
  if (!info) return null;
  const elapsed = (performance.now() - cast.startedAt) / 1000;
  const rate = cast.rate || player.skillRate || 1;
  if (!(elapsed >= 0) || elapsed > info.duration / rate + 0.25) return null;
  return {
    gemId: cast.gemId,
    style: cast.style || player.style || "sword",
    elapsed,
    rate,
    gen: cast.gen || 1,
  };
}

function syncBladeFx(view, dt) {
  const queue = view.bladeFx;
  if (queue && queue.length) {
    for (const spec of queue) spawnBladeFx(spec);
    queue.length = 0;
  }
  updateBladeFx(dt, (id) => actors.get("p:" + id));
}

function syncCharnelFx(view) {
  const queue = view.charnelFx;
  if (!queue || !queue.length) return;
  const fx = necroEffects();
  const template = templates.get(CHARNEL_FX_URL) || null;
  for (const spec of queue) fx.detonate(spec.x, spec.z, spec.radius, template);
  queue.length = 0;
}

function syncBoneCageFx(view) {
  const queue = view.boneCageFx;
  if (!queue || !queue.length) return;
  const template = templates.get(BONE_CAGE_FX_URL) || null;
  if (!template) return;
  const fx = necroEffects();
  for (const spec of queue) fx.cage(spec, template);
  queue.length = 0;
}

function syncSoulDrainFx(view) {
  const queue = view.soulDrainFx;
  if (!queue || !queue.length) return;
  const template = templates.get(SOUL_DRAIN_FX_URL) || null;
  if (!template) return;
  const fx = necroEffects();
  for (const spec of queue) fx.drain(spec, template);
  queue.length = 0;
}

export function clearWorldFx() {
  clearBladeFx();
  if (necroFx) necroFx.clear();
  viewFocus = null;
  viewFocusMap = null;
}

export function setGearSlot(actor, slot, equipped) {
  const fn = actor && actor.userData && actor.userData.setGearSlot;
  if (!fn) return false;
  return fn(slot, equipped);
}

function hideNodes(model, names) {
  if (!names || !names.length) return;
  const hide = new Set(names);
  model.traverse((obj) => {
    if (hide.has(obj.name)) obj.visible = false;
  });
}

// Idle, walk, and run keep their up-and-down bob, but not a sideways
// drift. A drifting pelvis makes a turn swing the body off its feet.
function holdPelvisOverFeet(track, clipName) {
  if (track.name !== "pelvis.position") return track;
  // The axe clips are named Idle, Walk, and Run. Each other weapon style
  // uses Idle_sword, Walk_bow, and the rest. KayKit names such as Walking_A
  // are a different rig and keep their own travel.
  const planted = clipName === "Idle" || clipName === "Walk" || clipName === "Run" || /^(Idle|Walk|Run)_/.test(clipName);
  if (!planted) return track;
  const values = track.values.slice();
  const x0 = values[0];
  const z0 = values[2];
  for (let i = 0; i < values.length; i += 3) {
    values[i] = x0;
    values[i + 2] = z0;
  }
  return new THREE.VectorKeyframeTrack(track.name, track.times.slice(), values);
}

function stripAndBind(model, src) {
  const clips = (src.animations || []).map((clip) => {
    const shared = !!(clip.userData && clip.userData.shared);
    const tracks = tracksForRig(clip, { shared }).map((track) => holdPelvisOverFeet(track, clip.name));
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

function gradeMeshes(root) {
  return adoptMaps(root);
}

function uniqueVisuals(player, view, self) {
  const catalog = (view && view.itemsById) || {};
  const you = self ? view.you : null;
  const weaponId = player.weaponId || (you && you.weaponId) || "";
  const mainRaw = player.visual || (you && you.equipment && you.equipment.mainHand && you.equipment.mainHand.visual) || (catalog[weaponId] && catalog[weaponId].visual) || null;
  const offItem = you && you.equipment ? you.equipment.offHand : null;
  const offId = offItem ? offItem.baseId || offItem.itemId : "";
  const offRaw = player.offHandVisual || (offItem && offItem.visual) || (catalog[offId] && catalog[offId].visual) || null;
  return {
    main: normalizeVisual(mainRaw),
    off: normalizeVisual(offRaw),
    flask: firstFlaskVisual(player, view, self, catalog),
  };
}

// One flask on the hip. The belt can hold five, and stacking them on the
// same hip clips. The first unique flask in flask1 through flask5 is the one shown.
function firstFlaskVisual(player, view, self, catalog) {
  if (player.flaskVisual) return normalizeVisual(player.flaskVisual);
  const equipment = self && view.you ? view.you.equipment : null;
  if (!equipment) return null;
  for (const slot of ["flask1", "flask2", "flask3", "flask4", "flask5"]) {
    const item = equipment[slot];
    if (!item) continue;
    const id = item.baseId || item.itemId || "";
    const visual = normalizeVisual(item.visual || (catalog[id] && catalog[id].visual));
    if (visual && visual.socket === "pelvis" && visual.equippedUrl) return visual;
  }
  return null;
}

function equippedParts(actor, visuals) {
  const parts = [];
  const add = (row, hand, url) => {
    if (!row || !url) return;
    if (!findHandSocket(actor, hand)) return;
    parts.push({ ...row, hand, equippedUrl: url, equipped: url });
  };
  if (visuals.main && visuals.main.socket !== "pelvis") {
    const hand = visuals.main.hand === "left" ? "left" : "right";
    add(visuals.main, hand, visuals.main.equippedUrl);
    if (visuals.main.equippedLeftUrl) add(visuals.main, "left", visuals.main.equippedLeftUrl);
  }
  if (visuals.off && visuals.off.socket !== "pelvis") {
    const hand = visuals.off.hand === "left" ? "left" : "right";
    add(visuals.off, hand, visuals.off.equippedUrl);
  }
  return parts;
}

function ensureActorUnique(actor, visuals, uniqueKey) {
  const data = actor.userData;
  if (data.uniqueKey === uniqueKey) {
    if (uniqueKey && data.bakedWeapons && data.uniqueStyle !== data.weaponStyle) {
      if (data.uniqueHold) {
        const extra = suppressBuiltInWeapons(actor);
        if (extra.length) data.uniqueHold = data.uniqueHold.concat(extra);
      }
      data.uniqueStyle = data.weaponStyle;
    }
    return;
  }
  clearActorUnique(actor);
  data.uniqueKey = uniqueKey;
  const parts = equippedParts(actor, visuals);
  const flask = visuals.flask && visuals.flask.equippedUrl && findHipSocket(actor) ? visuals.flask : null;
  if (!parts.length && !flask) return;
  // A flask on the hip does not replace the weapon in the hand.
  data.uniqueHold = parts.length ? suppressBuiltInWeapons(actor) : null;
  data.uniqueDraw = parts.map((row) => row.draw).find(Boolean) || "";
  data.uniqueStyle = data.weaponStyle || null;
  data.uniqueToken = (data.uniqueToken || 0) + 1;
  const token = data.uniqueToken;
  data.glow = [];
  for (const row of parts) {
    loadUniqueTemplate(row.equippedUrl, (src) => {
      if (data.uniqueToken !== token) return;
      const clone = cloneUnique(src);
      if (!attachUniqueModel(actor, clone, row.hand)) return;
      data.glow = (data.glow || []).concat(collectGlow(clone, row.glow, glowPhase(row.equippedUrl)));
    });
  }
  if (flask) {
    loadUniqueTemplate(flask.equippedUrl, (src) => {
      if (data.uniqueToken !== token) return;
      const clone = cloneUnique(src);
      if (!attachUniqueFlask(actor, clone)) return;
      data.glow = (data.glow || []).concat(collectGlow(clone, flask.glow, glowPhase(flask.equippedUrl)));
    });
  }
}

function clearActorUnique(actor) {
  const data = actor.userData;
  const hadUnique = !!(data.uniqueKey || (data.uniqueHold && data.uniqueHold.length) || data.uniqueDraw);
  data.uniqueToken = (data.uniqueToken || 0) + 1;
  const attached = [];
  actor.traverse((obj) => {
    if (obj.userData && obj.userData.uniqueModel) attached.push(obj);
  });
  for (const obj of attached) {
    if (obj.parent) obj.parent.remove(obj);
  }
  restoreBuiltInWeapons(data.uniqueHold);
  data.uniqueHold = null;
  data.glow = [];
  data.uniqueDraw = "";
  data.uniqueStyle = null;
  if (hadUnique && data.bakedWeapons) applyWeaponStyle(actor, data.weaponStyle || "axe");
}

function cloneUnique(src) {
  const clone = src.clone(true);
  clone.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (Array.isArray(obj.material)) obj.material = obj.material.map((mat) => mat.clone());
    else obj.material = obj.material.clone();
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
  clone.userData.uniqueModel = true;
  return clone;
}

function loadUniqueTemplate(url, onReady, onFail) {
  if (!url) return;
  if (templates.has(url)) {
    const src = templates.get(url);
    if (src) onReady(src);
    else if (onFail) onFail();
    return;
  }
  let waiters = uniqueWaiters.get(url);
  if (waiters) {
    waiters.push({ onReady, onFail });
    return;
  }
  waiters = [{ onReady, onFail }];
  uniqueWaiters.set(url, waiters);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(
    assetUrl(url),
    (gltf) => {
      gltf.scene.animations = gltf.animations;
      templates.set(url, gltf.scene);
      finishUniqueLoad(url);
    },
    undefined,
    () => {
      templates.set(url, null);
      finishUniqueLoad(url);
    },
  );
}

function finishUniqueLoad(url) {
  const waiters = uniqueWaiters.get(url) || [];
  uniqueWaiters.delete(url);
  const src = templates.get(url);
  for (const waiter of waiters) {
    if (src) waiter.onReady(src);
    else if (waiter.onFail) waiter.onFail();
  }
}

function pulseUniqueGlow(time) {
  for (const obj of actors.values()) applyGlowPulse(obj.userData.glow, time);
  for (const obj of drops.values()) applyGlowPulse(obj.userData.glow, time);
}

function attachWeapon(model, kind, tint) {
  // hand_R_socket on the orc, handslot.r / hand.r on the KayKit rigs.
  // hand_R is only the last resort, for the older procedural knight.
  const right = findHandSocket(model, "right");
  const left = findHandSocket(model, "left");
  if (!kind || kind === "club") {
    if (kind === "club" && right) {
      const club = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.1, 6), toonMat(0x4a3424, tiled(maps.wood, 1), 0.15));
      club.position.set(0, 0.45, 0);
      right.add(club);
    }
    return;
  }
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

function flashActor(obj, flash) {
  const mats = obj.userData.mats || [];
  for (const mat of mats) {
    mat.emissive.setHex(0xfff4e8);
    mat.emissiveIntensity = Math.min(0.85, flash * 4);
  }
}

function makePortal() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(16, 2.2, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x7a4ad0, transparent: true, opacity: 0.92 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.2;
  const swirl = new THREE.Mesh(
    new THREE.TorusGeometry(10, 2.8, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x3a1868, transparent: true, opacity: 0.8 }),
  );
  swirl.rotation.x = Math.PI / 2.3;
  swirl.position.y = 16;
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(15, 24),
    new THREE.MeshBasicMaterial({ color: 0x2a1048, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.35;
  const rune = new THREE.Mesh(
    new THREE.RingGeometry(18, 21, 24),
    new THREE.MeshBasicMaterial({ color: 0xd8b56a, transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
  );
  rune.rotation.x = -Math.PI / 2;
  rune.position.y = 0.5;
  const glow = new THREE.PointLight(0x8a5cff, 1.4, 120);
  glow.position.y = 18;
  g.add(ring, swirl, disc, rune, glow);
  g.userData.swirl = swirl;
  g.userData.ring = ring;
  g.userData.glow = glow;
  return g;
}

function syncPortals(view, dt) {
  const seen = new Set();
  for (const portal of view.portals || []) {
    seen.add(portal.id);
    let obj = portals.get(portal.id);
    if (!obj) {
      obj = makePortal();
      fxGroup.add(obj);
      portals.set(portal.id, obj);
    }
    obj.position.set(portal.x, 0, portal.y);
    obj.userData.swirl.rotation.z += dt * 1.4;
    obj.userData.ring.rotation.z -= dt * 0.55;
    const hover = view.hoverPortalId === portal.id;
    obj.userData.glow.intensity = hover ? 2.2 : 1.3;
    obj.userData.ring.material.color.set(hover ? 0xc9a6ff : 0x7a4ad0);
    obj.scale.setScalar(hover ? 1.08 : 1);
  }
  for (const [id, obj] of portals) {
    if (seen.has(id)) continue;
    fxGroup.remove(obj);
    portals.delete(id);
  }
}

function syncDrops(view, dt) {
  const seen = new Set();
  for (const drop of view.drops) {
    seen.add(drop.id);
    let obj = drops.get(drop.id);
    if (!obj) {
      obj = makeDrop(drop, view);
      fxGroup.add(obj);
      drops.set(drop.id, obj);
    }
    obj.position.set(drop.x, 0, drop.y);
    if (obj.userData.customDrop) {
      obj.userData.gem.rotation.y = 0;
      obj.userData.gem.position.y = 0;
    } else {
      obj.userData.gem.rotation.y += dt * 2.2;
      obj.userData.gem.position.y = 6 + Math.sin(view.time * 3 + drop.x) * 0.8;
    }
  }
  for (const [id, obj] of drops) {
    if (seen.has(id)) continue;
    fxGroup.remove(obj);
    drops.delete(id);
  }
}

function makeDrop(drop, view) {
  const tier = drop.veryRare ? "unique" : drop.rarity;
  const spec = BEAM[tier] || BEAM.common;
  const color = new THREE.Color(RARITY_COLORS[drop.rarity] || "#ffffff");
  const g = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 3.4, spec.h, 8, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: tier === "common" ? 0.4 : 0.78, side: THREE.DoubleSide, depthWrite: false }),
  );
  beam.position.y = spec.h / 2;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(7, 14), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.4;
  const catalog = view && view.itemsById ? view.itemsById[drop.itemId] : null;
  const visual = normalizeVisual(drop.visual || (catalog && catalog.visual));
  g.userData.glow = [];
  if (visual && visual.dropUrl) {
    const holder = new THREE.Group();
    g.add(beam, holder, pool);
    g.userData.gem = holder;
    g.userData.customDrop = true;
    loadUniqueTemplate(visual.dropUrl, (src) => {
      if (!holder.parent) return;
      const clone = cloneUnique(src);
      clone.scale.setScalar(UNIQUE_DROP_SCALE);
      holder.add(clone);
      g.userData.glow = collectGlow(clone, visual.glow, glowPhase(drop.id || visual.drop));
    }, () => {
      if (!holder.parent || holder.children.length) return;
      holder.add(makeDropGem(color, drop.gemKind));
      g.userData.customDrop = false;
    });
    return g;
  }
  const gem = makeDropGem(color, drop.gemKind);
  gem.position.y = 7;
  g.add(beam, gem, pool);
  g.userData.gem = gem;
  g.userData.customDrop = false;
  return g;
}

function makeDropGem(color, gemKind) {
  const geo = gemKind === "skill"
    ? new THREE.SphereGeometry(3.3, 16, 12)
    : new THREE.OctahedronGeometry(3.2, 0);
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
}

function syncShots(view) {
  const now = performance.now();
  necroEffects().syncBones(view.projectiles, templates.get(BONE_VOLLEY_URL) || null, now);
  necroEffects().syncArrows(view.projectiles, templates.get(SKELETON_ARROW_URL) || null, now);
  const handled = syncSpellShots(view.projectiles, fxGroup, (id) => actors.get("p:" + id), now);
  const knives = syncKnifeShots(view.projectiles, now);
  const seen = new Set();
  (view.projectiles || []).forEach((pr, index) => {
    if (pr.fx === "bone" && templates.get(BONE_VOLLEY_URL)) return;
    if (pr.fx === "arrow" && templates.get(SKELETON_ARROW_URL)) return;
    const id = pr.id || "s" + index;
    if (handled.has(id) || handled.has(pr.id) || knives.has(id) || knives.has(pr.id)) {
      const old = shots.get(id);
      if (old) {
        fxGroup.remove(old);
        shots.delete(id);
      }
      return;
    }
    seen.add(id);
    let obj = shots.get(id);
    if (!obj) {
      const color = pr.color ? new THREE.Color(pr.color).getHex() : pr.style === "necro" ? 0xb8ffc8 : pr.style === "magic" ? 0xe4d8ff : pr.style === "bolt" ? 0xd090ff : 0xf0e2c0;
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
      ctx.fillText(npc.name || "Bram", x, y);
      ctx.fillStyle = "#a89880";
      ctx.font = "11px Georgia, serif";
      ctx.fillText(npc.title || (npc.id === "bram" ? "Quartermaster" : ""), x, y + 14);
      ctx.font = "13px Georgia, serif";
      const questMark = view.you?.questMarkers?.[npc.id] || "";
      const mark = questMark || (npc.id === "bram" && view.you && !view.you.gotKit ? "!" : "");
      if (mark) {
        ctx.fillStyle = mark === "?" ? "#9dffb0" : "#ffd060";
        ctx.font = "bold 18px Georgia, serif";
        ctx.fillText(mark, x, y - 18 + Math.sin(view.time * 4) * 3);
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
    if (!(enemy.boss || enemy.hp < enemy.maxHp || enemy.id === view.focusId || enemy.id === view.hoverId)) continue;
    const def = view.enemyDefs[enemy.kind];
    const lift = (enemy.boss ? 120 : enemy.kind === "grave_rat" ? 42 : 78) * LIFT;
    put(enemy.rx ?? enemy.x, enemy.ry ?? enemy.y, lift, (x, y) => {
      const trivial = enemyIsTrivial(view.you?.level || 1, enemy.level || 1);
      ctx.fillStyle = trivial ? "#8a8478" : enemy.boss ? "#e2c0f0" : enemy.nameColor || "#e4d8c4";
      ctx.fillText(enemyNameplate(enemy.name || def?.name || enemy.kind, enemy.level || 1), x, y);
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
    const label = def ? def.name : drop.name || drop.itemId;
    const gemKind = drop.gemKind || def?.gemKind;
    const gemLine = gemKind === "support" ? "Support Gem" : gemKind === "skill" ? "Skill Gem" : "";
    const affixLines = dropAffixLines(drop);
    const lines = [drop.name || label, ...(gemLine ? [gemLine] : []), ...affixLines];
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
        const gemTone = line === "Support Gem" ? "#d5dde6" : line === "Skill Gem" ? "#f0d090" : "";
        ctx.fillStyle = index === 0 ? color : (gemTone || "#f0e2c8");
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
  paintPortalLabel(view);
  paintSign(view);
}

function paintPortalLabel(view) {
  if (!view.hoverPortalId) return;
  const portal = (view.portals || []).find((row) => row.id === view.hoverPortalId);
  if (!portal) return;
  const p = worldToScreen(portal.x, portal.y, view.camera.x, view.camera.y, viewW, viewH);
  const text = portal.label || "Portal";
  labelCtx.font = "13px Georgia, serif";
  const width = labelCtx.measureText(text).width + 16;
  labelCtx.fillStyle = "rgba(12, 8, 10, 0.92)";
  labelCtx.fillRect(p.x - width / 2, p.y - 62, width, 22);
  labelCtx.strokeStyle = "#c9a6ff";
  labelCtx.strokeRect(p.x - width / 2, p.y - 62, width, 22);
  labelCtx.fillStyle = "#f0e2c8";
  labelCtx.textAlign = "center";
  labelCtx.fillText(text, p.x, p.y - 46);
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
  if (!map || !view.ghost) return;
  const overlay = !!view.minimapOverlay;
  const compact = viewW <= 1100 || viewH <= 800;
  const side = overlay ? Math.min(420, Math.floor(Math.min(viewW, viewH) * 0.62)) : compact ? 132 : 168;
  const ox = overlay ? Math.floor((viewW - side) / 2) : viewW - side - 14;
  const oy = overlay ? Math.floor((viewH - side) / 2) : 56;
  const ctx = labelCtx;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, side, side);
  ctx.clip();
  ctx.fillStyle = "rgba(8, 6, 10, 0.88)";
  ctx.fillRect(ox, oy, side, side);
  const zoom = Math.max(0.7, Math.min(2.4, view.minimapZoom || 1));
  const worldSpan = Math.max(map.cols, map.rows) * map.tileSize;
  const scale = (side / worldSpan) * zoom * (overlay ? 1.15 : 1.55);
  const cx = ox + side / 2;
  const cy = oy + side / 2;
  const step = map.cols > 90 ? 2 : 1;
  for (let row = 0; row < map.rows; row += step) {
    for (let col = 0; col < map.cols; col += step) {
      const tile = map.tiles[row * map.cols + col];
      const wx = (col + 0.5) * map.tileSize;
      const wy = (row + 0.5) * map.tileSize;
      const m = worldToMinimap(wx - view.ghost.x, wy - view.ghost.y);
      const px = cx + m.x * scale;
      const py = cy + m.y * scale;
      if (px < ox - 4 || py < oy - 4 || px > ox + side + 4 || py > oy + side + 4) continue;
      ctx.fillStyle = tile === T.STONE ? "#5a574e" : tile === T.WALL ? "#2a241e" : tile === T.WATER ? "#1a3848" : tile === T.CRYPT ? "#3a2430" : tile === T.PATH || tile === T.BRIDGE ? "#6a5040" : tile === T.GRAVE ? "#4a4038" : tile === T.TREE ? "#16301c" : "#243222";
      const s = Math.max(1.2, map.tileSize * scale * step);
      ctx.fillRect(px - s / 2, py - s / 2, s, s);
    }
  }
  const mark = (wx, wy, color, r) => {
    const m = worldToMinimap(wx - view.ghost.x, wy - view.ghost.y);
    const px = cx + m.x * scale;
    const py = cy + m.y * scale;
    if (px < ox || py < oy || px > ox + side || py > oy + side) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const prop of map.props || []) {
    if (prop.kind === "exit") mark(prop.x, prop.y, "#e0b040", 3);
    else if (prop.kind === "shrine") mark(prop.x, prop.y, "#8fd4ff", 3);
  }
  for (const npc of map.npcs || []) mark(npc.x, npc.y, "#7dcea0", 3);
  for (const enemy of view.enemies.values()) {
    const color = enemy.boss ? "#d070ff" : enemy.rarity === "rare" ? "#f2d230" : enemy.rarity === "magic" ? "#3d8bff" : "#c45050";
    mark(enemy.x, enemy.y, color, enemy.boss ? 3.4 : 2.2);
  }
  for (const player of view.players.values()) {
    if (player.id === view.selfId) continue;
    mark(player.x, player.y, "#8ec8ff", 2.6);
  }
  for (const portal of view.portals || []) {
    mark(portal.x, portal.y, "#b07cff", 4.4);
  }
  ctx.restore();
  ctx.strokeStyle = "#c4a46a";
  ctx.strokeRect(ox, oy, side, side);
  ctx.font = "12px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#f3e6c8";
  ctx.fillText(view.zoneName || map.name || "", ox + side / 2, oy - 6);
  ctx.fillStyle = "#ffd060";
  ctx.beginPath();
  ctx.moveTo(cx, cy - 7);
  ctx.lineTo(cx + 5, cy + 5);
  ctx.lineTo(cx - 5, cy + 5);
  ctx.closePath();
  ctx.fill();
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
      assetUrl(url),
      (tex) => {
        const linear = /(?:N|R|H|normal|rough|height|metal)$/i.test(name) || name.endsWith("N") || name.endsWith("R") || name.endsWith("H");
        tex.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        applyTextureBudget(tex, gpuBudget, textureCache);
        maps[name] = tex;
        left -= 1;
        if (left === 0 && mapRef) {
          buildTerrain(mapRef);
          buildProps(mapRef);
        }
      },
      undefined,
      () => {
        left -= 1;
        if (left === 0 && mapRef) {
          buildTerrain(mapRef);
          buildProps(mapRef);
        }
      },
    );
  }
}

const modelLoading = new Set();

function loadUrls(urls, after) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loadGate.loadUrls(urls, after, {
    settled: (url) => templates.has(url),
    start: (url, finish) => {
      modelLoading.add(url);
      loader.load(
        assetUrl(url),
        (gltf) => {
          modelLoading.delete(url);
          keepClipExtras(gltf);
          gltf.scene.animations = gltf.animations;
          capSceneMaps(gltf.scene, gpuBudget, textureCache);
          templates.set(url, gltf.scene);
          noteLoadedModel(url, gltf.scene);
          finish();
        },
        undefined,
        () => {
          modelLoading.delete(url);
          templates.set(url, null);
          finish();
        },
      );
    },
  });
}

function loadTitleModels() {
  loadUrls(titleModelUrls(), () => buildTitleBits());
}

let worldModelsStarted = false;

// The town, its monsters, and the other classes. Called once play begins,
// so the character book does not download them all up front.
function noteLoadedModel(url, scene) {
  if (url === SKILL_CLIP_URL || url === NECRO_CLIPS_URL) {
    registerSkillClips(scene && scene.animations);
    for (const actor of actors.values()) {
      const model = actor.userData.bob;
      if (model && actor.userData.orcSkeleton) bindReadySkillClips(model);
    }
    return;
  }
  if (FX_URLS.includes(url)) adoptFxScene(scene);
}

let bladeClips = null;
let bladeLoading = false;

function loadBladeAnims() {
  if (bladeClips || bladeLoading) return;
  bladeLoading = true;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(
    assetUrl("/models/blade_skills_orc.glb"),
    (gltf) => {
      keepClipExtras(gltf);
      bladeClips = gltf.animations || [];
      for (const obj of actors.values()) attachBladeClips(obj, bladeClips);
    },
    undefined,
    () => {
      bladeClips = [];
    },
  );
}

export function loadWorldModels() {
  if (worldModelsStarted) return;
  worldModelsStarted = true;
  loadBladeAnims();
  loadUrls([...modelUrls(), SKILL_CLIP_URL, ...FX_URLS], () => {
    if (mapRef) {
      buildTerrain(mapRef);
      buildProps(mapRef);
    }
  });
}

function buildTitleBits() {
  while (titleGroup.children.length) titleGroup.remove(titleGroup.children[0]);
  const pillar = spawnFromLook({ url: PROP_URLS.pillar, height: 46, fit: "max", key: "title-pillar" });
  if (pillar) {
    pillar.position.set(-70, 0, 20);
    titleGroup.add(pillar);
  }
  const figure = spawnFromLook({ ...ACTORS.plate, height: 40, key: "title" });
  if (figure) {
    figure.position.set(0, 0, 0);
    titleGroup.add(figure);
    const idle = figure.userData.actions && (figure.userData.actions.Idle || figure.userData.actions.idle);
    if (idle) idle.play();
    titleFigure = figure;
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

function paintMat(color, map) {
  const key = `${color}|${map ? map.uuid : "flat"}|paint`;
  if (shared.has(key)) return shared.get(key);
  const mat = new THREE.MeshStandardMaterial({
    color,
    map: map || null,
    roughness: 0.84,
    metalness: 0.02,
  });
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  shared.set(key, mat);
  return mat;
}

function toonMat(color, map) {
  return paintMat(color, map);
}

function keepPbrMaps(mat, prev) {
  if (!prev) return mat;
  if (prev.normalMap) {
    mat.normalMap = prev.normalMap;
    mat.normalMap.colorSpace = THREE.NoColorSpace;
    mat.normalScale = prev.normalScale ? prev.normalScale.clone() : new THREE.Vector2(0.85, 0.85);
  }
  if (prev.roughnessMap) {
    mat.roughnessMap = prev.roughnessMap;
    mat.roughnessMap.colorSpace = THREE.NoColorSpace;
  }
  if (prev.metalnessMap) {
    mat.metalnessMap = prev.metalnessMap;
    mat.metalnessMap.colorSpace = THREE.NoColorSpace;
  }
  return mat;
}

function skipYardWeed(map, model) {
  return map && map.art === "graveyard" && (model === "yard_bush_a" || model === "yard_bush_b" || model === "yard_grass");
}

function skipBarrowWeed(map, model) {
  return map && map.art === "barrow" && (model === "bush_a" || model === "bush_b" || model === "grass_tufts");
}

function standardFrom(prev, mesh) {
  const hasColor = !!(mesh && mesh.geometry && mesh.geometry.getAttribute("color"));
  const pbr = !!(prev && (prev.normalMap || (prev.metalness != null && prev.metalness > 0.12) || (prev.name && String(prev.name).startsWith("town_")) || (prev.name && String(prev.name).startsWith("warden_"))));
  const cutout = !!(prev && (prev.alphaTest > 0.01 || prev.alphaMap));
  const foliage = cutout && /fern|leaf|grass|frond/.test(String(prev && prev.name ? prev.name : ""));
  const mat = new THREE.MeshStandardMaterial({
    color: foliage ? new THREE.Color(0.40, 0.48, 0.32) : (prev && prev.color ? prev.color.clone() : new THREE.Color(0xffffff)),
    map: prev && prev.map ? prev.map : null,
    vertexColors: hasColor || !!(prev && prev.vertexColors),
    roughness: pbr
      ? (prev && prev.roughness != null ? prev.roughness : 0.82)
      : THREE.MathUtils.clamp(prev && prev.roughness != null ? prev.roughness : 0.82, 0.62, 0.94),
    metalness: pbr
      ? (prev && prev.metalness != null ? prev.metalness : 0)
      : Math.min(prev && prev.metalness != null ? prev.metalness : 0, 0.08),
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1,
    alphaTest: cutout ? Math.max(prev.alphaTest || 0, 0.45) : 0,
    depthWrite: true,
    emissive: prev && prev.emissive ? prev.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: prev && prev.emissiveMap ? prev.emissiveMap : null,
    emissiveIntensity: prev && prev.emissiveIntensity ? (pbr ? prev.emissiveIntensity : Math.min(prev.emissiveIntensity, 0.6)) : 0,
  });
  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
  const weed = String(prev && prev.name ? prev.name : "");
  if (/thorn|dead_bush|grass_lod/.test(weed)) {
    mat.color.setRGB(0.22, 0.28, 0.16);
    mat.roughness = 0.94;
    mat.metalness = 0;
  }
  if (prev && prev.name && String(prev.name).startsWith("warden_")) {
    const cloth = /linen|leather|glow/.test(String(prev.name));
    mat.metalness = cloth ? 0.04 : Math.max(0.82, Math.min(prev.metalness != null ? prev.metalness : 0.86, 0.9));
    mat.roughness = cloth ? 0.82 : Math.max(0.28, Math.min(prev.roughness != null ? prev.roughness : 0.4, 0.7));
    mat.envMapIntensity = cloth ? 0.4 : 1.7;
    mat.color.set(cloth ? 0xffffff : 0xd5dbe2);
    if (!cloth) {
      mat.emissive = new THREE.Color(0x4a5562);
      mat.emissiveIntensity = 0.34;
      mat.color.set(0xf2f5f8);
    }
  }
  return keepPbrMaps(mat, prev);
}

function townKitMaterial(prev, mesh) {
  const name = prev && prev.name ? String(prev.name) : "";
  const ownMap = !!(prev && prev.map && !(prev.map.name && String(prev.map.name).includes("kit_atlas")));
  if (name.startsWith("town_") || ownMap) {
    const mat = standardFrom(prev, mesh);
    keepPbrMaps(mat, prev);
    const foliage = /fern|leaf|grass|frond|card/.test(name) || !!(prev && (prev.alphaTest > 0.01 || prev.alphaMap));
    mat.side = foliage || /banner|cloth|flag|thatch|stall/.test(name) ? THREE.DoubleSide : THREE.FrontSide;
    mat.transparent = false;
    mat.opacity = 1;
    mat.depthWrite = true;
    mat.alphaTest = foliage ? Math.max(prev && prev.alphaTest ? prev.alphaTest : 0, 0.45) : 0;
    if (foliage) mat.color.setRGB(0.40, 0.48, 0.32);
    return mat;
  }
  const mat = standardFrom(prev, mesh);
  if (maps.townAtlas) {
    mat.map = maps.townAtlas;
    mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.map.wrapS = mat.map.wrapT = THREE.ClampToEdgeWrapping;
  }
  if (maps.townAtlasN) {
    mat.normalMap = maps.townAtlasN;
    mat.normalMap.colorSpace = THREE.NoColorSpace;
    mat.normalScale = new THREE.Vector2(1.35, 1.35);
  }
  if (maps.townAtlasR) {
    mat.roughnessMap = maps.townAtlasR;
    mat.roughnessMap.colorSpace = THREE.NoColorSpace;
    mat.roughness = 0.86;
  }
  mat.metalness = 0.22;
  mat.envMapIntensity = 0.55;
  mat.vertexColors = !!(mesh && mesh.geometry && mesh.geometry.getAttribute("color"));
  return mat;
}

function adoptMaps(root) {
  const mats = [];
  root.traverse((child) => {
    if (!child.isMesh) return;
    const list = Array.isArray(child.material) ? child.material : [child.material];
    const next = list.map((prev) => standardFrom(prev, child));
    child.material = Array.isArray(child.material) ? next : next[0];
    child.castShadow = true;
    child.receiveShadow = true;
    mats.push(...next);
  });
  return mats;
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

function dropAffixLines(drop) {
  const rows = (drop?.affixes?.length ? drop.affixes : drop?.rolls) || [];
  const lines = [];
  for (const row of rows) {
    const text = typeof row === "string" ? row : row?.text;
    if (text && !lines.includes(text)) lines.push(String(text));
  }
  return lines;
}

function hash(col, row) {
  return (Math.imul(col, 374761393) ^ Math.imul(row, 668265263)) >>> 0;
}
