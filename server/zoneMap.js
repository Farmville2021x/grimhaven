// One map per zone. Combat zones are not filled squares.
// Each theme has its own rooms, corridors, and dead ends.
// The layout is hand-authored and the seed only jitters bends and decorations,
// so the same zone always builds the same map.
// Gates stay where they were: a golden arch on the edge, arrival just inside.
// A checkpoint (wayside shrine) sits near the way in.

import { T, TILE_SIZE, isSolid } from "../shared/tiles.js";
import { mulberry32 } from "../shared/rng.js";
import { buildTown } from "./map.js";
import { buildGraveyard } from "./graveyard.js";
import { buildNorthRoad } from "./northroad.js";
import { buildCrypt } from "./crypt.js";
import { buildBarrow } from "./barrow.js";
import { buildMill } from "./mill.js";
import { buildGallows } from "./gallows.js";
import { buildPilgrim } from "./pilgrim.js";
import { buildGibbet } from "./gibbet.js";
import { dressChapel } from "./chapel.js";

export function buildZoneMap(spec) {
  if (!spec) throw new Error("Missing zone.");
  if (spec.theme === "town" || spec.kind === "town") return buildTown(spec);
  if (spec.theme === "graveyard") {
    const built = buildGraveyard(spec);
    const issues = auditReachability(built);
    if (issues.length) {
      throw new Error(`Zone "${spec.id}" has unreachable ground: ${issues.join("; ")}`);
    }
    return built;
  }
  if (spec.theme === "road") {
    const built = buildNorthRoad(spec);
    const issues = auditReachability(built);
    if (issues.length) {
      throw new Error(`Zone "${spec.id}" has unreachable ground: ${issues.join("; ")}`);
    }
    return built;
  }
  if (spec.theme === "crypt") {
    const built = buildCrypt(spec);
    const issues = auditReachability(built);
    if (issues.length) {
      throw new Error(`Zone "${spec.id}" has unreachable ground: ${issues.join("; ")}`);
    }
    return built;
  }
  if (spec.theme === "barrow") {
    const built = buildBarrow(spec);
    const issues = auditReachability(built);
    if (issues.length) {
      throw new Error(`Zone "${spec.id}" has unreachable ground: ${issues.join("; ")}`);
    }
    return built;
  }
  if (spec.theme === "mill") {
    const built = buildMill(spec);
    const issues = auditReachability(built);
    if (issues.length) {
      throw new Error(`Zone "${spec.id}" has unreachable ground: ${issues.join("; ")}`);
    }
    return built;
  }
  if (spec.theme === "gallows") {
    const built = buildGallows(spec);
    const issues = auditReachability(built);
    if (issues.length) {
      throw new Error(`Zone "${spec.id}" has unreachable ground: ${issues.join("; ")}`);
    }
    return built;
  }
  if (spec.theme === "pilgrim") {
    const built = buildPilgrim(spec);
    const issues = auditReachability(built);
    if (issues.length) {
      throw new Error(`Zone "${spec.id}" has unreachable ground: ${issues.join("; ")}`);
    }
    return built;
  }
  if (spec.theme === "gibbet") {
    const built = buildGibbet(spec);
    const issues = auditReachability(built);
    if (issues.length) {
      throw new Error(`Zone "${spec.id}" has unreachable ground: ${issues.join("; ")}`);
    }
    return built;
  }
  const cols = spec.cols;
  const rows = spec.rows;
  if (!(cols >= 8) || !(rows >= 8)) throw new Error(`Zone "${spec.id}" needs cols and rows.`);
  const recipe = RECIPES[spec.theme];
  if (!recipe) throw new Error(`Zone "${spec.id}" has no layout for theme "${spec.theme}".`);
  const rng = mulberry32(spec.seed || 1);
  const built = buildFromRecipe(spec, recipe, rng, cols, rows);
  const floor = recipe.link || recipe.floor;
  const origin = firstArrival(built) || { col: Math.floor(cols / 2), row: Math.floor(rows / 2) };
  const goals = goalList(built);
  ensurePaths(built.tiles, cols, rows, origin, goals, floor);
  reopenGates(built, floor);
  let issues = auditReachability(built);
  if (issues.length) {
    ensurePaths(built.tiles, cols, rows, origin, goals, floor);
    reopenGates(built, floor);
    issues = auditReachability(built);
  }
  if (issues.length) {
    throw new Error(`Zone "${spec.id}" has unreachable ground: ${issues.join("; ")}`);
  }
  if (spec.theme === "chapel") dressChapel(built, spec);
  return built;
}

