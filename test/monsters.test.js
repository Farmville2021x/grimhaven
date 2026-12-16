import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { isSafeTile, isSolid } from "../shared/tiles.js";
import { mulberry32 } from "../shared/rng.js";
import { legalRoll, rollAffixes, scaleMonster } from "../server/affixes.js";
import { loadDefs } from "../server/defs.js";
import { rollLoot } from "../server/loot.js";
import { assignPackTypes, planZone, rollPackType } from "../server/packs.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ACT1 = [
  "grave_rat",
  "bandit",
  "shambling_dead",
  "grave_robber",
  "barrow_wight",
  "deserter_bowman",
  "gallows_crow",
  "drowned_miller",
  "river_leech",
  "feral_hound",
  "cage_dead",
];

function tagCount(list, tag) {
  return list.filter((affix) => (affix.tags || []).includes(tag)).length;
}

test("affix rolls obey rarity, exclusions, caps, and categories", () => {
  const defs = loadDefs(root);
  const data = defs.affixes;
  const enabled = data.affixes.filter((affix) => affix.enabled !== false);
  assert.equal(enabled.length, 46);
  assert.equal(enabled.filter((affix) => affix.rareOnly).length, 20);
  assert.equal(data.rarities.magic.hp, 2.5);
  assert.equal(data.rarities.magic.damage, 1.3);
  assert.equal(data.rarities.magic.xp, 3);
  assert.equal(data.rarities.rare.hp, 6);
  assert.equal(data.rarities.rare.damage, 1.6);
  assert.equal(data.rarities.rare.xp, 8);

  const rng = mulberry32(7);
  for (let i = 0; i < 80; i++) {
    const magic = rollAffixes(rng, "magic", data);
    assert.ok(magic.length >= 2 && magic.length <= 3);
    assert.ok(magic.every((affix) => !affix.rareOnly));
    assert.equal(legalRoll(magic, "magic", magic.length, data.rules), true);
    if (magic.length === 3) assert.ok(new Set(magic.map((affix) => affix.category)).size >= 2);
  }
  for (let i = 0; i < 80; i++) {
    const rare = rollAffixes(rng, "rare", data);
    assert.ok(rare.length >= 5 && rare.length <= 8, `rare rolled ${rare.length}`);
    assert.ok(rare.some((affix) => affix.rareOnly));
    assert.ok(new Set(rare.map((affix) => affix.category)).size >= 3);
    assert.equal(tagCount(rare, "summon") <= 1, true);
    assert.equal(tagCount(rare, "ground") <= 2, true);
    assert.equal(tagCount(rare, "movement") <= 2, true);
    assert.equal(tagCount(rare, "pack") <= 2, true);
    assert.equal(tagCount(rare, "dot") <= 2, true);
    assert.equal(tagCount(rare, "forcedMove") <= 1, true);
    for (const pair of data.rules.exclusions) {
      const hits = rare.filter((affix) => pair.includes(affix.id));
      assert.ok(hits.length < 2, pair.join(" + "));
    }
  }
  assert.deepEqual(rollAffixes(rng, "common", data), []);

  const blocked = structuredClone(data);
  const lunging = blocked.affixes.find((affix) => affix.id === "lunging");
  lunging.enabled = false;
  for (let i = 0; i < 40; i++) {
    const rolled = rollAffixes(mulberry32(i + 3), "magic", blocked);
    assert.ok(rolled.every((affix) => affix.id !== "lunging"));
  }
});

test("rarity multipliers and extra rare affixes scale health and damage", () => {
  const data = loadDefs(root).affixes;
  const base = { hp: 100, damage: 10, xp: 10, speed: 100, attackCooldown: 1 };
  const magic = scaleMonster(base, "magic", [{ effect: "ironhide" }, { effect: "bolt" }], data);
  assert.equal(magic.hp, 250);
  assert.equal(magic.damage, 13);
  assert.equal(magic.xp, 30);

  const five = [{}, {}, {}, {}, {}];
  const eight = [{}, {}, {}, {}, {}, {}, {}, {}];
  const rare5 = scaleMonster(base, "rare", five, data);
  const rare8 = scaleMonster(base, "rare", eight, data);
  assert.equal(rare5.hp, 600);
  assert.equal(rare5.damage, 16);
  assert.equal(rare5.xp, 80);
  assert.ok(rare8.hp > rare5.hp);
  assert.ok(rare8.damage > rare5.damage);
  assert.equal(rare8.scale > 1, true);

  const cruel = scaleMonster(base, "common", [], data, { hpMult: 1.35, damageMult: 1.2 });
  assert.equal(cruel.hp, 135);
  assert.equal(cruel.damage, 12);
});

