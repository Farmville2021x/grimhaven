import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { iconMarkup } from "../client/inventory-icons.js";
import { normalizeItem } from "../client/inventory-model.js";
import {
  LEFT_SOCKETS,
  RIGHT_SOCKETS,
  UNIQUE_DROP_SCALE,
  applyGlowPulse,
  attachUniqueFlask,
  attachUniqueModel,
  collectGlow,
  findHandSocket,
  findHipSocket,
  glowFactor,
  normalizeVisual,
  restoreBuiltInWeapons,
  suppressBuiltInWeapons,
  syncUniqueDraw,
} from "../client/uniques.js";
import { loadDefs } from "../server/defs.js";
import { canFitSlot, createInstance, defaultSlot, publicItem } from "../server/equipment.js";
import { dropVisualFields, itemVisual } from "../shared/uniques.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const BATCH = {
  wrathbrand: {
    hand: "right",
    icon: "uniques/wrathbrand.png",
    equipped: "uniques/wrathbrand_equipped.glb",
    drop: "uniques/wrathbrand_drop.glb",
    glow: "wrathbrand_glow",
  },
  crowfeather_bow: {
    hand: "left",
    icon: "uniques/crowfeather_bow.png",
    equipped: "uniques/crowfeather_bow_equipped.glb",
    drop: "uniques/crowfeather_bow_drop.glb",
    glow: "crowfeather_bow_glow",
    draw: "Draw",
  },
  wardens_lantern: {
    hand: "left",
    icon: "uniques/wardens_lantern.png",
    equipped: "uniques/wardens_lantern_equipped.glb",
    drop: "uniques/wardens_lantern_drop.glb",
    glow: "wardens_lantern_glow",
  },
};

function glbJson(file) {
  const data = fs.readFileSync(file);
  assert.equal(data.subarray(0, 4).toString(), "glTF");
  const jsonLength = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + jsonLength).toString("utf8"));
}

