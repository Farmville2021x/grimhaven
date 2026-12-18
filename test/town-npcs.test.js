import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { lookForNpc, modelUrls } from "../client/looks.js";
import {
  FIDGET_FADE,
  FIDGET_WAIT_MAX,
  FIDGET_WAIT_MIN,
  TALK_FADE,
  TOWN_FACE_SOUTH,
  advanceTownAnim,
  createTownAnim,
  fidgetWait,
  townNpcAim,
} from "../client/npc-anim.js";
import { buildTown } from "../server/map.js";
import { loadDefs } from "../server/defs.js";
import { placeTownVendor } from "../server/vendor.js";
import { isSolid } from "../shared/tiles.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function glbClipNames(file) {
  const buf = fs.readFileSync(file);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  return (json.animations || []).map((clip) => clip.name);
}

test("Bram and Mira have their own models, and other townspeople keep the old one", () => {
  const bram = lookForNpc({ id: "bram" });
  const mira = lookForNpc({ id: "mira" });
  const maud = lookForNpc({ id: "sister_maud" });
  assert.equal(bram.url, "/models/npc_bram.glb");
  assert.equal(mira.url, "/models/npc_mira.glb");
  assert.equal(bram.height, 40);
  assert.equal(mira.height, 36.5);
  assert.equal(bram.yaw, 0);
  assert.equal(mira.yaw, 0);
  assert.equal(bram.town, true);
  assert.equal(mira.town, true);
  assert.ok(Math.abs(mira.height / bram.height - 1.75 / 1.92) < 0.002);
  assert.equal(maud.url, "/models/bram.glb");
  assert.equal(maud.town, undefined);
  const urls = modelUrls();
  assert.equal(urls.includes("/models/npc_bram.glb"), true);
  assert.equal(urls.includes("/models/npc_mira.glb"), true);
});

test("the town models ship Idle, Fidget, and Talk", () => {
  for (const file of ["npc_bram.glb", "npc_mira.glb"]) {
    const names = glbClipNames(path.join(root, "client/models", file)).sort();
    assert.deepEqual(names, ["Fidget", "Idle", "Talk"]);
  }
});

test("a glTF model that faces +Z looks south toward the square when yaw is 0", () => {
  const aim = townNpcAim({ x: 300, y: 300 }, { x: 300, y: 400 });
  assert.ok(Math.abs(aim - TOWN_FACE_SOUTH) < 1e-6);
  const rotationY = Math.PI / 2 - aim + 0;
  assert.ok(Math.abs(rotationY) < 1e-6);
  const away = townNpcAim({ x: 0, y: 0 }, { x: -200, y: 40 });
  assert.equal(away, TOWN_FACE_SOUTH);
  const close = townNpcAim({ x: 0, y: 0 }, { x: -30, y: 20 });
  assert.ok(Math.abs(close - Math.atan2(20, -30)) < 1e-6);
  const talking = townNpcAim({ x: 0, y: 0 }, { x: -200, y: 40 }, { talking: true });
  assert.ok(Math.abs(talking - Math.atan2(40, -200)) < 1e-6);
});

test("fidgets are staggered, play once, and talk crossfades over them", () => {
  const bramWait = fidgetWait("bram", "start");
  const miraWait = fidgetWait("mira", "start");
  assert.ok(bramWait >= FIDGET_WAIT_MIN && bramWait <= FIDGET_WAIT_MAX);
  assert.ok(miraWait >= FIDGET_WAIT_MIN && miraWait <= FIDGET_WAIT_MAX);
  assert.notEqual(bramWait, miraWait);

  const bram = createTownAnim("bram");
  const mira = createTownAnim("mira");
  assert.notEqual(bram.wait, mira.wait);

  let step = advanceTownAnim(bram, 0, { talking: false, fidgetRemain: null });
  assert.equal(step.clip, "Idle");
  assert.equal(step.changed, false);

  step = advanceTownAnim(bram, bram.wait + 0.01, { talking: false, fidgetRemain: null });
  assert.equal(step.clip, "Fidget");
  assert.equal(step.once, true);
  assert.equal(step.changed, true);
  assert.equal(step.fade, FIDGET_FADE);

  step = advanceTownAnim(bram, 0.1, { talking: false, fidgetRemain: 2 });
  assert.equal(step.clip, "Fidget");
  assert.equal(step.changed, false);

  step = advanceTownAnim(bram, 0.1, { talking: true, fidgetRemain: 2 });
  assert.equal(step.clip, "Talk");
  assert.equal(step.changed, true);
  assert.equal(step.fade, TALK_FADE);
  assert.equal(step.once, false);

  step = advanceTownAnim(bram, 0.5, { talking: true, fidgetRemain: null });
  assert.equal(step.clip, "Talk");
  assert.equal(step.changed, false);

  step = advanceTownAnim(bram, 0.1, { talking: false, fidgetRemain: null });
  assert.equal(step.clip, "Idle");
  assert.equal(step.changed, true);
  assert.ok(bram.wait >= FIDGET_WAIT_MIN && bram.wait <= FIDGET_WAIT_MAX);

  step = advanceTownAnim(bram, bram.wait + 0.01, { talking: false, fidgetRemain: null });
  assert.equal(step.clip, "Fidget");
  step = advanceTownAnim(bram, 0.016, { talking: false, fidgetRemain: 0.2 });
  assert.equal(step.clip, "Idle");
  assert.equal(step.fade, FIDGET_FADE);
});

test("Mira stands on her stall tile in Grimhaven and is not placed twice", () => {
  const map = buildTown();
  const mira = map.npcs.find((npc) => npc.id === "mira");
  const bram = map.npcs.find((npc) => npc.id === "bram");
  assert.ok(bram);
  assert.ok(mira);
  assert.equal(mira.name, "Mira");
  assert.equal(mira.title, "Provisioner");
  assert.equal(mira.role, "vendor");
  assert.equal(mira.act, 1);
  assert.equal(mira.x, 9.5 * map.tileSize);
  assert.equal(mira.y, 11.5 * map.tileSize);
  const col = Math.floor(mira.x / map.tileSize);
  const row = Math.floor(mira.y / map.tileSize);
  assert.equal(isSolid(map.tiles[row * map.cols + col]), false);

  const defs = loadDefs(root);
  placeTownVendor(map, { kind: "town", act: 1 }, defs.vendors);
  assert.equal(map.npcs.filter((npc) => npc.id === "mira").length, 1);
  assert.equal(map.npcs.filter((npc) => npc.role === "vendor").length, 1);
});
