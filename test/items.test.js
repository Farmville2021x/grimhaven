import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { mulberry32 } from "../shared/rng.js";
import { openAccounts } from "../server/accounts.js";
import { loadDefs } from "../server/defs.js";
import { isSafeTile, isSolid } from "../shared/tiles.js";
import { getLinkedGems, rollLinks, rollSockets, socketCap } from "../server/sockets.js";
import { placeTownVendor, rollStock } from "../server/vendor.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const STARTERS = {
  knight: "rusty_sword",
  reaver: "twin_daggers",
  ranger: "hunters_bow",
  mage: "ash_staff",
  necromancer: "grave_charm",
};

function weaponIds(player) {
  const ids = [];
  for (const item of player.inventory) {
    if (item.itemId && ["rusty_sword", "twin_daggers", "hunters_bow", "ash_staff", "grave_charm", "oaken_maul", "iron_sword"].includes(item.itemId)) {
      ids.push(item.itemId);
    }
  }
  const held = player.equipment?.mainHand;
  if (held?.itemId) ids.push(held.itemId);
  return ids;
}

test("an existing pack is not handed starter flasks", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada", {
    name: "Ada",
    level: 3,
    inventory: {
      grid: [{ itemId: "gold", qty: 3, x: 0, y: 0 }],
      equipment: {},
    },
  });
  assert.equal(player.equipment.flask1, null);
  assert.equal(player.equipment.flask2, null);
  assert.equal(player.inventory.find((item) => item.itemId === "gold").qty, 3);
  assert.equal(player.level, 3);
});

test("each class starts with only its own weapon", () => {
  const world = createWorld(loadDefs(root));
  for (const [classId, weaponId] of Object.entries(STARTERS)) {
    const player = world.addPlayer(classId);
    assert.equal(player.weaponId, null);
    assert.equal(world.chooseClass(player.id, classId).ok, true);
    assert.equal(player.weaponId, weaponId);
    assert.equal(player.equipment.mainHand.baseId, weaponId);
    assert.deepEqual(weaponIds(player), [weaponId]);
    const gold = player.inventory.find((item) => item.itemId === "gold");
    assert.equal(gold.qty, 24);
    assert.equal(player.equipment.flask1?.itemId, "life_flask");
    assert.equal(player.equipment.flask2?.itemId, "mana_flask");
    assert.equal(player.equipment.flask1.charges, player.equipment.flask1.maxCharges);
    assert.ok(player.equipment.flask1.flaskLife > 0);
    assert.ok(player.equipment.flask2.flaskMana > 0);
    assert.equal(player.equipment.flask3, null);
    assert.equal(player.equipment.flask4, null);
    assert.equal(player.equipment.flask5, null);
  }
});

test("Bram does not hand out the other weapons", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "ranger");
  const bram = world.debug.map.npcs.find((npc) => npc.id === "bram");
  world.debug.place(player.id, bram.x, bram.y);
  world.handleInput(player.id, { interact: true, attack: false, up: false, down: false, left: false, right: false });
  world.step(0.05);
  const text = world.consumeEvents().filter((event) => event.kind === "chat").map((event) => event.text).join("\n");
  assert.match(text, /one weapon|your path/i);
  assert.equal(player.weaponId, "hunters_bow");
  assert.deepEqual(weaponIds(player), ["hunters_bow"]);
});

