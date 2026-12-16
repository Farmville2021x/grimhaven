// Starts the web page and the game loop.
// One process does both: it shows the site, and it runs the world.

import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import { WebSocketServer } from "ws";
import { TICK_HZ } from "../shared/balance.js";
import { loadDefs } from "./defs.js";
import { createWorld } from "./world.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const STEP_MS = 1000 / TICK_HZ;
const STEP_SEC = 1 / TICK_HZ;

export async function startServer({ port = 3000 } = {}) {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const app = express();
  app.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use("/shared", express.static(path.join(root, "shared")));
  app.use("/vendor/three", express.static(path.join(root, "node_modules/three")));
  app.use(express.static(path.join(root, "client")));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  wss.on("connection", (ws) => {
    ws.on("message", (buf, isBinary) => {
      if (isBinary || buf.length > 6000) return;
      let msg;
      try {
        msg = JSON.parse(buf.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;

      if (msg.type === "join" && !ws.playerId) {
        const player = world.addPlayer(msg.name);
        if (!player) {
          ws.send(JSON.stringify({ type: "full" }));
          return;
        }
        ws.playerId = player.id;
        ws.send(
          JSON.stringify({
            type: "welcome",
            id: player.id,
            map: world.mapPayload(player.id),
            items: defs.items,
            enemies: defs.enemies.map((enemy) => ({
              id: enemy.id,
              name: enemy.name,
              blurb: enemy.blurb || "",
              miniBoss: !!enemy.miniBoss,
              tint: enemy.tint || "#888888",
              shape: enemy.shape || "",
              xp: enemy.xp || 0,
            })),
          }),
        );
        return;
      }

      if (!ws.playerId) return;
      if (msg.type === "input") world.handleInput(ws.playerId, msg);
      else if (msg.type === "equip") world.equip(ws.playerId, msg.uid);
      else if (msg.type === "chat") world.playerChat(ws.playerId, msg.text);
      else if (msg.type === "respawn") world.respawnNow(ws.playerId);
    });

    ws.on("close", () => {
      if (ws.playerId) world.removePlayer(ws.playerId);
    });
  });

  let last = Date.now();
  let acc = 0;
  const timer = setInterval(() => {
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
    close: async () => {
      clearInterval(timer);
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
