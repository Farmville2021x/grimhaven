// Equipment slots, the 12 by 5 pack grid, and the stats worn gear adds.
// The browser does not decide whether something fits. This file does.

import { dropVisualFields, itemVisual } from "../shared/uniques.js";
import { isGem, rollSockets } from "./sockets.js";

export { dropVisualFields, itemVisual };

export const SLOT_IDS = [
  "mainHand",
  "offHand",
  "helmet",
  "body",
  "gloves",
  "boots",
  "belt",
  "amulet",
  "ring1",
  "ring2",
  "flask1",
  "flask2",
  "flask3",
  "flask4",
  "flask5",
];

export const GRID_W = 12;
export const GRID_H = 5;

const APPLIED = new Set([
  "damagePct",
  "addedDamage",
  "maxLife",
  "armour",
  "evasion",
  "bulwark",
  "defencePct",
  "minionDamagePct",
  "minionLifePct",
  "spellDamagePct",
  "projectileDamagePct",
  "meleeDamagePct",
  "attackSpeedPct",
  "castSpeedPct",
  "moveSpeedPct",
  "lifeRegen",
  "projectileSpeedPct",
  "weaponRange",
  "maxSkeletons",
]);

export function emptyEquipment() {
  return Object.fromEntries(SLOT_IDS.map((id) => [id, null]));
}

export function footprint(def) {
  if (def?.w > 0 && def?.h > 0) return { w: def.w | 0, h: def.h | 0 };
  if (def?.slot === "body") return { w: 2, h: 3 };
  if (def?.slot === "helmet") return { w: 2, h: 2 };
  if (def?.equip === "weapon" && (def.hands || 1) >= 2) return { w: 2, h: 3 };
  if (def?.equip === "weapon") return { w: 1, h: 3 };
  return { w: 1, h: 1 };
}

export function canFitSlot(def, slot) {
  if (!def || !SLOT_IDS.includes(slot)) return false;
  if (slot === "mainHand") return def.equip === "weapon" || def.slot === "mainHand";
  if (slot === "offHand") return def.slot === "offHand";
  if (slot === "ring1" || slot === "ring2") return def.slot === "ring";
  if (slot.startsWith("flask")) return def.slot === "flask";
  return def.slot === slot;
}

export function defaultSlot(def, equipment) {
  if (!def) return null;
  if (def.equip === "weapon" || def.slot === "mainHand") return "mainHand";
  if (def.slot === "offHand") return "offHand";
  if (def.slot === "ring") {
    if (equipment && !equipment.ring1) return "ring1";
    return "ring2";
  }
  if (def.slot === "flask") {
    for (let i = 1; i <= 5; i++) {
      if (equipment && !equipment[`flask${i}`]) return `flask${i}`;
    }
    return "flask1";
  }
  return SLOT_IDS.includes(def.slot) ? def.slot : null;
}

export function createInstance(def, opts = {}) {
  const size = footprint(def);
  const rolls = Array.isArray(opts.rolls) && opts.rolls.length ? opts.rolls : null;
  const affixes =
    Array.isArray(opts.affixes) && opts.affixes.length ? opts.affixes : affixesFromRolls(rolls);
  const item = {
    uid: String(opts.uid || "").slice(0, 24),
    baseId: def.id,
    itemId: def.id,
    name: opts.name || def.name,
    rarity: opts.rarity || def.rarity || "common",
    itemLevel: opts.itemLevel || def.itemLevel || 1,
    w: size.w,
    h: size.h,
    qty: def.stackable ? Math.max(1, opts.qty || 1) : 1,
    affixes,
    hands: def.hands || 1,
    sockets: [],
    links: [],
  };
  if (def.type) item.type = def.type;
  if (def.slot === "flask" && def.maxCharges) {
    item.flask = def.flask || "life";
    item.maxCharges = def.maxCharges | 0;
    item.useCost = def.useCost | 0;
    item.chargesOnKill = def.chargesOnKill | 0;
    item.cooldown = Number(def.cooldown) || 2;
    item.duration = Number(def.duration) || 3.5;
    item.flaskLife = Number(def.life) || 0;
    item.flaskMana = Number(def.mana) || 0;
    item.charges = opts.charges != null ? Math.max(0, Math.min(item.maxCharges, opts.charges | 0)) : item.maxCharges;
  }
  if (rolls) item.rolls = rolls.map((roll) => ({ ...roll }));
  const visual = itemVisual(def);
  if (visual) item.visual = visual;
  if (Array.isArray(opts.sockets)) {
    item.sockets = opts.sockets;
    item.links = Array.isArray(opts.links) ? opts.links : [];
  } else {
    const rolled = rollSockets(def, item.itemLevel, opts.rng || Math.random, { maxLink: opts.maxLink || 0 });
    item.sockets = rolled.sockets;
    item.links = rolled.links;
  }
  return item;
}

