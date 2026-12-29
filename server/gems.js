// Skill gems and support gems.
// The shop calls makeGemItem(def, kind). Quest rewards from the Act 1 branch
// use the same item shape: type "gem", itemId "gem_<id>", gemId, quality.
// This file does not import the vendor. The vendor loads makeGemItem itself.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { getLinkedGems, linkGroup } from "./sockets.js";
import { skillPlayback } from "../shared/attackTiming.js";
import { maxManaFor } from "../shared/balance.js";

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");

const WORN = ["mainHand", "offHand", "helmet", "body", "gloves", "boots"];

const STYLE_NAME = {
  sword: "a sword",
  dual: "dual blades",
  bow: "a bow",
  magic: "a staff",
  necro: "a grave charm",
};

const QUALITY = {
  damage: { stat: "damage", per: 0.005, text: "0.5% more damage for each 1% quality" },
  area: { stat: "area", per: 0.01, text: "1% more area for each 1% quality" },
  speed: { stat: "speed", per: 0.01, text: "1% more projectile speed for each 1% quality" },
  cooldown: { stat: "cooldown", per: 0.005, text: "0.5% faster for each 1% quality" },
  duration: { stat: "duration", per: 0.01, text: "1% longer for each 1% quality" },
  ailment: { stat: "ailment", per: 0.01, text: "1% stronger ailments for each 1% quality" },
  minion: { stat: "minion", per: 0.01, text: "1% more minion life and damage for each 1% quality" },
};

const ACT1 = [
  "heavy_cleave", "shadow_step", "split_shot", "emberburst", "bone_volley",
  "whirling_reap", "fan_of_knives", "skewer_shot", "rime_ring", "charnel_detonation",
  "ram_charge", "serrated_dance", "arrow_rain", "storm_chain", "raise_archer",
];

const GALLOWS = ["splintering_volley", "widening_blight", "ember_touch", "bone_tithe", "ragged_edge"];

const TIER1 = ["heavy_cleave", "shadow_step", "split_shot", "emberburst", "bone_volley"];

let cache = null;

function loadList(file) {
  try {
    if (!fs.existsSync(file)) return [];
    const text = fs.readFileSync(file, "utf8");
    if (!String(text).trim()) return [];
    const json = JSON.parse(text);
    if (Array.isArray(json)) return json.filter((row) => row && typeof row === "object");
    if (json && typeof json === "object") {
      return Object.entries(json)
        .filter(([, row]) => row && typeof row === "object" && !Array.isArray(row))
        .map(([key, row]) => ({ ...row, id: row.id || key }));
    }
  } catch {
    return [];
  }
  return [];
}

function decorate(row, kind) {
  const quality = QUALITY[row.quality] || QUALITY.damage;
  return {
    ...row,
    kind,
    tags: Array.isArray(row.tags) ? row.tags : [],
    allowedWeapons: Array.isArray(row.allowedWeapons) ? row.allowedWeapons : [],
    requiresAny: Array.isArray(row.requiresAny) ? row.requiresAny : [],
    requiresAll: Array.isArray(row.requiresAll) ? row.requiresAll : [],
    excludes: Array.isArray(row.excludes) ? row.excludes : [],
    effects: row.effects || {},
    qualityInfo: quality,
    mana: Number(row.mana) || 0,
    cooldown: Number(row.cooldown) || 0,
    manaMultiplier: Number(row.manaMultiplier) || 1,
    price: Number(row.price),
    requiredLevel: Number(row.requiredLevel),
  };
}

function catalog() {
  if (cache) return cache;
  const skills = loadList(path.join(DATA_DIR, "gems.json")).map((row) => decorate(row, "skill"));
  const supports = loadList(path.join(DATA_DIR, "supports.json")).map((row) => decorate(row, "support"));
  const byId = new Map();
  for (const row of [...skills, ...supports]) if (row.id) byId.set(row.id, row);
  cache = { skills, supports, byId };
  return cache;
}

export function gemLevelCap(characterLevel) {
  return Math.max(1, Math.floor((characterLevel | 0) / 2));
}

export function gemLevelOf(item) {
  const level = item?.gemLevel | 0;
  return level > 0 ? level : 1;
}

export function gemQualityOf(item) {
  const q = item?.quality | 0;
  if (q < 0) return 0;
  return Math.min(20, q);
}

export function defFor(item) {
  if (!item) return null;
  const raw = item.gemId || String(item.itemId || item.baseId || "").replace(/^gem_/, "");
  return catalog().byId.get(raw) || null;
}

