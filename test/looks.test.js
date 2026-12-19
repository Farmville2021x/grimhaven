import assert from "node:assert/strict";
import { test } from "node:test";
import { CLASS_LOOKS, ORC_URL, PLATE_URL, REAVER_URL, classModelRequest, lookForEnemy, modelUrls, resolveClassLook, styleForLook, titleModelUrls } from "../client/looks.js";

test("knight and warrior both use the orc warrior, and fall back together", () => {
  assert.equal(CLASS_LOOKS.knight.url, ORC_URL);
  assert.equal(CLASS_LOOKS.warrior.url, ORC_URL);
  assert.equal(CLASS_LOOKS.knight.url, "/models/orc_warrior.glb");
  assert.equal(CLASS_LOOKS.warrior.url, "/models/orc_warrior.glb");
  assert.equal(CLASS_LOOKS.knight.fallback, PLATE_URL);
  assert.equal(CLASS_LOOKS.knight.fallback, "/models/kaykit_knight.glb");
  assert.equal(CLASS_LOOKS.warrior.fallback, CLASS_LOOKS.knight.fallback);
  assert.notEqual(CLASS_LOOKS.knight.fallback, CLASS_LOOKS.knight.url);
});

test("a missing orc file wears the KayKit knight, for either class id", () => {
  const state = (url) => (url === ORC_URL ? "missing" : "ready");
  const knight = resolveClassLook("knight", state);
  const warrior = resolveClassLook("warrior", state);
  assert.equal(knight.url, "/models/kaykit_knight.glb");
  assert.equal(warrior.url, "/models/kaykit_knight.glb");
  assert.equal(knight.rig, "kaykitKnight");
  assert.equal(warrior.rig, "kaykitKnight");
});

test("when the orc file is present both class ids wear it", () => {
  const state = () => "ready";
  assert.equal(resolveClassLook("knight", state).url, ORC_URL);
  assert.equal(resolveClassLook("warrior", state).url, ORC_URL);
  assert.equal(resolveClassLook("knight", state).rig, "orc");
  assert.equal(resolveClassLook("reaver", state).url, REAVER_URL);
  assert.equal(resolveClassLook("reaver", state).rig, "orc");
});

test("the ranger uses the orc rig, the orc height, and no KayKit hide list", () => {
  assert.equal(CLASS_LOOKS.ranger.url, "/models/ranger.glb");
  assert.equal(CLASS_LOOKS.ranger.rig, "orc");
  assert.equal(CLASS_LOOKS.ranger.height, CLASS_LOOKS.knight.height);
  assert.equal(CLASS_LOOKS.ranger.hide, undefined);
  assert.equal(CLASS_LOOKS.ranger.fallback, undefined);
  const look = resolveClassLook("ranger", () => "ready");
  assert.equal(look.rig, "orc");
  assert.equal(look.url, "/models/ranger.glb");
  assert.equal(look.height, CLASS_LOOKS.knight.height);
  assert.equal(look.hide, undefined);
});

test("the reaver wears the hooded model, and Old Tom keeps the barbarian", () => {
  assert.equal(CLASS_LOOKS.reaver.url, REAVER_URL);
  assert.equal(CLASS_LOOKS.reaver.url, "/models/reaver_hooded.glb");
  assert.equal(CLASS_LOOKS.reaver.rig, "orc");
  assert.equal(CLASS_LOOKS.reaver.height, CLASS_LOOKS.knight.height);
  assert.equal(CLASS_LOOKS.reaver.weapon, "dual");
  assert.equal(CLASS_LOOKS.reaver.hide, undefined);
  assert.equal(CLASS_LOOKS.reaver.fallback, undefined);
  const look = resolveClassLook("reaver", () => "ready");
  assert.equal(look.url, "/models/reaver_hooded.glb");
  assert.equal(look.rig, "orc");
  assert.equal(look.weapon, "dual");
  assert.equal(look.height, CLASS_LOOKS.knight.height);
  const tom = lookForEnemy("old_tom");
  assert.equal(tom.url, "/models/reaver.glb");
  assert.equal(tom.rig, "reaver");
  assert.equal(tom.height, 70);
  assert.equal(tom.key, "old_tom");
  assert.notEqual(tom.url, look.url);
  const urls = modelUrls();
  assert.equal(urls.includes("/models/reaver_hooded.glb"), true);
  assert.equal(urls.includes("/models/reaver.glb"), true);
});