export function normalizeItem(item, def) {
  if (!item || !def) return item;
  const size = footprint(def);
  item.baseId = item.baseId || def.id;
  item.itemId = item.itemId || def.id;
  item.name = item.name || def.name;
  item.rarity = item.rarity || def.rarity || "common";
  item.itemLevel = item.itemLevel || def.itemLevel || 1;
  item.w = item.w || size.w;
  item.h = item.h || size.h;
  item.hands = item.hands || def.hands || 1;
  item.qty = item.qty || 1;
  if (!Array.isArray(item.affixes) || (!item.affixes.length && item.rolls?.length)) {
    item.affixes = affixesFromRolls(item.rolls);
  }
  const visual = itemVisual(def);
  if (visual) item.visual = visual;
  else delete item.visual;
  if (!Array.isArray(item.sockets)) {
    const rolled = rollSockets(def, item.itemLevel, Math.random, {});
    item.sockets = rolled.sockets;
    item.links = rolled.links;
  } else if (!Array.isArray(item.links)) {
    item.links = [];
  }
  return item;
}

export function socketGem(player, gemUid, itemUid, socketIndex, itemsById) {
  if (!player) return { ok: false, error: "You cannot do that right now." };
  const gemIndex = (player.inventory || []).findIndex((entry) => entry && entry.uid === gemUid);
  if (gemIndex < 0) return { ok: false, error: "That gem is not in your pack." };
  const gem = player.inventory[gemIndex];
  if (!isGem(gem, itemsById)) return { ok: false, error: "Only a gem can go in a socket." };
  const host = locateItem(player, itemUid);
  if (!host || host.item.uid === gem.uid) return { ok: false, error: "That item is not yours." };
  const sockets = host.item.sockets || [];
  const index = socketIndex | 0;
  if (index < 0 || index >= sockets.length) return { ok: false, error: "That socket is not there." };
  if (sockets[index].gem) return { ok: false, error: "That socket is already full." };
  player.inventory.splice(gemIndex, 1);
  delete gem.x;
  delete gem.y;
  sockets[index].gem = gem;
  return { ok: true, gem };
}

export function unsocketGem(player, itemUid, socketIndex, x, y) {
  if (!player) return { ok: false, error: "You cannot do that right now." };
  const host = locateItem(player, itemUid);
  if (!host) return { ok: false, error: "That item is not yours." };
  const index = socketIndex | 0;
  const sock = host.item.sockets?.[index];
  if (!sock?.gem) return { ok: false, error: "That socket is empty." };
  if (x == null || y == null) return { ok: false, error: "Pick a spot in your pack." };
  const gem = sock.gem;
  gem.w = gem.w || 1;
  gem.h = gem.h || 1;
  const nx = x | 0;
  const ny = y | 0;
  if (!Array.isArray(player.inventory)) player.inventory = [];
  if (!fitsAt(player.inventory, gem, nx, ny)) return { ok: false, error: "That pack space is taken." };
  gem.x = nx;
  gem.y = ny;
  sock.gem = null;
  player.inventory.push(gem);
  return { ok: true, gem };
}

export function locateItem(player, uid) {
  if (!player || !uid) return null;
  const index = (player.inventory || []).findIndex((entry) => entry && entry.uid === uid);
  if (index >= 0) return { where: "inventory", index, item: player.inventory[index] };
  for (const slot of SLOT_IDS) {
    const item = player.equipment?.[slot];
    if (item?.uid === uid) return { where: "equipment", slot, item };
  }
  return null;
}

export function fitsAt(inventory, item, x, y, ignoreUid) {
  const w = item?.w || 1;
  const h = item?.h || 1;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (x < 0 || y < 0 || x + w > GRID_W || y + h > GRID_H) return false;
  const cells = occupied(inventory, ignoreUid || item?.uid);
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (cells.has(`${xx},${yy}`)) return false;
    }
  }
  return true;
}

