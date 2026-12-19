extends SceneTree

# Headless checks for the protocol helpers. No window and no server.

const Sim = preload("res://scripts/sim.gd")


func _init() -> void:
	var failed := _run()
	if failed == 0:
		print("GRIMHAVEN_GODOT_OK")
	else:
		push_error("GRIMHAVEN_GODOT_FAIL %s" % failed)
	quit(failed)


func _run() -> int:
	var failed := 0
	failed += _expect(Sim.ws_url_from("https://grimhaven.noconfig.online") == "wss://grimhaven.noconfig.online", "https to wss")
	failed += _expect(Sim.ws_url_from("https://grimhaven.noconfig.online/") == "wss://grimhaven.noconfig.online", "trim slash")
	failed += _expect(Sim.ws_url_from("http://localhost:3000") == "ws://localhost:3000", "localhost")
	failed += _expect(Sim.ws_url_from("ws://127.0.0.1:3000") == "ws://127.0.0.1:3000", "ws passthrough")
	var flags: Dictionary = Sim.screen_flags(true, false, false, false)
	failed += _expect(bool(flags["up"]) and bool(flags["left"]) and not bool(flags["down"]) and not bool(flags["right"]), "W is north-west")
	var south: Dictionary = Sim.screen_flags(false, true, false, false)
	failed += _expect(bool(south["down"]) and bool(south["right"]), "S is south-east")
	failed += _expect(Sim.is_movement_skill(["Attack", "Movement"]), "movement tag")
	failed += _expect(not Sim.is_movement_skill(["Attack", "Melee"]), "attack is not movement")
	failed += _expect(Sim.is_movement_skill("dash") and Sim.is_movement_skill("leap") and Sim.is_movement_skill("blink"), "dash leap blink")
	failed += _expect(not Sim.is_movement_skill("swing"), "swing plants")
	failed += _expect(is_equal_approx(Sim.action_lock_duration(0.0), 0.28), "default plant")
	var planted := Sim.action_lock_duration(0.46)
	failed += _expect(planted >= 0.12 and planted <= 0.35, "plant window")
	var map := {
		"cols": 3,
		"rows": 3,
		"tileSize": 32,
		"tiles": [0, 0, 0, 0, 3, 0, 0, 0, 0],
	}
	failed += _expect(Sim.blocked_circle(map, 48, 48, 10), "wall blocks")
	failed += _expect(not Sim.blocked_circle(map, 16, 16, 10), "grass is open")
	failed += _expect(Sim.is_safe_position({"cols": 1, "rows": 1, "tileSize": 32, "tiles": [2]}, 8, 8), "stone is safe")
	var slid := Sim.try_move(Vector2(20, 48), 40, 0, map, 10)
	failed += _expect(is_equal_approx(slid.x, 20) and is_equal_approx(slid.y, 48), "slide along a wall")
	var walked := Sim.try_move(Vector2(16, 16), 8, 0, map, 10)
	failed += _expect(is_equal_approx(walked.x, 24), "open step")
	var memory := {"boss": false}
	failed += _expect(Sim.resolve_music(true, true, "crypt", "dungeon", [], 0, 0, "", memory) == "login", "menu music")
	failed += _expect(Sim.resolve_music(false, false, "grimhaven", "town", [], 0, 0, "", memory) == "login", "before welcome")
	failed += _expect(Sim.resolve_music(false, true, "grimhaven", "", [], 0, 0, "", memory) == "town", "town music")
	failed += _expect(Sim.resolve_music(false, true, "graveyard", "outdoor", [], 0, 0, "", memory) == "graveyard", "wild music")
	var bosses := [{"id": "b1", "boss": 1, "hp": 200, "x": 100, "y": 0, "aggro": 1, "windup": 0}]
	var engaged := {"boss": false}
	failed += _expect(Sim.resolve_music(false, true, "crypt", "dungeon", bosses, 100, 0, "", engaged) == "boss", "boss music")
	failed += _expect(bool(engaged["boss"]), "boss latched")

	failed += _inventory_checks()
	failed += _unique_checks()
	failed += _passive_checks()
	failed += _vendor_gem_checks()
	failed += _skill_checks()
	return failed


