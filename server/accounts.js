// Username and password accounts. Passwords are hashed with Node's built-in
// scrypt. If DATABASE_URL is missing, accounts live in memory so the game
// still runs before a database exists.

import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);

const MEMORY_WARNING =
  "Grimhaven: DATABASE_URL is not set. Accounts stay in memory and are forgotten when the server stops. The game still runs. To keep characters, create a free Neon Postgres database and paste its connection string into DATABASE_URL.";

function cleanUser(username) {
  const raw = String(username || "").trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(raw)) return null;
  return raw.toLowerCase();
}

function cleanCharacter(name) {
  const cleaned = String(name || "")
    .replace(/[^\p{L}\p{N} '\-]/gu, "")
    .trim()
    .slice(0, 16);
  return cleaned || "Wanderer";
}

function blankCharacter(name) {
  return {
    name,
    level: 1,
    xp: 0,
    classId: null,
    passives: [],
    inventory: null,
    weaponId: null,
    equippedUid: null,
    gotKit: false,
    bonusPoints: 0,
    quests: { normal: {}, cruel: {}, merciless: {} },
  };
}

function checkPassword(password) {
  const text = String(password || "");
  if (text.length < 4 || text.length > 72) return "Use a password of 4 to 72 characters.";
  return "";
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const buf = await scrypt(password, salt, 32);
  return `scrypt$${salt}$${buf.toString("hex")}`;
}

async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const expected = Buffer.from(parts[2], "hex");
  if (!expected.length) return false;
  const actual = await scrypt(String(password || ""), parts[1], expected.length);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function memoryAccounts() {
  const users = new Map();
  let nextId = 1;
  return {
    kind: "memory",
    async register(username, password, characterName) {
      const user = cleanUser(username);
      if (!user) return { ok: false, error: "Pick an account name of 3 to 16 letters, numbers, or underscores." };
      const bad = checkPassword(password);
      if (bad) return { ok: false, error: bad };
      if (users.has(user)) return { ok: false, error: "That account name is already taken." };
      const record = {
        id: nextId++,
        username: user,
        passwordHash: await hashPassword(password),
        character: blankCharacter(cleanCharacter(characterName)),
      };
      users.set(user, record);
      return { ok: true, accountId: record.id, character: { ...record.character, passives: [] } };
    },
    async login(username, password) {
      const user = cleanUser(username);
      if (!user) return { ok: false, error: "No account uses that name." };
      const record = users.get(user);
      if (!record) return { ok: false, error: "No account uses that name." };
      if (!(await verifyPassword(password, record.passwordHash))) {
        return { ok: false, error: "That password does not match." };
      }
      return { ok: true, accountId: record.id, character: cloneCharacter(record.character) };
    },
    async save(blob) {
      if (!blob?.accountId) return;
      for (const record of users.values()) {
        if (record.id !== blob.accountId) continue;
        record.character = cloneCharacter(blob);
        return;
      }
    },
  };
}

function cloneSlot(slot) {
  if (!slot || typeof slot !== "object") return null;
  const copy = {
    uid: slot.uid,
    itemId: slot.itemId || slot.baseId,
    qty: slot.qty || 1,
  };
  if (slot.baseId) copy.baseId = slot.baseId;
  if (slot.name) copy.name = slot.name;
  if (slot.rarity) copy.rarity = slot.rarity;
  if (slot.itemLevel) copy.itemLevel = slot.itemLevel;
  if (slot.w) copy.w = slot.w;
  if (slot.h) copy.h = slot.h;
  if (slot.hands) copy.hands = slot.hands;
  if (slot.type) copy.type = slot.type;
  if (slot.gemId) copy.gemId = slot.gemId;
  if (slot.gemKind) copy.gemKind = slot.gemKind;
  if (slot.requiredLevel != null) copy.requiredLevel = Number(slot.requiredLevel) || 0;
  if (slot.price != null && Number.isFinite(Number(slot.price))) copy.price = Number(slot.price);
  if (slot.quality != null) copy.quality = Math.max(0, Math.min(20, slot.quality | 0));
  if (slot.gemLevel != null) copy.gemLevel = Math.max(1, Math.min(20, slot.gemLevel | 0));
  if (slot.gemXp != null) copy.gemXp = Math.max(0, slot.gemXp | 0);
  if (slot.x != null) copy.x = slot.x;
  if (slot.y != null) copy.y = slot.y;
  if (Array.isArray(slot.affixes)) copy.affixes = slot.affixes.map((affix) => ({ ...affix }));
  if (Array.isArray(slot.rolls)) copy.rolls = slot.rolls.map((roll) => ({ ...roll }));
  if (slot.maxCharges) {
    copy.maxCharges = slot.maxCharges | 0;
    copy.charges = Math.max(0, slot.charges | 0);
  }
  if (Array.isArray(slot.sockets)) {
    copy.sockets = slot.sockets.map((sock) => ({
      gem: sock?.gem ? cloneSlot(sock.gem) : null,
    }));
  }
  if (Array.isArray(slot.links)) copy.links = slot.links.map((group) => (Array.isArray(group) ? group.slice() : []));
  return copy;
}

function cloneEquipment(equipment) {
  if (!equipment || typeof equipment !== "object") return null;
  const copy = {};
  for (const [slot, item] of Object.entries(equipment)) copy[slot] = item ? cloneSlot(item) : null;
  return copy;
}

function cloneInventory(inventory) {
  if (Array.isArray(inventory)) return inventory.map(cloneSlot).filter(Boolean);
  if (inventory && typeof inventory === "object" && Array.isArray(inventory.grid)) {
    const copy = {
      grid: inventory.grid.map(cloneSlot).filter(Boolean),
      equipment: cloneEquipment(inventory.equipment),
    };
    if (Array.isArray(inventory.skillBar)) {
      copy.skillBar = [0, 1, 2, 3].map((i) => (inventory.skillBar[i] ? String(inventory.skillBar[i]).slice(0, 24) : null));
    }
    return copy;
  }
  return inventory ?? null;
}

function copyQuests(quests) {
  const out = { normal: {}, cruel: {}, merciless: {} };
  if (!quests || typeof quests !== "object") return out;
  for (const diff of ["normal", "cruel", "merciless"]) {
    const bucket = quests[diff];
    if (!bucket || typeof bucket !== "object") continue;
    for (const [id, state] of Object.entries(bucket)) {
      if (!state || typeof state !== "object") continue;
      const packKills = {};
      if (state.packKills && typeof state.packKills === "object") {
        for (const [packId, count] of Object.entries(state.packKills)) {
          packKills[String(packId).slice(0, 24)] = Math.max(0, count | 0);
        }
      }
      const packsNeeded = [];
      if (Array.isArray(state.packsNeeded)) {
        for (const pack of state.packsNeeded) {
          if (!pack?.id) continue;
          packsNeeded.push({ id: String(pack.id).slice(0, 24), count: Math.max(0, pack.count | 0) });
        }
      }
      out[diff][String(id).slice(0, 48)] = {
        status: state.status === "complete" ? "complete" : "active",
        kills: Math.max(0, state.kills | 0),
        rewardGem: state.rewardGem ? String(state.rewardGem).slice(0, 64) : null,
        packKills,
        packsNeeded,
      };
    }
  }
  return out;
}

function cloneCharacter(character) {
  return {
    name: character.name,
    level: character.level | 0,
    xp: character.xp | 0,
    classId: character.classId || null,
    passives: Array.isArray(character.passives) ? [...character.passives] : [],
    inventory: cloneInventory(character.inventory),
    weaponId: character.weaponId || null,
    equippedUid: character.equippedUid || null,
    gotKit: !!character.gotKit,
    bonusPoints: Math.max(0, character.bonusPoints | 0),
    checkpoint: savedCheckpoint(character),
    quests: copyQuests(character.quests),
  };
}

function savedCheckpoint(character) {
  const cp = character && character.checkpoint;
  if (!cp || typeof cp !== "object") return null;
  const zoneId = typeof cp.zoneId === "string" ? cp.zoneId.slice(0, 40) : "";
  if (!/^[a-z0-9_]+$/.test(zoneId)) return null;
  const x = Number(cp.x);
  const y = Number(cp.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { zoneId, x, y };
}

function pgAccounts(pool) {
  return {
    kind: "postgres",
    async register(username, password, characterName) {
      const user = cleanUser(username);
      if (!user) return { ok: false, error: "Pick an account name of 3 to 16 letters, numbers, or underscores." };
      const bad = checkPassword(password);
      if (bad) return { ok: false, error: bad };
      const character = blankCharacter(cleanCharacter(characterName));
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const created = await client.query(
          "INSERT INTO accounts (username, password_hash) VALUES ($1, $2) RETURNING id",
          [user, await hashPassword(password)],
        );
        const accountId = created.rows[0].id;
        await writeCharacter(client, accountId, character);
        await client.query("COMMIT");
        return { ok: true, accountId, character };
      } catch (err) {
        try {
          await client.query("ROLLBACK");
        } catch {
          /* already closed */
        }
        if (err && err.code === "23505") return { ok: false, error: "That account name is already taken." };
        throw err;
      } finally {
        client.release();
      }
    },
    async login(username, password) {
      const user = cleanUser(username);
      if (!user) return { ok: false, error: "No account uses that name." };
      const found = await pool.query(
        `SELECT a.id, a.password_hash, c.name, c.level, c.xp, c.class_id, c.passives, c.inventory,
                c.weapon_id, c.equipped_uid, c.got_kit, c.bonus_points, c.checkpoint, c.quests
           FROM accounts a
           JOIN characters c ON c.account_id = a.id
          WHERE a.username = $1`,
        [user],
      );
      const row = found.rows[0];
      if (!row) return { ok: false, error: "No account uses that name." };
      if (!(await verifyPassword(password, row.password_hash))) {
        return { ok: false, error: "That password does not match." };
      }
      return { ok: true, accountId: row.id, character: characterFromRow(row) };
    },
    async save(blob) {
      if (!blob?.accountId) return;
      await writeCharacter(pool, blob.accountId, blob);
    },
  };
}

function characterFromRow(row) {
  return {
    name: row.name,
    level: row.level | 0,
    xp: row.xp | 0,
    classId: row.class_id || null,
    passives: Array.isArray(row.passives) ? row.passives : [],
    inventory: row.inventory ?? null,
    weaponId: row.weapon_id || null,
    equippedUid: row.equipped_uid || null,
    gotKit: !!row.got_kit,
    bonusPoints: Math.max(0, row.bonus_points | 0),
    checkpoint: savedCheckpoint({ checkpoint: row.checkpoint }),
    quests: copyQuests(row.quests),
  };
}

async function writeCharacter(db, accountId, character) {
  const saved = cloneCharacter(character);
  await db.query(
    `INSERT INTO characters (account_id, name, level, xp, class_id, passives, inventory, weapon_id, equipped_uid, got_kit, bonus_points, checkpoint, quests, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, $11, $12::jsonb, $13::jsonb, NOW())
     ON CONFLICT (account_id) DO UPDATE SET
       name = EXCLUDED.name,
       level = EXCLUDED.level,
       xp = EXCLUDED.xp,
       class_id = EXCLUDED.class_id,
       passives = EXCLUDED.passives,
       inventory = EXCLUDED.inventory,
       weapon_id = EXCLUDED.weapon_id,
       equipped_uid = EXCLUDED.equipped_uid,
       got_kit = EXCLUDED.got_kit,
       bonus_points = EXCLUDED.bonus_points,
       checkpoint = EXCLUDED.checkpoint,
       quests = EXCLUDED.quests,
       updated_at = NOW()`,
    [
      accountId,
      saved.name,
      saved.level || 1,
      saved.xp || 0,
      saved.classId,
      JSON.stringify(saved.passives || []),
      JSON.stringify(saved.inventory ?? null),
      saved.weaponId,
      saved.equippedUid,
      saved.gotKit,
      saved.bonusPoints || 0,
      JSON.stringify(saved.checkpoint),
      JSON.stringify(saved.quests || { normal: {}, cruel: {}, merciless: {} }),
    ],
  );
}

export async function openAccounts(databaseUrl, log = console) {
  const url = String(databaseUrl || "").trim();
  if (!url) {
    log.warn(MEMORY_WARNING);
    return memoryAccounts();
  }
  try {
    const pg = await import("pg");
    const Pool = pg.default?.Pool || pg.Pool;
    const local = /localhost|127\.0\.0\.1/.test(url);
    const pool = new Pool({
      connectionString: url,
      max: 4,
      ssl: local ? undefined : { rejectUnauthorized: false },
    });
    await pool.query("SELECT 1");
    await pool.query(
      `CREATE TABLE IF NOT EXISTS accounts (
         id SERIAL PRIMARY KEY,
         username TEXT UNIQUE NOT NULL,
         password_hash TEXT NOT NULL,
         created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
       )`,
    );
    await pool.query(
      `CREATE TABLE IF NOT EXISTS characters (
         account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
         name TEXT NOT NULL,
         level INTEGER NOT NULL,
         xp INTEGER NOT NULL,
         class_id TEXT,
         passives JSONB NOT NULL DEFAULT '[]',
         inventory JSONB,
         weapon_id TEXT,
         equipped_uid TEXT,
         got_kit BOOLEAN NOT NULL DEFAULT FALSE,
         bonus_points INTEGER NOT NULL DEFAULT 0,
         checkpoint JSONB,
         quests JSONB NOT NULL DEFAULT '{}',
         updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
       )`,
    );
    await pool.query(
      "ALTER TABLE characters ADD COLUMN IF NOT EXISTS bonus_points INTEGER NOT NULL DEFAULT 0",
    );
    await pool.query("ALTER TABLE characters ADD COLUMN IF NOT EXISTS checkpoint JSONB");
    await pool.query(
      "ALTER TABLE characters ADD COLUMN IF NOT EXISTS quests JSONB NOT NULL DEFAULT '{}'",
    );
    if (typeof log.info === "function") log.info("Grimhaven: connected to Postgres. Accounts will be saved.");
    return pgAccounts(pool);
  } catch (err) {
    log.warn(
      `Grimhaven: could not use DATABASE_URL (${err.message}). Accounts stay in memory and are forgotten when the server stops.`,
    );
    return memoryAccounts();
  }
}
