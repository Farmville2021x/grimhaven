// Planar disk layout. One ring around the Heart, a few short arcs, five bending
// roads, and clusters linked to their neighbors. Edges meet only at shared nodes.

const MIN = 42;
const CLUSTER_SEP = MIN * 2;
const EDGE_CLEAR = MIN * 1.5;
const CIRCLE_GAP = 28;
const KEY_SEP = 156;
const MEDALLION = 320;
const START_R = 400;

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
  const bars = [];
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
    };
    usedIds.add(node.id);
    nodes.push(node);
    return node.idx;
  };

  const link = (i, j) => {
    if (i === j || i == null || j == null) return;
    if (!nodes[i].adj.includes(j)) nodes[i].adj.push(j);
    if (!nodes[j].adj.includes(i)) nodes[j].adj.push(i);
    bars.push({ a: i, b: j, x1: nodes[i].x, y1: nodes[i].y, x2: nodes[j].x, y2: nodes[j].y });
  };

  const unlink = (i, j) => {
    nodes[i].adj = nodes[i].adj.filter((n) => n !== j);
    nodes[j].adj = nodes[j].adj.filter((n) => n !== i);
    for (let k = bars.length - 1; k >= 0; k--) {
      const bar = bars[k];
      if ((bar.a === i && bar.b === j) || (bar.a === j && bar.b === i)) bars.splice(k, 1);
    }
  };

  const degOf = (x, y) => {
    let d = (Math.atan2(x, -y) * 180) / Math.PI;
    if (d < 0) d += 360;
    return d;
  };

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

  const zoneOf = (region) => Math.max(0, REGIONS.indexOf(region));

  const addTravel = (x, y) => {
    const region = regionAt(degOf(x, y));
    const theme = region.themes[seq % region.themes.length];
    seq += 1;
    return addNode({
      id: `path_${nodes.length}`,
      type: "travel",
      name: theme.n,
      text: theme.t,
      stats: theme.s,
      weaponStyle: theme.w,
      x,
      y,
      zone: zoneOf(region),
      shape: "path",
    });
  };

  const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const crosses = (ax, ay, bx, by, cx, cy, dx, dy) => {
    const o1 = orient(ax, ay, bx, by, cx, cy);
    const o2 = orient(ax, ay, bx, by, dx, dy);
    const o3 = orient(cx, cy, dx, dy, ax, ay);
    const o4 = orient(cx, cy, dx, dy, bx, by);
    return o1 * o2 < 0 && o3 * o4 < 0;
  };
  const shares = (bar, i, j) => bar.a === i || bar.b === i || bar.a === j || bar.b === j;
  const hitsBar = (ax, ay, bx, by, i, j) => bars.some((bar) => !shares(bar, i, j) && crosses(ax, ay, bx, by, bar.x1, bar.y1, bar.x2, bar.y2));

  const tooClose = (x, y, allow) => nodes.some((node) => !allow.has(node.idx) && dist(x, y, node.x, node.y) < EDGE_CLEAR - 0.05);
  const pointSegDist = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  const nearForeignEdge = (x, y, allow) => bars.some((bar) => !allow.has(bar.a) && !allow.has(bar.b) && pointSegDist(x, y, bar.x1, bar.y1, bar.x2, bar.y2) < EDGE_CLEAR);

  const segmentClear = (ax, ay, bx, by, allow) => {
    if (hitsBar(ax, ay, bx, by, ...allowSize(allow))) return false;
    for (const node of nodes) {
      if (allow.has(node.idx)) continue;
      if (pointSegDist(node.x, node.y, ax, ay, bx, by) < EDGE_CLEAR) return false;
    }
    return true;
  };

  const allowSize = (allow) => {
    const ids = [...allow];
    return [ids[0] ?? -1, ids[1] ?? -1];
  };

  const linkArc = (i, j, r, sweep, heart) => {
    if (!nodes[i].adj.includes(j)) nodes[i].adj.push(j);
    if (!nodes[j].adj.includes(i)) nodes[j].adj.push(i);
    arcs.push({ a: nodes[i].id, b: nodes[j].id, cx: 0, cy: 0, r, sweep, heart: !!heart });
    const a0 = Math.atan2(nodes[i].y, nodes[i].x);
    let d = Math.atan2(nodes[j].y, nodes[j].x) - a0;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const steps = 8;
    let px = nodes[i].x;
    let py = nodes[i].y;
    for (let s = 1; s <= steps; s++) {
      const t = a0 + d * (s / steps);
      const x = Math.cos(t) * r;
      const y = Math.sin(t) * r;
      bars.push({ a: i, b: j, x1: px, y1: py, x2: x, y2: y });
      px = x;
      py = y;
    }
  };

  const homes = REGIONS.filter((region) => region.home).slice().sort((a, b) => a.angle - b.angle);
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
      zone: zoneOf(region),
      shape: "start",
    });
  }
  for (let i = 0; i < homes.length; i++) {
    const a = startIdx[homes[i].id];
    const b = startIdx[homes[(i + 1) % homes.length].id];
    const span = angDiff(nodes[a].x && 0, 0);
    const left = homes[i].angle;
    const right = homes[(i + 1) % homes.length].angle;
    const sweep = (norm(right - left) || 360) / 3;
    let prev = a;
    for (let step = 1; step <= 2; step++) {
      const deg = left + sweep * step;
      const [x, y] = xy(deg, START_R);
      const idx = addTravel(x, y);
      linkArc(prev, idx, START_R, sweep, true);
      prev = idx;
    }
    linkArc(prev, b, START_R, sweep, true);
    void span;
  }

  const roadNodes = [];
  homes.forEach((home, index) => {
    const sign = index % 2 === 0 ? 1 : -1;
    let prev = startIdx[home.id];
    const chain = [];
    for (let step = 1; step <= 30; step++) {
      const r = START_R + step * 70;
      const bend = sign * 46 * Math.sin((step / 30) * Math.PI);
      const drift = sign * step * 0.55;
      const [x, y] = xy(home.angle + bend + drift, r);
      if (tooClose(x, y, new Set([prev]))) continue;
      const idx = addTravel(x, y);
      if (!segmentClear(nodes[prev].x, nodes[prev].y, nodes[idx].x, nodes[idx].y, new Set([prev, idx]))) {
        usedIds.delete(nodes[idx].id);
        nodes.pop();
        continue;
      }
      link(prev, idx);
      prev = idx;
      chain.push(idx);
      roadNodes.push(idx);
    }
    if (chain.length > 8) {
      let branch = chain[7];
      for (let step = 1; step <= 4; step++) {
        const base = nodes[branch];
        const deg = degOf(base.x, base.y) + sign * 26;
        const r = Math.hypot(base.x, base.y) + 74;
        const [x, y] = xy(deg, r);
        if (tooClose(x, y, new Set([branch]))) break;
        const idx = addTravel(x, y);
        if (!segmentClear(base.x, base.y, nodes[idx].x, nodes[idx].y, new Set([branch, idx]))) {
          usedIds.delete(nodes[idx].id);
          nodes.pop();
          break;
        }
        link(branch, idx);
        branch = idx;
        roadNodes.push(idx);
      }
    }
  });

  const arcNodes = [];
  const partials = [
    { r: 860, a0: 28, sweep: 62 },
    { r: 1140, a0: 168, sweep: 74 },
    { r: 1360, a0: 286, sweep: 58 },
  ];
  for (const partial of partials) {
    const steps = Math.max(3, Math.round(partial.sweep / 18));
    const placed = [];
    for (let step = 0; step <= steps; step++) {
      const deg = partial.a0 + (partial.sweep * step) / steps;
      const [x, y] = xy(deg, partial.r);
      if (tooClose(x, y, new Set())) continue;
      placed.push(addTravel(x, y));
    }
    for (let step = 1; step < placed.length; step++) {
      const i = placed[step - 1];
      const j = placed[step];
      const sweep = angDiff(degOf(nodes[i].x, nodes[i].y), degOf(nodes[j].x, nodes[j].y));
      if (sweep > 120 || sweep < 4) continue;
      if (hitsBar(nodes[i].x, nodes[i].y, nodes[j].x, nodes[j].y, i, j)) continue;
      if (nodes.some((node) => node.idx !== i && node.idx !== j && pointSegDist(node.x, node.y, nodes[i].x, nodes[i].y, nodes[j].x, nodes[j].y) < EDGE_CLEAR)) continue;
      linkArc(i, j, partial.r, sweep, false);
      arcNodes.push(i, j);
    }
  }

  const sites = [];
  for (let r = 560; r <= 2480; r += 158) {
    const count = Math.max(14, Math.round((2 * Math.PI * r) / 168));
    for (let i = 0; i < count; i++) {
      const wobbleA = ((i * 17 + Math.round(r)) % 13) - 6;
      const wobbleR = ((i * 9 + Math.round(r / 7)) % 17) - 8;
      const deg = norm((i + 0.5) * (360 / count) + wobbleA * 1.4);
      const rr = r + wobbleR * 6;
      const [x, y] = xy(deg, rr);
      if (Math.hypot(x, y) < START_R + 80) continue;
      if (nodes.some((node) => dist(x, y, node.x, node.y) < 100)) continue;
      if (bars.some((bar) => pointSegDist(x, y, bar.x1, bar.y1, bar.x2, bar.y2) < EDGE_CLEAR)) continue;
      if (sites.some((site) => dist(x, y, site.x, site.y) < 168)) continue;
      sites.push({ x, y, deg, r: rr, region: regionAt(deg) });
    }
  }
  const catalog = motifCatalog();
  const cursor = {};
  const nextShape = (regionId) => {
    const palette = MIX[regionId] || MIX.heart;
    const i = cursor[regionId] || 0;
    cursor[regionId] = i + 1;
    return palette[i % palette.length];
  };

  const worldOf = (rx, ry, deg, lx, ly) => {
    const a = (deg * Math.PI) / 180;
    const ux = Math.sin(a);
    const uy = -Math.cos(a);
    const vx = Math.cos(a);
    const vy = Math.sin(a);
    return [rx + ux * lx + vx * ly, ry + uy * lx + vy * ly];
  };

  const placeCluster = (site, tip, shapeName) => {
    const region = site.force || site.region;
    const shape = catalog[shapeName] ? shapeName : "line";
    const spec = catalog[shape];
    const origin = spec.pts[spec.root];
    const pts = spec.pts.map(([lx, ly]) => worldOf(site.x, site.y, site.deg, lx - origin[0], ly - origin[1]));
    if (pts.some(([x, y], index) => tooClose(x, y, new Set()) || (index > 0 && Math.hypot(x, y) < MEDALLION + 36))) return false;
    const ids = pts.map(([x, y], index) => {
      const theme = region.themes[(seq + index) % region.themes.length];
      seq += 1;
      return addNode({
        id: `cl_${clusters.length}_${index}`,
        type: "small",
        name: theme.n,
        text: theme.t,
        stats: theme.s,
        weaponStyle: theme.w,
        x,
        y,
        zone: zoneOf(region),
        shape,
      });
    });
    for (const [u, v] of spec.edges) link(ids[u], ids[v]);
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
    clusters.push({ shape, ids: ids.map((idx) => nodes[idx].id), root: ids[spec.root] });
    shapes[shape] = (shapes[shape] || 0) + 1;
    return ids[spec.root];
  };

  const rollback = (ids) => {
    const doomed = new Set(ids);
    for (const idx of ids) {
      unlinkAll(idx);
      usedIds.delete(nodes[idx].id);
    }
    for (let i = nodes.length - 1; i >= 0; i--) if (doomed.has(nodes[i].idx)) nodes.splice(i, 1);
    nodes.forEach((node, index) => {
      node.idx = index;
    });
    remapAdj();
  };

  const unlinkAll = (idx) => {
    for (const other of [...nodes[idx].adj]) unlink(idx, other);
  };

  const remapAdj = () => {
    const map = new Map(nodes.map((node, index) => [node.id, index]));
    for (const node of nodes) node.adj = node.adj.map((old) => map.get(nodes.find((n) => n.idx === old)?.id)).filter((n) => n != null);
    for (const bar of bars) {
      bar.a = map.get(nodes.find((n) => n.idx === bar.a)?.id);
      bar.b = map.get(nodes.find((n) => n.idx === bar.b)?.id);
    }
  };

  // Rollback that renumbers is too risky with idx stored in bars. Place only when the shape fits,
  // and on socket failure remove by pop since new nodes are at the end.
  const tryPlace = (site, tip) => {
    const region = site.force || site.region;
    const order = [nextShape(region.id), "line", "stub"];
    for (const shape of order) {
      const before = nodes.length;
      const barsBefore = bars.length;
      const root = placeCluster(site, tip, shape);
      if (root !== false && root != null) return root;
      while (nodes.length > before) {
        const gone = nodes.pop();
        usedIds.delete(gone.id);
        for (const node of nodes) node.adj = node.adj.filter((idx) => idx !== gone.idx);
      }
      bars.length = barsBefore;
      if (clusters.length && clusters[clusters.length - 1].ids.includes(goneId(before))) clusters.pop();
    }
    return null;
  };

  const goneId = () => "";

  const pool = (list) => list.map((data) => ({ data }));
  const heartNotes = pool(HEART.notables);
  const heartKeys = pool(HEART.keystones);
  const regionNotes = new Map(REGIONS.map((region) => [region.id, pool(region.notables)]));
  const regionKeys = new Map(REGIONS.map((region) => [region.id, pool(region.keystones)]));
  const take = (list) => (list.length ? list.shift() : null);

  const byRegion = new Map(REGIONS.map((region) => [region.id, []]));
  const heartSites = [];
  for (const site of sites) {
    if (site.r < 720 && heartSites.length < heartNotes.length + 4) heartSites.push(site);
    else byRegion.get(site.region.id).push(site);
  }
  for (const list of byRegion.values()) list.sort((a, b) => b.r - a.r);
  heartSites.sort((a, b) => a.r - b.r);

  const roots = [];
  const claim = (site, tip) => {
    const region = tip ? tip.region : site.region;
    const theme = region.themes[seq % region.themes.length];
    seq += 1;
    const idx = addNode({
      id: `cl_${roots.length}_0`,
      type: "small",
      name: theme.n,
      text: theme.t,
      stats: theme.s,
      weaponStyle: theme.w,
      x: site.x,
      y: site.y,
      zone: zoneOf(region),
      shape: "seed",
    });
    site.root = idx;
    site.rootId = nodes[idx].id;
    site.tip = tip || null;
    site.picked = region;
    roots.push(idx);
    site.used = true;
    return true;
  };

  for (const site of heartSites) {
    const tip = take(heartNotes);
    if (tip) claim(site, { ...tip, kind: "notable", region: HEART });
    else if (!site.used) claim(site, null);
  }
  const keyPts = [];
  const keyFar = (site) => keyPts.every((point) => dist(site.x, site.y, point.x, point.y) >= KEY_SEP);
  for (const region of REGIONS) {
    const mine = byRegion.get(region.id);
    for (const site of mine) {
      if (site.used) continue;
      const keys = regionKeys.get(region.id);
      if (keys.length && site.r > 1200 && keyFar(site)) {
        const key = take(keys);
        if (claim(site, { ...key, kind: "keystone", region })) {
          keyPts.push(site);
          continue;
        }
        keys.unshift(key);
      }
      const note = take(regionNotes.get(region.id));
      if (note) {
        if (!claim(site, { ...note, kind: "notable", region })) regionNotes.get(region.id).unshift(note);
        continue;
      }
      const lateKey = take(regionKeys.get(region.id));
      if (lateKey) {
        if (!claim(site, { ...lateKey, kind: "keystone", region })) regionKeys.get(region.id).unshift(lateKey);
        continue;
      }
    }
  }
  const leftover = [];
  for (const region of REGIONS) {
    while (regionKeys.get(region.id).length) leftover.push({ ...take(regionKeys.get(region.id)), kind: "keystone", region });
    while (regionNotes.get(region.id).length) leftover.push({ ...take(regionNotes.get(region.id)), kind: "notable", region });
  }
  while (heartKeys.length) leftover.push({ ...take(heartKeys), kind: "keystone", region: HEART });
  while (heartNotes.length) leftover.push({ ...take(heartNotes), kind: "notable", region: HEART });
  const open = sites.filter((site) => !site.used).sort((a, b) => b.r - a.r);
  for (const tip of leftover) {
    const site = tip.kind === "keystone"
      ? open.find((entry) => !entry.used && keyFar(entry)) || open.find((entry) => !entry.used)
      : open.find((entry) => !entry.used);
    if (!site) continue;
    if (claim(site, tip)) {
      site.used = true;
      if (tip.kind === "keystone") keyPts.push(site);
    }
  }
  for (const site of open) if (!site.used) claim(site, null);

  const groups = roots.map((idx) => ({ gates: [idx], links: 0 }));
  const candidates = [];
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      let best = null;
      for (const a of groups[i].gates) {
        for (const b of groups[j].gates) {
          const len = dist(nodes[a].x, nodes[a].y, nodes[b].x, nodes[b].y);
          if (len < 48 || len > 320) continue;
          if (!best || len < best.len) best = { a, b, len, i, j };
        }
      }
      if (best) {
        const rise = Math.abs(Math.hypot(nodes[best.a].x, nodes[best.a].y) - Math.hypot(nodes[best.b].x, nodes[best.b].y));
        if (rise >= 24 && rise <= 230) candidates.push(best);
      }
    }
  }
  for (const road of roadNodes) {
    let best = null;
    for (let i = 0; i < groups.length; i++) {
      for (const gate of groups[i].gates) {
        const len = dist(nodes[road].x, nodes[road].y, nodes[gate].x, nodes[gate].y);
        const rise = Math.abs(Math.hypot(nodes[road].x, nodes[road].y) - Math.hypot(nodes[gate].x, nodes[gate].y));
        if (len < 48 || len > 280 || rise < 20 || rise > 160) continue;
        if (!best || len < best.len) best = { a: road, b: gate, len, i, j: -1 };
      }
    }
    if (best) candidates.push(best);
  }
  candidates.sort((a, b) => a.len - b.len);

  const join = (i, j) => {
    if (i === j || nodes[i].adj.includes(j)) return false;
    if (nodes[i].type !== "small" && nodes[i].type !== "travel" && nodes[i].type !== "start") return false;
    if (nodes[j].type !== "small" && nodes[j].type !== "travel" && nodes[j].type !== "start") return false;
    if (!segmentClear(nodes[i].x, nodes[i].y, nodes[j].x, nodes[j].y, new Set([i, j]))) return false;
    link(i, j);
    return true;
  };

  for (const edge of candidates) {
    const left = groups[edge.i];
    const right = edge.j >= 0 ? groups[edge.j] : null;
    if (left.links >= 3) continue;
    if (right && right.links >= 3) continue;
    if (left.links >= 2 && right && right.links >= 2) continue;
    if (join(edge.a, edge.b)) {
      left.links += 1;
      if (right) right.links += 1;
    }
  }
  for (const edge of candidates) {
    const left = groups[edge.i];
    const right = edge.j >= 0 ? groups[edge.j] : null;
    if (left.links >= 2 && (!right || right.links >= 2)) continue;
    if (left.links >= 3 || (right && right.links >= 3)) continue;
    if (join(edge.a, edge.b)) {
      left.links += 1;
      if (right) right.links += 1;
    }
  }

  const componentOf = () => {
    const seen = new Set();
    const comps = [];
    for (let i = 0; i < nodes.length; i++) {
      if (seen.has(i)) continue;
      const comp = [];
      const queue = [i];
      seen.add(i);
      for (let head = 0; head < queue.length; head++) {
        comp.push(queue[head]);
        for (const next of nodes[queue[head]].adj) if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
      comps.push(comp);
    }
    return comps;
  };
  for (let guard = 0; guard < 60; guard++) {
    const comps = componentOf();
    if (comps.length === 1) break;
    comps.sort((a, b) => b.length - a.length);
    const options = [];
    const other = comps.slice(1).sort((a, b) => a.length - b.length)[0];
    for (const a of comps[0]) {
      if (nodes[a].type === "keystone" || nodes[a].type === "notable") continue;
      for (const b of other) {
        if (nodes[b].type === "keystone" || nodes[b].type === "notable") continue;
        const len = dist(nodes[a].x, nodes[a].y, nodes[b].x, nodes[b].y);
        if (len > 460) continue;
        options.push({ a, b, len });
      }
    }
    options.sort((a, b) => a.len - b.len);
    let bridged = false;
    const around = (i, j) => {
      if (join(i, j)) return true;
      const mx = (nodes[i].x + nodes[j].x) / 2;
      const my = (nodes[i].y + nodes[j].y) / 2;
      const dx = nodes[j].x - nodes[i].x;
      const dy = nodes[j].y - nodes[i].y;
      const len = Math.hypot(dx, dy) || 1;
      for (const side of [1, -1]) {
        for (const off of [46, 72, 98]) {
          const wx = mx + (-dy / len) * off * side;
          const wy = my + (dx / len) * off * side;
          if (Math.hypot(wx, wy) < MEDALLION + 48) continue;
          if (tooClose(wx, wy, new Set([i, j]))) continue;
          if (!segmentClear(nodes[i].x, nodes[i].y, wx, wy, new Set([i, j]))) continue;
          if (!segmentClear(wx, wy, nodes[j].x, nodes[j].y, new Set([i, j]))) continue;
          const mid = addTravel(wx, wy);
          link(i, mid);
          link(mid, j);
          return true;
        }
      }
      return false;
    };
    for (const opt of options.slice(0, 12)) {
      if (around(opt.a, opt.b)) {
        bridged = true;
        break;
      }
    }
    if (!bridged) break;
  }

  const decorate = (site) => {
    const region = site.picked;
    const tip = site.tip;
    const root = site.root;
    const order = [nextShape(region.id), "line", "stub"];
    for (const shapeName of order) {
      const spec = catalog[shapeName];
      if (!spec) continue;
      const origin = spec.pts[spec.root];
      const pts = spec.pts.map(([lx, ly]) => worldOf(site.x, site.y, site.deg, lx - origin[0], ly - origin[1]));
      let blocked = false;
      for (let i = 0; i < pts.length; i++) {
        if (i === spec.root) continue;
        if (tooClose(pts[i][0], pts[i][1], new Set([root])) || nearForeignEdge(pts[i][0], pts[i][1], new Set([root])) || Math.hypot(pts[i][0], pts[i][1]) < MEDALLION + 30) blocked = true;
        for (const node of nodes) {
          if (node.idx === root || node.type === "travel" || node.type === "start") continue;
          if (dist(pts[i][0], pts[i][1], node.x, node.y) < CLUSTER_SEP) blocked = true;
        }
      }
      if (blocked) continue;
      const before = nodes.length;
      const barsBefore = bars.length;
      const ids = spec.pts.map((_, i) => (i === spec.root ? root : null));
      for (let i = 0; i < pts.length; i++) {
        if (i === spec.root) continue;
        const theme = region.themes[seq % region.themes.length];
        seq += 1;
        ids[i] = addNode({
          id: `cl_${roots.indexOf(root)}_n${i}`,
          type: "small",
          name: theme.n,
          text: theme.t,
          stats: theme.s,
          weaponStyle: theme.w,
          x: pts[i][0],
          y: pts[i][1],
          zone: zoneOf(region),
          shape: shapeName,
        });
      }
      let crossed = false;
      for (const [u, v] of spec.edges) {
        if (hitsBar(nodes[ids[u]].x, nodes[ids[u]].y, nodes[ids[v]].x, nodes[ids[v]].y, ids[u], ids[v])) crossed = true;
      }
      if (crossed || (tip && ids[spec.socket] === root)) {
        while (nodes.length > before) {
          const gone = nodes.pop();
          usedIds.delete(gone.id);
          for (const node of nodes) node.adj = node.adj.filter((idx) => idx < before);
        }
        bars.length = barsBefore;
        continue;
      }
      for (const [u, v] of spec.edges) link(ids[u], ids[v]);
      if (tip) {
        const sock = ids[spec.socket];
        if (nodes[sock].adj.length !== 1) {
          while (nodes.length > before) {
            const gone = nodes.pop();
            usedIds.delete(gone.id);
            for (const node of nodes) node.adj = node.adj.filter((idx) => idx < before);
          }
          bars.length = barsBefore;
          continue;
        }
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
      nodes[root].shape = shapeName;
      clusters.push({ shape: shapeName, ids: ids.map((idx) => nodes[idx].id) });
      shapes[shapeName] = (shapes[shapeName] || 0) + 1;
      return;
    }
    for (let turn = 0; turn < 12; turn++) {
    const ang = ((site.deg + turn * 30) * Math.PI) / 180;
    const lx = site.x + Math.sin(ang) * 46;
    const ly = site.y - Math.cos(ang) * 46;
    if (tooClose(lx, ly, new Set([root])) || nearForeignEdge(lx, ly, new Set([root])) || hitsBar(nodes[root].x, nodes[root].y, lx, ly, root, -1)) continue;
    if (nodes.some((node) => node.idx !== root && node.type !== "travel" && node.type !== "start" && dist(lx, ly, node.x, node.y) < CLUSTER_SEP)) continue;
      const idx = addNode({
        id: `cl_${roots.indexOf(root)}_1`,
        type: tip ? tip.kind : "small",
        name: tip ? tip.data.n : region.themes[0].n,
        text: tip ? tip.data.t : region.themes[0].t,
        drawback: tip ? tip.data.d || "" : "",
        stats: tip ? tip.data.s || {} : region.themes[0].s,
        weaponStyle: tip ? tip.data.w : region.themes[0].w,
        x: lx,
        y: ly,
        zone: zoneOf(region),
        shape: "stub",
      });
      if (tip) {
        const id = slugId(tip.data.n);
        usedIds.delete(nodes[idx].id);
        nodes[idx].id = id;
        usedIds.add(id);
      }
      link(root, idx);
      clusters.push({ shape: "stub", ids: [nodes[root].id, nodes[idx].id] });
      shapes.stub = (shapes.stub || 0) + 1;
      return;
    }
  };
  for (const site of sites) if (site.root != null) decorate(site);

  const distancesFrom = (origin) => {
    const distMap = new Map([[origin, 0]]);
    const prev = new Map();
    const queue = [origin];
    for (let head = 0; head < queue.length; head++) {
      const cur = queue[head];
      for (const next of nodes[cur].adj) {
        if (distMap.has(next)) continue;
        distMap.set(next, distMap.get(cur) + 1);
        prev.set(next, cur);
        queue.push(next);
      }
    }
    return { distMap, prev };
  };

  const keystoneIdx = () => nodes.filter((node) => node.type === "keystone").map((node) => node.idx);
  const stretch = () => {
    const starts = homes.map((home) => startIdx[home.id]);
    const guard = nodes.filter((node) => node.type === "travel").length;
    for (let round = 0; round < 80; round++) {
      let worst = null;
      let worstCost = 99;
      for (const key of keystoneIdx()) {
        let best = 99;
        let from = null;
        for (const start of starts) {
          const { distMap } = distancesFrom(start);
          const cost = distMap.get(key);
          if (cost != null && cost < best) {
            best = cost;
            from = start;
          }
        }
        if (best < worstCost) {
          worstCost = best;
          worst = { key, from };
        }
      }
      if (worstCost >= 20 || !worst) break;
      if (nodes.filter((node) => node.type === "travel").length / nodes.length > 0.23) break;
      const { prev } = distancesFrom(worst.from);
      let cur = worst.key;
      let longest = null;
      let longestLen = 0;
      while (prev.has(cur)) {
        const parent = prev.get(cur);
        const arcEdge = arcs.some((arc) => (arc.a === nodes[cur].id && arc.b === nodes[parent].id) || (arc.a === nodes[parent].id && arc.b === nodes[cur].id));
        const len = dist(nodes[cur].x, nodes[cur].y, nodes[parent].x, nodes[parent].y);
        if (!arcEdge && len > longestLen) {
          longestLen = len;
          longest = [parent, cur];
        }
        cur = parent;
      }
      if (!longest || longestLen < 84) break;
      const [p, c] = longest;
      const mx = (nodes[p].x + nodes[c].x) / 2;
      const my = (nodes[p].y + nodes[c].y) / 2;
      if (tooClose(mx, my, new Set([p, c]))) break;
      const mid = addTravel(mx, my);
      unlink(p, c);
      link(p, mid);
      link(mid, c);
      if (guard && round > 70) break;
    }
  };
  stretch();

  const nearestCosts = () => {
    const starts = homes.map((home) => startIdx[home.id]);
    const maps = starts.map((start) => distancesFrom(start).distMap);
    const costs = new Map();
    for (const node of nodes) {
      if (node.type !== "keystone") continue;
      let best = 999;
      for (const map of maps) best = Math.min(best, map.get(node.idx) ?? 999);
      costs.set(node.idx, best);
    }
    return costs;
  };
  const bridge = (i, j) => {
    if (join(i, j)) return true;
    const ax = nodes[i].x;
    const ay = nodes[i].y;
    const bx = nodes[j].x;
    const by = nodes[j].y;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const offsets = [0, 48, -48, 96, -96, 150, -150, 210, -210];
    for (const off of offsets) {
      const mx = (ax + bx) / 2 + nx * off;
      const my = (ay + by) / 2 + ny * off;
      const chain = off === 0
        ? [1, 2, 3].map((s) => [ax + dx * (s / 4), ay + dy * (s / 4)])
        : [[mx, my]];
      if (chain.some(([x, y]) => Math.hypot(x, y) < MEDALLION + 40 || tooClose(x, y, new Set([i, j])))) continue;
      const allow = new Set([i, j]);
      let prev = { x: ax, y: ay, idx: i };
      const created = [];
      let failed = false;
      for (const [x, y] of chain) {
        if (!segmentClear(prev.x, prev.y, x, y, allow)) {
          failed = true;
          break;
        }
        const mid = addTravel(x, y);
        created.push(mid);
        allow.add(mid);
        link(prev.idx, mid);
        prev = { x: nodes[mid].x, y: nodes[mid].y, idx: mid };
      }
      if (!failed && segmentClear(prev.x, prev.y, bx, by, allow)) {
        link(prev.idx, j);
        return true;
      }
      for (const mid of created.reverse()) {
        for (const other of [...nodes[mid].adj]) unlink(mid, other);
        usedIds.delete(nodes[mid].id);
        nodes.pop();
      }
    }
    return false;
  };
  for (let guard = 0; guard < 30; guard++) {
    const comps = componentOf();
    if (comps.length === 1) break;
    comps.sort((a, b) => b.length - a.length);
    const other = comps.slice(1).sort((a, b) => a.length - b.length)[0];
    const options = [];
    for (const a of comps[0]) {
      if (nodes[a].type === "keystone" || nodes[a].type === "notable") continue;
      for (const b of other) {
        if (nodes[b].type === "keystone" || nodes[b].type === "notable") continue;
        const len = dist(nodes[a].x, nodes[a].y, nodes[b].x, nodes[b].y);
        if (len < 40 || len > 520) continue;
        options.push({ a, b, len });
      }
    }
    options.sort((a, b) => a.len - b.len);
    let bridged = false;
    for (const opt of options.slice(0, 8)) {
      if (bridge(opt.a, opt.b)) {
        bridged = true;
        break;
      }
    }
    if (!bridged) break;
  }
  for (let round = 0; round < 33; round++) {
    const costs = nearestCosts();
    const far = [...costs.entries()].filter((entry) => entry[1] > 26).sort((a, b) => b[1] - a[1]);
    if (!far.length) break;
    const maps = homes.map((home) => distancesFrom(startIdx[home.id]).distMap);
    let progressed = false;
    for (const [key] of far) {
      const parent = nodes[key].adj[0];
      let gate = null;
      for (let i = 0; i < nodes.length; i++) {
        if (i === parent || i === key) continue;
        if (nodes[i].type === "keystone" || nodes[i].type === "notable") continue;
        const hop = Math.min(...maps.map((map) => map.get(i) ?? 999));
        const len = dist(nodes[parent].x, nodes[parent].y, nodes[i].x, nodes[i].y);
        if (len < 80 || len > 880) continue;
        const steps = Math.max(1, Math.min(4, Math.round(len / 70)));
        const arrive = hop + steps + 1;
        if (arrive < 20 || arrive > 26) continue;
        if (!gate || len < gate.len) gate = { i, len };
      }
      if (gate && bridge(parent, gate.i)) {
        progressed = true;
        break;
      }
    }
    if (!progressed) break;
  }

  const minHop = new Map();
  for (const home of homes) {
    const map = distancesFrom(startIdx[home.id]).distMap;
    for (const [idx, hop] of map) {
      if (!minHop.has(idx) || hop < minHop.get(idx)) minHop.set(idx, hop);
    }
  }
  const donors = nodes.filter((node) => node.type === "small" && node.adj.length === 1 && (minHop.get(node.idx) ?? 0) >= 20 && (minHop.get(node.idx) ?? 99) <= 26);
  const takeDonor = () => {
    const placed = nodes.filter((node) => node.type === "keystone");
    const occupied = (donor) => clusters.some((cluster) => cluster.ids.includes(donor.id) && cluster.ids.some((id) => {
      const other = nodes.find((entry) => entry.id === id);
      return other && other.type === "keystone";
    }));
    let best = null;
    let bestD = -1;
    for (const donor of donors) {
      if (occupied(donor)) continue;
      const gap = placed.reduce((min, key) => Math.min(min, dist(donor.x, donor.y, key.x, key.y)), 9999);
      if (gap > bestD) {
        bestD = gap;
        best = donor;
      }
    }
    if (!best || bestD < 120) return null;
    donors.splice(donors.indexOf(best), 1);
    return best;
  };
  for (const node of nodes.filter((entry) => entry.type === "keystone" && ((minHop.get(entry.idx) ?? 99) > 26 || (minHop.get(entry.idx) ?? 0) < 20))) {
    const donor = takeDonor();
    if (!donor) break;
    const previousDonorId = donor.id;
    const keep = {
      id: node.id, name: node.name, text: node.text, drawback: node.drawback,
      stats: node.stats, weaponStyle: node.weaponStyle, shape: node.shape,
    };
    node.type = "small";
    node.id = `cl_swap_${node.idx}`;
    node.name = donor.name;
    node.text = donor.text;
    node.drawback = "";
    node.stats = donor.stats;
    node.weaponStyle = donor.weaponStyle;
    usedIds.add(node.id);
    donor.type = "keystone";
    donor.id = keep.id;
    donor.name = keep.name;
    donor.text = keep.text;
    donor.drawback = keep.drawback;
    donor.stats = keep.stats;
    donor.weaponStyle = keep.weaponStyle;
    donor.shape = keep.shape;
    for (const cluster of clusters) {
      cluster.ids = cluster.ids.map((id) => {
        if (id === keep.id) return node.id;
        if (id === previousDonorId) return keep.id;
        return id;
      });
    }
  }

  const reachableFrom = (origin) => {
    const seen = new Set([origin]);
    const queue = [origin];
    for (let head = 0; head < queue.length; head++) {
      for (const next of nodes[queue[head]].adj) if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
    return seen;
  };
  for (let guard = 0; guard < 20; guard++) {
    const seen = reachableFrom(startIdx[homes[0].id]);
    if (seen.size === nodes.length) break;
    const outside = nodes.filter((node) => !seen.has(node.idx) && node.type !== "keystone" && node.type !== "notable");
    const inside = nodes.filter((node) => seen.has(node.idx) && node.type !== "keystone" && node.type !== "notable");
    let bridged = false;
    let best = null;
    for (const out of outside) {
      for (const inn of inside) {
        const len = dist(out.x, out.y, inn.x, inn.y);
        if (len > 600) continue;
        if (!best || len < best.len) best = { out: out.idx, inn: inn.idx, len };
      }
    }
    if (!best) break;
    const options = [];
    for (const out of outside) {
      for (const inn of inside) {
        const len = dist(out.x, out.y, inn.x, inn.y);
        if (len > Math.min(600, best.len + 180)) continue;
        options.push({ a: inn.idx, b: out.idx, len });
      }
    }
    options.sort((a, b) => a.len - b.len);
    for (const opt of options.slice(0, 6)) {
      if (bridge(opt.a, opt.b)) {
        bridged = true;
        break;
      }
    }
    if (!bridged) break;
  }
  {
    const seen = reachableFrom(startIdx[homes[0].id]);
    const minHop = new Map();
    for (const home of homes) {
      const map = distancesFrom(startIdx[home.id]).distMap;
      for (const [idx, hop] of map) if (!minHop.has(idx) || hop < minHop.get(idx)) minHop.set(idx, hop);
    }
    const donors = nodes.filter((node) => seen.has(node.idx) && node.type === "small" && node.adj.length === 1 && (minHop.get(node.idx) ?? 0) >= 20 && (minHop.get(node.idx) ?? 0) <= 26);
    for (const node of nodes) {
      if (seen.has(node.idx) || (node.type !== "keystone" && node.type !== "notable")) continue;
      const placed = nodes.filter((entry) => seen.has(entry.idx) && (entry.type === "keystone" || entry.type === "notable") && entry !== node);
      let donor = null;
      if (node.type === "keystone") {
        let bestD = -1;
        let fallback = null;
        let fallbackD = -1;
        for (const candidate of donors) {
          const occupied = clusters.some((cluster) => cluster.ids.includes(candidate.id) && cluster.ids.some((id) => {
            const other = nodes.find((entry) => entry.id === id);
            return other && other.type === "keystone";
          }));
          if (occupied) continue;
          const gap = placed.filter((entry) => entry.type === "keystone").reduce((min, key) => Math.min(min, dist(candidate.x, candidate.y, key.x, key.y)), 9999);
          if (gap > fallbackD) {
            fallbackD = gap;
            fallback = candidate;
          }
          if (gap >= 120 && gap > bestD) {
            bestD = gap;
            donor = candidate;
          }
        }
        donor = donor || fallback;
      } else donor = donors[donors.length - 1];
      if (!donor) continue;
      donors.splice(donors.indexOf(donor), 1);
      const previousDonorId = donor.id;
      const keep = { id: node.id, name: node.name, text: node.text, drawback: node.drawback, stats: node.stats, weaponStyle: node.weaponStyle, shape: node.shape, type: node.type };
      node.type = "small";
      node.id = `cl_lost_${node.idx}`;
      node.name = donor.name;
      node.text = donor.text;
      node.drawback = "";
      node.stats = donor.stats;
      node.weaponStyle = donor.weaponStyle;
      usedIds.add(node.id);
      donor.type = keep.type;
      donor.id = keep.id;
      donor.name = keep.name;
      donor.text = keep.text;
      donor.drawback = keep.drawback;
      donor.stats = keep.stats;
      donor.weaponStyle = keep.weaponStyle;
      donor.shape = keep.shape;
      for (const cluster of clusters) {
        cluster.ids = cluster.ids.map((id) => (id === keep.id ? node.id : id === previousDonorId ? keep.id : id));
      }
    }
    const drop = new Set(nodes.filter((node) => !seen.has(node.idx)).map((node) => node.idx));
    for (const idx of drop) for (const other of [...nodes[idx].adj]) unlink(idx, other);
    const kept = nodes.filter((node) => !drop.has(node.idx));
    const idOf = new Map(kept.map((node) => [node.id, node]));
    for (const cluster of clusters) cluster.ids = cluster.ids.filter((id) => idOf.has(id));
    for (let i = arcs.length - 1; i >= 0; i--) if (!idOf.has(arcs[i].a) || !idOf.has(arcs[i].b)) arcs.splice(i, 1);
    const indexOf = new Map(kept.map((node, index) => [node.id, index]));
    for (const node of kept) {
      node.adj = node.adj.map((old) => indexOf.get(nodes[old].id)).filter((idx) => idx != null);
      node.idx = indexOf.get(node.id);
    }
    nodes.length = 0;
    nodes.push(...kept);
  }

  let extras = 0;
  for (let i = clusters.length - 1; i >= 0; i--) if (clusters[i].ids.length < 2) clusters.splice(i, 1);

  for (const site of sites) {
    const root = nodes.findIndex((node) => node.id === site.rootId);
    if (nodes.length >= 0 || root < 0) continue;
    site.root = root;
    for (let turn = 0; turn < 10; turn++) {
      const ang = ((site.deg + 35 + turn * 36) * Math.PI) / 180;
      const x = nodes[site.root].x + Math.sin(ang) * 46;
      const y = nodes[site.root].y - Math.cos(ang) * 46;
      if (Math.hypot(x, y) < MEDALLION + 36) continue;
      if (tooClose(x, y, new Set([site.root]))) continue;
      if (hitsBar(nodes[site.root].x, nodes[site.root].y, x, y, site.root, -1)) continue;
      const region = site.picked || site.region;
      const theme = region.themes[seq % region.themes.length];
      seq += 1;
      const idx = addNode({
        id: `cl_extra_${extras}`,
        type: "small",
        name: theme.n,
        text: theme.t,
        stats: theme.s,
        weaponStyle: theme.w,
        x,
        y,
        zone: zoneOf(region),
        shape: nodes[site.root].shape || "line",
      });
      link(site.root, idx);
      const cluster = clusters.find((entry) => entry.ids.includes(nodes[site.root].id));
      if (cluster && cluster.ids.length < 10) cluster.ids.push(nodes[idx].id);
      extras += 1;
      break;
    }
  }

  {
    const minHop = new Map();
    for (const home of homes) {
      const map = distancesFrom(startIdx[home.id]).distMap;
      for (const [idx, hop] of map) if (!minHop.has(idx) || hop < minHop.get(idx)) minHop.set(idx, hop);
    }
    const donors = nodes.filter((node) => node.type === "small" && node.adj.length === 1 && (minHop.get(node.idx) ?? 0) >= 20 && (minHop.get(node.idx) ?? 99) <= 26);
    const occupied = (donor) => clusters.some((cluster) => cluster.ids.includes(donor.id) && cluster.ids.some((id) => nodes.some((entry) => entry.id === id && entry.type === "keystone")));
    for (const node of nodes.filter((entry) => entry.type === "keystone")) {
      const hop = minHop.get(node.idx) ?? 99;
      if (hop >= 20 && hop <= 26) continue;
      const placed = nodes.filter((entry) => entry.type === "keystone" && entry !== node);
      let donor = null;
      let bestD = -1;
      for (const candidate of donors) {
        if (occupied(candidate)) continue;
        const gap = placed.reduce((min, key) => Math.min(min, dist(candidate.x, candidate.y, key.x, key.y)), 9999);
        if (gap > bestD) {
          bestD = gap;
          donor = candidate;
        }
      }
      if (!donor) break;
      donors.splice(donors.indexOf(donor), 1);
      const previousDonorId = donor.id;
      const keep = { id: node.id, name: node.name, text: node.text, drawback: node.drawback, stats: node.stats, weaponStyle: node.weaponStyle, shape: node.shape };
      node.type = "small";
      node.id = `cl_fix_${node.idx}`;
      node.name = donor.name;
      node.text = donor.text;
      node.drawback = "";
      node.stats = donor.stats;
      node.weaponStyle = donor.weaponStyle;
      usedIds.add(node.id);
      donor.type = "keystone";
      donor.id = keep.id;
      donor.name = keep.name;
      donor.text = keep.text;
      donor.drawback = keep.drawback;
      donor.stats = keep.stats;
      donor.weaponStyle = keep.weaponStyle;
      donor.shape = keep.shape;
      for (const cluster of clusters) {
        cluster.ids = cluster.ids.map((id) => (id === keep.id ? node.id : id === previousDonorId ? keep.id : id));
      }
    }
  }

  {
    const orient2 = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const arcPieces = [];
    const straight = [];
    const seenEdge = new Set();
    const arcBy = new Map(arcs.map((arc) => [[arc.a, arc.b].sort().join("|"), arc]));
    for (const node of nodes) {
      for (const other of node.adj) {
        if (other < node.idx) continue;
        const key = `${node.idx}|${other}`;
        if (seenEdge.has(key)) continue;
        seenEdge.add(key);
        const arc = arcBy.get([node.id, nodes[other].id].sort().join("|"));
        if (!arc) {
          straight.push([node.idx, other]);
          continue;
        }
        const a0 = Math.atan2(node.y - arc.cy, node.x - arc.cx);
        let sweep = Math.atan2(nodes[other].y - arc.cy, nodes[other].x - arc.cx) - a0;
        while (sweep > Math.PI) sweep -= Math.PI * 2;
        while (sweep < -Math.PI) sweep += Math.PI * 2;
        const pts = [];
        for (let step = 0; step <= 8; step++) {
          const t = a0 + sweep * (step / 8);
          pts.push([arc.cx + Math.cos(t) * arc.r, arc.cy + Math.sin(t) * arc.r]);
        }
        for (let step = 1; step < pts.length; step++) arcPieces.push({ i: node.idx, j: other, x1: pts[step - 1][0], y1: pts[step - 1][1], x2: pts[step][0], y2: pts[step][1] });
      }
    }
    const hit = (ax, ay, bx, by, cx, cy, dx, dy) => {
      const o1 = orient2(ax, ay, bx, by, cx, cy);
      const o2 = orient2(ax, ay, bx, by, dx, dy);
      const o3 = orient2(cx, cy, dx, dy, ax, ay);
      const o4 = orient2(cx, cy, dx, dy, bx, by);
      return o1 * o2 < 0 && o3 * o4 < 0;
    };
    for (const [i, j] of straight) {
      const a = nodes[i];
      const b = nodes[j];
      let bad = arcPieces.some((piece) => piece.i !== i && piece.j !== i && piece.i !== j && piece.j !== j && hit(a.x, a.y, b.x, b.y, piece.x1, piece.y1, piece.x2, piece.y2));
      if (!bad) {
        for (const [u, v] of straight) {
          if (u === i || v === i || u === j || v === j) continue;
          if (hit(a.x, a.y, b.x, b.y, nodes[u].x, nodes[u].y, nodes[v].x, nodes[v].y)) bad = true;
        }
      }
      if (!bad) continue;
      unlink(i, j);
      const seen = reachableFrom(startIdx[homes[0].id]);
      if (seen.size !== nodes.length && !bridge(i, j)) link(i, j);
    }
  }

  {
    const members = clusters.map((cluster) => cluster.ids.map((id) => nodes.find((node) => node.id === id)).filter(Boolean));
    const clusterOf = new Map();
    members.forEach((group, index) => group.forEach((node) => clusterOf.set(node.idx, index)));
    const pointSeg = (px, py, ax, ay, bx, by) => {
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((px - ax) * dx + (py - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    };
    const liveEdges = () => {
      const list = [];
      for (const node of nodes) {
        for (const other of node.adj) {
          if (other < node.idx) continue;
          list.push([node, nodes[other]]);
        }
      }
      return list;
    };
    const crossCount = () => {
      const list = liveEdges();
      const orient3 = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      let count = 0;
      for (let i = 0; i < list.length; i++) {
        const a = list[i][0];
        const b = list[i][1];
        for (let j = i + 1; j < list.length; j++) {
          const c = list[j][0];
          const d = list[j][1];
          if (a === c || a === d || b === c || b === d) continue;
          const o1 = orient3(a.x, a.y, b.x, b.y, c.x, c.y);
          const o2 = orient3(a.x, a.y, b.x, b.y, d.x, d.y);
          const o3 = orient3(c.x, c.y, d.x, d.y, a.x, a.y);
          const o4 = orient3(c.x, c.y, d.x, d.y, b.x, b.y);
          if (o1 * o2 < 0 && o3 * o4 < 0) count += 1;
        }
      }
      return count;
    };
    const snapshot = () => nodes.map((node) => ({ node, x: node.x, y: node.y }));
    const restore = (shot) => { for (const item of shot) { item.node.x = item.x; item.node.y = item.y; } };
    const edgeCrosses = (a, b, c, d) => {
      if (a === c || a === d || b === c || b === d) return false;
      const o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
      return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
    };
    const nudge = (ia, ib, dx, dy) => {
      const shot = snapshot();
      for (const node of members[ia]) { node.x += dx; node.y += dy; }
      if (ib != null) for (const node of members[ib]) { node.x -= dx; node.y -= dy; }
      const touched = new Set();
      for (const index of [ia, ib]) if (index != null) for (const node of members[index]) touched.add(node.idx);
      const all = liveEdges();
      const mine = all.filter(([a, b]) => touched.has(a.idx) || touched.has(b.idx));
      for (const [a, b] of mine) for (const [c, d] of all) if (edgeCrosses(a, b, c, d)) { restore(shot); return false; }
      for (const node of nodes) {
        if (!touched.has(node.idx)) continue;
        const home = clusterOf.get(node.idx);
        for (const [a, b] of all) {
          if (a === node || b === node) continue;
          if (home != null && (clusterOf.get(a.idx) === home || clusterOf.get(b.idx) === home)) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len2 = dx * dx + dy * dy || 1;
          let t = ((node.x - a.x) * dx + (node.y - a.y) * dy) / len2;
          t = Math.max(0, Math.min(1, t));
          if (Math.hypot(node.x - (a.x + t * dx), node.y - (a.y + t * dy)) < EDGE_CLEAR) { restore(shot); return false; }
        }
      }
      for (const node of nodes) {
        if (!touched.has(node.idx)) continue;
        for (const other of nodes) {
          if (other === node) continue;
          const gap = dist(node.x, node.y, other.x, other.y);
        if (gap < MIN - 0.2) { restore(shot); return false; }
        const home = clusterOf.get(node.idx);
        const otherHome = clusterOf.get(other.idx);
        if (home != null && otherHome != null && home !== otherHome && gap < CLUSTER_SEP - 0.4) { restore(shot); return false; }
        const linked = node.adj.includes(other.idx);
        if (!linked && (home == null || otherHome !== home) && gap < EDGE_CLEAR - 0.4) { restore(shot); return false; }
        }
      }
      return true;
    };
    const radialOf = (index) => {
      let x = 0;
      let y = 0;
      for (const node of members[index]) { x += node.x; y += node.y; }
      const len = Math.hypot(x, y) || 1;
      return [x / len, y / len];
    };
    const tryDirs = (a, b, nx, ny, step) => {
      const len = Math.hypot(nx, ny) || 1;
      const ux = nx / len;
      const uy = ny / len;
      const [rax, ray] = radialOf(a);
      const [rbx, rby] = radialOf(b);
      const dirs = [[ux, uy], [rax, ray], [-rbx, -rby], [-uy, ux], [uy, -ux]];
      for (const [dx, dy] of dirs) {
        if (nudge(a, b, dx * step, dy * step)) return true;
      }
      return false;
    };
    const stuck = new Set();
    for (let iter = 0; iter < 180; iter++) {
      let worst = null;
      for (let a = 0; a < members.length; a++) for (let b = a + 1; b < members.length; b++) {
        if (stuck.has(`${a}:${b}`)) continue;
        let nearest = Infinity;
        let nx = 0;
        let ny = 0;
        for (const p of members[a]) for (const q of members[b]) {
          const d = dist(p.x, p.y, q.x, q.y);
          if (d < nearest) { nearest = d; nx = p.x - q.x; ny = p.y - q.y; }
        }
        if (nearest < CLUSTER_SEP - 0.4 && (!worst || CLUSTER_SEP - nearest > worst.need)) worst = { a, b, need: CLUSTER_SEP - nearest, nx, ny };
      }
      if (!worst) break;
      if (!tryDirs(worst.a, worst.b, worst.nx, worst.ny, Math.min(7, worst.need / 2))) stuck.add(`${worst.a}:${worst.b}`);
    }
    for (let iter = 0; iter < 50; iter++) {
      const bounds = members.map((group) => {
        let x = 0;
        let y = 0;
        for (const node of group) { x += node.x; y += node.y; }
        x /= group.length;
        y /= group.length;
        let r = 0;
        for (const node of group) r = Math.max(r, Math.hypot(node.x - x, node.y - y));
        return { x, y, r };
      });
      let worst = null;
      for (let a = 0; a < bounds.length; a++) for (let b = a + 1; b < bounds.length; b++) {
        const gap = Math.hypot(bounds[a].x - bounds[b].x, bounds[a].y - bounds[b].y) - bounds[a].r - bounds[b].r;
        if (gap < CIRCLE_GAP && (!worst || gap < worst.gap)) worst = { a, b, gap, nx: bounds[a].x - bounds[b].x, ny: bounds[a].y - bounds[b].y };
      }
      if (!worst) break;
      if (!tryDirs(worst.a, worst.b, worst.nx, worst.ny, Math.min(7, (CIRCLE_GAP - worst.gap) / 2 + 1))) break;
    }
    const keyStuck = new Set();
    for (let iter = 0; iter < 80; iter++) {
      const keys = [];
      members.forEach((group) => { const key = group.find((node) => node.type === "keystone"); if (key) keys.push(key); });
      let worst = null;
      for (let a = 0; a < keys.length; a++) for (let b = a + 1; b < keys.length; b++) {
        const mark = `${clusterOf.get(keys[a].idx)}:${clusterOf.get(keys[b].idx)}`;
        if (keyStuck.has(mark)) continue;
        const d = dist(keys[a].x, keys[a].y, keys[b].x, keys[b].y);
        if (d < KEY_SEP && (!worst || d < worst.d)) worst = { a: keys[a], b: keys[b], d, mark };
      }
      if (!worst) break;
      const ca = clusterOf.get(worst.a.idx);
      const cb = clusterOf.get(worst.b.idx);
      if (ca == null || cb == null || ca === cb) { keyStuck.add(worst.mark); continue; }
      const tx = -worst.a.y / (Math.hypot(worst.a.x, worst.a.y) || 1);
      const ty = worst.a.x / (Math.hypot(worst.a.x, worst.a.y) || 1);
      const step = Math.min(12, (KEY_SEP - worst.d) / 2);
      if (!tryDirs(ca, cb, -tx, -ty, step) && !tryDirs(ca, cb, tx, ty, step)) keyStuck.add(worst.mark);
    }
    const edgeStuck = new Set();
    for (let iter = 0; iter < 80; iter++) {
      const edgeList = liveEdges();
      let worst = null;
      for (const node of nodes) {
        const home = clusterOf.get(node.idx);
        const mark = home == null ? `n${node.idx}` : `c${home}`;
        if (edgeStuck.has(mark)) continue;
        for (const [a, b] of edgeList) {
          if (a === node || b === node) continue;
          if (home != null && (clusterOf.get(a.idx) === home || clusterOf.get(b.idx) === home)) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len2 = dx * dx + dy * dy || 1;
          let t = ((node.x - a.x) * dx + (node.y - a.y) * dy) / len2;
          t = Math.max(0, Math.min(1, t));
          const d = Math.hypot(node.x - (a.x + t * dx), node.y - (a.y + t * dy));
          if (d < EDGE_CLEAR && (!worst || d < worst.d)) worst = { home, node, mark, d, nx: node.x - (a.x + t * dx), ny: node.y - (a.y + t * dy) };
        }
      }
      if (!worst) break;
      const len = Math.hypot(worst.nx, worst.ny) || 1;
      const step = Math.min(8, EDGE_CLEAR - worst.d);
      const ux = worst.nx / len;
      const uy = worst.ny / len;
      const dirs = [[ux, uy], [-uy, ux], [uy, -ux], [ux * 0.2 - uy, uy * 0.2 + ux]];
      let moved = false;
      for (const [dx, dy] of dirs) {
        if (worst.home == null) {
          const shot = snapshot();
          worst.node.x += dx * step;
          worst.node.y += dy * step;
          let bad = false;
          const all = liveEdges();
          for (const [a, b] of all) {
            if (a !== worst.node && b !== worst.node) continue;
            for (const [c, d] of all) if (edgeCrosses(a, b, c, d)) bad = true;
          }
          for (const other of nodes) if (other !== worst.node && dist(worst.node.x, worst.node.y, other.x, other.y) < MIN - 0.2) bad = true;
          for (const [a, b] of all) {
            if (a === worst.node || b === worst.node) continue;
            if (pointSeg(worst.node.x, worst.node.y, a.x, a.y, b.x, b.y) < EDGE_CLEAR - 0.4) bad = true;
          }
          if (bad) restore(shot);
          else { moved = true; break; }
        } else if (nudge(worst.home, null, dx * step, dy * step)) {
          moved = true;
          break;
        }
      }
      if (!moved && worst.node.type === "small") {
        const shot = snapshot();
        worst.node.x += ux * step;
        worst.node.y += uy * step;
        let bad = false;
        const all = liveEdges();
        for (const other of nodes) {
          if (other !== worst.node && dist(worst.node.x, worst.node.y, other.x, other.y) < MIN - 0.2) bad = true;
          const home = clusterOf.get(worst.node.idx);
          const otherHome = clusterOf.get(other.idx);
          if (home != null && otherHome != null && home !== otherHome && dist(worst.node.x, worst.node.y, other.x, other.y) < CLUSTER_SEP - 0.4) bad = true;
        }
        for (const [a, b] of all) {
          if (a === worst.node || b === worst.node) continue;
          const home = clusterOf.get(worst.node.idx);
          if (home != null && (clusterOf.get(a.idx) === home || clusterOf.get(b.idx) === home)) continue;
          if (pointSeg(worst.node.x, worst.node.y, a.x, a.y, b.x, b.y) < EDGE_CLEAR - 0.4) bad = true;
        }
        for (const [a, b] of all) {
          if (a !== worst.node && b !== worst.node) continue;
          for (const [c, d] of all) if (edgeCrosses(a, b, c, d)) bad = true;
        }
        if (bad) restore(shot);
        else moved = true;
      }
      if (!moved) edgeStuck.add(worst.mark);
    }

  }


  {
    const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const crosses = (a, b, c, d) => a !== c && a !== d && b !== c && b !== d && orient(a.x, a.y, b.x, b.y, c.x, c.y) * orient(a.x, a.y, b.x, b.y, d.x, d.y) < 0 && orient(c.x, c.y, d.x, d.y, a.x, a.y) * orient(c.x, c.y, d.x, d.y, b.x, b.y) < 0;
    const clusterOf = new Map();
    clusters.forEach((cluster, index) => cluster.ids.forEach((id) => {
      const node = nodes.find((entry) => entry.id === id);
      if (node) clusterOf.set(node.idx, index);
    }));
    const edgesOf = () => {
      const list = [];
      for (const node of nodes) for (const other of node.adj) if (other > node.idx) list.push([node, nodes[other]]);
      return list;
    };
    for (let pass = 0; pass < 40; pass++) {
      const edges = edgesOf();
      let moved = false;
      for (const node of nodes) {
        const home = clusterOf.get(node.idx);
        let worst = null;
        for (const [a, b] of edges) {
          if (a === node || b === node) continue;
          if (home != null && (clusterOf.get(a.idx) === home || clusterOf.get(b.idx) === home)) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len2 = dx * dx + dy * dy || 1;
          let t = ((node.x - a.x) * dx + (node.y - a.y) * dy) / len2;
          t = Math.max(0, Math.min(1, t));
          const d = Math.hypot(node.x - (a.x + t * dx), node.y - (a.y + t * dy));
          if (d < EDGE_CLEAR - 0.2 && (!worst || d < worst.d)) worst = { d, x: a.x + t * dx, y: a.y + t * dy };
        }
        if (!worst) continue;
        let nx = node.x - worst.x;
        let ny = node.y - worst.y;
        let nlen = Math.hypot(nx, ny);
        if (nlen < 0.5) { nx = 1; ny = 0; nlen = 1; }
        const push = Math.min(8, EDGE_CLEAR - worst.d + 0.6);
        const dirs = [[nx / nlen, ny / nlen], [-ny / nlen, nx / nlen], [ny / nlen, -nx / nlen]];
        const old = { x: node.x, y: node.y };
        let placed = false;
        for (const [dx, dy] of dirs) {
          const x = old.x + dx * push;
          const y = old.y + dy * push;
          let bad = false;
          for (const other of nodes) {
            if (other === node) continue;
            const gap = Math.hypot(x - other.x, y - other.y);
            if (gap < MIN - 0.2) bad = true;
            const otherHome = clusterOf.get(other.idx);
            if (home != null && otherHome != null && home !== otherHome && gap < CLUSTER_SEP - 0.4) bad = true;
          }
          if (bad) continue;
          node.x = x;
          node.y = y;
          const now = edgesOf();
          for (const [a, b] of now) {
            if (a !== node && b !== node) continue;
            for (const [c, d] of now) if (crosses(a, b, c, d)) bad = true;
          }
          if (bad) { node.x = old.x; node.y = old.y; continue; }
          placed = true;
          break;
        }
        if (!placed) continue;
        moved = true;
      }
      if (!moved) break;
    }
  }

  {
    const minHop = new Map();
    for (const home of homes) {
      const map = distancesFrom(startIdx[home.id]).distMap;
      for (const [idx, hop] of map) if (!minHop.has(idx) || hop < minHop.get(idx)) minHop.set(idx, hop);
    }
    const donors = nodes.filter((node) => node.type === "small" && node.adj.length === 1 && (minHop.get(node.idx) ?? 0) >= 20 && (minHop.get(node.idx) ?? 99) <= 26);
    const occupied = (donor) => clusters.some((cluster) => cluster.ids.includes(donor.id) && cluster.ids.some((id) => nodes.some((entry) => entry.id === id && entry.type === "keystone")));
    for (const node of nodes.filter((entry) => entry.type === "keystone")) {
      const hop = minHop.get(node.idx) ?? 99;
      if (hop >= 20 && hop <= 26) continue;
      const placed = nodes.filter((entry) => entry.type === "keystone" && entry !== node);
      let donor = null;
      let bestD = -1;
      for (const candidate of donors) {
        if (occupied(candidate)) continue;
        const gap = placed.reduce((min, key) => Math.min(min, dist(candidate.x, candidate.y, key.x, key.y)), 9999);
        if (gap > bestD) { bestD = gap; donor = candidate; }
      }
      if (!donor || bestD < 120) continue;
      donors.splice(donors.indexOf(donor), 1);
      const previousDonorId = donor.id;
      const keep = { id: node.id, name: node.name, text: node.text, drawback: node.drawback, stats: node.stats, weaponStyle: node.weaponStyle, shape: node.shape };
      node.type = "small";
      node.id = `cl_last_${node.idx}`;
      node.name = donor.name;
      node.text = donor.text;
      node.drawback = "";
      node.stats = donor.stats;
      node.weaponStyle = donor.weaponStyle;
      usedIds.add(node.id);
      donor.type = "keystone";
      donor.id = keep.id;
      donor.name = keep.name;
      donor.text = keep.text;
      donor.drawback = keep.drawback;
      donor.stats = keep.stats;
      donor.weaponStyle = keep.weaponStyle;
      donor.shape = keep.shape;
      for (const cluster of clusters) {
        cluster.ids = cluster.ids.map((id) => (id === keep.id ? node.id : id === previousDonorId ? keep.id : id));
      }
    }
  }

  for (const key of Object.keys(shapes)) delete shapes[key];
  for (const cluster of clusters) shapes[cluster.shape] = (shapes[cluster.shape] || 0) + 1;

  let edgeCount = 0;
  for (const node of nodes) edgeCount += node.adj.length;
  const travelCount = nodes.filter((node) => node.type === "travel").length;
  const layout = {
    nodes: nodes.length,
    edges: edgeCount / 2,
    clusters: clusters.length,
    shapes,
    travel: travelCount,
    medallion: MEDALLION,
    arcs,
    clusterNodes: clusters.map(({ shape, ids }) => ({ shape, ids })),
  };
  return { nodes, wheels: [], starts: homes.map((home) => startIdx[home.id]), layout };
}

export { buildDisk, MEDALLION };
