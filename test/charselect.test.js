import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { classIcon, previewWeaponStyle } from "../client/charicons.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("each class has a painted seal and the weapon style its model uses", () => {
  const data = JSON.parse(readFileSync(path.join(root, "data/classes.json"), "utf8"));
  assert.equal(data.classes.length, 5);
  for (const cls of data.classes) {
    const icon = classIcon(cls.id);
    assert.match(icon, /<svg/i, cls.id);
    assert.equal(/stroke\s*[:=]\s*["']?#000/i.test(icon), false, cls.id);
    assert.ok(previewWeaponStyle(cls.id), cls.id);
  }
  assert.equal(previewWeaponStyle("knight"), "sword");
  assert.equal(previewWeaponStyle("ranger"), "bow");
  assert.equal(previewWeaponStyle("necromancer"), "necro");
  assert.equal(previewWeaponStyle("mage"), "magic");
  assert.match(classIcon("unchosen"), /<svg/i);
});

test("character screen css does not reach the HUD or the orb bar", () => {
  const css = readFileSync(path.join(root, "client/charselect.css"), "utf8");
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = body.split("}").map((part) => part.split("{")[0]).filter((selector) => selector.trim());
  for (const selector of rules) {
    if (selector.includes("@font-face") || selector.includes("@media")) continue;
    assert.match(selector, /#grim-/, selector.trim());
  }
  assert.equal(/#hud|#btn-|hud\.css|orb/.test(body), false);
});