test("vendor stock follows the act, and leaving town refreshes it", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const mira = player.vendorStocks.mira;
  assert.ok(mira.offers.length >= 8);
  for (const offer of mira.offers) {
    assert.notEqual(offer.item.rarity, "rare");
    assert.notEqual(offer.item.rarity, "unique");
    if (offer.item.rarity === "magic") assert.ok(offer.item.affixes.length >= 1 && offer.item.affixes.length <= 2);
    const longest = Math.max(0, ...(offer.item.links || []).map((group) => group.length));
    assert.ok(longest <= 4);
  }
  assert.ok(mira.offers.some((offer) => offer.item.baseId === "life_flask"));

  const before = mira.offers.map((offer) => offer.offerId).join(",");
  for (let i = 0; i < 10; i++) world.step(0.05);
  assert.equal(player.vendorStocks.mira.offers.map((offer) => offer.offerId).join(","), before);

  world.debug.enter(player.id, "graveyard");
  world.debug.enter(player.id, "grimhaven");
  const after = player.vendorStocks.mira.offers.map((offer) => offer.offerId).join(",");
  assert.notEqual(after, before);

  const act2 = defs.vendors.vendors.find((vendor) => vendor.act === 2);
  let sawRare = false;
  const rng = mulberry32(99);
  let seq = 0;
  for (let n = 0; n < 30; n++) {
    const stock = rollStock(act2, defs.itemsById, defs.gearAffixes, rng, () => `u${seq++}`, defs.vendors.prices);
    for (const offer of stock.offers) {
      assert.ok(["common", "magic", "rare"].includes(offer.item.rarity));
      if (offer.item.rarity === "rare") {
        sawRare = true;
        assert.ok((offer.item.itemLevel || 1) <= 20);
        assert.ok(offer.item.affixes.length >= 4 && offer.item.affixes.length <= 8);
        const prefixes = offer.item.affixes.filter((affix) => affix.kind === "prefix").length;
        const suffixes = offer.item.affixes.filter((affix) => affix.kind === "suffix").length;
        assert.ok(prefixes <= 4 && suffixes <= 4);
      }
      if (offer.item.rarity === "magic") assert.ok(offer.item.affixes.length >= 1 && offer.item.affixes.length <= 2);
    }
  }
  assert.equal(sawRare, true);

  const fake = { tileSize: 32, npcs: [] };
  placeTownVendor(fake, { id: "later", kind: "town", act: 2 }, defs.vendors);
  assert.equal(fake.npcs[0].id, "osric");
  assert.equal(fake.npcs[0].role, "vendor");
});

function unsafeSpot(map) {
  for (let row = 2; row < map.rows - 2; row++) {
    for (let col = 2; col < map.cols - 2; col++) {
      const tile = map.tiles[row * map.cols + col];
      if (!isSolid(tile) && !isSafeTile(tile)) {
        return { x: (col + 0.5) * map.tileSize, y: (row + 0.5) * map.tileSize };
      }
    }
  }
  throw new Error("no open ground");
}

test("buying spends gold and selling pays less", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const vendor = world.debug.map.npcs.find((npc) => npc.role === "vendor");
  world.debug.place(player.id, vendor.x, vendor.y);
  const flask = player.vendorStocks.mira.offers.find((offer) => offer.item.baseId === "life_flask");
  const before = player.inventory.find((item) => item.itemId === "gold").qty;
  assert.ok(flask.price <= before);
  assert.equal(world.vendorBuy(player.id, flask.offerId).ok, true);
  const afterBuy = player.inventory.find((item) => item.itemId === "gold").qty;
  assert.equal(afterBuy, before - flask.price);
  assert.equal(player.vendorStocks.mira.offers.some((offer) => offer.offerId === flask.offerId), false);
  const bought = player.inventory.find((item) => item.baseId === "life_flask");
  assert.ok(bought);
  const sold = world.vendorSell(player.id, bought.uid);
  assert.equal(sold.ok, true);
  assert.ok(sold.price < flask.price);
  assert.equal(player.inventory.find((item) => item.itemId === "gold").qty, afterBuy + sold.price);
  assert.equal(world.vendorSell(player.id, player.inventory.find((item) => item.itemId === "gold").uid).ok, false);
});

