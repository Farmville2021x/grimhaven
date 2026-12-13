// Names and colors shared by the server and the browser.
// Rarity colors are what you see on loot, the hotbar, and very-rare beams.

export const RARITY_COLORS = {
  common: "#c8c2b4",
  uncommon: "#3dcc6e",
  rare: "#4aa3ff",
  epic: "#c46bff",
  legendary: "#ffb020",
};

export const RARITY_LABELS = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};

export const RARITIES = Object.keys(RARITY_COLORS);

export const STYLE_ORDER = ["sword", "dual", "bow", "magic", "necro"];

export const STYLE_LABELS = {
  sword: "Sword",
  dual: "Dual",
  bow: "Bow",
  magic: "Magic",
  necro: "Necromancy",
};

export const STYLE_HINTS = {
  sword: "Wide swings. Can hit two foes standing together.",
  dual: "Short reach, quick hands. More hits, less range.",
  bow: "Fires an arrow. Stay back.",
  magic: "A slow, heavy bolt that bursts and hits nearby foes.",
  necro: "Summons a skeleton. It fights for you. Bone bolts fill the gaps.",
};
