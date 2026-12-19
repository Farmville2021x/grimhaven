// Every fighter always has a basic attack. An empty weapon slot uses the
// unarmed swing. Unknown or missing weapon styles fall back to a known family
// so swords, bows, staffs, wands, uniques, and starters all resolve.

export const WEAPON_STYLES = ["sword", "dual", "bow", "magic", "necro"];

export const STYLE_ALIASES = {
  sword: "sword",
  axe: "sword",
  mace: "sword",
  club: "sword",
  greatsword: "sword",
  maul: "sword",
  dual: "dual",
  dagger: "dual",
  daggers: "dual",
  claw: "dual",
  claws: "dual",
  bow: "bow",
  crossbow: "bow",
  magic: "magic",
  staff: "magic",
  wand: "necro",
  scepter: "necro",
  sceptre: "necro",
  necro: "necro",
};

export const UNARMED = {
  id: "unarmed",
  name: "Unarmed",
  equip: "weapon",
  style: "sword",
  damage: 6,
  cooldown: 0.46,
  range: 40,
  arc: 1.1,
};

const STYLE_RANGE = {
  sword: 46,
  dual: 38,
  bow: 320,
  magic: 300,
  necro: 230,
};

const STYLE_SPEED = {
  bow: 520,
  magic: 280,
  necro: 340,
};

export function resolveStyle(style) {
  const key = String(style || "").trim().toLowerCase();
  return STYLE_ALIASES[key] || "sword";
}

export function attackFamily(style) {
  const resolved = resolveStyle(style);
  if (resolved === "bow") return "bow";
  if (resolved === "magic" || resolved === "necro") return "caster";
  return "melee";
}

export function resolveBasicAttack(weapon) {
  if (!weapon || typeof weapon !== "object") return { ...UNARMED };
  const style = resolveStyle(weapon.style);
  const damage = Number(weapon.damage);
  const range = Number(weapon.range);
  const cooldown = Number(weapon.cooldown);
  const attacksPerSecond = Number(weapon.attacksPerSecond);
  const projectileSpeed = Number(weapon.projectileSpeed);
  const out = {
    ...weapon,
    id: weapon.id || weapon.itemId || weapon.baseId || UNARMED.id,
    name: weapon.name || UNARMED.name,
    equip: "weapon",
    style,
    damage: damage > 0 ? damage : UNARMED.damage,
    range: range > 0 ? range : STYLE_RANGE[style] || UNARMED.range,
  };
  if (cooldown > 0) out.cooldown = cooldown;
  else if (attacksPerSecond > 0) out.attacksPerSecond = attacksPerSecond;
  if (style === "sword" || style === "dual") {
    const arc = Number(weapon.arc);
    out.arc = arc > 0 ? arc : style === "dual" ? 0.7 : 1.2;
  }
  if (style === "bow" || style === "magic" || style === "necro") {
    out.projectileSpeed = projectileSpeed > 0 ? projectileSpeed : STYLE_SPEED[style];
  }
  return out;
}
