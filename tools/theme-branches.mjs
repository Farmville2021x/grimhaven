// Gives every cluster one combat theme and a notable or keystone on every dead end.
// Experience gain is removed. Positions and connections stay where the disk builder put them.

const KEYSTONE_THEME = {
  "Immovable Oath": "guard",
  Colossus: "life",
  "Vengeance Oath": "guard",
  "Last Stand": "sword",
  "Glass Fencer": "melee",
  "Twin Souls": "melee",
  Bloodthirst: "blades",
  "Crimson Dance": "bleed",
  "Frenzy Engine": "blades",
  "Executioner's Vow": "blades",
  "Wind Runner": "haste",
  "Fated Strike": "crit",
  Deadeye: "bow",
  "Hunter's Focus": "bow",
  "Ghost Stalker": "evasion",
  "Predator's Pace": "bow",
  "Lone Wolf": "offense",
  "Mark of Doom": "offense",
  Cataclysm: "magic",
  "Pain Conduit": "magic",
  "Unstable Power": "magic",
  "Glass Archon": "magic",
  "Soul Conduit": "magic",
  "Soul Harvest": "magic",
  "Withering Touch": "bolt",
  "Bone Ward": "guard",
  "Death's Echo": "offense",
  "Deathless Pact": "guard",
  "Death's Vanguard": "minion",
  "Bone Bargain": "minion",
  Unyielding: "guard",
  "Fortune's Fool": "crit",
  Momentum: "offense",
};

const THEME_KEYS = {
  sword: ["damage", "attackSpeed", "critChance", "critMore", "arc", "range", "counterstrike", "fullLifeDamage", "lowLifeDamage"],
  melee: ["damage", "attackSpeed", "critChance", "critMore", "arc", "range", "fullLifeDamage", "lowLifeDamage"],
  blades: ["damage", "attackSpeed", "critChance", "critMore", "arc", "range", "lifeLeech", "execute", "lowLifeAttackSpeed", "lowLifeDamage"],
  bleed: ["bleedDps", "bleedDuration", "bleedVuln"],
  bow: ["damage", "attackSpeed", "critChance", "critMore", "projectileSpeed", "pierce", "range", "slow", "slowDuration", "farDamage", "farRange", "styledMoveSpeed"],
  magic: ["damage", "castSpeed", "splashMore", "burnDps", "burnDuration", "spellDamage", "doubleChance", "range", "projectileSpeed", "slow", "slowDuration", "critChance", "explodeOnKill"],
  minion: ["minionDamage", "minionLife", "minionSpeed", "minionDamageTaken", "summonSpeed", "maxMinions", "minionRattle", "regenPerMinion"],
  bolt: ["boltDamage", "boltSplash", "pierce", "range"],
  life: ["maxLife", "lifeRegen", "regenDelay", "lifeOnKill", "lifeOnKillSpell"],
  guard: ["damageTaken", "lowLifeDR", "sharedBurden", "dreadAura", "dreadRange", "arcaneWard"],
  evasion: ["dodge"],
  crit: ["critChance", "critMore", "doubleChance"],
  haste: ["moveSpeed", "killMoveSpeed", "killMoveDuration"],
  offense: ["damage", "attackSpeed", "critChance", "fullLifeDamage", "lowLifeDamage", "execute"],
};

const SW = "sword";
const DU = "dual";
const BO = "bow";
const MA = "magic";
const NE = "necro";
const MELEE = [SW, DU];

function stylesOf(weaponStyle) {
  if (weaponStyle == null || weaponStyle === "") return [];
  return Array.isArray(weaponStyle) ? weaponStyle : [weaponStyle];
}

function has(keys, ...names) {
  return names.some((name) => keys.has(name));
}

function primaryTheme(node) {
  if (!node) return "offense";
  if (node.type === "keystone" && KEYSTONE_THEME[node.name]) return KEYSTONE_THEME[node.name];
  const keys = new Set(Object.keys(node.stats || {}));
  const styles = stylesOf(node.weaponStyle);
  if (has(keys, "minionDamage", "minionLife", "minionSpeed", "minionDamageTaken", "maxMinions", "summonSpeed", "minionRattle", "regenPerMinion")) return "minion";
  if (has(keys, "boltDamage", "boltSplash")) return "bolt";
  if (has(keys, "bleedDps", "bleedDuration", "bleedVuln")) return "bleed";
  if (has(keys, "burnDps", "burnDuration", "splashMore", "spellDamage", "castSpeed")) return "magic";
  if (styles.includes("bow")) return "bow";
  if (styles.includes("magic") && !styles.includes("bow")) return "magic";
  if (styles.includes("necro") && !styles.includes("magic")) return "bolt";
  if (styles.includes("sword") && styles.includes("dual")) return "melee";
  if (styles.includes("dual")) return "blades";
  if (styles.includes("sword")) return "sword";
  if (has(keys, "dodge")) return "evasion";
  if (has(keys, "damageTaken", "lowLifeDR", "sharedBurden", "dreadAura", "arcaneWard", "thorns", "cheatDeath", "boneWard")) return "guard";
  if (has(keys, "critChance", "critMore", "doubleChance", "critEveryN")) return "crit";
  if (has(keys, "maxLife", "lifeRegen", "regenDelay", "lifeOnKill", "lifeOnKillSpell", "maxLifeMore")) return "life";
  if (has(keys, "moveSpeed", "killMoveSpeed", "styledMoveSpeed")) return "haste";
  return "offense";
}

function themeKeys(theme) {
  return new Set(THEME_KEYS[theme] || THEME_KEYS.offense);
}

