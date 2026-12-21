import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { maxManaFor } from "../shared/balance.js";
import { openAccounts } from "../server/accounts.js";
import { loadDefs } from "../server/defs.js";
import {
  buildSkillBar,
  clientCatalog,
  createGemItem,
  makeGemItem,
  previewMana,
  supportFits,
  validateGems,
} from "../server/gems.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const MATRIX = [
  ["split_shot", "splintering_volley", true],
  ["split_shot", "widening_blight", false],
  ["split_shot", "ragged_edge", false],
  ["split_shot", "bone_tithe", false],
  ["split_shot", "ember_touch", true],
  ["split_shot", "leaping_arc", true],
  ["arrow_rain", "widening_blight", true],
  ["arrow_rain", "ragged_edge", false],
  ["heavy_cleave", "splintering_volley", false],
  ["heavy_cleave", "widening_blight", true],
  ["heavy_cleave", "ragged_edge", true],
  ["heavy_cleave", "bone_tithe", false],
  ["heavy_cleave", "ember_touch", true],
  ["emberburst", "splintering_volley", true],
  ["emberburst", "ragged_edge", false],
  ["storm_chain", "splintering_volley", false],
  ["storm_chain", "ember_touch", true],
  ["storm_chain", "leaping_arc", true],
  ["call_skeleton", "bone_tithe", true],
  ["call_skeleton", "ember_touch", false],
  ["call_skeleton", "leaping_arc", false],
  ["riposte", "splintering_volley", false],
  ["riposte", "ember_touch", false],
  ["riposte", "ragged_edge", false],
];

test("gem data loads and a level-1 3-link stays payable", () => {
  assert.deepEqual(validateGems(), []);
  const book = clientCatalog();
  const ids = new Set(book.skills.map((gem) => gem.id));
  for (const id of ["heavy_cleave", "shadow_step", "split_shot", "emberburst", "bone_volley", "raise_archer"]) {
    assert.ok(ids.has(id), id);
  }
  assert.equal(book.supports.length, 20);
  const pool = maxManaFor(1);
  assert.equal(pool, 70);
  const tier1 = ["heavy_cleave", "shadow_step", "split_shot", "emberburst", "bone_volley"];
  const gallows = ["splintering_volley", "widening_blight", "ember_touch", "bone_tithe", "ragged_edge"];
  for (const id of tier1) {
    const skill = book.skills.find((gem) => gem.id === id);
    const fitting = gallows.filter((sid) => {
      const support = book.supports.find((gem) => gem.id === sid);
      return supportFits(skill, support).ok;
    });
    assert.ok(fitting.length >= 1, id);
    let worst = 0;
    for (let i = 0; i < fitting.length; i++) {
      for (let j = i + 1; j < fitting.length; j++) worst = Math.max(worst, previewMana(id, [fitting[i], fitting[j]]));
    }
    if (fitting.length >= 2) assert.ok(pool / worst >= 4, `${id} costs ${worst}`);
    assert.equal(skill.price >= 1, true);
  }
  for (const support of book.supports) assert.equal(support.price >= 1, true);
});

test("every support gem has a compatible skill at or below its required level", () => {
  const book = clientCatalog();
  for (const support of book.supports) {
    const need = Number(support.requiredLevel) || 1;
    const match = book.skills.find((skill) => (Number(skill.requiredLevel) || 1) <= need && supportFits(skill, support).ok);
    assert.ok(match, `${support.name} unlocks at level ${need} before any skill can socket it`);
  }
  const iron = book.supports.find((gem) => gem.id === "iron_hide");
  const cage = book.skills.find((gem) => gem.id === "bone_cage");
  assert.equal(iron.requiredLevel, 16);
  assert.equal(cage.requiredLevel, 16);
  assert.equal(supportFits(cage, iron).ok, true);
});

test("makeGemItem matches the quest gem shape", () => {
  const item = makeGemItem({ id: "heavy_cleave", name: "Heavy Cleave", requiredLevel: 1, price: 12, w: 1, h: 1 }, "skill");
  assert.equal(item.type, "gem");
  assert.equal(item.itemId, "gem_heavy_cleave");
  assert.equal(item.gemId, "heavy_cleave");
  assert.equal(item.gemKind, "skill");
  assert.equal(item.quality, 0);
  assert.equal(item.gemLevel, 1);
  assert.equal(item.qty, 1);
  assert.equal(item.price, 12);
  const questShaped = {
    uid: "questgem",
    type: "gem",
    itemId: "gem_heavy_cleave",
    gemId: "heavy_cleave",
    name: "Heavy Cleave",
    quality: 0,
    qty: 1,
  };
  assert.equal(questShaped.gemId, item.gemId);
  assert.equal(questShaped.itemId, item.itemId);
  assert.equal(questShaped.type, item.type);
});

