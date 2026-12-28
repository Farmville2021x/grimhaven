// Which model each class and creature uses.
// Knight and Warrior both ask for the orc warrior. If that file is not
// here yet, they wear KayKit's knight, so either merge order works.

export const ORC_URL = "/models/orc_warrior.glb";
export const REAVER_URL = "/models/reaver_hooded.glb";
export const PLATE_URL = "/models/kaykit_knight.glb";
export const SKELETON_WARRIOR_URL = "/models/skeleton_warrior.glb";
export const SKELETON_ARCHER_URL = "/models/skeleton_archer.glb";
export const BONE_GOLEM_URL = "/models/bone_golem.glb";
export const NECRO_CLIPS_URL = "/models/necro_skill_clips.glb";
export const SPAWN_FX_URL = "/models/fx_skeleton_spawn.glb";
export const GOLEM_SPAWN_FX_URL = "/models/fx_bone_golem_spawn.glb";
export const BONE_VOLLEY_URL = "/models/fx_bone_volley.glb";
export const SKELETON_ARROW_URL = "/models/fx_skeleton_arrow.glb";
export const CHARNEL_FX_URL = "/models/fx_charnel_detonation.glb";
export const BONE_CAGE_FX_URL = "/models/fx_bone_cage.glb";
export const SOUL_DRAIN_FX_URL = "/models/fx_soul_drain.glb";
export const CURSE_ROT_FX_URL = "/models/fx_curse_of_rot.glb";
export const GRAVE_COMMAND_FX_URL = "/models/fx_grave_command.glb";
export const NECRO_FX_URLS = [NECRO_CLIPS_URL, SPAWN_FX_URL, GOLEM_SPAWN_FX_URL, BONE_VOLLEY_URL, SKELETON_ARROW_URL, CHARNEL_FX_URL, BONE_CAGE_FX_URL, SOUL_DRAIN_FX_URL, CURSE_ROT_FX_URL, GRAVE_COMMAND_FX_URL];
const FIGHTER_HEIGHT = 42;
// The orc is broad, so 0.9 puts the top of his helm a little under the plate knight.
export const MODEL_SIZE = { orc: 0.9 };
const KNIGHT_HIDE = ["1H_Sword_Offhand", "Badge_Shield", "Rectangle_Shield", "Round_Shield", "Spike_Shield", "2H_Sword"];

export const CLASS_LOOKS = {
  knight: { url: ORC_URL, fallback: PLATE_URL, rig: "orc", fallbackRig: "kaykitKnight", height: FIGHTER_HEIGHT * MODEL_SIZE.orc },
  warrior: { url: ORC_URL, fallback: PLATE_URL, rig: "orc", fallbackRig: "kaykitKnight", height: FIGHTER_HEIGHT * MODEL_SIZE.orc },
  // Same skeleton, rig, and fitted height as the orc warrior. An empty
  // hand holds the twin daggers. Old Tom does not use this file.
  reaver: {
    url: REAVER_URL,
    rig: "orc",
    height: FIGHTER_HEIGHT * MODEL_SIZE.orc,
    weapon: "dual",
  },
  // Same rig and fitted height as the orc Warrior. The file has baked weapons
  // and no KayKit props, and it has no helm.
  ranger: {
    url: "/models/ranger.glb",
    rig: "orc",
    height: FIGHTER_HEIGHT * MODEL_SIZE.orc,
  },
  // Same skeleton, clips, and fitted height as the orc Warrior. The staff
  // is what shows when nothing else is in the hand.
  mage: {
    url: "/models/mage.glb",
    rig: "orc",
    height: FIGHTER_HEIGHT * MODEL_SIZE.orc,
    weaponStyle: "magic",
  },
  // Same rig and fitted height as the orc Warrior. The file has baked weapons
  // and swappable armor slots (helm, shoulders, chest, gloves, belt, legs, boots).
  necromancer: {
    url: "/models/necromancer.glb",
    rig: "orc",
    height: FIGHTER_HEIGHT * MODEL_SIZE.orc,
  },
};

export const ACTORS = {
  plate: { url: PLATE_URL, rig: "kaykitKnight", height: 42, hide: KNIGHT_HIDE, yaw: Math.PI },
  bram: { url: "/models/bram.glb", rig: "knight", height: 40, kind: "bram", yaw: Math.PI },
  bandit: {
    url: "/models/bandit.glb",
    rig: "bandit",
    height: 40,
    hide: ["1H_Crossbow", "2H_Crossbow", "Throwable"],
  },
  rat: { url: "/models/grave_rat.glb", rig: "rat", height: 13, fit: "max", kind: "rat", yaw: Math.PI },
  hound: { url: "/models/hound.glb", rig: "rat", height: 22, fit: "max", kind: "rat", yaw: Math.PI },
  warden: { url: "/models/crypt_warden.glb", rig: "warden", height: 74 },
  skeleton: { url: "/models/skeleton.glb", rig: "skeleton", height: 40 },
  skeletonWarrior: { url: SKELETON_WARRIOR_URL, rig: "skeletonWarrior", height: 40, kind: "skeletonWarrior" },
  skeletonArcher: { url: SKELETON_ARCHER_URL, rig: "skeletonArcher", height: 40, kind: "skeletonArcher" },
  // Bind pose is 2.61 m. The warrior is 1.82 m at 40 units, so the golem stands at 57.
  boneGolem: { url: BONE_GOLEM_URL, rig: "boneGolem", height: 57, kind: "boneGolem" },
  // Old Tom. The player reaver is CLASS_LOOKS.reaver, not this barbarian.
  reaver: {
    url: "/models/reaver.glb",
    rig: "reaver",
    height: 42,
    hide: ["1H_Axe", "1H_Axe_Offhand", "Barbarian_Round_Shield", "Mug"],
  },
  mage: CLASS_LOOKS.mage,
};

