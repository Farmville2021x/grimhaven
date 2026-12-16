// Act 1 quests, and the only place a granted gem is created.
// grantGem puts a gem in the pack. addGemQuality improves one gem the player
// already owns. Quest turn-in and the gem trade call those two functions.
// The Drowned Mill is a full clear: every pack in the dungeon when you accept
// has to be wiped once. Each monster already carries a pack id, so this is a
// counter. A respawn does not undo a finished pack, and creatures a boss digs
// up are not part of a pack.

import fs from "fs";
import path from "path";
import { INVENTORY_SLOTS } from "../shared/balance.js";
import { isSolid, T } from "../shared/tiles.js";

export const DIFFICULTIES = ["normal", "cruel", "merciless"];

const TARGET_NAMES = {
  grave_rat: "Grave rats",
  crypt_warden: "the Crypt Warden",
  old_tom: "Old Tom",
  gallows_knight: "the Gallows Knight",
};

const PAY_LABELS = {
  bone_chips: "Bone Chips",
  gold: "Ancient Coins",
};

let catalog = null;
let gemSeq = 1;

export function useQuestCatalog(data) {
  catalog = data || null;
}

export function loadActQuests(dataDir) {
  const file = path.join(dataDir, "quests", "act1.json");
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    throw new Error(`Could not read data/quests/act1.json. ${err.message}`);
  }
}

export function validateActQuests(data, ctx) {
  const errors = [];
  const quests = data?.quests;
  const npcs = data?.npcs;
  if (!Array.isArray(quests) || !quests.length) {
    errors.push("data/quests/act1.json needs a quests list.");
    return errors;
  }
  if (!Array.isArray(npcs) || !npcs.length) {
    errors.push("data/quests/act1.json needs an npcs list.");
    return errors;
  }
  const zoneIds = new Set((ctx.zones || []).map((zone) => zone.id));
  const npcById = new Map();
  for (const npc of npcs) {
    if (!npc?.id) {
      errors.push("A quest NPC is missing an id.");
      continue;
    }
    if (npcById.has(npc.id)) errors.push(`Two quest NPCs share the id "${npc.id}".`);
    npcById.set(npc.id, npc);
    if (!npc.name) errors.push(`Quest NPC "${npc.id}" needs a name.`);
    if (!zoneIds.has(npc.zone)) errors.push(`Quest NPC "${npc.id}" stands in unknown zone "${npc.zone || ""}".`);
    const kind = npc.anchor?.kind;
    if (kind !== "existing" && kind !== "landmark" && kind !== "entrance") {
      errors.push(`Quest NPC "${npc.id}" needs an anchor of existing, landmark, or entrance.`);
    }
  }
  const seenQuest = new Set();
  const seenGem = new Set();
  for (const quest of quests) {
    if (!quest?.id) {
      errors.push("A quest is missing an id.");
      continue;
    }
    if (seenQuest.has(quest.id)) errors.push(`Two quests share the id "${quest.id}".`);
    seenQuest.add(quest.id);
    if (!quest.name) errors.push(`Quest "${quest.id}" needs a name.`);
    const giver = npcById.get(quest.giverNpc);
    if (!giver) errors.push(`Quest "${quest.id}" giver "${quest.giverNpc || ""}" is not in the npc list.`);
    else if (giver.zone !== quest.zone) {
      errors.push(`Quest "${quest.id}" says zone "${quest.zone}", but ${giver.name} stands in "${giver.zone}".`);
    }
    if (quest.repeatPerDifficulty !== true) {
      errors.push(`Quest "${quest.id}" must set repeatPerDifficulty to true.`);
    }
    for (const diff of DIFFICULTIES) {
      const band = quest.levelBand?.[diff];
      if (!(band?.min >= 1) || !(band?.max >= band.min)) {
        errors.push(`Quest "${quest.id}" needs a ${diff} level band with min and max.`);
      }
    }
    const objective = quest.objective || {};
    if (objective.type === "kill_count") {
      if (!ctx.enemiesById[objective.target]) {
        errors.push(`Quest "${quest.id}" counts "${objective.target || ""}", which is not a monster.`);
      }
      if (!(objective.count >= 1)) errors.push(`Quest "${quest.id}" needs a kill count of at least 1.`);
      if (objective.zone && !zoneIds.has(objective.zone)) {
        errors.push(`Quest "${quest.id}" counts kills in unknown zone "${objective.zone}".`);
      }
    } else if (objective.type === "kill_boss") {
      if (!ctx.enemiesById[objective.target]) {
        errors.push(`Quest "${quest.id}" names boss "${objective.target || ""}", which is not a monster.`);
      }
    } else if (objective.type === "clear_zone") {
      if (!zoneIds.has(objective.zone)) {
        errors.push(`Quest "${quest.id}" clears unknown zone "${objective.zone || ""}".`);
      }
    } else {
      errors.push(`Quest "${quest.id}" has an objective type the game does not know.`);
    }
    const reward = quest.reward || {};
    if (reward.type === "gem_choice") {
      if (!Array.isArray(reward.pool) || reward.pool.length < 1) {
        errors.push(`Quest "${quest.id}" needs a gem pool.`);
      }
      for (const gemId of reward.pool || []) {
        if (seenGem.has(gemId)) errors.push(`Gem "${gemId}" is in more than one quest pool.`);
        seenGem.add(gemId);
        if (!data.gemNames?.[gemId]) errors.push(`Gem "${gemId}" needs a name in gemNames.`);
      }
    } else if (reward.type === "gem_quality") {
      if (!(reward.amount >= 1)) errors.push(`Quest "${quest.id}" needs a gem quality amount, such as 5.`);
    } else {
      errors.push(`Quest "${quest.id}" reward must be gem_choice or gem_quality.`);
    }
    for (const key of ["bone_chips", "gold"]) {
      const price = quest.tradePrice?.[key];
      if (!price || !(price.qty >= 1) || !ctx.itemsById[price.itemId]) {
        errors.push(`Quest "${quest.id}" trade price "${key}" needs a real item and a quantity.`);
      }
    }
  }
  return errors;
}