test("pack mixer hits the mix, keeps rares apart, and can use full or small sizes", () => {
  const defs = loadDefs(root);
  let rare = 0;
  let blue = 0;
  let plain = 0;
  const rng = mulberry32(11);
  const mix = defs.packs.difficulties.normal;
  for (let i = 0; i < 300; i++) {
    const kind = rollPackType(rng, mix);
    if (kind === "rare") rare += 1;
    else if (kind === "blue") blue += 1;
    else plain += 1;
  }
  assert.ok(plain / 300 > 0.45 && plain / 300 < 0.65, `plain share ${plain / 300}`);
  assert.ok(blue / 300 > 0.22 && blue / 300 < 0.44, `blue share ${blue / 300}`);
  assert.ok(rare / 300 > 0.06 && rare / 300 < 0.2, `rare share ${rare / 300}`);

  const anchors = [];
  for (let i = 0; i < 8; i++) {
    anchors.push({
      id: `a${i}`,
      tileX: i * 30,
      tileY: 10,
      types: ["bell_thrall", "grave_rat", "deserter_bowman"],
      neighbors: [`a${i + 1}`].filter((id) => id !== "a8"),
    });
  }
  const forced = assignPackTypes(
    anchors.map((anchor, index) => ({ ...anchor, packType: index % 2 === 0 ? "rare" : undefined })),
    mix,
    mulberry32(1),
  );
  for (let i = 0; i < forced.length - 1; i++) {
    const neighbor = anchors[i + 1].id;
    const linked = (anchors[i].neighbors || []).includes(neighbor);
    if (linked) assert.ok(!(forced[i] === "rare" && forced[i + 1] === "rare"));
  }

  const full = {
    ...defs.packs,
    activeZone: "test_full",
    zones: [
      {
        id: "test_full",
        act: 4,
        difficulty: "normal",
        sizeProfile: "full",
        anchors,
      },
    ],
  };
  const planned = planZone(full, defs.enemiesById, defs.affixes, mulberry32(4), "normal");
  assert.equal(planned.packs.length, 8);
  for (const pack of planned.packs) {
    const size = pack.members.length;
    if (pack.type === "plain") assert.ok(size >= 9 && size <= 14);
    if (pack.type === "blue") assert.ok(size >= 10 && size <= 18);
    if (pack.type === "rare") {
      assert.ok(size >= 18 && size <= 25);
      const rares = pack.members.filter((member) => member.rarity === "rare");
      const blues = pack.members.filter((member) => member.rarity === "magic");
      assert.equal(rares.length, 1);
      assert.ok(blues.length >= 2 && blues.length <= 3);
      assert.ok(rares[0].affixIds.length >= 5);
    }
    const supports = pack.members.filter((member) => defs.enemiesById[member.enemyId].role === "support");
    assert.ok(supports.length <= 1);
  }

  const cruel = planZone(full, defs.enemiesById, defs.affixes, mulberry32(4), "cruel");
  assert.equal(cruel.difficulty.rareAffixBonus, 1);
  assert.equal(cruel.difficulty.hpMult, 1.35);
});

test("Act 1 zones spawn full packs, a boss, and all three rarities", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const enemies = world.debug.enemies();
  const kinds = new Set(enemies.map((enemy) => enemy.kind));
  for (const id of ACT1) assert.ok(kinds.has(id), id);
  assert.ok(kinds.has("crypt_warden"));
  const warden = enemies.find((enemy) => enemy.kind === "crypt_warden");
  assert.equal(warden.miniBoss, true);
  assert.equal(warden.hp, 300);

  const counts = { common: 0, magic: 0, rare: 0 };
  for (const enemy of enemies) {
    if (enemy.miniBoss) continue;
    counts[enemy.rarity] += 1;
    if (enemy.rarity === "common") assert.equal(enemy.affixIds.length, 0);
    if (enemy.rarity === "magic") assert.ok(enemy.affixIds.length >= 2 && enemy.affixIds.length <= 3);
    if (enemy.rarity === "rare") assert.ok(enemy.affixIds.length >= 5 && enemy.affixIds.length <= 8);
  }
  assert.ok(counts.common > 0 && counts.magic > 0 && counts.rare > 0);

  for (const summary of world.debug.zones()) {
    const zone = world.debug.zone(summary.id);
    const packs = zone.plan?.packs || [];
    if (!packs.length) continue;
    const byId = Object.fromEntries(packs.map((pack) => [pack.id, pack.type]));
    for (const pack of packs) {
      if (byId[pack.id] !== "rare") continue;
      for (const neighbor of pack.anchor?.neighbors || []) {
        assert.notEqual(byId[neighbor], "rare", `${summary.id} ${pack.id} beside ${neighbor}`);
      }
    }
  }

  const magic = enemies.find((enemy) => enemy.rarity === "magic" && !enemy.miniBoss);
  const base = defs.enemiesById[magic.kind].hp;
  const rarityHp = Math.round(base * 2.5);
  const mult = magic.level > 1 ? 1 + (magic.level - 1) * 0.08 : 1;
  assert.equal(magic.maxHp, Math.max(1, Math.round(rarityHp * mult)));
});

