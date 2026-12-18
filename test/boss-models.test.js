import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { lookForEnemy, modelUrls } from "../client/looks.js";
import { RIGS } from "../client/motion.js";

function glbJson(file) {
  const buf = fs.readFileSync(file);
  assert.equal(buf.toString("utf8", 0, 4), "glTF");
  const length = buf.readUInt32LE(12);
  const type = buf.readUInt32LE(16);
  assert.equal(type, 0x4e4f534a);
  return JSON.parse(buf.subarray(20, 20 + length).toString("utf8"));
}

const BOSSES = [
  ["crypt_warden", "/models/crypt_warden.glb", "warden", "1H_Melee_Attack_Chop"],
  ["old_tom", "/models/old_tom.glb", "oldTom", "2H_Melee_Attack_Chop"],
  ["gallows_knight", "/models/gallows_knight.glb", "gallows", "Dualwield_Melee_Attack_Chop"],
];

test("act 1 bosses use their own painted models and the clips the game already plays", () => {
  const urls = modelUrls();
  for (const [kind, url, rig, attack] of BOSSES) {
    const look = lookForEnemy(kind);
    assert.equal(look.url, url);
    assert.equal(look.rig, rig);
    assert.equal(look.fit, "feet");
    assert.equal(RIGS[rig].idle, "Idle");
    assert.equal(RIGS[rig].walkClip, "Walking_A");
    assert.equal(RIGS[rig].runClip, "Running_A");
    assert.equal(RIGS[rig].attack.clip, attack);
    assert.ok(urls.includes(url));
    const file = new URL(`../client${url}`, import.meta.url);
    const stat = fs.statSync(file);
    assert.ok(stat.size < 700 * 1024, `${url} is ${stat.size} bytes`);
    const json = glbJson(file);
    const names = (json.animations || []).map((clip) => clip.name);
    for (const clip of ["Idle", "Walking_A", "Running_A", attack]) {
      assert.ok(names.includes(clip), `${kind} clips: ${names.join(", ")}`);
    }
    const nodes = (json.nodes || []).map((node) => node.name);
    assert.ok(nodes.includes("foot_L") && nodes.includes("foot_R"));
    assert.ok((json.skins || []).length >= 1);
    const extensions = [...(json.extensionsUsed || []), ...(json.extensionsRequired || [])];
    assert.ok(extensions.includes("EXT_meshopt_compression"));
  }
});