test("supports and weapons are rejected with a clear reason", () => {
  for (const [skillId, supportId, ok] of MATRIX) {
    const skill = clientCatalog().skills.find((gem) => gem.id === skillId);
    const support = clientCatalog().supports.find((gem) => gem.id === supportId);
    const fit = supportFits(skill, support);
    assert.equal(fit.ok, ok, `${supportId} on ${skillId}: ${fit.error || "fits"}`);
    if (!ok) assert.match(fit.error, /cannot support/);
  }

  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const host = player.equipment.mainHand;
  assert.ok((host.sockets || []).length >= 2);
  host.links = [[0, 1]];
  const cleave = createGemItem("heavy_cleave", { uid: "cleave" });
  const burst = createGemItem("emberburst", { uid: "burst" });
  const bone = createGemItem("bone_tithe", { uid: "bone" });
  const blight = createGemItem("widening_blight", { uid: "blight" });
  cleave.x = 0;
  cleave.y = 4;
  burst.x = 1;
  burst.y = 4;
  bone.x = 2;
  bone.y = 4;
  blight.x = 3;
  blight.y = 4;
  player.inventory.push(cleave, burst, bone, blight);

  const wrongWeapon = world.socketGem(player.id, { from: "burst", item: host.uid, socketIndex: 0 });
  assert.equal(wrongWeapon.ok, false);
  assert.match(wrongWeapon.error, /does not fit a sword/);

  assert.equal(world.socketGem(player.id, { from: "cleave", item: host.uid, socketIndex: 0 }).ok, true);
  const wrongSupport = world.socketGem(player.id, { from: "bone", item: host.uid, socketIndex: 1 });
  assert.equal(wrongSupport.ok, false);
  assert.match(wrongSupport.error, /cannot support Heavy Cleave/);
  assert.equal(world.socketGem(player.id, { from: "blight", item: host.uid, socketIndex: 1 }).ok, true);
});

test("casting spends mana and the linked support changes the swing", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const cleave = createGemItem("heavy_cleave", { uid: "cleave" });
  const touch = createGemItem("ember_touch", { uid: "touch" });
  cleave.x = 0;
  cleave.y = 4;
  touch.x = 1;
  touch.y = 4;
  player.inventory.push(cleave, touch);
  const host = player.equipment.mainHand;
  host.links = [[0, 1]];
  assert.equal(world.socketGem(player.id, { from: "cleave", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "touch", item: host.uid, socketIndex: 1 }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: 0, gemItemId: "cleave" }).ok, true);
  const bar = buildSkillBar(player, { style: "sword", damage: 8 }, 0);
  assert.equal(bar.length, 5);
  assert.deepEqual(bar.map((row) => row.key), ["Q", "R", "T", "G", "RMB"]);
  assert.equal(bar[0].gemId, "heavy_cleave");
  assert.equal(bar[0].icon, "gems/heavy_cleave");
  assert.equal(bar[1].icon, null);
  assert.equal(bar[0].usable, true);
  assert.equal(bar[0].reason, null);
  assert.ok(bar[0].manaCost >= 1 && bar[0].manaCost <= 9);
  assert.deepEqual(bar[0].supports.map((row) => row.gemId), ["ember_touch"]);
  assert.equal(bar[1].gemId, null);

  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world.debug.place(player.id, rat.x - 36, rat.y);
  player.facing = 0;
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  const beforeMana = player.mana;
  const beforeHp = rat.hp;
  const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
  assert.equal(cast.ok, true);
  assert.ok(player.mana < beforeMana);
  assert.ok(beforeMana - player.mana <= 9, `spent ${beforeMana - player.mana}`);
  assert.ok(rat.hp < beforeHp || rat.burnUntil > 0);
  world.step(0.05);
  const again = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
  assert.equal(buildSkillBar(player, { style: "sword", damage: 8 }, 0)[0].reason, "cooldown");
  assert.equal(again.ok, false);
  assert.match(again.error, /not ready/);
});

test("the skill bar and gem level are saved", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Gem_bar_1", "secret12", "Ada");
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada", { ...created.character, accountId: created.accountId });
  world.chooseClass(player.id, "knight");
  const cleave = createGemItem("split_shot", { uid: "split", quality: 5 });
  cleave.gemLevel = 1;
  cleave.gemXp = 12;
  cleave.x = 0;
  cleave.y = 4;
  player.inventory.push(cleave);
  const host = player.equipment.mainHand;
  assert.equal(world.socketGem(player.id, { from: "split", item: host.uid, socketIndex: 0 }).ok, false);
  const bow = world.debug;
  assert.ok(bow);
  player.inventory.push(createGemItem("heavy_cleave", { uid: "cleave2", quality: 5 }));
  const gem = player.inventory.find((item) => item.uid === "cleave2");
  gem.x = 0;
  gem.y = 4;
  gem.gemXp = 12;
  assert.equal(world.socketGem(player.id, { from: "cleave2", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: 1, gemItemId: "cleave2" }).ok, true);
  const blob = world.exportCharacter(player.id);
  await accounts.save(blob);
  const loaded = await accounts.login("Gem_bar_1", "secret12");
  assert.deepEqual(loaded.character.inventory.skillBar, [null, "cleave2", null, null, null]);
  const savedGem = loaded.character.inventory.equipment.mainHand.sockets[0].gem;
  assert.equal(savedGem.gemId, "heavy_cleave");
  assert.equal(savedGem.quality, 5);
  assert.equal(savedGem.gemXp, 12);
  assert.equal(savedGem.gemLevel, 1);
});