test("loot rolls read monster rarity and the placeholder rarity bonuses", () => {
  const defs = loadDefs(root);
  const table = {
    rolls: 1,
    always: [{ itemId: "bone_chip", min: 1, max: 1 }],
    entries: [
      { itemId: "bone_chip", weight: 10 },
      { itemId: "shadowfang", weight: 10 },
    ],
  };
  const common = rollLoot(table, defs.itemsById, () => 0, {
    monsterRarity: "common",
    affixCount: 0,
    rarityBonus: defs.lootRarity.common,
  });
  const magic = rollLoot(table, defs.itemsById, () => 0, {
    monsterRarity: "magic",
    affixCount: 2,
    rarityBonus: defs.lootRarity.magic,
  });
  const rare = rollLoot(table, defs.itemsById, () => 0, {
    monsterRarity: "rare",
    affixCount: 6,
    rarityBonus: defs.lootRarity.rare,
  });
  assert.equal(common.length, 2);
  assert.equal(magic.length, 3);
  assert.equal(rare.length, 4);

  const plain = rollLoot(table, defs.itemsById, () => 0.45, { rarityBonus: { extraRolls: 0, rareWeightBonus: 0 } });
  const boosted = rollLoot(table, defs.itemsById, () => 0.45, { rarityBonus: { extraRolls: 0, rareWeightBonus: 1 } });
  assert.equal(plain[1].itemId, "bone_chip");
  assert.equal(boosted[1].itemId, "shadowfang");

  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  const rat = world.debug.enemies().find((enemy) => enemy.kind === "grave_rat" && enemy.rarity === "common");
  defs.lootTables.grave_rat.entries = [{ itemId: "bone_chip", weight: 1 }];
  defs.lootTables.grave_rat.rolls = 1;
  world.debug.hurtEnemy(rat.id, 99999, player.id);
  const commonDrops = world.debug.drops().length;
  world.debug.drops().splice(0);
  const other = world.debug.enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  other.rarity = "rare";
  other.affixIds = ["a", "b", "c", "d", "e", "f"];
  world.debug.hurtEnemy(other.id, 99999, player.id);
  assert.equal(commonDrops, 2);
  assert.equal(world.debug.drops().length, 4);
});

test("a hound's charge is marked first and misses if you step off the line", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  const hound = world.debug.enemies().find((enemy) => enemy.kind === "feral_hound");
  world.debug.enter(player.id, hound.zoneId);
  const spot = findClearing(world.debug.map);
  for (const enemy of world.debug.enemies()) {
    enemy.dead = true;
    enemy.respawnIn = 9999;
  }
  hound.dead = false;
  hound.hp = hound.maxHp;
  hound.respawnIn = 0;
  hound.x = spot.x;
  hound.y = spot.y;
  hound.homeX = spot.x;
  hound.homeY = spot.y;
  hound.phase = null;
  hound.aggroed = false;
  const charge = hound.loadout.abilities.find((ability) => ability.effect === "charge");
  assert.ok(charge);
  for (const key of Object.keys(hound.cd)) hound.cd[key] = 50;
  hound.cd[charge.key] = 0;
  world.debug.place(player.id, spot.x + 90, spot.y);
  const start = player.hp;
  for (let i = 0; i < 30 && !hound.phase; i++) world.step(0.05);
  assert.equal(hound.phase && hound.phase.effect, "charge");
  assert.equal(hound.phase.stage, "windup");
  assert.ok(hound.telegraph && (hound.telegraph.kind === "line" || hound.telegraph.kind === "cone"));
  assert.equal(player.hp, start);
  world.debug.place(player.id, spot.x + 90, spot.y + 110);
  for (let i = 0; i < 40 && hound.phase; i++) world.step(0.05);
  assert.equal(player.hp, start);

  player.hp = start;
  hound.x = spot.x;
  hound.y = spot.y;
  hound.phase = null;
  hound.telegraph = null;
  hound.cd[charge.key] = 0;
  world.debug.place(player.id, spot.x + 90, spot.y);
  for (let i = 0; i < 50 && player.hp === start; i++) world.step(0.05);
  assert.ok(player.hp < start);
});

function findClearing(map) {
  const { cols, rows, tiles, tileSize } = map;
  for (let row = 3; row < rows - 3; row++) {
    for (let col = 3; col < cols - 3; col++) {
      let open = true;
      for (let dy = -3; dy <= 3 && open; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const tile = tiles[(row + dy) * cols + (col + dx)];
          if (isSolid(tile) || isSafeTile(tile)) open = false;
        }
      }
      if (open) return { x: (col + 0.5) * tileSize, y: (row + 0.5) * tileSize };
    }
  }
  throw new Error("no clearing");
}