export function findSpot(inventory, item, ignoreUid) {
  const w = item?.w || 1;
  const h = item?.h || 1;
  for (let y = 0; y <= GRID_H - h; y++) {
    for (let x = 0; x <= GRID_W - w; x++) {
      if (fitsAt(inventory, item, x, y, ignoreUid)) return { x, y };
    }
  }
  return null;
}

export function addItem(player, def, opts = {}) {
  if (!player || !def) return false;
  if (!Array.isArray(player.inventory)) player.inventory = [];
  const amount = Math.max(1, opts.qty || 1);
  if (def.stackable && !opts.rolls?.length && !opts.affixes?.length) {
    const stack = player.inventory.find(
      (item) => (item.itemId === def.id || item.baseId === def.id) && !(item.affixes || []).length && !(item.rolls || []).length,
    );
    if (stack) {
      stack.qty = Math.min(9999, (stack.qty || 1) + amount);
      return stack;
    }
  }
  const item = createInstance(def, { ...opts, qty: def.stackable ? amount : 1 });
  if (!item.uid) return false;
  return placeInstance(player, item, opts.x, opts.y) ? item : false;
}

export function placeInstance(player, item, x, y) {
  if (!player || !item) return false;
  if (!Array.isArray(player.inventory)) player.inventory = [];
  const preferredX = x == null ? null : x | 0;
  const preferredY = y == null ? null : y | 0;
  const spot =
    preferredX != null && preferredY != null && fitsAt(player.inventory, item, preferredX, preferredY)
      ? { x: preferredX, y: preferredY }
      : preferredX != null && preferredY != null
        ? null
        : findSpot(player.inventory, item);
  if (!spot) return false;
  item.x = spot.x;
  item.y = spot.y;
  player.inventory.push(item);
  return true;
}

export function hasItemId(player, itemId) {
  if (!player || !itemId) return false;
  if ((player.inventory || []).some((item) => item && (item.itemId === itemId || item.baseId === itemId))) return true;
  return Object.values(player.equipment || {}).some((item) => item && (item.itemId === itemId || item.baseId === itemId));
}

export function equipFromInventory(player, uid, slotId, itemsById) {
  if (!player) return { ok: false, error: "You cannot do that right now." };
  const index = (player.inventory || []).findIndex((item) => item && item.uid === uid);
  if (index < 0) return { ok: false, error: "That item is not in your pack." };
  const item = player.inventory[index];
  const def = itemsById[item.itemId || item.baseId];
  if (!def) return { ok: false, error: "That item cannot be equipped." };
  normalizeItem(item, def);
  const slot = slotId || defaultSlot(def, player.equipment);
  if (!canFitSlot(def, slot)) return { ok: false, error: "That does not fit in that slot." };
  if (!player.equipment) player.equipment = emptyEquipment();
  if (slot === "offHand" && handsOf(player.equipment.mainHand, itemsById) >= 2) {
    return { ok: false, error: "Your weapon needs both hands." };
  }
  if (slot === "mainHand" && (def.hands || 1) >= 2 && player.equipment.offHand) {
    return { ok: false, error: "That weapon needs both hands. Take off your off-hand first." };
  }
  const previous = player.equipment[slot];
  player.inventory.splice(index, 1);
  if (previous) {
    const spot = findSpot(player.inventory, previous);
    if (!spot) {
      player.inventory.splice(index, 0, item);
      return { ok: false, error: "Your pack has no room for what you are wearing." };
    }
    previous.x = spot.x;
    previous.y = spot.y;
    player.inventory.push(previous);
  }
  delete item.x;
  delete item.y;
  player.equipment[slot] = item;
  return { ok: true, slot, item };
}

export function unequipTo(player, slotId, x, y) {
  if (!player?.equipment || !SLOT_IDS.includes(slotId)) return { ok: false, error: "That is not an equipment slot." };
  const item = player.equipment[slotId];
  if (!item) return { ok: false, error: "Nothing is in that slot." };
  item.w = item.w || 1;
  item.h = item.h || 1;
  if (!Array.isArray(player.inventory)) player.inventory = [];
  if (x != null && y != null) {
    const nx = x | 0;
    const ny = y | 0;
    if (!fitsAt(player.inventory, item, nx, ny)) return { ok: false, error: "That pack space is taken." };
    item.x = nx;
    item.y = ny;
  } else {
    const spot = findSpot(player.inventory, item);
    if (!spot) return { ok: false, error: "Your pack is full." };
    item.x = spot.x;
    item.y = spot.y;
  }
  player.equipment[slotId] = null;
  player.inventory.push(item);
  return { ok: true, item };
}

