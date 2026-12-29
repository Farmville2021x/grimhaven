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
import { blockedCircle } from "../shared/move.js";
import { T, isSolid } from "../shared/tiles.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function glbClipNames(file) {
  const buf = fs.readFileSync(file);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  return (json.animations || []).map((clip) => clip.name);
}

test("Bram, Mira, Sister Maud, and Reeve Hollin have their own models, and other townspeople keep the old one", () => {
  const bram = lookForNpc({ id: "bram" });
  const mira = lookForNpc({ id: "mira" });
  const maud = lookForNpc({ id: "sister_maud" });
  const hollin = lookForNpc({ id: "reeve_hollin" });
  const other = lookForNpc({ id: "brother_aldric" });
  assert.equal(bram.url, "/models/npc_bram.glb");
  assert.equal(mira.url, "/models/npc_mira.glb");
  assert.equal(maud.url, "/models/npc_maud.glb");
  assert.equal(hollin.url, "/models/npc_hollin.glb");
  assert.equal(bram.height, 40);
  assert.equal(mira.height, 36.5);
  assert.equal(maud.height, 36.3);
  assert.equal(hollin.height, 39.2);
  assert.equal(bram.yaw, 0);
  assert.equal(mira.yaw, 0);
  assert.equal(maud.yaw, 0);
  assert.equal(hollin.yaw, 0);
  assert.equal(bram.town, true);
  assert.equal(mira.town, true);
  assert.equal(maud.town, true);
  assert.equal(hollin.town, true);
  assert.ok(Math.abs(mira.height / bram.height - 1.75 / 1.92) < 0.002);
  assert.ok(Math.abs(maud.height / bram.height - 1.74 / 1.92) < 0.002);
  assert.ok(Math.abs(hollin.height / bram.height - 1.88 / 1.92) < 0.002);
  assert.equal(other.url, "/models/bram.glb");
  assert.equal(other.town, undefined);
  const urls = modelUrls();
  assert.equal(urls.includes("/models/npc_bram.glb"), true);
  assert.equal(urls.includes("/models/npc_mira.glb"), true);
  assert.equal(urls.includes("/models/npc_maud.glb"), true);
  assert.equal(urls.includes("/models/npc_hollin.glb"), true);
});

test("the town models ship Idle, Fidget, and Talk", () => {
  for (const file of ["npc_bram.glb", "npc_mira.glb", "npc_maud.glb", "npc_hollin.glb"]) {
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
  const maudWait = fidgetWait("sister_maud", "start");
  const hollinWait = fidgetWait("reeve_hollin", "start");
  assert.ok(bramWait >= FIDGET_WAIT_MIN && bramWait <= FIDGET_WAIT_MAX);
  assert.ok(miraWait >= FIDGET_WAIT_MIN && miraWait <= FIDGET_WAIT_MAX);
  assert.ok(maudWait >= FIDGET_WAIT_MIN && maudWait <= FIDGET_WAIT_MAX);
  assert.ok(hollinWait >= FIDGET_WAIT_MIN && hollinWait <= FIDGET_WAIT_MAX);
  assert.notEqual(bramWait, miraWait);
  assert.notEqual(maudWait, hollinWait);

  const bram = createTownAnim("bram");
  const mira = createTownAnim("mira");
  const maud = createTownAnim("sister_maud");
  const hollin = createTownAnim("reeve_hollin");
  assert.notEqual(bram.wait, mira.wait);
  assert.notEqual(maud.wait, hollin.wait);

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

test("Mira stands in front of a market stall in Grimhaven and is not placed twice", () => {
  const map = buildTown();
  const mira = map.npcs.find((npc) => npc.id === "mira");
  const bram = map.npcs.find((npc) => npc.id === "bram");
  assert.ok(bram);
  assert.ok(mira);
  assert.equal(mira.name, "Mira");
  assert.equal(mira.title, "Provisioner");
  assert.equal(mira.role, "vendor");
  assert.equal(mira.act, 1);
  const col = Math.floor(mira.x / map.tileSize);
  const row = Math.floor(mira.y / map.tileSize);
  assert.equal(map.tiles[row * map.cols + col], T.STONE);
  assert.equal(isSolid(map.tiles[row * map.cols + col]), false);
  assert.equal(blockedCircle(map, mira.x, mira.y, 12), false);
  const stalls = map.props.filter((prop) => prop.model === "market_stall");
  assert.ok(stalls.length >= 1);
  const nearest = Math.min(...stalls.map((stall) => Math.hypot(stall.x - mira.x, stall.y - mira.y)));
  // In front of the stall body, on the cobbles, not inside the counter.
  assert.ok(nearest > 40 && nearest < 100, `stall distance ${nearest}`);
  const seen = new Set();
  const queue = [[Math.round(map.spawn.x), Math.round(map.spawn.y)]];
  seen.add(`${queue[0][0]},${queue[0][1]}`);
  let reached = false;
  while (queue.length && !reached) {
    const [x, y] = queue.pop();
    if (Math.hypot(x - mira.x, y - mira.y) < 28) {
      reached = true;
      break;
    }
    for (const [dx, dy] of [[16, 0], [-16, 0], [0, 16], [0, -16]]) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key) || blockedCircle(map, nx, ny, 10)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  assert.equal(reached, true);

  const defs = loadDefs(root);
  placeTownVendor(map, { kind: "town", act: 1 }, defs.vendors);
  assert.equal(map.npcs.filter((npc) => npc.id === "mira").length, 1);
  assert.equal(map.npcs.filter((npc) => npc.role === "vendor").length, 1);
});

test("the Godot client asks for the same town models and heights", () => {
  const src = fs.readFileSync(path.join(root, "godot/scripts/game_data.gd"), "utf8");
  assert.match(src, /npc_id == "sister_maud"/);
  assert.match(src, /npc_maud\.glb/);
  assert.match(src, /"height": 36\.3/);
  assert.match(src, /npc_id == "reeve_hollin"/);
  assert.match(src, /npc_hollin\.glb/);
  assert.match(src, /"height": 39\.2/);
});
