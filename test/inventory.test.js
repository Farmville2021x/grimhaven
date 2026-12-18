import assert from "node:assert/strict";
import test from "node:test";
import {
  EQUIPMENT_SLOTS,
  GRID_COLS,
  GRID_ROWS,
  applyEquip,
  applyMove,
  applySocket,
  applyUnequip,
  applyUnsocket,
  canPlace,
  describeItem,
  gemPresentation,
  emptyEquipment,
  entryAt,
  equipMessage,
  findFree,
  fromLive,
  itemFitsSlot,
  itemSize,
  mergeOwnedWeapons,
  moveMessage,
  normalizeItem,
  quickEquip,
  quickUnequip,
  showcaseLoadout,
  socketBars,
  socketGemMessage,
  socketLayout,
  unequipMessage,
  unsocketGemMessage,
} from "../client/inventory-model.js";

function overlaps(inventory) {
  for (let i = 0; i < inventory.length; i++) {
    for (let j = i + 1; j < inventory.length; j++) {
      const a = inventory[i];
      const b = inventory[j];
      const as = itemSize(a.item);
      const bs = itemSize(b.item);
      const hit = a.x < b.x + bs.w && a.x + as.w > b.x && a.y < b.y + bs.h && a.y + as.h > b.y;
      if (hit) return `${a.item.name} hits ${b.item.name}`;
    }
  }
  return "";
}

test("the sample pack fits the paper doll and the 12 by 5 grid", () => {
  const pack = showcaseLoadout();
  assert.deepEqual(Object.keys(pack.equipment), EQUIPMENT_SLOTS);
  assert.equal(pack.equipment.flask4, null);
  assert.equal(pack.equipment.flask5, null);
  const rarities = new Set();
  for (const id of EQUIPMENT_SLOTS) {
    const item = pack.equipment[id];
    if (!item) continue;
    assert.equal(itemFitsSlot(item, id), true, item.name);
    rarities.add(item.rarity);
  }
  assert.deepEqual([...rarities].sort(), ["common", "magic", "rare", "unique"]);
  assert.equal(overlaps(pack.inventory), "");
  for (const entry of pack.inventory) {
    assert.equal(canPlace(pack.inventory.filter((row) => row !== entry), entry.item, entry.x, entry.y), true, entry.item.name);
  }
  assert.ok(pack.inventory.some((entry) => entry.item.qty > 1));
  assert.ok(pack.inventory.some((entry) => entry.item.w > 1 || entry.item.h > 1));
  assert.equal(GRID_COLS, 12);
  assert.equal(GRID_ROWS, 5);
});

test("a missing size is one cell, and a wide item cannot hang off the grid", () => {
  const tiny = normalizeItem({ uid: "a", name: "Chip", id: "bone_chip" });
  assert.deepEqual(itemSize(tiny), { w: 1, h: 1 });
  const helm = normalizeItem({ uid: "h", name: "Helm", equip: "helmet", w: 2, h: 2 });
  assert.equal(canPlace([], helm, 11, 0), false);
  assert.equal(canPlace([], helm, 10, 0), true);
  const blocked = [{ item: tiny, x: 1, y: 1 }];
  assert.equal(canPlace(blocked, helm, 0, 0), false);
  assert.equal(canPlace(blocked, helm, 0, 0, tiny.uid), true);
});

