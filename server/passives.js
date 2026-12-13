// Passive tree rules. The browser can ask; this file decides.
// A class is the starting node. Points radiate from it along the edges.
// Weapon stats on a node apply only while that weapon style is in hand.
// Life, speed, and other general stats apply no matter what you hold.

const indexes = new WeakMap();

const GATED = new Set([
  "damage", "attackSpeed", "castSpeed", "arc", "range", "splash", "splashMore",
  "projectileSpeed", "lifeLeech", "critChance", "critMore", "spellDamage", "boltDamage",
  "summonSpeed", "pierce", "slow", "slowDuration", "doubleChance", "counterstrike",
  "burnDps", "burnDuration", "arrowSplash", "boltSplash", "farDamage", "nearDamage",
  "farRange", "nearRange", "lowLifeDamage", "execute", "lifeOnKill", "lifeOnKillSpell",
  "explodeOnKill", "styledMoveSpeed", "hitAndRun", "hitAndRunTime", "stillPenalty",
  "battleRhythm", "battleRhythmMax", "battleRhythmDuration", "fullLifeDamage",
  "bleedDps", "bleedDuration", "bleedVuln", "bleedMore", "bleedStacks", "hitDamageLess",
  "lowLifeAttackSpeed", "shockVuln", "witherVuln", "extraArrows", "chain", "rangeMore",
  "hexMark", "markedDamage", "unmarkedDamageLess", "elementalAll", "echo",
  "critEveryN", "critMoreFated", "noCrit",
]);

const TAKE_MAX = new Set([
  "dreadRange", "farRange", "nearRange", "slowDuration", "burnDuration",
  "hitAndRunTime", "killMoveDuration", "battleRhythmDuration", "battleRhythmMax",
  "killFrenzyMax", "extraArrows", "chain", "echo", "boneWardDelay", "critEveryN", "minionSacrifice",
]);

const TAKE_MIN = new Set(["regenDelay", "cheatDeath", "arcaneWard", "regenCap", "maxMinionsCap"]);
const FLAGS = new Set([
  "noRegenOutside", "noMoveBonus", "styleShare", "bleedStacks", "noCrit", "hexMark",
  "elementalAll", "boneWard", "noHealing", "noMinionHeal", "minionsUseMagic",
]);

const REMOVED_NODES = new Set(["lich_form", "berserker_s_oath"]);

function indexOf(data) {
  let found = indexes.get(data);
  if (found) return found;
  found = {
    nodes: new Map((data.nodes || []).map((node) => [node.id, node])),
    classes: new Map((data.classes || []).map((cls) => [cls.id, cls])),
  };
  indexes.set(data, found);
  return found;
}

export function classById(data, classId) {
  if (!data || !classId) return null;
  return indexOf(data).classes.get(String(classId)) || null;
}

export function nodeById(data, nodeId) {
  if (!data || !nodeId) return null;
  return indexOf(data).nodes.get(String(nodeId)) || null;
}

export function pointsForLevel(level, data, bonusPoints = 0) {
  const cap = data?.levelCap || 100;
  const per = data?.pointsPerLevel || 1;
  const lv = Math.max(1, Math.min(cap, level | 0));
  const bonus = Math.max(0, bonusPoints | 0);
  return (lv - 1) * per + bonus;
}

function stylesOf(weaponStyle) {
  if (weaponStyle == null || weaponStyle === "") return null;
  return Array.isArray(weaponStyle) ? weaponStyle : [weaponStyle];
}

function styleMatches(styles, style, share) {
  if (!styles) return true;
  if (styles.includes(style)) return true;
  if (share && (style === "sword" || style === "dual")) return styles.includes("sword") || styles.includes("dual");
  return false;
}

function addStats(mods, stats, style, weaponStyle, share, grantMagic) {
  if (!stats || typeof stats !== "object") return;
  const styles = stylesOf(weaponStyle);
  const styleOk = styleMatches(styles, style, share);
  for (const [key, value] of Object.entries(stats)) {
    if (typeof value !== "number" && typeof value !== "boolean") continue;
    if (grantMagic && key === "damage" && styles?.includes("magic") && typeof value === "number") {
      mods.minionMagicDamage = (mods.minionMagicDamage || 0) + value;
    }
    if (GATED.has(key) && styles && !styleOk) continue;
    if (FLAGS.has(key)) {
      if (value) mods[key] = true;
      continue;
    }
    if (typeof value !== "number" || Number.isNaN(value)) continue;
    if (TAKE_MIN.has(key)) {
      mods[key] = mods[key] == null ? value : Math.min(mods[key], value);
      continue;
    }
    if (TAKE_MAX.has(key)) {
      mods[key] = Math.max(mods[key] || 0, value);
      continue;
    }
    mods[key] = (mods[key] || 0) + value;
  }
}