// Bram is 1.92 m in the Blender file and stands about 40 units tall here.
// Mira is 1.75 m, so 36.5 keeps that same proportion.
// Both rigs face glTF +Z. yaw 0 lets the town facing point that nose
// toward the player instead of turning them around.
export const TOWN_NPC_LOOKS = {
  bram: { url: "/models/npc_bram.glb", height: 40, yaw: 0, town: true },
  mira: { url: "/models/npc_mira.glb", height: 36.5, yaw: 0, town: true },
};

// A named townsperson uses their own model. Everyone else still wears
// the older quartermaster until a model is made for them.
export function lookForNpc(npc) {
  const row = npc && TOWN_NPC_LOOKS[npc.id];
  if (row) return { ...row, key: `npc:${npc.id}` };
  return { ...ACTORS.bram, key: `npc:${ACTORS.bram.url}` };
}

export const PROP_URLS = {
  wall: "/models/wall.glb",
  wall_broken: "/models/wall_broken.glb",
  torch: "/models/torch.glb",
  banner: "/models/banner.glb",
  barrel: "/models/barrel.glb",
  chest: "/models/chest.glb",
  pillar: "/models/pillar.glb",
  rubble: "/models/rubble.glb",
  column: "/models/column.glb",
  crate: "/models/crate.glb",
  table: "/models/table.glb",
  candle: "/models/candle.glb",
  graveA: "/models/grave_a.glb",
  graveB: "/models/grave_b.glb",
  gravestone: "/models/gravestone.glb",
  fence: "/models/fence.glb",
  fenceBroken: "/models/fence_broken.glb",
  fencePost: "/models/fence_pillar.glb",
  mausoleum: "/models/mausoleum.glb",
  skullCandle: "/models/skull_candle.glb",
  candles: "/models/candles.glb",
  treeSmall: "/models/tree_dead_small.glb",
  treeMedium: "/models/tree_dead_medium.glb",
  treeLarge: "/models/tree_dead_large.glb",
  coffin: "/models/coffin.glb",
};

const BANDITS = new Set([
  "bandit",
  "grave_robber",
  "deserter_bowman",
  "gallows_knight",
  "court_husk",
  "ashen_crossbowman",
  "cult_miner",
  "ashen_guard",
]);
const UNDEAD = new Set([
  "shambling_dead",
  "barrow_wight",
  "cage_dead",
  "bog_dead",
  "cave_dead",
  "revenant",
  "ghoul",
  "bone_construct",
  "crypt_dead",
  "kneeling_dead",
  "plague_knight",
  "drowned_miller",
  "drowned_villager",
  "bound_thrall",
]);
const HOUNDS = new Set(["feral_hound", "dire_wolf", "ash_hound"]);
const RATS = new Set(["grave_rat", "river_leech", "mire_crawler", "thornling"]);
const CASTERS = new Set([
  "bog_hag",
  "hedge_witch",
  "pale_cultist",
  "plague_doctor",
  "ash_wraith",
  "inquisitor_acolyte",
  "bell_thrall",
]);

// The login picture only needs the plate knight and one pillar.
// Every other model waits until someone is actually in the world.
export function titleModelUrls() {
  return [PLATE_URL, PROP_URLS.pillar];
}

// One class at a time. "loading" means it still has to be fetched.
// A missing file with a fallback (the orc, then the plate knight) asks for that next.
export function classModelRequest(classId, stateOf = () => "loading") {
  const row = classId && CLASS_LOOKS[classId];
  if (!row) return [];
  const state = stateOf(row.url);
  if (state === "missing" && row.fallback) return [row.fallback];
  if (state === "ready" || state === "missing") return [];
  return [row.url];
}

export function modelUrls() {
  const urls = new Set(Object.values(PROP_URLS));
  urls.add(PLATE_URL);
  urls.add(ORC_URL);
  for (const row of Object.values(CLASS_LOOKS)) {
    urls.add(row.url);
    if (row.fallback) urls.add(row.fallback);
  }
  for (const row of Object.values(ACTORS)) if (row.url) urls.add(row.url);
  for (const url of NECRO_FX_URLS) urls.add(url);
  for (const row of Object.values(TOWN_NPC_LOOKS)) if (row.url) urls.add(row.url);
  return [...urls];
}