// Reports packs, gates, the shrine, and the boss that are not on reachable ground.
export function auditReachability(built) {
  const issues = [];
  const { tiles, cols, rows } = built;
  const origin = firstArrival(built);
  if (!origin) {
    issues.push("no entrance");
    return issues;
  }
  if (!walkable(tiles, cols, origin.col, origin.row)) issues.push("entrance is blocked");
  const seen = reachableMask(tiles, cols, rows, origin);
  const check = (kind, col, row) => {
    if (col == null || row == null) {
      issues.push(`${kind} is missing`);
      return;
    }
    if (!walkable(tiles, cols, col, row)) {
      issues.push(`${kind} is not walkable at ${col},${row}`);
      return;
    }
    if (!seen[row * cols + col]) issues.push(`${kind} cannot be reached at ${col},${row}`);
  };
  for (const [id, spot] of Object.entries(built.entrances || {})) check(`entrance ${id}`, spot.col, spot.row);
  (built.packSpots || []).forEach((spot, index) => check(`pack ${index}`, spot.col, spot.row));
  for (const ex of built.exits || []) {
    check(`exit ${ex.id}`, ex.col + Math.floor(ex.w / 2), ex.row + Math.floor(ex.h / 2));
    const arrival = built.entrances?.[ex.id];
    if (!arrival) continue;
    const onExit = arrival.col >= ex.col && arrival.col < ex.col + ex.w && arrival.row >= ex.row && arrival.row < ex.row + ex.h;
    if (onExit) issues.push(`entrance ${ex.id} sits on its own exit`);
  }
  if (built.checkpoint) {
    check("checkpoint", built.checkpoint.col, built.checkpoint.row);
    const onExit = (built.exits || []).some(
      (ex) =>
        built.checkpoint.col >= ex.col &&
        built.checkpoint.col < ex.col + ex.w &&
        built.checkpoint.row >= ex.row &&
        built.checkpoint.row < ex.row + ex.h,
    );
    if (onExit) issues.push("checkpoint sits on an exit");
  } else if (!built.town) {
    issues.push("checkpoint is missing");
  }
  if (built.boss) {
    check("boss", built.boss.col, built.boss.row);
    let open = 0;
    let total = 0;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        if (Math.hypot(dx, dy) > 4) continue;
        total += 1;
        if (walkable(tiles, cols, built.boss.col + dx, built.boss.row + dy)) open += 1;
      }
    }
    if (open < total * 0.8) issues.push("boss arena is cramped");
  }
  return issues;
}

