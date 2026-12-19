// The night behind the character book, and the figure on the create screen.
// Props and class models are the same files the town already draws.
// Knight asks for the orc warrior and, if that file is missing, the plate knight.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneScene } from "three/addons/utils/SkeletonUtils.js";
import { fitIdleBody } from "./fit-body.js";
import { setupGear } from "./gear.js";
import { previewWeaponStyle } from "./charicons.js";
import { assetUrl } from "./asset-url.js";
import { classModelRequest, PROP_URLS, resolveClassLook, styleForLook } from "./looks.js";
import { RIGS } from "./motion.js";
import { applyWeaponStyle, clipFor, hasBakedWeapon, keepClipExtras } from "./orc-weapons.js";
import { tracksForRig } from "./rig-clips.js";

const FOG = 0x1b221c;
const FIGURE_HEIGHT = 1.58;
const PEDESTAL_TOP = 0.7;

const LAYOUT = [
  ["mausoleum", 0.15, -6.4, 4.6, 0.08],
  ["wall", -3.5, -5.5, 2.7, 0.18],
  ["wall", 3.7, -5.3, 2.7, -0.12],
  ["wall_broken", -5.8, -4.4, 2.3, 0.45],
  ["treeLarge", -7.4, 0.2, 5.6, 0.4],
  ["treeLarge", 7.5, -0.6, 5.8, 1.2],
  ["treeMedium", -6.2, 2.4, 3.8, 0.6],
  ["treeSmall", 6.4, 2.2, 3.0, 0.2],
  ["graveA", -6.4, 1.6, 1.45, 0.4],
  ["graveB", -5.2, 0.2, 1.3, -0.3],
  ["gravestone", 5.8, 1.5, 1.5, 0.5],
  ["graveA", 6.8, 0.1, 1.35, 1.0],
  ["graveB", 5.0, 2.6, 1.15, 0.2],
  ["fence", -6.6, 0.4, 1.5, 0.15],
  ["fence", 6.2, -0.2, 1.5, -0.2],
  ["fencePost", -5.4, 0.15, 1.35, 0],
  ["coffin", 7.4, -1.6, 1.7, 0.6],
  ["torch", -5.6, 2.8, 1.55, 0.25],
  ["torch", 5.8, 2.6, 1.55, -0.3],
  ["torch", -7.0, -1.8, 1.6, 0.7],
  ["torch", 7.2, -2.0, 1.6, 1.2],
  ["candles", -5.0, 0.9, 0.55, 0.3],
  ["skullCandle", 5.4, 0.7, 0.62, 0.5],
  ["column", -1.4, -4.7, 2.5, 0.2],
  ["pillar", 2.2, -4.5, 2.35, 0],
];

