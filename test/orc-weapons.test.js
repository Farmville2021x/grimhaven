import assert from "node:assert/strict";
import fs from "node:fs";
import path from "path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { setupGear } from "../client/gear.js";
import {
  ORC_WEAPON_SETS,
  applyWeaponStyle,
  clipFor,
  combatClipNames,
  equippedWeaponStyle,
  hasBakedWeapon,
  isChannelClip,
  isWeaponObject,
  locomotionKind,
  resolveWeaponStyle,
  shouldResetBowDraw,
} from "../client/orc-weapons.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const anim = JSON.parse(fs.readFileSync(path.join(root, "assets-src/orc_warrior/orc_warrior_weapons.anim.json"), "utf8"));

function node(name, extra = {}, children = []) {
  const self = {
    name,
    visible: true,
    children,
    parent: null,
    userData: extra.userData || {},
    isMesh: !!extra.isMesh,
    morphTargetDictionary: extra.morphTargetDictionary,
    morphTargetInfluences: extra.morphTargetInfluences,
    traverse(fn) {
      fn(self);
      for (const child of self.children) child.traverse(fn);
    },
  };
  for (const child of children) child.parent = self;
  return self;
}

function orc() {
  const bow = node("Weapon_Bow", { userData: { slot: "weapon_bow" } }, [
    node("BowString", {
      isMesh: true,
      morphTargetDictionary: { Draw: 0 },
      morphTargetInfluences: [1],
    }),
  ]);
  const weapons = ["Weapon_Axe", "Weapon_Sword", "Weapon_DaggerR", "Weapon_DaggerL", "Weapon_Staff", "Weapon_Wand"].map((name) => node(name));
  return node("root", {}, [bow, ...weapons, node("Armor_Chest", { userData: { slot: "chest", hidesBody: "Body_Under_Chest" } }), node("Body_Under_Chest", { userData: { bodyPart: "chest" } })]);
}

test("weapon sets match the animation file", () => {
  assert.deepEqual(ORC_WEAPON_SETS, anim.sets);
  const channels = Object.entries(anim.clips).filter(([, clip]) => clip.channel).map(([name]) => name);
  assert.deepEqual(channels.filter((name) => isChannelClip(name)), channels);
  assert.equal(isChannelClip("Cast_magic"), false);
});

test("equipped style shows only its baked weapon meshes", () => {
  const model = orc();
  assert.equal(hasBakedWeapon(model), true);
  assert.equal(applyWeaponStyle(model, "sword"), "sword");
  const visible = [];
  model.traverse((obj) => {
    if (obj.name && obj.name.startsWith("Weapon_") && obj.visible) visible.push(obj.name);
  });
  assert.deepEqual(visible, ["Weapon_Sword"]);

  applyWeaponStyle(model, "dual");
  const dual = [];
  model.traverse((obj) => {
    if (obj.name && obj.name.startsWith("Weapon_") && obj.visible) dual.push(obj.name);
  });
  assert.deepEqual(dual.sort(), ["Weapon_DaggerL", "Weapon_DaggerR"]);

  applyWeaponStyle(model, "bow");
  assert.equal(model.children.find((child) => child.name === "Weapon_Bow").visible, true);
  assert.equal(model.children.find((child) => child.name === "Weapon_Sword").visible, false);

  applyWeaponStyle(model, "magic");
  assert.equal(model.children.find((child) => child.name === "Weapon_Staff").visible, true);
  assert.equal(model.children.find((child) => child.name === "Weapon_Bow").visible, false);

  applyWeaponStyle(model, "necro");
  assert.equal(model.children.find((child) => child.name === "Weapon_Wand").visible, true);

  applyWeaponStyle(model, "club");
  const axe = [];
  model.traverse((obj) => {
    if (obj.name && obj.name.startsWith("Weapon_") && obj.visible) axe.push(obj.name);
  });
  assert.deepEqual(axe, ["Weapon_Axe"]);
  assert.equal(resolveWeaponStyle("club"), "axe");
  assert.equal(resolveWeaponStyle("dual"), "dual");
  assert.equal(equippedWeaponStyle("sword", { armed: false, unarmed: "dual" }), "dual");
  assert.equal(equippedWeaponStyle("", { armed: false, unarmed: "dual" }), "dual");
  assert.equal(equippedWeaponStyle("sword", { armed: true, unarmed: "dual" }), "sword");
  assert.equal(equippedWeaponStyle("bow", { armed: true, unarmed: "dual" }), "bow");
  assert.equal(equippedWeaponStyle("club", { armed: true, unarmed: "dual" }), "dual");
  assert.equal(equippedWeaponStyle("club", { armed: false }), "axe");
  assert.equal(equippedWeaponStyle(null), "axe");
  assert.equal(hasBakedWeapon(node("knight")), false);
});