const RECIPES = {
  road: {
    shape: "Winding road along a river, with a bridge chokepoint",
    fill: T.WALL,
    floor: T.GRASS,
    link: T.PATH,
    linkWidth: 4,
    room: [11, 9],
    bends: 1,
    bridge: ["E", "F"],
    woods: true,
    start: "S",
    end: "X",
    nodes: [
      room("S", 0.5, 0.08, { pack: false, w: 14, h: 10 }),
      room("A", 0.36, 0.16),
      room("B", 0.24, 0.26),
      room("C", 0.12, 0.2, { w: 10, h: 8 }),
      room("D", 0.34, 0.36),
      room("E", 0.46, 0.28),
      room("F", 0.66, 0.46, { pack: false, w: 8, h: 8 }),
      room("G", 0.78, 0.52),
      room("H", 0.9, 0.62, { w: 10, h: 8 }),
      room("I", 0.62, 0.58),
      room("J", 0.46, 0.68),
      room("K", 0.28, 0.74),
      room("L", 0.12, 0.86, { w: 10, h: 8 }),
      room("M", 0.4, 0.84),
      room("N", 0.58, 0.8),
      room("O", 0.76, 0.74),
      room("X", 0.92, 0.52, { pack: false, w: 12, h: 10 }),
    ],
    links: [
      ["S", "A"], ["A", "B"], ["B", "D"], ["D", "E"], ["E", "F"], ["F", "G"], ["G", "I"],
      ["I", "J"], ["J", "K"], ["K", "M"], ["M", "N"], ["N", "O"], ["O", "X"],
      ["B", "C"], ["G", "H"], ["K", "L"],
    ],
  },
  gallows: {
    shape: "A twisting road through thick woods",
    fill: T.WALL,
    floor: T.GRASS,
    link: T.PATH,
    linkWidth: 3,
    room: [11, 9],
    bends: 2,
    woods: true,
    ropes: true,
    choke: [["E", "F", 2]],
    start: "S",
    end: "X",
    nodes: [
      room("S", 0.08, 0.48, { pack: false, w: 12, h: 12 }),
      room("A", 0.22, 0.3),
      room("B", 0.1, 0.14, { w: 10, h: 8 }),
      room("C", 0.36, 0.18),
      room("D", 0.48, 0.32),
      room("E", 0.34, 0.46),
      room("F", 0.2, 0.62),
      room("G", 0.1, 0.82, { w: 10, h: 8 }),
      room("H", 0.38, 0.74),
      room("I", 0.54, 0.62),
      room("J", 0.68, 0.46),
      room("K", 0.82, 0.3),
      room("L", 0.92, 0.16, { w: 8, h: 8 }),
      room("M", 0.78, 0.64),
      room("N", 0.6, 0.8),
      room("O", 0.8, 0.84),
      room("X", 0.92, 0.5, { pack: false, w: 12, h: 10 }),
    ],
    links: [
      ["S", "A"], ["A", "C"], ["C", "D"], ["D", "E"], ["E", "F"], ["F", "H"], ["H", "I"], ["I", "J"], ["J", "K"], ["K", "X"],
      ["A", "B"], ["F", "G"], ["K", "L"], ["J", "M"], ["I", "N"], ["N", "O"],
    ],
  },
  pilgrim: {
    shape: "A ruined waystation with a sprawling camp",
    fill: T.WALL,
    floor: T.GRASS,
    link: T.PATH,
    linkWidth: 3,
    room: [12, 10],
    bends: 1,
    ruins: ["A", "C", "D"],
    fires: ["B", "E", "G", "I", "L", "M", "N", "O"],
    boss: "F",
    bossRadius: 8,
    woods: true,
    start: "S",
    end: "X",
    nodes: [
      room("S", 0.08, 0.5, { pack: false, w: 12, h: 12 }),
      room("A", 0.22, 0.42),
      room("B", 0.2, 0.2, { w: 12, h: 10 }),
      room("C", 0.36, 0.48),
      room("D", 0.36, 0.26),
      room("E", 0.5, 0.16, { w: 12, h: 10 }),
      room("F", 0.5, 0.64, { pack: false, w: 18, h: 16 }),
      room("G", 0.32, 0.78, { w: 12, h: 10 }),
      room("H", 0.64, 0.42),
      room("I", 0.76, 0.22, { w: 12, h: 10 }),
      room("J", 0.7, 0.62),
      room("K", 0.84, 0.4),
      room("L", 0.9, 0.2, { w: 10, h: 8 }),
      room("M", 0.86, 0.7, { w: 12, h: 10 }),
      room("N", 0.18, 0.7, { w: 12, h: 10 }),
      room("O", 0.52, 0.86, { w: 12, h: 10 }),
      room("X", 0.92, 0.5, { pack: false, w: 12, h: 12 }),
    ],
    links: [
      ["S", "A"], ["A", "C"], ["C", "H"], ["H", "K"], ["K", "X"],
      ["A", "B"], ["A", "N"], ["C", "D"], ["D", "E"], ["C", "F"], ["F", "G"], ["F", "O"],
      ["H", "I"], ["I", "L"], ["H", "J"], ["J", "M"],
    ],
  },
  gibbet: {
    shape: "Open fields broken up by hedges and gibbets",
    fill: T.WALL,
    floor: T.GRASS,
    link: T.GRASS,
    linkWidth: 2,
    room: [16, 12],
    bends: 0,
    woods: true,
    gibbets: true,
    start: "S",
    end: "X",
    nodes: [
      room("S", 0.1, 0.4, { pack: false, w: 12, h: 12 }),
      room("A", 0.26, 0.24),
      room("B", 0.1, 0.12, { w: 12, h: 10 }),
      room("C", 0.46, 0.16),
      room("D", 0.66, 0.24),
      room("E", 0.86, 0.14, { w: 12, h: 10 }),
      room("F", 0.28, 0.46),
      room("G", 0.48, 0.42),
      room("H", 0.68, 0.48),
      room("I", 0.88, 0.4, { w: 12, h: 10 }),
      room("J", 0.14, 0.66, { w: 12, h: 10 }),
      room("K", 0.34, 0.7),
      room("L", 0.56, 0.68),
      room("M", 0.78, 0.72),
      room("N", 0.22, 0.88, { w: 12, h: 10 }),
      room("O", 0.48, 0.86),
      room("P", 0.74, 0.88, { w: 12, h: 10 }),
      room("X", 0.5, 0.96, { pack: false, w: 14, h: 8 }),
    ],
    links: [
      ["S", "F"], ["F", "A"], ["A", "B"], ["A", "C"], ["C", "D"], ["D", "E"], ["D", "H"],
      ["H", "I"], ["H", "G"], ["G", "L"], ["F", "K"], ["F", "J"], ["K", "N"], ["L", "O"], ["L", "M"], ["M", "P"], ["O", "X"],
    ],
  },
  crypt: {
    shape: "Crypt rooms and corridors, with the Warden in an east arena",
    fill: T.WALL,
    floor: T.CRYPT,
    link: T.CRYPT,
    linkWidth: 2,
    room: [10, 8],
    bends: 0,
    boss: "BOSS",
    bossRadius: 8,
    torches: true,
    graves: true,
    start: "S",
    end: "BOSS",
    nodes: [
      room("S", 0.14, 0.5, { pack: false, w: 12, h: 10 }),
      room("A", 0.3, 0.28),
      room("B", 0.12, 0.22, { w: 8, h: 8 }),
      room("C", 0.3, 0.5),
      room("D", 0.3, 0.74),
      room("E", 0.12, 0.8, { w: 8, h: 8 }),
      room("F", 0.48, 0.22),
      room("G", 0.48, 0.48),
      room("H", 0.48, 0.76),
      room("I", 0.66, 0.28),
      room("J", 0.66, 0.52),
      room("K", 0.66, 0.76),
      room("L", 0.82, 0.22, { w: 8, h: 8 }),
      room("BOSS", 0.8, 0.52, { pack: false, w: 18, h: 16 }),
    ],
    links: [
      ["S", "C"], ["C", "A"], ["A", "B"], ["C", "D"], ["D", "E"], ["A", "F"], ["C", "G"], ["D", "H"],
      ["F", "I"], ["G", "J"], ["H", "K"], ["I", "J"], ["J", "K"], ["J", "BOSS"], ["I", "L"],
    ],
  },
  mill: {
    shape: "Mill rooms and wooden corridors, with a dried riverbed and a fallen wheel",
    fill: T.WALL,
    floor: T.PATH,
    link: T.PATH,
    linkWidth: 2,
    room: [10, 8],
    bends: 0,
    arena: "WHEEL",
    bossRadius: 8,
    water: true,
    torches: true,
    start: "S",
    end: "WHEEL",
    nodes: [
      room("S", 0.12, 0.58, { pack: false, w: 12, h: 10 }),
      room("A", 0.28, 0.74),
      room("B", 0.12, 0.84, { w: 8, h: 8 }),
      room("C", 0.28, 0.4),
      room("D", 0.12, 0.24, { w: 8, h: 8 }),
      room("E", 0.46, 0.26),
      room("F", 0.46, 0.52),
      room("G", 0.46, 0.76),
      room("H", 0.64, 0.32),
      room("I", 0.64, 0.58),
      room("J", 0.8, 0.2, { w: 8, h: 8 }),
      room("K", 0.64, 0.8),
      room("L", 0.82, 0.76, { w: 8, h: 8 }),
      room("WHEEL", 0.82, 0.48, { pack: false, w: 18, h: 16 }),
    ],
    links: [
      ["S", "A"], ["A", "B"], ["S", "C"], ["C", "D"], ["C", "F"], ["F", "E"], ["F", "G"], ["F", "I"],
      ["E", "H"], ["H", "J"], ["I", "K"], ["K", "L"], ["I", "WHEEL"],
    ],
  },
  chapel: {
    shape: "Side chapels off a nave, with the knight in a south arena",
    fill: T.WALL,
    floor: T.CRYPT,
    link: T.CRYPT,
    linkWidth: 3,
    room: [10, 8],
    bends: 0,
    boss: "BOSS",
    bossRadius: 8,
    ropes: true,
    gibbets: true,
    torches: true,
    choke: [["K", "BOSS", 2]],
    start: "S",
    end: "BOSS",
    nodes: [
      room("S", 0.5, 0.1, { pack: false, w: 14, h: 10 }),
      room("A", 0.5, 0.22),
      room("B", 0.26, 0.16, { w: 8, h: 8 }),
      room("C", 0.74, 0.18, { w: 8, h: 8 }),
      room("D", 0.32, 0.34, { w: 8, h: 8 }),
      room("E", 0.68, 0.36, { w: 8, h: 8 }),
      room("F", 0.5, 0.46),
      room("G", 0.18, 0.48, { w: 8, h: 8 }),
      room("H", 0.82, 0.5, { w: 8, h: 8 }),
      room("I", 0.32, 0.6),
      room("J", 0.68, 0.62),
      room("K", 0.5, 0.7),
      room("L", 0.22, 0.74, { w: 8, h: 8 }),
      room("BOSS", 0.5, 0.88, { pack: false, w: 20, h: 14 }),
    ],
    links: [
      ["S", "A", 3], ["A", "F", 3], ["F", "K", 3], ["K", "BOSS", 2],
      ["A", "B", 2], ["A", "C", 2], ["F", "D", 2], ["F", "E", 2], ["F", "G", 2], ["F", "H", 2],
      ["K", "I", 2], ["K", "J", 2], ["K", "L", 2],
    ],
  },
};

