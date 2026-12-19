import { itemVisual } from "../shared/uniques.js";

export { itemVisual };

// Unique (orange) weapons and off-hands that bring their own model and icon.
// Every other item leaves these fields empty and keeps the old silhouette,
// the spinning gem, and the weapon mesh built into the character.
//
// Equipped files are in orc-rig metres: grip at the origin, +Y along the
// weapon. They parent to a hand socket with no extra rotation.
// The orc socket is hand_R_socket / hand_L_socket. KayKit rigs
// (reaver, ranger, mage, necromancer, and the plate knight) hang weapons
// on handslot.r / handslot.l. hand.r / hand.l are the bones behind those
// slots. The old helper in render.js looked only for hand_R, which none
// of those sockets are named.

export const RIGHT_SOCKETS = ["hand_R_socket", "handslot.r", "hand.r", "hand_R"];
export const LEFT_SOCKETS = ["hand_L_socket", "handslot.l", "hand.l", "hand_L"];

// Ground models use the same metres, but they are not parented to a fitted
// character, so they need their own world scale. The orc is fitted to
// 42 * 0.9 world units. In the rig the head bone sits at about 1.64m and
// the toes at the ground, and the helm and soles extend past the bones,
// so the fitted scale lands near 20. A dropped sword then matches the one
// in the hand, and the amber ring (about 1.6m across in the file) reads
// as a circle on the floor rather than a speck under the loot beam.
export const UNIQUE_DROP_SCALE = 20;

function publicPath(file, folder) {
  if (typeof file !== "string" || !file) return "";
  if (file.startsWith("/")) return file;
  return `/${folder}/${file.replace(/^\/+/, "")}`;
}

// Raw data paths stay as authored. iconUrl / equippedUrl / dropUrl are
// what the page actually requests.
export function normalizeVisual(raw) {
  const visual = itemVisual({ visual: raw });
  if (!visual) return null;
  return {
    ...visual,
    iconUrl: publicPath(visual.icon, "icons"),
    equippedUrl: publicPath(visual.equipped, "models"),
    equippedLeftUrl: publicPath(visual.equippedLeft, "models"),
    dropUrl: publicPath(visual.drop, "models"),
  };
}

// Flasks hang from the hip. The orc and the ranger use `pelvis`.
// KayKit bodies (reaver, mage, necromancer, plate knight) use `hips`.
// The hip offset is already in the flask vertices, so the model parents
// with no extra move or turn.
export function findHipSocket(root) {
  if (!root || typeof root.getObjectByName !== "function") return null;
  return root.getObjectByName("pelvis") || root.getObjectByName("hips") || null;
}

export function attachUniqueFlask(root, model) {
  const socket = findHipSocket(root);
  if (!socket || !model) return null;
  model.userData = model.userData || {};
  model.userData.uniqueModel = true;
  if (model.position && typeof model.position.set === "function") model.position.set(0, 0, 0);
  if (model.rotation && typeof model.rotation.set === "function") model.rotation.set(0, 0, 0);
  if (model.scale && typeof model.scale.set === "function") model.scale.set(1, 1, 1);
  if (typeof socket.add === "function") socket.add(model);
  else {
    model.parent = socket;
    socket.children = socket.children || [];
    socket.children.push(model);
  }
  return socket;
}

export function findHandSocket(root, hand) {
  if (!root || typeof root.getObjectByName !== "function") return null;
  const names = hand === "left" ? LEFT_SOCKETS : RIGHT_SOCKETS;
  for (const name of names) {
    const node = root.getObjectByName(name);
    if (node) return node;
  }
  return null;
}

export function isBuiltInWeaponName(name) {
  return typeof name === "string" && (name.startsWith("Weapon_") || /^(1H_|2H_|Knife|Throwable)/.test(name));
}

// Hide the meshes the character was already holding, and remember which
// ones were showing so they can come back when the unique comes off.
export function suppressBuiltInWeapons(root) {
  const hidden = [];
  if (!root || typeof root.traverse !== "function") return hidden;
  root.traverse((obj) => {
    if (!isBuiltInWeaponName(obj.name) || obj.visible === false) return;
    if (isUnderUnique(obj)) return;
    hidden.push(obj);
    obj.visible = false;
  });
  return hidden;
}

export function restoreBuiltInWeapons(hidden) {
  for (const obj of hidden || []) obj.visible = true;
}

export function attachUniqueModel(root, model, hand) {
  const socket = findHandSocket(root, hand === "left" ? "left" : "right");
  if (!socket || !model) return null;
  model.userData = model.userData || {};
  model.userData.uniqueModel = true;
  if (model.position && typeof model.position.set === "function") model.position.set(0, 0, 0);
  if (model.rotation && typeof model.rotation.set === "function") model.rotation.set(0, 0, 0);
  if (model.scale && typeof model.scale.set === "function") model.scale.set(1, 1, 1);
  if (typeof socket.add === "function") socket.add(model);
  else {
    model.parent = socket;
    socket.children = socket.children || [];
    socket.children.push(model);
  }
  return socket;
}

function isUnderUnique(obj) {
  let current = obj;
  while (current) {
    if (current.userData && current.userData.uniqueModel) return true;
    current = current.parent;
  }
  return false;
}

export function collectGlow(root, glowName, phase = 0) {
  const entries = [];
  if (!root || typeof root.traverse !== "function") return entries;
  root.traverse((obj) => {
    if (!obj.material) return;
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of list) {
      if (!mat || typeof mat.name !== "string") continue;
      const named = glowName && mat.name === glowName;
      if (!named && !mat.name.endsWith("_glow")) continue;
      const base = Number(mat.emissiveIntensity);
      entries.push({ mat, base: base > 0 ? base : 1, phase });
    }
  });
  return entries;
}

// A slow sine around the authored brightness. Stays near the painted value.
export function glowFactor(time, phase = 0) {
  const wave = Math.sin((Number(time) || 0) * 2.15 + (Number(phase) || 0));
  return 0.82 + 0.18 * wave;
}

export function applyGlowPulse(entries, time) {
  for (const entry of entries || []) {
    if (!entry || !entry.mat) continue;
    entry.mat.emissiveIntensity = entry.base * glowFactor(time, entry.phase);
  }
}

export function glowPhase(text) {
  let n = 0;
  const s = String(text || "");
  for (let i = 0; i < s.length; i++) n = (n * 33 + s.charCodeAt(i)) % 1000;
  return (n / 1000) * Math.PI * 2;
}

// Copy the rig's bow-draw shape key onto the unique bow. The rig keys
// Draw on its own bow string. The unique mesh is a separate model, so the
// mixer does not reach it. Rigs that never animate Draw are left alone.
export function syncUniqueDraw(root, morphName) {
  const name = morphName || (root && root.userData && root.userData.uniqueDraw);
  if (!name || !root || typeof root.traverse !== "function") return false;
  let source = null;
  root.traverse((obj) => {
    if (source != null || isUnderUnique(obj)) return;
    const dict = obj.morphTargetDictionary;
    const weights = obj.morphTargetInfluences;
    if (!dict || !weights) return;
    const index = dict[name];
    if (index == null) return;
    source = weights[index];
  });
  if (source == null) return false;
  let wrote = false;
  root.traverse((obj) => {
    if (!isUnderUnique(obj)) return;
    const dict = obj.morphTargetDictionary;
    const weights = obj.morphTargetInfluences;
    if (!dict || !weights) return;
    const index = dict[name];
    if (index == null) return;
    weights[index] = source;
    wrote = true;
  });
  return wrote;
}
