import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { mulberry32 } from "../shared/rng.js";
import { isSafeTile, isSolid } from "../shared/tiles.js";
import { openAccounts } from "../server/accounts.js";
import { loadDefs } from "../server/defs.js";
import { rollLoot, rollUniqueAffixes } from "../server/loot.js";
import { bandIndex } from "../server/itemgen.js";
import { rollPotionAffixes } from "../server/potions.js";
import { rollStock } from "../server/vendor.js";
import { slowPlayer } from "../server/behaviors.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function unsafeSpot(map) {
  const onExit = (col, row) =>
    (map.exits || []).some((ex) => col >= ex.col && col < ex.col + ex.w && row >= ex.row && row < ex.row + ex.h);
  for (let row = 2; row < map.rows - 2; row++) {
    for (let col = 2; col < map.cols - 2; col++) {
      const tile = map.tiles[row * map.cols + col];
      if (!isSolid(tile) && !isSafeTile(tile) && !onExit(col, row)) {
        return { x: (col + 0.5) * map.tileSize, y: (row + 0.5) * map.tileSize };
      }
    }
  }
  throw new Error("no open ground");
}

function equipFlask(world, player, itemId, slot = "flask1") {
  world.debug.give(player.id, itemId, 1);
  const item = player.inventory.find((entry) => entry.itemId === itemId || entry.baseId === itemId);
  assert.equal(world.equipToSlot(player.id, { from: item.uid, slot }).ok, true);
  return player.equipment[slot];
}

test("a flask spends charges, heals over time, and waits out its cooldown", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.debug.enter(player.id, "graveyard");
  const spot = unsafeSpot(world.debug.zone("graveyard").map);
  world.debug.place(player.id, spot.x, spot.y);
  const flask = equipFlask(world, player, "life_flask");
  assert.equal(flask.charges, 30);
  assert.equal(flask.maxCharges, 30);
  assert.equal(flask.useCost, 10);
  player.hp = 20;
  const drank = world.useFlask(player.id, "flask1");
  assert.equal(drank.ok, true);
  assert.equal(flask.charges, 20);
  assert.equal(player.hp, 20);
  const blocked = world.useFlask(player.id, "flask1");
  assert.equal(blocked.ok, false);
  assert.equal(flask.charges, 20);
  const before = player.hp;
  world.step(0.5);
  const gained = player.hp - before;
  assert.ok(gained > 5 && gained < 12, `gained ${gained}`);
  world.step(2);
  player.hp = 20;
  assert.equal(world.useFlask(player.id, "flask1").ok, true);
  assert.equal(flask.charges, 10);
  flask.charges = 5;
  player.flaskReady.flask1 = 0;
  assert.equal(world.useFlask(player.id, "flask1").ok, false);
  assert.equal(flask.charges, 5);
});

test("kills put charges back, and they stop at the flask's maximum", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  const flask = equipFlask(world, player, "life_flask");
  flask.charges = 10;
  const rat = world.debug.enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world.debug.hurtEnemy(rat.id, 99999, player.id);
  assert.equal(flask.charges, 14);
  flask.charges = flask.maxCharges - 1;
  const another = world.debug.enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world.debug.hurtEnemy(another.id, 99999, player.id);
  assert.equal(flask.charges, flask.maxCharges);
});

test("magic flask effects last only while the sip is active", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  world.debug.enter(player.id, "graveyard");
  const spot = unsafeSpot(world.debug.zone("graveyard").map);
  world.debug.place(player.id, spot.x, spot.y);
  const flask = equipFlask(world, player, "life_flask");
  flask.affixes = [
    { id: "flask_armour", kind: "prefix", stat: "flaskArmour", value: 500, text: "+500 Armour", active: true },
    { id: "flask_instant", kind: "prefix", stat: "flaskInstant", value: 40, text: "40% instant", active: true },
  ];
  player.hp = 30;
  assert.equal(world.useFlask(player.id, "flask1").ok, true);
  assert.equal(player.hp, 50);
  assert.equal(player.flaskBuff.armour, 500);
  const before = player.hp;
  world.debug.hurtPlayer(player.id, 40);
  const taken = before - player.hp;
  assert.ok(taken < 40 && taken > 0, `taken ${taken}`);
  world.step(4);
  assert.equal(player.flaskBuff.armour, 0);
  const open = player.hp;
  world.debug.hurtPlayer(player.id, 40);
  assert.ok(open - player.hp > taken);
});