function node(name, extra = {}) {
  const self = {
    name,
    visible: extra.visible !== false,
    children: [],
    parent: null,
    userData: extra.userData || {},
    isMesh: !!extra.isMesh,
    material: extra.material || null,
    morphTargetDictionary: extra.morphTargetDictionary,
    morphTargetInfluences: extra.morphTargetInfluences,
    position: { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    rotation: { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    scale: { x: 2, y: 2, z: 2, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    add(child) {
      child.parent = self;
      self.children.push(child);
    },
    remove(child) {
      const index = self.children.indexOf(child);
      if (index >= 0) self.children.splice(index, 1);
      child.parent = null;
    },
    traverse(fn) {
      fn(self);
      for (const child of self.children) child.traverse(fn);
    },
    getObjectByName(wanted) {
      if (self.name === wanted) return self;
      for (const child of self.children) {
        const found = child.getObjectByName(wanted);
        if (found) return found;
      }
      return undefined;
    },
  };
  return self;
}

test("batch 1 uniques name their model, icon, hand, and glow", () => {
  const defs = loadDefs(root);
  for (const [id, expect] of Object.entries(BATCH)) {
    const def = defs.itemsById[id];
    assert.ok(def, id);
    assert.equal(def.rarity, "unique");
    assert.deepEqual(itemVisual(def), {
      icon: expect.icon,
      equipped: expect.equipped,
      drop: expect.drop,
      hand: expect.hand,
      glow: expect.glow,
      ...(expect.draw ? { draw: expect.draw } : {}),
    });
    const iconPath = path.join(root, "client/icons", expect.icon);
    const equippedPath = path.join(root, "client/models", expect.equipped);
    const dropPath = path.join(root, "client/models", expect.drop);
    assert.ok(fs.statSync(iconPath).size > 1000, iconPath);
    const equipped = glbJson(equippedPath);
    const dropped = glbJson(dropPath);
    assert.ok(equipped.materials.some((mat) => mat.name === expect.glow), id);
    assert.ok(dropped.materials.some((mat) => mat.name === expect.glow), `${id} drop`);
    assert.ok(dropped.materials.some((mat) => mat.name.endsWith("_drop_runes")), `${id} runes`);
  }
  const bow = glbJson(path.join(root, "client/models", BATCH.crowfeather_bow.equipped));
  assert.ok(bow.meshes.some((mesh) => (mesh.extras?.targetNames || []).includes("Draw")));
  assert.equal(itemVisual(defs.itemsById.rusty_sword), null);
  assert.equal(defaultSlot(defs.itemsById.wardens_lantern), null);
  assert.equal(canFitSlot(defs.itemsById.wardens_lantern, "offHand"), false);
});

test("the ground model scale matches the fitted orc, not the old gem", () => {
  // Head bone near 1.64m, toes on the ground, body fitted to 42 * 0.9.
  assert.equal(UNIQUE_DROP_SCALE, 20);
  assert.ok(UNIQUE_DROP_SCALE >= 16 && UNIQUE_DROP_SCALE <= 24);
});

test("equipped and packed uniques carry visual, and other items do not", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  assert.equal(world.chooseClass(player.id, "knight").ok, true);
  const before = world.snapshotFor(player.id);
  const knight = before.players.find((row) => row.id === player.id);
  assert.equal(knight.visual, undefined);
  assert.equal(knight.style, "sword");
  assert.equal(before.you.equipment.mainHand.visual, undefined);

  assert.equal(world.debug.give(player.id, "wrathbrand", 1), true);
  world.debug.equipItem(player.id, "wrathbrand");
  const held = world.snapshotFor(player.id);
  assert.equal(held.you.equipment.mainHand.baseId, "wrathbrand");
  assert.equal(held.you.equipment.mainHand.visual.equipped, "uniques/wrathbrand_equipped.glb");
  assert.equal(held.you.equipment.mainHand.visual.hand, "right");
  const shown = held.players.find((row) => row.id === player.id);
  assert.equal(shown.visual.icon, "uniques/wrathbrand.png");
  assert.equal(shown.style, "sword");
  assert.equal(shown.offHandVisual, undefined);

  assert.equal(world.debug.give(player.id, "wardens_lantern", 1), true);
  const packed = world.snapshotFor(player.id);
  const lantern = packed.you.inventory.find((row) => row.item.baseId === "wardens_lantern");
  assert.equal(lantern.item.visual.drop, "uniques/wardens_lantern_drop.glb");
  assert.equal(lantern.item.visual.hand, "left");
  const refused = world.equipToSlot(player.id, { from: lantern.item.uid, slot: "offHand" });
  assert.equal(refused.ok, false);

  const sword = createInstance(defs.itemsById.rusty_sword, { uid: "plain" });
  assert.equal(publicItem(sword).visual, undefined);
  const made = createInstance(defs.itemsById.crowfeather_bow, { uid: "bow" });
  assert.equal(publicItem(made).visual.draw, "Draw");
  assert.deepEqual(dropVisualFields("crowfeather_bow", defs.itemsById).visual.drop, "uniques/crowfeather_bow_drop.glb");
  assert.deepEqual(dropVisualFields("rusty_sword", defs.itemsById), {});
});

test("a ground drop of a unique sends its model, and a normal drop does not", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.debug.enter(player.id, "graveyard");
  let drop = null;
  for (const foe of world.debug.enemies()) {
    if (!foe || foe.dead || foe.noLoot) continue;
    world.debug.hurtEnemy(foe.id, 99999, player.id);
    drop = world.debug.drops().find((row) => row && row.id);
    if (drop) break;
  }
  assert.ok(drop, "the kill should leave a drop");
  drop.itemId = "crowfeather_bow";
  const row = world.snapshotFor(player.id).drops.find((entry) => entry.id === drop.id);
  assert.equal(row.visual.equipped, "uniques/crowfeather_bow_equipped.glb");
  assert.equal(row.visual.drop, "uniques/crowfeather_bow_drop.glb");
  assert.equal(row.rarity, drop.rarity);
  drop.itemId = "rusty_sword";
  const plain = world.snapshotFor(player.id).drops.find((entry) => entry.id === drop.id);
  assert.equal(plain.visual, undefined);
  assert.equal(plain.itemId, "rusty_sword");
});

test("hand sockets prefer the orc socket, then the KayKit slot, then hand_R", () => {
  assert.deepEqual(RIGHT_SOCKETS[0], "hand_R_socket");
  assert.deepEqual(LEFT_SOCKETS[0], "hand_L_socket");
  assert.ok(RIGHT_SOCKETS.includes("handslot.r"));
  assert.ok(LEFT_SOCKETS.includes("handslot.l"));
  assert.equal(RIGHT_SOCKETS[RIGHT_SOCKETS.length - 1], "hand_R");

  const orcSocket = node("hand_R_socket");
  const orcHand = node("hand_R");
  const sword = node("Weapon_Sword");
  const crossbow = node("1H_Crossbow");
  const rig = node("root", {},);
  rig.add(orcHand);
  rig.add(orcSocket);
  orcSocket.add(sword);
  orcHand.add(crossbow);
  sword.visible = true;
  crossbow.visible = true;

  assert.equal(findHandSocket(rig, "right"), orcSocket);
  const unique = node("Unique_wrathbrand");
  const hidden = suppressBuiltInWeapons(rig);
  assert.equal(sword.visible, false);
  assert.equal(crossbow.visible, false);
  assert.equal(attachUniqueModel(rig, unique, "right"), orcSocket);
  assert.equal(unique.parent, orcSocket);
  assert.equal(unique.position.x, 0);
  assert.equal(unique.rotation.y, 0);
  assert.equal(unique.scale.x, 1);
  assert.equal(unique.userData.uniqueModel, true);
  restoreBuiltInWeapons(hidden);
  assert.equal(sword.visible, true);
  assert.equal(crossbow.visible, true);

  const slot = node("handslot.l");
  const bone = node("hand.l");
  const kaykit = node("ranger");
  kaykit.add(bone);
  kaykit.add(slot);
  const bow = node("Unique_bow");
  assert.equal(attachUniqueModel(kaykit, bow, "left"), slot);
  assert.equal(findHandSocket(node("old", {}), "right"), null);
  const legacy = node("legacy");
  const only = node("hand_R");
  legacy.add(only);
  assert.equal(findHandSocket(legacy, "right"), only);
});

test("the pack uses the painted icon and falls back to the silhouette", () => {
  const defs = loadDefs(root);
  const brand = normalizeItem(
    { uid: "w1", baseId: "wrathbrand", name: "Wrathbrand" },
    defs.itemsById,
  );
  assert.equal(brand.icon, "sword");
  assert.equal(brand.iconUrl, "/icons/uniques/wrathbrand.png");
  assert.equal(brand.visual.hand, "right");
  assert.match(iconMarkup(brand.icon), /<svg/);
  assert.equal(iconMarkup(brand.icon).includes("<img"), false);

  const lantern = normalizeItem(defs.itemsById.wardens_lantern, defs.itemsById);
  assert.equal(lantern.icon, "lantern");
  assert.equal(lantern.iconUrl, "/icons/uniques/wardens_lantern.png");

  const plain = normalizeItem({ uid: "s", name: "Sword", equip: "weapon", style: "sword" });
  assert.equal(plain.iconUrl, "");
  assert.equal(plain.visual, null);
  assert.match(iconMarkup(plain.icon), /<svg/);

  const picture = normalizeVisual({ icon: "uniques/crowfeather_bow.png", hand: "left", equipped: "uniques/crowfeather_bow_equipped.glb" });
  assert.equal(picture.iconUrl, "/icons/uniques/crowfeather_bow.png");
  assert.equal(picture.equippedUrl, "/models/uniques/crowfeather_bow_equipped.glb");
  assert.equal(normalizeVisual({ hand: "sideways" }), null);
});

test("glow pulses only the named glow material, and bow draw is copied from the rig", () => {
  let factor = glowFactor(0, 0);
  assert.ok(factor > 0.6 && factor < 1.05);
  assert.notEqual(glowFactor(0.4, 0), glowFactor(0, 0));
  const glow = { name: "wrathbrand_glow", emissiveIntensity: 3.2 };
  const runes = { name: "wrathbrand_drop_runes", emissiveIntensity: 2.5 };
  const metal = { name: "wrathbrand_metal", emissiveIntensity: 0 };
  const mesh = node("blade", { isMesh: true, material: [glow, runes, metal] });
  const entries = collectGlow(mesh, "wrathbrand_glow", 0);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].mat, glow);
  applyGlowPulse(entries, 0.2);
  assert.ok(Math.abs(glow.emissiveIntensity - 3.2 * glowFactor(0.2, 0)) < 1e-9);
  assert.equal(runes.emissiveIntensity, 2.5);
  assert.equal(metal.emissiveIntensity, 0);

  const string = node("BowString", {
    morphTargetDictionary: { Draw: 0 },
    morphTargetInfluences: [0.65],
  });
  const baked = node("Weapon_Bow");
  baked.add(string);
  const custom = node("string", {
    morphTargetDictionary: { Draw: 0 },
    morphTargetInfluences: [0],
  });
  const unique = node("Unique_crowfeather_bow", { userData: { uniqueModel: true } });
  unique.add(custom);
  const root = node("actor");
  root.add(baked);
  root.add(unique);
  assert.equal(syncUniqueDraw(root, "Draw"), true);
  assert.equal(custom.morphTargetInfluences[0], 0.65);
  assert.equal(string.morphTargetInfluences[0], 0.65);
  const quiet = node("quiet");
  assert.equal(syncUniqueDraw(quiet, "Draw"), false);
});

