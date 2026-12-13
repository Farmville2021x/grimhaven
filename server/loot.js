// Turns a loot table into a list of item ids.
// rng is a function that returns a number from 0 up to (but not including) 1.

export function rollLoot(table, itemsById, rng, options = {}) {
  if (!table) return [];
  const out = [];

  for (const row of table.always || []) {
    if (!row.itemId) continue;
    out.push({ itemId: row.itemId, qty: rollQty(rng, row.min, row.max) });
  }

  const entries = table.entries || [];
  const rolls = table.rolls ?? 1;
  for (let i = 0; i < rolls; i++) {
    const picked = pickWeighted(entries, rng);
    if (picked && picked.itemId) {
      out.push({ itemId: picked.itemId, qty: rollQty(rng, picked.min, picked.max) });
    }
  }

  if (options.pity) {
    const rares = entries.filter((entry) => entry.itemId && itemsById[entry.itemId]?.veryRare);
    if (rares.length) {
      const picked = rares[Math.floor(rng() * rares.length) % rares.length];
      out.push({ itemId: picked.itemId, qty: 1 });
    }
  }

  return out;
}

function rollQty(rng, min, max) {
  const lo = min ?? 1;
  const hi = max ?? lo;
  if (hi <= lo) return lo;
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function pickWeighted(entries, rng) {
  let total = 0;
  for (const entry of entries) total += Number(entry.weight) || 0;
  if (total <= 0) return null;
  let roll = rng() * total;
  for (const entry of entries) {
    roll -= Number(entry.weight) || 0;
    if (roll <= 0) return entry;
  }
  return entries[entries.length - 1] || null;
}
