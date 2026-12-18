// Username and password accounts. Passwords are hashed with Node's built-in
// scrypt. If DATABASE_URL is missing, accounts live in memory so the game
// still runs before a database exists.

import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);

const MEMORY_WARNING =
  "Grimhaven: DATABASE_URL is not set. Accounts stay in memory and are forgotten when the server stops. The game still runs. To keep characters, create a free Neon Postgres database and paste its connection string into DATABASE_URL.";

export const CHARACTER_CAP = 6;

// What to do when the characters table is missing, or still has the old
// shape where account_id was the primary key and an account had one life.
export function planCharacterSchema(columnNames) {
  const cols = new Set(columnNames || []);
  if (cols.size === 0) return ["create", "unique-name-per-account"];
  const steps = [];
  if (!cols.has("id")) steps.push("add-id", "drop-account-primary-key");
  if (!cols.has("zone_id")) steps.push("add-zone_id");
  if (!cols.has("pos_x")) steps.push("add-pos_x");
  if (!cols.has("pos_y")) steps.push("add-pos_y");
  steps.push("unique-name-per-account");
  return steps;
}

// An old account stored one object on .character. It becomes the first life
// in .characters. Nothing on that object is dropped.
export function migrateLegacyRecord(record) {
  if (!record || Array.isArray(record.characters)) return record;
  const legacy = record.character && typeof record.character === "object" ? record.character : null;
  record.characters = [];
  if (legacy) record.characters.push(legacy);
  delete record.character;
  return record;
}

function validCharacterName(name) {
  const raw = String(name || "").trim();
  if (!/^[A-Za-z0-9]{3,16}$/.test(raw)) return null;
  return raw;
}

