import assert from "node:assert/strict";
import test from "node:test";
import { WebSocket } from "ws";
import { startServer } from "../server/index.js";

function waitFor(check, timeout = 4000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      if (check()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - start > timeout) {
        clearInterval(timer);
        reject(new Error("timed out waiting for the next inventory state"));
      }
    }, 20);
  });
}

function join(port, name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    const bag = { ws, welcome: null, states: [], events: [] };
    ws.on("message", (buf) => {
      const msg = JSON.parse(buf.toString());
      if (msg.type === "welcome") bag.welcome = msg;
      else if (msg.type === "state") bag.states.push(msg);
      else if (msg.type === "events") bag.events.push(...msg.events);
    });
    ws.on("open", () => {
      ws.send(JSON.stringify({ type: "join", name }));
      resolve(bag);
    });
    ws.on("error", reject);
  });
}

function overlaps(inventory, x, y, w, h, ignoreUid) {
  return inventory.some((row) => {
    if (row.item.uid === ignoreUid) return false;
    const rw = row.item.w || 1;
    const rh = row.item.h || 1;
    return x < row.x + rw && x + w > row.x && y < row.y + rh && y + h > row.y;
  });
}

function freeCell(inventory, w, h, ignoreUid, avoid) {
  for (let y = 0; y <= 5 - h; y++) {
    for (let x = 0; x <= 12 - w; x++) {
      if (avoid && x === avoid.x && y === avoid.y) continue;
      if (!overlaps(inventory, x, y, w, h, ignoreUid)) return { x, y };
    }
  }
  return null;
}

test("two clients equip, move, and socket through the server", { timeout: 15000 }, async () => {
  const server = await startServer({ port: 0 });
  const sockets = [];
  try {
    const ada = await join(server.port, "Ada");
    const ben = await join(server.port, "Ben");
    sockets.push(ada.ws, ben.ws);
    await waitFor(() => ada.welcome && ben.welcome && ada.states.length && ben.states.length);
    ada.ws.send(JSON.stringify({ type: "chooseClass", classId: "knight" }));
    ben.ws.send(JSON.stringify({ type: "chooseClass", classId: "ranger" }));
    await waitFor(() => ada.states.at(-1).you?.equipment?.mainHand?.baseId === "rusty_sword");
    await waitFor(() => ben.states.at(-1).you?.equipment?.mainHand?.baseId === "hunters_bow");

    const player = server.world.debug.player(ada.welcome.id);
    assert.equal(server.world.debug.give(player.id, "rusted_cuirass", 1), true);
    await waitFor(() => ada.states.at(-1).you.inventory.some((row) => row.item?.baseId === "rusted_cuirass"));
    const body = ada.states.at(-1).you.inventory.find((row) => row.item.baseId === "rusted_cuirass");
    ada.ws.send(JSON.stringify({ type: "equip", from: body.item.uid, slot: "body" }));
    await waitFor(() => ada.states.at(-1).you.equipment.body?.baseId === "rusted_cuirass");
    assert.equal(ada.states.at(-1).you.inventory.some((row) => row.item?.uid === body.item.uid), false);

    const back = freeCell(ada.states.at(-1).you.inventory, body.item.w || 2, body.item.h || 3);
    ada.ws.send(JSON.stringify({ type: "unequip", slot: "body", x: back.x, y: back.y }));
    await waitFor(() => ada.states.at(-1).you.equipment.body == null);
    const returned = ada.states.at(-1).you.inventory.find((row) => row.item.uid === body.item.uid);
    assert.equal(returned.x, back.x);
    assert.equal(returned.y, back.y);

    const dest = freeCell(
      ada.states.at(-1).you.inventory,
      returned.item.w || 2,
      returned.item.h || 3,
      returned.item.uid,
      returned,
    );
    assert.ok(dest);
    ada.ws.send(JSON.stringify({ type: "moveItem", from: returned.item.uid, x: dest.x, y: dest.y }));
    await waitFor(() => {
      const row = ada.states.at(-1).you.inventory.find((entry) => entry.item.uid === returned.item.uid);
      return row && row.x === dest.x && row.y === dest.y;
    });

    const host = ada.states.at(-1).you.equipment.mainHand;
    const empty = host.sockets.findIndex((sock) => !sock.gem);
    assert.ok(empty >= 0);
    const gemSpot = freeCell(ada.states.at(-1).you.inventory, 1, 1);
    const gem = {
      uid: "gemwire",
      itemId: "sample_gem",
      baseId: "sample_gem",
      name: "Crimson Gem",
      rarity: "common",
      type: "gem",
      w: 1,
      h: 1,
      qty: 1,
      x: gemSpot.x,
      y: gemSpot.y,
      sockets: [],
      links: [],
    };
    player.inventory.push(gem);
    await waitFor(() => ada.states.at(-1).you.inventory.some((row) => row.item?.uid === "gemwire" && row.item.type === "gem"));
    ada.ws.send(JSON.stringify({ type: "socketGem", from: "gemwire", item: host.uid, socketIndex: empty }));
    await waitFor(() => ada.states.at(-1).you.equipment.mainHand.sockets[empty]?.gem?.uid === "gemwire");
    assert.equal(ada.states.at(-1).you.inventory.some((row) => row.item?.uid === "gemwire"), false);

    const out = freeCell(ada.states.at(-1).you.inventory, 1, 1);
    ada.ws.send(JSON.stringify({ type: "unsocketGem", item: host.uid, socketIndex: empty, x: out.x, y: out.y }));
    await waitFor(() => ada.states.at(-1).you.equipment.mainHand.sockets[empty]?.gem == null);
    assert.ok(ada.states.at(-1).you.inventory.some((row) => row.item?.uid === "gemwire" && row.x === out.x && row.y === out.y));

    ada.ws.send(JSON.stringify({ type: "chat", text: "The cuirass fits." }));
    await waitFor(() => ben.events.some((event) => event.kind === "chat" && event.text === "The cuirass fits." && event.name === "Ada"));
    assert.equal(ben.states.at(-1).you.equipment.mainHand.baseId, "hunters_bow");
  } finally {
    for (const ws of sockets) ws.terminate();
    await server.close();
  }
});
