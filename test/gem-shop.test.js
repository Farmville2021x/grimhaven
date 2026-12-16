import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { mulberry32 } from "../shared/rng.js";
import { loadDefs } from "../server/defs.js";
import { sellPrice, loadGemCatalog, loadMakeGemItem, rollGemOffers, rollStock } from "../server/vendor.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const SKILLS = [
  { id: "spark", name: "Spark", requiredLevel: 1, price: 8 },
  { id: "ember", name: "Ember", requiredLevel: 1, price: 10, w: 1, h: 2 },
  { id: "meteor", name: "Meteor", requiredLevel: 12, price: 40 },
  { id: "blank", name: "No Price", requiredLevel: 1 },
];

const SUPPORTS = {
  added_fire: { name: "Added Fire", requiredLevel: 4, price: 16 },
  faster: { name: "Faster Casting", requiredLevel: 8, price: 24 },
  nameless: { requiredLevel: 1, price: 5 },
};

function miraVendor(defs) {
  return defs.vendors.vendors.find((vendor) => vendor.id === "mira");
}

function gemOffers(stock) {
  return stock.offers.filter((offer) => offer.item?.type === "gem");
}

function rollMira(defs, level, rng, gems, makeGemItem) {
  let n = 0;
  return rollStock(
    miraVendor(defs),
    defs.itemsById,
    defs.gearAffixes,
    rng,
    () => `g${n++}`,
    defs.vendors.prices,
    defs.potions,
    { playerLevel: level, gems, makeGemItem },
  );
}

test("missing or empty gem files add no shop gems", () => {
  const defs = loadDefs(root);
  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "grim-gems-"));
  assert.deepEqual(loadGemCatalog(emptyDir), { skill: [], support: [] });
  fs.writeFileSync(path.join(emptyDir, "gems.json"), "");
  fs.writeFileSync(path.join(emptyDir, "supports.json"), "not json {");
  assert.deepEqual(loadGemCatalog(emptyDir), { skill: [], support: [] });
  fs.writeFileSync(path.join(emptyDir, "gems.json"), "[]");
  fs.writeFileSync(path.join(emptyDir, "supports.json"), "{}");
  assert.deepEqual(loadGemCatalog(emptyDir), { skill: [], support: [] });

  const fromGame = loadGemCatalog(path.join(root, "data"));
  assert.ok(fromGame.skill.length >= 15, "data/gems.json should list the skill gems");
  assert.ok(fromGame.support.length >= 20, "data/supports.json should list the support gems");
  const stock = rollMira(defs, 1, mulberry32(1), fromGame);
  const offered = gemOffers(stock);
  assert.equal(offered.length, 4);
  for (const offer of offered) {
    assert.ok(offer.item.requiredLevel <= 1);
    assert.equal(offer.price, offer.item.price);
    assert.equal(offer.item.type, "gem");
    assert.equal(offer.item.gemLevel, 1);
    assert.equal(offer.item.quality, 0);
    assert.equal(offer.item.itemId, `gem_${offer.item.gemId}`);
  }
  assert.equal(miraVendor(defs).stock[0].type, "gem");
  assert.equal(miraVendor(defs).stock[0].count, 4);
});

test("gem offers hide high levels and skip a missing price", () => {
  const defs = loadDefs(root);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "grim-gems-"));
  fs.writeFileSync(path.join(dir, "gems.json"), JSON.stringify(SKILLS));
  fs.writeFileSync(path.join(dir, "supports.json"), JSON.stringify(SUPPORTS));
  const catalog = loadGemCatalog(dir);
  assert.deepEqual(catalog.skill.map((gem) => gem.id), ["spark", "ember", "meteor"]);
  assert.equal(catalog.skill.find((gem) => gem.id === "ember").h, 2);
  assert.deepEqual(catalog.support.map((gem) => gem.id).sort(), ["added_fire", "faster"]);

  const low = gemOffers(rollMira(defs, 1, mulberry32(2), catalog));
  assert.deepEqual(low.map((offer) => offer.item.gemId).sort(), ["ember", "spark"]);
  for (const offer of low) {
    assert.equal(offer.item.type, "gem");
    assert.equal(offer.item.gemKind, "skill");
    assert.ok(offer.item.requiredLevel <= 1);
    assert.equal(offer.price, offer.item.price);
  }

  const mid = gemOffers(rollMira(defs, 6, mulberry32(3), catalog));
  const ids = mid.map((offer) => offer.item.gemId).sort();
  assert.deepEqual(ids, ["added_fire", "ember", "spark"]);
  assert.equal(mid.find((offer) => offer.item.gemId === "added_fire").item.gemKind, "support");
  assert.equal(mid.some((offer) => offer.item.gemId === "meteor"), false);
  assert.equal(mid.some((offer) => offer.item.gemId === "faster"), false);

  const high = rollGemOffers(miraVendor(defs), catalog, 20, 5, mulberry32(4), () => "all");
  assert.equal(high.length, 5);
  assert.deepEqual(high.map((offer) => offer.item.gemId).sort(), ["added_fire", "ember", "faster", "meteor", "spark"]);
  assert.equal(high.some((offer) => offer.item.requiredLevel > 20), false);
});

