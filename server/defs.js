// Reads the JSON files in /data and checks them before the game starts.
// The messages are meant to be read by a person, not a compiler.

import fs from "fs";
import path from "path";
import { RARITIES, STYLE_ORDER } from "../shared/codex.js";
import { validateAffixes } from "./affixes.js";
import { ROLL_EFFECTS } from "./loot.js";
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
  const errors = validate({ game, items, enemies, lootTables, spawns, dialogue, itemsById, enemiesById, lootRarity });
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
  };
}

function validate(defs) {
  const errors = [];
  const { items, enemies, lootTables, spawns, dialogue, itemsById, enemiesById, game } = defs;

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
    if (item.bound === true || item.soulbound === true) {
      errors.push(`Item "${item.id}" is marked bound. Grimhaven items stay tradeable. Remove bound.`);
    }
    if (item.equip === "weapon") {
      if (!STYLE_ORDER.includes(item.style)) {
        errors.push(`Weapon "${item.id}" needs a style. Use one of: ${STYLE_ORDER.join(", ")}.`);
      }
      if (!(item.damage > 0)) errors.push(`Weapon "${item.id}" needs a damage number above 0.`);
      if (!(item.cooldown > 0)) errors.push(`Weapon "${item.id}" needs a cooldown in seconds (for example 0.4).`);
    }
    if (item.rarity === "unique" || item.veryRare) {
      if (!Array.isArray(item.affixes) || item.affixes.length === 0) {
        errors.push(`Unique "${item.id}" needs an affixes list. Each line rolls between min and max.`);
      } else {
        const seenAffix = new Set();
        for (const affix of item.affixes) {
          if (!affix.id) {
            errors.push(`Unique "${item.id}" has an affix with no id.`);
            continue;
          }
          if (seenAffix.has(affix.id)) errors.push(`Unique "${item.id}" lists affix "${affix.id}" twice.`);
          seenAffix.add(affix.id);
          if (!(Number(affix.max) >= Number(affix.min))) {
            errors.push(`Unique "${item.id}" affix "${affix.id}" needs max greater than or equal to min.`);
          }
          if (!affix.text) errors.push(`Unique "${item.id}" affix "${affix.id}" needs text. Use {value} where the rolled number goes.`);
          if (affix.active === true) {
            if (!ROLL_EFFECTS.includes(affix.applies)) {
              errors.push(
                `Unique "${item.id}" affix "${affix.id}" is active but applies "${affix.applies}". Use one of: ${ROLL_EFFECTS.join(", ")}.`,
              );
            }
          } else if (affix.active !== false) {
            errors.push(`Unique "${item.id}" affix "${affix.id}" needs "active": true or false.`);
          }
        }
      }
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

  const seenUnique = new Set();
  for (const [name, table] of Object.entries(lootTables)) {
    const rows = [...(table.always || []), ...(table.currency || []), ...(table.uniques || [])];
    for (const row of rows) {
      if (row.itemId && !itemsById[row.itemId]) {
        errors.push(`Loot table "${name}" lists item "${row.itemId}", which is not in data/items.json.`);
      }
    }
    if (table.noUniques && (table.uniques || []).length) {
      errors.push(`Loot table "${name}" says noUniques, but it still lists uniques. Take one of those away.`);
    }
    for (const row of table.uniques || []) {
      const item = row.itemId ? itemsById[row.itemId] : null;
      if (!item) continue;
      if (item.rarity !== "unique" || !item.veryRare) {
        errors.push(`Loot table "${name}" rolls "${row.itemId}" as a unique, but that item is not rarity unique with veryRare true.`);
      }
      if (!(Number(row.oneIn) > 0)) {
        errors.push(`Loot table "${name}" unique "${row.itemId}" needs a oneIn number, such as 50000 for a 1 in 50,000 chance.`);
      }
      if (seenUnique.has(row.itemId)) errors.push(`Unique "${row.itemId}" is listed on more than one loot table.`);
      seenUnique.add(row.itemId);
    }
    if (table.rates) checkRates(errors, `loot table "${name}" rates`, table.rates, false);
  }

  if (!lootTables.grave_rat?.noUniques) {
    errors.push('Loot table "grave_rat" must set "noUniques": true. Grave rats never drop uniques.');
  }

  for (const id of ["common", "magic", "rare"]) {
    checkRates(errors, `_rarity.${id}`, defs.lootRarity?.[id], true);
  }

  for (const group of spawns) {
    if (!enemiesById[group.enemy]) {
      errors.push(`data/spawns.json asks for "${group.enemy}", which is not in data/enemies.json.`);
    }
    if (typeof group.tileX !== "number" || typeof group.tileY !== "number") {
      errors.push(`A spawn for "${group.enemy}" needs numeric tileX and tileY.`);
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

function checkRates(errors, label, row, wantCoin) {
  if (!row) {
    errors.push(`data/loot-tables.json ${label} is missing.`);
    return;
  }
  if (!(row.gearChance >= 0 && row.gearChance <= 1)) {
    errors.push(`data/loot-tables.json ${label} needs gearChance from 0 to 1.`);
  }
  if (!(row.gearCount >= 1)) {
    errors.push(`data/loot-tables.json ${label} needs gearCount of at least 1.`);
  }
  const tiers = row.tiers || {};
  let total = 0;
  for (const tier of ["common", "magic", "rare"]) {
    if (typeof tiers[tier] !== "number" || tiers[tier] < 0) {
      errors.push(`data/loot-tables.json ${label} tiers.${tier} needs a number from 0 up.`);
    } else {
      total += tiers[tier];
    }
  }
  if (Math.abs(total - 100) > 0.01) {
    errors.push(`data/loot-tables.json ${label} tiers should add up to 100. They add up to ${total}.`);
  }
  if (typeof row.uniqueMultiplier !== "number") {
    errors.push(`data/loot-tables.json ${label} needs a uniqueMultiplier (1, 5, or 20).`);
  }
  if (wantCoin && !(row.ancientCoin >= 0)) {
    errors.push(`data/loot-tables.json ${label} needs an ancientCoin chance.`);
  }
}