// Summoned skeleton warriors, archers, and bone golems use their own rigs.
// kind tells them apart.
export function lookForMinion(kind) {
  if (kind === "archer") return { ...ACTORS.skeletonArcher, key: SKELETON_ARCHER_URL };
  if (kind === "golem") return { ...ACTORS.boneGolem, key: BONE_GOLEM_URL };
  return { ...ACTORS.skeletonWarrior, key: SKELETON_WARRIOR_URL };
}

export function risenMinionRig(rig) {
  return rig === "skeletonWarrior" || rig === "skeletonArcher" || rig === "boneGolem";
}

// A weapon already in the hand wins. When there is none, a look can name
// the one it wears (the mage's staff). Anything else stays unset, and the
// orc code treats that as the axe.
export function styleForLook(look, style) {
  if (style) return style;
  if (look && look.weaponStyle) return look.weaponStyle;
  return null;
}

// stateOf(url) is "ready", "missing", or "loading".
export function resolveClassLook(classId, stateOf) {
  const row = classId && CLASS_LOOKS[classId];
  if (!row) return { ...ACTORS.plate, key: PLATE_URL };
  const state = stateOf(row.url);
  if (state === "loading" && row.fallback) {
    const fallback = stateOf(row.fallback);
    if (fallback === "loading") return null;
  }
  if (state === "ready" || !row.fallback) {
    return {
      url: row.url,
      rig: row.rig,
      height: row.height,
      hide: row.hide,
      ...(row.weapon ? { weapon: row.weapon } : {}),
      weaponStyle: row.weaponStyle,
      key: `${classId}:${row.url}`,
    };
  }
  if (state === "loading") return null;
  return {
    url: row.fallback,
    rig: row.fallbackRig || row.rig,
    height: row.height,
    hide: KNIGHT_HIDE,
    yaw: Math.PI,
    key: `${classId}:${row.fallback}`,
  };
}

function undeadLook(kind) {
  // Same bodies as the Godot client. kind is left off so enemies do not
  // play the summon Spawn clip when they first appear.
  if (kind === "barrow_wight" || kind === "bone_construct" || kind === "bound_thrall" || kind === "bog_dead") {
    const hulk = kind === "bone_construct" ? 64 : kind === "barrow_wight" ? 58 : 54;
    return { url: BONE_GOLEM_URL, rig: "boneGolem", height: hulk, wash: kind === "bog_dead" ? 0x4a5644 : 0x484440, key: `${BONE_GOLEM_URL}:${kind}` };
  }
  if (kind === "cage_dead" || kind === "crypt_dead" || kind === "kneeling_dead" || kind === "cave_dead") {
    const lurk = kind === "kneeling_dead" ? 36 : kind === "crypt_dead" ? 42 : 38;
    return { url: SKELETON_ARCHER_URL, rig: "skeletonArcher", height: lurk, wash: kind === "cage_dead" ? 0x6a4034 : 0x4a5244, key: `${SKELETON_ARCHER_URL}:${kind}` };
  }
  const shambling = kind === "shambling_dead" || kind === "ghoul";
  if (shambling) {
    return { url: SKELETON_WARRIOR_URL, rig: "skeletonWarrior", height: kind === "ghoul" ? 34 : 36, gait: 0.68, wash: 0x7a4638, key: `${SKELETON_WARRIOR_URL}:${kind}` };
  }
  const tall = kind === "plague_knight" ? 48 : kind === "revenant" ? 45 : 42;
  return { url: SKELETON_WARRIOR_URL, rig: "skeletonWarrior", height: tall, wash: kind === "plague_knight" ? 0x6a5040 : 0x7a6c58, key: `${SKELETON_WARRIOR_URL}:${kind}` };
}

export function lookForEnemy(kind) {
  if (kind === "crypt_warden") return { ...ACTORS.warden, key: ACTORS.warden.url };
  if (kind === "old_tom") return { ...ACTORS.reaver, height: 70, key: "old_tom" };
  if (kind === "gallows_crow") return { procedural: "bird", key: "bird" };
  if (kind === "twisted_treant" || kind === "root_horror") return { procedural: "tree", key: "tree" };
  if (kind === "stone_gargoyle") return { procedural: "pillar", key: "pillar" };
  if (RATS.has(kind)) return { ...ACTORS.rat, key: ACTORS.rat.url };
  if (HOUNDS.has(kind)) return { ...ACTORS.hound, key: ACTORS.hound.url };
  if (UNDEAD.has(kind)) return undeadLook(kind);
  if (CASTERS.has(kind)) return { ...ACTORS.mage, key: `${ACTORS.mage.url}:caster` };
  if (BANDITS.has(kind)) return { ...ACTORS.bandit, key: ACTORS.bandit.url };
  return { ...ACTORS.bandit, key: `bandit:${kind}` };
}