test("a gem's price is what you pay, and selling pays a quarter", () => {
  const defs = loadDefs(root);
  const catalog = {
    skill: [{ id: "spark", name: "Spark", requiredLevel: 1, price: 10, w: 1, h: 1, kind: "skill" }],
    support: [],
  };
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const rolled = rollMira(defs, 1, mulberry32(5), catalog);
  const offer = gemOffers(rolled)[0];
  assert.equal(offer.price, 10);
  assert.equal(offer.item.type, "gem");
  assert.equal(offer.item.gemId, "spark");
  assert.equal(offer.item.gemKind, "skill");
  assert.equal(offer.item.requiredLevel, 1);
  assert.equal(sellPrice(offer.item, defs.vendors.prices, defs.vendors.sellRate), 2);

  player.vendorStocks.mira = rolled;
  const vendor = world.debug.map.npcs.find((npc) => npc.role === "vendor");
  world.debug.place(player.id, vendor.x, vendor.y);
  const before = player.inventory.find((item) => item.itemId === "gold").qty;
  assert.equal(world.vendorBuy(player.id, offer.offerId).ok, true);
  const gold = () => player.inventory.find((item) => item.itemId === "gold").qty;
  assert.equal(gold(), before - 10);
  const bought = player.inventory.find((item) => item.gemId === "spark");
  assert.equal(bought.type, "gem");
  const host = player.equipment.mainHand;
  const socket = (host.sockets || []).findIndex((row) => row && !row.gem);
  assert.ok(socket >= 0);
  assert.equal(world.socketGem(player.id, { from: bought.uid, item: host.uid, socketIndex: socket }).ok, true);
  assert.equal(host.sockets[socket].gem.type, "gem");
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: socket, x: 11, y: 4 }).ok, true);
  const back = player.inventory.find((item) => item.gemId === "spark");
  const sold = world.vendorSell(player.id, back.uid);
  assert.equal(sold.ok, true);
  assert.equal(sold.price, 2);
  assert.equal(gold(), before - 10 + 2);
});

test("gem slots reroll with the shop, and a town death does not", () => {
  const defs = loadDefs(root);
  const catalog = {
    skill: [1, 2, 3, 4, 5, 6].map((n) => ({
      id: `gem_${n}`,
      name: `Gem ${n}`,
      requiredLevel: 1,
      price: 4 + n,
      w: 1,
      h: 1,
      kind: "skill",
    })),
    support: [],
  };
  const first = gemOffers(rollMira(defs, 1, mulberry32(8), catalog)).map((offer) => offer.item.gemId);
  const again = gemOffers(rollMira(defs, 1, mulberry32(8), catalog)).map((offer) => offer.item.gemId);
  const other = gemOffers(rollMira(defs, 1, mulberry32(99), catalog)).map((offer) => offer.item.gemId);
  assert.deepEqual(first, again);
  assert.equal(first.length, 4);
  assert.notDeepEqual(first, other);

  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  const stock = rollMira(defs, player.level, mulberry32(8), catalog);
  const ids = stock.offers.map((offer) => offer.offerId).join(",");
  player.vendorStocks.mira = stock;
  player.dead = true;
  world.respawnNow(player.id);
  assert.equal(player.zoneId, "grimhaven");
  assert.equal(player.vendorStocks.mira.offers.map((offer) => offer.offerId).join(","), ids);
  assert.equal(gemOffers(player.vendorStocks.mira).length, 4);
});

test("makeGemItem(def, kind) builds the shop item when it is available", () => {
  const defs = loadDefs(root);
  assert.equal(loadMakeGemItem(path.join(root, "server", "missing-gems.js")), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "grim-gem-mod-"));
  const file = path.join(dir, "gems.js");
  fs.writeFileSync(
    file,
    "export function makeGemItem(def, kind) { return { type: 'gem', gemId: def.id, gemKind: kind, name: 'Made ' + def.name, tag: 'factory' }; }\n",
  );
  const factory = loadMakeGemItem(file);
  assert.equal(typeof factory, "function");
  const catalog = {
    skill: [{ id: "spark", name: "Spark", requiredLevel: 1, price: 9, w: 1, h: 1, kind: "skill" }],
    support: [],
  };
  const offer = gemOffers(rollMira(defs, 1, mulberry32(1), catalog, factory))[0];
  assert.equal(offer.item.tag, "factory");
  assert.equal(offer.item.name, "Made Spark");
  assert.equal(offer.item.gemKind, "skill");
  assert.equal(offer.item.type, "gem");
  assert.equal(offer.price, 9);
  assert.ok(offer.item.uid);
});