test("clips follow the equipped style, and hit and death stay shared", () => {
  assert.equal(clipFor("sword", "idle"), "Idle_sword");
  assert.equal(clipFor("sword", "walk"), "Walk_sword");
  assert.equal(clipFor("sword", "run"), "Run_sword");
  assert.deepEqual(combatClipNames("sword"), ["Attack_sword", "Attack_sword_slash", "Attack_sword_thrust"]);
  assert.deepEqual(combatClipNames("dual"), ["Attack_dual", "Attack_dual_flurry"]);
  assert.deepEqual(combatClipNames("bow"), ["Attack_bow", "Attack_bow_multishot"]);
  assert.deepEqual(combatClipNames("magic"), ["Cast_magic"]);
  assert.deepEqual(combatClipNames("necro"), ["Cast_necro", "Summon_necro"]);
  assert.equal(combatClipNames("magic").includes("Channel_magic"), false);
  assert.equal(combatClipNames("magic").includes("Attack_magic_bash"), false);
  assert.equal(clipFor("necro", "hit"), "Hit");
  assert.equal(clipFor("bow", "death"), "Death");
  assert.equal(clipFor(null, "idle"), "Idle");
  assert.equal(clipFor("sword", "hit"), ORC_WEAPON_SETS.axe.hit);
  for (const style of Object.keys(ORC_WEAPON_SETS)) {
    assert.equal(clipFor(style, "hit"), "Hit");
    assert.equal(clipFor(style, "death"), "Death");
  }
});

