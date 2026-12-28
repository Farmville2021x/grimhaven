// Rules for the equipment screen. No page, no server.
// The Loot agent owns the real items and the equip messages.
// This file only decides what the screen is allowed to do, and the shape
// of the three messages the browser will send:
//   { type: "equip", from: "<uid>", slot }
//   { type: "unequip", slot, x, y }
//   { type: "moveItem", from: "<uid>", x, y }
//   { type: "socketGem", from: "<gem uid>", item: "<host uid>", socketIndex }
//   { type: "unsocketGem", item: "<host uid>", socketIndex, x, y }
// `from` and `item` are item uids. See docs/items-protocol.md.

import { RARITY_COLORS, RARITY_LABELS } from "../shared/codex.js";
import { normalizeVisual } from "./uniques.js";

export const EQUIPMENT_SLOTS = [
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

export const GRID_COLS = 12;
export const GRID_ROWS = 5;

const SLOT_FAMILY = {
  mainHand: "mainHand",
  offHand: "offHand",
  helmet: "helmet",
  body: "body",
  gloves: "gloves",
  boots: "boots",
  belt: "belt",
  amulet: "amulet",
  ring1: "ring",
  ring2: "ring",
  flask1: "flask",
  flask2: "flask",
  flask3: "flask",
  flask4: "flask",
  flask5: "flask",
};

// Names the loot data might use before it settles on a slot id.
const FAMILY_ALIAS = {
  weapon: "mainHand",
  mainhand: "mainHand",
  offhand: "offHand",
  shield: "offHand",
  quiver: "offHand",
  helm: "helmet",
  armor: "body",
  armour: "body",
  chest: "body",
  glove: "gloves",
  boot: "boots",
  ring: "ring",
  flask: "flask",
  potion: "flask",
};

export function familyOfSlot(slotId) {
  return SLOT_FAMILY[slotId] || null;
}

function rawTags(source) {
  if (!source || typeof source !== "object") return [];
  const tags = [];
  if (Array.isArray(source.slots)) tags.push(...source.slots);
  if (source.slot) tags.push(source.slot);
  if (source.equip) tags.push(source.equip);
  if (source.type) tags.push(source.type);
  return tags.map((tag) => String(tag));
}

export function placementOf(source) {
  const onlySlots = [];
  const families = new Set();
  for (const tag of rawTags(source)) {
    if (EQUIPMENT_SLOTS.includes(tag)) {
      onlySlots.push(tag);
      continue;
    }
    const alias = FAMILY_ALIAS[tag] || FAMILY_ALIAS[tag.toLowerCase()];
    if (alias) families.add(alias);
    else if (SLOT_FAMILY[tag]) families.add(SLOT_FAMILY[tag]);
  }
  return { onlySlots, families: [...families] };
}

export function itemSize(item) {
  const w = Math.max(1, Math.floor(Number(item?.w ?? item?.width) || 1));
  const h = Math.max(1, Math.floor(Number(item?.h ?? item?.height) || 1));
  return { w, h };
}

function statsOf(source) {
  if (Array.isArray(source.stats) && source.stats.length) {
    return source.stats.map((line) => (typeof line === "string" ? line : line?.text || "")).filter(Boolean);
  }
  const lines = [];
  if (source.damage) lines.push(`Damage ${source.damage}`);
  if (source.cooldown) lines.push(`Attack every ${source.cooldown}s`);
  if (source.range && (source.equip === "weapon" || source.style)) lines.push(`Reach ${source.range}`);
  if (source.splash) lines.push(`Burst ${source.splash}`);
  if (source.armour) lines.push(`Armour ${source.armour}`);
  if (source.evasion) lines.push(`Evasion ${source.evasion}`);
  if (source.bulwark) lines.push(`Bulwark ${source.bulwark}`);
  if (source.maxLife) lines.push(`+${source.maxLife} maximum life`);
  if (source.flaskLife) lines.push(`Restores ${source.flaskLife} life`);
  const rolls = Array.isArray(source.rolls) ? source.rolls : [];
  for (const roll of rolls) if (roll?.text) lines.push(String(roll.text));
  const affixRows = [source.affixes, source.mods, source.rolledAffixes].find((rows) => Array.isArray(rows) && rows.length) || [];
  for (const affix of affixRows) {
    const raw = typeof affix === "string" ? affix : affix?.text || affix?.label || "";
    if (!raw) continue;
    const sample = affix?.value != null ? String(affix.value) : affix?.min != null && affix?.max != null ? `${affix.min}–${affix.max}` : "";
    let text = String(raw).replace("{value}", sample);
    if (affix && affix.active === false && !text.includes("Not active yet")) text += "  (Not active yet)";
    if (!lines.includes(text)) lines.push(text);
  }
  return lines;
}

function iconFor(source, families) {
  if (source.gem || source.type === "gem" || source.equip === "gem") return "gem";
  if (source.currency || source.id === "gold" || source.baseId === "gold") return "coin";
  if (source.icon) return source.icon;
  if (source.flask || families.includes("flask")) return "flask";
  if (source.style === "bow") return "bow";
  if (source.style === "magic") return "staff";
  if (source.style === "necro") return "charm";
  if (source.style === "dual") return "daggers";
  if (source.style === "sword" || families.includes("mainHand")) return "sword";
  if (source.offhand === "shield" || source.offhand === "buckler") return "shield";
  if (families.includes("offHand")) return source.icon === "shield" ? "shield" : "lantern";
  if (families.includes("helmet")) return "helmet";
  if (families.includes("body")) return "body";
  if (families.includes("gloves")) return "gloves";
  if (families.includes("boots")) return "boots";
  if (families.includes("belt")) return "belt";
  if (families.includes("amulet")) return "amulet";
  if (families.includes("ring")) return "ring";
  return "stack";
}

export function normalizeItem(raw, catalog = {}) {
  if (!raw || typeof raw !== "object") return null;
  const nested = raw.item && typeof raw.item === "object" ? raw.item : raw;
  const id = nested.baseId || nested.id || nested.itemId || raw.baseId || raw.itemId || "";
  const def = (id && catalog[id]) || {};
  const source = { ...def, ...nested, id };
  const { w, h } = itemSize(source);
  const place = placementOf(source);
  const families = place.families;
  const isGem = !!(source.gem || source.type === "gem" || source.equip === "gem");
  const visual = normalizeVisual(source.visual);
  return {
    uid: String(source.uid || id || "item"),
    id: String(id || ""),
    name: source.name || id || "Item",
    baseName: source.baseName || "",
    rarity: RARITY_COLORS[source.rarity] ? source.rarity : "common",
    description: source.description || "",
    w,
    h,
    qty: Math.max(1, Math.floor(Number(source.qty ?? source.stack) || 1)),
    onlySlots: place.onlySlots,
    families,
    equip: source.equip || "",
    style: source.style || "",
    icon: isGem ? (source.gemKind === "support" ? "gem-support" : "gem-skill") : iconFor(source, families),
    iconUrl: visual?.iconUrl || "",
    visual,
    flask: source.flask || "",
    gem: isGem,
    gemKind: isGem ? (source.gemKind === "support" ? "support" : "skill") : "",
    gemLevel: isGem ? Math.max(1, Math.floor(Number(source.gemLevel) || 1)) : 0,
    mana: isGem && source.mana != null && source.mana !== "" ? Number(source.mana) : null,
    color: source.color || (isGem ? stubGemColor(source.uid || source.name) : ""),
    twoHand: !!(source.twoHand || source.hands === 2),
    stats: statsOf(source),
    sockets: isGem ? [] : socketsOf(source),
    links: isGem ? [] : linksOf(source),
  };
}

const SOCKET_BLOCK = new Set(["ring", "ring1", "ring2", "belt", "amulet", "flask", "potion", "gem"]);

const GEM_COLORS = ["#d23a3a", "#3caf5a", "#3c78e6"];

function stubGemColor(uid) {
  // Gem items are not in the data yet. A real gem still needs a colour on the socket.
  let n = 0;
  const text = String(uid || "gem");
  for (let i = 0; i < text.length; i++) n = (n + text.charCodeAt(i)) % GEM_COLORS.length;
  return GEM_COLORS[n];
}

function allowsSockets(source) {
  for (const tag of rawTags(source)) {
    const key = tag.toLowerCase();
    if (SOCKET_BLOCK.has(key) || key.startsWith("flask") || key.startsWith("ring")) return false;
  }
  return true;
}

function socketsOf(source) {
  if (!allowsSockets(source) || !Array.isArray(source.sockets)) return [];
  return source.sockets.slice(0, 6).map((socket) => ({
    gem: socket?.gem ? normalizeItem(socket.gem) : null,
  }));
}

function linksOf(source) {
  if (!allowsSockets(source) || !Array.isArray(source.links)) return [];
  return source.links
    .filter((group) => Array.isArray(group))
    .map((group) => group.map((index) => Number(index)).filter((index) => Number.isInteger(index)));
}

export function socketColumns(item) {
  const count = item?.sockets?.length || 0;
  if (!count) return 1;
  return Math.max(1, Math.min(item.w || 1, count));
}

export function socketLayout(item) {
  const sockets = item?.sockets || [];
  const cols = socketColumns(item);
  return sockets.map((socket, index) => ({
    index,
    col: index % cols,
    row: Math.floor(index / cols),
    gem: socket?.gem || null,
  }));
}

export function socketBars(item) {
  const byIndex = new Map(socketLayout(item).map((socket) => [socket.index, socket]));
  const bars = [];
  for (const group of item?.links || []) {
    for (let i = 0; i < group.length - 1; i++) {
      const a = byIndex.get(group[i]);
      const b = byIndex.get(group[i + 1]);
      if (a && b) bars.push({ a, b });
    }
  }
  return bars;
}

export function linkCaption(item) {
  const groups = (item?.links || []).filter((group) => group.length > 1);
  if (!item?.sockets?.length) return "";
  if (!groups.length) return `${item.sockets.length} sockets`;
  return groups
    .map((group) => {
      const names = group.map((index) => item.sockets[index]?.gem?.name || "empty");
      return `${group.length} linked: ${names.join(" — ")}`;
    })
    .join(". ");
}

export function itemFitsSlot(item, slotId) {
  if (!item || !SLOT_FAMILY[slotId]) return false;
  if (item.onlySlots?.includes(slotId)) return true;
  const families = item.families || [];
  if (!item.onlySlots?.length && families.includes(familyOfSlot(slotId))) return true;
  if (item.onlySlots?.length && families.includes(familyOfSlot(slotId))) return true;
  return false;
}

export function rarityStyle(rarity) {
  return {
    color: RARITY_COLORS[rarity] || "#f4f4f4",
    label: RARITY_LABELS[rarity] || (rarity ? String(rarity).charAt(0).toUpperCase() + String(rarity).slice(1) : "Common"),
  };
}

// Skill gems are round and cast from the bar. Support gems are diamonds and only change a linked skill.
export function gemPresentation(kind) {
  const support = kind === "support";
  return {
    kind: support ? "support" : "skill",
    label: support ? "Support Gem" : "Skill Gem",
    role: support
      ? "Does not cast. Link it to a skill gem and it changes that skill."
      : "Cast this from the skill bar. It spends mana, then waits out its cooldown.",
    shape: support ? "diamond" : "round",
  };
}

export function describeItem(item) {
  if (!item) return null;
  const look = rarityStyle(item.rarity);
  if (item.gem || item.gemKind) {
    const gem = gemPresentation(item.gemKind);
    return {
      name: item.name,
      rarity: item.rarity,
      color: item.color || look.color,
      label: gem.label,
      gemKind: gem.kind,
      shape: gem.shape,
      role: gem.role,
      baseName: item.baseName || "",
      lines: gemTooltipLines(item),
      description: item.description || "",
    };
  }
  return {
    name: item.name,
    rarity: item.rarity,
    color: look.color,
    label: look.label,
    baseName: item.baseName || "",
    lines: item.stats || [],
    description: item.description || "",
  };
}

export function gemManaLine(mana) {
  const cost = Number(mana);
  if (!Number.isFinite(cost)) return "";
  return cost > 0 ? `Mana ${cost}` : "No mana cost";
}

function gemTooltipLines(item) {
  const lines = [];
  if (item.gemKind !== "support") {
    const manaLine = gemManaLine(item.mana);
    if (manaLine) lines.push(manaLine);
  }
  for (const line of item.stats || []) {
    if (line && !lines.includes(line)) lines.push(line);
  }
  return lines;
}

function cloneItem(item) {
  if (!item) return null;
  return {
    ...item,
    onlySlots: [...(item.onlySlots || [])],
    families: [...(item.families || [])],
    stats: [...(item.stats || [])],
    sockets: (item.sockets || []).map((socket) => ({ gem: socket?.gem ? cloneItem(socket.gem) : null })),
    links: (item.links || []).map((group) => [...group]),
  };
}

export function cloneLoadout(state) {
  const equipment = {};
  for (const id of EQUIPMENT_SLOTS) equipment[id] = cloneItem(state.equipment?.[id]);
  return {
    equipment,
    inventory: (state.inventory || []).map((entry) => ({
      x: entry.x,
      y: entry.y,
      item: cloneItem(entry.item),
    })),
  };
}

export function emptyEquipment() {
  return Object.fromEntries(EQUIPMENT_SLOTS.map((id) => [id, null]));
}

function fail(state, reason) {
  return { ok: false, state, reason, message: null };
}

function pass(state) {
  return { ok: true, state, reason: "", message: null };
}

export function entryAt(inventory, x, y, ignoreUid) {
  for (const entry of inventory || []) {
    if (ignoreUid && entry.item.uid === ignoreUid) continue;
    const { w, h } = itemSize(entry.item);
    if (x >= entry.x && y >= entry.y && x < entry.x + w && y < entry.y + h) return entry;
  }
  return null;
}

export function canPlace(inventory, item, x, y, ignoreUid) {
  const { w, h } = itemSize(item);
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (x < 0 || y < 0 || x + w > GRID_COLS || y + h > GRID_ROWS) return false;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (entryAt(inventory, x + dx, y + dy, ignoreUid)) return false;
    }
  }
  return true;
}

