// Builds data/passives.json. Run: node tools/gen-passives.mjs
// The ring is the same shape as the approved design (8 rings, about 360 nodes).
// Skill points in the game are 1 per level, not 2. Spokes up each region are
// linked explicitly so a class keystone stays a short walk from that class start.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLASS_IDS = {
  Knight: "knight",
  Reaver: "reaver",
  Ranger: "ranger",
  Mage: "mage",
  Necromancer: "necromancer",
};

const SMALL = {
  sword: { name: "Sword Damage", text: "+6% sword damage", weaponStyle: "sword", stats: { damage: 0.06 } },
  life14: { name: "Vitality", text: "+14 max life", stats: { maxLife: 14 } },
  dr2: { name: "Thick Skin", text: "+2% less damage taken", stats: { damageTaken: -0.02 } },
  melee: { name: "Melee Damage", text: "+4% melee damage (sword and blades)", weaponStyle: ["sword", "dual"], stats: { damage: 0.04 } },
  meleeSpd: { name: "Melee Speed", text: "+3% faster melee swings", weaponStyle: ["sword", "dual"], stats: { attackSpeed: 0.03 } },
  life10: { name: "Stamina", text: "+10 max life", stats: { maxLife: 10 } },
  dual: { name: "Blade Damage", text: "+6% dual-blade damage", weaponStyle: "dual", stats: { damage: 0.06 } },
  dualSpd: { name: "Blade Speed", text: "+4% faster blade attacks", weaponStyle: "dual", stats: { attackSpeed: 0.04 } },
  move2: { name: "Light Step", text: "+2% move speed", stats: { moveSpeed: 0.02 } },
  move3: { name: "Quick Step", text: "+3% move speed", stats: { moveSpeed: 0.03 } },
  crit2: { name: "Keen Edge", text: "+2% critical chance", stats: { critChance: 0.02 } },
  anySpd: { name: "Battle Pace", text: "+4% attack speed (any weapon)", stats: { attackSpeed: 0.04 } },
  bow: { name: "Bow Damage", text: "+6% bow damage", weaponStyle: "bow", stats: { damage: 0.06 } },
  arrow: { name: "Arrow Speed", text: "+8% arrow speed", weaponStyle: "bow", stats: { projectileSpeed: 0.08 } },
  bowRange: { name: "Bow Range", text: "+10 bow range", weaponStyle: "bow", stats: { range: 10 } },
  proj: { name: "Projectile Damage", text: "+4% projectile damage (bow and magic)", weaponStyle: ["bow", "magic"], stats: { damage: 0.04 } },
  projSpd: { name: "Projectile Speed", text: "+6% projectile speed (bow and magic)", weaponStyle: ["bow", "magic"], stats: { projectileSpeed: 0.06 } },
  castShot: { name: "Quick Release", text: "+2% faster casts and shots", weaponStyle: ["bow", "magic"], stats: { attackSpeed: 0.02, castSpeed: 0.02 } },
  magic: { name: "Magic Damage", text: "+6% magic damage", weaponStyle: "magic", stats: { damage: 0.06 } },
  splash: { name: "Burst Radius", text: "+4 burst radius", weaponStyle: "magic", stats: { splash: 4 } },
  cast: { name: "Cast Speed", text: "+3% faster casting", weaponStyle: "magic", stats: { castSpeed: 0.03 } },
  spell: { name: "Spell Damage", text: "+4% spell damage (magic and bone bolts)", weaponStyle: ["magic", "necro"], stats: { spellDamage: 0.04 } },
  spellRange: { name: "Spell Range", text: "+8 spell range", weaponStyle: ["magic", "necro"], stats: { range: 8 } },
  summon: { name: "Faster Summons", text: "+2% faster summoning", weaponStyle: "necro", stats: { summonSpeed: 0.02 } },
  skelLife: { name: "Skeleton Life", text: "+8% skeleton life", stats: { minionLife: 0.08 } },
  skelDmg: { name: "Skeleton Damage", text: "+6% skeleton damage", stats: { minionDamage: 0.06 } },
  bolt: { name: "Bone Bolt", text: "+4% bone bolt damage", weaponStyle: "necro", stats: { boltDamage: 0.04 } },
  melee4: { name: "Grave Steel", text: "+4% melee damage", weaponStyle: ["sword", "dual"], stats: { damage: 0.04 } },
  heartLife: { name: "Heart Life", text: "+12 max life", stats: { maxLife: 12 } },
  heartRegen: { name: "Heart Regen", text: "+0.6 life regeneration per second outside town", stats: { lifeRegen: 0.6 } },
  heartMove: { name: "Heart Pace", text: "+2% move speed", stats: { moveSpeed: 0.02 } },
};