export function aggregate(data, allocated, classId, style) {
  const mods = {};
  if (!data) return mods;
  const { nodes, classes } = indexOf(data);
  let share = false;
  let grantMagic = false;
  for (const id of allocated || []) {
    const stats = nodes.get(id)?.stats;
    if (stats?.styleShare) share = true;
    if (stats?.minionsUseMagic) grantMagic = true;
  }
  const cls = classId ? classes.get(classId) : null;
  if (cls?.startBonus) addStats(mods, cls.startBonus, style, cls.bonusStyle || null, share, grantMagic);
  for (const id of allocated || []) {
    const node = nodes.get(id);
    if (node) addStats(mods, node.stats, style, node.weaponStyle || null, share, grantMagic);
  }
  if (mods.dodge) mods.dodge = Math.min(0.75, mods.dodge);
  if (mods.critChance) mods.critChance = Math.min(0.75, mods.critChance);
  return mods;
}

function walkOwned(data, allocated, startId) {
  const { nodes } = indexOf(data);
  const owned = new Set(allocated || []);
  const seen = new Set();
  if (!owned.has(startId) || !nodes.has(startId)) return seen;
  const queue = [startId];
  seen.add(startId);
  for (let head = 0; head < queue.length; head++) {
    const node = nodes.get(queue[head]);
    for (const next of node?.edges || []) {
      if (!owned.has(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

export function adoptPassives(data, classId, saved, level, bonusPoints = 0) {
  const cls = classById(data, classId);
  if (!cls) return { passives: [], refunded: false };
  const start = cls.startNode;
  const raw = [];
  const seen = new Set();
  let removedKeystones = false;
  for (const id of Array.isArray(saved) ? saved : []) {
    if (typeof id !== "string" || seen.has(id)) continue;
    seen.add(id);
    if (REMOVED_NODES.has(id)) {
      removedKeystones = true;
      continue;
    }
    raw.push(id);
  }
  const hadMore = raw.some((id) => id !== start);
  const known = raw.every((id) => nodeById(data, id));
  const list = raw.includes(start) ? raw : [start, ...raw];
  const spent = list.filter((id) => id !== start).length;
  const ok = known && allocationConnected(data, list, start) && spent <= pointsForLevel(level, data, bonusPoints);
  if (!ok) return { passives: [start], refunded: hadMore || removedKeystones ? "all" : false };
  return { passives: list, refunded: removedKeystones ? "keystones" : false };
}

export function allocationConnected(data, allocated, startId) {
  const seen = walkOwned(data, allocated, startId);
  return (allocated || []).every((id) => seen.has(id));
}

export function sanitizeBuild(data, classId, allocated, level, bonusPoints = 0) {
  const cls = classById(data, classId);
  if (!cls) return { classId: null, passives: [] };
  const start = cls.startNode;
  const unique = [];
  const have = new Set();
  for (const id of Array.isArray(allocated) ? allocated : []) {
    if (have.has(id) || !nodeById(data, id)) continue;
    have.add(id);
    unique.push(id);
  }
  if (!have.has(start)) unique.unshift(start);
  const spent = unique.filter((id) => id !== start).length;
  if (!allocationConnected(data, unique, start) || spent > pointsForLevel(level, data, bonusPoints)) {
    return { classId: cls.id, passives: [start] };
  }
  return { classId: cls.id, passives: unique };
}

export function tryAllocate(data, passives, classId, level, nodeId, bonusPoints = 0) {
  const cls = classById(data, classId);
  if (!cls) return { ok: false, error: "Choose a class before spending points." };
  const node = nodeById(data, nodeId);
  if (!node) return { ok: false, error: "That point is not on the tree." };
  const owned = Array.isArray(passives) ? passives : [];
  if (owned.includes(node.id)) return { ok: false, error: "You already have that point." };
  if (node.type === "start" && node.id === cls.startNode) {
    return { ok: false, error: "You already stand on your class start." };
  }
  const touches = (node.edges || []).some((id) => owned.includes(id));
  if (!touches) return { ok: false, error: "That point does not touch your tree." };
  const spent = owned.filter((id) => id !== cls.startNode).length;
  if (spent >= pointsForLevel(level, data, bonusPoints)) return { ok: false, error: "You have no points left." };
  return { ok: true, next: [...owned, node.id] };
}

export function tryRefund(data, passives, classId, nodeId) {
  const cls = classById(data, classId);
  if (!cls) return { ok: false, error: "You have no class to refund." };
  const owned = Array.isArray(passives) ? passives : [];
  if (nodeId === cls.startNode) return { ok: false, error: "You cannot refund your class start." };
  if (!owned.includes(nodeId)) return { ok: false, error: "You do not have that point." };
  const next = owned.filter((id) => id !== nodeId);
  if (!allocationConnected(data, next, cls.startNode)) {
    return { ok: false, error: "Refund a point at the end of a branch. That one is holding the rest up." };
  }
  return { ok: true, next };
}

export function respecCost(data, level, mode) {
  const rules = data?.respec || {};
  const freeUntil = rules.freeUntilLevel ?? 10;
  if ((level | 0) <= freeUntil) return { free: true, costs: [] };
  if (mode === "refund") {
    return { free: false, costs: [{ itemId: rules.refundItem, qty: rules.refundQty || 1 }] };
  }
  const crests = Math.max(1, Math.ceil((level | 0) / (rules.resetPerLevels || 10)));
  const costs = [{ itemId: rules.resetItem, qty: crests }];
  if (mode === "class") costs.push({ itemId: rules.classItem, qty: rules.classQty || 1 });
  return { free: false, costs };
}
