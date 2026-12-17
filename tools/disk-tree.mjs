// Planar disk layout for the passive tree. Rings are circular arcs, spokes are
// straight radii, and every cluster sits inside one annular cell so edges meet
// only at shared nodes.

const MIN = 42;
const MEDALLION = 320;
const START_R = 400;
const SPOKE_0 = 470;
const SPOKE_STEP = 50;
const SPOKE_N = 22;

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

const xy = (deg, r) => {
  const a = (deg * Math.PI) / 180;
  return [Math.sin(a) * r, -Math.cos(a) * r];
};

const norm = (deg) => {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
};

const angDiff = (a, b) => {
  let d = Math.abs(norm(a) - norm(b));
  if (d > 180) d = 360 - d;
  return d;
};

const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

function motifCatalog() {
  const G = 44;
  return {
    stub: {
      pts: [[0, 0], [G, 0]],
      edges: [[0, 1]],
      root: 0,
      socket: 1,
    },
    line: {
      pts: [[0, 0], [G, 0], [G * 2, 0]],
      edges: [[0, 1], [1, 2]],
      root: 0,
      socket: 2,
    },
    triangle: {
      pts: [[0, 0], [G, 26], [G, -26], [G + 40, 0]],
      edges: [[0, 1], [0, 2], [1, 2], [1, 3]],
      root: 0,
      socket: 3,
    },
    diamond: {
      pts: [[0, 0], [40, 28], [40, -28], [80, 0]],
      edges: [[0, 1], [0, 2], [1, 2], [1, 3]],
      root: 0,
      socket: 3,
    },
    ring: {
      pts: [0, 1, 2, 3, 4].map((i) => {
        const a = Math.PI + (i / 5) * Math.PI * 2;
        return [36 + Math.cos(a) * 36, Math.sin(a) * 36];
      }),
      edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
      root: 0,
      socket: 4,
    },
    fork: {
      pts: [[0, 0], [G, 0], [G + 36, 30], [G + 36, -30]],
      edges: [[0, 1], [1, 2], [1, 3]],
      root: 0,
      socket: 2,
    },
    spiral: {
      pts: [[0, 0], [44, 16], [76, -14], [92, 26]],
      edges: [[0, 1], [1, 2], [2, 3]],
      root: 0,
      socket: 3,
    },
    lightning: {
      pts: [[0, 0], [42, 28], [84, -24]],
      edges: [[0, 1], [1, 2]],
      root: 0,
      socket: 2,
    },
    sword: {
      pts: [[0, 0], [44, 0], [44, 44], [44, -44], [88, 0]],
      edges: [[0, 1], [1, 2], [1, 3], [1, 4]],
      root: 0,
      socket: 4,
    },
    bow: {
      pts: [[0, -46], [48, 0], [0, 46], [0, 0], [92, 0]],
      edges: [[0, 1], [1, 2], [0, 3], [3, 2], [1, 4]],
      root: 3,
      socket: 4,
    },
    staff: {
      pts: [[0, 0], [46, 0], [92, 0], [92, 44]],
      edges: [[0, 1], [1, 2], [2, 3]],
      root: 0,
      socket: 3,
    },
    scythe: {
      pts: [[0, 0], [46, 0], [90, 0], [74, 46]],
      edges: [[0, 1], [1, 2], [2, 3]],
      root: 0,
      socket: 3,
    },
    twins: {
      pts: [[0, 0], [34, 34], [68, 68], [34, -34], [-34, 34]],
      edges: [[0, 1], [1, 2], [0, 3], [0, 4]],
      root: 0,
      socket: 2,
    },
    skull: {
      pts: [0, 1, 2, 3, 4, 5].map((i) => {
        const a = Math.PI + (i / 6) * Math.PI * 2;
        return [44 + Math.cos(a) * 44, Math.sin(a) * 44];
      }),
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]],
      root: 0,
      socket: 5,
    },
  };
}

const MIX = {
  knight: ["sword", "spiral", "line", "diamond", "fork", "triangle", "ring"],
  duelist: ["twins", "sword", "lightning", "fork", "line", "triangle"],
  reaver: ["twins", "scythe", "lightning", "spiral", "fork", "line"],
  skirmisher: ["lightning", "spiral", "fork", "line", "triangle", "diamond"],
  ranger: ["bow", "lightning", "spiral", "line", "triangle", "fork"],
  spellbow: ["bow", "spiral", "lightning", "ring", "line", "diamond"],
  mage: ["staff", "spiral", "ring", "diamond", "line", "triangle"],
  occultist: ["skull", "scythe", "spiral", "ring", "fork", "line"],
  necromancer: ["skull", "scythe", "spiral", "ring", "lightning", "line"],
  graveguard: ["scythe", "sword", "skull", "line", "diamond", "fork"],
  heart: ["ring", "spiral", "diamond", "triangle", "line"],
};

