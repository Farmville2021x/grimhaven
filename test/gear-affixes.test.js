import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mulberry32 } from "../shared/rng.js";
import { describeItem, normalizeItem } from "../client/inventory-model.js";
import { openAccounts } from "../server/accounts.js";
import { loadDefs } from "../server/defs.js";
import { applyGearToWeapon, createInstance, publicItem, savedItem, summarizeGear } from "../server/equipment.js";
import { fillMissingAffixes, legalAffixCount, poolCount, rollCrafted } from "../server/itemgen.js";
import { applyRolls, rollLoot, rollUniqueAffixes } from "../server/loot.js";
import { rollStock } from "../server/vendor.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function gearBases(defs) {
  return defs.items.filter((item) => {
    if (!item || item.currency || item.stackable || item.type === "gem") return false;
    if (item.rarity === "unique" || item.veryRare) return false;
    if (item.slot === "flask" || item.flask) return false;
    return item.equip === "weapon" || Boolean(item.slot);
  });
}

function assertRolled(item, rarity) {
  assert.equal(item.rarity, rarity);
  assert.ok(legalAffixCount(rarity, item.affixes.length), `${item.baseId || item.itemId} ${rarity} rolled ${item.affixes.length}`);
  for (const affix of item.affixes) {
    assert.ok(affix.id, "affix id");
    assert.ok(affix.text, "affix text");
    assert.equal(affix.text.includes("{value}"), false, affix.text);
    assert.ok(affix.kind === "prefix" || affix.kind === "suffix" || affix.kind === "unique");
  }
  if (rarity === "rare") {
    const prefixes = item.affixes.filter((affix) => affix.kind === "prefix").length;
    const suffixes = item.affixes.filter((affix) => affix.kind === "suffix").length;
    assert.ok(prefixes <= 4 && suffixes <= 4, `${prefixes} prefixes, ${suffixes} suffixes`);
  }
}

test("every gear base can roll Magic and Rare affixes at low and high item levels", () => {
  const defs = loadDefs(root);
  const bases = gearBases(defs);
  assert.ok(bases.length >= 20, `only ${bases.length} gear bases`);
  for (const base of bases) {
    for (const level of [1, 8, 20, 45, 90]) {
      const pools = poolCount(base, defs.gearAffixes, level);
      assert.ok(pools.prefixes + pools.suffixes >= 2, `${base.id} has too few affixes at ${level}`);
      for (const rarity of ["magic", "rare"]) {
        for (let seed = 1; seed <= 8; seed++) {
          const crafted = rollCrafted(base, rarity, mulberry32(seed * 17 + level), defs.gearAffixes, level);
          assertRolled({ ...crafted, baseId: base.id }, rarity);
          assert.notEqual(crafted.name, "");
        }
      }
    }
  }
});

test("vendor Magic and Rare stock always carries its affixes", () => {
  const defs = loadDefs(root);
  const vendor = defs.vendors.vendors.find((row) => row.act === 2) || defs.vendors.vendors[0];
  const rng = mulberry32(21);
  let seq = 0;
  let magic = 0;
  let rare = 0;
  for (let n = 0; n < 40; n++) {
    const stock = rollStock(vendor, defs.itemsById, defs.gearAffixes, rng, () => `v${seq++}`, defs.vendors.prices, defs.potions);
    for (const offer of stock.offers) {
      if (offer.item.rarity === "magic" && defs.itemsById[offer.item.baseId]?.slot !== "flask") {
        magic += 1;
        assertRolled(offer.item, "magic");
      }
      if (offer.item.rarity === "rare") {
        rare += 1;
        assertRolled(offer.item, "rare");
      }
    }
  }
  assert.ok(magic > 0, "vendor sold a magic item");
  assert.ok(rare > 0, "vendor sold a rare item");
});

