import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { openAccounts } from "../server/accounts.js";
import { loadDefs } from "../server/defs.js";
import { pointsForLevel, respecCost, tryRefund } from "../server/passives.js";
import { primaryTheme, themeKeys } from "../tools/theme-branches.mjs";
import { createWorld } from "../server/world.js";
import { levelDamageMult, maxHpFor, xpToNext } from "../shared/balance.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function byId(passives) {
  return new Map(passives.nodes.map((node) => [node.id, node]));
}

function distances(passives, originId) {
  const nodes = byId(passives);
  const dist = new Map([[originId, 0]]);
  const queue = [originId];
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    for (const next of nodes.get(id).edges) {
      if (dist.has(next)) continue;
      dist.set(next, dist.get(id) + 1);
      queue.push(next);
    }
  }
  return dist;
}

function pathFrom(passives, startId, steps) {
  const nodes = byId(passives);
  const parent = new Map();
  const dist = new Map([[startId, 0]]);
  const queue = [startId];
  while (queue.length) {
    const id = queue.shift();
    if (dist.get(id) === steps) {
      const path = [];
      let cur = id;
      while (cur !== startId) {
        path.push(cur);
        cur = parent.get(cur);
      }
      return path.reverse();
    }
    for (const next of nodes.get(id).edges) {
      if (dist.has(next)) continue;
      dist.set(next, dist.get(id) + 1);
      parent.set(next, id);
      queue.push(next);
    }
  }
  return null;
}

function nearest(passives, startId, pred) {
  const nodes = byId(passives);
  const parent = new Map();
  const queue = [startId];
  const seen = new Set(queue);
  while (queue.length) {
    const id = queue.shift();
    const node = nodes.get(id);
    if (id !== startId && pred(node)) {
      const path = [];
      let cur = id;
      while (cur !== startId) {
        path.push(cur);
        cur = parent.get(cur);
      }
      return path.reverse();
    }
    for (const next of node.edges) {
      if (seen.has(next)) continue;
      seen.add(next);
      parent.set(next, id);
      queue.push(next);
    }
  }
  return null;
}

test("passives.json is one connected tree and keystones stay a short walk from each class", () => {
  const { passives } = loadDefs(root);
  assert.equal(passives.pointsPerLevel, 1);
  assert.equal(passives.levelCap, 100);
  assert.equal(pointsForLevel(1, passives), 0);
  assert.equal(pointsForLevel(40, passives), 39);
  assert.equal(pointsForLevel(100, passives), 99);
  assert.equal(pointsForLevel(100, passives, 4), 103);
  assert.ok(passives.nodes.length >= 1000 && passives.nodes.length <= 1300, String(passives.nodes.length));
  const counts = {};
  const ids = new Set();
  for (const node of passives.nodes) {
    counts[node.type] = (counts[node.type] || 0) + 1;
    assert.equal(ids.has(node.id), false, node.id);
    ids.add(node.id);
  }
  assert.equal(counts.start, 5);
  assert.ok(counts.keystone >= 25 && counts.keystone <= 35, String(counts.keystone));
  assert.ok(counts.notable >= 250 && counts.notable <= 400, String(counts.notable));
  const dists = passives.classes.map((cls) => distances(passives, cls.startNode));
  for (const dist of dists) assert.equal(dist.size, passives.nodes.length);
  const costs = passives.nodes.filter((node) => node.type === "keystone").map((node) => Math.min(...dists.map((dist) => dist.get(node.id))));
  assert.ok(Math.min(...costs) >= 10, String(Math.min(...costs)));
  assert.ok(Math.max(...costs) <= 26, String(Math.max(...costs)));
});

test("branch clusters end in a notable or keystone and keep plenty of dead ends", () => {
  const { passives } = loadDefs(root);
  const byId = new Map(passives.nodes.map((node) => [node.id, node]));
  const tips = passives.nodes.filter((node) => node.type === "keystone" || node.type === "notable");
  const doubled = [];
  for (const node of tips) {
    const degree = node.edges.length;
    assert.ok(degree >= 1 && degree <= 2, `${node.name} has ${degree} connections`);
    if (degree === 2) doubled.push(node.name);
  }
  assert.deepEqual(doubled, [], `tips with two connections: ${doubled.join(", ")}`);
  const small = passives.nodes.filter((node) => node.type === "small");
  const low = small.filter((node) => node.edges.length <= 2).length;
  assert.ok(low / small.length >= 0.3, `${low} of ${small.length} small nodes are degree 2 or less`);
  const starts = passives.classes.map((cls) => distances(passives, cls.startNode));
  for (const dist of starts) assert.equal(dist.size, passives.nodes.length);
  const costs = passives.nodes
    .filter((node) => node.type === "keystone")
    .map((node) => Math.min(...starts.map((dist) => dist.get(node.id))));
  assert.ok(Math.min(...costs) >= 10 && Math.max(...costs) <= 26, costs.join(","));
  assert.equal(byId.get("start_knight").name, "Warrior start");
  const forks = passives._layout.shapes.fork || 0;
  const clusters = passives._layout.clusters;
  assert.ok(forks / clusters <= 0.35, `${forks} of ${clusters} clusters are forks`);
  for (const node of passives.nodes) {
    if (node.edges.length !== 1) continue;
    assert.ok(node.type === "notable" || node.type === "keystone", `${node.name} (${node.id}) is a ${node.type} dead end`);
  }
  for (const node of passives.nodes) {
    const blob = `${node.name} ${node.text || ""} ${node.drawback || ""} ${Object.keys(node.stats || {}).join(" ")}`;
    assert.equal(/experience|\bxp\b|xpbonus/i.test(blob), false, `${node.name} grants experience`);
  }
  for (const cluster of passives._layout.clusterNodes) {
    const members = cluster.ids.map((id) => byId.get(id)).filter(Boolean);
    const caps = members.filter((node) => node.type === "notable" || node.type === "keystone");
    assert.ok(caps.length >= 1, `${cluster.shape} has no notable or keystone`);
    const lead = caps.find((node) => node.type === "keystone") || caps[0];
    const theme = primaryTheme(lead);
    for (const cap of caps) assert.equal(primaryTheme(cap), theme, `${cap.name} does not match ${theme}`);
    const allowed = themeKeys(theme);
    for (const small of members.filter((node) => node.type === "small")) {
      assert.equal(primaryTheme(small), theme, `${small.name} is ${primaryTheme(small)} in a ${theme} cluster`);
      for (const key of Object.keys(small.stats || {})) {
        assert.ok(allowed.has(key), `${small.name} has ${key} outside ${theme}`);
      }
    }
  }
});