const SMALL = {
  sword: [
    ["Sword Damage", "+5% sword damage.", { damage: 0.05 }, SW],
    ["Sword Speed", "+3% faster sword swings.", { attackSpeed: 0.03 }, SW],
    ["Sword Reach", "+4 sword reach.", { range: 4 }, SW],
    ["Sword Crit", "+2% critical chance with swords.", { critChance: 0.02 }, SW],
  ],
  melee: [
    ["Melee Damage", "+4% sword and blade damage.", { damage: 0.04 }, MELEE],
    ["Melee Speed", "+3% faster sword and blade attacks.", { attackSpeed: 0.03 }, MELEE],
    ["Melee Reach", "+4 sword and blade reach.", { range: 4 }, MELEE],
    ["Melee Crit", "+2% critical chance with swords and blades.", { critChance: 0.02 }, MELEE],
  ],
  blades: [
    ["Blade Damage", "+5% dual-blade damage.", { damage: 0.05 }, DU],
    ["Blade Speed", "+3% faster blade attacks.", { attackSpeed: 0.03 }, DU],
    ["Blade Crit", "+2% critical chance with blades.", { critChance: 0.02 }, DU],
    ["Blood Leech", "Heal 0.4% of blade damage dealt.", { lifeLeech: 0.004 }, DU],
  ],
  bleed: [
    ["Bleeding", "Blade hits bleed for 2 damage per second for 3 seconds.", { bleedDps: 2, bleedDuration: 3 }, DU],
    ["Open Cut", "Blade hits bleed for 3 damage per second for 3 seconds.", { bleedDps: 3, bleedDuration: 3 }, DU],
  ],
  bow: [
    ["Bow Damage", "+5% bow damage.", { damage: 0.05 }, BO],
    ["Draw Speed", "+3% faster bow shots.", { attackSpeed: 0.03 }, BO],
    ["Arrow Speed", "+6% arrow speed.", { projectileSpeed: 0.06 }, BO],
    ["Bow Range", "+8 bow range.", { range: 8 }, BO],
  ],
  magic: [
    ["Magic Damage", "+5% magic damage.", { damage: 0.05 }, MA],
    ["Cast Speed", "+3% faster casting.", { castSpeed: 0.03 }, MA],
    ["Burst Radius", "+4% burst radius.", { splashMore: 0.04 }, MA],
    ["Burning", "Magic hits burn for 1 damage per second for 3 seconds.", { burnDps: 1, burnDuration: 3 }, MA],
  ],
  minion: [
    ["Minion Damage", "+5% skeleton damage.", { minionDamage: 0.05 }],
    ["Minion Life", "+6% skeleton life.", { minionLife: 0.06 }],
    ["Minion Speed", "+3% skeleton speed.", { minionSpeed: 0.03 }],
    ["Hardened Bones", "Skeletons take 3% less damage.", { minionDamageTaken: -0.03 }],
  ],
  bolt: [
    ["Bone Bolts", "+5% bone-bolt damage.", { boltDamage: 0.05 }, NE],
    ["Bolt Range", "+8 bone-bolt range.", { range: 8 }, NE],
    ["Splinter", "10% chance for a bone bolt to pass through the first enemy.", { pierce: 0.1 }, NE],
  ],
  life: [
    ["Max Life", "+12 max life.", { maxLife: 12 }],
    ["Recovery", "+1 life regeneration per second outside town.", { lifeRegen: 1 }],
    ["Second Breath", "After a hit, life regeneration restarts after 2 seconds instead of 4.", { regenDelay: 2 }],
  ],
  guard: [
    ["Toughness", "Take 2% less damage.", { damageTaken: -0.02 }],
    ["Iron Skin", "Take 3% less damage.", { damageTaken: -0.03 }],
    ["Low Guard", "Take 4% less damage while below 50% life.", { lowLifeDR: 0.04 }],
  ],
  evasion: [
    ["Evasion", "+1% chance to dodge a hit.", { dodge: 0.01 }],
    ["Light Step", "+2% chance to dodge a hit.", { dodge: 0.02 }],
  ],
  crit: [
    ["Precision", "+2% critical chance.", { critChance: 0.02 }],
    ["Sharp Eye", "+3% critical chance.", { critChance: 0.03 }],
  ],
  haste: [
    ["Swiftness", "+2% move speed.", { moveSpeed: 0.02 }],
    ["Quick Feet", "+3% move speed.", { moveSpeed: 0.03 }],
  ],
  offense: [
    ["Weapon Damage", "+4% damage with every weapon.", { damage: 0.04 }],
    ["Weapon Speed", "+3% faster attacks with every weapon.", { attackSpeed: 0.03 }],
    ["Opening Swing", "+8% damage against enemies at full life.", { fullLifeDamage: 0.08 }],
  ],
};

function pack(name, text, stats, weaponStyle) {
  return { name, text, stats, weaponStyle };
}