test("monster Magic, Rare, and Unique drops roll affixes and keep them through pickup", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const rng = mulberry32(7);
  const rates = {
    gearChance: 1,
    gearCount: 3,
    tiers: { common: 0, magic: 50, rare: 50 },
    uniqueMultiplier: 1,
    ancientCoin: 0,
    potionChance: 0,
  };
  const table = {
    rates,
    uniques: [{ itemId: "shadowfang", oneIn: 1 }],
  };
  let magic = 0;
  let rare = 0;
  let unique = 0;
  for (let n = 0; n < 40; n++) {
    const drops = rollLoot(table, defs.itemsById, rng, {
      monsterRarity: "rare",
      monsterLevel: 12,
      gearAffixes: defs.gearAffixes,
      rarityBonus: rates,
    });
    for (const drop of drops) {
      const def = defs.itemsById[drop.itemId];
      if (!def || def.equip !== "weapon" || def.rarity === "unique") {
        if (def?.rarity === "unique") {
          unique += 1;
          assert.ok(drop.rolls.length >= 1, drop.itemId);
          assert.equal(drop.affixes.length, drop.rolls.length, drop.itemId);
          assert.equal(drop.rarity, "unique");
        }
        continue;
      }
      if (drop.rarity === "magic") {
        magic += 1;
        assertRolled(drop, "magic");
      }
      if (drop.rarity === "rare") {
        rare += 1;
        assertRolled(drop, "rare");
      }
    }
  }
  assert.ok(magic > 0 && rare > 0 && unique > 0, `magic ${magic} rare ${rare} unique ${unique}`);

  const magicDrop = rollLoot(table, defs.itemsById, mulberry32(3), {
    monsterLevel: 10,
    gearAffixes: defs.gearAffixes,
    rarityBonus: { ...rates, tiers: { common: 0, magic: 100, rare: 0 } },
  }).find((drop) => drop.rarity === "magic");
  assert.ok(magicDrop);
  assert.equal(world.debug.giveDrop(player.id, magicDrop), true);
  const picked = player.inventory.find((item) => item.baseId === magicDrop.itemId && item.rarity === "magic");
  assert.ok(picked);
  assert.deepEqual(picked.affixes.map((affix) => affix.text), magicDrop.affixes.map((affix) => affix.text));
  const snap = world.snapshotFor(player.id);
  const bag = snap.you.inventory.find((row) => row.item?.uid === picked.uid);
  assert.equal(bag.item.affixes.length, magicDrop.affixes.length);
});

test("picking up a crafted drop keeps the same affixes in the pack and on the wire", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Bea");
  world.chooseClass(player.id, "knight");
  const drop = {
    itemId: "iron_sword",
    qty: 1,
    rarity: "magic",
    itemLevel: 9,
    name: "Heavy Iron Sword of Haste",
    affixes: [
      { id: "increased_damage", kind: "prefix", stat: "damagePct", value: 8, text: "+8% increased damage", active: true, name: "Heavy" },
      { id: "attack_speed", kind: "suffix", stat: "attackSpeedPct", value: 4, text: "+4% attack speed", active: true, name: "of Haste" },
    ],
  };
  assert.equal(world.debug.giveDrop(player.id, drop), true);
  const generated = player.inventory.find((item) => item.baseId === "iron_sword");
  assert.equal(generated.affixes.length, 2);
  assert.equal(generated.affixes[0].text, "+8% increased damage");
  assert.equal(generated.name, "Heavy Iron Sword of Haste");

  const rareDrop = rollLoot(
    { rates: { gearChance: 1, gearCount: 1, tiers: { rare: 100 }, uniqueMultiplier: 0, ancientCoin: 0 } },
    defs.itemsById,
    mulberry32(11),
    { monsterLevel: 18, gearAffixes: defs.gearAffixes },
  ).find((row) => row.rarity === "rare");
  assert.ok(rareDrop);
  assertRolled(rareDrop, "rare");

  const uniqueRolls = rollUniqueAffixes(defs.itemsById.shadowfang, mulberry32(5));
  const uniqueItem = createInstance(defs.itemsById.shadowfang, {
    uid: "uniq1",
    rolls: uniqueRolls,
    rarity: "unique",
    itemLevel: 14,
  });
  assert.equal(uniqueItem.affixes.length, uniqueRolls.length);
  assert.ok(uniqueItem.affixes.every((affix) => affix.text));

  const wired = publicItem(generated);
  assert.equal(wired.affixes.length, generated.affixes.length);
  assert.equal(wired.affixes[0].text, generated.affixes[0].text);
  const saved = savedItem(generated);
  assert.equal(saved.affixes.length, generated.affixes.length);

  const tip = describeItem(normalizeItem({ ...wired, id: wired.baseId }, defs.itemsById));
  for (const affix of generated.affixes) {
    assert.ok(tip.lines.includes(affix.text), affix.text);
  }
  assert.equal(tip.color, "#3d8bff");
});