test("the passive tree does not use item rarity colors", () => {
  const src = readFileSync(path.join(root, "client/tree.js"), "utf8").toLowerCase();
  for (const hex of ["#ffb020", "#4aa3ff", "#ffffff", "#ffff00"]) {
    assert.equal(src.includes(hex), false, hex);
  }
  assert.equal(/(^|[^0-9a-f])#fff([^0-9a-f]|$)/.test(src), false);
  assert.equal(/(^|[^0-9a-f])#ff0([^0-9a-f]|$)/.test(src), false);
  assert.equal(/(^|[^0-9a-f])#ffff([^0-9a-f]|$)/.test(src), false);
});

test("the disk has no crossings, keeps its spacing, and fills every sector", () => {
  const { passives } = loadDefs(root);
  const nodes = passives.nodes;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let minD = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
      if (d < minD) minD = d;
    }
  }
  assert.ok(minD >= 40, `nodes sit ${minD} apart`);
  const clusterOf = new Map();
  passives._layout.clusterNodes.forEach((cluster, index) => {
    for (const id of cluster.ids) clusterOf.set(id, index);
  });
  let minBetween = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = clusterOf.get(nodes[i].id);
      const b = clusterOf.get(nodes[j].id);
      if (a == null || b == null || a === b) continue;
      minBetween = Math.min(minBetween, Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y));
    }
  }
  assert.ok(minBetween >= 84, `different clusters sit ${minBetween} apart`);
  const circles = passives._layout.clusterNodes.map((cluster) => {
    const pts = cluster.ids.map((id) => byId.get(id)).filter(Boolean);
    let cx = 0;
    let cy = 0;
    for (const point of pts) { cx += point.x; cy += point.y; }
    cx /= pts.length;
    cy /= pts.length;
    let radius = 0;
    for (const point of pts) radius = Math.max(radius, Math.hypot(point.x - cx, point.y - cy));
    return { cx, cy, radius };
  });
  let minGap = Infinity;
  for (let i = 0; i < circles.length; i++) {
    for (let j = i + 1; j < circles.length; j++) {
      const gap = Math.hypot(circles[i].cx - circles[j].cx, circles[i].cy - circles[j].cy) - circles[i].radius - circles[j].radius;
      minGap = Math.min(minGap, gap);
    }
  }
  assert.ok(minGap >= 24, `cluster circles sit ${minGap} apart`);
  const seenEdge = new Set();
  const edgeList = [];
  for (const node of nodes) {
    for (const otherId of node.edges) {
      const key = node.id < otherId ? `${node.id}|${otherId}` : `${otherId}|${node.id}`;
      if (seenEdge.has(key)) continue;
      seenEdge.add(key);
      edgeList.push([node, byId.get(otherId)]);
    }
  }
  const segmentDistance = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  let minClear = Infinity;
  for (const node of nodes) {
    const home = clusterOf.get(node.id);
    for (const [a, b] of edgeList) {
      if (!a || !b || a === node || b === node) continue;
      if (home != null && (clusterOf.get(a.id) === home || clusterOf.get(b.id) === home)) continue;
      minClear = Math.min(minClear, segmentDistance(node.x, node.y, a.x, a.y, b.x, b.y));
    }
  }
  assert.ok(minClear >= 60, `a node sits ${minClear} from a line it is not on`);
  const keystones = nodes.filter((node) => node.type === "keystone");
  let minKey = Infinity;
  for (let i = 0; i < keystones.length; i++) {
    for (let j = i + 1; j < keystones.length; j++) {
      minKey = Math.min(minKey, Math.hypot(keystones[i].x - keystones[j].x, keystones[i].y - keystones[j].y));
    }
  }
  assert.ok(minKey >= 120, `keystones sit ${minKey} apart`);

  for (const cluster of passives._layout.clusterNodes) {
    const pts = cluster.ids.map((id) => byId.get(id));
    let cx = 0;
    let cy = 0;
    for (const point of pts) {
      cx += point.x;
      cy += point.y;
    }
    cx /= pts.length;
    cy /= pts.length;
    let radius = 0;
    for (const point of pts) radius = Math.max(radius, Math.hypot(point.x - cx, point.y - cy));
    assert.ok(radius <= 120, `${cluster.shape} spans ${radius}`);
    assert.ok(pts.length >= 2 && pts.length <= 10, `${cluster.shape} has ${pts.length} nodes`);
  }

  const rMin = passives.medallion + 40;
  let rMax = 0;
  for (const node of nodes) rMax = Math.max(rMax, Math.hypot(node.x, node.y));
  const bands = 6;
  const sectors = 12;
  for (let band = 0; band < bands; band++) {
    const inner = rMin + ((rMax - rMin) * band) / bands;
    const outer = rMin + ((rMax - rMin) * (band + 1)) / bands;
    for (let sector = 0; sector < sectors; sector++) {
      const a0 = sector * 30;
      const a1 = (sector + 1) * 30;
      const hit = nodes.some((node) => {
        const radius = Math.hypot(node.x, node.y);
        if (radius < inner || radius >= outer) return false;
        let deg = (Math.atan2(node.x, -node.y) * 180) / Math.PI;
        if (deg < 0) deg += 360;
        return deg >= a0 && deg < a1;
      });
      assert.ok(hit, `empty cell band ${band} sector ${sector}`);
    }
  }

  const arcKey = new Map();
  for (const arc of passives.arcs || []) arcKey.set([arc.a, arc.b].sort().join("|"), arc);
  const seen = new Set();
  const pieces = [];
  for (const node of nodes) {
    for (const otherId of node.edges) {
      const key = node.id < otherId ? `${node.id}|${otherId}` : `${otherId}|${node.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const other = byId.get(otherId);
      const arc = arcKey.get(key);
      let pts;
      if (arc) {
        const a0 = Math.atan2(node.y - arc.cy, node.x - arc.cx);
        let sweep = Math.atan2(other.y - arc.cy, other.x - arc.cx) - a0;
        while (sweep > Math.PI) sweep -= Math.PI * 2;
        while (sweep < -Math.PI) sweep += Math.PI * 2;
        const steps = 8;
        pts = [];
        for (let step = 0; step <= steps; step++) {
          const t = a0 + sweep * (step / steps);
          pts.push([arc.cx + Math.cos(t) * arc.r, arc.cy + Math.sin(t) * arc.r]);
        }
      } else pts = [[node.x, node.y], [other.x, other.y]];
      for (let step = 1; step < pts.length; step++) {
        pieces.push({ a: node.id, b: otherId, x1: pts[step - 1][0], y1: pts[step - 1][1], x2: pts[step][0], y2: pts[step][1] });
      }
    }
  }
  const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  let crosses = 0;
  for (let i = 0; i < pieces.length; i++) {
    const left = pieces[i];
    const minX = Math.min(left.x1, left.x2);
    const maxX = Math.max(left.x1, left.x2);
    const minY = Math.min(left.y1, left.y2);
    const maxY = Math.max(left.y1, left.y2);
    for (let j = i + 1; j < pieces.length; j++) {
      const right = pieces[j];
      if (left.a === right.a || left.a === right.b || left.b === right.a || left.b === right.b) continue;
      if (maxX < Math.min(right.x1, right.x2) || minX > Math.max(right.x1, right.x2)) continue;
      if (maxY < Math.min(right.y1, right.y2) || minY > Math.max(right.y1, right.y2)) continue;
      const o1 = orient(left.x1, left.y1, left.x2, left.y2, right.x1, right.y1);
      const o2 = orient(left.x1, left.y1, left.x2, left.y2, right.x2, right.y2);
      const o3 = orient(right.x1, right.y1, right.x2, right.y2, left.x1, left.y1);
      const o4 = orient(right.x1, right.y1, right.x2, right.y2, left.x2, left.y2);
      if (o1 * o2 < 0 && o3 * o4 < 0) crosses += 1;
    }
  }
  assert.equal(crosses, 0);

  const pathing = nodes.filter((node) => node.travel).length;
  assert.ok(pathing / nodes.length < 0.25, `${pathing} of ${nodes.length} nodes are only paths`);

  const angleOf = (node) => {
    let deg = (Math.atan2(node.x, -node.y) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    return deg;
  };
  for (const arc of passives.arcs || []) {
    if (arc.heart) continue;
    assert.ok(arc.sweep <= 120, `an arc covers ${arc.sweep} degrees`);
  }
  const tangential = [];
  const seenArc = new Set();
  for (const node of nodes) {
    for (const otherId of node.edges) {
      const key = node.id < otherId ? `${node.id}|${otherId}` : `${otherId}|${node.id}`;
      if (seenArc.has(key)) continue;
      seenArc.add(key);
      const other = byId.get(otherId);
      const ra = Math.hypot(node.x, node.y);
      const rb = Math.hypot(other.x, other.y);
      if (Math.abs(ra - rb) > 24) continue;
      if ((ra + rb) / 2 < passives.medallion + 130) continue;
      const span = Math.abs(angleOf(node) - angleOf(other));
      const sweep = span > 180 ? 360 - span : span;
      if (sweep < 3 || sweep > 50) continue;
      tangential.push({ a: node.id, b: otherId, radius: (ra + rb) / 2, sweep });
    }
  }
  const used = new Set();
  for (const edge of tangential) {
    if (used.has(edge)) continue;
    const stack = [edge];
    used.add(edge);
    const intervals = [];
    while (stack.length) {
      const current = stack.pop();
      const left = byId.get(current.a);
      const right = byId.get(current.b);
      let start = angleOf(left);
      let end = angleOf(right);
      if (start > end) [start, end] = [end, start];
      if (end - start > 180) intervals.push([end, start + 360]);
      else intervals.push([start, end]);
      for (const next of tangential) {
        if (used.has(next)) continue;
        if (Math.abs(next.radius - current.radius) > 30) continue;
        if (next.a === current.a || next.a === current.b || next.b === current.a || next.b === current.b) {
          used.add(next);
          stack.push(next);
        }
      }
    }
    intervals.sort((a, b) => a[0] - b[0]);
    let cover = 0;
    let cursor = -1;
    for (const [start, end] of intervals) {
      const from = Math.max(start, cursor);
      if (end > from) cover += end - from;
      cursor = Math.max(cursor, end);
    }
    assert.ok(cover <= 120, `a ring of paths covers ${Math.round(cover)} degrees`);
  }

  const dists = passives.classes.map((cls) => distances(passives, cls.startNode));
  for (const dist of dists) assert.equal(dist.size, nodes.length);
  const costs = nodes.filter((node) => node.type === "keystone").map((node) => Math.min(...dists.map((dist) => dist.get(node.id))));
  assert.ok(Math.min(...costs) >= 20 && Math.max(...costs) <= 26, costs.join(","));
});

test("the server only accepts points that touch the tree and keep it connected", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  const start = defs.passives.classes.find((cls) => cls.id === "knight").startNode;
  const neighbor = defs.passives.nodes.find((node) => node.id === start).edges[0];
  assert.equal(world.allocate(player.id, neighbor).ok, false);
  assert.equal(world.chooseClass(player.id, "knight").ok, true);
  assert.equal(player.passives[0], start);
  assert.equal(world.allocate(player.id, "immovable_oath").ok, false);
  world.debug.setLevel(player.id, 5);
  const branch = pathFrom(defs.passives, start, 4);
  assert.ok(branch);
  for (const id of branch) assert.equal(world.allocate(player.id, id).ok, true, id);
  assert.equal(world.allocate(player.id, branch[0]).ok, false);
  const owned = [start, ...branch];
  const leaf = branch[branch.length - 1];
  const parent = branch[branch.length - 2];
  assert.equal(tryRefund(defs.passives, owned, "knight", parent).ok, false);
  assert.equal(tryRefund(defs.passives, owned, "knight", leaf).ok, true);

  const bram = world.debug.map.npcs[0];
  world.debug.place(player.id, bram.x + 400, bram.y + 400);
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: leaf }).ok, false);
  world.debug.place(player.id, bram.x, bram.y);
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: parent }).ok, false);
  assert.ok(player.passives.includes(leaf));
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: leaf }).ok, true);
  assert.equal(player.passives.includes(leaf), false);
});

test("weapon nodes turn off when you swap weapons, and life nodes stay on", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const knight = world.addPlayer("Ada");
  const reaver = world.addPlayer("Ben");
  world.chooseClass(knight.id, "knight");
  world.chooseClass(reaver.id, "reaver");
  world.debug.equipItem(knight.id, "rusty_sword");
  world.debug.equipItem(reaver.id, "rusty_sword");
  assert.ok(world.debug.steadyDamage(knight.id) > world.debug.steadyDamage(reaver.id));
  assert.equal(knight.maxHp, 140);

  world.debug.setLevel(knight.id, 20);
  const beforeSword = world.debug.steadyDamage(knight.id);
  world.debug.equipItem(knight.id, "hunters_bow");
  const beforeBow = world.debug.steadyDamage(knight.id);
  world.debug.equipItem(knight.id, "rusty_sword");
  const swordPath = nearest(defs.passives, "start_knight", (node) => {
    const styles = node.weaponStyle == null ? [] : [].concat(node.weaponStyle);
    return styles.includes("sword") && node.stats?.damage > 0;
  });
  const lifePath = nearest(defs.passives, "start_knight", (node) => !node.weaponStyle && node.stats?.maxLife > 0);
  assert.ok(swordPath?.length);
  assert.ok(lifePath?.length);
  const lifeBefore = knight.maxHp;
  for (const id of new Set([...swordPath, ...lifePath])) assert.equal(world.allocate(knight.id, id).ok, true, id);
  world.debug.equipItem(knight.id, "rusty_sword");
  assert.ok(world.debug.steadyDamage(knight.id) > beforeSword);
  assert.ok(knight.maxHp > lifeBefore);
  const lifeWithSword = knight.maxHp;
  world.debug.equipItem(knight.id, "hunters_bow");
  assert.equal(world.debug.steadyDamage(knight.id), beforeBow);
  assert.equal(knight.maxHp, lifeWithSword);
});

test("respec is free through level 10 and spends the right tokens after that", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const bram = world.debug.map.npcs[0];
  world.debug.place(player.id, bram.x, bram.y);
  const neighbor = defs.passives.nodes.find((node) => node.id === "start_knight").edges[0];

  world.debug.setLevel(player.id, 8);
  assert.equal(world.allocate(player.id, neighbor).ok, true);
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: neighbor }).ok, true);
  assert.equal(world.respec(player.id, { mode: "class", classId: "mage" }).ok, true);
  assert.equal(player.classId, "mage");
  assert.deepEqual(player.passives, ["start_mage"]);

  world.debug.setLevel(player.id, 15);
  const mageNeighbor = defs.passives.nodes.find((node) => node.id === "start_mage").edges[0];
  assert.equal(world.allocate(player.id, mageNeighbor).ok, true);
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: mageNeighbor }).ok, false);
  assert.ok(player.passives.includes(mageNeighbor));
  world.debug.give(player.id, "bandit_token", 1);
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: mageNeighbor }).ok, true);
  assert.equal(player.inventory.some((slot) => slot.itemId === "bandit_token"), false);

  world.debug.setLevel(player.id, 25);
  assert.equal(world.allocate(player.id, mageNeighbor).ok, true);
  assert.equal(world.respec(player.id, { mode: "reset" }).ok, false);
  world.debug.give(player.id, "warden_crest", 3);
  assert.equal(world.respec(player.id, { mode: "reset" }).ok, true);
  assert.deepEqual(player.passives, ["start_mage"]);
  assert.equal(player.inventory.some((slot) => slot.itemId === "warden_crest"), false);

  assert.equal(world.respec(player.id, { mode: "class", classId: "ranger" }).ok, false);
  world.debug.give(player.id, "warden_crest", 3);
  assert.equal(world.respec(player.id, { mode: "class", classId: "ranger" }).ok, false);
  world.debug.give(player.id, "ancient_coin", 1);
  assert.equal(world.respec(player.id, { mode: "class", classId: "ranger" }).ok, true);
  assert.equal(player.classId, "ranger");
  assert.deepEqual(player.passives, ["start_ranger"]);
  assert.equal(player.inventory.some((slot) => slot.itemId === "ancient_coin"), false);
});

test("level 100 keeps the old early curve, then grows more slowly", () => {
  assert.equal(xpToNext(1), 90);
  assert.equal(xpToNext(40), 90 + 39 * 30);
  assert.equal(maxHpFor(1), 100);
  assert.equal(maxHpFor(40), 100 + 39 * 12);
  assert.equal(levelDamageMult(1), 1);
  assert.equal(levelDamageMult(40), 1 + 39 * 0.06);
  assert.equal(maxHpFor(100), 568 + 60 * 6);
  assert.equal(levelDamageMult(100), 1 + 39 * 0.06 + 60 * 0.02);
  assert.ok(xpToNext(100) < 90 + 99 * 30);
  assert.ok(maxHpFor(100) < 100 + 99 * 12);
  assert.ok(levelDamageMult(100) < 1 + 99 * 0.06);

  const { passives } = loadDefs(root);
  assert.equal(respecCost(passives, 100, "reset").costs[0].qty, 10);
  assert.equal(respecCost(passives, 100, "class").costs[1].qty, 1);
  assert.equal(respecCost(passives, 10, "reset").free, true);

  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  world.debug.setLevel(player.id, 150);
  assert.equal(player.level, 100);
  assert.equal(world.snapshotFor(player.id).you.points, 99);
  const warden = world.debug.enemies().find((enemy) => enemy.kind === "crypt_warden");
  world.debug.hurtEnemy(warden.id, 99999, player.id);
  assert.equal(player.level, 100);

  const newbie = world.addPlayer("Ned");
  world.chooseClass(newbie.id, "knight");
  const neighbor = passives.nodes.find((node) => node.id === "start_knight").edges[0];
  assert.equal(world.allocate(newbie.id, neighbor).ok, false);
  newbie.bonusPoints = 1;
  assert.equal(world.allocate(newbie.id, neighbor).ok, true);
  assert.equal(world.snapshotFor(newbie.id).you.points, 1);
  assert.equal(world.snapshotFor(newbie.id).you.bonusPoints, 1);
});

test("an in-memory account saves and loads a character", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Ada_1", "secret12", "Ada");
  assert.equal(created.ok, true);
  assert.equal(created.character.bonusPoints, 0);
  assert.equal((await accounts.register("ada_1", "otherpass", "Other")).ok, false);
  assert.equal((await accounts.login("ada_1", "wrong-password")).ok, false);
  await accounts.save({
    accountId: created.accountId,
    name: "Ada",
    level: 6,
    xp: 4,
    classId: "mage",
    passives: ["start_mage", "s_3_0"],
    inventory: [{ uid: "staff1", itemId: "ash_staff", qty: 1 }, { uid: "tok1", itemId: "bandit_token", qty: 2 }],
    weaponId: "ash_staff",
    equippedUid: "staff1",
    gotKit: true,
    bonusPoints: 4,
  });
  const loaded = await accounts.login("Ada_1", "secret12");
  assert.equal(loaded.ok, true);
  assert.equal(loaded.character.bonusPoints, 4);
  assert.equal(loaded.character.level, 6);
  assert.equal(loaded.character.xp, 4);
  assert.equal(loaded.character.classId, "mage");
  assert.deepEqual(loaded.character.passives, ["start_mage", "s_3_0"]);
  assert.equal(loaded.character.inventory[1].qty, 2);

  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ignored", { ...loaded.character, accountId: loaded.accountId });
  assert.equal(player.name, "Ada");
  assert.equal(player.level, 6);
  assert.equal(player.classId, "mage");
  assert.equal(player.weaponId, "ash_staff");
  assert.equal(player.equippedUid, "staff1");
  assert.equal(player.bonusPoints, 4);
  assert.equal(world.snapshotFor(player.id).you.points, 5 + 4);
  assert.ok(player.inventory.some((slot) => slot.itemId === "bandit_token" && slot.qty === 2));
  const saved = world.exportCharacter(player.id);
  assert.equal(saved.accountId, loaded.accountId);
  assert.equal(saved.classId, "mage");
  assert.equal(saved.bonusPoints, 4);
  assert.ok(saved.passives.includes("start_mage"));
});

function takePath(world, name, passives, targetId) {
  let best = passives.classes[0];
  let bestD = Infinity;
  for (const cls of passives.classes) {
    const dist = distances(passives, cls.startNode).get(targetId);
    if (dist < bestD) {
      bestD = dist;
      best = cls;
    }
  }
  const player = world.addPlayer(name);
  world.chooseClass(player.id, best.id);
  world.debug.setLevel(player.id, 100);
  const path = nearest(passives, best.startNode, (node) => node.id === targetId);
  assert.ok(path, targetId);
  assert.ok(path.length <= 99, `${targetId} is ${path.length} points away`);
  for (const id of path) assert.equal(world.allocate(player.id, id).ok, true, id);
  return player;
}

test("a saved tree from the old ring is refunded", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada", {
    accountId: 7,
    classId: "knight",
    level: 12,
    xp: 0,
    passives: ["start_knight", "s_3_4", "shield_wall"],
    inventory: [],
    bonusPoints: 0,
  });
  assert.deepEqual(player.passives, ["start_knight"]);
  assert.ok(world.consumeEvents().some((event) => event.text && event.text.includes("refunded")));
});

test("new keystones change a fight in a simple way", () => {
  const defs = loadDefs(root);
  const passives = defs.passives;
  const world = createWorld(defs);
  const player = takePath(world, "Ada", passives, "vengeance_oath");
  for (const enemy of world.debug.enemies()) {
    enemy.dead = true;
    enemy.respawnIn = 9999;
  }
  const rat = world.debug.enemies().find((enemy) => enemy.kind === "grave_rat");
  rat.dead = false;
  rat.hp = rat.maxHp;
  rat.respawnIn = 0;
  rat.attackCd = 0;
  joinEnemy(world, player.id, rat, -24);
  world.handleInput(player.id, { attack: false, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  for (let i = 0; i < 40 && player.hp === player.maxHp; i++) world.step(0.05);
  assert.ok(player.hp < player.maxHp, "the rat should land a hit");
  assert.ok(rat.hp < rat.maxHp, "vengeance oath should hurt the rat back");

  const slayer = takePath(world, "Cara", passives, "executioner_s_vow");
  world.debug.equipItem(slayer.id, "rusty_sword");
  const bandit = world.debug.enemies().find((enemy) => enemy.kind === "bandit");
  bandit.dead = false;
  bandit.maxHp = 10000;
  bandit.hp = 1800;
  bandit.respawnIn = 0;
  bandit.attackCd = 50;
  joinEnemy(world, slayer.id, bandit, -28);
  world.debug.resetCombat(slayer.id);
  const aim = Math.atan2(bandit.y - slayer.y, bandit.x - slayer.x);
  world.handleInput(slayer.id, { attack: true, aim, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  for (let i = 0; i < 8 && !bandit.dead; i++) world.step(0.05);
  assert.equal(bandit.dead, true);
});

test("removed keystones refund only those points", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada", {
    accountId: 9,
    classId: "knight",
    level: 20,
    xp: 0,
    passives: ["start_knight", defs.passives.nodes.find((node) => node.id === "start_knight").edges[0], "lich_form", "berserker_s_oath", "rain_of_arrows", "legion"],
    inventory: [],
    bonusPoints: 0,
  });
  assert.equal(player.passives.includes("lich_form"), false);
  assert.equal(player.passives.includes("berserker_s_oath"), false);
  assert.equal(player.passives.includes("start_knight"), true);
  assert.ok(player.passives.length >= 2);
  assert.ok(world.consumeEvents().some((event) => event.text && event.text.includes("were refunded")));
});

test("Deathless Pact delays damage and Momentum builds while you hit", () => {
  const defs = loadDefs(root);
  const passives = defs.passives;
  const world = createWorld(defs);
  const tank = takePath(world, "Ada", passives, "deathless_pact");
  const rat = world.debug.enemies().find((enemy) => enemy.kind === "grave_rat");
  for (const enemy of world.debug.enemies()) {
    enemy.dead = true;
    enemy.respawnIn = 9999;
  }
  world.debug.place(tank.id, rat.x, rat.y);
  tank.hp = tank.maxHp;
  const full = tank.hp;
  world.debug.hurtPlayer(tank.id, 80);
  assert.equal(tank.hp, full);
  tank.hp = full * 0.4;
  tank.regenBlock = 0;
  const mid = tank.hp;
  for (let i = 0; i < 20; i++) world.step(0.05);
  assert.ok(tank.hp < mid, "the delayed hit should tick down");
  assert.ok(tank.hp > mid - 70, "the hit should not all land in the first second");

  const fighter = takePath(world, "Ben", passives, "momentum");
  world.debug.equipItem(fighter.id, "rusty_sword");
  const bandit = world.debug.enemies().find((enemy) => enemy.kind === "bandit");
  bandit.dead = false;
  bandit.maxHp = 100000;
  bandit.hp = bandit.maxHp;
  bandit.attackCd = 50;
  bandit.speed = 0;
  bandit.respawnIn = 0;
  joinEnemy(world, fighter.id, bandit, -28);
  world.debug.resetCombat(fighter.id);
  const aim = Math.atan2(bandit.y - fighter.y, bandit.x - fighter.x);
  const plain = world.debug.steadyDamage(fighter.id);
  world.handleInput(fighter.id, { attack: true, aim, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  for (let i = 0; i < 30; i++) world.step(0.05);
  assert.ok(fighter.momentum >= 0.05, `momentum ${fighter.momentum}`);
  const shown = world.snapshotFor(fighter.id).you;
  assert.equal(shown.momentumOn, 1);
  assert.ok(shown.momentum >= 0.05, `shown momentum ${shown.momentum}`);
  assert.ok(world.debug.steadyDamage(fighter.id) > plain);
  world.handleInput(fighter.id, { attack: false, aim, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  for (let i = 0; i < 50; i++) world.step(0.05);
  assert.equal(world.debug.steadyDamage(fighter.id), plain);
});

function zoneOf(world, enemy) {
  for (const summary of world.debug.zones()) {
    if (world.debug.zone(summary.id).enemies().some((row) => row.id === enemy.id)) return summary.id;
  }
  throw new Error(`No zone holds ${enemy.kind}.`);
}

function joinEnemy(world, playerId, enemy, dx = 0) {
  world.debug.enter(playerId, zoneOf(world, enemy), enemy.x + dx, enemy.y);
}

function wildRat(world) {
  const rat = world.debug.enemies().find((enemy) => enemy.kind === "grave_rat");
  for (const enemy of world.debug.enemies()) {
    enemy.dead = true;
    enemy.respawnIn = 9999;
  }
  rat.dead = false;
  rat.hp = rat.maxHp;
  rat.respawnIn = 0;
  return rat;
}

test("Mark of Doom, Soul Harvest, Death's Echo, and Pain Conduit", () => {
  const defs = loadDefs(root);
  const passives = defs.passives;
  for (const id of ["mark_of_doom", "soul_harvest", "death_s_echo", "pain_conduit"]) {
    const node = passives.nodes.find((entry) => entry.id === id);
    assert.equal(node.type, "keystone");
    assert.equal(node.weaponStyle, undefined);
  }

  const world = createWorld(defs);
  const marker = takePath(world, "Ada", passives, "mark_of_doom");
  const rat = wildRat(world);
  const bandit = world.debug.enemies().find((enemy) => enemy.kind === "bandit");
  bandit.dead = false;
  bandit.maxHp = 100000;
  bandit.hp = 80000;
  bandit.respawnIn = 0;
  world.debug.place(marker.id, rat.x, rat.y);
  world.debug.hurtEnemy(bandit.id, 100, marker.id);
  const first = 80000 - bandit.hp;
  const afterFirst = bandit.hp;
  world.debug.hurtEnemy(bandit.id, 100, marker.id);
  const second = afterFirst - bandit.hp;
  assert.ok(first > second * 2, `first hit ${first} should be much larger than the next ${second}`);

  const reaper = takePath(world, "Ben", passives, "soul_harvest");
  world.debug.place(reaper.id, rat.x, rat.y);
  const beforeSouls = world.debug.steadyDamage(reaper.id);
  rat.hp = 1;
  world.debug.hurtEnemy(rat.id, 50, reaper.id);
  assert.equal(rat.dead, true);
  assert.equal(reaper.souls, 1);
  const shown = world.snapshotFor(reaper.id).you;
  assert.equal(shown.souls, 1);
  assert.equal(shown.soulsMax, 10);
  assert.ok(world.debug.steadyDamage(reaper.id) > beforeSouls);
  world.debug.hurtPlayer(reaper.id, reaper.maxHp);
  assert.equal(reaper.souls, 0);

  const bomber = takePath(world, "Cara", passives, "death_s_echo");
  const rats = world.debug.enemies().filter((enemy) => enemy.kind === "grave_rat");
  const victim = rats[0];
  const neighbor = rats[1];
  neighbor.dead = false;
  neighbor.x = victim.x + 28;
  neighbor.y = victim.y;
  neighbor.hp = neighbor.maxHp;
  neighbor.respawnIn = 0;
  victim.dead = false;
  victim.hp = 1;
  victim.respawnIn = 0;
  world.debug.place(bomber.id, victim.x, victim.y);
  world.debug.hurtEnemy(victim.id, 50, bomber.id);
  assert.equal(victim.dead, true);
  assert.ok(neighbor.hp < neighbor.maxHp, "the corpse should hurt a nearby enemy");

  const conduit = takePath(world, "Dora", passives, "pain_conduit");
  world.debug.place(conduit.id, rat.x + 40, rat.y);
  const fodder = world.debug.enemies().find((enemy) => enemy.kind === "bandit" && enemy !== bandit) || bandit;
  fodder.dead = false;
  fodder.maxHp = 100000;
  fodder.hp = 80000;
  fodder.respawnIn = 0;
  world.debug.hurtPlayer(conduit.id, 100);
  const stored = conduit.painStored;
  assert.ok(stored > 0 && stored <= conduit.maxHp, `stored ${stored}`);
  world.debug.hurtEnemy(fodder.id, 40, conduit.id);
  const charged = 80000 - fodder.hp;
  assert.equal(conduit.painStored, 0);
  const left = fodder.hp;
  world.debug.hurtEnemy(fodder.id, 40, conduit.id);
  const plain = left - fodder.hp;
  assert.ok(charged > plain, `stored hit ${charged} should beat the next hit ${plain}`);
});

test("the knight class is shown to players as Warrior", () => {
  const defs = loadDefs(root);
  const passives = defs.passives;
  const knight = passives.classes.find((cls) => cls.id === "knight");
  assert.equal(knight.id, "knight");
  assert.equal(knight.name, "Warrior");
  assert.equal(knight.startNode, "start_knight");
  const start = passives.nodes.find((node) => node.id === "start_knight");
  assert.equal(start.name, "Warrior start");
  const discipline = passives.nodes.find((node) => node.id === "knight_s_discipline");
  assert.equal(discipline.name, "Warrior's Discipline");
  const facing = [
    ...passives.classes.flatMap((cls) => [cls.name, cls.blurb, cls.gift, cls.weapon, cls.description, cls.playStyle]),
    ...passives.nodes
      .filter((node) => node.type === "start" || node.type === "notable" || node.type === "keystone")
      .flatMap((node) => [node.name, node.text, node.drawback]),
  ];
  for (const line of facing) {
    assert.equal(/\bKnight\b/.test(line || ""), false, line);
  }
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  assert.equal(world.chooseClass(player.id, "knight").ok, true);
  const you = world.snapshotFor(player.id).you;
  assert.equal(you.classId, "knight");
  assert.equal(you.className, "Warrior");
  const said = world.consumeEvents().map((event) => event.text || "").join(" ");
  assert.match(said, /path of the Warrior/);
  assert.equal(/\bKnight\b/.test(said), false);
});

test("notable and keystone names are unique, and small wheel nodes may share a name", () => {
  const { passives } = loadDefs(root);
  const named = new Map();
  for (const node of passives.nodes) {
    if (node.type === "small") continue;
    const previous = named.get(node.name);
    assert.equal(previous, undefined, `${node.name} is used by ${previous} and ${node.id}`);
    named.set(node.name, node.id);
  }
  assert.equal(passives.nodes.filter((node) => node.name === "Hunter's Focus" && node.type === "keystone").length, 1);
  assert.equal(passives.nodes.filter((node) => node.name === "Soul Harvest" && node.type === "keystone").length, 1);
  assert.equal(passives.nodes.some((node) => node.name === "Lethal Draw" && node.type === "notable"), true);
  assert.equal(passives.nodes.some((node) => node.name === "Reaper's Toll" && node.type === "notable"), true);
});

test("keystone and notable descriptions state a number when the stats have one", () => {
  const { passives } = loadDefs(root);
  for (const node of passives.nodes) {
    if (node.type !== "keystone" && node.type !== "notable") continue;
    const numeric = Object.values(node.stats || {}).some((value) => typeof value === "number");
    if (!numeric) continue;
    const blob = `${node.text || ""} ${node.drawback || ""}`;
    assert.match(blob, /\d/, `${node.name} has a numeric stat but the description has no number`);
  }
  const soul = passives.nodes.find((node) => node.id === "soul_harvest");
  const told = `${soul.text} ${soul.drawback}`;
  assert.match(told, /max 10/);
  assert.match(told, /4%/);
  assert.match(told, /2%/);
  assert.match(told, /20%/);
  const wolf = passives.nodes.find((node) => node.id === "lone_wolf");
  assert.match(`${wolf.text} ${wolf.drawback}`, /400 units/);
});
