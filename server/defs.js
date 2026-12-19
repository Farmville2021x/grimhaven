// Reads the JSON files in /data and checks them before the game starts.
// The messages are meant to be read by a person, not a compiler.

import fs from "fs";
import path from "path";
import { RARITIES, STYLE_ORDER } from "../shared/codex.js";
import { validateAffixes } from "./affixes.js";
import { ROLL_EFFECTS } from "./loot.js";
import { unknownEffects } from "./behaviors.js";
import { validatePacks } from "./packs.js";
import { expandPotionBases, FLASK_ROLLS, validatePotions } from "./potions.js";
import { loadActQuests, useQuestCatalog, validateActQuests } from "./quests.js";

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
  const classFile = read("classes.json");
  const affixFile = read("affixes.json");
  const packFile = read("packs.json");
  const basesFile = read("bases.json");
  const gearAffixes = read("gear-affixes.json");
  const vendors = read("vendors.json");
  const potions = read("potions.json");
  const zones = readZones(dir);
  const quests = loadActQuests(dir);
  useQuestCatalog(quests);

  const items = [...(itemsFile.items || []), ...(basesFile.bases || []), ...expandPotionBases(potions)];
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
  const errors = applyClassFlavor(passives, classFile);
  errors.push(...validate({ game, items, enemies, lootTables, spawns, dialogue, itemsById, enemiesById, passives, lootRarity, zones, gearAffixes, vendors, potions }));
  errors.push(...validateActQuests(quests, { itemsById, enemiesById, zones }));
  errors.push(...validateAffixes(affixFile));
  errors.push(...validatePotions(potions));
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
    gearAffixes,
    vendors,
    potions,
    zones,
    quests,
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

function applyClassFlavor(passives, classFile) {
  const errors = [];
  const list = classFile && Array.isArray(classFile.classes) ? classFile.classes : null;
  if (!list) {
    errors.push("data/classes.json needs a classes list.");
    return errors;
  }
  const byId = new Map();
  for (const entry of list) {
    if (!entry || !entry.id) {
      errors.push("An entry in data/classes.json is missing an id.");
      continue;
    }
    if (byId.has(entry.id)) errors.push(`data/classes.json lists "${entry.id}" twice.`);
    byId.set(entry.id, entry);
  }
  const classIds = new Set((passives.classes || []).map((cls) => cls && cls.id).filter(Boolean));
  for (const id of classIds) {
    if (!byId.has(id)) errors.push(`data/classes.json is missing the ${id} class.`);
  }
  for (const id of byId.keys()) {
    if (!classIds.has(id)) errors.push(`data/classes.json has "${id}", which is not a class in data/passives.json.`);
  }
  for (const cls of passives.classes || []) {
    const extra = byId.get(cls.id);
    if (!extra) continue;
    const description = typeof extra.description === "string" ? extra.description.trim() : "";
    const playStyle = typeof extra.playStyle === "string" ? extra.playStyle.trim() : "";
    const sentences = description.split(/[.!?]+/).map((part) => part.trim()).filter(Boolean);
    if (!description || sentences.length < 1 || sentences.length > 3) {
      errors.push(`Class "${cls.id}" in data/classes.json needs a description of one to three sentences.`);
    }
    if (!playStyle) errors.push(`Class "${cls.id}" in data/classes.json needs a playStyle.`);
    cls.description = description;
    cls.playStyle = playStyle;
  }
  return errors;
}