export function moveInGrid(player, uid, x, y) {
  const item = (player?.inventory || []).find((entry) => entry && entry.uid === uid);
  if (!item) return { ok: false, error: "That item is not in your pack." };
  const nx = x | 0;
  const ny = y | 0;
  if (item.x === nx && item.y === ny) return { ok: true, item };
  if (fitsAt(player.inventory, item, nx, ny, item.uid)) {
    item.x = nx;
    item.y = ny;
    return { ok: true, item };
  }
  const swapped = swapInGrid(player, item, nx, ny);
  if (swapped.ok) return swapped;
  return { ok: false, error: "That spot does not fit." };
}

function occupantsAt(inventory, item, x, y, ignoreUid) {
  const w = item?.w || 1;
  const h = item?.h || 1;
  const hits = [];
  for (const other of inventory || []) {
    if (!other || other.uid === ignoreUid || other.uid === item?.uid) continue;
    const ow = other.w || 1;
    const oh = other.h || 1;
    if (x < other.x + ow && x + w > other.x && y < other.y + oh && y + h > other.y) hits.push(other);
  }
  return hits;
}

function overlapsItems(a, b) {
  const aw = a?.w || 1;
  const ah = a?.h || 1;
  const bw = b?.w || 1;
  const bh = b?.h || 1;
  return a.x < b.x + bw && a.x + aw > b.x && a.y < b.y + bh && a.y + ah > b.y;
}

function swapInGrid(player, item, nx, ny) {
  const hits = occupantsAt(player.inventory, item, nx, ny, item.uid);
  if (hits.length !== 1) return { ok: false };
  const other = hits[0];
  const ax = item.x;
  const ay = item.y;
  const bx = other.x;
  const by = other.y;
  const rest = (player.inventory || []).filter((entry) => entry && entry.uid !== item.uid && entry.uid !== other.uid);
  if (!fitsAt(rest, item, bx, by) || !fitsAt(rest, other, ax, ay)) return { ok: false };
  item.x = bx;
  item.y = by;
  other.x = ax;
  other.y = ay;
  if (overlapsItems(item, other)) {
    item.x = ax;
    item.y = ay;
    other.x = bx;
    other.y = by;
    return { ok: false };
  }
  return { ok: true, item, swapped: other };
}

export function summarizeGear(equipment, itemsById) {
  const total = blankGear();
  const weapon = equipment?.mainHand;
  const weaponDef = weapon ? itemsById[weapon.baseId || weapon.itemId] : null;
  const style = weaponDef?.style || null;
  for (const [slot, item] of Object.entries(equipment || {})) {
    if (!item) continue;
    const base = itemsById[item.baseId || item.itemId];
    if (!base) continue;
    const matches = !base.pairsWith || !style || base.pairsWith.includes(style);
    addPiece(total, base, item, slot === "offHand" && !matches);
  }
  return total;
}

export function applyGearToWeapon(weapon, gear) {
  if (!weapon || !gear) return weapon;
  let pct = gear.damagePct || 0;
  const style = weapon.style;
  if (style === "sword" || style === "dual") pct += gear.meleeDamagePct || 0;
  if (style === "bow") pct += gear.projectileDamagePct || 0;
  if (style === "magic") pct += (gear.spellDamagePct || 0) + (gear.projectileDamagePct || 0);
  if (style === "necro") pct += gear.spellDamagePct || 0;
  if (pct) weapon.damage = (weapon.damage || 1) * (1 + pct / 100);
  if (gear.addedDamage) weapon.damage = (weapon.damage || 0) + gear.addedDamage;
  const speed = style === "magic" || style === "necro" ? gear.castSpeedPct : gear.attackSpeedPct;
  if (speed) weapon.cooldown = (weapon.cooldown || 0.4) / (1 + speed / 100);
  if (gear.projectileSpeedPct && weapon.projectileSpeed) {
    weapon.projectileSpeed *= 1 + gear.projectileSpeedPct / 100;
  }
  if (gear.weaponRange) weapon.range = (weapon.range || 0) + gear.weaponRange;
  if (gear.minionLifePct && weapon.minionHp) weapon.minionHp *= 1 + gear.minionLifePct / 100;
  if (gear.minionDamagePct && weapon.minionDamage) weapon.minionDamage *= 1 + gear.minionDamagePct / 100;
  if (gear.maxSkeletons && weapon.maxMinions != null) weapon.maxMinions += gear.maxSkeletons;
  return weapon;
}