const HEART_S = [SMALL.heartLife, SMALL.heartRegen, SMALL.heartMove];
const HEART_N = [
  { name: "Vital Spark", text: "+40 max life.", stats: { maxLife: 40 } },
  { name: "Traveler's Boots", text: "+5% move speed.", stats: { moveSpeed: 0.05 } },
  { name: "Scavenger", text: "+10% experience from kills.", stats: { xpBonus: 0.1 } },
  { name: "Cold Iron Skin", text: "Take 5% less damage.", stats: { damageTaken: -0.05 } },
  { name: "Hearth Fire", text: "+2 life regeneration per second outside town.", stats: { lifeRegen: 2 } },
];
const HEART_K = [
  { name: "Unyielding", text: "Once every 60 seconds, a deadly hit leaves you at 1 life instead.", drawback: "Maximum life is 20% lower.", stats: { cheatDeath: 60, maxLifeMore: -0.2 } },
  { name: "Fortune's Fool", text: "+25% experience from kills.", drawback: "Take 20% more damage.", stats: { xpBonus: 0.25, damageTaken: 0.2 } },
];

function N(name, text, stats, weaponStyle, drawback) {
  return { name, text, stats, weaponStyle: weaponStyle || null, drawback: drawback || "" };
}

const ZONES = [
  { n: "Knight", home: true, style: "sword",
    s: [SMALL.sword, SMALL.life14, SMALL.dr2],
    nt: [
      N("Shield Wall", "Take 8% less damage. +20 max life.", { damageTaken: -0.08, maxLife: 20 }),
      N("Sweeping Arc", "Sword swings are 20% wider, so they catch more enemies.", { arc: 0.2 }, "sword"),
      N("Second Wind", "After being hit, life regeneration restarts after 2 seconds instead of 4.", { regenDelay: 2 }),
      N("Heavy Hand", "+20% sword damage.", { damage: 0.2 }, "sword"),
      N("Oathkeeper", "+60 max life.", { maxLife: 60 }),
      N("Counterstrike", "After you take a hit, your next sword swing deals 50% more damage.", { counterstrike: 0.5 }, "sword"),
    ],
    k: N("Immovable Oath", "Take 35% less damage.", { damageTaken: -0.35, moveSpeed: -0.15, attackSpeed: -0.1 }, null, "You move 15% slower and swing 10% slower.") },
  { n: "Duelist", home: false,
    s: [SMALL.melee, SMALL.meleeSpd, SMALL.life10],
    nt: [
      N("Quick Cuts", "Sword and blade swings are 10% faster.", { attackSpeed: 0.1 }, ["sword", "dual"]),
      N("Battle Rhythm", "Each hit gives +3% attack speed for 3 seconds, stacking up to 5 times.", { battleRhythm: 0.03, battleRhythmMax: 5, battleRhythmDuration: 3 }, ["sword", "dual"]),
      N("Long Reach", "Sword and blade reach +8.", { range: 8 }, ["sword", "dual"]),
      N("Wounded Fury", "+25% melee damage while below half life.", { lowLifeDamage: 0.25 }, ["sword", "dual"]),
      N("Steel Resolve", "+40 max life and 5% less damage taken.", { maxLife: 40, damageTaken: -0.05 }),
      N("Tempered Edge", "+12% melee damage.", { damage: 0.12 }, ["sword", "dual"]),
    ],
    k: N("Glass Fencer", "Sword and blade attacks are 25% faster.", { attackSpeed: 0.25, maxLifeMore: -0.3 }, ["sword", "dual"], "Maximum life is 30% lower.") },
  { n: "Reaver", home: true, style: "dual",
    s: [SMALL.dual, SMALL.dualSpd, SMALL.move2],
    nt: [
      N("Flurry", "Dual blades attack 12% faster.", { attackSpeed: 0.12 }, "dual"),
      N("Bloody Edge", "Heal 2% of the damage your blades deal.", { lifeLeech: 0.02 }, "dual"),
      N("Executioner", "+20% damage to enemies below half life.", { execute: 0.2 }),
      N("Relentless", "+4% move speed and blade swings are 15% wider.", { moveSpeed: 0.04, arc: 0.15 }, "dual"),
      N("Razor's Kiss", "+8% critical chance with blades.", { critChance: 0.08 }, "dual"),
      N("Dervish", "After a kill, +20% move speed for 3 seconds.", { killMoveSpeed: 0.2, killMoveDuration: 3 }),
    ],
    k: N("Bloodthirst", "Heal 4% of all damage you deal.", { lifeLeechAll: 0.04, noRegenOutside: 1 }, null, "No passive life regeneration outside town.") },
  { n: "Skirmisher", home: false,
    s: [SMALL.move3, SMALL.crit2, SMALL.anySpd],
    nt: [
      N("Light Feet", "+6% move speed.", { moveSpeed: 0.06 }),
      N("First Strike", "+40% damage against enemies at full life.", { fullLifeDamage: 0.4 }),
      N("Hit and Run", "+15% damage for 2 seconds after you were last moving.", { hitAndRun: 0.15, hitAndRunTime: 2 }),
      N("Keen Eyes", "+8% critical chance.", { critChance: 0.08 }),
      N("Knife in the Dark", "Critical hits deal 40% more damage.", { critMore: 0.4 }),
      N("Slippery", "10% chance to dodge a hit completely.", { dodge: 0.1 }),
    ],
    k: N("Wind Runner", "+25% move speed.", { moveSpeed: 0.25, stillPenalty: 0.25 }, null, "25% less damage dealt while standing still.") },
  { n: "Ranger", home: true, style: "bow",
    s: [SMALL.bow, SMALL.arrow, SMALL.bowRange],
    nt: [
      N("Steady Aim", "+15% bow damage.", { damage: 0.15 }, "bow"),
      N("Eagle Eye", "+40 bow range and +10% arrow speed.", { range: 40, projectileSpeed: 0.1 }, "bow"),
      N("Quickdraw", "Bow shots are 10% faster.", { attackSpeed: 0.1 }, "bow"),
      N("Pinning Shot", "Arrows slow enemies by 15% for 1.5 seconds.", { slow: 0.15, slowDuration: 1.5 }, "bow"),
      N("Piercing Arrows", "25% chance for an arrow to pass through the first enemy.", { pierce: 0.25 }, "bow"),
      N("Fleet Archer", "+8% move speed while holding a bow.", { styledMoveSpeed: 0.08 }, "bow"),
    ],
    k: N("Deadeye", "Arrows deal 40% more damage to far targets (over 200 units).", { farDamage: 0.4, farRange: 200, nearDamage: -0.4, nearRange: 100 }, "bow", "Arrows deal 40% less damage to close targets (under 100 units).") },
  { n: "Spellbow", home: false,
    s: [SMALL.proj, SMALL.projSpd, SMALL.castShot],
    nt: [
      N("Spellshot", "+12% projectile damage (bow and magic).", { damage: 0.12 }, ["bow", "magic"]),
      N("Flying Fire", "+20% projectile speed (bow and magic).", { projectileSpeed: 0.2 }, ["bow", "magic"]),
      N("Long Sight", "+30 range for bow and magic.", { range: 30 }, ["bow", "magic"]),
      N("Quick Mind", "Casts and shots are 8% faster.", { attackSpeed: 0.08, castSpeed: 0.08 }, ["bow", "magic"]),
      N("Ember Tips", "Bow and magic hits burn for 4 damage per second for 3 seconds.", { burnDps: 4, burnDuration: 3 }, ["bow", "magic"]),
      N("Lucky Shot", "10% chance for a projectile to deal double damage.", { doubleChance: 0.1 }, ["bow", "magic"]),
    ],
    k: N("Arcane Quiver", "Arrows burst like small spells, hitting enemies beside the target.", { arrowSplash: 36, damage: -0.25 }, "bow", "Arrows deal 25% less damage.") },
  { n: "Mage", home: true, style: "magic",
    s: [SMALL.magic, SMALL.splash, SMALL.cast],
    nt: [
      N("Ashen Power", "+15% magic damage.", { damage: 0.15 }, "magic"),
      N("Wide Blast", "+25% burst radius.", { splashMore: 0.25 }, "magic"),
      N("Quick Incantation", "Casts are 10% faster.", { castSpeed: 0.1 }, "magic"),
      N("Searing Burst", "Enemies hit by bursts burn for 3 damage per second for 3 seconds.", { burnDps: 3, burnDuration: 3 }, "magic"),
      N("Staff Mastery", "+20% magic damage and +30 cast range.", { damage: 0.2, range: 30 }, "magic"),
      N("Arcane Ward", "The first hit you take every 8 seconds is halved.", { arcaneWard: 8 }),
    ],
    k: N("Cataclysm", "+60% magic damage and +50% burst radius.", { damage: 0.6, splashMore: 0.5, castSpeed: -0.4 }, "magic", "Casts take 40% longer.") },
  { n: "Occultist", home: false,
    s: [SMALL.spell, SMALL.spellRange, SMALL.summon],
    nt: [
      N("Dark Study", "+10% magic and bone-bolt damage.", { spellDamage: 0.1 }, ["magic", "necro"]),
      N("Siphon Soul", "Kills with spells or bolts restore 5 life.", { lifeOnKillSpell: 5 }, ["magic", "necro"]),
      N("Corpse Bloom", "Enemies killed by magic explode for 30% of their max life.", { explodeOnKill: 0.3 }, "magic"),
      N("Binding Words", "Skeleton summon cooldown is 15% shorter.", { summonSpeed: 0.15 }, "necro"),
      N("Occult Focus", "+12% spell damage and +4% skeleton damage.", { spellDamage: 0.12, minionDamage: 0.04 }, ["magic", "necro"]),
      N("Rite of Echoes", "Bone bolts burst on impact, hitting enemies beside the target.", { boltSplash: 34 }, "necro"),
    ],
    k: N("Soul Conduit", "Bone bolts and magic bursts deal 30% more damage.", { damage: 0.3, minionDamage: -0.4, minionLife: -0.4 }, ["magic", "necro"], "Your skeletons are 40% weaker.") },
  { n: "Necromancer", home: true, style: "necro",
    s: [SMALL.skelDmg, SMALL.skelLife, SMALL.bolt],
    nt: [
      N("Brittle Hosts", "+15% skeleton life.", { minionLife: 0.15 }),
      N("Quick Summons", "Skeleton summon cooldown is 20% shorter.", { summonSpeed: 0.2 }, "necro"),
      N("Marrow Lord", "+1 maximum skeleton.", { maxMinions: 1 }),
      N("Sharpened Bones", "+25% skeleton damage and +10% skeleton speed.", { minionDamage: 0.25, minionSpeed: 0.1 }),
      N("Bone Bolt Mastery", "+25% bone-bolt damage and +30 bolt range.", { boltDamage: 0.25, range: 30 }, "necro"),
      N("Rattling Return", "30% chance for a slain skeleton to rise again at once.", { minionRattle: 0.3 }),
    ],
    k: N("Legion", "+2 maximum skeletons.", { maxMinions: 2, minionLife: -0.35, minionDamage: -0.35 }, null, "Skeletons have 35% less life and damage.") },
  { n: "Grave Guard", home: false,
    s: [SMALL.skelLife, SMALL.life14, SMALL.melee4],
    nt: [
      N("Graveplate", "Skeletons take 15% less damage and you take 4% less.", { minionDamageTaken: -0.15, damageTaken: -0.04 }),
      N("Shared Burden", "Take 10% less damage while at least one skeleton lives.", { sharedBurden: 0.1 }),
      N("Marrow Transfer", "Sword and blade kills restore 4 life.", { lifeOnKill: 4 }, ["sword", "dual"]),
      N("Boneplate", "+40 max life and +1 life regeneration per living skeleton.", { maxLife: 40, regenPerMinion: 1 }),
      N("Grave Blade", "+15% sword damage and +15% skeleton damage.", { damage: 0.15, minionDamage: 0.15 }, "sword"),
      N("Dread Presence", "Enemies within 80 units deal 10% less damage.", { dreadAura: 0.1, dreadRange: 80 }),
    ],
    k: N("Death's Vanguard", "Skeletons deal 40% more damage and have 40% more life.", { minionDamage: 0.4, minionLife: 0.4, weaponDamageLess: 0.3 }, null, "Your own weapon hits deal 30% less damage.") },
];