const ALL_UNIQUES = [
  "wrathbrand", "crowfeather_bow", "wardens_lantern",
  "duskwhisper", "rimeheart_staff", "gravetenders_scepter",
  "shadowfang", "widowmakers", "nightpiercer",
  "cairn_cleaver", "plaguewood_longbow", "pyre_of_the_hollow_saint",
  "mourning_star", "lichbone", "pallbearers_tithe",
  "bloodgroove_tonic", "twinflash_draught", "fletchers_philter", "cinder_measure",
  "grave_milk", "wardens_reserve", "ashen_ward", "kingsblood",
];
const BOWS = new Set(["crowfeather_bow", "nightpiercer", "plaguewood_longbow"]);
const DUALS = new Set(["duskwhisper", "widowmakers"]);
const FLASKS = new Set([
  "bloodgroove_tonic", "twinflash_draught", "fletchers_philter", "cinder_measure",
  "grave_milk", "wardens_reserve", "ashen_ward", "kingsblood",
]);

function extrasOf(doc) {
  const node = (doc.nodes || []).find((row) => row.extras);
  return node?.extras || {};
}

test("all 23 uniques have models, icons, glow, and the right attachment", () => {
  const defs = loadDefs(root);
  assert.equal(ALL_UNIQUES.length, 23);
  const models = fs.readdirSync(path.join(root, "client/models/uniques")).filter((name) => name.endsWith(".glb"));
  const icons = fs.readdirSync(path.join(root, "client/icons/uniques")).filter((name) => name.endsWith(".png"));
  assert.equal(models.length, 48);
  assert.equal(icons.length, 23);
  for (const id of ALL_UNIQUES) {
    const def = defs.itemsById[id];
    assert.ok(def, id);
    assert.equal(def.rarity, "unique");
    const visual = itemVisual(def);
    assert.equal(visual.icon, `uniques/${id}.png`);
    assert.equal(visual.equipped, `uniques/${id}_equipped.glb`);
    assert.equal(visual.drop, `uniques/${id}_drop.glb`);
    assert.equal(visual.glow, `${id}_glow`);
    const iconPath = path.join(root, "client/icons", visual.icon);
    assert.ok(fs.statSync(iconPath).size > 1000, iconPath);
    const equipped = glbJson(path.join(root, "client/models", visual.equipped));
    const dropped = glbJson(path.join(root, "client/models", visual.drop));
    assert.ok(equipped.materials.some((mat) => mat.name === visual.glow), id);
    assert.ok(dropped.materials.some((mat) => mat.name === visual.glow), `${id} drop glow`);
    assert.ok((dropped.nodes || []).some((node) => node.name === `UniqueDrop_${id}_runes`), `${id} runes`);
    if (FLASKS.has(id)) {
      assert.equal(visual.socket, "pelvis");
      assert.equal(visual.hand, undefined);
      const extras = extrasOf(equipped);
      assert.equal(extras.uniqueId, id);
      assert.equal(extras.socket, "pelvis");
      assert.equal(extras.kaykitSocket, "hips");
      assert.equal(extras.style, "flask");
      assert.equal(extras.glowMaterial, `${id}_glow`);
      assert.deepEqual(extras.hipOffsetPelvisLocal, [-0.392, -0.056, -0.012]);
    } else if (BOWS.has(id) || id === "wardens_lantern") {
      assert.equal(visual.hand, "left");
    } else {
      assert.equal(visual.hand, "right");
    }
    if (BOWS.has(id)) {
      assert.equal(visual.draw, "Draw");
      assert.ok(equipped.meshes.some((mesh) => (mesh.extras?.targetNames || []).includes("Draw")), id);
    }
    if (DUALS.has(id)) {
      assert.equal(visual.equippedLeft, `uniques/${id}_equipped_L.glb`);
      const left = glbJson(path.join(root, "client/models", visual.equippedLeft));
      assert.ok(left.materials.some((mat) => mat.name === visual.glow), `${id} left`);
      assert.equal(extrasOf(left).hand, "left");
      assert.equal(extrasOf(equipped).hand, "right");
    } else {
      assert.equal(visual.equippedLeft, undefined);
    }
  }
  assert.equal(itemVisual(defs.itemsById.rusty_sword), null);
  assert.equal(itemVisual(defs.itemsById.life_flask), null);
});