export function findFree(inventory, item, ignoreUid) {
  const { w, h } = itemSize(item);
  for (let y = 0; y <= GRID_ROWS - h; y++) {
    for (let x = 0; x <= GRID_COLS - w; x++) {
      if (canPlace(inventory, item, x, y, ignoreUid)) return { x, y };
    }
  }
  return null;
}

function originOf(inventory, x, y) {
  const entry = entryAt(inventory, x, y);
  if (!entry) return null;
  return entry;
}

function without(inventory, uid) {
  return inventory.filter((entry) => entry.item.uid !== uid);
}

function placeDisplaced(inventory, pieces, preferred) {
  const next = inventory.map((entry) => ({ ...entry }));
  const spots = [];
  for (const piece of pieces) {
    if (!piece) continue;
    let spot = null;
    if (preferred && canPlace(next, piece, preferred.x, preferred.y)) spot = { ...preferred };
    if (!spot) spot = findFree(next, piece);
    if (!spot) return null;
    next.push({ item: piece, x: spot.x, y: spot.y });
    spots.push(spot);
    preferred = null;
  }
  return next;
}

export function applyMove(state, fromX, fromY, toX, toY) {
  const entry = originOf(state.inventory, fromX, fromY);
  if (!entry) return fail(state, "Nothing there.");
  if (entry.x === toX && entry.y === toY) return pass(state);
  const next = cloneLoadout(state);
  const moving = next.inventory.find((row) => row.item.uid === entry.item.uid);
  const rest = without(next.inventory, moving.item.uid);
  if (!canPlace(rest, moving.item, toX, toY)) return fail(state, "No room in the pack.");
  next.inventory = [...rest, { item: moving.item, x: toX, y: toY }];
  return pass(next);
}