export function emptyQuestLog() {
  return { normal: {}, cruel: {}, merciless: {} };
}

export function normalizeQuestLog(saved) {
  const out = emptyQuestLog();
  if (!saved || typeof saved !== "object") return out;
  for (const diff of DIFFICULTIES) {
    const bucket = saved[diff];
    if (!bucket || typeof bucket !== "object") continue;
    for (const [id, state] of Object.entries(bucket)) {
      if (!state || typeof state !== "object") continue;
      const packKills = {};
      if (state.packKills && typeof state.packKills === "object") {
        for (const [packId, count] of Object.entries(state.packKills)) {
          packKills[String(packId).slice(0, 24)] = Math.max(0, count | 0);
        }
      }
      const packsNeeded = [];
      if (Array.isArray(state.packsNeeded)) {
        for (const pack of state.packsNeeded) {
          if (!pack?.id) continue;
          packsNeeded.push({ id: String(pack.id).slice(0, 24), count: Math.max(0, pack.count | 0) });
        }
      }
      out[diff][String(id).slice(0, 48)] = {
        status: state.status === "complete" ? "complete" : "active",
        kills: Math.max(0, state.kills | 0),
        rewardGem: state.rewardGem ? String(state.rewardGem).slice(0, 64) : null,
        packKills,
        packsNeeded,
      };
    }
  }
  return out;
}