test("a mana flask refills mana, and slow immunity blocks a slow", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "mage");
  assert.equal(player.maxMana, 36);
  assert.equal(player.mana, 36);
  world.debug.enter(player.id, "graveyard");
  const spot = unsafeSpot(world.debug.zone("graveyard").map);
  world.debug.place(player.id, spot.x, spot.y);
  world.debug.resetCombat(player.id);
  const before = player.mana;
  world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null });
  world.step(0.05);
  assert.ok(before - player.mana > 7 && before - player.mana < 9, `mana ${player.mana} from ${before}`);

  world.handleInput(player.id, { attack: false, aim: 0, focusId: null, moveTo: null });
  world.debug.resetCombat(player.id);
  const flask = equipFlask(world, player, "mana_flask", "flask2");
  flask.affixes = [{ id: "flask_slow", kind: "suffix", stat: "flaskSlowImmune", value: 1, text: "Immune to slow", active: true }];
  player.mana = 0;
  assert.equal(world.useFlask(player.id, "flask2").ok, true);
  world.step(1);
  assert.ok(player.mana > 5, `mana after sip ${player.mana}`);
  slowPlayer(player, 3, 0.4);
  assert.equal(player.status?.slow || 0, 0);
});

test("magic flasks roll at most one prefix and one suffix", () => {
  const defs = loadDefs(root);
  const rng = mulberry32(7);
  let one = 0;
  let two = 0;
  for (let i = 0; i < 300; i++) {
    const level = i % 2 === 0 ? 8 : 60;
    const affixes = rollPotionAffixes(level, defs.potions, rng);
    const prefixes = affixes.filter((affix) => affix.kind === "prefix");
    const suffixes = affixes.filter((affix) => affix.kind === "suffix");
    assert.ok(prefixes.length <= 1 && suffixes.length <= 1, affixes.map((affix) => affix.id).join(","));
    assert.ok(affixes.length >= 1 && affixes.length <= 2);
    if (affixes.length === 1) one += 1;
    if (affixes.length === 2) two += 1;
    for (const affix of affixes) {
      const row = [...defs.potions.prefixes, ...defs.potions.suffixes].find((entry) => entry.id === affix.id);
      const band = bandIndex(level);
      const ranges = [row.bands[band], band > 0 ? row.bands[band - 1] : null].filter((range) => Array.isArray(range));
      assert.ok(ranges.some((range) => affix.value >= range[0] && affix.value <= range[1]), `${affix.id} ${affix.value}`);
      if (row.active) assert.equal(affix.text.includes("Not active yet"), false);
      else assert.match(affix.text, /^Not active yet:/);
    }
  }
  assert.ok(one > 20 && two > 20, `one ${one} two ${two}`);
});

test("unique flasks roll inside their ranges, and inactive lines say so", () => {
  const defs = loadDefs(root);
  const ids = [
    "bloodgroove_tonic",
    "twinflash_draught",
    "fletchers_philter",
    "cinder_measure",
    "grave_milk",
    "wardens_reserve",
    "ashen_ward",
    "kingsblood",
  ];
  for (const id of ids) {
    const item = defs.itemsById[id];
    assert.equal(item.rarity, "unique");
    assert.equal(item.slot, "flask");
    assert.equal(item.veryRare, true);
    const seen = new Set();
    for (let seed = 1; seed <= 25; seed++) {
      const rolls = rollUniqueAffixes(item, mulberry32(seed));
      assert.equal(rolls.length, item.affixes.length, id);
      for (const roll of rolls) {
        const affix = item.affixes.find((row) => row.id === roll.id);
        assert.ok(roll.value >= affix.min && roll.value <= affix.max, `${id} ${roll.id} ${roll.value}`);
        if (affix.active) {
          assert.equal(roll.active, true);
          assert.equal(roll.text.includes("Not active yet"), false);
          seen.add(`${roll.id}:${roll.value}`);
        } else {
          assert.equal(roll.active, false);
          assert.match(roll.text, /^Not active yet:/);
        }
      }
    }
    assert.ok(seen.size >= 2, id);
  }
  assert.equal(defs.lootTables.bandit.uniques.find((row) => row.itemId === "bloodgroove_tonic").oneIn, 53000);
  assert.equal(defs.lootTables.bandit.uniques.find((row) => row.itemId === "cinder_measure").oneIn, 69000);
  assert.equal(defs.lootTables.crypt_warden.uniques.find((row) => row.itemId === "grave_milk").oneIn, 1900);
  assert.equal(defs.lootTables.crypt_warden.uniques.find((row) => row.itemId === "kingsblood").oneIn, 8000);
});