function buildDisk(REGIONS, HEART) {
  const nodes = [];
  const arcs = [];
  const clusters = [];
  const shapes = {};
  const usedIds = new Set();
  let seq = 0;

  const slugId = (name) => {
    let id = slug(name);
    if (id === "warrior_s_discipline") id = "knight_s_discipline";
    if (!usedIds.has(id)) return id;
    if (!usedIds.has(`${id}_key`)) return `${id}_key`;
    let n = 2;
    while (usedIds.has(`${id}_${n}`)) n += 1;
    return `${id}_${n}`;
  };

  const addNode = (data) => {
    const node = {
      idx: nodes.length,
      id: data.id,
      type: data.type,
      name: data.name,
      text: data.text || "",
      drawback: data.drawback || "",
      stats: data.stats || {},
      weaponStyle: data.weaponStyle,
      zone: data.zone ?? 0,
      x: Math.round(data.x * 10) / 10,
      y: Math.round(data.y * 10) / 10,
      adj: [],
      wheel: -1,
      shape: data.shape || "",
      angle: data.angle,
      radius: data.radius,
    };
    usedIds.add(node.id);
    nodes.push(node);
    return node.idx;
  };

  const link = (i, j) => {
    if (i === j || i == null || j == null) return;
    if (!nodes[i].adj.includes(j)) nodes[i].adj.push(j);
    if (!nodes[j].adj.includes(i)) nodes[j].adj.push(i);
  };

  const linkArc = (i, j, r) => {
    link(i, j);
    arcs.push({ a: nodes[i].id, b: nodes[j].id, cx: 0, cy: 0, r });
  };

  const homes = REGIONS.filter((region) => region.home);
  const regionAt = (deg) => {
    let best = REGIONS[0];
    let bestD = 999;
    for (const region of REGIONS) {
      const d = angDiff(deg, region.angle);
      if (d < bestD) {
        bestD = d;
        best = region;
      }
    }
    return best;
  };

  const startIdx = {};
  for (const region of homes) {
    const [x, y] = xy(region.angle, START_R);
    startIdx[region.id] = addNode({
      id: `start_${region.id}`,
      type: "start",
      name: `${region.cls || region.name} start`,
      text: `Start for the ${region.cls || region.name}.`,
      x,
      y,
      zone: REGIONS.indexOf(region),
      shape: "start",
      angle: region.angle,
      radius: START_R,
    });
  }
  const startOrder = homes.slice().sort((a, b) => a.angle - b.angle);
  for (let i = 0; i < startOrder.length; i++) {
    linkArc(startIdx[startOrder[i].id], startIdx[startOrder[(i + 1) % startOrder.length].id], START_R);
  }

  const radii = Array.from({ length: SPOKE_N }, (_, i) => SPOKE_0 + i * SPOKE_STEP);
  const ringSlots = [0, 3, 6, 9, 12, 15, 18, 21];
  const ringCounts = [20, 20, 20, 30, 30, 40, 40, 40];
  const spokeAngles = Array.from({ length: 10 }, (_, i) => i * 36);
  const at = new Map();

  const ensureNode = (deg, r, shape) => {
    const k = `${norm(deg).toFixed(4)}@${r}`;
    if (at.has(k)) return at.get(k);
    const region = regionAt(deg);
    const theme = region.themes[seq % region.themes.length];
    seq += 1;
    const [x, y] = xy(deg, r);
    const idx = addNode({
      id: `sk_${Math.round(norm(deg))}_${r}`,
      type: "small",
      name: theme.n,
      text: theme.t,
      stats: theme.s,
      weaponStyle: theme.w,
      x,
      y,
      zone: Math.max(0, REGIONS.indexOf(region)),
      shape,
      angle: norm(deg),
      radius: r,
    });
    at.set(k, idx);
    return idx;
  };

  for (const deg of spokeAngles) {
    let prev = null;
    const home = homes.find((entry) => angDiff(entry.angle, deg) < 0.01);
    if (home) prev = startIdx[home.id];
    for (const r of radii) {
      const idx = ensureNode(deg, r, "spoke");
      if (prev !== null) link(prev, idx);
      prev = idx;
    }
  }

  const rings = [];
  ringSlots.forEach((slot, i) => {
    const r = radii[slot];
    const n = ringCounts[i];
    const list = [];
    for (let k = 0; k < n; k++) list.push(ensureNode((k * 360) / n, r, "ring"));
    for (let k = 0; k < n; k++) linkArc(list[k], list[(k + 1) % n], r);
    rings.push({ r, list, n });
  });

  const cells = [];
  for (let b = 0; b < rings.length - 1; b++) {
    const inner = rings[b];
    const outer = rings[b + 1];
    const n = Math.max(inner.n, outer.n);
    const step = 360 / n;
    for (let k = 0; k < n; k++) {
      const a0 = k * step;
      const a1 = (k + 1) * step;
      const mid = norm(a0 + step / 2);
      let anchor = inner.list[0];
      let best = 999;
      for (const idx of inner.list) {
        const d = angDiff(nodes[idx].angle, mid);
        if (d < best) {
          best = d;
          anchor = idx;
        }
      }
      cells.push({
        id: cells.length,
        a0,
        a1,
        mid,
        r0: inner.r,
        r1: outer.r,
        band: b,
        innermost: b === 0,
        outermost: b === rings.length - 2,
        anchor,
        region: regionAt(mid),
      });
    }
  }

  const pool = (list) => list.map((data) => ({ data }));
  const heartNotes = pool(HEART.notables);
  const heartKeys = pool(HEART.keystones);
  const regionNotes = new Map(REGIONS.map((region) => [region.id, pool(region.notables)]));
  const regionKeys = new Map(REGIONS.map((region) => [region.id, pool(region.keystones)]));

  const take = (list) => (list.length ? list.shift() : null);

  const catalog = motifCatalog();
  const cursor = {};
  const nextShape = (regionId, preferShort) => {
    const pal = MIX[regionId] || MIX.heart;
    if (preferShort) return "line";
    const i = cursor[regionId] || 0;
    cursor[regionId] = i + 1;
    return pal[i % pal.length];
  };

  const worldOf = (rootX, rootY, deg, lx, ly) => {
    const a = (deg * Math.PI) / 180;
    const ux = Math.sin(a);
    const uy = -Math.cos(a);
    const vx = Math.cos(a);
    const vy = Math.sin(a);
    return [rootX + ux * lx + vx * ly, rootY + uy * lx + vy * ly];
  };

  const polarOf = (x, y) => {
    const r = Math.hypot(x, y);
    let deg = (Math.atan2(x, -y) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    return { r, deg };
  };

  const inside = (x, y, cell) => {
    const p = polarOf(x, y);
    const pad = 14;
    if (p.r < cell.r0 + pad || p.r > cell.r1 - pad) return false;
    const span = cell.a1 - cell.a0;
    let rel = norm(p.deg - cell.a0);
    if (rel > 180) rel -= 360;
    const angPad = (pad / Math.max(cell.r0, 1)) * (180 / Math.PI);
    return rel > angPad && rel < span - angPad;
  };

  const clearOf = (x, y, extra = []) => {
    if (Math.hypot(x, y) < MEDALLION + MIN) return false;
    for (const node of nodes) if (dist(x, y, node.x, node.y) < MIN - 0.05) return false;
    for (const [px, py] of extra) if (dist(x, y, px, py) < MIN - 0.05) return false;
    return true;
  };

  const placeCluster = (cell, tip, shapeName) => {
    const region = tip ? (cell.forceRegion || cell.region) : cell.region;
    const shape = catalog[shapeName] ? shapeName : "line";
    const spec = catalog[shape];
    let rootR = cell.r0 + 42;
    const origin = spec.pts[spec.root];
    let placed = null;
    for (let grow = 0; grow < 4 && !placed; grow++) {
      const [rx, ry] = xy(cell.mid, rootR);
      const pts = spec.pts.map(([lx, ly]) => worldOf(rx, ry, cell.mid, lx - origin[0], ly - origin[1]));
      const ok = pts.every(([x, y], i) => (i === spec.root || inside(x, y, cell)) && clearOf(x, y, pts.filter((_, j) => j < i)));
      if (ok) placed = pts;
      else rootR += 8;
    }
    if (!placed) {
      const fallback = catalog.line;
      const origin = fallback.pts[fallback.root];
      const [rx, ry] = xy(cell.mid, cell.r0 + 42);
      const pts = fallback.pts.map(([lx, ly]) => worldOf(rx, ry, cell.mid, lx - origin[0], ly - origin[1]));
      if (!pts.every(([x, y], i) => clearOf(x, y, pts.filter((_, j) => j < i)) && (i === 0 || inside(x, y, cell)))) return false;
      return commit(cell, tip, "line", fallback, pts, region);
    }
    return commit(cell, tip, shape, spec, placed, region);
  };

  const commit = (cell, tip, shape, spec, pts, region) => {
    const themeOf = (i) => region.themes[(seq + i) % region.themes.length];
    const ids = [];
    pts.forEach(([x, y], i) => {
      const theme = themeOf(i);
      seq += 1;
      ids.push(addNode({
        id: `cl_${cell.id}_${i}`,
        type: "small",
        name: theme.n,
        text: theme.t,
        stats: theme.s,
        weaponStyle: theme.w,
        x,
        y,
        zone: Math.max(0, REGIONS.indexOf(region)),
        shape,
      }));
    });
    for (const [u, v] of spec.edges) link(ids[u], ids[v]);
    link(cell.anchor, ids[spec.root]);
    if (tip) {
      const sock = ids[spec.socket];
      if (nodes[sock].adj.length !== 1) return false;
      const id = slugId(tip.data.n);
      usedIds.delete(nodes[sock].id);
      nodes[sock].id = id;
      usedIds.add(id);
      nodes[sock].type = tip.kind;
      nodes[sock].name = tip.data.n;
      nodes[sock].text = tip.data.t;
      nodes[sock].drawback = tip.data.d || "";
      nodes[sock].stats = tip.data.s || {};
      nodes[sock].weaponStyle = tip.data.w;
    }
    clusters.push({ shape, ids: ids.map((idx) => nodes[idx].id), cell: cell.id });
    shapes[shape] = (shapes[shape] || 0) + 1;
    return true;
  };

  const assign = (cell, tip, preferShort) => {
    const regionId = (tip && cell.forceRegion) ? cell.forceRegion.id : cell.region.id;
    const order = [nextShape(regionId, preferShort), "line", "stub", "triangle"];
    for (const shape of order) {
      const before = nodes.length;
      const clusterCount = clusters.length;
      if (placeCluster(cell, tip, shape)) return true;
      while (nodes.length > before) {
        const gone = nodes.pop();
        usedIds.delete(gone.id);
        for (const node of nodes) node.adj = node.adj.filter((idx) => idx !== gone.idx);
      }
      clusters.length = clusterCount;
    }
    return false;
  };

  const innerCells = cells.filter((cell) => cell.innermost).sort((a, b) => a.mid - b.mid);
  const outerCells = cells.filter((cell) => cell.outermost).sort((a, b) => a.mid - b.mid);
  const midCells = cells.filter((cell) => !cell.innermost && !cell.outermost);

  for (const cell of innerCells) {
    const tip = take(heartNotes);
    if (tip) {
      cell.forceRegion = HEART;
      if (!assign(cell, { ...tip, kind: "notable" }, false)) heartNotes.unshift(tip);
    } else assign(cell, null, false);
  }

  for (const cell of outerCells) {
    const keys = regionKeys.get(cell.region.id);
    const tip = take(keys);
    if (tip) {
      if (!assign(cell, { ...tip, kind: "keystone" }, true)) keys.unshift(tip);
    } else {
      const heart = take(heartKeys);
      if (heart) {
        cell.forceRegion = HEART;
        if (!assign(cell, { ...heart, kind: "keystone" }, true)) heartKeys.unshift(heart);
      } else assign(cell, null, false);
    }
  }

  const leftover = [];
  for (const region of REGIONS) while (regionKeys.get(region.id).length) leftover.push({ ...take(regionKeys.get(region.id)), kind: "keystone", region });
  while (heartKeys.length) leftover.push({ ...take(heartKeys), kind: "keystone", region: HEART });
  for (const region of REGIONS) while (regionNotes.get(region.id).length) leftover.push({ ...take(regionNotes.get(region.id)), kind: "notable", region });
  while (heartNotes.length) leftover.push({ ...take(heartNotes), kind: "notable", region: HEART });

  const openMid = midCells.slice().sort((a, b) => a.mid - b.mid);
  const missed = [];
  for (const tip of leftover) {
    let cell = openMid.find((entry) => entry.region.id === tip.region.id && !entry.used);
    if (!cell) cell = openMid.find((entry) => !entry.used);
    if (!cell) {
      missed.push(tip.data.n);
      continue;
    }
    cell.forceRegion = tip.region;
    if (assign(cell, tip, tip.kind === "keystone")) cell.used = true;
    else {
      cell.used = true;
      missed.push(tip.data.n);
    }
  }
  if (missed.length) console.log("unplaced", missed.join(", "));
  for (const cell of openMid) if (!cell.used) assign(cell, null, false);

  let edgeCount = 0;
  for (const node of nodes) edgeCount += node.adj.length;

  const layout = {
    nodes: nodes.length,
    edges: edgeCount / 2,
    clusters: clusters.length,
    shapes,
    travel: 0,
    medallion: MEDALLION,
    arcs,
    clusterNodes: clusters,
  };

  return { nodes, wheels: [], starts: homes.map((region) => startIdx[region.id]), layout };
}

export { buildDisk, MEDALLION };