test("gear only sits in a slot that matches its kind", () => {
  const sword = normalizeItem({ uid: "s", name: "Sword", equip: "weapon", style: "sword" });
  const ring = normalizeItem({ uid: "r", name: "Ring", equip: "ring" });
  const flask = normalizeItem({ uid: "f", name: "Flask", equip: "potion", flask: "life" });
  const oneFlask = normalizeItem({ uid: "f1", name: "Life", slots: ["flask1"], flask: "life" });
  const lantern = normalizeItem({ uid: "l", name: "Lantern", equip: "offhand" });
  const chips = normalizeItem({ uid: "c", name: "Chips" });
  assert.equal(itemFitsSlot(sword, "mainHand"), true);
  assert.equal(itemFitsSlot(sword, "offHand"), false);
  assert.equal(itemFitsSlot(sword, "helmet"), false);
  assert.equal(itemFitsSlot(ring, "ring1"), true);
  assert.equal(itemFitsSlot(ring, "ring2"), true);
  assert.equal(itemFitsSlot(ring, "amulet"), false);
  assert.equal(itemFitsSlot(flask, "flask3"), true);
  assert.equal(itemFitsSlot(flask, "belt"), false);
  assert.equal(itemFitsSlot(oneFlask, "flask1"), true);
  assert.equal(itemFitsSlot(oneFlask, "flask2"), false);
  assert.equal(itemFitsSlot(lantern, "offHand"), true);
  assert.equal(itemFitsSlot(chips, "mainHand"), false);
});

test("clicking equips into the first open slot, and refuses the wrong slot", () => {
  const pack = showcaseLoadout();
  const chips = pack.inventory.find((entry) => entry.item.id === "bone_chip");
  const refused = quickEquip(pack, chips.x, chips.y);
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, "That does not go there.");
  assert.equal(refused.state, pack);

  const ring = pack.inventory.find((entry) => entry.item.id === "iron_band");
  const equipped = applyEquip(pack, ring.x, ring.y, "helmet");
  assert.equal(equipped.ok, false);

  const worn = quickEquip(pack, ring.x, ring.y);
  assert.equal(worn.ok, true);
  assert.equal(worn.state.equipment.ring1.id, "iron_band");
  assert.ok(worn.state.inventory.some((entry) => entry.item.id === "gate_signet"));
  assert.equal(pack.equipment.ring1.id, "gate_signet");
});

test("a flask click uses the first empty flask, then swaps when they are full", () => {
  const pack = showcaseLoadout();
  const extra = normalizeItem({ uid: "extra-flask", name: "Greater Life", equip: "flask", flask: "life", w: 1, h: 2 });
  const spot = findFree(pack.inventory, extra);
  pack.inventory.push({ item: extra, ...spot });
  const first = quickEquip(pack, spot.x, spot.y);
  assert.equal(first.ok, true);
  assert.equal(first.state.equipment.flask4.uid, "extra-flask");

  const another = normalizeItem({ uid: "mana-2", name: "Greater Mana", equip: "flask", flask: "mana", w: 1, h: 2 });
  const spot2 = findFree(first.state.inventory, another);
  const busy = {
    equipment: { ...first.state.equipment, flask5: normalizeItem({ uid: "full", name: "Full", equip: "flask" }) },
    inventory: [...first.state.inventory, { item: another, ...spot2 }],
  };
  const swapped = quickEquip(busy, spot2.x, spot2.y);
  assert.equal(swapped.ok, true);
  assert.equal(swapped.state.equipment.flask1.uid, "mana-2");
  assert.ok(swapped.state.inventory.some((entry) => entry.item.uid === "show-life"));
});

test("drag moves a tall weapon, swaps two items, and keeps the stack count", () => {
  const pack = showcaseLoadout();
  const fang = pack.inventory.find((entry) => entry.item.id === "shadowfang");
  assert.equal(fang.item.h, 3);
  const chipsFirst = pack.inventory.find((entry) => entry.item.id === "bone_chip");
  const moved = applyMove(pack, chipsFirst.x, chipsFirst.y, 11, 1);
  assert.equal(moved.ok, true);
  const parked = moved.state.inventory.find((entry) => entry.item.uid === chipsFirst.item.uid);
  assert.equal(parked.x, 11);
  assert.equal(parked.y, 1);
  assert.equal(parked.item.qty, 18);

  const chips = pack.inventory.find((entry) => entry.item.id === "bone_chip");
  const cloth = pack.inventory.find((entry) => entry.item.id === "frayed_cloth");
  const blocked = applyMove(pack, chips.x, chips.y, cloth.x, cloth.y);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, "No room in the pack.");
  assert.equal(pack.inventory.find((entry) => entry.item.id === "bone_chip").item.qty, 18);

  const off = applyMove(pack, fang.x, fang.y, 11, 4);
  assert.equal(off.ok, false);
  assert.equal(entryAt(pack.inventory, fang.x, fang.y).item.id, "shadowfang");
});

