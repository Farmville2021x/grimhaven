// The town, the road, the graveyard, and the crypt.
// This is ordinary drawing-with-numbers: rectangles of tiles.
// Stone tiles are safe (shared/tiles.js). The wilderness is everything else.
// After you change this file, stop the server (Ctrl+C) and run npm start again.

import { T, TILE_SIZE } from "../shared/tiles.js";
import { mulberry32 } from "../shared/rng.js";

const COLS = 48;
const ROWS = 40;

function buildMap() {
  const tiles = new Array(COLS * ROWS).fill(T.GRASS);

  const set = (col, row, tile) => {
    if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return;
    tiles[row * COLS + col] = tile;
  };

  const rect = (col, row, w, h, tile) => {
    for (let y = row; y < row + h; y++) {
      for (let x = col; x < col + w; x++) set(x, y, tile);
    }
  };

  // --- Town. A walled square in the northwest. The south gate is the way out.
  rect(2, 2, 18, 13, T.STONE);
  rect(2, 2, 18, 1, T.WALL);
  rect(2, 14, 18, 1, T.WALL);
  rect(2, 2, 1, 13, T.WALL);
  rect(19, 2, 1, 13, T.WALL);
  // Gate: still stone, so the threshold itself is safe.
  for (const col of [8, 9, 10, 11]) set(col, 14, T.STONE);

  // Chapel, west side of the square.
  rect(4, 4, 5, 5, T.WALL);
  rect(5, 5, 3, 3, T.STONE);
  set(5, 8, T.STONE);
  set(6, 8, T.STONE);

  // Inn, east side of the square.
  rect(12, 4, 6, 5, T.WALL);
  rect(13, 5, 4, 3, T.STONE);
  set(14, 8, T.STONE);
  set(15, 8, T.STONE);

  // The well is solid. People walk around it.
  set(16, 11, T.WELL);

  // --- Roads.
  // South from the gate, through the graveyard (west of the river).
  rect(8, 15, 4, 16, T.PATH);
  // East along the north bank, toward the bridge.
  rect(8, 16, 30, 2, T.PATH);

  // River. Does not cover the western graveyard path (that path is columns 8–11).
  rect(14, 19, 32, 3, T.WATER);
  // Bridge: columns 22–24, from the north road down across the water.
  rect(22, 16, 3, 8, T.BRIDGE);
  // South of the bridge, then east to the crypt door.
  rect(22, 22, 3, 5, T.PATH);
  rect(22, 25, 16, 3, T.PATH);

  // --- Crypt room, southeast.
  rect(32, 28, 14, 10, T.CRYPT);
  rect(32, 28, 14, 1, T.WALL);
  rect(32, 37, 14, 1, T.WALL);
  rect(32, 28, 1, 10, T.WALL);
  rect(45, 28, 1, 10, T.WALL);
  // Door in the north wall.
  set(35, 28, T.CRYPT);
  set(36, 28, T.CRYPT);
  set(37, 28, T.CRYPT);
  // Pillars to dodge around.
  set(34, 32, T.WALL);
  set(42, 32, T.WALL);
  set(38, 35, T.WALL);

  // Gravestones in the western yard. Not on the road (columns 8–11).
  const graves = [
    [4, 23], [6, 25], [4, 28], [6, 30], [5, 33], [7, 35],
    [13, 24], [13, 28], [14, 32], [12, 36], [5, 36], [14, 26],
  ];
  for (const [col, row] of graves) set(col, row, T.GRAVE);

  plantTrees(tiles, set);

  // Outer border, painted last so nothing opens a hole off the map.
  for (let col = 0; col < COLS; col++) {
    set(col, 0, T.WALL);
    set(col, ROWS - 1, T.WALL);
  }
  for (let row = 0; row < ROWS; row++) {
    set(0, row, T.WALL);
    set(COLS - 1, row, T.WALL);
  }

  const center = (col, row) => ({
    x: (col + 0.5) * TILE_SIZE,
    y: (row + 0.5) * TILE_SIZE,
  });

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
      text: "South of this gate the ground is not safe.\nRats in the graves. Bandits on the road.\nWhite names are plain. Blue names have tricks.\nYellow names are rare. The crypt is east.",
    },
    {
      kind: "sign",
      ...center(18, 15),
      text: "Bandits watch the north road and the far side of the bridge.",
    },
    {
      kind: "sign",
      ...center(30, 24),
      text: "Crypt of the Warden.\nA gold beam in the sky means a very rare drop.",
    },
    { kind: "fire", ...center(31, 17) },
    { kind: "torch", ...center(33, 30) },
    { kind: "torch", ...center(43, 30) },
    { kind: "torch", ...center(38, 29) },
  ];

  const bram = center(9, 9);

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
    ],
    props,
  };
}

function plantTrees(tiles, set) {
  const hand = [
    [24, 4], [27, 6], [30, 3], [33, 5], [36, 3], [39, 6], [42, 4], [44, 8],
    [28, 9], [32, 11], [41, 11], [23, 8], [38, 13],
    [3, 18], [4, 20], [3, 22], [15, 18], [16, 15],
    [4, 37], [15, 36], [18, 27], [17, 33], [19, 35], [28, 36], [30, 34],
    [46, 18], [46, 26], [46, 33], [26, 12],
  ];
  for (const [col, row] of hand) {
    if (tiles[row * COLS + col] === T.GRASS) set(col, row, T.TREE);
  }

  const rng = mulberry32(7);
  for (let n = 0; n < 48; n++) {
    const col = 2 + Math.floor(rng() * (COLS - 4));
    const row = 2 + Math.floor(rng() * (ROWS - 4));
    if (tiles[row * COLS + col] !== T.GRASS) continue;
    if (nearProtected(tiles, col, row)) continue;
    // Keep the crypt approach and the graveyard path visually open.
    if (row >= 22 && row <= 34 && col >= 4 && col <= 14 && rng() < 0.65) continue;
    set(col, row, T.TREE);
  }
}

function nearProtected(tiles, col, row) {
  for (let y = row - 1; y <= row + 1; y++) {
    for (let x = col - 1; x <= col + 1; x++) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
      const tile = tiles[y * COLS + x];
      if (tile === T.PATH || tile === T.BRIDGE || tile === T.STONE || tile === T.WELL) return true;
    }
  }
  return false;
}

export { buildMap };