export function applyEquip(state, fromX, fromY, slotId) {
  if (!SLOT_FAMILY[slotId]) return fail(state, "That does not go there.");
  const entry = originOf(state.inventory, fromX, fromY);
  if (!entry) return fail(state, "Nothing there.");
  if (!itemFitsSlot(entry.item, slotId)) return fail(state, "That does not go there.");
  if (entry.item.twoHand && slotId === "offHand") return fail(state, "That does not go there.");
  if (slotId === "offHand" && state.equipment?.mainHand?.twoHand) {
    return fail(state, "Your weapon needs both hands.");
  }
  const next = cloneLoadout(state);
  const moving = next.inventory.find((row) => row.item.uid === entry.item.uid);
  next.inventory = without(next.inventory, moving.item.uid);
  const displaced = [];
  if (moving.item.twoHand && slotId === "mainHand" && next.equipment.offHand) {
    return fail(state, "Your weapon needs both hands.");
  }
  if (next.equipment[slotId]) displaced.push(next.equipment[slotId]);
  const parked = placeDisplaced(next.inventory, displaced, { x: moving.x, y: moving.y });
  if (!parked) return fail(state, "No room in the pack.");
  next.inventory = parked;
  next.equipment[slotId] = moving.item;
  return pass(next);
}

export function applyUnequip(state, slotId, x, y) {
  if (!SLOT_FAMILY[slotId]) return fail(state, "Nothing there.");
  const item = state.equipment?.[slotId];
  if (!item) return fail(state, "Nothing there.");
  const next = cloneLoadout(state);
  const held = next.equipment[slotId];
  next.equipment[slotId] = null;

  if (x == null || y == null) {
    const spot = findFree(next.inventory, held);
    if (!spot) return fail(state, "No room in the pack.");
    next.inventory = [...next.inventory, { item: held, ...spot }];
    return pass(next);
  }

  if (!canPlace(next.inventory, held, x, y)) return fail(state, "That pack space is taken.");
  next.inventory = [...next.inventory, { item: held, x, y }];
  return pass(next);
}

