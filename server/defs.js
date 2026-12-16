// Reads the JSON files in /data and checks them before the game starts.
// The messages are meant to be read by a person, not a compiler.

import fs from "fs";
import path from "path";
import { RARITIES, STYLE_ORDER } from "../shared/codex.js";
import { validateAffixes } from "./affixes.js";
import { unknownEffects } from "./behaviors.js";
import { validatePacks } from "./packs.js";

export function loadDefs(root) {
  const dir = path.join(root, "data");
  const read = (name) => {
    const file = path.join(dir, name);
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (err) {
      throw new Error(`Could not read data/${name}. ${err.message}`);
    }
  };

  const game = read("game.json");
  const itemsFile = read("items.json");
  const enemiesFile = read("enemies.json");
  const lootFile = read("loot-tables.json");
  const spawnsFile = read("spawns.json");
  const dialogue = read("dialogue.json");
  const affixFile = read("affixes.json");
  const packFile = read("packs.json");
  const zones = readZones(dir);

  const items = itemsFile.items || [];
  const enemies = enemiesFile.enemies || [];
  const spawns = spawnsFile.groups || [];
  const lootRarity = lootFile._rarity || {};
  const lootTables = {};
  for (const [key, value] of Object.entries(lootFile)) {
    if (key.startsWith("_")) continue;
    lootTables[key] = value;
  }

  const itemsById = Object.fromEntries(items.map((item) => [item.id, item]));
  const enemiesById = Object.fromEntries(enemies.map((enemy) => [enemy.id, enemy]));
  const errors = validate({ game, items, enemies, lootTables, spawns, dialogue, itemsById, enemiesById, lootRarity, zones });
  errors.push(...validateAffixes(affixFile));
  errors.push(...validatePacks(packFile, enemiesById));
  errors.push(...unknownEffects(enemies, affixFile.affixes || []));
  if (errors.length) {
    throw new Error(
      ["Grimhaven could not start. Fix these, then run npm start again:", ...errors.map((e) => `  • ${e}`)].join("\n"),
    );
  }

  return {
    game,
    items,
    enemies,
    lootTables,
    lootRarity,
    spawns,
    dialogue,
    itemsById,
    enemiesById,
    affixes: affixFile,
    packs: packFile,
    zones,
  };
}

function readZones(dir) {
  const zoneDir = path.join(dir, "zones");
  if (!fs.existsSync(zoneDir)) {
    throw new Error("Could not read data/zones. Add one JSON file per act.");
  }
  const zones = [];
  for (const name of fs.readdirSync(zoneDir).filter((file) => file.endsWith(".json")).sort()) {
    let json;
    try {
      json = JSON.parse(fs.readFileSync(path.join(zoneDir, name), "utf8"));
    } catch (err) {
      throw new Error(`Could not read data/zones/${name}. ${err.message}`);
    }
    const list = Array.isArray(json) ? json : json.zones;
    if (!Array.isArray(list)) {
      throw new Error(`data/zones/${name} needs a "zones" list.`);
    }
    zones.push(...list);
  }
  return zones;
}

function validate(defs) {
  const errors = [];
  const { items, enemies, lootTables, spawns, dialogue, itemsById, enemiesById, game, zones } = defs;

  const seen = new Set();
  for (const item of items) {
    if (!item.id) {
      errors.push("An item in data/items.json is missing an id.");
      continue;
    }
    if (seen.has(item.id)) errors.push(`Two items share the id "${item.id}". Ids must be unique.`);
    seen.add(item.id);
    if (!item.name) errors.push(`Item "${item.id}" needs a name.`);
    if (!RARITIES.includes(item.rarity)) {
      errors.push(`Item "${item.id}" has rarity "${item.rarity}". Use one of: ${RARITIES.join(", ")}.`);
    }
    if (item.equip === "weapon") {
      if (!STYLE_ORDER.includes(item.style)) {
        errors.push(`Weapon "${item.id}" needs a style. Use one of: ${STYLE_ORDER.join(", ")}.`);
      }
      if (!(item.damage > 0)) errors.push(`Weapon "${item.id}" needs a damage number above 0.`);
      if (!(item.cooldown > 0)) errors.push(`Weapon "${item.id}" needs a cooldown in seconds (for example 0.4).`);
    }
  }

  if (!itemsById[game.starterWeapon] || itemsById[game.starterWeapon].equip !== "weapon") {
    errors.push(`data/game.json starterWeapon "${game.starterWeapon}" must be a weapon id from data/items.json.`);
  }

  const enemyIds = new Set();
  for (const enemy of enemies) {
    if (!enemy.id) {
      errors.push("A monster in data/enemies.json is missing an id.");
      continue;
    }
    if (enemyIds.has(enemy.id)) errors.push(`Two monsters share the id "${enemy.id}".`);
    enemyIds.add(enemy.id);
    if (!(enemy.hp > 0)) errors.push(`Monster "${enemy.id}" needs hp above 0.`);
    if (!lootTables[enemy.lootTable]) {
      errors.push(`Monster "${enemy.id}" uses loot table "${enemy.lootTable}", which is not in data/loot-tables.json.`);
    }
  }

  for (const [name, table] of Object.entries(lootTables)) {
    const rows = [...(table.always || []), ...(table.entries || [])];
    for (const row of rows) {
      if (row.itemId && !itemsById[row.itemId]) {
        errors.push(`Loot table "${name}" lists item "${row.itemId}", which is not in data/items.json.`);
      }
    }
  }

  for (const group of spawns) {
    if (!enemiesById[group.enemy]) {
      errors.push(`data/spawns.json asks for "${group.enemy}", which is not in data/enemies.json.`);
    }
    if (typeof group.tileX !== "number" || typeof group.tileY !== "number") {
      errors.push(`A spawn for "${group.enemy}" needs numeric tileX and tileY.`);
    }
    if (!group.zone) {
      errors.push(`A spawn for "${group.enemy}" needs a zone id from data/zones.`);
    }
  }

  errors.push(...validateZones(zones || [], enemiesById));

  for (const id of ["common", "magic", "rare"]) {
    const row = defs.lootRarity?.[id];
    if (!row || typeof row.extraRolls !== "number") {
      errors.push(`data/loot-tables.json "_rarity.${id}" needs a numeric extraRolls. The Loot agent tunes this.`);
    }
  }

  const bram = dialogue.bram;
  if (!bram) {
    errors.push("data/dialogue.json needs a \"bram\" entry.");
  } else {
    for (const id of bram.items || []) {
      if (!itemsById[id] || itemsById[id].equip !== "weapon") {
        errors.push(`Bram's kit lists "${id}", which is not a weapon in data/items.json.`);
      }
    }
  }

  return errors;
}