test("the bow string resets off bow clips and when the style changes", () => {
  const model = orc();
  const string = model.children[0].children[0];
  assert.equal(string.morphTargetInfluences[0], 1);
  applyWeaponStyle(model, "bow");
  assert.equal(string.morphTargetInfluences[0], 0);

  string.morphTargetInfluences[0] = 1;
  applyWeaponStyle(model, "sword");
  assert.equal(string.morphTargetInfluences[0], 0);
  assert.equal(shouldResetBowDraw("Attack_bow"), false);
  assert.equal(shouldResetBowDraw("Attack_bow_multishot"), false);
  assert.equal(shouldResetBowDraw("Idle_bow"), false);
  assert.equal(shouldResetBowDraw("Walk_bow"), false);
  assert.equal(shouldResetBowDraw("Run_bow"), false);
  assert.equal(shouldResetBowDraw("Idle_sword"), true);
  assert.equal(shouldResetBowDraw("Hit"), true);
  assert.equal(shouldResetBowDraw("Death"), true);
  assert.equal(shouldResetBowDraw("Attack"), true);
  assert.equal(shouldResetBowDraw("Skill_bow_basic_shot"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_split_shot"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_skewer_shot"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_arrow_rain"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_pitch_arrow"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_hoarfrost_shot"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_wyrmgall_arrow"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_ricochet_shot"), false);
  assert.equal(shouldResetBowDraw("Skill_magic_basic_bolt"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_emberburst"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_rime_ring"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_storm_chain"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_falling_star"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_veil_step"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_scorching_beam"), true);
});

test("weapon meshes stay out of the fit, and armor slots still toggle", () => {
  const model = orc();
  const bow = model.children[0];
  const string = bow.children[0];
  assert.equal(isWeaponObject(bow), true);
  assert.equal(isWeaponObject(string), true);
  assert.equal(isWeaponObject(model.children.find((child) => child.name === "Armor_Chest")), false);
  assert.equal(locomotionKind(false, 0, true), "idle");
  assert.equal(locomotionKind(true, 172, true), "run");
  assert.equal(locomotionKind(true, 40, true), "walk");
  assert.equal(locomotionKind(true, 0, false), "run");

  const setSlot = setupGear(model);
  const chest = model.children.find((child) => child.name === "Armor_Chest");
  const patch = model.children.find((child) => child.name === "Body_Under_Chest");
  assert.equal(chest.visible, true);
  assert.equal(patch.visible, false);
  assert.equal(setSlot("chest", false), true);
  assert.equal(chest.visible, false);
  assert.equal(patch.visible, true);
  assert.equal(setSlot("helm", true), false);
  assert.equal(setSlot("chest", true), true);
  assert.equal(chest.visible, true);
  assert.equal(patch.visible, false);
});

test("a rig with no helm still toggles the armor it has", () => {
  const model = node("root", {}, [
    node("Armor_Belt", { userData: { slot: "belt" } }),
    node("Armor_Chest", { userData: { slot: "chest", hidesBody: "Body_Under_Chest" } }),
    node("Body_Under_Chest", { userData: { bodyPart: "chest" } }),
    node("Armor_Boots", { userData: { slot: "boots", hidesBody: "Body_Under_Boots" } }),
    node("Body_Cloak", { userData: { slot: "base" } }),
    node("Weapon_Bow", { userData: { slot: "weapon_bow" } }),
  ]);
  const setSlot = setupGear(model);
  const belt = model.children.find((child) => child.name === "Armor_Belt");
  const boots = model.children.find((child) => child.name === "Armor_Boots");
  const cloak = model.children.find((child) => child.name === "Body_Cloak");
  const bow = model.children.find((child) => child.name === "Weapon_Bow");
  assert.equal(setSlot("helm", false), false);
  assert.equal(setSlot("helm", true), false);
  assert.equal(belt.visible, true);
  assert.equal(setSlot("belt", false), true);
  assert.equal(belt.visible, false);
  assert.equal(setSlot("boots", false), true);
  assert.equal(boots.visible, false);
  assert.equal(cloak.visible, true);
  assert.equal(bow.visible, true);
  assert.equal(model.userData.gearSlots.helm, undefined);
  assert.equal(model.userData.gearSlots.belt.patch, null);
});

test("a cloak slot toggles with the rest of the armor", () => {
  const model = node("root", {}, [
    node("Armor_Helm", { userData: { slot: "helm", hidesBody: "Body_Under_Helm" } }),
    node("Body_Under_Helm", { userData: { bodyPart: "helm" } }),
    node("Armor_Cloak", { userData: { slot: "cloak", hidesBody: "Body_Under_Cloak" } }),
    node("Body_Under_Cloak", { userData: { bodyPart: "cloak" } }),
    node("Armor_Chest", { userData: { slot: "chest", hidesBody: "Body_Under_Chest" } }),
    node("Body_Under_Chest", { userData: { bodyPart: "chest" } }),
    node("Armor_Shoulders", { userData: { slot: "shoulders", hidesBody: "Body_Under_Shoulders" } }),
    node("Armor_Gloves", { userData: { slot: "gloves", hidesBody: "Body_Under_Gloves" } }),
    node("Armor_Belt", { userData: { slot: "belt", hidesBody: "Body_Under_Belt" } }),
    node("Armor_Legs", { userData: { slot: "legs", hidesBody: "Body_Under_Legs" } }),
    node("Armor_Boots", { userData: { slot: "boots", hidesBody: "Body_Under_Boots" } }),
    node("Body", { userData: { slot: "base" } }),
    node("Weapon_DaggerR", { userData: { slot: "weapon_dual" } }),
  ]);
  const setSlot = setupGear(model);
  assert.deepEqual(Object.keys(model.userData.gearSlots).sort(), [
    "belt",
    "boots",
    "chest",
    "cloak",
    "gloves",
    "helm",
    "legs",
    "shoulders",
  ]);
  const cloak = model.children.find((child) => child.name === "Armor_Cloak");
  const patch = model.children.find((child) => child.name === "Body_Under_Cloak");
  assert.equal(cloak.visible, true);
  assert.equal(patch.visible, false);
  assert.equal(setSlot("cloak", false), true);
  assert.equal(cloak.visible, false);
  assert.equal(patch.visible, true);
  assert.equal(setSlot("cloak", true), true);
  assert.equal(cloak.visible, true);
  assert.equal(patch.visible, false);
  assert.equal(setSlot("cape", false), false);
  assert.equal(model.children.find((child) => child.name === "Body").visible, true);
  assert.equal(model.children.find((child) => child.name === "Weapon_DaggerR").visible, true);
});