export function evasionChance(evasion) {
  if (!(evasion > 0)) return 0;
  return Math.min(0.5, evasion / (evasion + 600));
}

export function armourReduction(armour, hit) {
  if (!(armour > 0) || !(hit > 0)) return 0;
  return Math.min(0.75, armour / (armour + 10 * hit));
}

export function mitigateWithGear(player, amount, rng = Math.random) {
  const gear = player?.gear || {};
  const buff = player?.flaskBuff || {};
  const armour = (gear.armour || 0) + (buff.armour || 0);
  const evasion = (gear.evasion || 0) + (buff.evasion || 0);
  if (evasion > 0 && rng() < evasionChance(evasion)) {
    return { missed: true, damage: 0, absorbed: 0 };
  }
  let damage = amount;
  const taken = Math.min(0.4, Math.max(0, (buff.damageTakenPct || 0) / 100));
  if (taken > 0) damage = Math.max(1, Math.round(damage * (1 - taken)));
  const reduction = armourReduction(armour, damage);
  if (reduction > 0) damage = Math.max(1, Math.round(damage * (1 - reduction)));
  let absorbed = 0;
  if ((player.flaskShield || 0) > 0 && damage > 0) {
    const sip = Math.min(player.flaskShield, damage);
    player.flaskShield -= sip;
    damage -= sip;
    absorbed += sip;
  }
  if ((player.bulwark || 0) > 0 && damage > 0) {
    const sip = Math.min(player.bulwark, damage);
    player.bulwark -= sip;
    damage -= sip;
    absorbed += sip;
  }
  return { missed: false, damage, absorbed };
}

export function publicItem(item) {
  if (!item) return null;
  return {
    uid: item.uid,
    baseId: item.baseId || item.itemId,
    name: item.name || item.baseId || item.itemId,
    rarity: item.rarity || "common",
    itemLevel: item.itemLevel || 1,
    w: item.w || 1,
    h: item.h || 1,
    qty: item.qty || 1,
    hands: item.hands || 1,
    ...(item.type ? { type: item.type } : {}),
    affixes: (item.affixes || []).map((affix) => ({
      id: affix.id,
      kind: affix.kind || "prefix",
      stat: affix.stat || "",
      value: affix.value,
      text: affix.text || "",
      active: affix.active !== false,
    })),
    sockets: (item.sockets || []).map((sock) => ({ gem: sock?.gem ? publicItem(sock.gem) : null })),
    links: (item.links || []).map((group) => group.slice()),
    ...(item.rolls?.length ? { rolls: item.rolls } : {}),
    ...(item.maxCharges ? { charges: item.charges | 0, maxCharges: item.maxCharges | 0 } : {}),
    ...(item.visual ? { visual: item.visual } : {}),
    ...gemFields(item),
  };
}

export function inventoryView(list) {
  return (list || []).filter(Boolean).map((item) => ({
    item: publicItem(item),
    x: item.x | 0,
    y: item.y | 0,
    uid: item.uid,
    itemId: item.itemId || item.baseId,
    qty: item.qty || 1,
    ...(item.rolls?.length ? { rolls: item.rolls } : {}),
  }));
}

export function equipmentView(equipment) {
  const out = {};
  for (const id of SLOT_IDS) out[id] = equipment?.[id] ? publicItem(equipment[id]) : null;
  return out;
}