test("taking gear off uses a free rectangle, and a full pack refuses", () => {
  const pack = showcaseLoadout();
  const off = quickUnequip(pack, "helmet");
  assert.equal(off.ok, true);
  assert.equal(off.state.equipment.helmet, null);
  const helm = off.state.inventory.find((entry) => entry.item.id === "ashen_visor");
  assert.equal(canPlace(off.state.inventory.filter((row) => row !== helm), helm.item, helm.x, helm.y), true);

  const stuffed = { equipment: emptyEquipment(), inventory: [] };
  const filler = normalizeItem({ uid: "block", name: "Block", w: 12, h: 5 });
  stuffed.inventory.push({ item: filler, x: 0, y: 0 });
  stuffed.equipment.belt = normalizeItem({ uid: "belt", name: "Belt", equip: "belt", w: 2, h: 1 });
  const denied = quickUnequip(stuffed, "belt");
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, "No room in the pack.");
  assert.equal(stuffed.equipment.belt.uid, "belt");
});

test("a two-handed weapon stays in the pack while the off hand is full", () => {
  const shield = normalizeItem({ uid: "shield", name: "Shield", slots: ["offHand"], w: 2, h: 2 });
  const great = normalizeItem({ uid: "great", name: "Greatsword", equip: "weapon", twoHand: true, w: 2, h: 3 });
  const state = {
    equipment: { ...emptyEquipment(), offHand: shield },
    inventory: [{ item: great, x: 0, y: 0 }],
  };
  const worn = applyEquip(state, 0, 0, "mainHand");
  assert.equal(worn.ok, false);
  assert.equal(worn.reason, "Your weapon needs both hands.");
  assert.equal(state.equipment.offHand.uid, "shield");
  assert.equal(state.equipment.mainHand, null);

  const blocked = applyEquip(state, 0, 0, "offHand");
  assert.equal(blocked.ok, false);
  assert.equal(state.equipment.offHand.uid, "shield");
});

test("messages name the item by its uid", () => {
  assert.deepEqual(equipMessage("sword-1", "mainHand"), { type: "equip", from: "sword-1", slot: "mainHand" });
  assert.deepEqual(unequipMessage("helmet", 5, 2), { type: "unequip", slot: "helmet", x: 5, y: 2 });
  assert.deepEqual(moveMessage("bow-1", 8, 2), { type: "moveItem", from: "bow-1", x: 8, y: 2 });
});

test("tooltips use the rarity colour and the rolled lines", () => {
  const item = normalizeItem({
    uid: "u",
    id: "shadowfang",
    name: "Shadowfang",
    rarity: "unique",
    description: "A black blade.",
    equip: "weapon",
    stats: ["Damage 30", "Life leech"],
  });
  const tip = describeItem(item);
  assert.equal(tip.label, "Unique");
  assert.equal(tip.color, "#ff7a18");
  assert.deepEqual(tip.lines, ["Damage 30", "Life leech"]);
  assert.equal(tip.name, "Shadowfang");
});

test("a live snapshot replaces the sample, and the old pack shape does not", () => {
  const sword = { uid: "s", id: "rusty_sword", name: "Rusty Sword", rarity: "common", equip: "weapon", style: "sword" };
  const live = fromLive({
    equipment: { mainHand: sword, helmet: null },
    inventory: [{ item: { uid: "c", id: "bone_chip", name: "Bone Chips", qty: 9 }, x: 0, y: 0 }],
  });
  assert.equal(live.equipment.mainHand.name, "Rusty Sword");
  assert.equal(live.equipment.helmet, null);
  assert.equal(live.equipment.flask1, null);
  assert.equal(live.inventory[0].item.qty, 9);
  assert.equal(live.inventory[0].item.w, 1);

  const old = fromLive({
    inventory: [{ uid: "s", itemId: "rusty_sword", qty: 1 }],
    equippedUid: "s",
  });
  assert.equal(old.equipment.mainHand, null);
  assert.equal(old.inventory.length, 0);
});