test("equip and unequip follow the slot rules", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  world.debug.give(player.id, "rusted_cuirass", 1);
  world.debug.give(player.id, "wooden_targe", 1);
  world.debug.give(player.id, "oaken_maul", 1);
  world.debug.give(player.id, "life_flask", 1);
  world.debug.give(player.id, "copper_ring", 1);
  const body = player.inventory.find((item) => item.itemId === "rusted_cuirass");
  assert.equal(body.w, 2);
  assert.equal(body.h, 3);
  assert.equal(world.equipToSlot(player.id, { from: body.uid, slot: "helmet" }).ok, false);
  assert.equal(world.equipToSlot(player.id, { from: body.uid, slot: "body" }).ok, true);
  assert.equal(player.equipment.body.baseId, "rusted_cuirass");
  assert.ok(player.gear.armour >= 20);

  const flask = player.inventory.find((item) => item.itemId === "life_flask");
  assert.equal(world.equipToSlot(player.id, { from: flask.uid, slot: "mainHand" }).ok, false);
  assert.equal(world.equipToSlot(player.id, { from: flask.uid, slot: "flask1" }).ok, true);

  const shield = player.inventory.find((item) => item.itemId === "wooden_targe");
  assert.equal(world.equipToSlot(player.id, { from: shield.uid, slot: "offHand" }).ok, true);
  const maul = player.inventory.find((item) => item.itemId === "oaken_maul");
  assert.equal(world.equipToSlot(player.id, { from: maul.uid, slot: "mainHand" }).ok, false);
  assert.equal(world.unequipItem(player.id, { slot: "offHand", x: 10, y: 4 }).ok, true);
  assert.equal(world.equipToSlot(player.id, { from: maul.uid, slot: "mainHand" }).ok, true);
  assert.equal(player.weaponId, "oaken_maul");
  const shieldAgain = player.inventory.find((item) => item.itemId === "wooden_targe");
  assert.equal(world.equipToSlot(player.id, { from: shieldAgain.uid, slot: "offHand" }).ok, false);

  const ring = player.inventory.find((item) => item.itemId === "copper_ring");
  assert.equal(world.equipToSlot(player.id, { from: ring.uid, slot: "ring1" }).ok, true);
  world.debug.give(player.id, "copper_ring", 1);
  const ring2 = player.inventory.find((item) => item.itemId === "copper_ring");
  assert.equal(world.equipToSlot(player.id, { from: ring2.uid, slot: "ring2" }).ok, true);

  assert.equal(world.moveItem(player.id, { from: player.equipment.body.uid, x: 0, y: 0 }).ok, false);
  const tall = player.inventory.find((item) => (item.h || 1) >= 3);
  if (tall) {
    assert.equal(world.moveItem(player.id, { from: tall.uid, x: 11, y: 4 }).ok, false);
  }
  world.debug.enter(player.id, "graveyard");
  const naked = world.addPlayer("Ben");
  world.chooseClass(naked.id, "knight");
  world.debug.enter(naked.id, "graveyard");
  const spot = unsafeSpot(world.debug.zone("graveyard").map);
  world.debug.place(player.id, spot.x, spot.y);
  world.debug.place(naked.id, spot.x, spot.y);
  const beforeArmour = player.hp;
  const beforeNaked = naked.hp;
  world.debug.hurtPlayer(player.id, 40);
  world.debug.hurtPlayer(naked.id, 40);
  assert.ok(beforeArmour - player.hp < beforeNaked - naked.hp);
});

test("sockets stay inside the caps and links are about 40 percent", () => {
  const defs = loadDefs(root);
  const body = defs.itemsById.rusted_cuirass;
  const sword = defs.itemsById.rusty_sword;
  const ring = defs.itemsById.copper_ring;
  assert.equal(socketCap(ring, 100), 0);
  assert.equal(socketCap(body, 1), 4);
  assert.equal(socketCap(body, 30), 5);
  assert.equal(socketCap(body, 50), 6);
  assert.equal(socketCap(sword, 1), 3);
  assert.equal(socketCap(sword, 15), 4);

  const low = tally(body, 1, 2000);
  assert.equal(low[1] || 0, 0);
  assert.equal(low[5] || 0, 0);
  assert.equal(low[6] || 0, 0);
  assert.ok(low[2] > 0 && low[3] > 0 && low[4] > 0);

  const high = tally(body, 80, 4000);
  const highTotal = 4000;
  assert.ok(Math.abs(high[2] / highTotal - 0.4) < 0.05);
  assert.ok(Math.abs(high[6] / highTotal - 0.03) < 0.02);

  let linked = 0;
  let pairs = 0;
  let six = 0;
  const rolls = 8000;
  for (let n = 0; n < rolls; n++) {
    const groups = rollLinks(6, Math.random, 0);
    const flags = new Array(5).fill(false);
    for (const group of groups) {
      for (let i = 1; i < group.length; i++) flags[group[i] - 1] = true;
      if (group.length === 6) six += 1;
    }
    for (const flag of flags) {
      pairs += 1;
      if (flag) linked += 1;
    }
  }
  assert.ok(Math.abs(linked / pairs - 0.4) < 0.03);
  const sixRate = six / rolls;
  assert.ok(sixRate > 0.004 && sixRate < 0.02);

  const greedy = rollLinks(6, () => 0, 4);
  assert.ok(greedy.length > 0);
  for (const group of greedy) assert.ok(group.length <= 4);
});