const NOTABLES = {
  sword: [
    pack("Measured Cut", "+15% sword damage.", { damage: 0.15 }, SW),
    pack("Opening Guard", "Sword swings are 10% faster.", { attackSpeed: 0.1 }, SW),
    pack("Long Steel", "+12 sword reach.", { range: 12 }, SW),
    pack("Tempered Point", "+6% critical chance with swords.", { critChance: 0.06 }, SW),
    pack("Veteran Slash", "+18% sword damage.", { damage: 0.18 }, SW),
    pack("Wide Guard", "Sword swings are 15% wider.", { arc: 0.15 }, SW),
    pack("Practice Yard", "+12% sword damage and swings are 5% faster.", { damage: 0.12, attackSpeed: 0.05 }, SW),
    pack("Deep Lunge", "+16 sword reach and +8% sword damage.", { range: 16, damage: 0.08 }, SW),
    pack("Killing Edge", "+20% sword damage against enemies at full life.", { fullLifeDamage: 0.2 }, SW),
    pack("Steady Hand", "+8% critical chance with swords.", { critChance: 0.08 }, SW),
    pack("Iron Rhythm", "Sword swings are 12% faster.", { attackSpeed: 0.12 }, SW),
    pack("Grave Cut", "+16% sword damage.", { damage: 0.16 }, SW),
    pack("Shoulder Check", "+10% sword damage and +8 sword reach.", { damage: 0.1, range: 8 }, SW),
    pack("Red Line", "Critical hits with swords deal 40% more damage.", { critMore: 0.4 }, SW),
    pack("Barrack Drill", "+14% sword damage.", { damage: 0.14 }, SW),
    pack("Low Guard Cut", "+25% sword damage while below 50% life.", { lowLifeDamage: 0.25 }, SW),
    pack("Hooking Blade", "Sword swings are 12% wider and +6 sword reach.", { arc: 0.12, range: 6 }, SW),
    pack("Morning Drill", "Sword swings are 8% faster and +6% sword damage.", { attackSpeed: 0.08, damage: 0.06 }, SW),
    pack("Field Sword", "+13% sword damage.", { damage: 0.13 }, SW),
    pack("True Edge", "+7% critical chance with swords and +5% sword damage.", { critChance: 0.07, damage: 0.05 }, SW),
    pack("Wall Stroke", "+11% sword damage.", { damage: 0.11 }, SW),
    pack("Second Oath", "Sword swings are 9% faster.", { attackSpeed: 0.09 }, SW),
    pack("Chapel Steel", "+17% sword damage.", { damage: 0.17 }, SW),
    pack("Last Drill", "+10 sword reach.", { range: 10 }, SW),
  ],
  melee: [
    pack("Paired Measure", "+14% sword and blade damage.", { damage: 0.14 }, MELEE),
    pack("Shared Tempo", "Sword and blade attacks are 10% faster.", { attackSpeed: 0.1 }, MELEE),
    pack("Cross Reach", "+10 sword and blade reach.", { range: 10 }, MELEE),
    pack("Twin Edge", "+6% critical chance with swords and blades.", { critChance: 0.06 }, MELEE),
    pack("Close Quarters", "+16% sword and blade damage.", { damage: 0.16 }, MELEE),
    pack("Drill Sergeant", "+12% melee damage and attacks are 5% faster.", { damage: 0.12, attackSpeed: 0.05 }, MELEE),
    pack("Inside Line", "Sword and blade swings are 12% wider.", { arc: 0.12 }, MELEE),
    pack("Blooded Steel", "+18% sword and blade damage.", { damage: 0.18 }, MELEE),
    pack("Guard Break", "+20% melee damage against enemies at full life.", { fullLifeDamage: 0.2 }, MELEE),
    pack("Even Hands", "+8% critical chance with swords and blades.", { critChance: 0.08 }, MELEE),
    pack("Short Measure", "+8 sword and blade reach and +8% melee damage.", { range: 8, damage: 0.08 }, MELEE),
    pack("Yard Fight", "Sword and blade attacks are 8% faster.", { attackSpeed: 0.08 }, MELEE),
    pack("Pressed Steel", "+15% sword and blade damage.", { damage: 0.15 }, MELEE),
    pack("Low Stance", "+25% melee damage while below 50% life.", { lowLifeDamage: 0.25 }, MELEE),
    pack("Matched Pair", "Critical hits with swords or blades deal 40% more damage.", { critMore: 0.4 }, MELEE),
    pack("Gate Watch", "+13% sword and blade damage.", { damage: 0.13 }, MELEE),
    pack("Joined Guard", "+15% sword and blade damage.", { damage: 0.15 }, MELEE),
    pack("Pocket Reach", "+12 sword and blade reach.", { range: 12 }, MELEE),
    pack("Even Tempo", "Sword and blade attacks are 9% faster.", { attackSpeed: 0.09 }, MELEE),
    pack("Close Steel", "+17% sword and blade damage.", { damage: 0.17 }, MELEE),
    pack("Shared Edge", "+7% critical chance with swords and blades.", { critChance: 0.07 }, MELEE),
    pack("Yard Steel", "+12% sword and blade damage and attacks are 4% faster.", { damage: 0.12, attackSpeed: 0.04 }, MELEE),
    pack("Inner Measure", "Sword and blade swings are 10% wider.", { arc: 0.1 }, MELEE),
    pack("Outer Cut", "+16% sword and blade damage.", { damage: 0.16 }, MELEE),
    pack("Bright Steel", "+14% sword and blade damage.", { damage: 0.14 }, MELEE),
    pack("Quiet Hands", "Sword and blade attacks are 11% faster.", { attackSpeed: 0.11 }, MELEE),
    pack("Red Measure", "+18% sword and blade damage.", { damage: 0.18 }, MELEE),
    pack("Pale Guard", "+11% sword and blade damage.", { damage: 0.11 }, MELEE),
    pack("Dark Tempo", "Sword and blade attacks are 8% faster and +6% melee damage.", { attackSpeed: 0.08, damage: 0.06 }, MELEE),
    pack("High Guard", "+19% sword and blade damage.", { damage: 0.19 }, MELEE),
    pack("Low Cut", "+22% melee damage while below 50% life.", { lowLifeDamage: 0.22 }, MELEE),
    pack("North Steel", "+13% sword and blade damage.", { damage: 0.13 }, MELEE),
    pack("South Tempo", "Sword and blade attacks are 10% faster.", { attackSpeed: 0.1 }, MELEE),
    pack("East Watch", "+15% sword and blade damage.", { damage: 0.15 }, MELEE),
    pack("West Drill", "+10 sword and blade reach and +8% melee damage.", { range: 10, damage: 0.08 }, MELEE),
  ],
  blades: [
    pack("Red Tempo", "+15% dual-blade damage.", { damage: 0.15 }, DU),
    pack("Flicker", "Dual blades attack 10% faster.", { attackSpeed: 0.1 }, DU),
    pack("Needle Point", "+6% critical chance with blades.", { critChance: 0.06 }, DU),
    pack("Thirsty Edge", "Heal 2% of the damage your blades deal.", { lifeLeech: 0.02 }, DU),
    pack("Half Moon", "Blade swings are 12% wider.", { arc: 0.12 }, DU),
    pack("Alley Cut", "+18% dual-blade damage.", { damage: 0.18 }, DU),
    pack("Quick Venom", "+12% blade damage and blades attack 5% faster.", { damage: 0.12, attackSpeed: 0.05 }, DU),
    pack("Low Slash", "+20% blade damage against enemies below 50% life.", { execute: 0.2 }, DU),
    pack("Razor Wrist", "+8% critical chance with blades.", { critChance: 0.08 }, DU),
    pack("Blood Price", "Heal 3% of blade damage dealt.", { lifeLeech: 0.03 }, DU),
    pack("Spinning Steel", "Dual blades attack 12% faster.", { attackSpeed: 0.12 }, DU),
    pack("Narrow Cut", "+10 blade reach.", { range: 10 }, DU),
    pack("Butcher's Count", "+16% dual-blade damage.", { damage: 0.16 }, DU),
    pack("Frenzied Hands", "Blades attack 15% faster while you are below 50% life.", { lowLifeAttackSpeed: 0.15 }, DU),
    pack("Cruel Edge", "Critical hits with blades deal 40% more damage.", { critMore: 0.4 }, DU),
    pack("Market Duel", "+14% dual-blade damage.", { damage: 0.14 }, DU),
    pack("Hook and Draw", "+8% blade damage and +8 blade reach.", { damage: 0.08, range: 8 }, DU),
    pack("Second Knife", "+11% dual-blade damage.", { damage: 0.11 }, DU),
    pack("Wet Steel", "Heal 2% of blade damage dealt and +6% blade damage.", { lifeLeech: 0.02, damage: 0.06 }, DU),
    pack("Night Cut", "+17% dual-blade damage.", { damage: 0.17 }, DU),
  ],
  bleed: [
    pack("Opened Vein", "Blade hits bleed for 4 damage per second for 4 seconds.", { bleedDps: 4, bleedDuration: 4 }, DU),
    pack("Slow Bleed", "Blade hits bleed for 3 damage per second for 6 seconds.", { bleedDps: 3, bleedDuration: 6 }, DU),
    pack("Salted Wound", "Bleeding enemies take 12% more damage from you.", { bleedVuln: 0.12 }, DU),
    pack("Red Thread", "Blade hits bleed for 5 damage per second for 3 seconds.", { bleedDps: 5, bleedDuration: 3 }, DU),
    pack("Parting Cut", "Blade hits bleed for 4 damage per second for 5 seconds.", { bleedDps: 4, bleedDuration: 5 }, DU),
    pack("Wet Bandage", "Bleeding enemies take 10% more damage from you.", { bleedVuln: 0.1 }, DU),
    pack("Deep Nick", "Blade hits bleed for 6 damage per second for 3 seconds.", { bleedDps: 6, bleedDuration: 3 }, DU),
    pack("Running Blood", "Blade hits bleed for 3 damage per second for 5 seconds.", { bleedDps: 3, bleedDuration: 5 }, DU),
    pack("Crimson Stitch", "Bleeding enemies take 15% more damage from you.", { bleedVuln: 0.15 }, DU),
    pack("Butcher Paper", "Blade hits bleed for 4 damage per second for 3 seconds.", { bleedDps: 4, bleedDuration: 3 }, DU),
    pack("Unstitched", "Blade hits bleed for 2 damage per second for 6 seconds.", { bleedDps: 2, bleedDuration: 6 }, DU),
    pack("Red Ledger", "Blade hits bleed for 5 damage per second for 4 seconds.", { bleedDps: 5, bleedDuration: 4 }, DU),
  ],
  bow: [
    pack("Drawn Horn", "+15% bow damage.", { damage: 0.15 }, BO),
    pack("Quick Nock", "Bow shots are 10% faster.", { attackSpeed: 0.1 }, BO),
    pack("Far String", "+20 bow range and +10% arrow speed.", { range: 20, projectileSpeed: 0.1 }, BO),
    pack("Fletched Crit", "+6% critical chance with bows.", { critChance: 0.06 }, BO),
    pack("Broadhead", "+18% bow damage.", { damage: 0.18 }, BO),
    pack("Through Shot", "20% chance for an arrow to pass through the first enemy.", { pierce: 0.2 }, BO),
    pack("High Draw", "+12% bow damage and shots are 5% faster.", { damage: 0.12, attackSpeed: 0.05 }, BO),
    pack("Gale Fletching", "+15% arrow speed.", { projectileSpeed: 0.15 }, BO),
    pack("Pinned Foot", "Arrows slow enemies by 15% for 2 seconds.", { slow: 0.15, slowDuration: 2 }, BO),
    pack("Marksmans Calm", "+8% critical chance with bows.", { critChance: 0.08 }, BO),
    pack("Long Yew", "+30 bow range.", { range: 30 }, BO),
    pack("Hunters Measure", "+16% bow damage.", { damage: 0.16 }, BO),
    pack("Split Shaft", "+10% pierce chance and +8% bow damage.", { pierce: 0.1, damage: 0.08 }, BO),
    pack("Distant Mark", "+20% bow damage against targets over 200 units away.", { farDamage: 0.2, farRange: 200 }, BO),
    pack("Swift Draw", "Bow shots are 12% faster.", { attackSpeed: 0.12 }, BO),
    pack("Heart Line", "Critical hits with bows deal 40% more damage.", { critMore: 0.4 }, BO),
    pack("Quiet String", "+14% bow damage.", { damage: 0.14 }, BO),
    pack("Range Craft", "+12 bow range and +8% arrow speed.", { range: 12, projectileSpeed: 0.08 }, BO),
    pack("Barbed Point", "+10% bow damage and +8 bow range.", { damage: 0.1, range: 8 }, BO),
    pack("Windage", "+12% arrow speed and +10% bow damage.", { projectileSpeed: 0.12, damage: 0.1 }, BO),
    pack("Bright Nock", "Bow shots are 9% faster.", { attackSpeed: 0.09 }, BO),
    pack("Quiet Draw", "+16% bow damage.", { damage: 0.16 }, BO),
    pack("New String", "+14% bow damage.", { damage: 0.14 }, BO),
    pack("Red Fletch", "+12% bow damage and shots are 4% faster.", { damage: 0.12, attackSpeed: 0.04 }, BO),
    pack("Pale Arrow", "+18% bow damage.", { damage: 0.18 }, BO),
    pack("West Wind", "+15% arrow speed.", { projectileSpeed: 0.15 }, BO),
    pack("High Arc", "+24 bow range.", { range: 24 }, BO),
    pack("Low Draw", "Bow shots are 11% faster.", { attackSpeed: 0.11 }, BO),
    pack("Inner Sight", "+7% critical chance with bows.", { critChance: 0.07 }, BO),
    pack("Outer Mark", "+13% bow damage.", { damage: 0.13 }, BO),
    pack("Sharp Shaft", "15% chance for an arrow to pass through the first enemy.", { pierce: 0.15 }, BO),
    pack("Third Nock", "+17% bow damage.", { damage: 0.17 }, BO),
  ],
  magic: [
    pack("Ash Study", "+15% magic damage.", { damage: 0.15 }, MA),
    pack("Quick Glyph", "Casts are 10% faster.", { castSpeed: 0.1 }, MA),
    pack("Wide Circle", "+20% burst radius.", { splashMore: 0.2 }, MA),
    pack("Cinder Mark", "Magic hits burn for 3 damage per second for 4 seconds.", { burnDps: 3, burnDuration: 4 }, MA),
    pack("Lantern Lore", "+12% spell damage.", { spellDamage: 0.12 }, MA),
    pack("Focused Flame", "+18% magic damage.", { damage: 0.18 }, MA),
    pack("Ember Ring", "+10% magic damage and +12% burst radius.", { damage: 0.1, splashMore: 0.12 }, MA),
    pack("Slow Ink", "Bursts slow enemies by 15% for 2 seconds.", { slow: 0.15, slowDuration: 2 }, MA),
    pack("Double Sigil", "8% chance for a spell to deal double damage.", { doubleChance: 0.08 }, MA),
    pack("Long Chant", "+24 cast range.", { range: 24 }, MA),
    pack("Coal Breath", "Magic hits burn for 4 damage per second for 3 seconds.", { burnDps: 4, burnDuration: 3 }, MA),
    pack("Scholar's Tempo", "Casts are 8% faster and +8% magic damage.", { castSpeed: 0.08, damage: 0.08 }, MA),
    pack("Hex Lattice", "+14% spell damage.", { spellDamage: 0.14 }, MA),
    pack("Burst Practice", "+16% burst radius.", { splashMore: 0.16 }, MA),
    pack("Red Candle", "+16% magic damage.", { damage: 0.16 }, MA),
    pack("Far Whisper", "+16 cast range and +10% spell speed.", { range: 16, projectileSpeed: 0.1 }, MA),
    pack("Kindled Page", "+6% critical chance with magic.", { critChance: 0.06 }, MA),
    pack("Ash Burst", "Enemies killed by magic explode for 15% of their maximum life. Enemies within 56 units take that damage.", { explodeOnKill: 0.15 }, MA),
    pack("Measured Spell", "+13% magic damage.", { damage: 0.13 }, MA),
    pack("Third Circle", "Casts are 12% faster.", { castSpeed: 0.12 }, MA),
  ],
  minion: [
    pack("Packed Earth", "+15% skeleton life.", { minionLife: 0.15 }),
    pack("Bone Drill", "+15% skeleton damage.", { minionDamage: 0.15 }),
    pack("Rattling March", "Skeletons move 15% faster.", { minionSpeed: 0.15 }),
    pack("Quick Grave", "Skeletons are summoned 15% faster.", { summonSpeed: 0.15 }, NE),
    pack("Extra Shovel", "+1 maximum skeleton.", { maxMinions: 1 }),
    pack("Thick Marrow", "Skeletons take 10% less damage.", { minionDamageTaken: -0.1 }),
    pack("Paired Bones", "+12% skeleton damage and +10% skeleton life.", { minionDamage: 0.12, minionLife: 0.1 }),
    pack("Grave Cadence", "Skeletons move 10% faster and deal 8% more damage.", { minionSpeed: 0.1, minionDamage: 0.08 }),
    pack("Second Rising", "20% chance for a slain skeleton to rise again at once.", { minionRattle: 0.2 }),
    pack("Tithe Bowl", "+1 life regeneration for each living skeleton.", { regenPerMinion: 1 }),
    pack("Ossuary Drill", "+18% skeleton damage.", { minionDamage: 0.18 }),
    pack("Coffin Lid", "+20% skeleton life.", { minionLife: 0.2 }),
    pack("Marching Dead", "Skeletons move 20% faster.", { minionSpeed: 0.2 }),
    pack("Hasty Rite", "Skeletons are summoned 12% faster.", { summonSpeed: 0.12 }, NE),
    pack("Shield of Bone", "Skeletons take 12% less damage.", { minionDamageTaken: -0.12 }),
    pack("Counted Dead", "+10% skeleton damage and +8% skeleton life.", { minionDamage: 0.1, minionLife: 0.08 }),
    pack("Open Grave", "+14% skeleton damage.", { minionDamage: 0.14 }),
    pack("Yellow Bone", "+16% skeleton life.", { minionLife: 0.16 }),
    pack("Drag Step", "Skeletons move 12% faster.", { minionSpeed: 0.12 }),
    pack("Hurried Rite", "Skeletons are summoned 18% faster.", { summonSpeed: 0.18 }, NE),
    pack("Spare Coffin", "+1 maximum skeleton.", { maxMinions: 1 }),
    pack("Lantern Watch", "Skeletons take 8% less damage.", { minionDamageTaken: -0.08 }),
    pack("Twin Shovels", "+11% skeleton damage and +12% skeleton life.", { minionDamage: 0.11, minionLife: 0.12 }),
    pack("Clacking March", "Skeletons move 18% faster.", { minionSpeed: 0.18 }),
    pack("Third Rising", "25% chance for a slain skeleton to rise again at once.", { minionRattle: 0.25 }),
    pack("Bone Tithe", "+1 life regeneration for each living skeleton.", { regenPerMinion: 1 }),
    pack("Rib Drill", "+20% skeleton damage.", { minionDamage: 0.2 }),
    pack("Deep Coffin", "+22% skeleton life.", { minionLife: 0.22 }),
    pack("Night Procession", "Skeletons move 16% faster and deal 6% more damage.", { minionSpeed: 0.16, minionDamage: 0.06 }),
    pack("Fast Dirt", "Skeletons are summoned 10% faster and have 8% more life.", { summonSpeed: 0.1, minionLife: 0.08 }, NE),
    pack("Wall of Femurs", "Skeletons take 14% less damage.", { minionDamageTaken: -0.14 }),
    pack("Counted Host", "+13% skeleton damage.", { minionDamage: 0.13 }),
    pack("Pale Company", "+18% skeleton life.", { minionLife: 0.18 }),
    pack("Drum of Bone", "Skeletons move 14% faster.", { minionSpeed: 0.14 }),
    pack("Second Call", "Skeletons are summoned 16% faster.", { summonSpeed: 0.16 }, NE),
    pack("Unquiet Yard", "+17% skeleton damage and +6% skeleton life.", { minionDamage: 0.17, minionLife: 0.06 }),
    pack("Marrow Shield", "Skeletons take 9% less damage.", { minionDamageTaken: -0.09 }),
    pack("Grave Arithmetic", "+9% skeleton damage and +14% skeleton life.", { minionDamage: 0.09, minionLife: 0.14 }),
    pack("Risen File", "+19% skeleton damage.", { minionDamage: 0.19 }),
    pack("Chapel Ossuary", "+24% skeleton life.", { minionLife: 0.24 }),
  ],
  bolt: [
    pack("Bone Needle", "+18% bone-bolt damage.", { boltDamage: 0.18 }, NE),
    pack("Long Splinter", "+20 bone-bolt range.", { range: 20 }, NE),
    pack("Passing Bolt", "20% chance for a bone bolt to pass through the first enemy.", { pierce: 0.2 }, NE),
    pack("Grave Shot", "+15% bone-bolt damage and +12 bolt range.", { boltDamage: 0.15, range: 12 }, NE),
    pack("White Dart", "+22% bone-bolt damage.", { boltDamage: 0.22 }, NE),
    pack("Shattered Rib", "Bone bolts burst on impact and hit enemies within 20 units.", { boltSplash: 20 }, NE),
    pack("Narrow Bolt", "+16% bone-bolt damage.", { boltDamage: 0.16 }, NE),
    pack("Crypt Range", "+28 bone-bolt range.", { range: 28 }, NE),
    pack("Piercing Marrow", "15% chance for a bone bolt to pass through the first enemy and +8% bolt damage.", { pierce: 0.15, boltDamage: 0.08 }, NE),
    pack("Second Splinter", "+12% bone-bolt damage.", { boltDamage: 0.12 }, NE),
    pack("Rib Cage", "Bone bolts burst on impact and hit enemies within 16 units.", { boltSplash: 16 }, NE),
    pack("Pale Volley", "+20% bone-bolt damage.", { boltDamage: 0.2 }, NE),
  ],
  life: [
    pack("Full Cup", "+40 max life.", { maxLife: 40 }),
    pack("Steady Pulse", "+2 life regeneration per second outside town.", { lifeRegen: 2 }),
    pack("Deep Breath", "+30 max life and +1 life regeneration outside town.", { maxLife: 30, lifeRegen: 1 }),
    pack("Second Heart", "+50 max life.", { maxLife: 50 }),
    pack("Warm Stone", "+3 life regeneration per second outside town.", { lifeRegen: 3 }),
    pack("Held Breath", "After a hit, life regeneration restarts after 2 seconds instead of 4.", { regenDelay: 2 }),
    pack("Field Ration", "Each kill heals 5 life.", { lifeOnKill: 5 }),
    pack("Thick Blood", "+36 max life.", { maxLife: 36 }),
    pack("Quiet Recovery", "+24 max life and +2 life regeneration outside town.", { maxLife: 24, lifeRegen: 2 }),
    pack("Unbroken", "After a hit, life regeneration restarts after 1 second instead of 4.", { regenDelay: 1 }),
    pack("Spare Rib", "+45 max life.", { maxLife: 45 }),
    pack("Camp Rest", "+2 life regeneration per second outside town and +16 max life.", { lifeRegen: 2, maxLife: 16 }),
    pack("Killers Due", "Each kill heals 6 life.", { lifeOnKill: 6 }),
    pack("Spell Tithe", "Kills with spells or bolts restore 5 life.", { lifeOnKillSpell: 5 }),
    pack("Broad Chest", "+55 max life.", { maxLife: 55 }),
    pack("Slow Mend", "+1 life regeneration per second outside town and +20 max life.", { lifeRegen: 1, maxLife: 20 }),
    pack("Last Drop", "+32 max life.", { maxLife: 32 }),
    pack("Hearth Warmth", "+3 life regeneration per second outside town.", { lifeRegen: 3 }),
    pack("Stitched Side", "+28 max life and each kill heals 4 life.", { maxLife: 28, lifeOnKill: 4 }),
    pack("Well Water", "+48 max life.", { maxLife: 48 }),
  ],
  guard: [
    pack("Iron Collar", "Take 6% less damage.", { damageTaken: -0.06 }),
    pack("Braced Shield", "Take 8% less damage.", { damageTaken: -0.08 }),
    pack("Low Wall", "Take 10% less damage while below 50% life.", { lowLifeDR: 0.1 }),
    pack("Gate Plate", "Take 5% less damage.", { damageTaken: -0.05 }),
    pack("Shared Plate", "Take 8% less damage while at least one skeleton lives.", { sharedBurden: 0.08 }),
    pack("Chapel Ward", "The first hit you take every 8 seconds deals 50% damage.", { arcaneWard: 8 }),
    pack("Dread March", "Enemies within 80 units deal 8% less damage.", { dreadAura: 0.08, dreadRange: 80 }),
    pack("Nail Shield", "Take 7% less damage.", { damageTaken: -0.07 }),
    pack("Kneeling Guard", "Take 12% less damage while below 50% life.", { lowLifeDR: 0.12 }),
    pack("Oak Door", "Take 4% less damage.", { damageTaken: -0.04 }),
    pack("Bone Screen", "Take 6% less damage while a skeleton lives.", { sharedBurden: 0.06 }),
    pack("Watch Fire", "Enemies within 64 units deal 6% less damage.", { dreadAura: 0.06, dreadRange: 64 }),
    pack("Riveted Coat", "Take 9% less damage.", { damageTaken: -0.09 }),
    pack("Second Ward", "The first hit you take every 6 seconds deals 50% damage.", { arcaneWard: 6 }),
    pack("Grave Shield", "Take 5% less damage and 4% less while a skeleton lives.", { damageTaken: -0.05, sharedBurden: 0.04 }),
    pack("Held Line", "Take 8% less damage while below 50% life.", { lowLifeDR: 0.08 }),
  ],
  evasion: [
    pack("Sidestep", "6% chance to dodge a hit.", { dodge: 0.06 }),
    pack("Loose Cloak", "8% chance to dodge a hit.", { dodge: 0.08 }),
    pack("Missed Swing", "5% chance to dodge a hit.", { dodge: 0.05 }),
    pack("Smoke Step", "10% chance to dodge a hit.", { dodge: 0.1 }),
    pack("Bent Knee", "7% chance to dodge a hit.", { dodge: 0.07 }),
    pack("Shadow Foot", "9% chance to dodge a hit.", { dodge: 0.09 }),
    pack("Open Gate", "4% chance to dodge a hit.", { dodge: 0.04 }),
    pack("Slipped Grip", "6% chance to dodge a hit.", { dodge: 0.06 }),
    pack("Unmarked", "8% chance to dodge a hit.", { dodge: 0.08 }),
    pack("Quiet Exit", "7% chance to dodge a hit.", { dodge: 0.07 }),
    pack("Feigned Fall", "5% chance to dodge a hit.", { dodge: 0.05 }),
    pack("Narrow Miss", "9% chance to dodge a hit.", { dodge: 0.09 }),
  ],
  crit: [
    pack("Clean Opening", "+6% critical chance.", { critChance: 0.06 }),
    pack("Perfect Notch", "+8% critical chance.", { critChance: 0.08 }),
    pack("Heavy Crit", "Critical hits deal 40% more damage.", { critMore: 0.4 }),
    pack("Lucky Nick", "10% chance for a hit to deal double damage.", { doubleChance: 0.1 }),
    pack("Sharp Count", "+7% critical chance.", { critChance: 0.07 }),
    pack("Fatal Line", "+5% critical chance and critical hits deal 20% more damage.", { critChance: 0.05, critMore: 0.2 }),
    pack("Gamblers Cut", "8% chance for a hit to deal double damage.", { doubleChance: 0.08 }),
    pack("Cold Aim", "+9% critical chance.", { critChance: 0.09 }),
    pack("Splitting Blow", "Critical hits deal 30% more damage.", { critMore: 0.3 }),
    pack("One True Hit", "+6% critical chance.", { critChance: 0.06 }),
    pack("Marked Spot", "+8% critical chance.", { critChance: 0.08 }),
    pack("Double Or Nothing", "12% chance for a hit to deal double damage.", { doubleChance: 0.12 }),
  ],
  haste: [
    pack("Road Legs", "+6% move speed.", { moveSpeed: 0.06 }),
    pack("Quick March", "+5% move speed.", { moveSpeed: 0.05 }),
    pack("After The Kill", "After a kill, +15% move speed for 3 seconds.", { killMoveSpeed: 0.15, killMoveDuration: 3 }),
    pack("Light Pack", "+4% move speed.", { moveSpeed: 0.04 }),
    pack("Long Stride", "+7% move speed.", { moveSpeed: 0.07 }),
    pack("Fleeing Step", "After a kill, +20% move speed for 3 seconds.", { killMoveSpeed: 0.2, killMoveDuration: 3 }),
    pack("Open Road", "+8% move speed.", { moveSpeed: 0.08 }),
    pack("Short Sprint", "+5% move speed.", { moveSpeed: 0.05 }),
    pack("Hunters Pace", "After a kill, +12% move speed for 3 seconds.", { killMoveSpeed: 0.12, killMoveDuration: 3 }),
    pack("Town Gate", "+6% move speed.", { moveSpeed: 0.06 }),
    pack("Night March", "+4% move speed.", { moveSpeed: 0.04 }),
    pack("Unburdened", "+7% move speed.", { moveSpeed: 0.07 }),
  ],
  offense: [
    pack("Hard Lesson", "+12% damage with every weapon.", { damage: 0.12 }),
    pack("Press The Attack", "Attacks are 10% faster with every weapon.", { attackSpeed: 0.1 }),
    pack("First Blood", "+25% damage against enemies at full life.", { fullLifeDamage: 0.25 }),
    pack("Finished Work", "+15% damage against enemies below 50% life.", { execute: 0.15 }),
    pack("Brutal Measure", "+15% damage with every weapon.", { damage: 0.15 }),
    pack("Quick Hands", "Attacks are 8% faster with every weapon.", { attackSpeed: 0.08 }),
    pack("Opened Fight", "+18% damage against enemies at full life.", { fullLifeDamage: 0.18 }),
    pack("Low Finish", "+20% damage against enemies below 50% life.", { execute: 0.2 }),
    pack("Plain Steel", "+10% damage with every weapon.", { damage: 0.1 }),
    pack("Driven Blow", "+14% damage with every weapon and attacks are 4% faster.", { damage: 0.14, attackSpeed: 0.04 }),
    pack("No Mercy", "+16% damage with every weapon.", { damage: 0.16 }),
    pack("Short Fuse", "+11% damage with every weapon.", { damage: 0.11 }),
    pack("Heavy Finish", "+22% damage against enemies below 50% life.", { execute: 0.22 }),
    pack("Clean Swing", "+13% damage with every weapon.", { damage: 0.13 }),
    pack("Raised Weapon", "Attacks are 12% faster with every weapon.", { attackSpeed: 0.12 }),
    pack("Wounded Prey", "+18% damage against enemies below 50% life.", { execute: 0.18 }),
  ],
};