function room(id, nx, ny, extra) {
  return { id, nx, ny, pack: true, ...(extra || {}) };
}

function buildFromRecipe(spec, recipe, rng, cols, rows) {
  const tiles = new Array(cols * rows).fill(recipe.fill);
  const set = painter(tiles, cols, rows);
  const gates = (spec.gates || []).map((gate) => placeGate(gate, cols, rows));
  const nodes = recipe.nodes.map((node) => ({ ...node, ...at(node.nx, node.ny, cols, rows) }));
  const byId = Object.fromEntries(nodes.map((node) => [node.id, node]));
  const packCount = nodes.filter((node) => node.pack).length;
  const wanted = spec.packs?.count || 0;
  if (packCount !== wanted) {
    throw new Error(`Zone "${spec.id}" layout has ${packCount} pack rooms and the data asks for ${wanted}.`);
  }
  for (const node of nodes) {
    const w = node.w || recipe.room[0];
    const h = node.h || recipe.room[1];
    node.w = w;
    node.h = h;
    carveRoom(set, node.col, node.row, w, h, recipe.floor);
  }
  const choke = new Set((recipe.choke || []).map((link) => `${link[0]}>${link[1]}`));
  for (const link of recipe.links) {
    const from = byId[link[0]];
    const to = byId[link[1]];
    if (!from || !to) throw new Error(`Zone "${spec.id}" has a broken corridor ${link[0]}-${link[1]}.`);
    const width = choke.has(`${link[0]}>${link[1]}`) ? link[2] || 2 : link[2] || recipe.linkWidth;
    const bends = width <= 2 ? 0 : recipe.bends || 0;
    carveWinding(tiles, cols, rows, from, to, recipe.link || recipe.floor, width, rng, bends);
  }
  if (recipe.bridge) carveBridgeGap(tiles, cols, rows, byId[recipe.bridge[0]], byId[recipe.bridge[1]]);
  for (const id of recipe.mausoleums || []) carveMausoleum(set, tiles, cols, rows, byId[id], byId[parentOf(recipe, id)], recipe.floor);
  for (const id of recipe.ruins || []) ruinWalls(set, tiles, cols, byId[id], recipe.floor);
  if (recipe.mounds) stampMounds(set, tiles, cols, rows, nodes);
  if (recipe.water) paintMillWater(tiles, cols, rows, nodes, recipe.floor);
  const arenaId = recipe.boss || recipe.arena;
  let boss = null;
  if (arenaId && byId[arenaId]) {
    const arena = byId[arenaId];
    clearDisk(set, arena.col, arena.row, recipe.bossRadius || 7, recipe.floor, cols, rows);
    if (spec.boss) {
      boss = { col: arena.col, row: arena.row };
      placePillars(set, tiles, cols, rows, arena, recipe.floor);
    }
  }

  const entry = gates.find((gate) => !gate.forward) || gates[0];
  const exitGate = gates.find((gate) => gate.forward) || gates[gates.length - 1];
  const start = byId[recipe.start];
  const end = byId[recipe.end];
  const road = recipe.link || recipe.floor;
  if (entry && start) carveOrtho(tiles, cols, rows, start, entry.arrival, road, 3);
  if (exitGate && end && exitGate !== entry) carveOrtho(tiles, cols, rows, end, exitGate.arrival, road, 3);
  for (const gate of gates) {
    if (entry && start && gate === entry) carveOrtho(tiles, cols, rows, entry.arrival, gate.center, T.BRIDGE, 3);
    if (exitGate && end && gate === exitGate) carveOrtho(tiles, cols, rows, end, gate.center, T.BRIDGE, 3);
    fillRect(set, gate.col, gate.row, gate.w, gate.h, T.BRIDGE);
  }

  border(set, cols, rows);
  for (const gate of gates) fillRect(set, gate.col, gate.row, gate.w, gate.h, T.BRIDGE);

  const origin = entry ? entry.arrival : { col: start.col, row: start.row };
  let packSpots = nodes.filter((node) => node.pack).map((node) => snapWalkable(tiles, cols, rows, node.col, node.row));
  packSpots.sort((a, b) => Math.hypot(a.col - origin.col, a.row - origin.row) - Math.hypot(b.col - origin.col, b.row - origin.row));
  for (const spot of packSpots) clearDisk(set, spot.col, spot.row, 3, recipe.floor, cols, rows);

  const next = nodes.find((node) => node.pack) || end || start;
  let shrine = shrineSpot(start, next, cols, rows);
  shrine = snapWalkable(tiles, cols, rows, shrine.col, shrine.row);
  clearDisk(set, shrine.col, shrine.row, 2, recipe.floor, cols, rows);
  const checkpoint = { col: shrine.col, row: shrine.row, ...px(shrine) };

  if (recipe.graves) paintGraves(tiles, cols, rows, nodes.filter((node) => node.pack), recipe.floor, rng);
  if (recipe.woods) plantEdgeTrees(tiles, cols, rows, rng, packSpots, shrine);

  const props = gateProps(spec, gates);
  props.push({ kind: "shrine", ...px(shrine) });
  props.push({
    kind: "sign",
    ...px({ col: clamp(shrine.col + 2, 2, cols - 3), row: shrine.row }),
    text: "A wayside shrine.\nWalk up to it and it remembers you.\nIf you fall, you wake here.",
  });
  if (entry) {
    props.push({ kind: "sign", ...px(entry.arrival), text: spec.blurb || spec.name });
  }
  if (recipe.torches) {
    for (const node of nodes) {
      if (props.length > 48) break;
      props.push({ kind: "torch", ...px({ col: node.col - 2, row: node.row - 2 }) });
    }
  }
  if (recipe.ropes) props.push(...along(tiles, cols, rows, recipe.link || recipe.floor, "rope", 18));
  if (recipe.gibbets) {
    for (const node of nodes.filter((node) => node.pack).slice(0, 8)) {
      props.push({ kind: "gibbet", ...px({ col: node.col + 3, row: node.row - 2 }) });
    }
  }
  for (const id of recipe.fires || []) {
    const node = byId[id];
    if (node) props.push({ kind: "fire", ...px(node) });
  }
  if (boss && spec.boss === "crypt_warden") {
    props.push({
      kind: "sign",
      ...px({ col: boss.col, row: Math.max(2, boss.row - 6) }),
      text: "Crypt of the Warden.\nDodge the red circle. Pillars block the bolts.",
    });
  }
  if (boss && spec.boss === "old_tom") {
    props.push({
      kind: "sign",
      ...px({ col: Math.max(2, boss.col - 6), row: Math.max(2, boss.row - 5) }),
      text: "Old Tom the Gravedigger.\nHe swings a shovel in a wide arc\nand digs the dead back up.\nKill the risen ones first.",
    });
  }
  if (boss && spec.boss === "gallows_knight") {
    props.push({
      kind: "sign",
      ...px({ col: boss.col, row: Math.max(2, boss.row - 6) }),
      text: "The Gallows Knight.\nCircles mark falling cages.\nA line on the floor is the noose. Step off it.",
    });
  }
  if (recipe.arena && byId[recipe.arena]) {
    props.push({ kind: "sign", ...px(byId[recipe.arena]), text: "The wheel room.\nThe drowned still work." });
  }

  for (const gate of gates) fillRect(set, gate.col, gate.row, gate.w, gate.h, T.BRIDGE);
  return finish(spec, cols, rows, tiles, gates, props, boss, packSpots, checkpoint, recipe.shape);
}