test("the necromancer uses the orc rig, the orc height, and no KayKit hide list", () => {
  assert.equal(CLASS_LOOKS.necromancer.url, "/models/necromancer.glb");
  assert.equal(CLASS_LOOKS.necromancer.rig, "orc");
  assert.equal(CLASS_LOOKS.necromancer.height, CLASS_LOOKS.knight.height);
  assert.equal(CLASS_LOOKS.necromancer.hide, undefined);
  assert.equal(CLASS_LOOKS.necromancer.fallback, undefined);
  const look = resolveClassLook("necromancer", () => "ready");
  assert.equal(look.rig, "orc");
  assert.equal(look.url, "/models/necromancer.glb");
  assert.equal(look.height, CLASS_LOOKS.knight.height);
  assert.equal(look.hide, undefined);
});

test("the mage uses the orc rig, the orc height, a staff, and no KayKit hide list", () => {
  assert.equal(CLASS_LOOKS.mage.url, "/models/mage.glb");
  assert.equal(CLASS_LOOKS.mage.rig, "orc");
  assert.equal(CLASS_LOOKS.mage.height, CLASS_LOOKS.knight.height);
  assert.equal(CLASS_LOOKS.mage.weaponStyle, "magic");
  assert.equal(CLASS_LOOKS.mage.hide, undefined);
  assert.equal(CLASS_LOOKS.mage.fallback, undefined);
  const look = resolveClassLook("mage", () => "ready");
  assert.equal(look.rig, "orc");
  assert.equal(look.url, "/models/mage.glb");
  assert.equal(look.height, CLASS_LOOKS.knight.height);
  assert.equal(look.weaponStyle, "magic");
  assert.equal(look.hide, undefined);
  assert.equal(styleForLook(look, "sword"), "sword");
  assert.equal(styleForLook(look, null), "magic");
  assert.equal(styleForLook(resolveClassLook("knight", () => "ready"), null), null);
  const witch = lookForEnemy("hedge_witch");
  assert.equal(witch.url, "/models/mage.glb");
  assert.equal(witch.rig, "orc");
  assert.equal(witch.weaponStyle, "magic");
  assert.equal(witch.hide, undefined);
  assert.equal(styleForLook(witch, undefined), "magic");
});

test("a class screen asks for the one model on screen", () => {
  const waiting = () => "loading";
  assert.deepEqual(classModelRequest("reaver", waiting), [REAVER_URL]);
  assert.deepEqual(classModelRequest("ranger", waiting), ["/models/ranger.glb"]);
  assert.deepEqual(classModelRequest("mage", waiting), ["/models/mage.glb"]);
  assert.deepEqual(classModelRequest("necromancer", waiting), ["/models/necromancer.glb"]);
  assert.deepEqual(classModelRequest("knight", waiting), [ORC_URL]);
  assert.deepEqual(classModelRequest("warrior", waiting), [ORC_URL]);
  assert.deepEqual(
    classModelRequest("knight", (url) => (url === ORC_URL ? "missing" : "loading")),
    [PLATE_URL],
  );
  assert.deepEqual(classModelRequest("knight", () => "ready"), []);
  assert.deepEqual(classModelRequest(null, waiting), []);
  assert.deepEqual(classModelRequest("reaver", () => "ready"), []);
});

test("the title picture is the plate knight and a pillar, not the whole cast", () => {
  assert.deepEqual(titleModelUrls(), [PLATE_URL, "/models/pillar.glb"]);
  assert.equal(titleModelUrls().includes("/models/mage.glb"), false);
  assert.equal(titleModelUrls().includes("/models/crypt_warden.glb"), false);
  assert.equal(titleModelUrls().includes(ORC_URL), false);
});

test("someone who has not chosen a class wears the KayKit knight", () => {
  const look = resolveClassLook(null, () => "ready");
  assert.equal(look.url, "/models/kaykit_knight.glb");
  assert.equal(look.rig, "kaykitKnight");
});