export function mountCharStage() {
  const canvas = document.createElement("canvas");
  canvas.id = "grim-stage";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);

  const veil = document.createElement("div");
  veil.id = "grim-stage-veil";
  veil.setAttribute("aria-hidden", "true");
  document.body.appendChild(veil);

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  } catch {
    canvas.remove();
    veil.remove();
    return { setMode() {}, setClass() {}, attachPreview() {} };
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(FOG, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.05);
  scene.background = new THREE.Color(FOG);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.08, 60);
  camera.position.set(0.15, 2.55, 8.4);
  camera.lookAt(0, 1.45, -0.4);

  scene.add(new THREE.HemisphereLight(0xa8b8c6, 0x3a2c1c, 1.05));
  const moon = new THREE.DirectionalLight(0xc5d2e0, 0.9);
  moon.position.set(-7, 11, 5);
  scene.add(moon);
  const warm = new THREE.DirectionalLight(0xffc896, 0.62);
  warm.position.set(5, 7, 6);
  warm.castShadow = true;
  warm.shadow.mapSize.set(1024, 1024);
  warm.shadow.camera.near = 0.5;
  warm.shadow.camera.far = 28;
  warm.shadow.camera.left = -12;
  warm.shadow.camera.right = 12;
  warm.shadow.camera.top = 12;
  warm.shadow.camera.bottom = -12;
  warm.shadow.bias = -0.0004;
  scene.add(warm);

  const dirt = loadRepeat(assetUrl("/textures/dirt.png"), 7);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(16, 28),
    new THREE.MeshStandardMaterial({ map: dirt, roughness: 0.96, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const moss = loadRepeat(assetUrl("/textures/moss.png"), 3);
  const patch = new THREE.Mesh(
    new THREE.CircleGeometry(4.2, 18),
    new THREE.MeshStandardMaterial({ map: moss, roughness: 0.94, metalness: 0 }),
  );
  patch.rotation.x = -Math.PI / 2;
  patch.position.set(-1.6, 0.012, 1.4);
  patch.receiveShadow = true;
  scene.add(patch);

  const flames = [];
  const templates = new Map();
  const placed = new Set();
  let mode = "off";
  let wanted = null;
  let figure = null;
  let figureKey = "";
  let spin = 0.55;
  let preview = null;
  let running = false;
  let last = 0;
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const started = new Set();

  function ensureUrl(url) {
    if (!url || started.has(url)) return;
    started.add(url);
    loader.load(
      assetUrl(url),
      (gltf) => {
        keepClipExtras(gltf);
        gltf.scene.animations = gltf.animations;
        templates.set(url, gltf.scene);
        placeProp(url);
        mountFigure();
        if (preview) preview.sync();
      },
      undefined,
      () => {
        templates.set(url, null);
        ensureWanted();
        mountFigure();
        if (preview) preview.sync();
      },
    );
  }

  // Props for the graveyard behind the book. Class models wait for setClass.
  let propsStarted = false;
  function ensureProps() {
    if (propsStarted) return;
    propsStarted = true;
    for (const [name] of LAYOUT) if (PROP_URLS[name]) ensureUrl(PROP_URLS[name]);
  }

  function ensureWanted() {
    for (const url of classModelRequest(wanted, stateOf)) ensureUrl(url);
  }

  function stateOf(url) {
    if (!templates.has(url)) return "loading";
    return templates.get(url) ? "ready" : "missing";
  }

  function placeProp(url) {
    for (const row of LAYOUT) {
      const [name, x, z, size, yaw] = row;
      if (PROP_URLS[name] !== url || placed.has(row)) continue;
      const src = templates.get(url);
      if (!src) continue;
      placed.add(row);
      const obj = src.clone(true);
      paintMeshes(obj);
      const wrap = new THREE.Group();
      wrap.add(obj);
      fitMax(obj, size);
      wrap.position.set(x, 0, z);
      wrap.rotation.y = yaw || 0;
      scene.add(wrap);
      if (name === "torch" || name === "candles" || name === "skullCandle") {
        const warmLight = name === "torch";
        const height = size * (warmLight ? 0.78 : 0.7);
        const light = new THREE.PointLight(warmLight ? 0xff8a3c : 0xffb060, warmLight ? 42 : 10, warmLight ? 10 : 3.6, 2);
        light.position.set(x, height, z);
        scene.add(light);
        const sprite = new THREE.Sprite(flameMaterial(warmLight));
        sprite.position.set(x, height + (warmLight ? 0.08 : 0.02), z);
        sprite.userData.baseScale = warmLight ? 0.55 : 0.22;
        sprite.scale.setScalar(sprite.userData.baseScale);
        scene.add(sprite);
        flames.push({ light, sprite, base: light.intensity, phase: x * 1.7 + z });
      }
    }
    if (placed.size > 0) canvas.dataset.ready = "1";
  }

  function clearFigure() {
    if (!figure || !preview) return;
    preview.group.remove(figure);
    figure.traverse((obj) => {
      if (obj.isMesh && obj.material && obj.material.dispose) obj.material.dispose();
    });
    figure = null;
    figureKey = "";
  }

  function mountFigure() {
    if (!preview || !wanted) {
      clearFigure();
      return;
    }
    const look = resolveClassLook(wanted, stateOf);
    if (!look) return;
    const style = previewWeaponStyle(wanted);
    const key = `${look.key}:${style || ""}`;
    if (key === figureKey) return;
    const src = templates.get(look.url);
    if (!src) {
      if (stateOf(look.url) === "missing") preview.canvas.dataset.ready = "missing";
      return;
    }
    clearFigure();
    figure = buildFigure(src, look, style);
    figure.position.y = PEDESTAL_TOP;
    preview.group.add(figure);
    figureKey = key;
    preview.canvas.dataset.ready = wanted;
  }

  function resizeBackdrop() {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function frame(now) {
    if (!running) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    if (!reduceMotion) spin += dt * 0.28;
    for (const flame of flames) {
      const flick = 0.86 + Math.sin(now * 0.007 + flame.phase) * 0.08 + Math.sin(now * 0.013 + flame.phase * 2) * 0.05;
      flame.light.intensity = flame.base * flick;
      const s = flame.sprite.userData.baseScale * (0.92 + (flick - 0.86) * 0.9);
      flame.sprite.scale.setScalar(s);
    }
    if (figure) {
      figure.rotation.y = (figure.userData.baseYaw || 0) + spin;
      if (figure.userData.mixer) figure.userData.mixer.update(dt);
    }
    renderer.render(scene, camera);
    if (preview && mode === "create") preview.render(dt);
    requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    last = 0;
    resizeBackdrop();
    requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
  }

  window.addEventListener("resize", () => {
    if (mode === "off") return;
    resizeBackdrop();
    if (preview) preview.resize();
  });

  return {
    setMode(next) {
      mode = next || "off";
      const on = mode !== "off";
      canvas.classList.toggle("is-on", on);
      veil.classList.toggle("is-on", on);
      if (on) {
        ensureProps();
        start();
        if (preview) preview.resize();
      } else stop();
    },
    setClass(classId) {
      wanted = classId || null;
      ensureWanted();
      mountFigure();
    },
    attachPreview(previewCanvas) {
      preview = mountPreview(previewCanvas);
      mountFigure();
    },
  };

  function mountPreview(previewCanvas) {
    let previewRenderer;
    try {
      previewRenderer = new THREE.WebGLRenderer({ canvas: previewCanvas, antialias: true, alpha: false });
    } catch {
      return null;
    }
    previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
    previewRenderer.toneMapping = THREE.NoToneMapping;
    previewRenderer.shadowMap.enabled = true;
    previewRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
    previewRenderer.setClearColor(FOG, 1);
    previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

    const previewScene = new THREE.Scene();
    previewScene.fog = new THREE.FogExp2(FOG, 0.028);
    previewScene.background = new THREE.Color(0x1a221c);
    const previewCamera = new THREE.PerspectiveCamera(26, 1, 0.05, 20);

    previewScene.add(new THREE.HemisphereLight(0xa8b6c4, 0x3a2a1c, 0.7));
    const key = new THREE.DirectionalLight(0xffe2c8, 0.92);
    key.position.set(-2.2, 4.2, 3.4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.2;
    key.shadow.camera.far = 12;
    key.shadow.camera.left = -2;
    key.shadow.camera.right = 2;
    key.shadow.camera.top = 2;
    key.shadow.camera.bottom = -2;
    key.shadow.bias = -0.0003;
    previewScene.add(key);
    const rim = new THREE.DirectionalLight(0x8eb4c8, 0.55);
    rim.position.set(2.4, 3.2, -2.2);
    previewScene.add(rim);

    const crypt = loadRepeat(assetUrl("/textures/crypt.png"), 1);
    const stone = new THREE.MeshStandardMaterial({ map: crypt, color: 0xd2cdc4, roughness: 0.88, metalness: 0.04 });
    const plinth = new THREE.Group();
    const step = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.16, 10), stone);
    step.position.y = 0.08;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 0.42, 10), stone);
    drum.position.y = 0.36;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.54, 0.12, 10), stone);
    cap.position.y = 0.62;
    plinth.add(step, drum, cap);
    for (const mesh of [step, drum, cap]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    previewScene.add(plinth);

    const deck = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 20),
      new THREE.MeshStandardMaterial({ map: dirt, roughness: 0.96, metalness: 0 }),
    );
    deck.rotation.x = -Math.PI / 2;
    deck.receiveShadow = true;
    previewScene.add(deck);

    const shade = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 16),
      new THREE.MeshBasicMaterial({ color: 0x120e0c, transparent: true, opacity: 0.38, depthWrite: false }),
    );
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = PEDESTAL_TOP + 0.01;
    previewScene.add(shade);

    const group = new THREE.Group();
    previewScene.add(group);

    const previewFlames = [];
    for (const side of [-0.95, 0.95]) {
      const light = new THREE.PointLight(0xff9a55, 3.4, 5.2, 2);
      light.position.set(side * 1.15, 1.45, 0.85);
      previewScene.add(light);
      const sprite = new THREE.Sprite(flameMaterial(true));
      sprite.position.copy(light.position);
      sprite.scale.setScalar(0.28);
      sprite.userData.baseScale = 0.28;
      previewScene.add(sprite);
      previewFlames.push({ light, sprite, base: 3.4, phase: side });
    }

    function resize() {
      const w = previewCanvas.clientWidth || 1;
      const h = previewCanvas.clientHeight || 1;
      previewRenderer.setSize(w, h, false);
      const aspect = w / h;
      const lookY = PEDESTAL_TOP + FIGURE_HEIGHT * 0.46;
      previewCamera.fov = 30;
      previewCamera.aspect = aspect;
      previewCamera.position.set(0.48, lookY, 4.25);
      previewCamera.lookAt(0, lookY, 0);
      previewCamera.updateProjectionMatrix();
    }

    function render(dt) {
      if (previewCanvas.clientWidth < 2) return;
      for (const flame of previewFlames) {
        const flick = 0.88 + Math.sin(performance.now() * 0.008 + flame.phase) * 0.1;
        flame.light.intensity = flame.base * flick;
        flame.sprite.scale.setScalar(flame.sprite.userData.baseScale * flick);
      }
      if (figure && figure.userData.mixer) figure.userData.mixer.update(0);
      previewRenderer.render(previewScene, previewCamera);
      void dt;
    }

    const observer = new ResizeObserver(() => resize());
    observer.observe(previewCanvas.parentElement || previewCanvas);
    resize();

    return { canvas: previewCanvas, group, resize, render, sync: mountFigure };
  }
}

