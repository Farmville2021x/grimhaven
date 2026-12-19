import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const panel = readFileSync(new URL("../godot/scripts/inventory_panel.gd", import.meta.url), "utf8");
const items = readFileSync(new URL("../godot/scripts/items.gd", import.meta.url), "utf8");
const playtest = readFileSync(new URL("../godot/scripts/playtest_check.gd", import.meta.url), "utf8");

test("godot inventory hover tooltips cover bags, gear, flasks, and gems", () => {
  assert.match(panel, /_hover_under_mouse/);
  assert.match(panel, /_place_tip/);
  assert.match(panel, /hover_uid/);
  assert.match(panel, /tooltip_visible/);
  assert.match(items, /tooltip_card/);
  assert.match(items, /Sell value/);
  assert.match(playtest, /hovering a bag item shows the tooltip/);
  assert.match(playtest, /hovering a socketed gem shows its tooltip/);
});

test("godot inventory uses a dark panel and cursor-attached pickup", () => {
  assert.match(panel, /#141218/);
  assert.doesNotMatch(panel, /ui-dark-iron/);
  assert.match(panel, /press_item/);
  assert.match(panel, /_start_hold/);
  assert.match(panel, /cursor_item_visible/);
  assert.match(panel, /_ghost/);
  assert.match(playtest, /picked bag item rides on the cursor/);
});