function gemLabel(gemId) {
  return catalog?.gemNames?.[gemId] || String(gemId || "").replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function canon(difficulty) {
  return DIFFICULTIES.includes(difficulty) ? difficulty : "normal";
}

function questById(data, id) {
  return (data?.quests || []).find((quest) => quest.id === id) || null;
}

function stateOf(player, difficulty, questId) {
  return player?.quests?.[canon(difficulty)]?.[questId] || null;
}

function bandFor(quest, difficulty) {
  return quest.levelBand?.[canon(difficulty)] || quest.levelBand?.normal || { min: 1, max: 1 };
}

export function isReady(quest, state) {
  if (!quest || !state || state.status === "complete") return false;
  const objective = quest.objective || {};
  if (objective.type === "kill_count" || objective.type === "kill_boss") {
    const need = objective.type === "kill_boss" ? 1 : objective.count;
    return (state.kills | 0) >= need;
  }
  if (objective.type === "clear_zone") {
    const needed = state.packsNeeded || [];
    if (!needed.length) return false;
    return needed.every((pack) => (state.packKills?.[pack.id] || 0) >= pack.count);
  }
  return false;
}

export function progressText(quest, state) {
  if (isReady(quest, state)) return "Ready to turn in";
  const objective = quest.objective || {};
  if (objective.type === "kill_count") {
    const name = TARGET_NAMES[objective.target] || objective.target;
    return `${name} ${state?.kills | 0}/${objective.count}`;
  }
  if (objective.type === "kill_boss") {
    return `Kill ${TARGET_NAMES[objective.target] || objective.target}`;
  }
  if (objective.type === "clear_zone") {
    const needed = state?.packsNeeded || [];
    const done = needed.filter((pack) => (state.packKills?.[pack.id] || 0) >= pack.count).length;
    return `Packs cleared ${done}/${needed.length}`;
  }
  return "In progress";
}

function ownedGems(player) {
  return (player?.inventory || []).filter((slot) => slot && slot.type === "gem" && slot.gemId);
}

function countItem(player, itemId) {
  let total = 0;
  for (const slot of player?.inventory || []) {
    if (!slot || slot.type === "gem" || slot.itemId !== itemId) continue;
    total += slot.qty || 1;
  }
  return total;
}

function takeItem(player, itemId, qty) {
  let left = qty;
  const inventory = player.inventory || [];
  for (let i = inventory.length - 1; i >= 0 && left > 0; i--) {
    const slot = inventory[i];
    if (!slot || slot.type === "gem" || slot.itemId !== itemId) continue;
    const have = slot.qty || 1;
    const use = Math.min(have, left);
    slot.qty = have - use;
    left -= use;
    if (slot.qty <= 0) inventory.splice(i, 1);
  }
  return left <= 0;
}

export function grantGem(player, gemId) {
  const id = String(gemId || "").trim();
  if (!player || !/^[a-z0-9_]+$/i.test(id) || id.length > 64) {
    return { ok: false, error: "That gem is not real." };
  }
  if (!Array.isArray(player.inventory)) player.inventory = [];
  if (player.inventory.length >= INVENTORY_SLOTS) {
    return { ok: false, error: "Your pack is full." };
  }
  gemSeq += 1;
  const slot = {
    uid: (`g${gemSeq.toString(36)}${Math.random().toString(36).slice(2, 6)}`).slice(0, 24),
    type: "gem",
    itemId: `gem_${id}`,
    gemId: id,
    name: gemLabel(id),
    quality: 0,
    qty: 1,
  };
  player.inventory.push(slot);
  return { ok: true, slot };
}

export function addGemQuality(player, gemUid, amount) {
  const add = amount | 0;
  if (!(add > 0)) return { ok: false, error: "That would not improve a gem." };
  const slot = (player?.inventory || []).find((entry) => entry && entry.type === "gem" && entry.uid === gemUid);
  if (!slot) return { ok: false, error: "You have no gem to improve." };
  slot.quality = Math.max(0, (slot.quality | 0) + add);
  return { ok: true, slot };
}

function panel(npc, lines, choices) {
  return {
    npcId: npc.id,
    name: npc.name || "Someone",
    title: npc.title || "",
    lines: lines.filter(Boolean),
    choices: [...choices, { action: "close", label: "Leave" }],
  };
}

function levelLine(band) {
  if (band.min === band.max) return `This is meant for level ${band.min}.`;
  return `This is meant for levels ${band.min}–${band.max}.`;
}

function rewardChoices(quest, player) {
  const reward = quest.reward || {};
  if (reward.type === "gem_choice") {
    return (reward.pool || []).map((gemId) => ({
      action: "choose",
      questId: quest.id,
      gemId,
      label: gemLabel(gemId),
    }));
  }
  return ownedGems(player).map((slot) => ({
    action: "choose",
    questId: quest.id,
    gemUid: slot.uid,
    label: `${slot.name || gemLabel(slot.gemId)} (quality ${slot.quality || 0}%) — add ${reward.amount}%`,
  }));
}

function rewardDialogue(quest, npc, player, error) {
  const gems = quest.reward?.type === "gem_quality" ? ownedGems(player) : null;
  const lines = [...(quest.speech?.ready || ["Choose your reward."])];
  if (error) lines.unshift(error);
  if (gems && !gems.length) {
    lines.push("You have no gem yet. Bring me one you already carry, and I will add quality to it.");
    return panel(npc, lines, []);
  }
  return panel(npc, lines, rewardChoices(quest, player));
}

function tradeDialogue(quest, npc, state, error) {
  const pool = (quest.reward?.pool || []).filter((gemId) => gemId !== state?.rewardGem);
  const lines = [...(quest.speech?.done || ["I can sell you another gem from that list."])];
  lines.push("Bone chips or ancient coins. The ancient coin is the gold price.");
  if (error) lines.unshift(error);
  const choices = [];
  for (const gemId of pool) {
    const chips = quest.tradePrice?.bone_chips;
    const gold = quest.tradePrice?.gold;
    if (chips) {
      choices.push({
        action: "buy",
        questId: quest.id,
        gemId,
        pay: "bone_chips",
        label: `${gemLabel(gemId)} — ${chips.qty} bone chip${chips.qty === 1 ? "" : "s"}`,
      });
    }
    if (gold) {
      choices.push({
        action: "buy",
        questId: quest.id,
        gemId,
        pay: "gold",
        label: `${gemLabel(gemId)} — ${gold.qty} ancient coin${gold.qty === 1 ? "" : "s"}`,
      });
    }
  }
  return panel(npc, lines, choices);
}

export function buildTalk(data, player, npc, difficulty) {
  if (!npc) return null;
  const quest = (data?.quests || []).find((entry) => entry.giverNpc === npc.id);
  if (!quest) {
    return panel(npc, [`${npc.name} has nothing for you right now.`], []);
  }
  const state = stateOf(player, difficulty, quest.id);
  const band = bandFor(quest, difficulty);
  if (state?.status === "complete") {
    if (quest.reward?.type === "gem_choice") {
      return panel(npc, quest.speech?.done || ["That work is done."], [
        { action: "trade", questId: quest.id, label: "Gem Trade" },
      ]);
    }
    return panel(npc, quest.speech?.done || ["That work is done."], []);
  }
  if (state?.status === "active") {
    if (isReady(quest, state)) return rewardDialogue(quest, npc, player);
    const lines = [...(quest.speech?.accepted || []), progressText(quest, state)];
    return panel(npc, lines, []);
  }
  if ((player.level | 0) < band.min) {
    return panel(
      npc,
      [`Come back when you are level ${band.min}.`, levelLine(band)],
      [],
    );
  }
  return panel(npc, [...(quest.speech?.offer || [quest.name]), levelLine(band)], [
    { action: "accept", questId: quest.id, label: "I'll do it." },
  ]);
}

export function applyChoice(data, player, npc, difficulty, msg, packsIn) {
  const quest = questById(data, msg?.questId);
  if (!player || !npc || !quest || quest.giverNpc !== npc.id) {
    return { ok: false, error: "Step closer to the person who gave you that." };
  }
  const diff = canon(difficulty);
  if (!player.quests) player.quests = emptyQuestLog();
  if (!player.quests[diff]) player.quests[diff] = {};
  const bucket = player.quests[diff];
  const state = bucket[quest.id] || null;
  const action = msg?.action;

  if (action === "accept") {
    if (state) return { ok: false, error: "You already took that on.", dialogue: buildTalk(data, player, npc, diff) };
    const band = bandFor(quest, difficulty);
    if ((player.level | 0) < band.min) {
      return { ok: false, error: `Come back at level ${band.min}.`, dialogue: buildTalk(data, player, npc, diff) };
    }
    const next = { status: "active", kills: 0, rewardGem: null, packKills: {}, packsNeeded: [] };
    if (quest.objective?.type === "clear_zone") {
      const packs = typeof packsIn === "function" ? packsIn(quest.objective.zone) : [];
      next.packsNeeded = (packs || [])
        .filter((pack) => pack?.id && pack.count > 0)
        .map((pack) => ({ id: String(pack.id), count: pack.count | 0 }));
    }
    bucket[quest.id] = next;
    return {
      ok: true,
      dialogue: panel(npc, [...(quest.speech?.accepted || []), progressText(quest, next)], []),
    };
  }

  if (action === "choose") {
    if (!state || state.status !== "active" || !isReady(quest, state)) {
      return { ok: false, error: "That is not ready to turn in.", dialogue: buildTalk(data, player, npc, diff) };
    }
    if (quest.reward?.type === "gem_choice") {
      const gemId = String(msg.gemId || "");
      if (!(quest.reward.pool || []).includes(gemId)) {
        return { ok: false, error: "That gem is not one of the choices.", dialogue: rewardDialogue(quest, npc, player) };
      }
      const granted = grantGem(player, gemId);
      if (!granted.ok) {
        return { ok: false, error: granted.error, dialogue: rewardDialogue(quest, npc, player, granted.error) };
      }
      state.status = "complete";
      state.rewardGem = gemId;
      return {
        ok: true,
        dialogue: panel(npc, [`${granted.slot.name} is yours. It is in your pack.`], []),
      };
    }
    const improved = addGemQuality(player, String(msg.gemUid || ""), quest.reward?.amount | 0);
    if (!improved.ok) {
      return { ok: false, error: improved.error, dialogue: rewardDialogue(quest, npc, player, improved.error) };
    }
    state.status = "complete";
    state.rewardGem = improved.slot.gemId;
    return {
      ok: true,
      dialogue: panel(
        npc,
        [`${improved.slot.name} is now quality ${improved.slot.quality}%.`],
        [],
      ),
    };
  }

  if (action === "trade") {
    if (state?.status !== "complete" || quest.reward?.type !== "gem_choice") {
      return { ok: false, error: "Finish the task before you buy a gem.", dialogue: buildTalk(data, player, npc, diff) };
    }
    return { ok: true, dialogue: tradeDialogue(quest, npc, state) };
  }

  if (action === "buy") {
    if (state?.status !== "complete" || quest.reward?.type !== "gem_choice") {
      return { ok: false, error: "Finish the task before you buy a gem.", dialogue: buildTalk(data, player, npc, diff) };
    }
    const gemId = String(msg.gemId || "");
    if (!(quest.reward.pool || []).includes(gemId)) {
      return { ok: false, error: "That gem is not for sale here.", dialogue: tradeDialogue(quest, npc, state) };
    }
    if (gemId === state.rewardGem) {
      return {
        ok: false,
        error: "That one was your free gem. Pick a different one.",
        dialogue: tradeDialogue(quest, npc, state, "That one was your free gem. Pick a different one."),
      };
    }
    const pay = msg.pay === "gold" ? "gold" : msg.pay === "bone_chips" ? "bone_chips" : "";
    const price = pay ? quest.tradePrice?.[pay] : null;
    if (!price) return { ok: false, error: "Say whether you are paying bone chips or gold.", dialogue: tradeDialogue(quest, npc, state) };
    if (countItem(player, price.itemId) < price.qty) {
      const error = `You need ${price.qty} ${PAY_LABELS[pay]}.`;
      return { ok: false, error, dialogue: tradeDialogue(quest, npc, state, error) };
    }
    const granted = grantGem(player, gemId);
    if (!granted.ok) {
      return { ok: false, error: granted.error, dialogue: tradeDialogue(quest, npc, state, granted.error) };
    }
    takeItem(player, price.itemId, price.qty);
    return {
      ok: true,
      dialogue: panel(npc, [`${granted.slot.name} is in your pack. You paid ${price.qty} ${PAY_LABELS[pay]}.`], [
        { action: "trade", questId: quest.id, label: "Look at the other gems" },
      ]),
    };
  }

  return { ok: false, error: "I don't understand that.", dialogue: buildTalk(data, player, npc, diff) };
}

export function registerKill(data, player, difficulty, enemy) {
  if (!player?.quests || !enemy || enemy.summoned || !enemy.kind) return { changed: false, ready: [] };
  const bucket = player.quests[canon(difficulty)];
  if (!bucket) return { changed: false, ready: [] };
  let changed = false;
  const ready = [];
  for (const quest of data?.quests || []) {
    const state = bucket[quest.id];
    if (!state || state.status !== "active" || isReady(quest, state)) continue;
    const objective = quest.objective || {};
    if (objective.type === "kill_count") {
      if (enemy.kind !== objective.target) continue;
      if (objective.zone && enemy.zoneId !== objective.zone) continue;
      state.kills = (state.kills | 0) + 1;
      changed = true;
    } else if (objective.type === "kill_boss") {
      if (enemy.kind !== objective.target) continue;
      state.kills = (state.kills | 0) + 1;
      changed = true;
    } else if (objective.type === "clear_zone") {
      if (enemy.zoneId !== objective.zone || !enemy.packId) continue;
      const need = (state.packsNeeded || []).find((pack) => pack.id === enemy.packId);
      if (!need) continue;
      const have = state.packKills?.[need.id] | 0;
      if (have >= need.count) continue;
      state.packKills[need.id] = have + 1;
      changed = true;
    } else continue;
    if (isReady(quest, state)) ready.push(quest.id);
  }
  return { changed, ready };
}

export function trackerFor(data, player, difficulty) {
  const out = [];
  for (const quest of data?.quests || []) {
    const state = stateOf(player, difficulty, quest.id);
    if (!state || state.status !== "active") continue;
    out.push({
      id: quest.id,
      name: quest.name,
      ready: isReady(quest, state),
      text: progressText(quest, state),
    });
  }
  return out;
}

export function markersFor(data, player, difficulty) {
  const marks = {};
  for (const npc of data?.npcs || []) {
    const quest = (data.quests || []).find((entry) => entry.giverNpc === npc.id);
    if (!quest) continue;
    const state = stateOf(player, difficulty, quest.id);
    if (state?.status === "active" && isReady(quest, state)) marks[npc.id] = "?";
    else if (!state && (player.level | 0) >= bandFor(quest, difficulty).min) marks[npc.id] = "!";
  }
  return marks;
}

function tileAt(map, col, row) {
  if (!map || col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null;
  return map.tiles[row * map.cols + col];
}

function standable(map, col, row, taken) {
  if (col < 1 || row < 1 || col >= map.cols - 1 || row >= map.rows - 1) return false;
  const tile = tileAt(map, col, row);
  if (tile == null || isSolid(tile) || tile === T.BRIDGE) return false;
  for (const exit of map.exits || []) {
    if (col >= exit.col && col < exit.col + exit.w && row >= exit.row && row < exit.row + exit.h) return false;
  }
  const x = (col + 0.5) * map.tileSize;
  const y = (row + 0.5) * map.tileSize;
  return !(taken || []).some((npc) => Math.hypot(npc.x - x, npc.y - y) < 40);
}

function px(map, col, row) {
  return { x: (col + 0.5) * map.tileSize, y: (row + 0.5) * map.tileSize };
}

function spiral(map, col, row, taken) {
  for (let rad = 0; rad < 10; rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (rad !== 0 && Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
        const c = col + dx;
        const r = row + dy;
        if (standable(map, c, r, taken)) return px(map, c, r);
      }
    }
  }
  return null;
}

function inward(map, col, row, steps) {
  const dc = Math.sign(map.cols / 2 - col);
  const dr = Math.sign(map.rows / 2 - row);
  const alongCol = Math.abs(map.cols / 2 - col) >= Math.abs(map.rows / 2 - row);
  const nextCol = alongCol ? col + dc * steps : col;
  const nextRow = alongCol ? row : row + dr * steps;
  return {
    col: Math.max(2, Math.min(map.cols - 3, nextCol)),
    row: Math.max(2, Math.min(map.rows - 3, nextRow)),
  };
}

function arrival(map) {
  const ids = Object.keys(map.entrances || {});
  return ids.length ? map.entrances[ids[0]] : null;
}

function entranceSpot(map, taken) {
  const spot = arrival(map);
  if (!spot) {
    const col = Math.floor((map.spawn?.x || 0) / map.tileSize);
    const row = Math.floor((map.spawn?.y || 0) / map.tileSize);
    return spiral(map, col, row, taken);
  }
  const stepped = inward(map, spot.col, spot.row, 4);
  return spiral(map, stepped.col, stepped.row, taken);
}

function walledRooms(map) {
  const seen = new Uint8Array(map.tiles.length);
  const rooms = [];
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const start = row * map.cols + col;
      if (seen[start] || map.tiles[start] !== T.WALL) continue;
      const queue = [start];
      seen[start] = 1;
      let minC = col;
      let maxC = col;
      let minR = row;
      let maxR = row;
      while (queue.length) {
        const index = queue.pop();
        const c = index % map.cols;
        const r = (index / map.cols) | 0;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= map.cols || nr >= map.rows) continue;
          const next = nr * map.cols + nc;
          if (seen[next] || map.tiles[next] !== T.WALL) continue;
          seen[next] = 1;
          queue.push(next);
        }
      }
      const width = maxC - minC + 1;
      const height = maxR - minR + 1;
      if (width < 4 || height < 4 || width > 14 || height > 14) continue;
      let stone = 0;
      for (let r = minR + 1; r < maxR; r++) {
        for (let c = minC + 1; c < maxC; c++) {
          if (map.tiles[r * map.cols + c] === T.STONE) stone += 1;
        }
      }
      if (stone >= 4) rooms.push({ minC, maxC, minR, maxR });
    }
  }
  return rooms;
}