function tally(base, itemLevel, times) {
  const counts = {};
  for (let n = 0; n < times; n++) {
    const rolled = rollSockets(base, itemLevel, Math.random, {});
    const count = rolled.sockets.length;
    assert.ok(count >= 2);
    assert.ok(count <= socketCap(base, itemLevel));
    counts[count] = (counts[count] || 0) + 1;
  }
  return counts;
}

test("a gem can be socketed and unsocketed, and linked gems are listed", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const host = player.equipment.mainHand;
  assert.ok(host.sockets.length >= 2);
  host.sockets[0].gem = null;
  const gem = {
    uid: "gem1",
    itemId: "test_gem",
    baseId: "test_gem",
    type: "gem",
    name: "Test Gem",
    rarity: "common",
    w: 1,
    h: 1,
    x: 11,
    y: 4,
    qty: 1,
    affixes: [],
    sockets: [],
    links: [],
  };
  player.inventory.push(gem);
  assert.equal(world.socketGem(player.id, { from: "missing", item: host.uid, socketIndex: 0 }).ok, false);
  const rock = { ...gem, uid: "rock", type: "rock", x: 11, y: 3 };
  player.inventory.push(rock);
  assert.equal(world.socketGem(player.id, { from: "rock", item: host.uid, socketIndex: 0 }).ok, false);
  assert.equal(world.socketGem(player.id, { from: "gem1", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(player.inventory.some((item) => item.uid === "gem1"), false);
  assert.equal(host.sockets[0].gem.uid, "gem1");
  assert.equal(getLinkedGems(host, 0).some((item) => item.uid === "gem1"), true);
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 0, x: 11, y: 4 }).ok, true);
  assert.equal(host.sockets[0].gem, null);
  assert.ok(player.inventory.some((item) => item.uid === "gem1" && item.x === 11 && item.y === 4));
  assert.equal(world.socketGem(player.id, { from: "gem1", item: host.uid, socketIndex: 0 }).ok, true);
  rock.x = 11;
  rock.y = 4;
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 0, x: 11, y: 4 }).ok, false);
});

test("a saved character keeps affixes, sockets, links, and the worn gem", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Gem_1", "secret12", "Ada");
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada", { ...created.character, accountId: created.accountId });
  world.chooseClass(player.id, "knight");
  world.debug.give(player.id, "rusted_cuirass", 1);
  const body = player.inventory.find((item) => item.itemId === "rusted_cuirass");
  body.rarity = "rare";
  body.itemLevel = 12;
  body.name = "Stalwart Rusted Cuirass of Regeneration";
  body.affixes = [{ id: "max_life", kind: "prefix", stat: "maxLife", value: 12, text: "+12 maximum life", active: true }];
  body.sockets = [{ gem: null }, { gem: null }, { gem: null }];
  body.links = [[0, 1]];
  assert.equal(world.equipToSlot(player.id, { from: body.uid, slot: "body" }).ok, true);
  const gem = {
    uid: "gem9",
    itemId: "ruby",
    baseId: "ruby",
    type: "gem",
    name: "Ruby",
    rarity: "common",
    w: 1,
    h: 1,
    qty: 1,
    affixes: [{ id: "added_fire", kind: "prefix", stat: "fire", value: 4, text: "+4 fire", active: false }],
    sockets: [],
    links: [],
  };
  player.inventory.push(gem);
  assert.equal(world.socketGem(player.id, { from: "gem9", item: player.equipment.body.uid, socketIndex: 1 }).ok, true);

  const blob = world.exportCharacter(player.id);
  await accounts.save(blob);
  const loaded = await accounts.login("Gem_1", "secret12");
  assert.equal(loaded.ok, true);
  const again = createWorld(loadDefs(root));
  const back = again.addPlayer("Ignored", { ...loaded.character, accountId: loaded.accountId });
  assert.equal(back.equipment.body.baseId, "rusted_cuirass");
  assert.equal(back.equipment.body.rarity, "rare");
  assert.equal(back.equipment.body.itemLevel, 12);
  assert.equal(back.equipment.body.affixes[0].value, 12);
  assert.equal(back.equipment.body.sockets.length, 3);
  assert.deepEqual(back.equipment.body.links, [[0, 1]]);
  assert.equal(back.equipment.body.sockets[1].gem.name, "Ruby");
  assert.equal(back.equipment.body.sockets[1].gem.affixes[0].value, 4);
  assert.equal(back.equipment.body.sockets[0].gem, null);
  assert.equal(back.weaponId, "rusty_sword");
  const savedAgain = again.exportCharacter(back.id);
  assert.equal(savedAgain.inventory.equipment.body.sockets[1].gem.uid, "gem9");
  assert.ok(savedAgain.inventory.grid.some((item) => item.itemId === "gold"));
});

