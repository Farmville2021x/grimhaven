import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { startServer } from "../server/index.js";
import { assetFingerprint, resolveAssetVersion } from "../server/http.js";

function get(port, urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: "127.0.0.1", port, path: urlPath, headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks),
      }));
    });
    req.on("error", reject);
  });
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("asset version prefers a git commit, then the package version", () => {
  assert.equal(
    resolveAssetVersion({
      env: { RENDER_GIT_COMMIT: "AbCDEF1234567890aaaa" },
      exec: () => { throw new Error("git should not run"); },
      readPackage: () => ({ version: "9.9.9" }),
    }),
    "abcdef123456",
  );
  assert.equal(
    resolveAssetVersion({
      env: {},
      exec: () => { throw new Error("no git"); },
      readPackage: () => ({ version: "0.1.0" }),
    }),
    "0.1.0",
  );
});

function unpackedTree(name, mtime) {
  const dir = mkdtempSync(path.join(tmpdir(), `grim-asset-${name}-`));
  mkdirSync(path.join(dir, "client", "models"), { recursive: true });
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ version: "0.1.0" }));
  writeFileSync(path.join(dir, "client", "main.js"), "export const build = 1;\n");
  writeFileSync(path.join(dir, "client", "models", "ranger.glb"), Buffer.alloc(64, 7));
  const when = new Date(mtime);
  for (const rel of ["package.json", "client/main.js", "client/models/ranger.glb"]) {
    utimesSync(path.join(dir, rel), when, when);
  }
  return dir;
}

test("a tree with no .git and no deploy sha gets a fresh fingerprint", () => {
  const older = unpackedTree("a", "2024-01-01T00:00:00Z");
  const same = unpackedTree("b", "2024-01-01T00:00:00Z");
  const newer = unpackedTree("c", "2024-06-01T00:00:00Z");
  try {
    assert.equal(existsDir(path.join(older, ".git")), false);
    const version = (root) => resolveAssetVersion({
      env: {},
      root,
      exec: () => { throw new Error("no git"); },
      readPackage: () => ({ version: "0.1.0" }),
    });
    const first = version(older);
    const again = version(older);
    assert.equal(first, again);
    assert.equal(version(same), first);
    assert.match(first, /^[0-9a-f]{12}$/);
    assert.notEqual(first, "0.1.0");
    assert.equal(assetFingerprint(older), first);
    const moved = version(newer);
    assert.match(moved, /^[0-9a-f]{12}$/);
    assert.notEqual(moved, first);

    const grown = path.join(newer, "client", "models", "ranger.glb");
    writeFileSync(grown, Buffer.alloc(128, 7));
    utimesSync(grown, new Date("2024-06-01T00:00:00Z"), new Date("2024-06-01T00:00:00Z"));
    assert.notEqual(version(newer), moved);

    assert.equal(
      resolveAssetVersion({
        env: { RENDER_GIT_COMMIT: "abc1234def567890" },
        root: older,
        exec: () => { throw new Error("git should not run"); },
        readPackage: () => ({ version: "0.1.0" }),
      }),
      "abc1234def56",
    );
  } finally {
    rmSync(older, { recursive: true, force: true });
    rmSync(same, { recursive: true, force: true });
    rmSync(newer, { recursive: true, force: true });
  }
});