function doorOutside(map, room) {
  const centerCol = (room.minC + room.maxC) / 2;
  const centerRow = (room.minR + room.maxR) / 2;
  const doors = [];
  for (let col = room.minC; col <= room.maxC; col++) {
    for (const row of [room.minR, room.maxR]) {
      if (tileAt(map, col, row) === T.STONE) doors.push([col, row]);
    }
  }
  for (let row = room.minR; row <= room.maxR; row++) {
    for (const col of [room.minC, room.maxC]) {
      if (tileAt(map, col, row) === T.STONE) doors.push([col, row]);
    }
  }
  for (const [col, row] of doors) {
    const outsideCol = col + Math.sign(col - centerCol);
    const outsideRow = row + Math.sign(row - centerRow);
    if (standable(map, outsideCol, outsideRow, [])) return { col: outsideCol, row: outsideRow };
    if (standable(map, col, row, [])) return { col, row };
  }
  return { col: Math.round(centerCol), row: Math.round(centerRow) };
}

function resolveAnchor(map, anchor, taken) {
  const kind = anchor?.kind;
  const name = anchor?.name;
  if (kind === "entrance") return entranceSpot(map, taken);
  if (kind === "landmark" && name === "chapel") {
    const rooms = walledRooms(map).sort((a, b) => a.minC - b.minC || a.minR - b.minR);
    if (rooms[0]) {
      const door = doorOutside(map, rooms[0]);
      return spiral(map, door.col, door.row, taken) || entranceSpot(map, taken);
    }
    const col = Math.floor((map.spawn?.x || 0) / map.tileSize) - 3;
    const row = Math.floor((map.spawn?.y || 0) / map.tileSize);
    return spiral(map, col, row, taken);
  }
  if (kind === "landmark" && name === "well") {
    const well = (map.props || []).find((prop) => prop.kind === "well");
    if (well) {
      const col = Math.floor(well.x / map.tileSize);
      const row = Math.floor(well.y / map.tileSize);
      return spiral(map, col, row, taken);
    }
    const col = Math.floor((map.spawn?.x || 0) / map.tileSize) + 3;
    const row = Math.floor((map.spawn?.y || 0) / map.tileSize);
    return spiral(map, col, row, taken);
  }
  if (kind === "landmark" && name === "shrine") {
    const spot = arrival(map);
    const door = spot ? px(map, spot.col, spot.row) : map.spawn || { x: 0, y: 0 };
    let best = null;
    let bestD = 14 * (map.tileSize || 32);
    for (const prop of map.props || []) {
      if (prop.kind !== "fire" && prop.kind !== "shrine") continue;
      const dist = Math.hypot((prop.x || 0) - door.x, (prop.y || 0) - door.y);
      if (dist < bestD) {
        best = prop;
        bestD = dist;
      }
    }
    if (best) {
      return spiral(map, Math.floor(best.x / map.tileSize), Math.floor(best.y / map.tileSize), taken) || entranceSpot(map, taken);
    }
    return entranceSpot(map, taken);
  }
  return entranceSpot(map, taken);
}

export function placeQuestNpcs(zones, data) {
  if (!zones || !data?.npcs) return;
  for (const spec of data.npcs) {
    if (spec.anchor?.kind === "existing") continue;
    const zone = zones.get(spec.zone);
    if (!zone?.map) continue;
    if ((zone.map.npcs || []).some((npc) => npc.id === spec.id)) continue;
    const taken = zone.map.npcs || [];
    const spot = resolveAnchor(zone.map, spec.anchor, taken) || {
      x: zone.map.spawn?.x || 0,
      y: (zone.map.spawn?.y || 0) + 28,
    };
    taken.push({
      id: spec.id,
      name: spec.name,
      title: spec.title || "",
      x: spot.x,
      y: spot.y,
    });
  }
}