func _inventory_checks() -> int:
	var failed := 0
	failed += _expect(GrimItems.GRID_COLS == 12 and GrimItems.GRID_ROWS == 5, "pack is 12 by 5")
	failed += _expect(GrimItems.EQUIPMENT_SLOTS.size() == 15, "fifteen equipment slots")
	failed += _expect(GrimItems.FLASK_SLOTS.size() == 5, "five flask slots")
	failed += _expect(GrimItems.rarity_label("unique") == "Unique", "unique label")
	failed += _expect(_rarity_hex("common") == "#f4f4f4", "common white")
	failed += _expect(_rarity_hex("magic") == "#3d8bff", "magic blue")
	failed += _expect(_rarity_hex("rare") == "#f2d230", "rare yellow")
	failed += _expect(_rarity_hex("unique") == "#ff7a18", "unique orange")
	var item := {
		"uid": "u1",
		"baseId": "shadowfang",
		"name": "Shadowfang",
		"rarity": "unique",
		"itemLevel": 12,
		"w": 1,
		"h": 3,
		"affixes": [{"text": "+16% melee damage.", "active": true}, {"text": "Life leech", "active": false}],
		"visual": {"icon": "uniques/shadowfang.png", "equipped": "uniques/shadowfang_equipped.glb", "drop": "uniques/shadowfang_drop.glb"},
	}
	var tip := GrimItems.tooltip_text(item)
	failed += _expect(tip.contains("Shadowfang") and tip.contains("item level 12") and tip.contains("+16% melee damage."), "unique tooltip")
	failed += _expect(tip.contains("Not active yet"), "inactive affix marked")
	failed += _expect(GrimItems.icon_path(item) == "res://assets/icons/uniques/shadowfang.png", "unique icon path")
	failed += _expect(GrimItems.silhouette({"baseId": "rusty_sword"}) != "", "silhouette fallback")
	var you := {
		"inventory": [
			{"item": {"uid": "g1", "baseId": "gold", "name": "Gold", "qty": 18, "w": 1, "h": 1}, "x": 0, "y": 0, "qty": 18},
			{"item": {"uid": "s1", "baseId": "rusty_sword", "name": "Rusty Sword", "w": 1, "h": 3}, "x": 1, "y": 0},
		],
		"equipment": {"mainHand": null},
	}
	failed += _expect(GrimItems.gold_of(you) == 18, "gold from pack")
	failed += _expect(GrimItems.gold_of({"vendor": {"gold": 42}, "inventory": []}) == 42, "gold from vendor")
	var spot := GrimItems.find_free(you, {"w": 1, "h": 1})
	failed += _expect(spot.x == 2 and spot.y == 0, "first free pack cell")
	var equip := GrimItems.equip_message("s1", "mainHand")
	failed += _expect(str(equip.get("type")) == "equip" and str(equip.get("from")) == "s1" and str(equip.get("slot")) == "mainHand", "equip message")
	var unequip := GrimItems.unequip_message("body", 3, 1)
	failed += _expect(str(unequip.get("type")) == "unequip" and int(unequip.get("x")) == 3, "unequip message")
	var move := GrimItems.move_message("s1", 4, 2)
	failed += _expect(str(move.get("type")) == "moveItem" and int(move.get("y")) == 2, "move message")
	failed += _expect(str(GrimItems.flask_message("flask2").get("slot")) == "flask2", "flask message")
	failed += _expect(FileAccess.file_exists("res://assets/icons/uniques/shadowfang.png"), "shadowfang icon synced")
	failed += _expect(FileAccess.file_exists("res://assets/icons/uniques/kingsblood.png"), "kingsblood icon synced")
	return failed


