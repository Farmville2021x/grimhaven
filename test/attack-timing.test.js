// Attack cadence stays locked to the clip that plays. Clicking faster cannot
// sneak in a second hit, and attack speed only helps by playing that clip faster.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ATTACK_CLIPS,
  ATTACK_RATE_MAX,
  attackPlayback,
  basicAttackDuration,
  skillAttackDuration,
  skillPlayback,
} from "../shared/attackTiming.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import { applyRolls } from "../server/loot.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function standOutside(world, player) {
  world.debug.enter(player.id, "graveyard");
  for (const enemy of world.debug.enemies()) enemy.dead = true;
}

function countSwings(world, player, steps, drive, dt = 0.05) {
  world.debug.resetCombat(player.id);
  world.handleInput(player.id, { attack: false, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  const before = player.swings;
  for (let i = 0; i < steps; i++) {
    drive(i);
    world.step(dt);
  }
  return player.swings - before;
}

test("shared clip table matches data/attack-clips.json", async () => {
  const disk = JSON.parse(await readFile(path.join(root, "data/attack-clips.json"), "utf8"));
  assert.equal(disk.rateMin, ATTACK_CLIPS.rateMin);
  assert.equal(disk.rateMax, ATTACK_CLIPS.rateMax);
  assert.deepEqual(disk.basic, ATTACK_CLIPS.basic);
  assert.deepEqual(disk.classes, ATTACK_CLIPS.classes);
  assert.deepEqual(disk.skills, ATTACK_CLIPS.skills);
});

test("attack cooldown is never faster than the attack animation", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  standOutside(world, player);
  world.chooseClass(player.id, "knight");
  world.debug.equipItem(player.id, "rusty_sword");
  world.handleInput(player.id, { attack: true, aim: 0 });
  world.step(1 / 30);
  const snap = world.snapshotFor(player.id);
  const duration = basicAttackDuration("sword", "knight");
  assert.ok(snap.you.cooldown + 1e-6 >= duration / ATTACK_RATE_MAX, `cooldown ${snap.you.cooldown} vs clip ${duration}`);
  assert.ok(Math.abs(snap.you.cooldown - snap.you.attackAnim / snap.you.attackRate) < 1e-6);
  assert.ok(snap.you.attackRate <= ATTACK_RATE_MAX + 1e-6);
  assert.ok(player.swing + 1e-6 >= snap.you.cooldown - 1 / 30);

  world.debug.equipItem(player.id, "twin_daggers");
  const dual = world.snapshotFor(player.id);
  const dualDuration = basicAttackDuration("dual", "knight");
  assert.ok(dual.you.cooldown + 1e-6 >= dualDuration / ATTACK_RATE_MAX);
  assert.ok(dual.you.cooldown < snap.you.cooldown, "twin blades still finish sooner than a sword");
});

test("rapid clicking cannot bypass the animation-synced attack cooldown", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  standOutside(world, player);
  world.debug.equipItem(player.id, "rusty_sword");
  const play = attackPlayback({
    style: "sword",
    weaponCooldown: defs.itemsById.rusty_sword.cooldown,
    stylePace: defs.game.attackInterval.sword,
  });
  const quiet = { aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false };
  const steps = 40;
  const dt = 0.05;
  const held = countSwings(world, player, steps, () => {
    world.handleInput(player.id, { ...quiet, attack: true });
  }, dt);
  const spam = countSwings(world, player, steps, () => {
    for (let n = 0; n < 16; n++) world.handleInput(player.id, { ...quiet, attack: n % 2 === 0 });
  }, dt);
  assert.equal(spam, held);
  const maxHits = Math.floor((steps * dt) / play.interval) + 1;
  assert.ok(spam <= maxHits, `spam swung ${spam}, animation allows at most ${maxHits}`);
  assert.ok(play.interval + 1e-9 >= play.duration / play.rate);
});

test("attack speed scaling stays synchronized with animation playback speed", () => {
  const defs = loadDefs(root);
  const plain = attackPlayback({
    style: "dual",
    weaponCooldown: defs.itemsById.paired_sabers.cooldown,
    stylePace: defs.game.attackInterval.dual,
  });
  const hasty = attackPlayback({
    style: "dual",
    classId: "reaver",
    weaponCooldown: defs.itemsById.paired_sabers.cooldown,
    stylePace: defs.game.attackInterval.dual,
    haste: 0.9,
  });
  assert.ok(hasty.rate > plain.rate);
  assert.ok(hasty.interval < plain.interval);
  assert.ok(Math.abs(hasty.interval * hasty.rate - hasty.duration) < 1e-9);
  assert.ok(Math.abs(plain.interval * plain.rate - plain.duration) < 1e-9);

  const geared = applyRolls(defs.itemsById.duskwhisper, [{ active: true, applies: "moreAttackSpeed", value: 100 }]);
  const fast = attackPlayback({
    style: "dual",
    weaponCooldown: geared.cooldown,
    stylePace: defs.game.attackInterval.dual,
  });
  assert.ok(fast.rate >= plain.rate);
  assert.ok(fast.rate <= ATTACK_RATE_MAX);
  assert.ok(fast.interval + 1e-9 >= fast.duration / ATTACK_RATE_MAX);

  const world = createWorld(defs);
  const rex = world.addPlayer("Rex");
  standOutside(world, rex);
  world.chooseClass(rex.id, "reaver");
  world.debug.equipItem(rex.id, "paired_sabers");
  const snap = world.snapshotFor(rex.id);
  assert.ok(Math.abs(snap.you.cooldown * snap.you.attackRate - snap.you.attackAnim) < 1e-4);
});

