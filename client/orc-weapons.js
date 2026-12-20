// Weapon styles for fighters on the orc rig: axe, sword, dual, bow, magic,
// and necro. Clip names and meshes match
// assets-src/orc_warrior/orc_warrior_weapons.anim.json. Axe is the fallback
// when the equipped style is missing or is not one of those six. The hooded
// reaver's empty hand is the twin daggers, so pass unarmed: "dual".

export const ORC_WEAPON_SETS = {
  "axe": {
    "idle": "Idle",
    "walk": "Walk",
    "run": "Run",
    "attacks": [
      "Attack",
      "Attack_heavy",
      "Attack_sweep",
      "Attack_slam",
      "Attack_spin",
      "Attack_leap"
    ],
    "casts": [],
    "hit": "Hit",
    "death": "Death",
    "weaponMeshes": {
      "Weapon_Axe": "hand_R_socket"
    }
  },
  "sword": {
    "idle": "Idle_sword",
    "walk": "Walk_sword",
    "run": "Run_sword",
    "attacks": [
      "Attack_sword",
      "Attack_sword_slash",
      "Attack_sword_thrust"
    ],
    "casts": [],
    "hit": "Hit",
    "death": "Death",
    "weaponMeshes": {
      "Weapon_Sword": "hand_R_socket"
    }
  },
  "dual": {
    "idle": "Idle_dual",
    "walk": "Walk_dual",
    "run": "Run_dual",
    "attacks": [
      "Attack_dual",
      "Attack_dual_flurry"
    ],
    "casts": [],
    "hit": "Hit",
    "death": "Death",
    "weaponMeshes": {
      "Weapon_DaggerR": "hand_R_socket",
      "Weapon_DaggerL": "hand_L_socket"
    }
  },
  "bow": {
    "idle": "Idle_bow",
    "walk": "Walk_bow",
    "run": "Run_bow",
    "attacks": [
      "Attack_bow",
      "Attack_bow_multishot"
    ],
    "casts": [],
    "hit": "Hit",
    "death": "Death",
    "weaponMeshes": {
      "Weapon_Bow": "hand_L_socket"
    }
  },
  "magic": {
    "idle": "Idle_magic",
    "walk": "Walk_magic",
    "run": "Run_magic",
    "attacks": [
      "Attack_magic_bash"
    ],
    "casts": [
      "Cast_magic",
      "Channel_magic"
    ],
    "hit": "Hit",
    "death": "Death",
    "weaponMeshes": {
      "Weapon_Staff": "hand_R_socket"
    }
  },
  "necro": {
    "idle": "Idle_necro",
    "walk": "Walk_necro",
    "run": "Run_necro",
    "attacks": [],
    "casts": [
      "Cast_necro",
      "Summon_necro"
    ],
    "hit": "Hit",
    "death": "Death",
    "weaponMeshes": {
      "Weapon_Wand": "hand_R_socket"
    }
  }
};

const CHANNEL_CLIPS = new Set(["Channel_magic"]);

// World units per second. Full run speed is 88; a cast slows that to about 49.
export const RUN_SPEED = 120;

export function resolveWeaponStyle(style, fallback = "axe") {
  if (Object.prototype.hasOwnProperty.call(ORC_WEAPON_SETS, style)) return style;
  if (Object.prototype.hasOwnProperty.call(ORC_WEAPON_SETS, fallback)) return fallback;
  return "axe";
}

// An empty hand uses `unarmed` when that class names one. The orc's empty
// hand stays the axe. The hooded reaver passes "dual", even when a snapshot
// still reports the generic sword style for no weapon.
export function equippedWeaponStyle(style, options = {}) {
  const unarmed = options.unarmed;
  const armed = options.armed !== false;
  if (!armed && Object.prototype.hasOwnProperty.call(ORC_WEAPON_SETS, unarmed)) return unarmed;
  return resolveWeaponStyle(style, unarmed || "axe");
}

export function isChannelClip(name) {
  return CHANNEL_CLIPS.has(name);
}

export function clipFor(style, kind) {
  const set = ORC_WEAPON_SETS[resolveWeaponStyle(style)];
  if (kind === "walk" || kind === "run" || kind === "hit" || kind === "death") return set[kind];
  return set.idle;
}

