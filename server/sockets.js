// Sockets and links, in the style of Path of Exile.
// Gem effects belong to the Gems agent. This file only rolls the holes,
// remembers which ones are linked, and moves a gem in or out.
// A gem is any item with type "gem". Its other fields are left alone.

const WEIGHTS = [
  { count: 2, weight: 40 },
  { count: 3, weight: 30 },
  { count: 4, weight: 18 },
  { count: 5, weight: 9 },
  { count: 6, weight: 3 },
];

const NO_SOCKETS = new Set(["belt", "amulet", "ring", "flask"]);

export function maxSocketsFor(base) {
  if (!base || base.currency) return 0;
  const slot = base.slot || (base.equip === "weapon" ? "mainHand" : "");
  if (!slot || NO_SOCKETS.has(slot)) return 0;
  if (slot === "body") return 6;
  if ((base.equip === "weapon" || slot === "mainHand") && (base.hands || 1) >= 2) return 6;
  if (base.equip === "weapon" || slot === "mainHand") return 4;
  if (slot === "offHand" || slot === "helmet" || slot === "gloves" || slot === "boots") return 4;
  return 0;
}

// The most sockets this item level is allowed to roll, after the base's own maximum.
export function socketCap(base, itemLevel) {
  const max = maxSocketsFor(base);
  if (!max) return 0;
  const level = Math.max(1, itemLevel | 0 || base.itemLevel || 1);
  if (max >= 6) {
    if (level <= 24) return 4;
    if (level <= 49) return 5;
    return 6;
  }
  if (level <= 14) return Math.min(3, max);
  return Math.min(4, max);
}

export function rollSocketCount(cap, rng) {
  if (!(cap >= 2)) return 0;
  const rows = WEIGHTS.filter((row) => row.count <= cap);
  const total = rows.reduce((sum, row) => sum + row.weight, 0) || 1;
  let roll = rng() * total;
  for (const row of rows) {
    roll -= row.weight;
    if (roll < 0) return row.count;
  }
  return rows[rows.length - 1].count;
}

// Neighbouring sockets link with a 40% chance. maxLink stops a chain from growing past that many sockets.
// Singles are left out of the groups. A full chain of 6 is [[0,1,2,3,4,5]].
export function rollLinks(count, rng, maxLink = 0) {
  if (!(count >= 2)) return [];
  const linked = [];
  for (let left = 0; left < count - 1; left++) {
    const size = groupSizeEndingAt(linked, left) + 1;
    if (maxLink > 0 && size > maxLink) continue;
    if (rng() < 0.4) linked.push(left);
  }
  const groups = [];
  let current = [0];
  for (let left = 0; left < count - 1; left++) {
    if (linked.includes(left)) current.push(left + 1);
    else {
      if (current.length > 1) groups.push(current);
      current = [left + 1];
    }
  }
  if (current.length > 1) groups.push(current);
  return groups;
}

export function rollSockets(base, itemLevel, rng, opts = {}) {
  const cap = socketCap(base, itemLevel);
  if (!cap) return { sockets: [], links: [] };
  const count = rollSocketCount(cap, rng);
  const sockets = [];
  for (let i = 0; i < count; i++) sockets.push({ gem: null });
  const links = rollLinks(count, rng, opts.maxLink || 0);
  return { sockets, links };
}

// Gems in the same link as this socket, including the gem in the socket itself.
// An unlinked socket is a group of one. The Gems agent decides what those gems do.
export function getLinkedGems(item, socketIndex) {
  if (!item?.sockets || socketIndex < 0 || socketIndex >= item.sockets.length) return [];
  const group = linkGroup(item, socketIndex);
  const gems = [];
  for (const index of group) {
    const gem = item.sockets[index]?.gem;
    if (gem) gems.push(gem);
  }
  return gems;
}

export function linkGroup(item, socketIndex) {
  const found = (item?.links || []).find((group) => Array.isArray(group) && group.includes(socketIndex));
  return found ? found.slice() : [socketIndex];
}

export function isGem(item, itemsById) {
  if (!item) return false;
  if (item.type === "gem") return true;
  const def = itemsById?.[item.itemId || item.baseId];
  return def?.type === "gem";
}

function groupSizeEndingAt(linked, index) {
  let size = 1;
  for (let left = index - 1; left >= 0; left--) {
    if (!linked.includes(left)) break;
    size += 1;
  }
  return size;
}
