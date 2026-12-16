// Act vendors. Stock is rolled per player. Prices are gold, not respec tokens.
// A town of a later act picks up its vendor as soon as that town exists.

import { createInstance } from "./equipment.js";
import { rollCrafted } from "./itemgen.js";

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

export function rollStock(vendor, itemsById, pools, rng, uid, prices) {
  const pool = vendorPool(itemsById, vendor);
  const offers = [];
  const flask = itemsById.life_flask;
  if (flask) offers.push(makeOffer(vendor, flask, "common", pools, rng, uid, prices));
  const count = vendor?.count || 12;
  let guard = 0;
  while (offers.length < count && pool.length && guard < 80) {
    guard += 1;
    const base = pool[Math.floor(rng() * pool.length) % pool.length];
    let rarity = rollRarity(vendor, rng);
    const level = base.itemLevel || 1;
    if (rarity === "rare" && vendor.rareItemLevelMax != null && level > vendor.rareItemLevelMax) rarity = "magic";
    offers.push(makeOffer(vendor, base, rarity, pools, rng, uid, prices));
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

function makeOffer(vendor, base, rarity, pools, rng, uid, prices) {
  const crafted = base.slot === "flask" || base.currency
    ? { rarity: "common", itemLevel: base.itemLevel || 1, name: base.name, affixes: [] }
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
  return {
    offerId: `${vendor.id}:${item.uid}`,
    price: buyPrice(item, prices),
    item,
  };
}