function parentOf(recipe, id) {
  for (const link of recipe.links) {
    if (link[1] === id) return link[0];
    if (link[0] === id) return link[1];
  }
  return recipe.start;
}

function shrineSpot(start, next, cols, rows) {
  const dx = (next?.col || start.col) - start.col;
  const dy = (next?.row || start.row) - start.row;
  const len = Math.hypot(dx, dy) || 1;
  const side = 4;
  return {
    col: clamp(Math.round(start.col + (dx / len) * 2 + (-dy / len) * side), 3, cols - 4),
    row: clamp(Math.round(start.row + (dy / len) * 2 + (dx / len) * side), 3, rows - 4),
  };
}

function at(nx, ny, cols, rows) {
  const margin = 12;
  return {
    col: clamp(Math.round(margin + nx * (cols - margin * 2)), 6, cols - 7),
    row: clamp(Math.round(margin + ny * (rows - margin * 2)), 6, rows - 7),
  };
}

function carveRoom(set, col, row, w, h, floor) {
  const x = col - Math.floor(w / 2);
  const y = row - Math.floor(h / 2);
  fillRect(set, x, y, w, h, floor);
  const notch = w >= 12 ? 2 : 1;
  for (let i = 0; i < notch; i++) {
    set(x + i, y, T.WALL);
    set(x + w - 1 - i, y, T.WALL);
    set(x + i, y + h - 1, T.WALL);
    set(x + w - 1 - i, y + h - 1, T.WALL);
    set(x, y + i, T.WALL);
    set(x + w - 1, y + i, T.WALL);
    set(x, y + h - 1 - i, T.WALL);
    set(x + w - 1, y + h - 1 - i, T.WALL);
  }
}