const CLASSES = [
  { id: "knight", name: "Knight", weapon: "Sword", bonusStyle: "sword",
    blurb: "Hold the line. Extra life, and the sword hits harder. Any weapon still works.",
    gift: "+40 max life, +10% sword damage",
    startBonus: { maxLife: 40, damage: 0.1 }, keystone: "immovable_oath", neighbors: ["necromancer", "reaver"] },
  { id: "reaver", name: "Reaver", weapon: "Dual blades", bonusStyle: "dual",
    blurb: "Fast blades and little armor. You heal by hitting, and you die if the fight drags.",
    gift: "+10% blade attack speed, +3% move speed",
    startBonus: { attackSpeed: 0.1, moveSpeed: 0.03 }, keystone: "bloodthirst", neighbors: ["knight", "ranger"] },
  { id: "ranger", name: "Ranger", weapon: "Bow", bonusStyle: "bow",
    blurb: "Keep the fight at a distance. Bows hit harder and reach farther.",
    gift: "+10% bow damage, +20 bow range, +3% move speed",
    startBonus: { damage: 0.1, range: 20, moveSpeed: 0.03 }, keystone: "deadeye", neighbors: ["reaver", "mage"] },
  { id: "mage", name: "Mage", weapon: "Staff", bonusStyle: "magic",
    blurb: "Slow, heavy bursts that splash into packs. Fragile if something reaches you.",
    gift: "+15% magic damage, +10% burst radius",
    startBonus: { damage: 0.15, splashMore: 0.1 }, keystone: "cataclysm", neighbors: ["ranger", "necromancer"] },
  { id: "necromancer", name: "Necromancer", weapon: "Grave charm", bonusStyle: null,
    blurb: "Skeletons fight for you. You stay behind them and throw bone bolts.",
    gift: "+15% skeleton damage, +15% skeleton life",
    startBonus: { minionDamage: 0.15, minionLife: 0.15 }, keystone: "legion", neighbors: ["mage", "knight"] },
];

