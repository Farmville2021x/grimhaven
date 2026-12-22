import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { maxManaFor } from "../shared/balance.js";
import { loadDefs } from "../server/defs.js";
import { previewMana } from "../server/gems.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("early mana pools and regen leave room for Act 1 casts", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((level) => maxManaFor(level)), [70, 76, 82, 88, 94]);
  assert.equal(maxManaFor(40), 304);
  assert.equal(maxManaFor(41), 307);

  const defs = loadDefs(root);
  assert.equal(defs.potions.manaRegen, 4);
  assert.equal(defs.potions.townManaRegen, 12);
  assert.deepEqual(defs.potions.manaCost, { magic: 0, necro: 0, summon: 0 });

  const pool = maxManaFor(1);
  const rows = [
    ["arrow_rain", [], 8],
    ["raise_archer", [], 8],
    ["arrow_rain", ["ricochet", "forked_path"], 10],
    ["raise_archer", ["ricochet", "forked_path"], 10],
    ["storm_chain", [], 7],
    ["storm_chain", ["leaping_arc", "ember_touch"], 9],
    ["ram_charge", [], 7],
    ["serrated_dance", [], 7],
    ["ram_charge", ["leaping_arc", "grave_chill"], 8],
    ["serrated_dance", ["leaping_arc", "grave_chill"], 8],
    ["whirling_reap", [], 6],
    ["skewer_shot", [], 6],
    ["fan_of_knives", [], 5],
    ["call_skeleton", [], 5],
  ];
  for (const [skill, supports, mana] of rows) {
    const cost = previewMana(skill, supports);
    assert.equal(cost, mana, `${skill} + ${supports.join("+") || "unlinked"}`);
    assert.ok(cost * 2 < pool, `${skill} with supports costs ${cost}, half of ${pool} is ${pool / 2}`);
  }
});

test("mage and necromancer basics spend no mana, and wild regen is 4 per second", () => {
  const world = createWorld(loadDefs(root));
  for (const [classId, weaponId] of [["mage", "ash_staff"], ["necromancer", "grave_charm"]]) {
    const player = world.addPlayer(classId);
    world.chooseClass(player.id, classId);
    assert.equal(player.weaponId, weaponId);
    assert.equal(player.maxMana, 70);
    world.debug.enter(player.id, "graveyard");
    world.debug.resetCombat(player.id);
    const before = player.mana;
    world.handleInput(player.id, { attack: true, aim: 0, up: false, down: false, left: false, right: false });
    for (let i = 0; i < 8; i++) world.step(0.05);
    assert.ok(player.swings >= 1, `${classId} did not swing`);
    assert.ok(player.mana >= before, `${classId} basic spent mana (${before} -> ${player.mana})`);
  }

  const regen = world.addPlayer("Regen");
  world.chooseClass(regen.id, "mage");
  world.debug.enter(regen.id, "graveyard");
  regen.mana = 10;
  world.step(1);
  assert.ok(Math.abs(regen.mana - 14) < 0.15, `wild mana ${regen.mana}`);

  world.debug.wake(regen.id, "grimhaven");
  regen.mana = 10;
  world.step(1);
  assert.ok(Math.abs(regen.mana - 22) < 0.15, `town mana ${regen.mana}`);
});