// The basic swing uses the style's casts when it has any (magic, necro).
// A looping channel is not a swing. Styles without casts use their attacks.
export function combatClipNames(style) {
  const set = ORC_WEAPON_SETS[resolveWeaponStyle(style)];
  const casts = (set.casts || []).filter((name) => !CHANNEL_CLIPS.has(name));
  if (casts.length) return casts.slice();
  if (set.attacks && set.attacks.length) return set.attacks.slice();
  return ["Attack"];
}

export function combatClipName(style, index = 0) {
  const names = combatClipNames(style);
  return names[Math.abs(index) % names.length];
}

const SKILL_BOW_CLIPS = new Set([
  "Skill_bow_basic_shot",
  "Skill_bow_split_shot",
  "Skill_bow_skewer_shot",
  "Skill_bow_arrow_rain",
  "Skill_bow_pitch_arrow",
  "Skill_bow_hoarfrost_shot",
  "Skill_bow_wyrmgall_arrow",
  "Skill_bow_ricochet_shot",
]);

export function isBowDrivenClip(name) {
  if (SKILL_BOW_CLIPS.has(name)) return true;
  const set = ORC_WEAPON_SETS.bow;
  return name === set.idle || name === set.walk || name === set.run || set.attacks.includes(name) || set.casts.includes(name);
}

export function shouldResetBowDraw(clipName) {
  return !isBowDrivenClip(clipName);
}

// True while the character is moving. Without a previous position, a moving
// flag is treated as a run so the first frame does not flash the walk.
export function locomotionKind(moving, speed, hasSample) {
  if (!moving) return "idle";
  if (!hasSample) return "run";
  return speed >= RUN_SPEED ? "run" : "walk";
}

export function isWeaponObject(node) {
  let current = node;
  while (current) {
    if (current.name && current.name.startsWith("Weapon_")) return true;
    const slot = current.userData && current.userData.slot;
    if (typeof slot === "string" && slot.startsWith("weapon")) return true;
    current = current.parent;
  }
  return false;
}

export function hasBakedWeapon(root) {
  let found = false;
  if (!root || typeof root.traverse !== "function") return false;
  root.traverse((obj) => {
    if (isWeaponObject(obj)) found = true;
  });
  return found;
}

// The orc keeps the string as a child node named BowString.
// The ranger bakes that same mesh onto the node Weapon_Bow, so the mesh
// resource is still named BowString and there is no BowString node.
export const BOW_NODE_NAME = "Weapon_Bow";
export const BOW_MESH_NAME = "BowString";

function isBakedWeaponName(name) {
  return typeof name === "string" && (name.startsWith("Weapon_") || name === BOW_MESH_NAME);
}

export function applyWeaponStyle(root, style) {
  const resolved = resolveWeaponStyle(style);
  if (!root || typeof root.traverse !== "function") return resolved;
  const show = new Set(Object.keys(ORC_WEAPON_SETS[resolved].weaponMeshes));
  if (resolved === "bow") show.add(BOW_MESH_NAME);
  root.traverse((obj) => {
    if (!obj.name || !isBakedWeaponName(obj.name)) return;
    const tagged = obj.userData && obj.userData.weaponStyle;
    obj.visible = show.has(obj.name) || tagged === resolved;
    if (obj.frustumCulled != null) obj.frustumCulled = false;
  });
  resetBowDraw(root);
  return resolved;
}

// GLTFLoader drops animation extras. The orc clips keep their impact
// fraction there, and the swing window is built from it.
export function keepClipExtras(gltf) {
  const defs = (gltf && gltf.parser && gltf.parser.json && gltf.parser.json.animations) || [];
  const clips = (gltf && gltf.animations) || [];
  for (const clip of clips) {
    const def = defs.find((row) => row && row.name === clip.name);
    if (!def || !def.extras || typeof def.extras !== "object") continue;
    clip.userData = { ...def.extras };
  }
}

export function resetBowDraw(root) {
  if (!root || typeof root.traverse !== "function") return;
  root.traverse((obj) => {
    const dict = obj.morphTargetDictionary;
    const weights = obj.morphTargetInfluences;
    if (!dict || !weights) return;
    const index = dict.Draw;
    if (index == null) return;
    weights[index] = 0;
  });
}