function finiteCoord(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function cleanZone(zoneId) {
  const raw = typeof zoneId === "string" ? zoneId : "";
  return /^[a-z0-9_]{1,40}$/.test(raw) ? raw : null;
}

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
  let nextAccountId = 1;
  let nextCharacterId = 1;

  function findAccount(accountId) {
    for (const record of users.values()) if (record.id === accountId) return record;
    return null;
  }

  function ensureRoster(record) {
    migrateLegacyRecord(record);
    if (!Array.isArray(record.characters)) record.characters = [];
    for (const character of record.characters) {
      if (!character.id) character.id = nextCharacterId++;
    }
  }

  function rosterResult(record) {
    ensureRoster(record);
    const characters = record.characters.map((character) => cloneCharacter(character));
    return { ok: true, accountId: record.id, character: characters[0] || null, characters };
  }

  return {
    kind: "memory",
    async register(username, password, characterName) {
      const user = cleanUser(username);
      if (!user) return { ok: false, error: "Pick an account name of 3 to 16 letters, numbers, or underscores." };
      const bad = checkPassword(password);
      if (bad) return { ok: false, error: bad };
      if (users.has(user)) return { ok: false, error: "That account name is already taken." };
      const record = {
        id: nextAccountId++,
        username: user,
        passwordHash: await hashPassword(password),
        characters: [],
      };
      const raw = characterName == null ? "" : String(characterName).trim();
      if (raw) {
        const character = blankCharacter(cleanCharacter(raw));
        character.id = nextCharacterId++;
        record.characters.push(character);
      }
      users.set(user, record);
      return rosterResult(record);
    },
    async login(username, password) {
      const user = cleanUser(username);
      if (!user) return { ok: false, error: "No account uses that name." };
      const record = users.get(user);
      if (!record) return { ok: false, error: "No account uses that name." };
      if (!(await verifyPassword(password, record.passwordHash))) {
        return { ok: false, error: "That password does not match." };
      }
      return rosterResult(record);
    },
    async listCharacters(accountId) {
      const record = findAccount(accountId);
      if (!record) return [];
      ensureRoster(record);
      return record.characters.map((character) => cloneCharacter(character));
    },
    async loadCharacter(accountId, characterId) {
      const record = findAccount(accountId);
      if (!record) return null;
      ensureRoster(record);
      const found = record.characters.find((character) => character.id === Number(characterId));
      return found ? cloneCharacter(found) : null;
    },
    async createCharacter(accountId, draft) {
      const record = findAccount(accountId);
      if (!record) return { ok: false, error: "That account is not in the book." };
      ensureRoster(record);
      const name = validCharacterName(draft?.name);
      if (!name) return { ok: false, error: "Use a name of 3 to 16 letters or numbers." };
      if (record.characters.length >= CHARACTER_CAP) {
        return { ok: false, error: "An account can hold six characters." };
      }
      if (record.characters.some((character) => character.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, error: "You already have a character with that name." };
      }
      const character = cloneCharacter({ ...blankCharacter(name), ...draft, name, level: 1, xp: 0, bonusPoints: 0, gotKit: false });
      character.level = 1;
      character.xp = 0;
      character.bonusPoints = 0;
      character.gotKit = false;
      character.inventory = draft && Object.prototype.hasOwnProperty.call(draft, "inventory") ? cloneInventory(draft.inventory) : null;
      character.id = nextCharacterId++;
      character.zoneId = cleanZone(draft?.zoneId) || "grimhaven";
      character.x = null;
      character.y = null;
      record.characters.push(character);
      return { ok: true, character: cloneCharacter(character), characters: record.characters.map((entry) => cloneCharacter(entry)) };
    },
    async deleteCharacter(accountId, characterId) {
      const record = findAccount(accountId);
      if (!record) return { ok: false, error: "That account is not in the book." };
      ensureRoster(record);
      const index = record.characters.findIndex((character) => character.id === Number(characterId));
      if (index < 0) return { ok: false, error: "That character is not in this book." };
      record.characters.splice(index, 1);
      return { ok: true, characters: record.characters.map((entry) => cloneCharacter(entry)) };
    },
    async save(blob) {
      if (!blob?.accountId) return;
      const record = findAccount(blob.accountId);
      if (!record) return;
      ensureRoster(record);
      const wanted = Number(blob.characterId || blob.id);
      let index = Number.isInteger(wanted) && wanted > 0
        ? record.characters.findIndex((character) => character.id === wanted)
        : -1;
      if (index < 0 && record.characters.length === 1) index = 0;
      if (index < 0) {
        index = record.characters.findIndex((character) => character.name === blob.name);
      }
      if (index < 0) return;
      const keptId = record.characters[index].id;
      record.characters[index] = cloneCharacter({ ...blob, id: keptId, characterId: keptId });
    },
    async importLegacy(username, password, character) {
      const user = cleanUser(username);
      if (!user) return { ok: false, error: "Pick an account name of 3 to 16 letters, numbers, or underscores." };
      const bad = checkPassword(password);
      if (bad) return { ok: false, error: bad };
      if (users.has(user)) return { ok: false, error: "That account name is already taken." };
      const record = {
        id: nextAccountId++,
        username: user,
        passwordHash: await hashPassword(password),
        character: { ...character },
      };
      users.set(user, record);
      return { ok: true, accountId: record.id };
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
      // Five slots: Q, R, T, G, and the right mouse button. A save from before
      // the mouse slot existed has four entries; the fifth comes back empty.
      copy.skillBar = [0, 1, 2, 3, 4].map((i) => (inventory.skillBar[i] ? String(inventory.skillBar[i]).slice(0, 24) : null));
    }
    if (Array.isArray(inventory.stash)) copy.stash = inventory.stash.map(cloneSlot).filter(Boolean);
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
  const id = Number(character.characterId || character.id);
  return {
    id: Number.isInteger(id) && id > 0 ? id : null,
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
    zoneId: cleanZone(character.zoneId),
    x: finiteCoord(character.x),
    y: finiteCoord(character.y),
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
      const raw = characterName == null ? "" : String(characterName).trim();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const created = await client.query(
          "INSERT INTO accounts (username, password_hash) VALUES ($1, $2) RETURNING id",
          [user, await hashPassword(password)],
        );
        const accountId = created.rows[0].id;
        let character = null;
        if (raw) character = await insertCharacter(client, accountId, blankCharacter(cleanCharacter(raw)));
        await client.query("COMMIT");
        const characters = character ? [character] : [];
        return { ok: true, accountId, character, characters };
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
        "SELECT id, password_hash FROM accounts WHERE username = $1",
        [user],
      );
      const row = found.rows[0];
      if (!row) return { ok: false, error: "No account uses that name." };
      if (!(await verifyPassword(password, row.password_hash))) {
        return { ok: false, error: "That password does not match." };
      }
      const characters = await readCharacters(pool, row.id);
      return { ok: true, accountId: row.id, character: characters[0] || null, characters };
    },
    async listCharacters(accountId) {
      return readCharacters(pool, accountId);
    },
    async loadCharacter(accountId, characterId) {
      const found = await pool.query(
        `${CHARACTER_COLUMNS} WHERE account_id = $1 AND id = $2`,
        [accountId, Number(characterId)],
      );
      return found.rows[0] ? characterFromRow(found.rows[0]) : null;
    },
    async createCharacter(accountId, draft) {
      const name = validCharacterName(draft?.name);
      if (!name) return { ok: false, error: "Use a name of 3 to 16 letters or numbers." };
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const count = await client.query("SELECT COUNT(*)::int AS n FROM characters WHERE account_id = $1", [accountId]);
        if ((count.rows[0]?.n || 0) >= CHARACTER_CAP) {
          await client.query("ROLLBACK");
          return { ok: false, error: "An account can hold six characters." };
        }
        const taken = await client.query(
          "SELECT 1 FROM characters WHERE account_id = $1 AND lower(name) = lower($2)",
          [accountId, name],
        );
        if (taken.rows[0]) {
          await client.query("ROLLBACK");
          return { ok: false, error: "You already have a character with that name." };
        }
        const character = await insertCharacter(client, accountId, {
          ...blankCharacter(name),
          ...draft,
          name,
          level: 1,
          xp: 0,
          bonusPoints: 0,
          gotKit: false,
          inventory: draft && Object.prototype.hasOwnProperty.call(draft, "inventory") ? draft.inventory : null,
          zoneId: cleanZone(draft?.zoneId) || "grimhaven",
          x: null,
          y: null,
        });
        await client.query("COMMIT");
        const characters = await readCharacters(pool, accountId);
        return { ok: true, character, characters };
      } catch (err) {
        try {
          await client.query("ROLLBACK");
        } catch {
          /* already closed */
        }
        if (err && err.code === "23505") return { ok: false, error: "You already have a character with that name." };
        throw err;
      } finally {
        client.release();
      }
    },
    async deleteCharacter(accountId, characterId) {
      const removed = await pool.query(
        "DELETE FROM characters WHERE account_id = $1 AND id = $2",
        [accountId, Number(characterId)],
      );
      if (!removed.rowCount) return { ok: false, error: "That character is not in this book." };
      return { ok: true, characters: await readCharacters(pool, accountId) };
    },
    async save(blob) {
      if (!blob?.accountId) return;
      const list = await readCharacters(pool, blob.accountId);
      const wanted = Number(blob.characterId || blob.id);
      let target = Number.isInteger(wanted) && wanted > 0 ? list.find((character) => character.id === wanted) : null;
      if (!target && list.length === 1) target = list[0];
      if (!target) target = list.find((character) => character.name === blob.name) || null;
      if (!target) return;
      await updateCharacter(pool, blob.accountId, { ...blob, id: target.id, characterId: target.id });
    },
  };
}