func _unique_checks() -> int:
	var failed := 0
	failed += _expect(GrimUniques.UNIQUE_IDS.size() == 23, "twenty-three uniques")
	failed += _expect(GrimUniques.is_built_in_weapon("Weapon_Sword"), "built-in weapon name")
	failed += _expect(not GrimUniques.is_built_in_weapon("hand_R_socket"), "socket is not a weapon mesh")
	failed += _expect(GrimUniques.DROP_SCALE == 20.0, "drop scale matches the fitted orc")
	failed += _expect(GrimUniques.glow_factor(0.0, 0.0) > 0.8, "glow stays near the painted value")
	failed += _expect(FileAccess.file_exists("res://assets/models/uniques/shadowfang_equipped.glb"), "shadowfang equipped model")
	failed += _expect(FileAccess.file_exists("res://assets/models/uniques/duskwhisper_equipped_L.glb"), "duskwhisper left dagger")
	failed += _expect(FileAccess.file_exists("res://assets/models/uniques/widowmakers_equipped_L.glb"), "widowmakers left dagger")
	failed += _expect(FileAccess.file_exists("res://assets/models/uniques/crowfeather_bow_equipped.glb"), "crowfeather bow")
	failed += _expect(FileAccess.file_exists("res://assets/models/uniques/nightpiercer_drop.glb"), "nightpiercer drop")
	failed += _expect(FileAccess.file_exists("res://assets/models/uniques/plaguewood_longbow_equipped.glb"), "plaguewood bow")
	failed += _expect(FileAccess.file_exists("res://assets/models/uniques/kingsblood_equipped.glb"), "kingsblood hip flask")
	var items := _items_by_id()
	var wrath = items.get("wrathbrand", {})
	failed += _expect(typeof(wrath) == TYPE_DICTIONARY and str(wrath.get("visual", {}).get("glow", "")) == "wrathbrand_glow", "wrathbrand glow name")
	var bow = items.get("crowfeather_bow", {})
	failed += _expect(str(bow.get("visual", {}).get("draw", "")) == "Draw", "bow draw morph")
	failed += _expect(str(bow.get("visual", {}).get("hand", "")) == "left", "bow sits in the left hand")
	var flask = items.get("kingsblood", {})
	failed += _expect(str(flask.get("visual", {}).get("socket", "")) == "pelvis", "flask hangs from pelvis")
	return failed


func _passive_checks() -> int:
	var failed := 0
	var tree := GrimPassives.new()
	var passives: Dictionary = _read_json("res://assets/data/passives.json")
	tree.load_from(passives)
	failed += _expect(tree.node_count() == 1114, "passive tree has 1114 nodes")
	failed += _expect(tree.start_node("knight") == "start_knight", "warrior start")
	failed += _expect(tree.start_node("reaver") == "start_reaver", "reaver start")
	failed += _expect(tree.points_for_level(1) == 0, "no points at level 1")
	failed += _expect(tree.points_for_level(10) == 9, "nine points at level 10")
	var start := tree.node_by_id("start_knight")
	failed += _expect(str(start.get("type", "")) == "start", "start node type")
	var edge := ""
	if start.get("edges", []).size() > 0:
		edge = str(start.get("edges")[0])
	var owned := ["start_knight"]
	var can := tree.can_allocate(owned, "knight", 2, edge)
	failed += _expect(bool(can.get("ok", false)), "allocate a neighbour of the start")
	var blocked := tree.can_allocate(owned, "knight", 2, "start_reaver")
	failed += _expect(not bool(blocked.get("ok", true)), "cannot take another class start")
	var free := tree.respec_cost(8, "refund")
	failed += _expect(bool(free.get("free", false)), "respec free until 10")
	var paid := tree.respec_cost(11, "refund")
	failed += _expect(not bool(paid.get("free", true)), "refund costs a token after 10")
	failed += _expect(tree.cost_text(paid).contains("Bandit Token"), "refund names the token")
	var reset := tree.respec_cost(20, "reset")
	failed += _expect(tree.cost_text(reset).contains("Warden Crest"), "reset names crests")
	var change := tree.respec_cost(20, "class")
	failed += _expect(tree.cost_text(change).contains("Ancient Coin"), "class change names the coin")
	var notables := 0
	var keystones := 0
	for node in passives.get("nodes", []):
		if typeof(node) != TYPE_DICTIONARY:
			continue
		if str(node.get("type", "")) == "notable":
			notables += 1
		elif str(node.get("type", "")) == "keystone":
			keystones += 1
	failed += _expect(notables > 0 and keystones > 0, "tree has notables and keystones")
	return failed


