import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const hudJs = readFileSync(path.join(root, "client/hud.js"), "utf8");
const hudCss = readFileSync(path.join(root, "client/hud.css"), "utf8");

function block(css, selector) {
  const start = css.indexOf(selector);
  assert.ok(start >= 0, selector);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  return css.slice(open + 1, close);
}

test("the bottom HUD is two corner clusters with an open middle", () => {
  const lifeAt = hudJs.indexOf("grim-cluster grim-cluster-life");
  const manaAt = hudJs.indexOf("grim-cluster grim-cluster-mana");
  assert.ok(lifeAt > 0 && manaAt > lifeAt);
  const life = hudJs.slice(lifeAt, manaAt);
  const mana = hudJs.slice(manaAt, hudJs.indexOf("const hud ="));
  assert.match(life, /grim-orb life/);
  assert.match(life, /grim-readout life/);
  assert.match(life, /grim-flask-row/);
  assert.match(life, /grim-xp/);
  assert.doesNotMatch(life, /grim-skill-row/);
  assert.match(mana, /grim-orb mana/);
  assert.match(mana, /grim-readout mana/);
  assert.match(mana, /grim-skill-row/);
  assert.match(mana, /grim-tools/);
  assert.doesNotMatch(mana, /grim-flask-row/);
  assert.match(hudJs, /dragon-orb-frame\.png/);
  assert.match(hudJs, /assetUrl\("\/textures\/dragon-orb-frame\.png"\)/);
  assert.match(hudJs, /class="grim-dragon"/);
  assert.doesNotMatch(hudJs, /function dragonSvg|function frameSvg|grim-bronze-/);
  assert.match(hudCss, /\.grim-dragon\s*\{[^}]*pointer-events:\s*none/);
  assert.match(hudCss, /width:\s*calc\(100% \/ 0\.45\)/);
  assert.match(hudCss, /\.grim-orb\.mana \.grim-dragon\s*\{[^}]*scaleX\(-1\)/);
  assert.match(hudJs, /grim-skill-picker/);
  assert.match(hudJs, /skillRow\.appendChild\(picker\)/);
  assert.doesNotMatch(hudJs, /grim-dock|grim-held|minmax\(0,\s*1fr\)/);

  const consoleRule = block(hudCss, "#grim-console");
  assert.match(consoleRule, /pointer-events:\s*none/);
  assert.match(consoleRule, /justify-content:\s*space-between/);
  assert.doesNotMatch(consoleRule, /background|grid-template-columns|1fr/);
  assert.match(block(hudCss, ".grim-cluster"), /pointer-events:\s*auto/);
  assert.match(hudCss, /\.grim-tray-life[\s\S]*border-radius:\s*8px var\(--tray-cap\)/);
  assert.match(hudCss, /\.grim-tray-mana[\s\S]*border-radius:\s*var\(--tray-cap\)/);
  assert.match(hudCss, /max-width:\s*1100px/);
});
