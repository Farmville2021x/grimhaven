import assert from "node:assert/strict";
import { test } from "node:test";
import { isForeignPositionTrack, tracksForRig } from "../client/rig-clips.js";

function track(name) {
  return { name, values: [0] };
}

test("a shared orc clip drops limb position tracks and keeps root and pelvis", () => {
  const clip = {
    name: "Skill_Shot",
    userData: { shared: true },
    tracks: [
      track("root.position"),
      track("pelvis.position"),
      track("upperarm_L.position"),
      track("forearm_R.position"),
      track("hand_R_socket.position"),
      track("thigh_L.position"),
      track("upperarm_L.quaternion"),
      track("BowString.morphTargetInfluences"),
      track("Pivot.position"),
      track("rig.position"),
    ],
  };
  assert.equal(isForeignPositionTrack(track("upperarm_L.position")), true);
  assert.equal(isForeignPositionTrack(track("pelvis.position")), false);
  assert.equal(isForeignPositionTrack(track("root.position")), false);
  assert.equal(isForeignPositionTrack(track("upperarm_L.quaternion")), false);

  const shared = tracksForRig(clip, { shared: true }).map((row) => row.name);
  assert.deepEqual(shared, [
    "root.position",
    "pelvis.position",
    "upperarm_L.quaternion",
    "BowString.morphTargetInfluences",
  ]);

  const native = tracksForRig(clip, { shared: false }).map((row) => row.name);
  assert.equal(native.includes("upperarm_L.position"), true);
  assert.equal(native.includes("hand_R_socket.position"), true);
  assert.equal(native.includes("Pivot.position"), false);
  assert.equal(native.includes("rig.position"), false);
});
