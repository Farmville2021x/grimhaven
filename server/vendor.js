// Act vendors. Stock is rolled per player. Prices are gold, not respec tokens.
// A town of a later act picks up its vendor as soon as that town exists.

import { createInstance } from "./equipment.js";
import { rollCrafted } from "./itemgen.js";
import { rollPotionCraft, stampFlask } from "./potions.js";

export function vendorForAct(vendors, act) {
  return (vendors?.vendors || []).find((vendor) => vendor.act === act) || null;
}

export function placeTownVendor(map, spec, vendors) {
  if (!map || !spec) return null;
  if (spec.kind !== "town" && spec.theme !== "town") return null;
  const vendor = vendorForAct(vendors, spec.act || 1);
  if (!vendor) return null;
  map.npcs = map.npcs || [];
  if (map.npcs.some((npc) => npc.id === vendor.id)) return vendor;
  const tile = map.tileSize || 32;
  const col = vendor.col ?? 9;
  const row = vendor.row ?? 11;
  map.npcs.push({
    id: vendor.id,
    name: vendor.name,
    title: vendor.title || "Vendor",
    role: "vendor",
    act: vendor.act,
    x: (col + 0.5) * tile,
    y: (row + 0.5) * tile,
  });
  return vendor;
}

export function buyPrice(item, prices) {
  const row = prices?.[item?.rarity] || prices?.common || { buy: 12, perLevel: 2 };
  const level = Math.max(1, item?.itemLevel || 1);
  return Math.max(1, Math.round((row.buy || 1) + (level - 1) * (row.perLevel || 0)));
}

export function sellPrice(item, prices, rate = 0.25) {
  const each = Math.max(1, Math.floor(buyPrice(item, prices) * rate));
  return each * Math.max(1, item?.qty || 1);
}

export function vendorPool(itemsById, vendor) {
  const extra = new Set(vendor?.bases || []);
  const min = vendor?.itemLevelMin ?? 1;
  const max = vendor?.itemLevelMax ?? 100;
  const list = [];
  for (const item of Object.values(itemsById || {})) {
    if (!item || item.currency || item.rarity === "unique" || item.veryRare) continue;
    if (item.slot === "flask") continue;
    if (!(item.equip === "weapon" || item.slot)) continue;
    const level = item.itemLevel || 1;
    if (level < min || level > max) continue;
    if (item.vendor === true || extra.has(item.id)) list.push(item);
  }
  return list;
}

export function rollStock(vendor, itemsById, pools, rng, uid, prices, potions) {
  const pool = vendorPool(itemsById, vendor);
  const flasks = flasksForVendor(itemsById, vendor);
  const offers = [];
  const life = flasks.find((item) => item.id === "life_flask") || flasks.find((item) => item.flask === "life");
  if (life) offers.push(makeOffer(vendor, life, "common", pools, rng, uid, prices, potions));
  const sellsMagic = (vendor?.rarities || []).some((row) => row.id === "magic");
  if (sellsMagic && flasks.length) {
    const base = flasks[Math.floor(rng() * flasks.length) % flasks.length];
    offers.push(makeOffer(vendor, base, "magic", pools, rng, uid, prices, potions));
  }
  const mana = flasks.find((item) => item.flask === "mana");
  if (mana && mana !== life) offers.push(makeOffer(vendor, mana, "common", pools, rng, uid, prices, potions));
  const count = vendor?.count || 12;
  let guard = 0;
  while (offers.length < count && pool.length && guard < 80) {
    guard += 1;
    const base = pool[Math.floor(rng() * pool.length) % pool.length];
    let rarity = rollRarity(vendor, rng);
    const level = base.itemLevel || 1;
    if (rarity === "rare" && vendor.rareItemLevelMax != null && level > vendor.rareItemLevelMax) rarity = "magic";
    offers.push(makeOffer(vendor, base, rarity, pools, rng, uid, prices, potions));
  }
  return { vendorId: vendor.id, act: vendor.act, offers };
}

export function keptCurrencies(vendors) {
  return new Set(vendors?.keep || ["gold", "bandit_token", "warden_crest", "ancient_coin"]);
}

function rollRarity(vendor, rng) {
  const rows = vendor?.rarities?.length ? vendor.rarities : [{ id: "common", weight: 1 }];
  const total = rows.reduce((sum, row) => sum + (row.weight || 0), 0) || 1;
  let roll = rng() * total;
  for (const row of rows) {
    roll -= row.weight || 0;
    if (roll < 0) return row.id;
  }
  return rows[rows.length - 1].id;
}

function flasksForVendor(itemsById, vendor) {
  const min = vendor?.itemLevelMin ?? 1;
  const max = vendor?.itemLevelMax ?? 100;
  const list = [];
  for (const item of Object.values(itemsById || {})) {
    if (!item || item.slot !== "flask" || item.rarity === "unique" || item.veryRare) continue;
    const level = item.itemLevel || 1;
    if (level < min || level > max) continue;
    list.push(item);
  }
  list.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return list;
}

function makeOffer(vendor, base, rarity, pools, rng, uid, prices, potions) {
  const crafted = base.currency
    ? { rarity: "common", itemLevel: base.itemLevel || 1, name: base.name, affixes: [] }
    : base.slot === "flask"
      ? rarity === "magic" && potions
        ? rollPotionCraft(base, rng, potions)
        : { rarity: "common", itemLevel: base.itemLevel || 1, name: base.name, affixes: [] }
      : rollCrafted(base, rarity, rng, pools, base.itemLevel || 1);
  const item = createInstance(base, {
    uid: uid(),
    rarity: crafted.rarity,
    name: crafted.name,
    itemLevel: crafted.itemLevel,
    affixes: crafted.affixes,
    rng,
    maxLink: vendor.maxLink || 0,
  });
  if (base.slot === "flask") stampFlask(item, base, potions);
  return {
    offerId: `${vendor.id}:${item.uid}`,
    price: buyPrice(item, prices),
    item,
  };
}