export function quickEquip(state, x, y) {
  const entry = originOf(state.inventory, x, y);
  if (!entry) return fail(state, "Nothing there.");
  const slots = EQUIPMENT_SLOTS.filter((id) => itemFitsSlot(entry.item, id));
  if (!slots.length) return fail(state, "That does not go there.");
  const empty = slots.find((id) => !state.equipment?.[id] && !(entry.item.twoHand && id === "mainHand" && state.equipment?.offHand));
  return applyEquip(state, entry.x, entry.y, empty || slots[0]);
}

export function quickUnequip(state, slotId) {
  return applyUnequip(state, slotId, null, null);
}

export function equipMessage(uid, slot) {
  return { type: "equip", from: uid, slot };
}

export function unequipMessage(slot, x, y) {
  return { type: "unequip", slot, x, y };
}

export function moveMessage(uid, x, y) {
  return { type: "moveItem", from: uid, x, y };
}

export function socketGemMessage(gemUid, hostUid, socketIndex) {
  return { type: "socketGem", from: gemUid, item: hostUid, socketIndex };
}

export function unsocketGemMessage(itemUid, socketIndex, x, y) {
  return { type: "unsocketGem", item: itemUid, socketIndex, x, y };
}

export function findHost(state, uid) {
  if (!uid) return null;
  for (const id of EQUIPMENT_SLOTS) {
    if (state.equipment?.[id]?.uid === uid) return state.equipment[id];
  }
  const entry = (state.inventory || []).find((row) => row.item.uid === uid);
  return entry?.item || null;
}