function buildFigure(src, look, style) {
  let skinned = false;
  src.traverse((child) => {
    if (child.isSkinnedMesh) skinned = true;
  });
  const model = skinned || (src.animations && src.animations.length) ? cloneScene(src) : src.clone(true);
  if (src.animations && src.animations.length) bindClips(model, src);
  hideNodes(model, look.hide);
  const held = styleForLook(look, style) || look.weapon || "sword";
  const baked = hasBakedWeapon(model);
  setupGear(model);
  if (baked) applyWeaponStyle(model, held);
  paintMeshes(model);
  const height = ((look.height || 42) / 42) * FIGURE_HEIGHT;
  const preferred = baked ? clipFor(held, "idle") : (RIGS[look.rig] && RIGS[look.rig].idle) || "Idle";
  if (baked) fitIdleBody(model, height, preferred);
  else {
    playNamed(model, preferred);
    fitHeight(model, height);
  }
  playNamed(model, preferred);
  const pivot = new THREE.Group();
  pivot.add(model);
  pivot.userData.mixer = model.userData.mixer || null;
  pivot.userData.baseYaw = look.yaw || 0;
  return pivot;
}

function bindClips(model, src) {
  const clips = (src.animations || []).map((clip) => {
    const shared = !!(clip.userData && clip.userData.shared);
    const tracks = tracksForRig(clip, { shared }).map((track) => holdPelvis(track, clip.name));
    return new THREE.AnimationClip(clip.name, clip.duration, tracks);
  });
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of clips) actions[clip.name] = mixer.clipAction(clip);
  model.userData.mixer = mixer;
  model.userData.actions = actions;
}