function existsDir(dir) {
  try {
    return statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

test("cache headers, compression, and /healthz", async () => {
  const server = await startServer({ port: 0, databaseUrl: "" });
  const port = server.port;
  try {
    const health = await get(port, "/healthz");
    assert.equal(health.status, 200);
    assert.match(health.headers["cache-control"], /no-store/);
    assert.deepEqual(JSON.parse(health.body.toString()), { ok: true });

    const page = await get(port, "/");
    assert.equal(page.status, 200);
    assert.match(page.headers["content-type"], /html/);
    assert.match(page.headers["cache-control"], /no-store/);
    const html = page.body.toString("utf8");
    const version = html.match(/GRIM_ASSET_V="([^"]+)"/)?.[1];
    assert.ok(version, "page should publish the asset version");
    assert.match(html, new RegExp(`/v/${version}/vendor/three/build/three.module.js`));
    assert.match(html, new RegExp(`/v/${version}/vendor/three/examples/jsm/`));

    const css = await get(port, "/charselect.css");
    assert.equal(css.status, 200);
    assert.match(css.headers["cache-control"], /no-cache/);
    assert.ok(css.headers.etag);
    assert.equal(/immutable/.test(css.headers["cache-control"] || ""), false);
    assert.match(css.body.toString("utf8"), new RegExp(`/v/${version}/fonts/Cinzel-wght.ttf`));

    const script = await get(port, "/main.js");
    assert.equal(script.status, 200);
    assert.match(script.headers["cache-control"], /no-cache/);
    assert.ok(script.headers.etag);
    const again = await get(port, "/main.js", { "if-none-match": script.headers.etag });
    assert.equal(again.status, 304);

    const shared = await get(port, "/shared/tiles.js");
    assert.equal(shared.status, 200);
    assert.match(shared.headers["cache-control"], /no-cache/);
    assert.ok(shared.headers.etag);

    const redirect = await get(port, "/models/wall.glb");
    assert.equal(redirect.status, 302);
    assert.match(redirect.headers["cache-control"], /no-store/);
    assert.equal(redirect.headers.location, `/v/${version}/models/wall.glb`);

    const modelPath = `/v/${version}/models/wall.glb`;
    const model = await get(port, modelPath, { "accept-encoding": "gzip, br" });
    assert.equal(model.status, 200);
    assert.match(model.headers["cache-control"], /public/);
    assert.match(model.headers["cache-control"], /max-age=31536000/);
    assert.match(model.headers["cache-control"], /immutable/);
    assert.ok(model.headers.etag);
    assert.equal(model.headers["content-encoding"], undefined);
    assert.equal(model.body.subarray(0, 4).toString(), "glTF");
    const modelAgain = await get(port, modelPath, { "if-none-match": model.headers.etag });
    assert.equal(modelAgain.status, 304);

    const texture = await get(port, `/v/${version}/textures/dirt.png`);
    assert.equal(texture.status, 200);
    assert.match(texture.headers["cache-control"], /immutable/);
    assert.ok(texture.headers.etag);

    const font = await get(port, `/v/${version}/fonts/Cinzel-wght.ttf`);
    assert.equal(font.status, 200);
    assert.match(font.headers["cache-control"], /immutable/);

    const loginFile = readFileSync(path.join(root, "client/assets/music/login.ogg"));
    const townFile = readFileSync(path.join(root, "client/assets/music/town.mp3"));
    assert.equal(loginFile.subarray(0, 4).toString(), "OggS");
    const musicRedirect = await get(port, "/assets/music/login.ogg");
    assert.equal(musicRedirect.status, 302);
    assert.equal(musicRedirect.headers.location, `/v/${version}/assets/music/login.ogg`);

    const oggPath = `/v/${version}/assets/music/login.ogg`;
    const ogg = await get(port, oggPath, { "accept-encoding": "gzip, br", range: "bytes=0-1023" });
    assert.equal(ogg.status, 206);
    assert.match(ogg.headers["content-type"], /^audio\/ogg/);
    assert.equal(ogg.headers["content-encoding"], undefined);
    assert.match(ogg.headers["accept-ranges"] || "", /bytes/);
    assert.equal(ogg.headers["content-range"], `bytes 0-1023/${loginFile.length}`);
    assert.equal(ogg.body.length, 1024);
    assert.equal(ogg.body.equals(loginFile.subarray(0, 1024)), true);
    assert.match(ogg.headers["cache-control"], /immutable/);
    const oggAgain = await get(port, oggPath, { "if-none-match": ogg.headers.etag });
    assert.equal(oggAgain.status, 304);

    const mp3 = await get(port, `/v/${version}/assets/music/town.mp3`, { "accept-encoding": "gzip" });
    assert.equal(mp3.status, 200);
    assert.match(mp3.headers["content-type"], /^audio\/mpeg/);
    assert.equal(mp3.headers["content-encoding"], undefined);
    assert.equal(mp3.body.length, townFile.length);
    assert.equal(mp3.body.equals(townFile), true);

    const three = await get(port, `/v/${version}/vendor/three/build/three.module.js`, { "accept-encoding": "br" });
    assert.equal(three.status, 200);
    assert.match(three.headers["cache-control"], /immutable/);
    assert.equal(three.headers["content-encoding"], "br");
    const threeText = brotliDecompressSync(three.body).toString("utf8");
    assert.match(threeText, /THREE|three/i);

    const gzipped = await get(port, "/main.js", { "accept-encoding": "gzip" });
    assert.equal(gzipped.headers["content-encoding"], "gzip");
    assert.match(gzipped.headers.vary || "", /Accept-Encoding/i);
    const js = gunzipSync(gzipped.body).toString("utf8");
    assert.match(js, /import/);

    const brCss = await get(port, "/style.css", { "accept-encoding": "br, gzip" });
    assert.equal(brCss.headers["content-encoding"], "br");
    const cssBody = brotliDecompressSync(brCss.body).toString("utf8");
    assert.match(cssBody, /\{/);

    const missing = await get(port, `/v/${version}/server/index.js`);
    assert.equal(missing.status, 404);
  } finally {
    await server.close();
  }
});

test("the character stage does not prefetch every class model", () => {
  const src = readFileSync(path.join(root, "client/charstage.js"), "utf8");
  assert.equal(src.includes('urls.add("/models/reaver.glb")'), false);
  assert.equal(src.includes('urls.add("/models/necromancer.glb")'), false);
  assert.match(src, /classModelRequest/);
  const render = readFileSync(path.join(root, "client/render.js"), "utf8");
  assert.match(render, /export function loadWorldModels/);
  assert.match(render, /loadTitleModels\(\)/);
  assert.equal(render.includes("loadModels()"), false);
  const server = readFileSync(path.join(root, "server/index.js"), "utf8");
  assert.match(server, /process\.env\.PORT/);
  assert.match(server, /SIGTERM/);
});