func _vendor_gem_checks() -> int:
	var failed := 0
	failed += _expect(str(GrimItems.buy_message("offer-1").get("type")) == "vendorBuy", "vendor buy")
	failed += _expect(str(GrimItems.sell_message("uid-1").get("uid")) == "uid-1", "vendor sell")
	var sock := GrimItems.socket_message("gem-1", "host-1", 2)
	failed += _expect(str(sock.get("type")) == "socketGem" and int(sock.get("socketIndex")) == 2, "socket gem")
	var unsock := GrimItems.unsocket_message("host-1", 0, 1, 1)
	failed += _expect(str(unsock.get("type")) == "unsocketGem", "unsocket gem")
	var bind := GrimItems.bind_message(4, "gem-9")
	failed += _expect(str(bind.get("type")) == "setSkillSlot" and int(bind.get("slot")) == 4, "bind skill to RMB")
	failed += _expect(GrimItems.is_gem({"type": "gem", "gemId": "fireball"}), "gem item")
	var gems := _gems_by_id()
	failed += _expect(gems.size() > 10, "skill and support gems loaded")
	failed += _expect(gems.has("judgment_leap") and gems.has("dread_shout") and gems.has("pyre_brand"), "batch 3 blade gems")
	failed += _expect(gems.has("basic_shot") and gems.has("call_skeleton"), "bow and necro gems")
	return failed


func _skill_checks() -> int:
	var failed := 0
	failed += _expect(GrimSkillFx.is_movement_gem("judgment_leap", ["Attack", "Movement"]), "judgment leap skips the plant")
	failed += _expect(not GrimSkillFx.is_movement_gem("heavy_cleave", ["Attack", "Melee"]), "cleave still plants")
	failed += _expect(GrimSkillFx.is_blade("dread_shout") and GrimSkillFx.is_blade("pyre_brand"), "batch 3 blade skills")
	failed += _expect(GrimSkillFx.clip_for("judgment_leap", "sword").has("Skill_sword_judgment_leap"), "leap clip name")
	failed += _expect(GrimSkillFx.clip_for("dread_shout", "dual").has("Skill_dual_dread_shout"), "dual shout clip")
	failed += _expect(GrimSkillFx.color_for("pyre_brand") == Color("#ff6a28"), "pyre brand colour")
	failed += _expect(Sim.is_movement_skill(["Attack", "Melee", "Area", "Movement", "Physical"]), "leap tags from the gem")
	return failed


func _rarity_hex(rarity: String) -> String:
	match rarity:
		"magic":
			return "#3d8bff"
		"rare":
			return "#f2d230"
		"unique":
			return "#ff7a18"
		_:
			return "#f4f4f4"


func _read_json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var parsed = JSON.parse_string(FileAccess.get_file_as_string(path))
	if typeof(parsed) == TYPE_DICTIONARY:
		return parsed
	if typeof(parsed) == TYPE_ARRAY:
		return {"_list": parsed}
	return {}


func _items_by_id() -> Dictionary:
	var out := {}
	var doc := _read_json("res://assets/data/items.json")
	var rows = doc.get("items", doc.get("_list", []))
	if typeof(rows) != TYPE_ARRAY:
		return out
	for item in rows:
		if typeof(item) == TYPE_DICTIONARY and str(item.get("id", "")) != "":
			out[str(item.get("id"))] = item
	return out


func _gems_by_id() -> Dictionary:
	var out := {}
	for path in ["res://assets/data/gems.json", "res://assets/data/supports.json"]:
		var doc := _read_json(path)
		if doc.has("_list"):
			for gem in doc.get("_list", []):
				if typeof(gem) == TYPE_DICTIONARY and str(gem.get("id", "")) != "":
					out[str(gem.get("id"))] = gem
		else:
			for key in doc.keys():
				if str(key).begins_with("_"):
					continue
				var gem = doc[key]
				if typeof(gem) == TYPE_DICTIONARY:
					out[str(gem.get("id", key))] = gem
	return out


func _expect(ok: bool, label: String) -> int:
	if ok:
		print("ok  ", label)
		return 0
	push_error("not ok  %s" % label)
	return 1