function stripXp(node) {
  const blob = `${node.text || ""} ${node.drawback || ""}`;
  const stats = node.stats || {};
  if (stats.xpBonus == null && !/experience|\bxp\b/i.test(blob)) return;
  if (node.name === "Fortune's Fool") {
    node.text = "15% chance for a hit to deal double damage.";
    node.drawback = "You take 20% more damage.";
    node.stats = { doubleChance: 0.15, damageTaken: 0.2 };
    return;
  }
  if (node.name === "Keen Mind") {
    node.text = "+8% critical chance and +3% damage with every weapon.";
    node.stats = { critChance: 0.08, damage: 0.03 };
    delete node.weaponStyle;
    return;
  }
  if (node.name === "Scavenger") {
    node.text = "+12% damage with every weapon.";
    node.stats = { damage: 0.12 };
    delete node.weaponStyle;
    return;
  }
  delete stats.xpBonus;
  node.stats = { damage: 0.12 };
  node.text = "+12% damage with every weapon.";
  delete node.weaponStyle;
}

function applySpec(node, spec, type) {
  node.type = type;
  node.name = spec.name;
  node.text = spec.text;
  node.stats = { ...spec.stats };
  if (spec.weaponStyle) node.weaponStyle = Array.isArray(spec.weaponStyle) ? [...spec.weaponStyle] : spec.weaponStyle;
  else delete node.weaponStyle;
  delete node.drawback;
  delete node.travel;
}