const CHARACTER_COLUMNS =
  `SELECT id, name, level, xp, class_id, passives, inventory, weapon_id, equipped_uid, got_kit, bonus_points, checkpoint, quests, zone_id, pos_x, pos_y
     FROM characters`;

async function readCharacters(db, accountId) {
  const found = await db.query(`${CHARACTER_COLUMNS} WHERE account_id = $1 ORDER BY id`, [accountId]);
  return found.rows.map(characterFromRow);
}

function characterFromRow(row) {
  return cloneCharacter({
    id: row.id,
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
    checkpoint: row.checkpoint,
    quests: row.quests,
    zoneId: row.zone_id || null,
    x: row.pos_x,
    y: row.pos_y,
  });
}

function characterValues(accountId, character) {
  const saved = cloneCharacter(character);
  return {
    saved,
    params: [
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
      saved.zoneId,
      saved.x,
      saved.y,
    ],
  };
}

async function insertCharacter(db, accountId, character) {
  const { saved, params } = characterValues(accountId, character);
  const inserted = await db.query(
    `INSERT INTO characters (
       account_id, name, level, xp, class_id, passives, inventory, weapon_id, equipped_uid, got_kit, bonus_points, checkpoint, quests, zone_id, pos_x, pos_y, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14, $15, $16, NOW())
     RETURNING id`,
    params,
  );
  saved.id = inserted.rows[0].id;
  return saved;
}