export function savedItem(item) {
  if (!item) return null;
  return {
    uid: item.uid,
    itemId: item.itemId || item.baseId,
    baseId: item.baseId || item.itemId,
    name: item.name,
    rarity: item.rarity,
    itemLevel: item.itemLevel || 1,
    w: item.w || 1,
    h: item.h || 1,
    qty: item.qty || 1,
    hands: item.hands || 1,
    ...(item.type ? { type: item.type } : {}),
    ...(item.x != null ? { x: item.x } : {}),
    ...(item.y != null ? { y: item.y } : {}),
    affixes: (item.affixes || []).map((affix) => ({ ...affix })),
    sockets: (item.sockets || []).map((sock) => ({ gem: sock?.gem ? savedItem(sock.gem) : null })),
    links: (item.links || []).map((group) => group.slice()),
    ...(item.rolls?.length ? { rolls: item.rolls.map((roll) => ({ ...roll })) } : {}),
    ...(item.maxCharges ? { charges: item.charges | 0, maxCharges: item.maxCharges | 0 } : {}),
    ...gemFields(item),
  };
}

function gemFields(item) {
  if (item?.type !== "gem" && !item?.gemId) return {};
  const price = Number(item.price);
  return {
    gemId: item.gemId || item.baseId || item.itemId || "",
    gemKind: item.gemKind === "support" ? "support" : "skill",
    requiredLevel: Number.isFinite(Number(item.requiredLevel)) ? Number(item.requiredLevel) : item.itemLevel || 1,
    quality: Math.max(0, Math.min(20, item.quality | 0)),
    gemLevel: Math.max(1, item.gemLevel | 0 || 1),
    gemXp: Math.max(0, item.gemXp | 0),
    ...(Number.isFinite(price) ? { price } : {}),
  };
}

export function affixesFromRolls(rolls) {
  if (!rolls?.length) return [];
  return rolls.map((roll) => ({
    id: roll.id,
    kind: "unique",
    stat: roll.applies || "",
    value: roll.value,
    text: roll.text || "",
    active: roll.active !== false && !!roll.applies,
    ...(roll.style ? { style: roll.style } : {}),
  }));
}

function handsOf(item, itemsById) {
  if (!item) return 1;
  if (item.hands) return item.hands;
  const def = itemsById[item.baseId || item.itemId];
  return def?.hands || 1;
}

function occupied(inventory, ignoreUid) {
  const cells = new Set();
  for (const item of inventory || []) {
    if (!item || item.uid === ignoreUid || item.x == null || item.y == null) continue;
    const w = item.w || 1;
    const h = item.h || 1;
    for (let y = item.y; y < item.y + h; y++) {
      for (let x = item.x; x < item.x + w; x++) cells.add(`${x},${y}`);
    }
  }
  return cells;
}

function blankGear() {
  return {
    armour: 0,
    evasion: 0,
    bulwark: 0,
    maxLife: 0,
    addedDamage: 0,
    damagePct: 0,
    meleeDamagePct: 0,
    spellDamagePct: 0,
    projectileDamagePct: 0,
    attackSpeedPct: 0,
    castSpeedPct: 0,
    moveSpeedPct: 0,
    lifeRegen: 0,
    projectileSpeedPct: 0,
    weaponRange: 0,
    minionDamagePct: 0,
    minionLifePct: 0,
    maxSkeletons: 0,
  };
}

function addPiece(total, base, item, skipStyle) {
  let armour = num(base.armour);
  let evasion = num(base.evasion);
  let bulwark = num(base.bulwark);
  const defencePct = sumStat(item, "defencePct");
  const mult = 1 + defencePct / 100;
  if (armour) armour = Math.round(armour * mult);
  if (evasion) evasion = Math.round(evasion * mult);
  if (bulwark) bulwark = Math.round(bulwark * mult);
  total.armour += armour;
  total.evasion += evasion;
  total.bulwark += bulwark;
  total.maxLife += num(base.maxLife);
  total.addedDamage += num(base.addedDamage);
  if (!skipStyle) {
    total.projectileSpeedPct += num(base.projectileSpeedPct);
    total.minionLifePct += num(base.minionLifePct);
  }
  for (const affix of item.affixes || []) {
    if (!affix || affix.active === false || !APPLIED.has(affix.stat) || affix.stat === "defencePct") continue;
    const value = num(affix.value);
    if (affix.stat === "armour") total.armour += value;
    else if (affix.stat === "evasion") total.evasion += value;
    else if (affix.stat === "bulwark") total.bulwark += value;
    else total[affix.stat] = (total[affix.stat] || 0) + value;
  }
}

function sumStat(item, stat) {
  let total = 0;
  for (const affix of item.affixes || []) {
    if (affix && affix.active !== false && affix.stat === stat) total += num(affix.value);
  }
  return total;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}
