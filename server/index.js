// Starts the web page and the game loop.
// One process does both: it shows the site, and it runs the world.

import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import { WebSocketServer } from "ws";
import { TICK_HZ } from "../shared/balance.js";
import { CHARACTER_CAP, openAccounts } from "./accounts.js";
import { loadDefs } from "./defs.js";
import { createWorld } from "./world.js";
import { clientCatalog, gemItemStubs } from "./gems.js";
import { mountHttp, resolveAssetVersion } from "./http.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const STEP_MS = 1000 / TICK_HZ;
const STEP_SEC = 1 / TICK_HZ;

export async function startServer({ port = 3000, databaseUrl = process.env.DATABASE_URL } = {}) {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const accounts = await openAccounts(databaseUrl);
  const online = new Map();
  const app = express();
  // Versioned models and three.js cache for a year. The page itself does not.
  mountHttp(app, { root, assetVersion: resolveAssetVersion({ root }) });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  function classChoices() {
    return (defs.passives.classes || []).map((cls) => {
      const weaponId = defs.game.starterWeapons?.[cls.id] || "";
      const item = defs.itemsById[weaponId];
      return {
        id: cls.id,
        name: cls.name,
        description: cls.description || "",
        playStyle: cls.playStyle || "",
        weapon: cls.weapon || "",
        starterWeapon: weaponId,
        starterWeaponName: item?.name || "",
      };
    });
  }

  function characterSummary(character) {
    const cls = (defs.passives.classes || []).find((entry) => entry.id === character.classId);
    const zoneId = character.zoneId || "grimhaven";
    const zone = (defs.zones || []).find((entry) => entry.id === zoneId);
    return {
      id: character.id,
      name: character.name,
      classId: character.classId || null,
      className: cls?.name || "Unchosen",
      level: character.level || 1,
      zoneId,
      zoneName: zone?.name || "Grimhaven",
    };
  }

  function freshCharacter(classId) {
    const cls = (defs.passives.classes || []).find((entry) => entry.id === classId);
    if (!cls?.startNode) return null;
    const weaponId = defs.game.starterWeapons?.[cls.id];
    if (!weaponId || !defs.itemsById[weaponId]) return null;
    return {
      classId: cls.id,
      passives: [cls.startNode],
      inventory: null,
      zoneId: "grimhaven",
    };
  }

  async function sendRoster(ws) {
    const characters = await accounts.listCharacters(ws.accountId);
    ws.send(JSON.stringify({
      type: "roster",
      cap: CHARACTER_CAP,
      characters: characters.map(characterSummary),
      classes: classChoices(),
    }));
  }

  function welcomePayload(player) {
    return {
      type: "welcome",
      id: player.id,
      account: !!player.accountId,
      classId: player.classId || null,
      map: world.mapPayload(player.id),
      items: [...defs.items, ...gemItemStubs()],
      gems: clientCatalog(),
      passives: defs.passives,
      enemies: defs.enemies.map((enemy) => ({
        id: enemy.id,
        name: enemy.name,
        blurb: enemy.blurb || "",
        miniBoss: !!enemy.miniBoss,
        tint: enemy.tint || "#888888",
        shape: enemy.shape || "",
        xp: enemy.xp || 0,
      })),
    };
  }

  function enter(ws, name, saved) {
    const player = world.addPlayer(name, saved);
    if (!player) {
      ws.send(JSON.stringify({ type: "full" }));
      return;
    }
    ws.playerId = player.id;
    if (saved?.accountId) {
      ws.accountId = saved.accountId;
      online.set(saved.accountId, ws);
    }
    ws.send(JSON.stringify(welcomePayload(player)));
  }

  async function saveAccount(ws) {
    if (!ws?.accountId || !ws.playerId) return;
    const blob = world.exportCharacter(ws.playerId);
    if (!blob) return;
    try {
      await accounts.save(blob);
    } catch (err) {
      console.error("Grimhaven could not save that character.", err.message);
    }
  }

  wss.on("connection", (ws) => {
    ws.on("message", async (buf, isBinary) => {
      try {
      if (isBinary || buf.length > 6000) return;
      let msg;
      try {
        msg = JSON.parse(buf.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object" || Array.isArray(msg)) return;

      if (!ws.playerId && !ws.accountId && (msg.type === "join" || msg.type === "login" || msg.type === "register")) {
        if (msg.type === "join") {
          enter(ws, msg.name);
          return;
        }
        try {
          const result = msg.type === "register"
            ? await accounts.register(msg.username, msg.password, msg.name)
            : await accounts.login(msg.username, msg.password);
          if (!result.ok) {
            ws.send(JSON.stringify({ type: "auth", ok: false, error: result.error }));
            return;
          }
          if (online.has(result.accountId)) {
            ws.send(JSON.stringify({ type: "auth", ok: false, error: "That account is already in the town. Close the other window first." }));
            return;
          }
          ws.accountId = result.accountId;
          online.set(result.accountId, ws);
          await sendRoster(ws);
        } catch (err) {
          ws.send(JSON.stringify({ type: "auth", ok: false, error: "The account book could not be opened. Try again." }));
          console.error("Grimhaven account error.", err.message);
        }
        return;
      }

      if (ws.accountId && !ws.playerId) {
        try {
          if (msg.type === "play") {
            const character = await accounts.loadCharacter(ws.accountId, msg.characterId);
            if (!character) {
              ws.send(JSON.stringify({ type: "auth", ok: false, error: "That character is not in this book." }));
              return;
            }
            enter(ws, character.name, { ...character, accountId: ws.accountId, characterId: character.id });
          } else if (msg.type === "create") {
            const draft = freshCharacter(msg.classId);
            if (!draft) {
              ws.send(JSON.stringify({ type: "auth", ok: false, error: "That is not one of the five classes." }));
              return;
            }
            const result = await accounts.createCharacter(ws.accountId, { ...draft, name: msg.name });
            if (!result.ok) {
              ws.send(JSON.stringify({ type: "auth", ok: false, error: result.error }));
              return;
            }
            await sendRoster(ws);
          } else if (msg.type === "delete") {
            const result = await accounts.deleteCharacter(ws.accountId, msg.characterId);
            if (!result.ok) {
              ws.send(JSON.stringify({ type: "auth", ok: false, error: result.error }));
              return;
            }
            await sendRoster(ws);
          }
        } catch (err) {
          ws.send(JSON.stringify({ type: "auth", ok: false, error: "The account book could not be opened. Try again." }));
          console.error("Grimhaven account error.", err.message);
        }
        return;
      }

      if (!ws.playerId) return;
      if (msg.type === "characters") {
        try {
          await saveAccount(ws);
          if (ws.playerId) {
            world.removePlayer(ws.playerId);
            ws.playerId = null;
          }
          await sendRoster(ws);
        } catch (err) {
          console.error("Grimhaven could not return to the character book.", err.message);
        }
        return;
      }
      if (msg.type === "input") world.handleInput(ws.playerId, msg);
      else if (msg.type === "equip") {
        if (msg.slot) world.equipToSlot(ws.playerId, msg);
        else world.equip(ws.playerId, msg.from || msg.uid);
      } else if (msg.type === "unequip") world.unequipItem(ws.playerId, msg);
      else if (msg.type === "moveItem") world.moveItem(ws.playerId, msg);
      else if (msg.type === "vendorBuy") world.vendorBuy(ws.playerId, msg.offerId);
      else if (msg.type === "vendorSell") world.vendorSell(ws.playerId, msg.uid || msg.from);
      else if (msg.type === "socketGem") world.socketGem(ws.playerId, msg);
      else if (msg.type === "unsocketGem") world.unsocketGem(ws.playerId, msg);
      else if (msg.type === "useFlask") world.useFlask(ws.playerId, msg.slot);
      else if (msg.type === "castSkill") world.castSkill(ws.playerId, msg);
      else if (msg.type === "setSkillSlot") world.setSkillSlot(ws.playerId, msg);
      else if (msg.type === "chat") world.playerChat(ws.playerId, msg.text);
      else if (msg.type === "respawn") world.respawnNow(ws.playerId);
      else if (msg.type === "townPortal") world.castTownPortal(ws.playerId);
      else if (msg.type === "usePortal") world.useTownPortal(ws.playerId, msg);
      else if (msg.type === "quest") {
        world.questAction(ws.playerId, msg);
        saveAccount(ws);
      } else if (msg.type === "chooseClass" || msg.type === "allocate" || msg.type === "respec") {
        const result = msg.type === "chooseClass"
          ? world.chooseClass(ws.playerId, msg.classId)
          : msg.type === "allocate"
            ? world.allocate(ws.playerId, msg.nodeId)
            : world.respec(ws.playerId, msg);
        ws.send(JSON.stringify({ type: "treeResult", ok: !!result?.ok, error: result?.error || "" }));
        if (result?.ok) saveAccount(ws);
      }
      } catch (err) {
        console.error("Grimhaven dropped a bad message.", err && err.message ? err.message : err);
      }
    });

    ws.on("close", () => {
      if (ws.accountId) online.delete(ws.accountId);
      saveAccount(ws).finally(() => {
        if (ws.playerId) world.removePlayer(ws.playerId);
      });
    });
  });

  let last = Date.now();
  let acc = 0;
  const saveTimer = setInterval(() => {
    for (const blob of world.consumeDirty()) {
      accounts.save(blob).catch((err) => {
        console.error("Grimhaven could not save that character.", err.message);
        world.markAccountDirty(blob.accountId);
      });
    }
  }, 15000);

  const timer = setInterval(() => {
    try {
      const now = Date.now();
      acc += now - last;
      last = now;
      let steps = 0;
      while (acc >= STEP_MS && steps < 4) {
        world.step(STEP_SEC);
        acc -= STEP_MS;
        steps += 1;
      }
      if (steps === 4) acc = 0;

      const pending = world.consumeEvents();
      for (const client of wss.clients) {
        if (client.readyState !== 1 || !client.playerId) continue;
        if (pending.length) {
          const zoneId = world.zoneOf(client.playerId);
          const mine = pending.filter((event) => {
            if (event.to && event.to !== client.playerId) return false;
            if (!event.global && event.zoneId && zoneId && event.zoneId !== zoneId) return false;
            return true;
          });
          if (mine.length) client.send(JSON.stringify({ type: "events", events: mine }));
        }
        const snap = world.snapshotFor(client.playerId);
        if (snap) client.send(JSON.stringify({ type: "state", ...snap }));
      }
    } catch (err) {
      console.error("Grimhaven recovered from a tick error.", err && err.message ? err.message : err);
    }
  }, STEP_MS);

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "0.0.0.0", () => resolve());
  });

  const address = server.address();
  const bound = typeof address === "object" && address ? address.port : port;

  return {
    port: bound,
    world,
    accounts,
    close: async () => {
      clearInterval(timer);
      clearInterval(saveTimer);
      for (const client of wss.clients) {
        if (client.accountId) {
          try {
            await saveAccount(client);
          } catch {
            /* already logged */
          }
        }
      }
      for (const client of wss.clients) client.terminate();
      await new Promise((resolve) => wss.close(() => resolve()));
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  startServer({ port })
    .then((srv) => {
      // A free host sleeps by sending SIGTERM. Save whoever is still connected.
      const stop = () => {
        srv.close().then(() => process.exit(0), () => process.exit(1));
      };
      process.once("SIGTERM", stop);
      process.once("SIGINT", stop);
      console.log("");
      console.log("  Grimhaven is running.");
      console.log(`  Open this address in your browser:  http://localhost:${srv.port}`);
      console.log("  Open it again in a second tab to play beside yourself.");
      console.log("  Stop the server with Ctrl+C.");
      console.log("");
    })
    .catch((err) => {
      if (err && err.code === "EADDRINUSE") {
        console.error(`Port ${port} is already in use. Try: PORT=3001 npm start`);
      } else {
        console.error(err.message || err);
      }
      process.exit(1);
    });
}