const RAD = (k) => 70 + 60 * (k - 1);

function slug(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

function copySpec(spec, type) {
  const node = {
    type,
    name: spec.name,
    text: spec.text,
    stats: { ...spec.stats },
  };
  if (spec.drawback) node.drawback = spec.drawback;
  if (spec.weaponStyle) node.weaponStyle = spec.weaponStyle;
  return node;
}

export function buildTree() {
  const nodes = [];
  const byKey = new Map();
  const usedIds = new Set();
  const spoke = Array.from({ length: 10 }, () => ({}));

  function takeId(base) {
    let id = base;
    let n = 2;
    while (usedIds.has(id)) id = `${base}_${n++}`;
    usedIds.add(id);
    return id;
  }

  for (let k = 1; k <= 8; k++) {
    const n = 10 * k;
    for (let j = 0; j < n; j++) {
      const deg = (j * 360) / n;
      const rad = ((deg - 90) * Math.PI) / 180;
      const z = Math.round(j / k) % 10;
      const o = j - Math.round(j / k) * k;
      let spec = null;
      let type = "small";
      let zone = z;
      if (k <= 2) {
        zone = -1;
        spec = HEART_S[(k + j) % 3];
        if (k === 1 && (z === 1 || z === 6)) {
          type = "keystone";
          spec = HEART_K[z === 1 ? 0 : 1];
        } else if (k === 2 && o === 0 && z % 2 === 0) {
          type = "notable";
          spec = HEART_N[z / 2];
        }
      } else {
        const Z = ZONES[z];
        spec = Z.s[(k + j) % 3];
        if (k === 3 && o === 0 && Z.home) {
          type = "start";
          spec = { name: `${Z.n} start`, text: "Class starting point. It costs nothing and does not spend a point.", stats: {} };
        } else if (k >= 4 && k <= 7 && o === 0) {
          type = "notable";
          spec = Z.nt[k - 4];
        } else if (k === 8 && o === 0) {
          type = "keystone";
          spec = Z.k;
        } else if (k === 8 && (o === -3 || o === 3)) {
          type = "notable";
          spec = Z.nt[o === -3 ? 4 : 5];
        }
      }
      const node = copySpec(spec, type);
      node.zone = zone;
      node.x = Math.round(Math.cos(rad) * RAD(k) * 10) / 10;
      node.y = Math.round(Math.sin(rad) * RAD(k) * 10) / 10;
      node.adj = [];
      if (type === "start") node.id = takeId(`start_${CLASS_IDS[ZONES[z].n]}`);
      else if (type === "small") node.id = takeId(`s_${k}_${j}`);
      else node.id = takeId(slug(node.name));
      node.k = k;
      node.j = j;
      nodes.push(node);
      byKey.set(`${k}:${j}`, nodes.length - 1);
      if (k >= 3 && o === 0) spoke[z][k] = nodes.length - 1;
    }
  }

  const edgeSet = new Set();
  const link = (a, b) => {
    if (a == null || b == null || a === b) return;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (edgeSet.has(key)) return;
    edgeSet.add(key);
    nodes[a].adj.push(b);
    nodes[b].adj.push(a);
  };
  for (let k = 1; k <= 8; k++) {
    const n = 10 * k;
    for (let j = 0; j < n; j++) link(byKey.get(`${k}:${j}`), byKey.get(`${k}:${(j + 1) % n}`));
  }
  const nearest = (k, deg) => {
    const n = 10 * k;
    return ((Math.round((deg / 360) * n - 1e-9) % n) + n) % n;
  };
  for (let k = 1; k < 8; k++) {
    for (let i = 0; i < 20; i++) {
      const deg = i * 18;
      link(byKey.get(`${k}:${nearest(k, deg)}`), byKey.get(`${k + 1}:${nearest(k + 1, deg)}`));
    }
  }
  for (let z = 0; z < 10; z++) {
    for (let k = 3; k < 8; k++) link(spoke[z][k], spoke[z][k + 1]);
  }

  for (const node of nodes) {
    node.edges = node.adj.map((index) => nodes[index].id).sort();
    delete node.adj;
    delete node.k;
    delete node.j;
  }
  return nodes;
}

function distances(nodes, originId) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const dist = new Map();
  const q = [originId];
  dist.set(originId, 0);
  for (let h = 0; h < q.length; h++) {
    const id = q[h];
    for (const next of byId.get(id).edges) {
      if (!dist.has(next)) {
        dist.set(next, dist.get(id) + 1);
        q.push(next);
      }
    }
  }
  return dist;
}