export function makeGemItem(def, kind) {
  const id = String(def?.id || "gem");
  const full = catalog().byId.get(id);
  const gemKind = kind === "support" || full?.kind === "support" ? "support" : "skill";
  const requiredLevel = Number(def?.requiredLevel ?? full?.requiredLevel) || 1;
  const price = Number(def?.price ?? full?.price);
  return {
    type: "gem",
    itemId: `gem_${id}`,
    baseId: `gem_${id}`,
    gemId: id,
    gemKind,
    name: def?.name || full?.name || id,
    quality: 0,
    gemLevel: 1,
    gemXp: 0,
    qty: 1,
    w: Number(def?.w) > 0 ? def.w | 0 : 1,
    h: Number(def?.h) > 0 ? def.h | 0 : 1,
    requiredLevel,
    price: Number.isFinite(price) ? price : 0,
    rarity: "common",
    itemLevel: requiredLevel,
    hands: 1,
    affixes: [],
    sockets: [],
    links: [],
  };
}

export function createGemItem(gemId, opts = {}) {
  const full = catalog().byId.get(gemId);
  if (!full) return null;
  const item = makeGemItem(
    { id: full.id, name: full.name, requiredLevel: full.requiredLevel, price: full.price, w: 1, h: 1 },
    full.kind,
  );
  if (opts.uid) item.uid = String(opts.uid).slice(0, 24);
  if (opts.quality != null) item.quality = Math.max(0, opts.quality | 0);
  if (opts.gemLevel) item.gemLevel = Math.max(1, opts.gemLevel | 0);
  return item;
}

export function gemItemStubs() {
  return [...catalog().skills, ...catalog().supports].map((def) => ({
    id: `gem_${def.id}`,
    name: def.name,
    description: def.description || "",
    type: "gem",
    rarity: "common",
    gemKind: def.kind === "support" ? "support" : "skill",
    color: def.color || "#e6dcc4",
  }));
}

export function clientCatalog() {
  const pub = (def) => ({
    id: def.id,
    name: def.name,
    kind: def.kind,
    tags: def.tags,
    allowedWeapons: def.allowedWeapons,
    requiredLevel: def.requiredLevel,
    price: def.price,
    mana: def.mana || 0,
    cooldown: def.cooldown || 0,
    manaMultiplier: def.manaMultiplier || 1,
    description: def.description || "",
    downside: def.downside || "",
    color: def.color || "#e6dcc4",
    qualityText: def.qualityInfo.text,
    requiresAny: def.requiresAny,
    requiresAll: def.requiresAll,
    excludes: def.excludes,
  });
  return {
    skills: catalog().skills.map(pub),
    supports: catalog().supports.map(pub),
  };
}

export function supportFits(skillDef, supportDef) {
  if (!skillDef || !supportDef) return { ok: false, error: "That gem does not fit." };
  const tags = new Set(skillDef.tags || []);
  const missing = (supportDef.requiresAll || []).filter((tag) => !tags.has(tag));
  if (missing.length) {
    return {
      ok: false,
      error: `${supportDef.name} cannot support ${skillDef.name}. It needs ${missing.join(" and ")}.`,
    };
  }
  if ((supportDef.requiresAny || []).length && !(supportDef.requiresAny || []).some((tag) => tags.has(tag))) {
    return {
      ok: false,
      error: `${supportDef.name} cannot support ${skillDef.name}. It needs ${(supportDef.requiresAny || []).join(" or ")}.`,
    };
  }
  const banned = (supportDef.excludes || []).filter((tag) => tags.has(tag));
  if (banned.length) {
    return {
      ok: false,
      error: `${supportDef.name} cannot support ${skillDef.name}. It cannot be used with ${banned.join(" or ")}.`,
    };
  }
  return { ok: true };
}

function stylePhrase(style) {
  return STYLE_NAME[style] || "that weapon";
}

