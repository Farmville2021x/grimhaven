// Armor_* nodes carry extras.slot and, when a skin patch sits under that piece,
// extras.hidesBody. Equipped shows the armor and hides the patch. An empty slot
// does the opposite. A model with no helm (the ranger) has no helm entry, so
// setGearSlot("helm", ...) returns false and leaves every other piece alone.
// A piece with no patch, such as the ranger's belt, still shows and hides.
// The hooded reaver's cloak is Armor_Cloak, slot "cloak", hiding Body_Under_Cloak.
// The mage names patches that are not in the file, except the boots.
// A missing name leaves the patch empty, and that armor still toggles.
// Nothing in data/items.json fills these slots yet, so a new fighter wears the full set.

function gearSlotOf(obj) {
  const slot = obj.userData && obj.userData.slot;
  if (typeof slot !== "string" || slot === "" || slot === "base") return null;
  if (slot === "weapon" || slot.startsWith("weapon")) return null;
  const hides = obj.userData && obj.userData.hidesBody;
  const armor = typeof obj.name === "string" && obj.name.startsWith("Armor_");
  if (!hides && !armor) return null;
  return { slot, hides: typeof hides === "string" && hides ? hides : null };
}

export function setupGear(model) {
  const named = new Map();
  model.traverse((obj) => {
    if (obj.name) named.set(obj.name, obj);
  });
  const slots = {};
  model.traverse((obj) => {
    const gear = gearSlotOf(obj);
    if (!gear) return;
    slots[gear.slot] = { armor: obj, patch: gear.hides ? named.get(gear.hides) || null : null };
  });
  function setSlot(slot, equipped) {
    const entry = slots[slot];
    if (!entry) return false;
    const on = !!equipped;
    entry.armor.visible = on;
    if (entry.patch) entry.patch.visible = !on;
    return true;
  }
  for (const slot of Object.keys(slots)) setSlot(slot, true);
  model.userData.gearSlots = slots;
  return setSlot;
}