function validate(defs) {
  const errors = [];
  const { items, enemies, lootTables, spawns, dialogue, itemsById, enemiesById, game, passives, zones, gearAffixes, vendors } = defs;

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
    if (item.visual != null) {
      const visual = item.visual;
      if (!visual || typeof visual !== "object" || Array.isArray(visual)) {
        errors.push(`Item "${item.id}" has a visual field that is not an object.`);
      } else {
        for (const key of ["icon", "equipped", "equippedLeft", "drop", "glow", "draw", "socket"]) {
          if (visual[key] != null && (typeof visual[key] !== "string" || !String(visual[key]).trim())) {
            errors.push(`Item "${item.id}" visual.${key} must be a non-empty string.`);
          }
        }
        if (visual.hand != null && visual.hand !== "left" && visual.hand !== "right") {
          errors.push(`Item "${item.id}" visual.hand must be "left" or "right".`);
        }
        if (visual.socket != null && visual.socket !== "pelvis") {
          errors.push(`Item "${item.id}" visual.socket must be "pelvis" when it is set.`);
        }
        if (visual.equipped && visual.socket !== "pelvis" && visual.hand !== "left" && visual.hand !== "right") {
          errors.push(`Item "${item.id}" has an equipped model and needs visual.hand set to "left" or "right".`);
        }
        if (visual.equippedLeft && !visual.equipped) {
          errors.push(`Item "${item.id}" visual.equippedLeft needs visual.equipped as well.`);
        }
        if (!visual.icon && !visual.equipped && !visual.drop) {
          errors.push(`Item "${item.id}" visual needs an icon, an equipped model, or a drop model.`);
        }
      }
    }
    if (item.equip === "weapon") {
      if (!STYLE_ORDER.includes(item.style)) {
        errors.push(`Weapon "${item.id}" needs a style. Use one of: ${STYLE_ORDER.join(", ")}.`);
      }
      if (!(item.damage > 0)) errors.push(`Weapon "${item.id}" needs a damage number above 0.`);
      if (!(item.cooldown > 0) && item.attacksPerSecond > 0) {
        item.cooldown = Math.round((1 / item.attacksPerSecond) * 100) / 100;
      }
      if (!(item.cooldown > 0)) {
        const fallback = Number(game.attackInterval?.[item.style]);
        if (fallback > 0) item.cooldown = fallback;
      }
      if (!(item.cooldown > 0)) {
        errors.push(`Weapon "${item.id}" needs a cooldown in seconds (for example 0.4), or attacksPerSecond, or a style default in data/game.json.`);
      }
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
            const allowed = item.slot === "flask" ? FLASK_ROLLS : ROLL_EFFECTS;
            if (!allowed.includes(affix.applies)) {
              errors.push(
                `Unique "${item.id}" affix "${affix.id}" is active but applies "${affix.applies}". Use one of: ${allowed.join(", ")}.`,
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
  const starters = game.starterWeapons || {};
  for (const classId of ["knight", "reaver", "ranger", "mage", "necromancer"]) {
    const weaponId = starters[classId];
    if (!itemsById[weaponId] || itemsById[weaponId].equip !== "weapon") {
      errors.push(`data/game.json starterWeapons.${classId} must be a weapon id. It is "${weaponId || ""}".`);
    }
  }
  if (game.currency && !itemsById[game.currency]) {
    errors.push(`data/game.json currency "${game.currency}" is not an item.`);
  }
  if (!game.attackInterval || typeof game.attackInterval !== "object") {
    errors.push("data/game.json needs attackInterval, one pause in seconds per weapon style.");
  } else {
    for (const style of STYLE_ORDER) {
      if (!(Number(game.attackInterval[style]) > 0)) {
        errors.push(`data/game.json attackInterval.${style} needs a time above 0 seconds.`);
      }
    }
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
    if (!group.zone) {
      errors.push(`A spawn for "${group.enemy}" needs a zone id from data/zones.`);
    }
  }

  errors.push(...validateZones(zones || [], enemiesById));
  const bram = dialogue.bram;
  if (!bram) {
    errors.push("data/dialogue.json needs a \"bram\" entry.");
  } else {
    for (const id of bram.items || []) {
      if (!itemsById[id] || itemsById[id].equip !== "weapon") {
        errors.push(`Bram's kit lists "${id}", which is not a weapon in data/items.json.`);
      }
    }
    for (const [classId, weaponId] of Object.entries(bram.byClass || {})) {
      if (!itemsById[weaponId] || itemsById[weaponId].equip !== "weapon") {
        errors.push(`Bram's weapon for "${classId}" is "${weaponId || ""}", which is not a weapon.`);
      }
    }
  }

  errors.push(...validateGear(gearAffixes));
  errors.push(...validateVendors(vendors, itemsById));

  validatePassives(passives, itemsById, errors);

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

const GEAR_SLOTS = ["mainHand", "offHand", "helmet", "body", "gloves", "boots", "belt", "amulet", "ring", "flask"];

function validateGear(pools) {
  const errors = [];
  if (!pools || !Array.isArray(pools.prefixes) || !Array.isArray(pools.suffixes)) {
    errors.push("data/gear-affixes.json needs a prefixes list and a suffixes list.");
    return errors;
  }
  const seen = new Set();
  for (const affix of [...pools.prefixes, ...pools.suffixes]) {
    if (!affix?.id) {
      errors.push("An affix in data/gear-affixes.json is missing an id.");
      continue;
    }
    if (seen.has(affix.id)) errors.push(`Two gear affixes share the id "${affix.id}".`);
    seen.add(affix.id);
    if (!Array.isArray(affix.bands) || affix.bands.length !== 8) {
      errors.push(`Gear affix "${affix.id}" needs 8 level bands.`);
    }
    if (!Array.isArray(affix.slots) || affix.slots.length === 0) {
      errors.push(`Gear affix "${affix.id}" needs a slots list.`);
    }
    for (const slot of affix.slots || []) {
      if (!GEAR_SLOTS.includes(slot)) errors.push(`Gear affix "${affix.id}" uses unknown slot "${slot}".`);
    }
    if (!affix.stat) errors.push(`Gear affix "${affix.id}" needs a stat.`);
    if (affix.active !== true && affix.active !== false) {
      errors.push(`Gear affix "${affix.id}" needs "active": true or false.`);
    }
  }
  return errors;
}

function validateVendors(vendors, itemsById) {
  const errors = [];
  if (!vendors || !Array.isArray(vendors.vendors)) {
    errors.push("data/vendors.json needs a vendors list.");
    return errors;
  }
  const acts = new Set();
  for (const vendor of vendors.vendors) {
    if (!vendor?.id) {
      errors.push("A vendor in data/vendors.json is missing an id.");
      continue;
    }
    if (!(vendor.act >= 1)) errors.push(`Vendor "${vendor.id}" needs an act number.`);
    if (acts.has(vendor.act)) errors.push(`Two vendors share act ${vendor.act}.`);
    acts.add(vendor.act);
    for (const row of vendor.rarities || []) {
      if (!["common", "magic", "rare"].includes(row.id)) {
        errors.push(`Vendor "${vendor.id}" has rarity "${row.id}". Use common, magic, or rare.`);
      }
    }
    for (const id of vendor.bases || []) {
      if (!itemsById[id]) errors.push(`Vendor "${vendor.id}" lists base "${id}", which is not an item.`);
    }
    for (const entry of vendor.stock || []) {
      if (!entry || entry.type !== "gem") {
        errors.push(`Vendor "${vendor.id}" has a stock entry that is not { "type": "gem", "count": number }.`);
        continue;
      }
      if (!(entry.count >= 1)) errors.push(`Vendor "${vendor.id}" gem stock needs a count of at least 1.`);
    }
  }
  if (!acts.has(1)) errors.push("data/vendors.json needs an act 1 vendor.");
  return errors;
}
