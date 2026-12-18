import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { isSolid } from "../shared/tiles.js";
import { openAccounts } from "../server/accounts.js";
import { loadDefs } from "../server/defs.js";
import { addGemQuality, grantGem } from "../server/quests.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const TIER1 = ["heavy_cleave", "shadow_step", "split_shot", "emberburst", "bone_volley"];
const TIER2 = ["whirling_reap", "fan_of_knives", "skewer_shot", "rime_ring", "charnel_detonation"];
const TIER3 = ["ram_charge", "serrated_dance", "arrow_rain", "storm_chain", "raise_archer"];
const SUPPORT = ["splintering_volley", "widening_blight", "ember_touch", "bone_tithe", "ragged_edge"];

function stand(world, player, zoneId, npcId) {
  const zone = world.debug.zone(zoneId);
  const npc = zone.map.npcs.find((entry) => entry.id === npcId);
  assert.ok(npc, npcId);
  world.debug.enter(player.id, zoneId, npc.x, npc.y);
  return npc;
}

function killKind(world, player, zoneId, kind, count) {
  const found = world.debug.zone(zoneId).enemies().filter((enemy) => enemy.kind === kind && !enemy.dead);
  assert.ok(found.length >= count, `${zoneId} has ${found.length} ${kind}, need ${count}`);
  for (let i = 0; i < count; i++) {
    for (let tryHit = 0; tryHit < 4 && !found[i].dead; tryHit++) {
      world.debug.hurtEnemy(found[i].id, 500000, player.id);
    }
    assert.equal(found[i].dead, true, kind);
  }
}

function reviveKind(world, zoneId, kind) {
  for (const enemy of world.debug.zone(zoneId).enemies()) {
    if (enemy.kind !== kind) continue;
    enemy.dead = false;
    enemy.hp = enemy.maxHp;
  }
}

function wipePacks(world, player, zoneId) {
  const zone = world.debug.zone(zoneId);
  for (let pass = 0; pass < 4; pass++) {
    for (const enemy of zone.enemies()) {
      if (!enemy.packId || enemy.dead || enemy.summoned) continue;
      world.debug.hurtEnemy(enemy.id, 500000, player.id);
    }
  }
}

test("act 1 quest file uses the final gem ids", () => {
  const raw = fs.readFileSync(path.join(root, "data/quests/act1.json"), "utf8");
  assert.equal(raw.includes("TODO"), false);
  assert.equal(raw.toLowerCase().includes("will be replaced"), false);
  assert.equal(raw.toLowerCase().includes("placeholder"), false);
  const data = JSON.parse(raw);
  const byId = Object.fromEntries(data.quests.map((quest) => [quest.id, quest]));
  assert.deepEqual(byId.brams_lesson.reward.pool, TIER1);
  assert.deepEqual(byId.silence_the_warden.reward.pool, TIER2);
  assert.deepEqual(byId.the_gravediggers_debt.reward.pool, TIER3);
  assert.deepEqual(byId.the_gallows_knight.reward.pool, SUPPORT);
  assert.equal(byId.the_drowned_mill.reward.type, "gem_quality");
  assert.equal(byId.the_drowned_mill.reward.amount, 5);
  for (const quest of data.quests) assert.equal(quest.repeatPerDifficulty, true);
  const defs = loadDefs(root);
  assert.equal(defs.quests.quests.length, 5);
});

test("grantGem is the only way a gem is created, and quality changes one gem", () => {
  const player = { inventory: [] };
  const first = grantGem(player, "heavy_cleave");
  const second = grantGem(player, "shadow_step");
  assert.equal(first.ok, true);
  assert.equal(first.slot.type, "gem");
  assert.equal(first.slot.itemId, "gem_heavy_cleave");
  assert.equal(first.slot.gemId, "heavy_cleave");
  assert.equal(first.slot.quality, 0);
  assert.equal(first.slot.gemLevel, 1);
  assert.equal(first.slot.gemXp, 0);
  assert.equal(Number.isInteger(first.slot.x), true);
  assert.equal(Number.isInteger(first.slot.y), true);
  assert.equal(player.gems, undefined);
  assert.equal(player.inventory.length, 2);
  const improved = addGemQuality(player, second.slot.uid, 5);
  assert.equal(improved.ok, true);
  assert.equal(second.slot.quality, 5);
  assert.equal(first.slot.quality, 0);
  assert.equal(addGemQuality(player, "missing", 5).ok, false);
  const full = { inventory: [] };
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 12; x++) full.inventory.push({ itemId: "bone_chip", qty: 1, w: 1, h: 1, x, y });
  }
  assert.equal(grantGem(full, "emberburst").ok, false);
});