test("saved Magic and Rare items keep affixes, and blank catalog blues are repaired on load", async () => {
  const defs = loadDefs(root);
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Affix_1", "secret12", "Cora");
  const world = createWorld(defs);
  const player = world.addPlayer("Cora", { ...created.character, accountId: created.accountId });
  world.chooseClass(player.id, "knight");
  world.debug.give(player.id, "iron_sword", 1);
  const sword = player.inventory.find((item) => item.baseId === "iron_sword");
  assertRolled(sword, "magic");
  const kept = sword.affixes.map((affix) => affix.text);

  const blob = world.exportCharacter(player.id);
  const savedSword = blob.inventory.grid.find((item) => item.baseId === "iron_sword" || item.itemId === "iron_sword");
  assert.ok(savedSword.affixes.length >= 1);
  savedSword.affixes = [];
  savedSword.name = "Iron Sword";
  await accounts.save({ ...blob, inventory: blob.inventory });

  const loaded = await accounts.login("Affix_1", "secret12");
  const again = createWorld(defs);
  const back = again.addPlayer("Ignored", { ...loaded.character, accountId: loaded.accountId });
  const repaired = back.inventory.find((item) => item.baseId === "iron_sword");
  assert.ok(repaired, "repaired sword");
  assertRolled(repaired, "magic");
  assert.ok(kept.length >= 1);
});

test("equipped Magic, Rare, and Unique affixes change character stats", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Dane");
  world.chooseClass(player.id, "knight");
  const beforeLife = player.maxHp;
  const beforeDamage = player.gear?.addedDamage || 0;

  world.debug.give(player.id, "copper_ring", 1);
  const ring = player.inventory.find((item) => item.baseId === "copper_ring");
  ring.rarity = "magic";
  ring.affixes = [{ id: "max_life", kind: "prefix", stat: "maxLife", value: 20, text: "+20 maximum life", active: true }];
  ring.name = "Stalwart Copper Ring";
  assert.equal(world.equipToSlot(player.id, { from: ring.uid, slot: "ring1" }).ok, true);
  assert.equal(player.equipment.ring1.affixes[0].value, 20);
  assert.ok(player.maxHp >= beforeLife + 20, `life ${player.maxHp} from ${beforeLife}`);

  world.debug.give(player.id, "rusted_cuirass", 1);
  const body = player.inventory.find((item) => item.baseId === "rusted_cuirass");
  body.rarity = "rare";
  body.affixes = [
    { id: "armour_flat", kind: "prefix", stat: "armour", value: 15, text: "+15 Armour", active: true },
    { id: "max_life", kind: "prefix", stat: "maxLife", value: 10, text: "+10 maximum life", active: true },
    { id: "life_regen", kind: "suffix", stat: "lifeRegen", value: 1, text: "+1 life regenerated per second", active: true },
    { id: "defence_pct", kind: "prefix", stat: "defencePct", value: 10, text: "+10% increased defence", active: true },
  ];
  assert.equal(world.equipToSlot(player.id, { from: body.uid, slot: "body" }).ok, true);
  const gear = summarizeGear(player.equipment, defs.itemsById);
  assert.ok(gear.armour >= 35, `armour ${gear.armour}`);
  assert.ok(gear.maxLife >= 30, `life ${gear.maxLife}`);
  assert.equal(gear.lifeRegen, 1);

  const weapon = applyGearToWeapon({ ...defs.itemsById.rusty_sword }, {
    damagePct: 10,
    addedDamage: 3,
    meleeDamagePct: 8,
    attackSpeedPct: 10,
  });
  assert.ok(weapon.damage > defs.itemsById.rusty_sword.damage);
  assert.ok(weapon.cooldown < defs.itemsById.rusty_sword.cooldown);

  const unique = applyRolls(defs.itemsById.shadowfang, [{ active: true, applies: "moreDamage", value: 20 }]);
  assert.ok(unique.damage > defs.itemsById.shadowfang.damage);
  assert.ok(beforeDamage >= 0);
});

test("blank Magic gear is filled instead of staying empty", () => {
  const defs = loadDefs(root);
  const item = { rarity: "rare", itemLevel: 16, affixes: [], name: "Paired Sabers" };
  fillMissingAffixes(item, defs.itemsById.paired_sabers, defs.gearAffixes, mulberry32(4));
  assertRolled(item, "rare");
  assert.match(item.name, /Paired Sabers/);
});