function main() {
  const nodes = buildTree();
  const classes = CLASSES.map((cls) => ({ ...cls, startNode: `start_${cls.id}` }));
  const counts = { small: 0, notable: 0, keystone: 0, start: 0 };
  let edgePairs = 0;
  const seen = new Set();
  for (const node of nodes) {
    counts[node.type] += 1;
    for (const other of node.edges) {
      const key = node.id < other ? `${node.id}|${other}` : `${other}|${node.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        edgePairs += 1;
      }
    }
  }

  const problems = [];
  for (const cls of classes) {
    const dist = distances(nodes, cls.startNode);
    if (dist.size !== nodes.length) problems.push(`${cls.name} cannot reach ${nodes.length - dist.size} nodes`);
    const key = dist.get(cls.keystone);
    if (key == null || key > 8) problems.push(`${cls.name} keystone is ${key} points away`);
    for (const neighbor of cls.neighbors) {
      const steps = dist.get(`start_${neighbor}`);
      if (steps == null || steps > 10) problems.push(`${cls.name} to ${neighbor} is ${steps} points`);
    }
    console.log(cls.name, "keystone", dist.get(cls.keystone), "neighbors", cls.neighbors.map((id) => dist.get(`start_${id}`)).join(","));
  }
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }

  const data = {
    _help: "One shared passive tree. A class is only a starting node. pointsPerLevel is 1 from level 2 through levelCap (99 points at level 100), plus any bonusPoints saved on the character. Nodes with weaponStyle apply their weapon stats only while that style is equipped. Life, regeneration, move speed, and other general stats apply all the time. Edit with care, or regenerate with: node tools/gen-passives.mjs",
    pointsPerLevel: 1,
    levelCap: 100,
    respec: {
      freeUntilLevel: 10,
      refundItem: "bandit_token",
      refundQty: 1,
      resetItem: "warden_crest",
      resetPerLevels: 10,
      classItem: "ancient_coin",
      classQty: 1,
    },
    classes,
    nodes,
  };

  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "passives.json");
  fs.writeFileSync(out, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`wrote ${nodes.length} nodes, ${edgePairs} edges`, counts);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
