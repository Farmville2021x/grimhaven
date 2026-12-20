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
  assert.match(block(hudCss, ".grim-cluster"), /flex:\s*0 0 auto/);
  assert.match(hudCss, /@media \(max-width:\s*1100px\)/);
  assert.match(hudCss, /--orb-inset:\s*calc\(var\(--orb\) \* 0\.68 \+ 14px\)/);
  assert.match(hudCss, /hud-tray-frame\.png/);
  assert.match(hudCss, /border-image:[^;]*108 fill/);
  assert.match(hudCss, /max-width:\s*1100px/);
});

test("browser inventory clears the minimap and the top-left stays empty", () => {
  const inventoryCss = readFileSync(path.join(root, "client/inventory.css"), "utf8");
  const inventoryJs = readFileSync(path.join(root, "client/inventory.js"), "utf8");
  const html = readFileSync(path.join(root, "client/index.html"), "utf8");
  assert.match(hudCss, /#stats\s*\{[^}]*display:\s*none\s*!important/);
  assert.match(html, /id="stats"/);
  assert.match(hudCss, /--map-clear:\s*248px/);
  assert.match(hudCss, /--map-side:\s*196px/);
  assert.match(hudCss, /--map-side:\s*162px/);
  assert.match(hudCss, /--orb-inset:/);
  assert.match(hudCss, /#grim-inventory\s*\{[^}]*right:\s*var\(--map-side\)\s*!important/);
  assert.match(inventoryJs, /--map-side/);
  assert.match(inventoryCss, /\.grim-inv-banner\s*\{[^}]*display:\s*flex/);
  assert.match(inventoryCss, /letter-spacing:\s*0\.16em/);
  assert.match(hudCss, /--orb-inset:\s*calc\(var\(--orb\) \* 1\.28 \+ 28px\)/);
});

test("godot HUD keeps life and mana labels clear of the dragon frames", () => {
  const hud = readFileSync(path.join(root, "godot/scripts/hud.gd"), "utf8");
  const inventory = readFileSync(path.join(root, "godot/scripts/inventory_panel.gd"), "utf8");
  const tree = readFileSync(path.join(root, "godot/scripts/tree_panel.gd"), "utf8");
  const book = readFileSync(path.join(root, "godot/scripts/character_select.gd"), "utf8");
  assert.match(hud, /_life_read\.z_index = 8/);
  assert.match(hud, /_mana_read\.z_index = 8/);
  assert.match(hud, /_life\.position\.x \+ dragon \+ 8\.0/);
  assert.match(hud, /_vol_label = _label\(_root, "Music"/);
  assert.match(inventory, /minimap_rect/);
  assert.match(inventory, /view\.x - map_rect\.position\.x \+ 22\.0/);
  assert.match(tree, /get_string_size\(label/);
  assert.match(book, /LEVEL %d/);
  assert.match(book, /_list\.select\(pick\)/);
  assert.match(book, /Choose a name in the book first/);
  assert.match(book, /_play_hint/);
  assert.match(book, /_fit_class_row/);
  assert.match(book, /_hint_needs_second_row/);
  assert.match(book, /view_w < 1265/);
  assert.match(book, /clip_text = false/);
});

test("godot zone load fills missing materials and covers the blue build flash", () => {
  const world = readFileSync(path.join(root, "godot/scripts/world.gd"), "utf8");
  const models = readFileSync(path.join(root, "godot/scripts/models.gd"), "utf8");
  const map = readFileSync(path.join(root, "godot/scripts/map_builder.gd"), "utf8");
  assert.match(world, /Entering Grimhaven/);
  assert.match(world, /ZoneVeil/);
  assert.match(world, /_reveal_zone/);
  assert.match(models, /ensure_tree_materials/);
  assert.match(models, /fallback_material/);
  assert.match(models, /clear_overrides/);
  assert.match(map, /_bind_multimesh_material/);
  assert.match(map, /_bake_mesh/);
  assert.match(map, /GrimModels.release_visual/);
});