export function applySocket(state, fromX, fromY, hostUid, socketIndex) {
  const entry = originOf(state.inventory, fromX, fromY);
  if (!entry) return fail(state, "Nothing there.");
  if (!entry.item.gem) return fail(state, "Only a gem fits in a socket.");
  const host = findHost(state, hostUid);
  if (!host) return fail(state, "Nothing there.");
  if (!host.sockets?.length) return fail(state, "That has no sockets.");
  if (!Number.isInteger(socketIndex) || socketIndex < 0 || socketIndex >= host.sockets.length) {
    return fail(state, "That socket is missing.");
  }
  if (host.sockets[socketIndex].gem) return fail(state, "That socket is already full.");
  const next = cloneLoadout(state);
  const moving = next.inventory.find((row) => row.item.uid === entry.item.uid);
  next.inventory = without(next.inventory, moving.item.uid);
  findHost(next, hostUid).sockets[socketIndex] = { gem: moving.item };
  return pass(next);
}

export function applyUnsocket(state, hostUid, socketIndex, x, y) {
  const host = findHost(state, hostUid);
  if (!host?.sockets?.length) return fail(state, "That has no sockets.");
  if (!Number.isInteger(socketIndex) || socketIndex < 0 || socketIndex >= host.sockets.length) {
    return fail(state, "That socket is missing.");
  }
  const gem = host.sockets[socketIndex].gem;
  if (!gem) return fail(state, "That socket is empty.");
  const next = cloneLoadout(state);
  const nextHost = findHost(next, hostUid);
  const held = nextHost.sockets[socketIndex].gem;
  nextHost.sockets[socketIndex] = { gem: null };
  let spot = null;
  if (x == null || y == null) spot = findFree(next.inventory, held);
  else if (canPlace(next.inventory, held, x, y)) spot = { x, y };
  if (!spot) return fail(state, "No room in the pack.");
  next.inventory = [...next.inventory, { item: held, x: spot.x, y: spot.y }];
  return pass(next);
}

export function fromLive(you, catalog = {}) {
  const equipment = emptyEquipment();
  const rawEq = you?.equipment;
  if (rawEq && typeof rawEq === "object" && !Array.isArray(rawEq)) {
    for (const id of EQUIPMENT_SLOTS) {
      if (rawEq[id]) equipment[id] = normalizeItem(rawEq[id], catalog);
    }
  }
  const rows = Array.isArray(you?.inventory) ? you.inventory : [];
  const inventory = [];
  for (const row of rows) {
    if (!row?.item || !Number.isInteger(row.x) || !Number.isInteger(row.y)) continue;
    const item = normalizeItem(row.item, catalog);
    if (!item) continue;
    if (!canPlace(inventory, item, row.x, row.y)) continue;
    inventory.push({ item, x: row.x, y: row.y });
  }
  return { equipment, inventory };
}

export function mergeOwnedWeapons(state, you, catalog = {}) {
  const next = cloneLoadout(state);
  const seen = new Set();
  for (const id of EQUIPMENT_SLOTS) if (next.equipment[id]?.id) seen.add(next.equipment[id].id);
  for (const entry of next.inventory) if (entry.item.id) seen.add(entry.item.id);
  for (const slot of you?.inventory || []) {
    const def = catalog[slot.itemId];
    if (!def || def.equip !== "weapon" || seen.has(slot.itemId)) continue;
    const item = normalizeItem({ ...def, uid: slot.uid, qty: slot.qty || 1, rolls: slot.rolls }, catalog);
    item.w = 1;
    item.h = 1;
    const spot = findFree(next.inventory, item);
    if (!spot) break;
    next.inventory.push({ item, x: spot.x, y: spot.y });
    seen.add(slot.itemId);
  }
  return next;
}

