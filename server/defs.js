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
  const passives = read("passives.json");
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
  const errors = validate({ game, items, enemies, lootTables, spawns, dialogue, itemsById, enemiesById, passives, lootRarity });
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
    passives,
    affixes: affixFile,
    packs: packFile,
  };
}

function validate(defs) {
  const errors = [];
  const { items, enemies, lootTables, spawns, dialogue, itemsById, enemiesById, game, passives } = defs;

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
  }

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

  validatePassives(passives, itemsById, errors);

  return errors;
}

function validatePassives(passives, itemsById, errors) {
  if (!passives || !Array.isArray(passives.nodes) || !Array.isArray(passives.classes)) {
    errors.push("data/passives.json needs a classes list and a nodes list.");
    return;
  }
  if (!(passives.pointsPerLevel > 0)) errors.push("data/passives.json pointsPerLevel must be a number above 0.");
  if (!(passives.levelCap >= 2)) errors.push("data/passives.json levelCap must be at least 2.");

  const rules = passives.respec || {};
  for (const itemId of [rules.refundItem, rules.resetItem, rules.classItem]) {
    if (!itemId || !itemsById[itemId]) {
      errors.push(`data/passives.json respec item "${itemId || ""}" is not in data/items.json.`);
    }
  }

  const byId = new Map();
  for (const node of passives.nodes) {
    if (!node || typeof node.id !== "string" || !node.id) {
      errors.push("A passive node is missing an id.");
      continue;
    }
    if (byId.has(node.id)) errors.push(`Two passive nodes share the id "${node.id}".`);
    byId.set(node.id, node);
    if (!["small", "notable", "keystone", "start"].includes(node.type)) {
      errors.push(`Passive node "${node.id}" has type "${node.type}". Use small, notable, keystone, or start.`);
    }
    if (typeof node.name !== "string" || !node.name) errors.push(`Passive node "${node.id}" needs a name.`);
    if (!node.stats || typeof node.stats !== "object" || Array.isArray(node.stats)) {
      errors.push(`Passive node "${node.id}" needs a stats object.`);
    }
    if (typeof node.x !== "number" || typeof node.y !== "number") {
      errors.push(`Passive node "${node.id}" needs numeric x and y.`);
    }
    if (!Array.isArray(node.edges)) errors.push(`Passive node "${node.id}" needs an edges list.`);
    if (node.weaponStyle != null) {
      const styles = Array.isArray(node.weaponStyle) ? node.weaponStyle : [node.weaponStyle];
      for (const style of styles) {
        if (!STYLE_ORDER.includes(style)) {
          errors.push(`Passive node "${node.id}" has weapon style "${style}". Use one of: ${STYLE_ORDER.join(", ")}.`);
        }
      }
    }
  }

  for (const node of passives.nodes) {
    if (!node?.edges) continue;
    for (const otherId of node.edges) {
      const other = byId.get(otherId);
      if (!other) {
        errors.push(`Passive node "${node.id}" links to "${otherId}", which does not exist.`);
        continue;
      }
      if (!other.edges?.includes(node.id)) {
        errors.push(`Passive link ${node.id} → ${otherId} needs to run both ways.`);
      }
    }
  }

  if (passives.classes.length !== 5) errors.push("data/passives.json needs exactly five classes.");
  const seenClass = new Set();
  for (const cls of passives.classes) {
    if (!cls?.id || seenClass.has(cls.id)) errors.push("Each class needs its own id.");
    seenClass.add(cls?.id);
    const start = byId.get(cls?.startNode);
    if (!start || start.type !== "start") {
      errors.push(`Class "${cls?.id}" needs a start node whose type is start.`);
    }
    if (cls?.bonusStyle && !STYLE_ORDER.includes(cls.bonusStyle)) {
      errors.push(`Class "${cls?.id}" bonusStyle "${cls.bonusStyle}" is not a weapon style.`);
    }
  }

  const first = passives.classes[0]?.startNode;
  if (first && byId.has(first)) {
    const seen = new Set([first]);
    const queue = [first];
    for (let head = 0; head < queue.length; head++) {
      for (const next of byId.get(queue[head]).edges || []) {
        if (seen.has(next)) continue;
        seen.add(next);
        queue.push(next);
      }
    }
    if (seen.size !== byId.size) {
      errors.push(`The passive tree has ${byId.size - seen.size} nodes that cannot be reached from the first class.`);
    }
  }
}