function moveNotable(from, to) {
  to.type = "notable";
  to.name = from.name;
  to.text = from.text;
  to.stats = { ...(from.stats || {}) };
  if (from.weaponStyle) to.weaponStyle = Array.isArray(from.weaponStyle) ? [...from.weaponStyle] : from.weaponStyle;
  else delete to.weaponStyle;
  if (from.drawback) to.drawback = from.drawback;
  else delete to.drawback;
  delete to.travel;
  from.type = "small";
  from.name = "Max Life";
  from.text = "+12 max life.";
  from.stats = { maxLife: 12 };
  delete from.weaponStyle;
  delete from.drawback;
  delete from.travel;
}

function majorityTheme(nodes) {
  const counts = {};
  for (const node of nodes) {
    const theme = primaryTheme(node);
    counts[theme] = (counts[theme] || 0) + 1;
  }
  let best = "life";
  let bestCount = -1;
  for (const [theme, count] of Object.entries(counts)) {
    if (count > bestCount) {
      best = theme;
      bestCount = count;
    }
  }
  return best;
}

function membersOf(cluster, byId) {
  return cluster.ids.map((id) => byId.get(id)).filter(Boolean);
}

function themeBranches(data) {
  const nodes = data.nodes;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  for (const node of nodes) stripXp(node);
  const clusters = data._layout?.clusterNodes || [];
  const used = new Set(nodes.filter((node) => node.type !== "small").map((node) => node.name));
  const cursor = {};

  const extraCursor = {};
  const EXTRA = {
    sword: [["sword damage", (n) => ({ damage: 0.12 + (n % 5) * 0.01 })], ["faster sword swings", (n) => ({ attackSpeed: 0.08 + (n % 4) * 0.01 })], ["sword reach", (n) => ({ range: 8 + (n % 5) * 2 })]],
    melee: [["sword and blade damage", (n) => ({ damage: 0.12 + (n % 5) * 0.01 })], ["faster sword and blade attacks", (n) => ({ attackSpeed: 0.08 + (n % 4) * 0.01 })]],
    blades: [["dual-blade damage", (n) => ({ damage: 0.12 + (n % 5) * 0.01 })], ["faster blade attacks", (n) => ({ attackSpeed: 0.08 + (n % 4) * 0.01 })]],
    bleed: [["bleed damage per second for 4 seconds", (n) => ({ bleedDps: 3 + (n % 3), bleedDuration: 4 })]],
    bow: [["bow damage", (n) => ({ damage: 0.12 + (n % 5) * 0.01 })], ["faster bow shots", (n) => ({ attackSpeed: 0.08 + (n % 3) * 0.01 })]],
    magic: [["magic damage", (n) => ({ damage: 0.12 + (n % 5) * 0.01 })], ["faster casts", (n) => ({ castSpeed: 0.08 + (n % 3) * 0.01 })]],
    minion: [["skeleton damage", (n) => ({ minionDamage: 0.12 + (n % 4) * 0.02 })], ["skeleton life", (n) => ({ minionLife: 0.12 + (n % 4) * 0.02 })]],
    bolt: [["bone-bolt damage", (n) => ({ boltDamage: 0.12 + (n % 5) * 0.02 })]],
    life: [["max life", (n) => ({ maxLife: 28 + (n % 6) * 4 })]],
    guard: [["less damage", (n) => ({ damageTaken: -(0.04 + (n % 5) * 0.01) })]],
    evasion: [["chance to dodge a hit", (n) => ({ dodge: 0.04 + (n % 5) * 0.01 })]],
    crit: [["critical chance", (n) => ({ critChance: 0.05 + (n % 4) * 0.01 })]],
    haste: [["move speed", (n) => ({ moveSpeed: 0.04 + (n % 4) * 0.01 })]],
    offense: [["damage with every weapon", (n) => ({ damage: 0.1 + (n % 5) * 0.01 })]],
  };
  const EXTRA_WORDS = ["North", "South", "East", "West", "Inner", "Outer", "Old", "New", "High", "Low", "Red", "Pale", "Dark", "Bright", "Quiet", "Sharp", "Broad", "Narrow", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth"];
  const EXTRA_TAILS = ["Lesson", "Measure", "Drill", "Watch", "Line", "Oath", "Step", "Mark", "Craft", "Rule", "Count", "Path", "Stand", "Form"];
  const styleFor = { sword: SW, melee: MELEE, blades: DU, bleed: DU, bow: BO, magic: MA, bolt: NE };
  const takeNotable = (theme) => {
    const list = NOTABLES[theme] || NOTABLES.offense;
    let index = cursor[theme] || 0;
    while (index < list.length && used.has(list[index].name)) index += 1;
    if (index < list.length) {
      cursor[theme] = index + 1;
      used.add(list[index].name);
      return list[index];
    }
    const recipes = EXTRA[theme] || EXTRA.offense;
    const n = extraCursor[theme] || 0;
    extraCursor[theme] = n + 1;
    const [label, statsOf] = recipes[n % recipes.length];
    const name = `${EXTRA_WORDS[n % EXTRA_WORDS.length]} ${EXTRA_TAILS[Math.floor(n / EXTRA_WORDS.length) % EXTRA_TAILS.length]}`;
    if (used.has(name)) return takeNotable(theme);
    used.add(name);
    const stats = statsOf(n);
    const amount = Object.values(stats)[0];
    const shown = Math.abs(amount) < 1 ? `${Math.round(Math.abs(amount) * 100)}%` : String(Math.round(Math.abs(amount)));
    const text = label.startsWith("less") || label.includes("dodge") || label.includes("chance")
      ? `${shown} ${label}.`
      : label.includes("faster")
        ? `${shown} ${label}.`
        : `+${shown} ${label}.`;
    return pack(name, text, stats, styleFor[theme]);
  };

  const freshLeaves = (cluster) => membersOf(cluster, byId).filter((node) => node.type === "small" && node.edges.length === 1);

  for (const cluster of clusters) {
    const pts = membersOf(cluster, byId);
    const keystone = pts.find((node) => node.type === "keystone");
    if (!keystone) continue;
    const theme = primaryTheme(keystone);
    for (const notable of pts.filter((node) => node.type === "notable")) {
      if (primaryTheme(notable) === theme) continue;
      const home = clusters.find((other) => freshLeaves(other).length > 0 && !membersOf(other, byId).some((node) => node.type === "notable" || node.type === "keystone"));
      const dest = home && freshLeaves(home)[0];
      if (!dest) throw new Error(`nowhere to place ${notable.name}`);
      moveNotable(notable, dest);
    }
  }

  const smallCursor = {};
  const fillSmall = (node, theme) => {
    const list = SMALL[theme] || SMALL.offense;
    const index = smallCursor[theme] || 0;
    smallCursor[theme] = index + 1;
    const [name, text, stats, weaponStyle] = list[index % list.length];
    applySpec(node, { name, text, stats, weaponStyle }, "small");
  };

  for (const cluster of clusters) {
    const pts = membersOf(cluster, byId);
    const keystone = pts.find((node) => node.type === "keystone");
    const notable = pts.find((node) => node.type === "notable");
    const theme = keystone ? primaryTheme(keystone) : notable ? primaryTheme(notable) : majorityTheme(pts.filter((node) => node.type === "small"));
    for (const node of pts) {
      if (node.type === "notable" || node.type === "keystone" || node.type === "start") continue;
      if (node.edges.length === 1) applySpec(node, takeNotable(theme), "notable");
      else fillSmall(node, theme);
    }
  }

  for (const node of nodes) {
    if (node.type !== "small" || node.edges.length !== 1) continue;
    const theme = NOTABLES[primaryTheme(node)] ? primaryTheme(node) : "offense";
    applySpec(node, takeNotable(theme), "notable");
  }

  return { notables: nodes.filter((node) => node.type === "notable").length };
}

export { themeBranches, primaryTheme, themeKeys, KEYSTONE_THEME };