function holdPelvis(track, clipName) {
  if (track.name !== "pelvis.position") return track;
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

function playNamed(model, preferred) {
  const actions = model.userData.actions || {};
  const mixer = model.userData.mixer;
  if (!mixer) return;
  let name = preferred && actions[preferred] ? preferred : "";
  if (!name) {
    name = Object.keys(actions).find((key) => /idle/i.test(key)) || Object.keys(actions)[0] || "";
  }
  if (!name || !actions[name]) return;
  const action = actions[name];
  for (const other of Object.values(actions)) {
    if (other !== action) other.stop();
  }
  action.reset().play();
  mixer.setTime(0);
  model.userData.action = action;
}

function hideNodes(model, names) {
  if (!names || !names.length) return;
  const hide = new Set(names);
  model.traverse((obj) => {
    if (hide.has(obj.name)) obj.visible = false;
  });
}

function paintMeshes(root) {
  root.traverse((child) => {
    if (!child.isMesh) return;
    const prev = Array.isArray(child.material) ? child.material[0] : child.material;
    const hasColor = !!(child.geometry && child.geometry.getAttribute("color"));
    const mat = new THREE.MeshStandardMaterial({
      color: prev && prev.color ? prev.color.clone() : new THREE.Color(0xffffff),
      map: prev && prev.map ? prev.map : null,
      vertexColors: hasColor || !!(prev && prev.vertexColors),
      roughness: 0.84,
      metalness: 0.04,
      side: THREE.DoubleSide,
      emissive: prev && prev.emissive ? prev.emissive.clone() : new THREE.Color(0x000000),
      emissiveMap: prev && prev.emissiveMap ? prev.emissiveMap : null,
      emissiveIntensity: prev && prev.emissiveIntensity ? Math.min(prev.emissiveIntensity, 0.55) : 0,
    });
    if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
    child.material = mat;
    child.castShadow = true;
    child.receiveShadow = true;
  });
}

function fitHeight(obj, height) {
  obj.scale.setScalar(1);
  obj.position.set(0, 0, 0);
  obj.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  obj.traverse((child) => {
    if (!child.isMesh || child.visible === false) return;
    const pos = child.geometry && child.geometry.getAttribute("position");
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      child.getVertexPosition(i, v);
      v.applyMatrix4(child.matrixWorld);
      box.expandByPoint(v);
    }
  });
  if (box.isEmpty()) {
    const fallback = new THREE.Box3().setFromObject(obj);
    box.copy(fallback);
  }
  const h = Math.max(0.001, box.max.y - box.min.y);
  const s = height / h;
  obj.scale.setScalar(s);
  obj.position.set((-(box.min.x + box.max.x) / 2) * s, -box.min.y * s, (-(box.min.z + box.max.z) / 2) * s);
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
}

function loadRepeat(url, repeat) {
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  return tex;
}

const flameTextures = new Map();

function flameMaterial(torch) {
  const key = torch ? "torch" : "candle";
  let map = flameTextures.get(key);
  if (!map) {
    map = paintFlame(torch);
    flameTextures.set(key, map);
  }
  const mat = new THREE.SpriteMaterial({
    map,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: torch ? 0xffc088 : 0xffd0a0,
  });
  mat.map.userData.baseScale = 1;
  return mat;
}

function paintFlame(torch) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(32, 40, 2, 32, 34, 30);
  glow.addColorStop(0, "rgba(255, 244, 214, 0.95)");
  glow.addColorStop(0.28, torch ? "rgba(255, 150, 48, 0.75)" : "rgba(255, 186, 90, 0.7)");
  glow.addColorStop(0.62, "rgba(180, 50, 12, 0.18)");
  glow.addColorStop(1, "rgba(80, 20, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