test("weapons, armour, and off-hands have sockets; jewelry, belts, and flasks do not", () => {
  const pack = showcaseLoadout();
  const socketed = ["mainHand", "offHand", "helmet", "body", "gloves", "boots"];
  const plain = ["belt", "amulet", "ring1", "ring2", "flask1", "flask2", "flask3", "flask4", "flask5"];
  for (const id of socketed) {
    const item = pack.equipment[id];
    assert.ok(item.sockets.length >= 2 && item.sockets.length <= 6, id);
  }
  for (const id of plain) {
    const item = pack.equipment[id];
    if (item) assert.equal(item.sockets.length, 0, id);
  }
  const body = pack.equipment.body;
  assert.deepEqual(body.links, [[0, 1, 2], [3, 4]]);
  assert.equal(body.sockets.length, 6);
  assert.equal(body.sockets[0].gem.color, "#d23a3a");
  assert.equal(body.sockets[1].gem.color, "#3caf5a");
  assert.equal(body.sockets[2].gem.color, "#3c78e6");
  assert.equal(body.sockets[3].gem, null);
  const layout = socketLayout(body);
  assert.equal(layout.length, 6);
  assert.deepEqual(layout[1], { index: 1, col: 1, row: 0, gem: body.sockets[1].gem });
  assert.equal(socketBars(body).length, 3);
  const ring = normalizeItem({
    uid: "ring",
    name: "Ring",
    equip: "ring",
    sockets: [{ gem: null }, { gem: null }],
    links: [[0, 1]],
  });
  assert.equal(ring.sockets.length, 0);
  assert.equal(ring.links.length, 0);
});

test("a gem can be socketed, swapped, and pulled back into the pack", () => {
  const pack = showcaseLoadout();
  const loose = pack.inventory.find((entry) => entry.item.uid === "loose-red");
  assert.equal(loose.item.gem, true);
  assert.equal(itemFitsSlot(loose.item, "body"), false);
  const before = pack.equipment.body.sockets[3].gem;
  assert.equal(before, null);
  const socketed = applySocket(pack, loose.x, loose.y, "show-body", 3);
  assert.equal(socketed.ok, true);
  assert.equal(socketed.state.equipment.body.sockets[3].gem.uid, "loose-red");
  assert.equal(socketed.state.inventory.some((entry) => entry.item.uid === "loose-red"), false);
  assert.equal(pack.equipment.body.sockets[3].gem, null);

  const green = pack.inventory.find((entry) => entry.item.uid === "loose-green");
  const occupied = applySocket(socketed.state, green.x, green.y, "show-body", 0);
  assert.equal(occupied.ok, false);
  assert.equal(occupied.reason, "That socket is already full.");
  assert.equal(socketed.state.equipment.body.sockets[0].gem.uid, "show-body-gem-0");

  const blocked = applyUnsocket(socketed.state, "show-body", 3, 11, 0);
  const back = applyUnsocket(socketed.state, "show-body", 3, 11, 1);
  assert.equal(blocked.ok, false);
  assert.equal(back.ok, true);
  assert.equal(back.state.equipment.body.sockets[3].gem, null);
  const returned = back.state.inventory.find((entry) => entry.item.uid === "loose-red");
  assert.deepEqual({ x: returned.x, y: returned.y }, { x: 11, y: 1 });

  assert.deepEqual(socketGemMessage("loose-red", "show-body", 3), {
    type: "socketGem",
    from: "loose-red",
    item: "show-body",
    socketIndex: 3,
  });
  assert.deepEqual(unsocketGemMessage("show-body", 3, 11, 1), {
    type: "unsocketGem",
    item: "show-body",
    socketIndex: 3,
    x: 11,
    y: 1,
  });
});