test("an active unique roll changes the sip, and sword hits restore life", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  world.debug.enter(player.id, "graveyard");
  const spot = unsafeSpot(world.debug.zone("graveyard").map);
  world.debug.place(player.id, spot.x, spot.y);
  world.debug.give(player.id, "kingsblood", 1);
  const tonic = player.inventory.find((item) => item.itemId === "kingsblood");
  tonic.rolls = [{ id: "heal_more", value: 100, active: true, applies: "flaskHealMore", text: "Restores 100% more life." }];
  tonic.affixes = [];
  assert.equal(world.equipToSlot(player.id, { from: tonic.uid, slot: "flask1" }).ok, true);
  player.hp = 10;
  assert.equal(world.useFlask(player.id, "flask1").ok, true);
  const before = player.hp;
  world.step(1);
  assert.ok(player.hp - before > 25, `kingsblood gained ${player.hp - before}`);

  world.debug.give(player.id, "bloodgroove_tonic", 1);
  const groove = player.inventory.find((item) => item.itemId === "bloodgroove_tonic");
  groove.rolls = [{ id: "life_on_hit", value: 9, active: true, applies: "flaskLifeOnHit", style: "sword", text: "Sword hits restore 9 life." }];
  groove.affixes = [];
  assert.equal(world.equipToSlot(player.id, { from: groove.uid, slot: "flask2" }).ok, true);
  player.flaskReady.flask2 = 0;
  player.hp = 40;
  assert.equal(world.useFlask(player.id, "flask2").ok, true);
  for (const effect of player.flaskEffects) {
    effect.lifeLeft = 0;
    effect.lifePerSec = 0;
  }
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  rat.x = player.x + 30;
  rat.y = player.y;
  rat.hp = rat.maxHp;
  const hp = player.hp;
  world.debug.resetCombat(player.id);
  world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null });
  world.step(0.2);
  assert.ok(player.hp > hp, `life on hit ${player.hp} from ${hp}`);
});

test("Mira sells a life flask a new character can afford, plus magic flasks", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  const gold = player.inventory.find((item) => item.itemId === "gold");
  assert.equal(gold.qty, 24);
  const offers = player.vendorStocks.mira.offers;
  const life = offers.find((offer) => offer.item.baseId === "life_flask");
  assert.equal(life.item.rarity, "common");
  assert.ok(life.price <= gold.qty, `price ${life.price}`);
  assert.equal(life.item.charges, life.item.maxCharges);
  const magic = offers.filter((offer) => offer.item.rarity === "magic" && defs.itemsById[offer.item.baseId]?.slot === "flask");
  assert.ok(magic.length >= 1);
  for (const offer of magic) {
    const prefixes = offer.item.affixes.filter((affix) => affix.kind === "prefix").length;
    const suffixes = offer.item.affixes.filter((affix) => affix.kind === "suffix").length;
    assert.ok(prefixes <= 1 && suffixes <= 1);
    assert.ok(offer.item.affixes.length <= 2);
  }
  assert.ok(offers.some((offer) => offer.item.baseId === "mana_flask" && offer.item.rarity === "common"));
  assert.equal(offers.some((offer) => defs.itemsById[offer.item.baseId]?.slot === "flask" && offer.item.rarity === "rare"), false);
  assert.equal(offers.some((offer) => defs.itemsById[offer.item.baseId]?.slot === "flask" && offer.item.rarity === "unique"), false);

  const osric = defs.vendors.vendors.find((vendor) => vendor.act === 2);
  const rng = mulberry32(3);
  let seq = 0;
  let sawMedium = false;
  for (let n = 0; n < 20; n++) {
    const stock = rollStock(osric, defs.itemsById, defs.gearAffixes, rng, () => `p${seq++}`, defs.vendors.prices, defs.potions);
    for (const offer of stock.offers) {
      const base = defs.itemsById[offer.item.baseId];
      if (base?.slot !== "flask") continue;
      assert.notEqual(offer.item.rarity, "unique");
      assert.ok((base.itemLevel || 1) <= osric.itemLevelMax);
      if (base.tier === "medium") sawMedium = true;
      if (base.tier === "divine" || base.tier === "large") assert.fail(base.id);
    }
  }
  assert.equal(sawMedium, true);
});

