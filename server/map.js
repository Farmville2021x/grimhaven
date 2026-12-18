// Grimhaven town. Stone tiles are safe (shared/tiles.js). The south gate
// is a short bridge of gold-marked tiles: walk onto them and the server
// moves you to the Graveyard. Wilderness zones are built in server/zoneMap.js.

import { T, TILE_SIZE } from "../shared/tiles.js";

const COLS = 24;
const ROWS = 20;

export function buildTown(spec = {}) {
  const tiles = new Array(COLS * ROWS).fill(T.WALL);

  const set = (col, row, tile) => {
    if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return;
    tiles[row * COLS + col] = tile;
  };

  const rect = (col, row, w, h, tile) => {
    for (let y = row; y < row + h; y++) {
      for (let x = col; x < col + w; x++) set(x, y, tile);
    }
  };

  // The walled square. Same chapel, inn, and well as the old town.
  rect(2, 2, 18, 13, T.STONE);
  rect(2, 2, 18, 1, T.WALL);
  rect(2, 14, 18, 1, T.WALL);
  rect(2, 2, 1, 13, T.WALL);
  rect(19, 2, 1, 13, T.WALL);
  for (const col of [8, 9, 10, 11]) set(col, 14, T.STONE);

  rect(4, 4, 5, 5, T.WALL);
  rect(5, 5, 3, 3, T.STONE);
  set(5, 8, T.STONE);
  set(6, 8, T.STONE);

  rect(12, 4, 6, 5, T.WALL);
  rect(13, 5, 4, 3, T.STONE);
  set(14, 8, T.STONE);
  set(15, 8, T.STONE);

  set(16, 11, T.WELL);

  // The gate tunnel. Bridge tiles are the exit. They are not stone, so they
  // are not safe — one step through and you leave town.
  for (const col of [8, 9, 10, 11]) {
    set(col, 15, T.BRIDGE);
    set(col, 16, T.BRIDGE);
  }

  const center = (col, row) => ({
    x: (col + 0.5) * TILE_SIZE,
    y: (row + 0.5) * TILE_SIZE,
  });

  const link = (spec.gates && spec.gates[0]) || {
    id: "south",
    to: "graveyard",
    entrance: "north",
  };

  const exits = [
    {
      id: link.id || "south",
      edge: "south",
      col: 8,
      row: 15,
      w: 4,
      h: 2,
      to: link.to || "graveyard",
      entrance: link.entrance || "north",
    },
  ];

  const entrances = {
    south: { col: 9, row: 13 },
  };

  const props = [
    { kind: "torch", ...center(7, 13) },
    { kind: "torch", ...center(12, 13) },
    { kind: "torch", ...center(4, 10) },
    { kind: "torch", ...center(17, 6) },
    { kind: "banner", ...center(9, 3) },
    { kind: "stall", ...center(7, 10) },
    {
      kind: "sign",
      ...center(6, 13),
      text: spec.blurb || "South gate: the Graveyard.\nA golden arch is a way through.\nAn orange beam means a unique drop.",
    },
    { kind: "exit", ...center(9, 15), to: exits[0].to, name: "The Graveyard" },
    { kind: "exit", ...center(10, 16), to: exits[0].to, name: "The Graveyard" },
  ];

  const bram = center(9, 9);
  // Mira's stall. Same column and row as data/vendors.json, so the
  // vendor placer sees she is already here and does not add a second one.
  const mira = center(9, 11);

  return {
    cols: COLS,
    rows: ROWS,
    tileSize: TILE_SIZE,
    tiles,
    spawn: center(9, 12),
    npcs: [
      {
        id: "bram",
        name: "Bram",
        title: "Quartermaster",
        x: bram.x,
        y: bram.y,
      },
      {
        id: "mira",
        name: "Mira",
        title: "Provisioner",
        role: "vendor",
        act: 1,
        x: mira.x,
        y: mira.y,
      },
    ],
    props,
    exits,
    entrances,
    boss: null,
    packSpots: [],
  };
}

export function buildMap() {
  return buildTown();
}