test("a dual unique sends both dagger models, and a flask shows on the belt snapshot", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  assert.equal(world.chooseClass(player.id, "reaver").ok, true);
  assert.equal(world.debug.give(player.id, "duskwhisper", 1), true);
  world.debug.equipItem(player.id, "duskwhisper");
  const held = world.snapshotFor(player.id);
  assert.equal(held.you.equipment.mainHand.visual.equippedLeft, "uniques/duskwhisper_equipped_L.glb");
  assert.equal(held.players.find((row) => row.id === player.id).visual.equippedLeft, "uniques/duskwhisper_equipped_L.glb");

  assert.equal(world.debug.give(player.id, "kingsblood", 1), true);
  const flask = player.inventory.find((item) => item.baseId === "kingsblood" || item.itemId === "kingsblood");
  assert.ok(flask);
  assert.equal(world.equipToSlot(player.id, { from: flask.uid, slot: "flask1" }).ok, true);
  const worn = world.snapshotFor(player.id);
  assert.equal(worn.you.equipment.flask1.visual.socket, "pelvis");
  assert.equal(worn.players.find((row) => row.id === player.id).flaskVisual.equipped, "uniques/kingsblood_equipped.glb");
  assert.equal(worn.you.inventory.some((row) => row.item.baseId === "kingsblood"), false);
});

test("a flask parents to pelvis, or to hips when the rig has no pelvis", () => {
  const pelvis = node("pelvis");
  const hips = node("hips");
  const orc = node("orc");
  orc.add(pelvis);
  const flask = node("Unique_kingsblood");
  assert.equal(findHipSocket(orc), pelvis);
  assert.equal(attachUniqueFlask(orc, flask), pelvis);
  assert.equal(flask.parent, pelvis);
  assert.equal(flask.position.x, 0);
  assert.equal(flask.userData.uniqueModel, true);

  const kaykit = node("reaver");
  kaykit.add(hips);
  const bottle = node("Unique_grave_milk");
  assert.equal(attachUniqueFlask(kaykit, bottle), hips);
  assert.equal(bottle.parent, hips);
});