function weaponList(def) {
  const names = (def.allowedWeapons || []).map((style) => STYLE_NAME[style] || style);
  if (names.length <= 1) return names[0] || "the right weapon";
  return `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}

export function eachSocketed(player) {
  const found = [];
  for (const slot of WORN) {
    const host = player?.equipment?.[slot];
    if (!host?.sockets) continue;
    host.sockets.forEach((sock, index) => {
      if (sock?.gem) found.push({ gem: sock.gem, host, index, slot });
    });
  }
  return found;
}

export function findSocketed(player, gemUid) {
  if (!gemUid) return null;
  return eachSocketed(player).find((spot) => spot.gem.uid === gemUid) || null;
}

function groupGems(host, socketIndex) {
  const indexes = linkGroup(host, socketIndex);
  const gems = [];
  for (const index of indexes) {
    const gem = host?.sockets?.[index]?.gem;
    if (gem) gems.push(gem);
  }
  return gems;
}

export function checkSocket(player, gemItem, hostItem, socketIndex, hostStyle) {
  const def = defFor(gemItem);
  if (!def) return { ok: true };
  if ((player?.level | 0) < (def.requiredLevel || 1)) {
    return { ok: false, error: `${def.name} needs level ${def.requiredLevel}. You are level ${player.level | 0}.` };
  }
  const cap = gemLevelCap(player?.level);
  if (gemLevelOf(gemItem) > cap) {
    return { ok: false, error: `${def.name} is gem level ${gemLevelOf(gemItem)}. Your level can hold up to gem level ${cap}.` };
  }
  if (def.kind === "skill" && hostStyle && !(def.allowedWeapons || []).includes(hostStyle)) {
    return {
      ok: false,
      error: `${def.name} does not fit ${stylePhrase(hostStyle)}. It needs ${weaponList(def)}. Armour can hold it until you swap weapons.`,
    };
  }
  if (def.kind === "support") {
    const others = groupGems(hostItem, socketIndex).filter((gem) => gem.uid !== gemItem.uid);
    const same = others.some((gem) => defFor(gem)?.id === def.id);
    if (same) return { ok: false, error: `${def.name} is already linked to that skill.` };
    const skills = others.map(defFor).filter((row) => row?.kind === "skill");
    if (skills.length && !skills.some((skill) => supportFits(skill, def).ok)) {
      return supportFits(skills[0], def);
    }
  }
  return { ok: true };
}

function qualityFactor(def, item, stat) {
  const info = def?.qualityInfo;
  if (!info || info.stat !== stat) return 0;
  return info.per * gemQualityOf(item);
}

function supportPower(def, item) {
  const per = Number(def?.perLevel) || 0;
  return 1 + (gemLevelOf(item) - 1) * per;
}

export function combineSupports(skillDef, skillItem, supportGems) {
  const mods = {
    damageMore: 1,
    extraProjectiles: 0,
    pierce: 0,
    chains: 0,
    fork: 0,
    areaMore: 1,
    fireMore: 0,
    coldMore: 0,
    lightningMore: 0,
    burnChance: 0,
    slowChance: 0,
    slowAmount: 0,
    shockChance: 0,
    shockAmount: 0,
    poisonPct: 0,
    bleedPct: 0,
    lifeCostPct: 0,
    executeBelow: 0,
    executeMore: 0,
    minionDamageMore: 1,
    minionLifeMore: 1,
    extraMinions: 0,
    minionLess: 0,
    minionExplode: 0,
    cooldownMore: 0,
    buffMore: 0,
    durationMore: 0,
    curseSpread: 0,
    projectileSpeedMore: 0,
  };
  let manaMul = 1;
  const applied = [];
  const notices = [];
  const seen = new Set();
  for (const gem of supportGems || []) {
    const def = defFor(gem);
    if (!def || def.kind !== "support") continue;
    if (seen.has(def.id)) {
      notices.push(`${def.name} is linked twice. Only one copy helps.`);
      continue;
    }
    const fit = supportFits(skillDef, def);
    if (!fit.ok) {
      notices.push(fit.error);
      continue;
    }
    seen.add(def.id);
    const power = supportPower(def, gem) * (1 + qualityFactor(def, gem, "damage") + qualityFactor(def, gem, "ailment"));
    const fx = def.effects || {};
    manaMul *= def.manaMultiplier || 1;
    if (fx.extraProjectiles) mods.extraProjectiles += fx.extraProjectiles;
    if (fx.pierce) mods.pierce += fx.pierce;
    if (fx.chains) mods.chains += fx.chains;
    if (fx.fork) mods.fork += fx.fork;
    if (fx.areaMore) mods.areaMore *= 1 + fx.areaMore * (fx.areaMore > 0 ? power : 1);
    if (fx.damageMore) mods.damageMore *= 1 + fx.damageMore * (fx.damageMore > 0 ? power : 1);
    if (fx.fireMore) mods.fireMore += fx.fireMore * power;
    if (fx.coldMore) mods.coldMore += fx.coldMore * power;
    if (fx.lightningMore) mods.lightningMore += fx.lightningMore * power;
    if (fx.burnChance) mods.burnChance = Math.max(mods.burnChance, Math.min(0.85, fx.burnChance * power));
    if (fx.slowChance) mods.slowChance = Math.max(mods.slowChance, Math.min(0.85, fx.slowChance));
    if (fx.slowAmount) mods.slowAmount = Math.max(mods.slowAmount, fx.slowAmount);
    if (fx.shockChance) mods.shockChance = Math.max(mods.shockChance, Math.min(0.85, fx.shockChance));
    if (fx.shockAmount) mods.shockAmount = Math.max(mods.shockAmount, fx.shockAmount * power);
    if (fx.poisonPct) mods.poisonPct += fx.poisonPct * power;
    if (fx.bleedPct) mods.bleedPct += fx.bleedPct * power;
    if (fx.lifeCostPct) mods.lifeCostPct = Math.max(mods.lifeCostPct, fx.lifeCostPct);
    if (fx.executeMore) {
      mods.executeBelow = Math.max(mods.executeBelow, fx.executeBelow || 0.2);
      mods.executeMore += fx.executeMore * power;
    }
    if (fx.minionDamageMore) mods.minionDamageMore *= 1 + fx.minionDamageMore * power;
    if (fx.minionLifeMore) mods.minionLifeMore *= 1 + fx.minionLifeMore * power;
    if (fx.extraMinions) mods.extraMinions += fx.extraMinions;
    if (fx.minionLess) mods.minionLess = Math.max(mods.minionLess, fx.minionLess);
    if (fx.minionExplode) mods.minionExplode = Math.max(mods.minionExplode, fx.minionExplode);
    if (fx.cooldownMore) mods.cooldownMore += fx.cooldownMore;
    if (fx.buffMore) mods.buffMore += fx.buffMore * power;
    if (fx.durationMore) mods.durationMore += fx.durationMore * power;
    if (fx.curseSpread) mods.curseSpread = 1;
    if (fx.projectileSpeedMore) mods.projectileSpeedMore += fx.projectileSpeedMore;
    const qSpeed = qualityFactor(def, gem, "speed");
    if (qSpeed) mods.projectileSpeedMore += qSpeed;
    const qArea = qualityFactor(def, gem, "area");
    if (qArea) mods.areaMore *= 1 + qArea;
    applied.push({ id: def.id, name: def.name, manaMultiplier: def.manaMultiplier, color: def.color });
  }
  return { mods, manaMul, applied, notices };
}

export function previewMana(skillId, supportIds) {
  const skill = catalog().byId.get(skillId);
  if (!skill) return 0;
  const supports = (supportIds || []).map((id) => ({ gemId: id, gemLevel: 1, quality: 0, type: "gem" }));
  const combined = combineSupports(skill, { gemLevel: 1, quality: 0 }, supports);
  const base = (skill.mana || 0) * (1 + 0);
  return Math.max(0, Math.round(base * combined.manaMul));
}

function shapeOf(def, item, mods) {
  const shape = { ...(def.shape || { kind: "melee" }) };
  const area = mods.areaMore * (1 + qualityFactor(def, item, "area"));
  if (shape.radius) shape.radius = Math.max(8, shape.radius * area);
  if (shape.splash) shape.splash = Math.max(8, shape.splash * area);
  if (shape.range && shape.kind === "melee") shape.range = Math.max(20, shape.range * Math.sqrt(area));
  shape.count = (shape.count || 1) + (mods.extraProjectiles || 0);
  shape.pierce = (shape.pierce || 0) + (mods.pierce || 0);
  shape.chains = (shape.chains || 0) + (mods.chains || 0);
  shape.fork = (shape.fork || 0) + (mods.fork || 0);
  const speed = 1 + (mods.projectileSpeedMore || 0) + qualityFactor(def, item, "speed");
  if (shape.speed) shape.speed = shape.speed * speed;
  return shape;
}

export function describeSkill(player, gem, weapon, clock) {
  const def = defFor(gem);
  if (!def || def.kind !== "skill") return null;
  const spot = gem?.uid ? findSocketed(player, gem.uid) : null;
  const linked = spot ? getLinkedGems(spot.host, spot.index).filter((other) => other && other.uid !== gem.uid) : [];
  const combined = combineSupports(def, gem, linked);
  const per = def.perLevel?.mana || 0;
  const mana = Math.max(0, Math.round((def.mana || 0) * (1 + (gemLevelOf(gem) - 1) * per) * combined.manaMul));
  let cooldown = (def.cooldown || 0.4) * Math.max(0.45, 1 + combined.mods.cooldownMore);
  cooldown *= Math.max(0.7, 1 - qualityFactor(def, gem, "cooldown"));
  const style = weapon?.style || null;
  const skillPlay = skillPlayback(def.id, style, player?.classId, cooldown);
  cooldown = skillPlay.cooldown;
  const attackRate = skillPlay.rate;
  const attackAnim = skillPlay.duration;
  let usable = true;
  let reason = "";
  if (!spot) {
    usable = false;
    reason = "Socket it in gear you are wearing.";
  } else if (!style) {
    usable = false;
    reason = "Hold a weapon first.";
  } else if (!(def.allowedWeapons || []).includes(style)) {
    usable = false;
    reason = `${def.name} needs ${weaponList(def)}. You are holding ${stylePhrase(style)}.`;
  }
  const readyAt = player?.skillReady?.[gem.uid] || 0;
  const readyIn = Math.max(0, readyAt - (clock || 0));
  if (usable && readyIn > 0.05) reason = `Not ready (${readyIn.toFixed(1)}s).`;
  const levelScale = 1 + (gemLevelOf(gem) - 1) * (def.perLevel?.damage || 0.08);
  const qualityScale = 1 + qualityFactor(def, gem, "damage");
  return {
    gem,
    def,
    mana,
    cooldown,
    attackRate,
    attackAnim,
    mods: combined.mods,
    applied: combined.applied,
    notices: combined.notices,
    shape: shapeOf(def, gem, combined.mods),
    damageMul: levelScale * qualityScale * combined.mods.damageMore * (1 + combined.mods.fireMore + combined.mods.coldMore + combined.mods.lightningMore),
    usable,
    reason,
    readyIn,
    durationScale: (1 + combined.mods.durationMore) * (1 + qualityFactor(def, gem, "duration")) * (1 + combined.mods.buffMore),
  };
}

// Slots 0–3 are Q, R, T, and G. Slot 4 is the right mouse button.
// Older saves stored four entries. The fifth stays empty until the player binds it.
export const SKILL_KEYS = ["Q", "R", "T", "G", "RMB"];

export function buildSkillBar(player, weapon, clock) {
  const saved = normalizeSkillBar(player?.skillBar);
  const manaHave = Number(player?.mana) || 0;
  return saved.map((uid, index) => {
    const empty = {
      slot: index,
      key: SKILL_KEYS[index],
      gemId: null,
      name: null,
      icon: null,
      tags: [],
      manaCost: 0,
      cooldownMs: 0,
      cooldownRemainingMs: 0,
      gemLevel: 0,
      supports: [],
      usable: false,
      reason: null,
    };
    if (!uid) return empty;
    const spot = findSocketed(player, uid);
    const def = spot ? defFor(spot.gem) : null;
    if (!spot || !def || def.kind !== "skill") return { ...empty, reason: "weapon" };
    const view = describeSkill(player, spot.gem, weapon, clock);
    const manaCost = view?.mana || 0;
    const cooldownMs = Math.max(0, Math.round((view?.cooldown || 0) * 1000));
    const cooldownRemainingMs = Math.max(0, Math.round((view?.readyIn || 0) * 1000));
    let reason = null;
    if (!view?.usable) reason = "weapon";
    else if (cooldownRemainingMs > 50) reason = "cooldown";
    else if (manaCost > manaHave) reason = "mana";
    return {
      slot: index,
      key: SKILL_KEYS[index],
      gemId: def.id,
      name: def.name,
      icon: `gems/${def.id}`,
      tags: def.tags || [],
      manaCost,
      cooldownMs,
      cooldownRemainingMs,
      gemLevel: gemLevelOf(spot.gem),
      supports: (view?.applied || []).map((row) => ({ gemId: row.id, name: row.name })),
      usable: reason == null,
      reason,
    };
  });
}

export function prepareCast(player, slotIndex, weapon, clock) {
  const bar = normalizeSkillBar(player?.skillBar);
  const uid = bar[slotIndex];
  if (!uid) return { ok: false, error: "That skill slot is empty. Socket a skill, then put it on Q, R, T, G, or the right mouse button." };
  const spot = findSocketed(player, uid);
  if (!spot) return { ok: false, error: "That gem is not socketed in gear you are wearing." };
  const view = describeSkill(player, spot.gem, weapon, clock);
  if (!view) return { ok: false, error: "Support gems do not cast. Link one to a skill." };
  if (!view.usable) return { ok: false, error: view.reason };
  if (view.readyIn > 0.05) return { ok: false, error: `${view.def.name} is not ready.` };
  const lifeCost = view.mods.lifeCostPct > 0 ? Math.max(1, Math.round((player.maxHp || 1) * view.mods.lifeCostPct)) : 0;
  return {
    ok: true,
    ...view,
    lifeCost,
    lifeError: lifeCost ? `Blood Price wants ${lifeCost} life, and you are too hurt.` : "",
    color: view.def.color || "#e6dcc4",
    fx: view.shape.fx || view.shape.kind || "swing",
    name: view.def.name,
  };
}

export function normalizeSkillBar(bar) {
  const out = SKILL_KEYS.map(() => null);
  if (!Array.isArray(bar)) return out;
  for (let i = 0; i < SKILL_KEYS.length; i++) out[i] = bar[i] ? String(bar[i]).slice(0, 24) : null;
  return out;
}

export function setSkillSlot(player, slot, gemItemId) {
  const index = Number(slot);
  if (!Number.isInteger(index) || index < 0 || index >= SKILL_KEYS.length) {
    return { ok: false, error: "The skill bar has five slots: Q, R, T, G, and the right mouse button." };
  }
  const bar = normalizeSkillBar(player?.skillBar);
  if (!gemItemId) {
    bar[index] = null;
    player.skillBar = bar;
    return { ok: true, skillBar: bar };
  }
  const id = String(gemItemId).slice(0, 24);
  const spot = findSocketed(player, id);
  if (!spot) return { ok: false, error: "Socket that gem in gear you are wearing, then put it on the bar." };
  const def = defFor(spot.gem);
  if (!def || def.kind !== "skill") return { ok: false, error: "Support gems do not go on the bar. Link one to a skill gem." };
  for (let i = 0; i < SKILL_KEYS.length; i++) if (bar[i] === id) bar[i] = null;
  bar[index] = id;
  player.skillBar = bar;
  return { ok: true, skillBar: bar };
}

// Put a worn skill gem on the first empty key. Supports and pack gems stay off the bar.
export function offerSkillKey(player, gem) {
  const def = defFor(gem);
  if (!gem?.uid || !def || def.kind !== "skill") return { bound: false, reason: "not-skill" };
  const id = String(gem.uid).slice(0, 24);
  if (!findSocketed(player, id)) return { bound: false, reason: "not-worn" };
  const bar = normalizeSkillBar(player?.skillBar);
  if (bar.includes(id)) return { bound: false, reason: "already", name: def.name };
  const slot = bar.findIndex((uid) => !uid);
  if (slot < 0) return { bound: false, reason: "full", name: def.name };
  bar[slot] = id;
  player.skillBar = bar;
  return { bound: true, slot, key: SKILL_KEYS[slot], name: def.name };
}

function findGemItem(player, gemUid) {
  if (!gemUid) return null;
  const worn = findSocketed(player, gemUid);
  if (worn) return worn.gem;
  const piles = [...(player?.inventory || []), ...Object.values(player?.equipment || {})];
  for (const item of piles) {
    if (!item) continue;
    if (item.uid === gemUid) return item;
    for (const sock of item.sockets || []) {
      if (sock?.gem?.uid === gemUid) return sock.gem;
    }
  }
  return null;
}

// Drop keys whose gems are no longer socketed in gear the player is wearing.
export function clearUnwornSkills(player) {
  const bar = normalizeSkillBar(player?.skillBar);
  const names = [];
  let changed = false;
  for (let i = 0; i < SKILL_KEYS.length; i++) {
    const uid = bar[i];
    if (!uid || findSocketed(player, uid)) continue;
    const def = defFor(findGemItem(player, uid));
    if (def?.name) names.push(def.name);
    bar[i] = null;
    changed = true;
  }
  if (changed) player.skillBar = bar;
  return names;
}

function currentGemMana(gem, player, weapon, clock) {
  const def = defFor(gem);
  if (!def) return 0;
  if (def.kind !== "skill") return 0;
  const view = describeSkill(player, gem, weapon, clock);
  if (view) return view.mana || 0;
  const per = def.perLevel?.mana || 0;
  return Math.max(0, Math.round((def.mana || 0) * (1 + (gemLevelOf(gem) - 1) * per)));
}

export function chargedGemMana(gem, player, weapon, clock) {
  return currentGemMana(gem, player, weapon, clock);
}

function publicGem(gem, player = null, weapon = null, clock = 0) {
  const def = defFor(gem);
  if (!gem || !def) return null;
  return {
    uid: gem.uid,
    gemId: def.id,
    name: gem.name || def.name,
    kind: def.kind,
    level: gemLevelOf(gem),
    quality: gemQualityOf(gem),
    tags: def.tags,
    mana: currentGemMana(gem, player, weapon, clock),
    cooldown: def.cooldown || 0,
    description: def.description || "",
    downside: def.downside || "",
    color: def.color || "#e6dcc4",
    qualityText: def.qualityInfo?.text || "",
    allowedWeapons: def.allowedWeapons || [],
    requiredLevel: def.requiredLevel || 1,
    price: gem.price,
  };
}

export function buildGemBoard(player, weapon, clock) {
  const bar = normalizeSkillBar(player?.skillBar);
  const skills = bar.map((uid, index) => {
    if (!uid) return { slot: index + 1, gemUid: null, name: "Empty", usable: false, reason: "Empty slot.", mana: 0, cooldown: 0, readyIn: 0, supports: [], color: "#6a6258", tags: [], description: "Click the skill slot and choose a socketed skill." };
    const spot = findSocketed(player, uid);
    const view = spot ? describeSkill(player, spot.gem, weapon, clock) : null;
    const def = spot ? defFor(spot.gem) : defFor({ gemId: uid });
    return {
      slot: index + 1,
      gemUid: uid,
      gemId: def?.id || "",
      name: def?.name || "Missing gem",
      usable: !!view?.usable && !(view.readyIn > 0.05),
      reason: view?.reason || "That gem is not socketed in gear you are wearing.",
      mana: view?.mana || def?.mana || 0,
      cooldown: view?.cooldown || def?.cooldown || 0,
      readyIn: view?.readyIn || 0,
      level: spot ? gemLevelOf(spot.gem) : 1,
      quality: spot ? gemQualityOf(spot.gem) : 0,
      tags: def?.tags || [],
      description: def?.description || "",
      qualityText: def?.qualityInfo?.text || "",
      color: def?.color || "#e6dcc4",
      supports: (view?.applied || []).map((row) => ({ name: row.name, on: true, manaMultiplier: row.manaMultiplier })),
      skipped: view?.notices || [],
    };
  });
  const socketed = eachSocketed(player).map((spot) => ({
    ...publicGem(spot.gem, player, weapon, clock),
    hostUid: spot.host.uid,
    hostName: spot.host.name || spot.slot,
    slot: spot.slot,
    socketIndex: spot.index,
  })).filter(Boolean);
  const hosts = [];
  for (const slot of WORN) {
    const item = player?.equipment?.[slot];
    if (!item?.sockets?.length) continue;
    hosts.push({
      slot,
      uid: item.uid,
      name: item.name || slot,
      links: item.links || [],
      sockets: item.sockets.map((sock, index) => ({
        index,
        gem: sock?.gem ? publicGem(sock.gem, player, weapon, clock) : null,
      })),
    });
  }
  const pack = (player?.inventory || []).filter((item) => item?.type === "gem" || item?.gemId).map((gem) => publicGem(gem, player, weapon, clock)).filter(Boolean);
  return { skills, socketed, hosts, pack };
}

export function gemXpToNext(level) {
  const lv = Math.max(1, level | 0);
  return 40 * lv * lv;
}

export function grantSocketedXp(player, amount) {
  const notes = [];
  const cap = gemLevelCap(player?.level);
  const gain = amount > 0;
  for (const spot of eachSocketed(player)) {
    const gem = spot.gem;
    const def = defFor(gem);
    if (!def) continue;
    if (gain) {
      const share = def.kind === "support" ? 0.15 : 0.25;
      gem.gemXp = (gem.gemXp | 0) + Math.max(1, Math.round(amount * share));
    }
    let level = gemLevelOf(gem);
    let xp = gem.gemXp | 0;
    while (level < 20 && level < cap && xp >= gemXpToNext(level)) {
      xp -= gemXpToNext(level);
      level += 1;
      notes.push(`${gem.name || def.name} reached gem level ${level}.`);
    }
    gem.gemLevel = level;
    gem.gemXp = xp;
  }
  return notes;
}

export function rollSupportDrop(enemy, rng) {
  const chance = enemy?.miniBoss ? 0.4 : enemy?.rarity === "rare" ? 0.18 : enemy?.rarity === "magic" ? 0.08 : 0.04;
  if (!rng || rng() >= chance) return null;
  const level = enemy?.level || 1;
  let pool = catalog().supports.filter((row) => row.requiredLevel <= Math.max(1, level));
  if (!pool.length) pool = catalog().supports.filter((row) => row.requiredLevel <= 1);
  if (!pool.length) return null;
  const total = pool.reduce((sum, row) => sum + (row.dropWeight || 1), 0) || 1;
  let roll = rng() * total;
  let picked = pool[pool.length - 1];
  for (const row of pool) {
    roll -= row.dropWeight || 1;
    if (roll < 0) {
      picked = row;
      break;
    }
  }
  return createGemItem(picked.id);
}

export function ensureFirstLink(item) {
  if (!item?.sockets || item.sockets.length < 2) return false;
  if ((item.links || []).some((group) => Array.isArray(group) && group.length >= 2)) return false;
  item.links = [[0, 1]];
  return true;
}

export function auraOnHit(player, clock) {
  const aura = player?.gemAura;
  if (!aura || !(aura.until > clock)) return null;
  return aura;
}

export function guardHit(player, damage, clock, source) {
  let amount = damage;
  if (player?.tumbleUntil > clock) return { damage: 0, turned: true, text: "The roll carries you clear." };
  const aura = player?.gemAura;
  if (aura?.riposte > 0 && aura.until > clock) {
    aura.riposte = 0;
    player.riposteSwing = true;
    return { damage: 0, turned: true, text: "You turn the blow aside." };
  }
  if (aura?.reduction > 0 && aura.until > clock) amount *= Math.max(0.2, 1 - aura.reduction);
  if (source && player?.dreadUntil > clock) {
    const dist = Math.hypot((source.x || 0) - player.x, (source.y || 0) - player.y);
    if (dist <= (player.dreadRadius || 110)) amount *= Math.max(0.5, 1 - (player.dreadLess || 0));
  }
  return { damage: amount, turned: false, text: "" };
}

export function takeSwingBonus(player) {
  if (!player?.riposteSwing) return 1;
  player.riposteSwing = false;
  return 1.5;
}

export function validateGems() {
  const errors = [];
  const { skills, supports, byId } = catalog();
  if (!skills.length) errors.push("data/gems.json needs the skill gems.");
  if (!supports.length) errors.push("data/supports.json needs the support gems.");
  const seen = new Set();
  for (const row of [...skills, ...supports]) {
    if (!row.id || !row.name) errors.push("A gem is missing an id or a name.");
    if (seen.has(row.id)) errors.push(`Two gems share the id "${row.id}".`);
    seen.add(row.id);
    if (!Number.isFinite(row.price) || row.price < 1) errors.push(`${row.id || "A gem"} needs a gold price.`);
    if (!Number.isFinite(row.requiredLevel)) errors.push(`${row.id || "A gem"} needs requiredLevel.`);
    if (row.kind === "support" && !(row.manaMultiplier >= 1 && row.manaMultiplier <= 1.5)) {
      errors.push(`${row.id} mana multiplier should sit between 1 and 1.5.`);
    }
  }
  for (const id of [...ACT1, ...TIER1]) if (!byId.get(id)) errors.push(`Missing Act 1 skill gem "${id}".`);
  for (const id of GALLOWS) if (!byId.get(id)) errors.push(`Missing support gem "${id}".`);
  const pool = maxManaFor(1);
  for (const id of TIER1) {
    const skill = byId.get(id);
    if (!skill) continue;
    const fitting = GALLOWS.map((sid) => byId.get(sid)).filter((sup) => sup && supportFits(skill, sup).ok);
    let worst = previewMana(id, fitting.slice(0, 1).map((sup) => sup.id));
    for (let i = 0; i < fitting.length; i++) {
      for (let j = i + 1; j < fitting.length; j++) {
        worst = Math.max(worst, previewMana(id, [fitting[i].id, fitting[j].id]));
      }
    }
    if (fitting.length >= 2 && worst > 0 && pool / worst < 4) {
      errors.push(`${id} with two early supports costs ${worst} mana. A full level-1 pool of ${pool} should pay for 4 casts.`);
    }
  }
  return errors;
}
