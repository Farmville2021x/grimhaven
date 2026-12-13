// Tile numbers used by the map. Both the server and the browser import this
// file so they agree on what is solid and what is safe.

export const TILE_SIZE = 32;

export const T = {
  GRASS: 0,
  PATH: 1,
  STONE: 2,
  WALL: 3,
  WATER: 4,
  TREE: 5,
  GRAVE: 6,
  CRYPT: 7,
  BRIDGE: 8,
  WELL: 9,
};

// Walls, water, trees, and the well block walking.
export function isSolid(tile) {
  return tile === T.WALL || tile === T.WATER || tile === T.TREE || tile === T.WELL;
}

// Stone paving is the town. Standing on it is safe: no fighting, no damage.
// Do not paint the wilderness with stone, or that wilderness becomes safe too.
export function isSafeTile(tile) {
  return tile === T.STONE;
}
