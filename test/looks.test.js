import assert from "node:assert/strict";
import { test } from "node:test";
import { CLASS_LOOKS, ORC_URL, PLATE_URL, resolveClassLook } from "../client/looks.js";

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
  assert.equal(resolveClassLook("reaver", state).url, "/models/reaver.glb");
});

test("someone who has not chosen a class wears the KayKit knight", () => {
  const look = resolveClassLook(null, () => "ready");
  assert.equal(look.url, "/models/kaykit_knight.glb");
  assert.equal(look.rig, "kaykitKnight");
});