function validateZones(zones, enemiesById) {
  const errors = [];
  if (!zones.length) {
    errors.push("data/zones needs at least one zone.");
    return errors;
  }
  const ids = new Set();
  for (const zone of zones) {
    if (!zone.id) {
      errors.push("A zone is missing an id.");
      continue;
    }
    if (ids.has(zone.id)) errors.push(`Two zones share the id "${zone.id}".`);
    ids.add(zone.id);
    if (!zone.name) errors.push(`Zone "${zone.id}" needs a name.`);
    if (!(zone.levelMin >= 1) || !(zone.levelMax >= zone.levelMin)) {
      errors.push(`Zone "${zone.id}" needs a level range (levelMin and levelMax).`);
    }
    if (zone.boss && !enemiesById[zone.boss]) {
      errors.push(`Zone "${zone.id}" lists boss "${zone.boss}", which is not in data/enemies.json.`);
    }
    for (const enemyId of zone.packs?.types || []) {
      if (!enemiesById[enemyId]) {
        errors.push(`Zone "${zone.id}" lists monster "${enemyId}", which is not in data/enemies.json.`);
      }
    }
    if (!zone.safe) {
      const count = zone.packs?.count || 0;
      if (count < 10) errors.push(`Zone "${zone.id}" needs at least 10 packs. It has ${count}.`);
      if (zone.kind === "outdoor" && (zone.cols < 120 || zone.rows < 120)) {
        errors.push(`Outdoor zone "${zone.id}" should be about 130 by 130 tiles.`);
      }
      if (zone.kind === "dungeon" && (zone.cols < 90 || zone.rows < 90)) {
        errors.push(`Dungeon "${zone.id}" should be about 100 by 100 tiles.`);
      }
      if (zone.kind === "outdoor" && (count < 12 || count > 18)) {
        errors.push(`Outdoor zone "${zone.id}" should have 12 to 18 packs.`);
      }
      if (zone.kind === "dungeon" && (count < 10 || count > 14)) {
        errors.push(`Dungeon "${zone.id}" should have 10 to 14 packs.`);
      }
    }
  }
  for (const zone of zones) {
    const gateIds = new Set((zone.gates || []).map((gate) => gate.id));
    for (const gate of zone.gates || []) {
      if (!gate.id || !gate.to || !gate.entrance) {
        errors.push(`Zone "${zone.id}" has a gate missing an id, a destination, or an entrance name.`);
        continue;
      }
      if (!ids.has(gate.to)) {
        errors.push(`Zone "${zone.id}" gate "${gate.id}" leads to "${gate.to}", which is not a zone.`);
      }
    }
    void gateIds;
  }
  for (const zone of zones) {
    for (const gate of zone.gates || []) {
      const dest = zones.find((other) => other.id === gate.to);
      if (!dest) continue;
      const match = (dest.gates || []).some((other) => other.id === gate.entrance);
      if (!match && !(dest.kind === "town" && gate.entrance)) {
        errors.push(`Zone "${zone.id}" arrives at "${gate.entrance}" in "${gate.to}", but that entrance does not exist.`);
      }
    }
  }
  return errors;
}