function carveMausoleum(set, tiles, cols, rows, room, parent, floor) {
  if (!room) return;
  const w = 8;
  const h = 7;
  const x = room.col - 4;
  const y = room.row - 3;
  for (let col = x; col < x + w; col++) {
    set(col, y, T.WALL);
    set(col, y + h - 1, T.WALL);
  }
  for (let row = y; row < y + h; row++) {
    set(x, row, T.WALL);
    set(x + w - 1, row, T.WALL);
  }
  fillRect(set, x + 1, y + 1, w - 2, h - 2, floor);
  const toward = parent || room;
  const horizontal = Math.abs(toward.col - room.col) >= Math.abs(toward.row - room.row);
  if (horizontal) {
    const doorCol = toward.col < room.col ? x : x + w - 1;
    set(doorCol, room.row, floor);
    set(doorCol, room.row - 1, floor);
  } else {
    const doorRow = toward.row < room.row ? y : y + h - 1;
    set(room.col, doorRow, floor);
    set(room.col - 1, doorRow, floor);
  }
  if (parent) carveOrtho(tiles, cols, rows, room, parent, floor, 2);
}

function ruinWalls(set, tiles, cols, room, floor) {
  if (!room) return;
  const row = room.row;
  for (let col = room.col - 4; col <= room.col + 4; col++) {
    if (Math.abs(col - room.col) <= 1) continue;
    if (tiles[row * cols + col] === floor) set(col, row, T.WALL);
  }
  const col = room.col + 3;
  for (let y = room.row - 3; y <= room.row + 3; y++) {
    if (Math.abs(y - room.row) <= 1) continue;
    if (col > 1 && col < cols - 1 && tiles[y * cols + col] === floor) set(col, y, T.WALL);
  }
}

function stampMounds(set, tiles, cols, rows, nodes) {
  const spots = [
    [0.3, 0.18], [0.58, 0.22], [0.18, 0.48], [0.48, 0.5], [0.72, 0.42], [0.4, 0.88], [0.84, 0.7],
  ];
  for (const [nx, ny] of spots) {
    const center = at(nx, ny, cols, rows);
    if (nodes.some((node) => Math.hypot(node.col - center.col, node.row - center.row) < 8)) continue;
    for (let y = center.row - 5; y <= center.row + 5; y++) {
      for (let x = center.col - 5; x <= center.col + 5; x++) {
        const dist = Math.hypot(x - center.col, y - center.row);
        if (dist < 3.2 || dist > 5.1) continue;
        if (y > center.row && Math.abs(x - center.col) <= 1) continue;
        if (x <= 1 || y <= 1 || x >= cols - 2 || y >= rows - 2) continue;
        const tile = tiles[y * cols + x];
        if (tile === T.BRIDGE) continue;
        set(x, y, T.WALL);
      }
    }
  }
}

function paintMillWater(tiles, cols, rows, nodes, floor) {
  for (const node of nodes) {
    if (!node.pack) continue;
    const pools = [
      [node.col - 3, node.row - 2],
      [node.col + 2, node.row + 2],
    ];
    for (const [col, row] of pools) {
      if (col <= 1 || row <= 1 || col >= cols - 2 || row >= rows - 2) continue;
      if (Math.hypot(col - node.col, row - node.row) < 2) continue;
      if (tiles[row * cols + col] === floor) tiles[row * cols + col] = T.WATER;
    }
  }
}

function placePillars(set, tiles, cols, rows, arena, floor) {
  const pillars = [
    [arena.col - 5, arena.row - 4],
    [arena.col + 5, arena.row - 4],
    [arena.col - 5, arena.row + 4],
    [arena.col + 5, arena.row + 4],
  ];
  for (const [col, row] of pillars) {
    if (tiles[row * cols + col] === floor) set(col, row, T.WALL);
  }
}

function carveBridgeGap(tiles, cols, rows, a, b) {
  if (!a || !b) return;
  const dx = b.col - a.col;
  const dy = b.row - a.row;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const mx = (a.col + b.col) / 2;
  const my = (a.row + b.row) / 2;
  for (let along = -2; along <= 2; along++) {
    for (let side = -26; side <= 26; side++) {
      if (Math.abs(side) <= 1) continue;
      const col = Math.round(mx + ux * along + px * side);
      const row = Math.round(my + uy * along + py * side);
      if (col <= 1 || row <= 1 || col >= cols - 2 || row >= rows - 2) continue;
      const tile = tiles[row * cols + col];
      if (tile === T.BRIDGE) continue;
      if (Math.abs(along) <= 2 || tile === T.WALL) tiles[row * cols + col] = T.WATER;
    }
  }
  carveOrtho(tiles, cols, rows, a, b, T.BRIDGE, 2);
}