test("batch 2 bow and spell skills keep their authored clip lengths", () => {
  assert.equal(skillAttackDuration("skewer_shot", "bow", "ranger"), 1.0);
  assert.equal(skillAttackDuration("arrow_rain", "bow", "ranger"), 1.2);
  assert.equal(skillAttackDuration("emberburst", "magic", "mage"), 0.8667);
  assert.equal(skillAttackDuration("shadow_step", "dual", "reaver"), 1.067);
  assert.equal(skillAttackDuration("fan_of_knives", "dual", "reaver"), 1.0);
  assert.equal(skillAttackDuration("serrated_dance", "sword", "knight"), 1.333);
  assert.equal(skillAttackDuration("serrated_dance", "dual", "reaver"), 1.333);
  const rain = skillPlayback("arrow_rain", "bow", "ranger", 0.55);
  assert.ok(rain.cooldown + 1e-9 >= rain.duration / ATTACK_RATE_MAX);
  const ember = skillPlayback("emberburst", "magic", "mage", 0.4);
  assert.ok(ember.cooldown + 1e-9 >= ember.duration / ATTACK_RATE_MAX);
});

test("batch 3 bow and spell skills and batch 5 blades keep their authored clip lengths", () => {
  assert.equal(skillAttackDuration("pitch_arrow", "bow", "ranger"), 0.9333);
  assert.equal(skillAttackDuration("hoarfrost_shot", "bow", "ranger"), 0.8333);
  assert.equal(skillAttackDuration("rime_ring", "magic", "mage"), 0.9333);
  assert.equal(skillAttackDuration("venom_edge", "dual", "reaver"), 1.133);
  assert.equal(skillAttackDuration("razor_gale", "dual", "reaver"), 1.333);
  assert.equal(skillAttackDuration("throat_cut", "dual", "reaver"), 1.0);
  assert.equal(skillAttackDuration("tumble", "dual", "reaver"), 0.967);
  assert.equal(skillAttackDuration("thousand_cuts", "dual", "reaver"), 1.4);
  const pitch = skillPlayback("pitch_arrow", "bow", "ranger", 0.5);
  assert.ok(pitch.cooldown + 1e-9 >= pitch.duration / ATTACK_RATE_MAX);
  const rime = skillPlayback("rime_ring", "magic", "mage", 0.433);
  assert.ok(rime.cooldown + 1e-9 >= rime.duration / ATTACK_RATE_MAX);
});

test("batch 4 bow and spell skills keep their authored clip lengths", () => {
  assert.equal(skillAttackDuration("wyrmgall_arrow", "bow", "ranger"), 0.9333);
  assert.equal(skillAttackDuration("ricochet_shot", "bow", "ranger"), 0.8);
  assert.equal(skillAttackDuration("storm_chain", "magic", "mage"), 0.8333);
  assert.equal(skillAttackDuration("bone_golem", "necro", "necromancer"), 1.0667);
  const wyrm = skillPlayback("wyrmgall_arrow", "bow", "ranger", 0.5);
  assert.ok(wyrm.cooldown + 1e-9 >= wyrm.duration / ATTACK_RATE_MAX);
  const storm = skillPlayback("storm_chain", "magic", "mage", 0.367);
  assert.ok(storm.cooldown + 1e-9 >= storm.duration / ATTACK_RATE_MAX);
});

test("batch 5 spell skills keep their authored clip lengths", () => {
  assert.equal(skillAttackDuration("falling_star", "magic", "mage"), 1.1667);
  assert.equal(skillAttackDuration("veil_step", "magic", "mage"), 0.8);
  assert.equal(skillAttackDuration("veil_step", "necro", "necromancer"), 0.8);
  assert.equal(skillAttackDuration("scorching_beam", "magic", "mage"), 1.2);
  const star = skillPlayback("falling_star", "magic", "mage", 0.567);
  assert.ok(star.cooldown + 1e-9 >= star.duration / ATTACK_RATE_MAX);
  const beam = skillPlayback("scorching_beam", "magic", "mage", 0.3);
  assert.ok(beam.cooldown + 1e-9 >= beam.duration / ATTACK_RATE_MAX);
});

test("skill cooldowns cannot beat the skill clip", () => {
  const swing = skillPlayback("basic_swing", "sword", "knight", 0.45);
  assert.ok(swing.cooldown + 1e-9 >= swing.duration / ATTACK_RATE_MAX);
  assert.ok(swing.rate <= ATTACK_RATE_MAX);
  assert.ok(Math.abs(swing.duration / swing.rate - Math.min(swing.cooldown, swing.duration / swing.rate)) < 1e-9);
  const slow = skillPlayback("riposte", "sword", "knight", 6);
  assert.equal(slow.rate, 1);
  assert.equal(slow.cooldown, 6);
});