function gear(fields) {
  return normalizeItem(fields);
}

export function showcaseLoadout() {
  const equipment = emptyEquipment();
  equipment.mainHand = gear({
    uid: "show-sword",
    id: "rusty_sword",
    name: "Rusty Sword",
    rarity: "common",
    description: "A worn one-handed blade. Wide, steady swings.",
    equip: "weapon",
    style: "sword",
    icon: "sword",
    w: 1,
    h: 3,
    damage: 13,
    cooldown: 0.46,
    range: 50,
  });
  equipment.offHand = gear({
    uid: "show-lantern",
    id: "wardens_lantern",
    name: "The Warden's Lantern",
    baseName: "Crypt Phylactery",
    rarity: "unique",
    description: "An off-hand lantern. The sample screen can hold it. The server still cannot, until the loot update adds the slot.",
    slots: ["offHand"],
    icon: "lantern",
    w: 2,
    h: 2,
    stats: ["Slain foes may rise for a moment", "+Bulwark", "+minion damage"],
  });
  equipment.helmet = gear({
    uid: "show-helm",
    id: "ashen_visor",
    name: "Ashen Visor",
    rarity: "magic",
    description: "A sample helm. It is not in the item list yet.",
    equip: "helmet",
    icon: "helmet",
    w: 2,
    h: 2,
    stats: ["+18 armour", "+8% fire resistance"],
  });
  equipment.body = gear({
    uid: "show-body",
    id: "pall_of_the_gate",
    name: "Pall of the Gate",
    rarity: "unique",
    description: "A sample coat. The town gate is stitched into the hem.",
    equip: "body",
    icon: "body",
    w: 2,
    h: 3,
    stats: ["+64 armour", "+12% to all resistances", "You take less harm on stone streets"],
  });
  equipment.gloves = gear({
    uid: "show-gloves",
    id: "bandit_grips",
    name: "Bandit Grips",
    rarity: "rare",
    description: "A sample pair of gloves.",
    equip: "gloves",
    icon: "gloves",
    w: 2,
    h: 2,
    stats: ["+11 armour", "+6% attack speed"],
  });
  equipment.boots = gear({
    uid: "show-boots",
    id: "soft_treads",
    name: "Soft Treads",
    rarity: "magic",
    description: "A sample pair of boots.",
    equip: "boots",
    icon: "boots",
    w: 2,
    h: 2,
    stats: ["+14 armour", "+5% movement speed"],
  });
  equipment.belt = gear({
    uid: "show-belt",
    id: "rope_belt",
    name: "Rope Belt",
    rarity: "common",
    description: "A sample belt.",
    equip: "belt",
    icon: "belt",
    w: 2,
    h: 1,
    stats: ["+6 armour"],
  });
  equipment.amulet = gear({
    uid: "show-amulet",
    id: "locket_of_ash",
    name: "Locket of Ash",
    rarity: "unique",
    description: "A sample locket. Warm, and a little unkind.",
    equip: "amulet",
    icon: "amulet",
    w: 1,
    h: 1,
    stats: ["+10 to all attributes", "Ailments you inflict last longer"],
  });
  equipment.ring1 = gear({
    uid: "show-ring-1",
    id: "gate_signet",
    name: "Signet of the Gate",
    rarity: "rare",
    description: "A sample ring.",
    equip: "ring",
    icon: "ring",
    w: 1,
    h: 1,
    stats: ["+14 maximum life", "+9% cold resistance"],
  });
  equipment.ring2 = gear({
    uid: "show-ring-2",
    id: "azure_loop",
    name: "Azure Loop",
    rarity: "magic",
    description: "A sample ring.",
    equip: "ring",
    icon: "ring",
    w: 1,
    h: 1,
    stats: ["+20 maximum mana"],
  });
  equipment.flask1 = gear({
    uid: "show-life",
    id: "life_flask",
    name: "Life Flask",
    rarity: "common",
    description: "A sip of red. Charges are a sample until the loot update adds flasks.",
    equip: "flask",
    flask: "life",
    icon: "flask",
    w: 1,
    h: 2,
    stats: ["Restores life", "3 charges"],
  });
  equipment.flask2 = gear({
    uid: "show-mana",
    id: "mana_flask",
    name: "Mana Flask",
    rarity: "magic",
    description: "A sip of blue. A sample flask.",
    equip: "flask",
    flask: "mana",
    icon: "flask",
    w: 1,
    h: 2,
    stats: ["Restores mana", "3 charges"],
  });
  equipment.flask3 = gear({
    uid: "show-quick",
    id: "quicksilver_flask",
    name: "Quicksilver Flask",
    rarity: "rare",
    description: "A sample flask that would make you quicker.",
    equip: "flask",
    flask: "utility",
    icon: "flask",
    w: 1,
    h: 2,
    stats: ["Movement speed for a moment", "2 charges"],
  });

  const inventory = [
    at(0, 0, gear({
      uid: "grid-daggers",
      id: "twin_daggers",
      name: "Twin Daggers",
      rarity: "common",
      description: "One in each hand. Fast, and you have to stand close.",
      equip: "weapon",
      style: "dual",
      icon: "daggers",
      w: 1,
      h: 3,
      damage: 7,
      cooldown: 0.2,
      range: 38,
    })),
    at(1, 0, gear({
      uid: "grid-bow",
      id: "hunters_bow",
      name: "Hunter's Bow",
      rarity: "common",
      description: "Shoots a single arrow. Keep your distance.",
      equip: "weapon",
      style: "bow",
      icon: "bow",
      w: 1,
      h: 3,
      damage: 14,
      cooldown: 0.5,
      range: 320,
    })),
    at(2, 0, gear({
      uid: "grid-staff",
      id: "ash_staff",
      name: "Ash Staff",
      rarity: "common",
      description: "A slow spell that bursts beside the target.",
      equip: "weapon",
      style: "magic",
      icon: "staff",
      w: 1,
      h: 3,
      damage: 22,
      cooldown: 1,
      range: 300,
    })),
    at(3, 0, gear({
      uid: "grid-charm",
      id: "grave_charm",
      name: "Grave Charm",
      rarity: "common",
      description: "Calls a skeleton. Bone bolts cover the wait.",
      equip: "weapon",
      style: "necro",
      icon: "charm",
      w: 1,
      h: 3,
      damage: 8,
      cooldown: 0.4,
      range: 230,
    })),
    at(4, 0, gear({
      uid: "grid-fang",
      id: "shadowfang",
      name: "Shadowfang",
      rarity: "unique",
      description: "A black blade that drinks the light around it.",
      equip: "weapon",
      style: "sword",
      icon: "sword",
      w: 1,
      h: 3,
      damage: 30,
      cooldown: 0.34,
      range: 56,
      stats: ["Damage 30", "Attack every 0.34s", "Extra melee damage", "Life leech"],
    })),
    at(5, 0, gear({
      uid: "grid-helm",
      id: "road_helm",
      name: "Road Helm",
      rarity: "rare",
      description: "A spare sample helm in the pack.",
      equip: "helmet",
      icon: "helmet",
      w: 2,
      h: 2,
      stats: ["+24 armour", "+12 maximum life"],
    })),
    at(7, 0, gear({
      uid: "grid-chips",
      id: "bone_chip",
      name: "Bone Chips",
      rarity: "common",
      description: "Gnawed remains. Not useful yet — proof something died.",
      icon: "stack",
      qty: 18,
    })),
    at(8, 0, gear({
      uid: "grid-cloth",
      id: "frayed_cloth",
      name: "Frayed Cloth",
      rarity: "common",
      description: "Torn from a sleeve or a shroud.",
      icon: "stack",
      qty: 7,
    })),
    at(9, 0, gear({
      uid: "grid-token",
      id: "bandit_token",
      name: "Bandit Token",
      rarity: "magic",
      description: "A stamped bit of tin the road-thieves carry.",
      icon: "coin",
      qty: 4,
    })),
    at(10, 0, gear({
      uid: "grid-coin",
      id: "ancient_coin",
      name: "Ancient Coin",
      rarity: "rare",
      description: "Warm to the touch, as if it remembers a hand.",
      icon: "coin",
      qty: 3,
    })),
    at(11, 0, gear({
      uid: "grid-crest",
      id: "warden_crest",
      name: "Warden Crest",
      rarity: "rare",
      description: "Proof you stood in the crypt and the crypt lost.",
      icon: "coin",
      qty: 2,
    })),
    at(7, 1, gear({
      uid: "grid-ring",
      id: "iron_band",
      name: "Iron Band",
      rarity: "magic",
      description: "A spare sample ring.",
      equip: "ring",
      icon: "ring",
      stats: ["+10 maximum life"],
    })),
    at(8, 1, gear({
      uid: "grid-belt",
      id: "chain_belt",
      name: "Chain Belt",
      rarity: "common",
      description: "A spare sample belt.",
      equip: "belt",
      icon: "belt",
      w: 2,
      h: 1,
      stats: ["+8 armour"],
    })),
    at(5, 2, gear({
      uid: "grid-sabers",
      id: "paired_sabers",
      name: "Paired Sabers",
      rarity: "rare",
      description: "Matched blades. Quicker than the daggers.",
      equip: "weapon",
      style: "dual",
      icon: "daggers",
      w: 1,
      h: 3,
      damage: 11,
      cooldown: 0.17,
      range: 42,
    })),
    at(6, 2, gear({
      uid: "grid-elm",
      id: "elm_bow",
      name: "Elm Bow",
      rarity: "magic",
      description: "A taller bow. The arrows leave it quicker.",
      equip: "weapon",
      style: "bow",
      icon: "bow",
      w: 2,
      h: 3,
      damage: 18,
      cooldown: 0.46,
      range: 350,
    })),
    at(8, 2, gear({
      uid: "grid-iron",
      id: "iron_sword",
      name: "Iron Sword",
      rarity: "magic",
      description: "A proper blade. Still cuts a wide arc.",
      equip: "weapon",
      style: "sword",
      icon: "sword",
      w: 1,
      h: 3,
      damage: 18,
      cooldown: 0.42,
      range: 52,
    })),
    at(9, 2, gear({
      uid: "grid-embers",
      id: "staff_of_embers",
      name: "Staff of Embers",
      rarity: "rare",
      description: "The burst is wider. Still slow to cast.",
      equip: "weapon",
      style: "magic",
      icon: "staff",
      w: 1,
      h: 3,
      damage: 36,
      cooldown: 0.9,
      range: 330,
    })),
    at(10, 3, gear(sampleGem("loose-blue", "blue"))),
    at(11, 3, gear(sampleGem("loose-red", "red"))),
    at(10, 4, gear(sampleGem("loose-green", "green"))),
    at(11, 4, gear(sampleGem("loose-blue-2", "blue"))),
  ];

  const cut = {
    "show-sword": [3, ["red", "green", null], [[0, 1]]],
    "show-lantern": [4, ["blue", null, "red", "green"], [[0, 1], [2, 3]]],
    "show-helm": [4, ["red", "green", "blue", null], [[0, 1, 2]]],
    "show-body": [6, ["red", "green", "blue", null, "red", null], [[0, 1, 2], [3, 4]]],
    "show-gloves": [3, ["green", "blue", null], [[0, 1]]],
    "show-boots": [2, ["red", "blue"], [[0, 1]]],
    "grid-daggers": [2, [null, null], [[0, 1]]],
    "grid-bow": [3, ["green", null, null], [[0, 1]]],
    "grid-staff": [3, [null, null, null], []],
    "grid-charm": [2, ["blue", "red"], [[0, 1]]],
    "grid-fang": [3, ["red", null, "blue"], [[0, 1]]],
    "grid-helm": [4, [null, "green", null, "blue"], [[1, 3]]],
    "grid-sabers": [3, [null, "red", "green"], [[1, 2]]],
    "grid-elm": [4, ["blue", "green", null, "red"], [[0, 1]]],
    "grid-iron": [2, [null, null], []],
    "grid-embers": [3, ["red", "red", "blue"], [[0, 1, 2]]],
  };
  const applyCut = (item) => {
    const spec = cut[item.uid];
    return spec ? withSockets(item, cutSockets(item.uid, spec[0], spec[1], spec[2])) : item;
  };
  for (const id of EQUIPMENT_SLOTS) if (equipment[id]) equipment[id] = applyCut(equipment[id]);
  for (const entry of inventory) entry.item = applyCut(entry.item);

  return { equipment, inventory };
}