test("a weapon the sample does not already show is added as one cell", () => {
  const pack = showcaseLoadout();
  const catalog = {
    nightpiercer: { id: "nightpiercer", name: "Nightpiercer", rarity: "unique", equip: "weapon", style: "bow", damage: 26 },
  };
  const you = { inventory: [{ uid: "np", itemId: "nightpiercer", qty: 1 }] };
  const merged = mergeOwnedWeapons(pack, you, catalog);
  const added = merged.inventory.find((entry) => entry.item.id === "nightpiercer");
  assert.ok(added);
  assert.equal(added.item.w, 1);
  assert.equal(added.item.h, 1);
  assert.equal(itemFitsSlot(added.item, "mainHand"), true);
  const again = mergeOwnedWeapons(merged, you, catalog);
  assert.equal(again.inventory.filter((entry) => entry.item.id === "nightpiercer").length, 1);
});

test("the live snapshot uses base ids, slots, and a colour for a gem", () => {
  const catalog = {
    rusted_cuirass: { id: "rusted_cuirass", name: "Rusted Cuirass", slot: "body", armour: 20, rarity: "common" },
    gold: { id: "gold", name: "Gold", stackable: true, rarity: "common" },
  };
  const live = fromLive({
    equipment: {
      body: {
        uid: "c1",
        baseId: "rusted_cuirass",
        name: "Rusted Cuirass",
        rarity: "common",
        w: 2,
        h: 3,
        sockets: [{ gem: null }, { gem: { uid: "g1", baseId: "no_gem", name: "Crimson", type: "gem", rarity: "common" } }],
        links: [[0, 1]],
      },
    },
    inventory: [{ item: { uid: "gold1", baseId: "gold", name: "Gold", rarity: "common", qty: 24, w: 1, h: 1 }, x: 0, y: 0 }],
  }, catalog);
  assert.equal(live.equipment.body.id, "rusted_cuirass");
  assert.equal(itemFitsSlot(live.equipment.body, "body"), true);
  assert.equal(itemFitsSlot(live.equipment.body, "helmet"), false);
  assert.equal(live.equipment.body.sockets[1].gem.gem, true);
  assert.ok(live.equipment.body.sockets[1].gem.color);
  assert.equal(live.inventory[0].item.qty, 24);
  assert.equal(describeItem(live.equipment.body).lines.some((line) => line.includes("Armour 20")), true);
});

test("skill gems and support gems read as different kinds", () => {
  const skill = normalizeItem({
    uid: "cleave",
    id: "gem_heavy_cleave",
    name: "Heavy Cleave",
    type: "gem",
    gemKind: "skill",
    color: "#d4553a",
    description: "A slow overhead chop that hits hard in a wide arc.",
  });
  const support = normalizeItem({
    uid: "touch",
    id: "gem_ember_touch",
    name: "Ember Touch",
    type: "gem",
    gemKind: "support",
    color: "#7ec4ff",
    description: "Supported hits leave a scorch.",
  });
  assert.equal(skill.gemKind, "skill");
  assert.equal(skill.icon, "gem-skill");
  assert.equal(support.gemKind, "support");
  assert.equal(support.icon, "gem-support");
  const skillTip = describeItem(skill);
  const supportTip = describeItem(support);
  assert.equal(skillTip.label, "Skill Gem");
  assert.equal(skillTip.shape, "round");
  assert.match(skillTip.role, /skill bar/);
  assert.equal(skillTip.description, "A slow overhead chop that hits hard in a wide arc.");
  assert.equal(supportTip.label, "Support Gem");
  assert.equal(supportTip.shape, "diamond");
  assert.match(supportTip.role, /Link it to a skill gem/);
  assert.notEqual(gemPresentation("skill").shape, gemPresentation("support").shape);
});
