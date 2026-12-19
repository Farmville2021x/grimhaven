import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(rel) {
  return readFileSync(path.join(root, rel));
}

function jpegSize(buf) {
  assert.equal(buf[0], 0xff);
  assert.equal(buf[1], 0xd8);
  let i = 2;
  while (i + 8 < buf.length) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1];
    if (marker === 0xd8) {
      i += 2;
      continue;
    }
    if (marker === 0xd9) break;
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error("JPEG size marker missing");
}

test("login art is the painted gate and the dragon frame", () => {
  const png = read("client/textures/login-frame.png");
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 768);
  assert.equal(png.readUInt32BE(20), 870);
  const jpeg = jpegSize(read("client/textures/login-backdrop.jpg"));
  assert.deepEqual(jpeg, { width: 1280, height: 720 });

  const credits = read("CREDITS.md").toString("utf8");
  assert.match(credits, /client\/textures\/login-backdrop\.jpg/);
  assert.match(credits, /client\/textures\/login-frame\.png/);
  assert.match(credits, /Original Grimhaven UI art/);
});

test("login screen keeps sign-in, create account, guest play, and Enter submit", () => {
  const js = read("client/login.js").toString("utf8");
  assert.match(js, /id="grim-user"/);
  assert.match(js, /id="grim-pass"/);
  assert.match(js, /id="grim-session"/);
  assert.match(js, /maxlength="16"/);
  assert.match(js, /maxlength="72"/);
  assert.match(js, /data-mode="login"/);
  assert.match(js, /data-mode="register"/);
  assert.match(js, /data-act="guest"/);
  assert.match(js, /type: "join"/);
  assert.match(js, /password: pass\.value/);
  assert.match(js, /localStorage\.getItem\("grimhaven-user"\)/);
  assert.match(js, /localStorage\.getItem\("grimhaven-name"\)/);
  assert.match(js, /form\.addEventListener\("submit"/);
  assert.match(js, /assetUrl\("\/textures\/login-frame\.png"\)/);
  assert.match(js, /start\(mode\)/);
  assert.match(js, /start\("join"\)/);
});

test("login css stays on the account screen and uses the dragon frame", () => {
  const css = read("client/login.css").toString("utf8");
  const html = read("client/index.html").toString("utf8");
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = [];
  for (const match of body.matchAll(/([^{}]+)\{/g)) {
    const selector = match[1].trim();
    if (!selector || selector.startsWith("@")) continue;
    selectors.push(selector);
  }
  assert.ok(selectors.length > 8);
  for (const selector of selectors) {
    assert.match(selector, /#grim-login/, selector);
  }
  assert.equal(/#hud|#grim-roster|#grim-create|#grim-stage|#grim-class|inventory|canvas/.test(body), false);
  assert.match(body, /login-backdrop\.jpg/);
  assert.match(body, /background-size:\s*cover|center\s*\/\s*cover/);
  assert.match(body, /aspect-ratio:\s*768\s*\/\s*870/);
  assert.match(body, /drop-shadow\(0 18px 40px rgba\(0,\s*0,\s*0,\s*0\.85\)\)/);
  assert.match(body, /#grim-login\.grim-hidden\s*\{\s*display:\s*none\s*!important/);
  assert.match(body, /Cinzel/);
  assert.match(body, /Source Serif 4/);
  assert.match(html, /charselect\.css/);
  const loginAt = html.indexOf("/login.css");
  const charsAt = html.indexOf("/charselect.css");
  assert.ok(loginAt > charsAt && charsAt > 0);
});