const GEM_LOOK = {
  red: { name: "Crimson Gem", color: "#d23a3a", rarity: "common" },
  green: { name: "Verdant Gem", color: "#3caf5a", rarity: "magic" },
  blue: { name: "Azure Gem", color: "#3c78e6", rarity: "rare" },
};

function sampleGem(uid, colorName) {
  const look = GEM_LOOK[colorName];
  return {
    uid,
    id: `${colorName}_gem`,
    name: look.name,
    rarity: look.rarity,
    color: look.color,
    gem: true,
    icon: "gem",
    description: "A sample gem. Drag it onto a socket on a weapon, armour, or off-hand.",
    stats: ["Fits a socket", "Links share a group"],
    w: 1,
    h: 1,
  };
}

function cutSockets(hostUid, count, colors, links) {
  return {
    sockets: colors.slice(0, count).map((colorName, index) => ({
      gem: colorName ? sampleGem(`${hostUid}-gem-${index}`, colorName) : null,
    })),
    links,
  };
}

function withSockets(item, spec) {
  return normalizeItem({
    ...item,
    slots: item.onlySlots?.length ? item.onlySlots : item.slots,
    equip: item.equip,
    sockets: spec.sockets,
    links: spec.links,
  });
}

function at(x, y, item) {
  return { x, y, item };
}