test("the shop restocks only after a real town exit, including a wake-up", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  const first = offerIds(player);

  player.dead = true;
  world.respawnNow(player.id);
  assert.equal(player.zoneId, "grimhaven");
  assert.equal(offerIds(player), first);

  world.debug.enter(player.id, "graveyard");
  assert.equal(player.zoneId, "graveyard");
  assert.equal(offerIds(player), first);

  world.debug.wake(player.id, "graveyard");
  assert.equal(player.zoneId, "graveyard");
  assert.equal(offerIds(player), first);

  world.debug.wake(player.id, "north_road");
  assert.equal(player.zoneId, "north_road");
  assert.equal(offerIds(player), first);

  world.debug.wake(player.id, "grimhaven");
  assert.equal(player.zoneId, "grimhaven");
  const afterReturn = offerIds(player);
  assert.notEqual(afterReturn, first);

  player.dead = true;
  world.respawnNow(player.id);
  assert.equal(player.zoneId, "grimhaven");
  assert.equal(offerIds(player), afterReturn);

  world.debug.enter(player.id, "crypt");
  player.dead = true;
  world.respawnNow(player.id);
  assert.equal(player.zoneId, "grimhaven");
  assert.notEqual(offerIds(player), afterReturn);
});

function offerIds(player) {
  return player.vendorStocks.mira.offers.map((offer) => offer.offerId).join(",");
}

test("an account keeps the checkpoint and the full pack together", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Wake_1", "secret12", "Ada");
  await accounts.save({
    accountId: created.accountId,
    name: "Ada",
    level: 4,
    xp: 3,
    classId: "knight",
    passives: ["start_knight"],
    inventory: {
      grid: [{ uid: "gold1", itemId: "gold", baseId: "gold", qty: 9, rarity: "common", x: 0, y: 0, w: 1, h: 1, affixes: [], sockets: [], links: [] }],
      equipment: { mainHand: { uid: "sword1", itemId: "rusty_sword", baseId: "rusty_sword", qty: 1, rarity: "common", affixes: [], sockets: [{ gem: null }, { gem: null }], links: [[0, 1]] } },
    },
    weaponId: "rusty_sword",
    equippedUid: "sword1",
    gotKit: true,
    bonusPoints: 0,
    checkpoint: { zoneId: "graveyard", x: 80, y: 120 },
  });
  const loaded = await accounts.login("Wake_1", "secret12");
  assert.deepEqual(loaded.character.checkpoint, { zoneId: "graveyard", x: 80, y: 120 });
  assert.equal(loaded.character.inventory.equipment.mainHand.links[0][0], 0);
  assert.equal(loaded.character.inventory.grid[0].qty, 9);

  const world = createWorld(loadDefs(root));
  const shrine = world.debug.zone("graveyard").map.checkpoint;
  const player = world.addPlayer("Ignored", { ...loaded.character, accountId: loaded.accountId });
  assert.equal(player.checkpoint.zoneId, "graveyard");
  assert.equal(player.checkpoint.x, shrine.x);
  assert.equal(player.checkpoint.y, shrine.y);
  assert.equal(player.equipment.mainHand.uid, "sword1");
  const again = world.exportCharacter(player.id);
  assert.deepEqual(again.checkpoint, { zoneId: "graveyard", x: shrine.x, y: shrine.y });
  assert.equal(again.inventory.equipment.mainHand.baseId, "rusty_sword");

  await accounts.save({ ...again, checkpoint: { zoneId: "not a zone!", x: 1, y: 2 } });
  const rejected = await accounts.login("Wake_1", "secret12");
  assert.equal(rejected.character.checkpoint, null);
});