test("flask charges are saved with the account", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Flask_1", "secret12", "Ada");
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada", { ...created.character, accountId: created.accountId });
  const flask = equipFlask(world, player, "life_flask");
  flask.charges = 7;
  const blob = world.exportCharacter(player.id);
  assert.equal(blob.inventory.equipment.flask1.charges, 7);
  await accounts.save(blob);
  const loaded = await accounts.login("Flask_1", "secret12");
  const again = createWorld(loadDefs(root));
  const back = again.addPlayer("Ada", { ...loaded.character, accountId: loaded.accountId });
  assert.equal(back.equipment.flask1.charges, 7);
  assert.equal(back.equipment.flask1.maxCharges, 30);
});

test("potions drop from monsters, and grave rats still drop no uniques", () => {
  const defs = loadDefs(root);
  function tally(tableName, rarity, level, kills, seed) {
    const rng = mulberry32(seed);
    let potions = 0;
    let magic = 0;
    let uniques = 0;
    const tiers = {};
    for (let i = 0; i < kills; i++) {
      const drops = rollLoot(defs.lootTables[tableName], defs.itemsById, rng, {
        monsterRarity: rarity,
        affixCount: 0,
        rarityBonus: defs.lootRarity[rarity],
        monsterLevel: level,
        potions: defs.potions,
      });
      for (const drop of drops) {
        const item = defs.itemsById[drop.itemId];
        if (!item) continue;
        if (item.rarity === "unique") {
          uniques += 1;
          assert.notEqual(tableName, "grave_rat");
        }
        if (item.slot === "flask" && item.rarity !== "unique") {
          potions += 1;
          if (drop.rarity === "magic") {
            magic += 1;
            const prefixes = (drop.affixes || []).filter((affix) => affix.kind === "prefix").length;
            const suffixes = (drop.affixes || []).filter((affix) => affix.kind === "suffix").length;
            assert.ok(prefixes <= 1 && suffixes <= 1);
          }
          tiers[item.tier] = (tiers[item.tier] || 0) + 1;
        }
      }
    }
    return { potions, magic, uniques, tiers, kills };
  }

  const rats = tally("grave_rat", "common", 1, 8000, 11);
  assert.equal(rats.uniques, 0);
  assert.ok(rats.potions > 700 && rats.potions < 1300, `rat potions ${rats.potions}`);
  assert.ok(rats.tiers.small === rats.potions);
  const ratMagic = rats.magic / rats.potions;
  assert.ok(ratMagic > 0.12 && ratMagic < 0.34, `rat magic share ${ratMagic}`);

  const rareRats = tally("grave_rat", "rare", 9, 2000, 12);
  assert.equal(rareRats.uniques, 0);
  assert.ok(rareRats.potions > 900, `rare rat potions ${rareRats.potions}`);

  const bandits = tally("bandit", "common", 30, 4000, 13);
  assert.equal(bandits.tiers.large, bandits.potions);
  assert.equal(bandits.tiers.small || 0, 0);
  assert.equal(bandits.tiers.divine || 0, 0);
  const endgame = tally("bandit", "common", 90, 500, 14);
  assert.equal(endgame.tiers.divine, endgame.potions);
});
