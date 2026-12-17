// Armor_* nodes carry extras.slot and extras.hidesBody (the skin patch under that piece).
// Equipped shows the armor and hides the patch. An empty slot does the opposite.
// Call actor.userData.setGearSlot("helm", false) when gear code exists. Nothing in
// data/items.json fills these slots yet, so a new orc wears the full set.

export function setupGear(model) {
  const named = new Map();
  model.traverse((obj) => {
    if (obj.name) named.set(obj.name, obj);
  });
  const slots = {};
  model.traverse((obj) => {
    const slot = obj.userData && obj.userData.slot;
    const hides = obj.userData && obj.userData.hidesBody;
    if (!slot || !hides) return;
    slots[slot] = { armor: obj, patch: named.get(hides) || null };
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