async function updateCharacter(db, accountId, character) {
  const { saved, params } = characterValues(accountId, character);
  await db.query(
    `UPDATE characters SET
       name = $2,
       level = $3,
       xp = $4,
       class_id = $5,
       passives = $6::jsonb,
       inventory = $7::jsonb,
       weapon_id = $8,
       equipped_uid = $9,
       got_kit = $10,
       bonus_points = $11,
       checkpoint = $12::jsonb,
       quests = $13::jsonb,
       zone_id = $14,
       pos_x = $15,
       pos_y = $16,
       updated_at = NOW()
     WHERE account_id = $1 AND id = $17`,
    [...params, saved.id],
  );
  return saved;
}

async function ensureCharacterTable(pool) {
  const cols = await pool.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'characters'`,
  );
  const plan = planCharacterSchema(cols.rows.map((row) => row.column_name));
  if (plan.includes("create")) {
    await pool.query(
      `CREATE TABLE characters (
         id SERIAL PRIMARY KEY,
         account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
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
         zone_id TEXT,
         pos_x DOUBLE PRECISION,
         pos_y DOUBLE PRECISION,
         updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
       )`,
    );
  } else if (plan.includes("add-id")) {
    // The old table used account_id as its only key. Keep every row, then
    // let an account hold more than one life.
    await pool.query(`
      DO $$
      DECLARE pkname text;
      BEGIN
        ALTER TABLE characters ADD COLUMN id INTEGER;
        CREATE SEQUENCE IF NOT EXISTS characters_id_seq;
        UPDATE characters SET id = nextval('characters_id_seq') WHERE id IS NULL;
        ALTER TABLE characters ALTER COLUMN id SET DEFAULT nextval('characters_id_seq');
        ALTER TABLE characters ALTER COLUMN id SET NOT NULL;
        ALTER SEQUENCE characters_id_seq OWNED BY characters.id;
        SELECT conname INTO pkname FROM pg_constraint
          WHERE conrelid = 'characters'::regclass AND contype = 'p';
        IF pkname IS NOT NULL THEN
          EXECUTE 'ALTER TABLE characters DROP CONSTRAINT ' || quote_ident(pkname);
        END IF;
        ALTER TABLE characters ADD PRIMARY KEY (id);
      END $$;
    `);
  }
  await pool.query("ALTER TABLE characters ADD COLUMN IF NOT EXISTS bonus_points INTEGER NOT NULL DEFAULT 0");
  await pool.query("ALTER TABLE characters ADD COLUMN IF NOT EXISTS checkpoint JSONB");
  await pool.query("ALTER TABLE characters ADD COLUMN IF NOT EXISTS quests JSONB NOT NULL DEFAULT '{}'");
  await pool.query("ALTER TABLE characters ADD COLUMN IF NOT EXISTS zone_id TEXT");
  await pool.query("ALTER TABLE characters ADD COLUMN IF NOT EXISTS pos_x DOUBLE PRECISION");
  await pool.query("ALTER TABLE characters ADD COLUMN IF NOT EXISTS pos_y DOUBLE PRECISION");
  await pool.query(
    `CREATE UNIQUE INDEX IF NOT EXISTS characters_account_name_lower
       ON characters (account_id, lower(name))`,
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
    await ensureCharacterTable(pool);
    if (typeof log.info === "function") log.info("Grimhaven: connected to Postgres. Accounts will be saved.");
    return pgAccounts(pool);
  } catch (err) {
    log.warn(
      `Grimhaven: could not use DATABASE_URL (${err.message}). Accounts stay in memory and are forgotten when the server stops.`,
    );
    return memoryAccounts();
  }
}