test("act 1 quests accept, progress, turn in, repeat, and save", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Quest_ada", "secret12", "Ada");
  assert.equal(created.ok, true);
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ignored", { ...created.character, accountId: created.accountId });
  assert.equal(player.gems, undefined);

  const town = world.debug.zone("grimhaven");
  const maud = town.map.npcs.find((npc) => npc.id === "sister_maud");
  const hollin = town.map.npcs.find((npc) => npc.id === "reeve_hollin");
  const hesk = world.debug.zone("north_road").map.npcs.find((npc) => npc.id === "widow_hesk");
  const aldric = world.debug.zone("pilgrims_rest").map.npcs.find((npc) => npc.id === "brother_aldric");
  for (const npc of [maud, hollin, hesk, aldric]) {
    assert.ok(npc, "quest giver placed");
    const map = npc === hesk ? world.debug.zone("north_road").map : npc === aldric ? world.debug.zone("pilgrims_rest").map : town.map;
    const tileCol = Math.floor(npc.x / map.tileSize);
    const tileRow = Math.floor(npc.y / map.tileSize);
    const tile = map.tiles[tileRow * map.cols + tileCol];
    assert.equal(isSolid(tile), false, npc.id);
    assert.notEqual(tile, 8, npc.id);
  }
  assert.ok(Math.hypot(maud.x - hollin.x, maud.y - hollin.y) > 40);

  stand(world, player, "grimhaven", "bram");
  const offer = world.questTalk(player.id);
  assert.equal(offer.ok, true);
  assert.ok(offer.dialogue.choices.some((choice) => choice.action === "accept" && choice.questId === "brams_lesson"));
  assert.equal(world.snapshotFor(player.id).you.questMarkers.bram, "!");
  assert.equal(world.questAction(player.id, { action: "accept", questId: "brams_lesson" }).ok, true);
  assert.equal(world.snapshotFor(player.id).you.questMarkers.bram, undefined);
  assert.match(world.snapshotFor(player.id).you.questTracker.find((row) => row.id === "brams_lesson").text, /0\/8/);

  const before = player.quests.normal.brams_lesson.kills;
  killKind(world, player, "north_road", "grave_rat", 1);
  assert.equal(player.quests.normal.brams_lesson.kills, before);
  killKind(world, player, "graveyard", "grave_rat", 7);
  assert.equal(player.quests.normal.brams_lesson.kills, 7);
  assert.equal(world.snapshotFor(player.id).you.questMarkers.bram, undefined);
  killKind(world, player, "graveyard", "grave_rat", 1);
  assert.equal(player.quests.normal.brams_lesson.kills, 8);
  assert.equal(world.snapshotFor(player.id).you.questMarkers.bram, "?");

  world.debug.setLevel(player.id, 6);
  stand(world, player, "north_road", "widow_hesk");
  assert.equal(world.questAction(player.id, { action: "accept", questId: "the_drowned_mill" }).ok, true);
  assert.ok(player.quests.normal.the_drowned_mill.packsNeeded.length > 0);
  const empty = world.questTalk(player.id);
  assert.equal(empty.dialogue.choices.some((choice) => choice.action === "choose"), false);
  wipePacks(world, player, "drowned_mill");
  assert.equal(world.snapshotFor(player.id).you.questTracker.find((row) => row.id === "the_drowned_mill").ready, true);
  const noGem = world.questTalk(player.id);
  assert.match(noGem.dialogue.lines.join(" "), /no gem/i);
  assert.equal(player.quests.normal.the_drowned_mill.status, "active");

  stand(world, player, "grimhaven", "bram");
  const picked = world.questAction(player.id, { action: "choose", questId: "brams_lesson", gemId: "heavy_cleave" });
  assert.equal(picked.ok, true);
  const cleave = player.inventory.find((slot) => slot.gemId === "heavy_cleave");
  assert.equal(cleave.type, "gem");
  assert.equal(cleave.itemId, "gem_heavy_cleave");
  assert.equal(cleave.quality, 0);
  assert.equal(Number.isInteger(cleave.x), true);
  assert.equal(Number.isInteger(cleave.y), true);
  assert.equal(player.quests.normal.brams_lesson.status, "complete");
  assert.equal(player.quests.normal.brams_lesson.rewardGem, "heavy_cleave");

  const doneTalk = world.questTalk(player.id);
  assert.equal(doneTalk.dialogue.choices.some((choice) => choice.label === "Gem Trade" || choice.action === "trade" || choice.action === "buy"), false);
  const shop = world.questAction(player.id, { action: "trade", questId: "brams_lesson" });
  assert.equal(shop.ok, false);
  assert.match(shop.error, /Mira/);

  stand(world, player, "north_road", "widow_hesk");
  const quality = world.questAction(player.id, { action: "choose", questId: "the_drowned_mill", gemUid: cleave.uid });
  assert.equal(quality.ok, true);
  assert.equal(cleave.quality, 5);
  assert.equal(player.quests.normal.the_drowned_mill.status, "complete");
  assert.match(quality.dialogue.lines.join(" "), /5%/);

  world.debug.setLevel(player.id, 1);
  stand(world, player, "grimhaven", "sister_maud");
  const early = world.questTalk(player.id);
  assert.equal(early.dialogue.choices.some((choice) => choice.action === "accept"), false);
  assert.match(early.dialogue.lines.join(" "), /level 3/i);
  world.debug.setLevel(player.id, 5);
  assert.equal(world.questAction(player.id, { action: "accept", questId: "silence_the_warden" }).ok, true);
  killKind(world, player, "crypt", "crypt_warden", 1);
  const wardenGem = world.questAction(player.id, { action: "choose", questId: "silence_the_warden", gemId: "rime_ring" });
  assert.equal(wardenGem.ok, true);
  assert.ok(player.inventory.some((slot) => slot.gemId === "rime_ring"));

  world.debug.setLevel(player.id, 8);
  stand(world, player, "pilgrims_rest", "brother_aldric");
  assert.equal(world.questAction(player.id, { action: "accept", questId: "the_gravediggers_debt" }).ok, true);
  killKind(world, player, "pilgrims_rest", "old_tom", 1);
  assert.equal(world.questAction(player.id, { action: "choose", questId: "the_gravediggers_debt", gemId: "arrow_rain" }).ok, true);

  world.debug.setLevel(player.id, 10);
  stand(world, player, "grimhaven", "reeve_hollin");
  assert.equal(world.questAction(player.id, { action: "accept", questId: "the_gallows_knight" }).ok, true);
  killKind(world, player, "hanged_chapel", "gallows_knight", 1);
  assert.equal(world.snapshotFor(player.id).you.questMarkers.reeve_hollin, "?");
  assert.equal(world.questAction(player.id, { action: "choose", questId: "the_gallows_knight", gemId: "ragged_edge" }).ok, true);
  assert.ok(player.inventory.some((slot) => slot.itemId === "gem_ragged_edge"));

  world.debug.setDifficulty("cruel");
  world.debug.setLevel(player.id, 40);
  stand(world, player, "grimhaven", "bram");
  const cruelOffer = world.questTalk(player.id);
  assert.ok(cruelOffer.dialogue.choices.some((choice) => choice.action === "accept" && choice.questId === "brams_lesson"));
  assert.equal(player.quests.normal.brams_lesson.status, "complete");
  assert.equal(world.questAction(player.id, { action: "accept", questId: "brams_lesson" }).ok, true);
  reviveKind(world, "graveyard", "grave_rat");
  killKind(world, player, "graveyard", "grave_rat", 8);
  assert.equal(world.questAction(player.id, { action: "choose", questId: "brams_lesson", gemId: "bone_volley" }).ok, true);
  assert.equal(player.quests.cruel.brams_lesson.status, "complete");
  assert.equal(player.quests.cruel.brams_lesson.rewardGem, "bone_volley");
  assert.equal(player.quests.normal.brams_lesson.rewardGem, "heavy_cleave");
  assert.equal(player.inventory.filter((slot) => slot.type === "gem").length >= 5, true);

  const saved = world.exportCharacter(player.id);
  await accounts.save(saved);
  const loaded = await accounts.login("Quest_ada", "secret12");
  assert.equal(loaded.ok, true);
  assert.equal(loaded.character.quests.normal.brams_lesson.status, "complete");
  assert.equal(loaded.character.quests.cruel.brams_lesson.rewardGem, "bone_volley");
  assert.equal(loaded.character.quests.normal.the_drowned_mill.status, "complete");
  const kept = loaded.character.inventory.grid.find((slot) => slot.gemId === "heavy_cleave");
  assert.equal(kept.type, "gem");
  assert.equal(kept.quality, 5);
  assert.equal(kept.gemLevel, 1);
  assert.equal(kept.gemXp, 0);
  assert.ok(Array.isArray(kept.sockets));
  assert.equal(Number.isInteger(kept.x), true);
  assert.equal(Number.isInteger(kept.y), true);
  assert.deepEqual(loaded.character.inventory.skillBar, [null, null, null, null, null]);
  assert.equal(loaded.character.gems, undefined);

  const world2 = createWorld(loadDefs(root));
  const again = world2.addPlayer("Ignored", { ...loaded.character, accountId: loaded.accountId });
  const restored = again.inventory.find((slot) => slot.gemId === "heavy_cleave");
  assert.equal(restored.type, "gem");
  assert.equal(restored.itemId, "gem_heavy_cleave");
  assert.equal(restored.quality, 5);
  assert.equal(restored.gemLevel, 1);
  assert.equal(restored.gemXp, 0);
  assert.equal(again.quests.normal.the_gallows_knight.rewardGem, "ragged_edge");
  assert.equal(again.gems, undefined);
  world2.debug.setDifficulty("merciless");
  world2.debug.setLevel(again.id, 60);
  stand(world2, again, "grimhaven", "bram");
  assert.equal(world2.questAction(again.id, { action: "accept", questId: "brams_lesson" }).ok, true);
  assert.equal(again.quests.normal.brams_lesson.status, "complete");
  assert.equal(again.quests.merciless.brams_lesson.status, "active");
});