function paintGraves(tiles, cols, rows, rooms, floor, rng) {
  let placed = 0;
  for (const room of rooms) {
    const skew = Math.floor(rng() * 3) - 1;
    for (let i = -4; i <= 4; i += 2) {
      const col = room.col + i;
      const row = room.row + skew + (i % 4 === 0 ? 3 : -3);
      if (col <= 1 || row <= 1 || col >= cols - 2 || row >= rows - 2) continue;
      if (Math.hypot(col - room.col, row - room.row) < 3) continue;
      if (tiles[row * cols + col] !== floor && tiles[row * cols + col] !== T.GRASS) continue;
      tiles[row * cols + col] = T.GRAVE;
      placed += 1;
      if (placed > 140) return;
    }
  }
}

function plantEdgeTrees(tiles, cols, rows, rng, packSpots, shrine) {
  const spots = [];
  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      if (tiles[row * cols + col] !== T.GRASS) continue;
      let walls = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const tile = tiles[(row + dy) * cols + (col + dx)];
        if (tile === T.WALL || tile === T.WATER) walls += 1;
      }
      if (walls < 1 || walls > 2) continue;
      if (packSpots.some((spot) => Math.hypot(spot.col - col, spot.row - row) < 4)) continue;
      if (Math.hypot(shrine.col - col, shrine.row - row) < 4) continue;
      spots.push({ col, row });
    }
  }
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = spots[i];
    spots[i] = spots[j];
    spots[j] = swap;
  }
  let placed = 0;
  for (const spot of spots) {
    if (placed >= 110) break;
    if (spotsNear(spot, spots, placed)) continue;
    tiles[spot.row * cols + spot.col] = T.TREE;
    spot.used = true;
    placed += 1;
  }
}

function spotsNear(spot, spots, placed) {
  if (!placed) return false;
  let seen = 0;
  for (const other of spots) {
    if (!other.used) continue;
    if (Math.hypot(other.col - spot.col, other.row - spot.row) < 4) return true;
    seen += 1;
    if (seen > placed) break;
  }
  return false;
}

function finish(spec, cols, rows, tiles, gates, props, boss, packSpots, checkpoint, shape) {
  const entrances = {};
  const exits = [];
  for (const gate of gates) {
    entrances[gate.id] = { col: gate.arrival.col, row: gate.arrival.row };
    exits.push({
      id: gate.id,
      edge: gate.edge,
      col: gate.col,
      row: gate.row,
      w: gate.w,
      h: gate.h,
      to: gate.to,
      entrance: gate.entrance,
    });
  }
  const spawnSpot = gates[0] ? gates[0].arrival : { col: Math.floor(cols / 2), row: Math.floor(rows / 2) };
  return {
    cols,
    rows,
    tileSize: TILE_SIZE,
    tiles,
    spawn: px(spawnSpot),
    npcs: [],
    props,
    exits,
    entrances,
    boss: boss ? { col: boss.col, row: boss.row } : null,
    packSpots,
    checkpoint,
    shape,
  };
}

function placeGate(gate, cols, rows) {
  const edge = gate.edge || "north";
  let rect;
  if (edge === "north") rect = { col: Math.floor(cols / 2) - 3, row: 1, w: 6, h: 2 };
  else if (edge === "south") rect = { col: Math.floor(cols / 2) - 3, row: rows - 3, w: 6, h: 2 };
  else if (edge === "west") rect = { col: 1, row: Math.floor(rows / 2) - 3, w: 2, h: 6 };
  else rect = { col: cols - 3, row: Math.floor(rows / 2) - 3, w: 2, h: 6 };
  const center = {
    col: rect.col + Math.floor(rect.w / 2),
    row: rect.row + Math.floor(rect.h / 2),
  };
  let arrival;
  if (edge === "north") arrival = { col: center.col, row: rect.row + rect.h + 3 };
  else if (edge === "south") arrival = { col: center.col, row: rect.row - 4 };
  else if (edge === "west") arrival = { col: rect.col + rect.w + 3, row: center.row };
  else arrival = { col: rect.col - 4, row: center.row };
  arrival.col = clamp(arrival.col, 2, cols - 3);
  arrival.row = clamp(arrival.row, 2, rows - 3);
  return { ...gate, ...rect, edge, center, arrival };
}

function painter(tiles, cols, rows) {
  return (col, row, tile) => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    tiles[row * cols + col] = tile;
  };
}

function fillRect(set, col, row, w, h, tile) {
  for (let y = row; y < row + h; y++) {
    for (let x = col; x < col + w; x++) set(x, y, tile);
  }
}

function border(set, cols, rows) {
  for (let col = 0; col < cols; col++) {
    set(col, 0, T.WALL);
    set(col, rows - 1, T.WALL);
  }
  for (let row = 0; row < rows; row++) {
    set(0, row, T.WALL);
    set(cols - 1, row, T.WALL);
  }
}

function carveWinding(tiles, cols, rows, a, b, floor, width, rng, bends) {
  const points = [{ col: a.col, row: a.row }];
  for (let i = 1; i <= bends; i++) {
    const t = i / (bends + 1);
    const mx = a.col + (b.col - a.col) * t;
    const my = a.row + (b.row - a.row) * t;
    const dx = b.col - a.col;
    const dy = b.row - a.row;
    const len = Math.hypot(dx, dy) || 1;
    const off = (rng() * 2 - 1) * Math.min(8, len * 0.22);
    points.push({
      col: clamp(Math.round(mx + (-dy / len) * off), 2, cols - 3),
      row: clamp(Math.round(my + (dx / len) * off), 2, rows - 3),
    });
  }
  points.push({ col: b.col, row: b.row });
  for (let i = 0; i < points.length - 1; i++) carveOrtho(tiles, cols, rows, points[i], points[i + 1], floor, width);
}

function carveOrtho(tiles, cols, rows, a, b, floor, width) {
  const half = Math.floor(width / 2);
  const paint = (c, r) => {
    if (c <= 0 || r <= 0 || c >= cols - 1 || r >= rows - 1) return;
    tiles[r * cols + c] = floor;
  };
  let col = a.col;
  let row = a.row;
  const stepCol = Math.sign(b.col - col);
  while (col !== b.col) {
    for (let o = -half; o <= half; o++) paint(col, row + o);
    col += stepCol || 0;
    if (!stepCol) break;
  }
  const stepRow = Math.sign(b.row - row);
  while (row !== b.row) {
    for (let o = -half; o <= half; o++) paint(col + o, row);
    row += stepRow || 0;
    if (!stepRow) break;
  }
  for (let oy = -half; oy <= half; oy++) {
    for (let ox = -half; ox <= half; ox++) paint(col + ox, row + oy);
  }
}

function clearDisk(set, col, row, radius, tile, cols, rows) {
  for (let y = row - radius; y <= row + radius; y++) {
    for (let x = col - radius; x <= col + radius; x++) {
      if (x <= 0 || y <= 0 || x >= cols - 1 || y >= rows - 1) continue;
      if (Math.hypot(x - col, y - row) <= radius) set(x, y, tile);
    }
  }
}

function snapWalkable(tiles, cols, rows, col, row) {
  if (walkable(tiles, cols, col, row)) return { col, row };
  for (let rad = 1; rad <= 8; rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
        const c = col + dx;
        const r = row + dy;
        if (walkable(tiles, cols, c, r)) return { col: c, row: r };
      }
    }
  }
  return { col, row };
}

function gateProps(spec, gates) {
  return gates.map((gate) => ({
    kind: "exit",
    ...px(gate.center),
    to: gate.to,
    name: gate.to,
    text: spec.name,
  }));
}

function along(tiles, cols, rows, tile, kind, step) {
  const props = [];
  let n = 0;
  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      if (tiles[row * cols + col] !== tile) continue;
      n += 1;
      if (n % step !== 0) continue;
      props.push({ kind, ...px({ col, row }) });
      if (props.length >= 16) return props;
    }
  }
  return props;
}

function reopenGates(built, floor) {
  const { tiles, cols, rows, exits, entrances } = built;
  for (const ex of exits || []) {
    const arrival = entrances[ex.id];
    const center = {
      col: ex.col + Math.floor(ex.w / 2),
      row: ex.row + Math.floor(ex.h / 2),
    };
    if (arrival) carveOrtho(tiles, cols, rows, arrival, center, T.BRIDGE, 3);
    for (let row = ex.row; row < ex.row + ex.h; row++) {
      for (let col = ex.col; col < ex.col + ex.w; col++) {
        if (col <= 0 || row <= 0 || col >= cols - 1 || row >= rows - 1) continue;
        tiles[row * cols + col] = T.BRIDGE;
      }
    }
    if (!arrival) continue;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const col = arrival.col + dx;
        const row = arrival.row + dy;
        if (col <= 0 || row <= 0 || col >= cols - 1 || row >= rows - 1) continue;
        const inside = col >= ex.col && col < ex.col + ex.w && row >= ex.row && row < ex.row + ex.h;
        if (inside) continue;
        if (isSolid(tiles[row * cols + col])) tiles[row * cols + col] = floor;
      }
    }
  }
}

function ensurePaths(tiles, cols, rows, origin, goals, floor) {
  for (const goal of goals) {
    if (!goal) continue;
    if (walkable(tiles, cols, origin.col, origin.row) && reaches(tiles, cols, rows, origin, goal)) continue;
    carveOrtho(tiles, cols, rows, origin, goal, floor, 2);
  }
}

function goalList(built) {
  const goals = [...(built.packSpots || [])];
  if (built.boss) goals.push(built.boss);
  if (built.checkpoint) goals.push(built.checkpoint);
  for (const spot of Object.values(built.entrances || {})) goals.push(spot);
  return goals;
}

function walkable(tiles, cols, col, row) {
  if (col < 0 || row < 0 || col >= cols || row >= tiles.length / cols) return false;
  const tile = tiles[row * cols + col];
  return tile != null && !isSolid(tile);
}

function reaches(tiles, cols, rows, from, to) {
  const mask = reachableMask(tiles, cols, rows, from);
  return !!mask[to.row * cols + to.col];
}

function reachableMask(tiles, cols, rows, from) {
  const seen = new Uint8Array(tiles.length);
  if (!walkable(tiles, cols, from.col, from.row)) return seen;
  const start = from.row * cols + from.col;
  const queue = [start];
  seen[start] = 1;
  let head = 0;
  while (head < queue.length) {
    const index = queue[head++];
    const col = index % cols;
    const row = (index / cols) | 0;
    const nexts = [
      [col + 1, row],
      [col - 1, row],
      [col, row + 1],
      [col, row - 1],
    ];
    for (const [nc, nr] of nexts) {
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const next = nr * cols + nc;
      if (seen[next] || isSolid(tiles[next])) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return seen;
}

function firstArrival(built) {
  const values = Object.values(built.entrances || {});
  return values[0] || null;
}

function px(spot) {
  return {
    x: (spot.col + 0.5) * TILE_SIZE,
    y: (spot.row + 0.5) * TILE_SIZE,
  };
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}
