extends SceneTree

# Headless checks for the protocol helpers. No window and no server.

const Sim = preload("res://scripts/sim.gd")


func _init() -> void:
	_boot.call_deferred()


func _boot() -> void:
	var failed := _run()
	failed += await _notice_layout_checks()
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
	failed += _expect(not Sim.is_movement_skill("swing"), "swing is not a movement skill")
	failed += _expect(is_equal_approx(Sim.PLAYER_SPEED, 88.0), "player pace stays 88 while attacking")
	failed += _expect(Sim.XP_UNDERLEVEL_CUTOFF == 15, "underlevel XP cutoff is 15")
	failed += _expect(Sim.enemy_nameplate("Grave Rat", 2) == "Grave Rat  Lv. 2", "enemy nameplate shows Lv.")
	failed += _expect(Sim.enemy_is_trivial(16, 1) and not Sim.enemy_is_trivial(15, 1), "trivial enemies are 15 or more levels below")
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
	failed += _skill_fx_checks()
	failed += _model_checks()
	failed += _skill_track_checks()
	failed += _weapon_checks()
	failed += _combat_checks()
	failed += _facing_checks()
	failed += _attack_packet_checks()
	failed += _attack_timing_checks()
	failed += _hud_playtest_checks()
	failed += _mouse_filter_checks()
	failed += _theme_checks()
	failed += _updater_checks()
	failed += _north_road_multimesh_checks()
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
	var magic_tip := GrimItems.tooltip_text({"baseId": "iron_sword", "name": "Heavy Iron Sword of Haste", "rarity": "magic", "itemLevel": 8, "affixes": [{"text": "+8% increased damage", "active": true}, {"text": "+4% attack speed", "active": true}]})
	failed += _expect(magic_tip.contains("+8% increased damage") and magic_tip.contains("+4% attack speed"), "magic tooltip lists every affix")
	var rare_tip := GrimItems.tooltip_text({"baseId": "paired_sabers", "name": "Brutal Paired Sabers", "rarity": "rare", "itemLevel": 12, "rolls": [], "affixes": [{"text": "+12% melee damage", "active": true}, {"text": "+20 maximum life", "active": true}, {"text": "+6% attack speed", "active": true}, {"text": "+3 weapon range", "active": true}]})
	failed += _expect(rare_tip.contains("+12% melee damage") and rare_tip.contains("+3 weapon range"), "rare tooltip lists every affix")
	var unique_roll_tip := GrimItems.tooltip_text({"baseId": "shadowfang", "name": "Shadowfang", "rarity": "unique", "itemLevel": 12, "rolls": [{"text": "+16% melee damage.", "active": true}]})
	failed += _expect(unique_roll_tip.contains("+16% melee damage."), "unique tooltip reads rolls when affixes are missing")
	var sword_tip := GrimItems.tooltip_text({"baseId": "rusty_sword", "name": "Rusty Sword", "rarity": "common", "itemLevel": 1})
	failed += _expect(sword_tip.contains("Damage") and sword_tip.contains("Attack speed") and sword_tip.contains("Sell value"), "weapon tooltip lists damage, attack speed, and sell value")
	var chest_tip := GrimItems.tooltip_text({"baseId": "rusted_cuirass", "name": "Rusted Cuirass", "rarity": "common", "itemLevel": 1})
	failed += _expect(chest_tip.contains("Armour"), "armour tooltip lists armour")
	var gem_tip := GrimItems.tooltip_text({"type": "gem", "gemId": "heavy_cleave", "gemKind": "skill", "name": "Heavy Cleave", "rarity": "common"})
	failed += _expect(gem_tip.contains("Mana") and gem_tip.contains("Cooldown"), "gem tooltip lists mana and cooldown")
	var scaled_tip := GrimItems.tooltip_text({"type": "gem", "gemId": "heavy_cleave", "gemKind": "skill", "name": "Heavy Cleave", "rarity": "common", "gemLevel": 10})
	failed += _expect(scaled_tip.contains("Mana 6") and not scaled_tip.contains("Mana 5"), "level 10 Heavy Cleave tooltip shows the scaled mana cost")
	var charged_tip := GrimItems.tooltip_text({"type": "gem", "gemId": "heavy_cleave", "gemKind": "skill", "name": "Heavy Cleave", "rarity": "common", "gemLevel": 10, "mana": 6})
	failed += _expect(charged_tip.contains("Mana 6"), "gem tooltip prefers the charged mana cost")
	var free_tip := GrimItems.tooltip_text({"type": "gem", "gemId": "basic_swing", "gemKind": "skill", "name": "Basic Swing", "rarity": "common", "mana": 0})
	failed += _expect(free_tip.contains("No mana cost") and not free_tip.contains("Mana 0"), "free skill gem tooltip says it has no mana cost")
	var storm_tip := GrimItems.tooltip_text({"type": "gem", "gemId": "storm_chain", "gemKind": "skill", "name": "Storm Chain", "rarity": "common", "requiredLevel": 10, "price": 28})
	failed += _expect(storm_tip.count("Requires level 10") == 1, "shop skill gem tooltip prints the level requirement once")
	var barb_tip := GrimItems.tooltip_text({"type": "gem", "gemId": "barbed_head", "gemKind": "support", "name": "Barbed Head", "rarity": "common", "requiredLevel": 4, "price": 14})
	failed += _expect(barb_tip.count("Requires level 4") == 1, "shop support gem tooltip prints the level requirement once")
	var bag_cleave := {"type": "gem", "gemId": "heavy_cleave", "gemKind": "skill", "name": "Heavy Cleave", "rarity": "common", "price": 12, "itemLevel": 1}
	failed += _expect(GrimItems.tooltip_text(bag_cleave).contains("Sell value 3 gold"), "bag Heavy Cleave tooltip uses the real sell value")
	var sparse_sell := {"type": "gem", "gemId": "heavy_cleave", "gemKind": "skill", "name": "Heavy Cleave", "rarity": "common", "price": 3}
	failed += _expect(not GrimItems.tooltip_text(sparse_sell).contains("Sell value 3 gold"), "a sell-row price is not treated as the gem shop price")
	failed += _expect(GrimItems.icon_path(item) == "res://assets/icons/uniques/shadowfang.png", "unique icon path")
	failed += _expect(GrimItems.silhouette({"baseId": "rusty_sword"}) == "sword", "live sword resolves from the weapon catalog")
	failed += _expect(GrimItems.icon_path({"baseId": "rusty_sword"}) == "res://assets/icons/items/sword.png", "base sword uses the painted silhouette")
	failed += _expect(GrimItems.icon_path({"baseId": "rusted_helm"}) == "res://assets/icons/items/helmet.png", "live helm uses the helmet icon")
	failed += _expect(GrimItems.icon_path({"baseId": "rusted_cuirass"}) == "res://assets/icons/items/body.png", "live chest uses the body icon")
	failed += _expect(GrimItems.icon_path({"baseId": "rusted_gauntlets"}) == "res://assets/icons/items/gloves.png", "live gloves use the gloves icon")
	failed += _expect(GrimItems.icon_path({"baseId": "rusted_greaves"}) == "res://assets/icons/items/boots.png", "live boots use the boots icon")
	failed += _expect(GrimItems.icon_path({"baseId": "wooden_targe"}) == "res://assets/icons/items/shield.png", "live shield uses the shield icon")
	failed += _expect(GrimItems.icon_path({"baseId": "hide_quiver"}) == "res://assets/icons/items/lantern.png", "live quiver uses the off-hand icon")
	failed += _expect(GrimItems.icon_path({"baseId": "tin_charm"}) == "res://assets/icons/items/amulet.png", "live amulet uses the amulet icon")
	failed += _expect(GrimItems.icon_path({"baseId": "copper_ring"}) == "res://assets/icons/items/ring.png", "live ring uses the ring icon")
	failed += _expect(GrimItems.icon_path({"baseId": "rope_belt"}) == "res://assets/icons/items/belt.png", "live belt uses the belt icon")
	failed += _expect(GrimItems.icon_path({"baseId": "life_flask", "maxCharges": 30}) == "res://assets/icons/items/flask.png", "flask uses the flask icon")
	failed += _expect(GrimItems.icon_path({"type": "gem", "gemKind": "support"}) == "res://assets/icons/items/gem-support.png", "support gem uses the support icon")
	failed += _expect(GrimItems.icon_path({"baseId": "gold"}) == "res://assets/icons/items/coin.png", "gold uses the coin icon")
	failed += _expect(GrimItems.icon_path({"baseId": "rusted_cuirass"}) != "res://assets/icons/items/stack.png", "armor does not fall back to the coin stack")
	failed += _expect(_icon_tex(GrimItems.icon_path(item)) != null, "unique icon loads as Texture2D")
	failed += _expect(_icon_tex(GrimItems.icon_path({"baseId": "rusty_sword", "style": "sword"})) != null, "sword icon loads as Texture2D")
	failed += _expect(_icon_tex(GrimItems.icon_path({"baseId": "hunters_bow", "style": "bow"})) != null, "bow icon loads as Texture2D")
	failed += _expect(_icon_tex(GrimItems.icon_path({"baseId": "ash_staff", "style": "magic"})) != null, "staff icon loads as Texture2D")
	failed += _expect(_icon_tex(GrimItems.icon_path({"type": "gem", "gemKind": "skill"})) != null, "skill gem icon loads as Texture2D")
	failed += _expect(_icon_tex(GrimItems.icon_path({"baseId": "gold", "name": "Gold"})) != null, "gold icon loads as Texture2D")
	failed += _expect(_icon_tex("res://assets/icons/items/helmet.png") != null and _icon_tex("res://assets/icons/items/boots.png") != null, "empty slot watermarks load")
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
	failed += _expect(FileAccess.file_exists("res://icons/uniques/shadowfang.png"), "shadowfang icon kept in godot/icons")
	failed += _expect(ResourceLoader.exists("res://assets/icons/items/sword.png") or FileAccess.file_exists("res://assets/icons/items/sword.png"), "painted sword icon exists")
	failed += _expect(ResourceLoader.exists("res://assets/icons/items/flask.png") or FileAccess.file_exists("res://assets/icons/items/flask.png"), "painted flask icon exists")
	failed += _expect(ResourceLoader.exists("res://assets/icons/items/gem.png") or FileAccess.file_exists("res://assets/icons/items/gem.png"), "painted gem icon exists")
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
	var box := tree.bounds()
	failed += _expect(box.size.x > 4000.0 and box.size.y > 4000.0, "passive tree bounds cover the full disk")
	var tip := tree.tooltip_lines(tree.node_by_id(edge), owned, "knight", 2)
	failed += _expect(tip.size() >= 3 and str(tip[tip.size() - 1]) == "Click to allocate", "allocatable neighbour tooltip")
	var tree_src := FileAccess.get_file_as_string("res://scripts/tree_panel.gd")
	failed += _expect(tree_src.contains("func fit_to_view") and tree_src.contains("func fit_all") and tree_src.contains("func center_class"), "passive tree can fit the view, center, and fit all")
	failed += _expect(tree_src.contains("MIN_ZOOM := 0.06") and tree_src.contains("MOUSE_BUTTON_MIDDLE"), "passive tree zoom reaches the whole disk and pans with middle mouse")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/hud.gd").contains("tree.fit_to_view"), "hud sizes the passive tree to the view")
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
	failed += _expect(GrimSkillFx.is_movement_gem("judgment_leap", ["Attack", "Movement"]), "judgment leap is a movement skill")
	failed += _expect(not GrimSkillFx.is_movement_gem("heavy_cleave", ["Attack", "Melee"]), "cleave is not a movement skill")
	failed += _expect(GrimSkillFx.is_blade("dread_shout") and GrimSkillFx.is_blade("pyre_brand"), "batch 3 blade skills")
	failed += _expect(GrimSkillFx.is_blade("shadow_step") and GrimSkillFx.is_blade("fan_of_knives") and GrimSkillFx.is_blade("serrated_dance"), "batch 4 blade skills")
	failed += _expect(GrimSkillFx.is_blade("venom_edge") and GrimSkillFx.is_blade("razor_gale") and GrimSkillFx.is_blade("throat_cut"), "batch 5 blade skills")
	failed += _expect(GrimSkillFx.is_blade("tumble") and GrimSkillFx.is_blade("thousand_cuts"), "batch 6 blade skills")
	failed += _expect(GrimSkillFx.clip_for("judgment_leap", "sword").has("Skill_sword_judgment_leap"), "leap clip name")
	failed += _expect(GrimSkillFx.clip_for("dread_shout", "dual").has("Skill_dual_dread_shout"), "dual shout clip")
	failed += _expect(GrimSkillFx.clip_for("shadow_step", "dual")[0] == "Skill_dual_shadow_step", "shadow step dual clip")
	failed += _expect(GrimSkillFx.clip_for("shadow_step", "sword")[0] == "Skill_dual_shadow_step", "shadow step keeps the dual clip on a sword")
	failed += _expect(GrimSkillFx.clip_for("fan_of_knives", "dual")[0] == "Skill_dual_fan_of_knives", "fan of knives dual clip")
	failed += _expect(GrimSkillFx.clip_for("fan_of_knives", "sword")[0] == "Skill_dual_fan_of_knives", "fan of knives keeps the dual clip on a sword")
	failed += _expect(GrimSkillFx.clip_for("serrated_dance", "dual")[0] == "Skill_dual_serrated_dance", "serrated dance dual clip")
	failed += _expect(GrimSkillFx.clip_for("serrated_dance", "sword")[0] == "Skill_sword_serrated_dance", "serrated dance sword clip")
	failed += _expect(GrimSkillFx.clip_for("skewer_shot", "bow")[0] == "Skill_bow_skewer_shot", "skewer shot clip")
	failed += _expect(GrimSkillFx.clip_for("arrow_rain", "bow")[0] == "Skill_bow_arrow_rain", "arrow rain clip")
	failed += _expect(GrimSkillFx.clip_for("emberburst", "magic")[0] == "Skill_magic_emberburst", "emberburst clip")
	failed += _expect(GrimSkillFx.clip_for("venom_edge", "dual")[0] == "Skill_dual_venom_edge", "venom edge dual clip")
	failed += _expect(GrimSkillFx.clip_for("venom_edge", "sword")[0] == "Skill_dual_venom_edge", "venom edge keeps the dual clip on a sword")
	failed += _expect(GrimSkillFx.clip_for("venom_edge", "bow")[0] == "Attack_bow", "venom edge keeps the bow draw")
	failed += _expect(not GrimSkillFx.clip_for("venom_edge", "bow").has("Skill_dual_venom_edge"), "venom edge does not force the dual clip onto a bow")
	failed += _expect(GrimSkillFx.clip_for("razor_gale", "dual")[0] == "Skill_dual_razor_gale", "razor gale dual clip")
	failed += _expect(GrimSkillFx.clip_for("razor_gale", "sword")[0] == "Skill_dual_razor_gale", "razor gale keeps the dual clip on a sword")
	failed += _expect(GrimSkillFx.clip_for("throat_cut", "dual")[0] == "Skill_dual_throat_cut", "throat cut dual clip")
	failed += _expect(GrimSkillFx.clip_for("throat_cut", "sword")[0] == "Skill_dual_throat_cut", "throat cut keeps the dual clip on a sword")
	failed += _expect(GrimSkillFx.clip_for("tumble", "dual")[0] == "Skill_dual_tumble", "tumble dual clip")
	failed += _expect(GrimSkillFx.clip_for("tumble", "bow")[0] == "Attack_bow", "tumble keeps the bow roll")
	failed += _expect(not GrimSkillFx.clip_for("tumble", "bow").has("Skill_dual_tumble"), "tumble does not force the dual clip onto a bow")
	failed += _expect(GrimSkillFx.clip_for("thousand_cuts", "dual")[0] == "Skill_dual_thousand_cuts", "thousand cuts dual clip")
	failed += _expect(GrimSkillFx.clip_for("thousand_cuts", "sword")[0] == "Skill_dual_thousand_cuts", "thousand cuts keeps the dual clip on a sword")
	failed += _expect(GrimSkillFx.clip_for("pitch_arrow", "bow")[0] == "Skill_bow_pitch_arrow", "pitch arrow clip")
	failed += _expect(GrimSkillFx.clip_for("hoarfrost_shot", "bow")[0] == "Skill_bow_hoarfrost_shot", "hoarfrost shot clip")
	failed += _expect(GrimSkillFx.clip_for("rime_ring", "magic")[0] == "Skill_magic_rime_ring", "rime ring clip")
	failed += _expect(GrimSkillFx.clip_for("wyrmgall_arrow", "bow")[0] == "Skill_bow_wyrmgall_arrow", "wyrmgall arrow clip")
	failed += _expect(GrimSkillFx.clip_for("ricochet_shot", "bow")[0] == "Skill_bow_ricochet_shot", "ricochet shot clip")
	failed += _expect(GrimSkillFx.clip_for("storm_chain", "magic")[0] == "Skill_magic_storm_chain", "storm chain clip")
	failed += _expect(GrimSkillFx.clip_for("falling_star", "magic")[0] == "Skill_magic_falling_star", "falling star clip")
	failed += _expect(GrimSkillFx.clip_for("veil_step", "magic")[0] == "Skill_magic_veil_step", "veil step clip")
	failed += _expect(GrimSkillFx.clip_for("veil_step", "necro")[0] == "Skill_magic_veil_step", "veil step necro clip")
	failed += _expect(GrimSkillFx.clip_for("scorching_beam", "magic")[0] == "Skill_magic_scorching_beam", "scorching beam clip")
	failed += _expect(GrimSkillFx.clip_for("raise_archer", "necro").has("Skill_necro_raise_archer"), "raise archer clip")
	failed += _expect(GrimSkillFx.clip_for("charnel_detonation", "necro").has("Skill_necro_charnel_detonation"), "charnel detonation clip")
	failed += _expect(GrimSkillFx.clip_for("bone_cage", "necro").has("Skill_necro_bone_cage"), "bone cage clip")
	failed += _expect(GrimSkillFx.clip_for("soul_drain", "necro").has("Skill_necro_soul_drain"), "soul drain clip")
	failed += _expect(GrimSkillFx.clip_for("curse_of_rot", "necro").has("Skill_necro_curse_of_rot"), "curse of rot clip")
	failed += _expect(GrimSkillFx.clip_for("grave_command", "necro").has("Skill_necro_grave_command"), "grave command clip")
	failed += _expect(GrimSkillFx.clip_for("bone_golem", "necro").has("Skill_necro_bone_golem"), "bone golem clip")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("shadow_step", "dual", "reaver"), 1.067), "shadow step duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("fan_of_knives", "dual", "reaver"), 1.0), "fan of knives duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("serrated_dance", "sword", "knight"), 1.333), "serrated dance sword duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("serrated_dance", "dual", "reaver"), 1.333), "serrated dance dual duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("skewer_shot", "bow", "ranger"), 1.0), "skewer shot duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("arrow_rain", "bow", "ranger"), 1.2), "arrow rain duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("emberburst", "magic", "mage"), 0.8667), "emberburst duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("venom_edge", "dual", "reaver"), 1.133), "venom edge duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("razor_gale", "dual", "reaver"), 1.333), "razor gale duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("throat_cut", "dual", "reaver"), 1.0), "throat cut duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("tumble", "dual", "reaver"), 0.967), "tumble duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("thousand_cuts", "dual", "reaver"), 1.4), "thousand cuts duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("pitch_arrow", "bow", "ranger"), 0.9333), "pitch arrow duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("hoarfrost_shot", "bow", "ranger"), 0.8333), "hoarfrost shot duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("rime_ring", "magic", "mage"), 0.9333), "rime ring duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("wyrmgall_arrow", "bow", "ranger"), 0.9333), "wyrmgall arrow duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("ricochet_shot", "bow", "ranger"), 0.8), "ricochet shot duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("storm_chain", "magic", "mage"), 0.8333), "storm chain duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("falling_star", "magic", "mage"), 1.1667), "falling star duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("veil_step", "magic", "mage"), 0.8), "veil step duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("veil_step", "necro", "necromancer"), 0.8), "veil step necro duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("scorching_beam", "magic", "mage"), 1.2), "scorching beam duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("raise_archer", "necro", "necromancer"), 0.9333), "raise archer duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("charnel_detonation", "necro", "necromancer"), 0.8667), "charnel detonation duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("bone_cage", "necro", "necromancer"), 0.9), "bone cage duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("soul_drain", "necro", "necromancer"), 1.0), "soul drain duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("curse_of_rot", "necro", "necromancer"), 0.9), "curse of rot duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("grave_command", "necro", "necromancer"), 0.9667), "grave command duration")
	failed += _expect(is_equal_approx(Sim.skill_clip_duration("bone_golem", "necro", "necromancer"), 1.0667), "bone golem duration")
	failed += _expect(GrimSkillFx.color_for("pyre_brand") == Color("#ff6a28"), "pyre brand colour")
	failed += _expect(Sim.is_movement_skill(["Attack", "Melee", "Area", "Movement", "Physical"]), "leap tags from the gem")
	return failed


func _skill_fx_checks() -> int:
	var failed := 0
	var parent := Node3D.new()
	root.add_child(parent)
	var origin := Vector3(0, 0, 0)
	var aim := Vector3(40, 0, 0)
	GrimSkillFx.spawn(parent, {"kind": "cast", "gemId": "basic_bolt"}, origin, aim)
	failed += _expect(parent.get_child_count() > 0, "basic bolt spawns a mesh")
	var bolt := parent.get_child(0) as Node3D
	failed += _expect(bolt != null and bolt.is_inside_tree(), "bolt is inside the scene tree before it is aimed")
	if bolt:
		var along := (aim + Vector3(0, 14, 0) - (origin + Vector3(0, 20, 0))).normalized()
		var facing := bolt.global_transform.basis.y.normalized()
		failed += _expect(facing.dot(along) > 0.85, "bolt cylinder points along the shot")
		failed += _expect(GrimSkillFx.missing_materials(bolt) == 0, "bolt has no null materials")
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "skewer_shot", "x": 40, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "arrow_rain", "x": 0, "y": 0, "x2": 40, "y2": 0, "delay": 0.55, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "mark", "gemId": "arrow_rain", "x": 40, "y": 0, "radius": 58, "delay": 0.55, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "emberburst", "x": 40, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "explosion", "gemId": "emberburst", "x": 40, "y": 0, "radius": 40}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "shadow_step", "x": 20, "y": 0, "x2": 0, "y2": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "fan_of_knives", "x": 20, "y": 0, "count": 5}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "serrated_dance", "x": 0, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "venom_edge", "x": 0, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "razor_gale", "x": 0, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "razor_gale", "x": 0, "y": 0, "radius": 44}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "throat_cut", "x": 20, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "tumble", "x": 20, "y": 0, "x2": 0, "y2": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "thousand_cuts", "x": 0, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "thousand_cuts", "x": 0, "y": 0, "radius": 46}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "pitch_arrow", "x": 40, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "explosion", "gemId": "pitch_arrow", "x": 40, "y": 0, "radius": 30, "burnGround": 4, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "burn", "gemId": "pitch_arrow", "x": 40, "y": 0, "radius": 30, "duration": 4, "burnGround": 4, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "hoarfrost_shot", "x": 40, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "hit", "gemId": "hoarfrost_shot", "x": 40, "y": 0, "angle": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "rime_ring", "x": 0, "y": 0, "radius": 74, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "explosion", "gemId": "rime_ring", "x": 0, "y": 0, "radius": 74, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "wyrmgall_arrow", "x": 40, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "hit", "gemId": "wyrmgall_arrow", "x": 40, "y": 0, "angle": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "ricochet_shot", "x": 40, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "hit", "gemId": "ricochet_shot", "x": 40, "y": 0, "angle": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "ricochet_shot", "fx": "chain", "x": 40, "y": 0, "x2": 70, "y2": 10, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skillCast", "gemId": "storm_chain", "x": 0, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "storm_chain", "fx": "chain", "x": 0, "y": 0, "x2": 40, "y2": 0, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "storm_chain", "fx": "chain", "x": 40, "y": 0, "x2": 70, "y2": 12, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skillCast", "gemId": "falling_star", "x": 0, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "falling_star", "fx": "meteor", "x": 0, "y": 0, "x2": 40, "y2": 0, "delay": 1, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "mark", "gemId": "falling_star", "x": 40, "y": 0, "radius": 52, "delay": 1, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "falling_star", "fx": "meteor", "x": 40, "y": 0, "radius": 52, "delay": 0, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "veil_step", "fx": "step", "x": 28, "y": 0, "x2": 0, "y2": 0, "radius": 36, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skillCast", "gemId": "scorching_beam", "x": 0, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "scorching_beam", "fx": "beam", "x": 0, "y": 0, "angle": 0, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "scorching_beam", "fx": "beam", "x": 0, "y": 0, "x2": 80, "y2": 0, "casterId": "self"}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "charnel_detonation", "x": 12, "y": 8, "radius": 56}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "raise_archer", "x": 0, "y": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "bone_cage", "x": 0, "y": 0, "radius": 28}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "soul_drain", "x": 0, "y": 0, "x2": 80, "y2": 0}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "curse_of_rot", "x": 12, "y": 4, "radius": 28}, origin, aim)
	GrimSkillFx.spawn(parent, {"kind": "skill", "gemId": "grave_command", "x": 0, "y": 0, "radius": 32}, origin, aim)
	failed += _expect(GrimSkillFx.missing_materials(parent) == 0, "custom skill VFX have no null materials")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_skewer_shot.glb"), "skewer shot GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_arrow_rain.glb"), "arrow rain GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_emberburst.glb"), "emberburst GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_pitch_arrow.glb"), "pitch arrow GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_hoarfrost_shot.glb"), "hoarfrost shot GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_rime_ring.glb"), "rime ring GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_wyrmgall_arrow.glb"), "wyrmgall arrow GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_ricochet_shot.glb"), "ricochet shot GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_storm_chain.glb"), "storm chain GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_falling_star.glb"), "falling star GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_veil_step.glb"), "veil step GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/models/fx/fx_scorching_beam.glb"), "scorching beam GLB synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/fx_star_rune.png"), "star rune texture synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/fx_veil_smoke.png"), "veil smoke texture synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/fx_beam_core.png"), "beam core texture synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/fx_venom_trail.png"), "venom trail texture synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/fx_lightning_bolt.png"), "lightning bolt texture synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/fx_shadow_mist.png"), "shadow mist texture synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/fx_thrown_dagger.png"), "thrown dagger texture synced")
	failed += _expect(GrimSkillFx.aim_up_for(Vector3(0, 74, 0), Vector3(0, 0, 0)) == Vector3.FORWARD, "plunge arrows use a non-colinear up vector")
	failed += _expect(GrimSkillFx.aim_up_for(Vector3(18, 96, -12), Vector3(0, 0, 0)) == Vector3.UP, "a steep meteor still aims with world up")
	failed += _expect(GrimSkillFx.aim_up_for(Vector3(0, 96, 0), Vector3(0, 0, 0)) == Vector3.FORWARD, "a vertical meteor uses a non-colinear up vector")
	failed += _expect(GrimSkillFx.aim_up_for(Vector3(6, 96, -4), Vector3(0, 0, 0)) == Vector3.FORWARD, "a near-vertical meteor uses a non-colinear up vector")
	failed += _expect(GrimSkillFx.aim_up_for(Vector3(0, 18, 0), Vector3(10, 18, 0)) == Vector3.UP, "level shots still aim with world up")
	failed += _expect(FileAccess.file_exists("res://assets/textures/fx_poison_drop.png"), "poison drop texture synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/fx_wind_ribbon.png"), "wind ribbon texture synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/fx_flurry_slash.png"), "flurry slash texture synced")
	var lance := GrimSkillFx.make_projectile({"gemId": "skewer_shot"})
	failed += _expect(lance != null, "skewer shot projectile uses the custom GLB")
	if lance:
		parent.add_child(lance)
		lance.look_at(lance.global_position + Vector3(10, 0, 0), Vector3.UP)
		failed += _expect(GrimSkillFx.missing_materials(lance) == 0, "skewer lance has no null materials")
	var ember := GrimSkillFx.make_projectile({"gemId": "emberburst"})
	failed += _expect(ember != null, "emberburst projectile uses the custom GLB")
	if ember:
		parent.add_child(ember)
		ember.look_at(ember.global_position + Vector3(10, 0, 0), Vector3.UP)
		failed += _expect(GrimSkillFx.missing_materials(ember) == 0, "emberburst bolt has no null materials")
	var pitch := GrimSkillFx.make_projectile({"gemId": "pitch_arrow"})
	failed += _expect(pitch != null, "pitch arrow projectile uses the custom GLB")
	if pitch:
		parent.add_child(pitch)
		pitch.look_at(pitch.global_position + Vector3(10, 0, 0), Vector3.UP)
		failed += _expect(GrimSkillFx.missing_materials(pitch) == 0, "pitch arrow has no null materials")
	var frost := GrimSkillFx.make_projectile({"gemId": "hoarfrost_shot"})
	failed += _expect(frost != null, "hoarfrost shot projectile uses the custom GLB")
	if frost:
		parent.add_child(frost)
		frost.look_at(frost.global_position + Vector3(10, 0, 0), Vector3.UP)
		failed += _expect(GrimSkillFx.missing_materials(frost) == 0, "hoarfrost shot has no null materials")
	var wyrm := GrimSkillFx.make_projectile({"gemId": "wyrmgall_arrow"})
	failed += _expect(wyrm != null, "wyrmgall arrow projectile uses the custom GLB")
	if wyrm:
		parent.add_child(wyrm)
		wyrm.look_at(wyrm.global_position + Vector3(10, 0, 0), GrimSkillFx.aim_up_for(wyrm.global_position, wyrm.global_position + Vector3(10, 0, 0)))
		failed += _expect(GrimSkillFx.missing_materials(wyrm) == 0, "wyrmgall arrow has no null materials")
	var ricochet := GrimSkillFx.make_projectile({"gemId": "ricochet_shot"})
	failed += _expect(ricochet != null, "ricochet shot projectile uses the custom GLB")
	if ricochet:
		parent.add_child(ricochet)
		ricochet.look_at(ricochet.global_position + Vector3(10, 0, 0), GrimSkillFx.aim_up_for(ricochet.global_position, ricochet.global_position + Vector3(10, 0, 0)))
		failed += _expect(GrimSkillFx.missing_materials(ricochet) == 0, "ricochet shot has no null materials")
	var star_mesh := GrimModels.new().instantiate("res://assets/models/fx/fx_falling_star.glb")
	failed += _expect(star_mesh != null, "falling star GLB instantiates")
	if star_mesh:
		parent.add_child(star_mesh)
		GrimSkillFx.prepare_fx(star_mesh)
		failed += _expect(GrimSkillFx.missing_materials(star_mesh) == 0, "falling star has no null materials")
	var veil_mesh := GrimModels.new().instantiate("res://assets/models/fx/fx_veil_step.glb")
	failed += _expect(veil_mesh != null, "veil step GLB instantiates")
	if veil_mesh:
		parent.add_child(veil_mesh)
		GrimSkillFx.prepare_fx(veil_mesh)
		failed += _expect(GrimSkillFx.missing_materials(veil_mesh) == 0, "veil step has no null materials")
	var beam_mesh := GrimModels.new().instantiate("res://assets/models/fx/fx_scorching_beam.glb")
	failed += _expect(beam_mesh != null, "scorching beam GLB instantiates")
	if beam_mesh:
		parent.add_child(beam_mesh)
		GrimSkillFx.prepare_fx(beam_mesh)
		failed += _expect(GrimSkillFx.missing_materials(beam_mesh) == 0, "scorching beam has no null materials")
		beam_mesh.look_at(beam_mesh.global_position + Vector3(0, -20, 0), GrimSkillFx.aim_up_for(beam_mesh.global_position, beam_mesh.global_position + Vector3(0, -20, 0)), true)
	var models := GrimModels.new()
	var charnel := models.instantiate("res://assets/models/fx_charnel_detonation.glb")
	failed += _expect(charnel != null, "charnel detonation GLB instantiates")
	if charnel:
		parent.add_child(charnel)
		GrimSkillFx.prepare_fx(charnel)
		failed += _expect(GrimSkillFx.missing_materials(charnel) == 0, "charnel GLB has no null materials")
	var cage := models.instantiate("res://assets/models/fx_bone_cage.glb")
	failed += _expect(cage != null, "bone cage GLB instantiates")
	if cage:
		parent.add_child(cage)
		GrimSkillFx.prepare_fx(cage)
		failed += _expect(GrimSkillFx.missing_materials(cage) == 0, "bone cage GLB has no null materials")
	var drain := models.instantiate("res://assets/models/fx_soul_drain.glb")
	failed += _expect(drain != null, "soul drain GLB instantiates")
	if drain:
		parent.add_child(drain)
		GrimSkillFx.prepare_fx(drain)
		failed += _expect(GrimSkillFx.missing_materials(drain) == 0, "soul drain GLB has no null materials")
	var curse := models.instantiate("res://assets/models/fx_curse_of_rot.glb")
	failed += _expect(curse != null, "curse of rot GLB instantiates")
	if curse:
		parent.add_child(curse)
		GrimSkillFx.prepare_fx(curse)
		failed += _expect(GrimSkillFx.missing_materials(curse) == 0, "curse of rot GLB has no null materials")
	var command := models.instantiate("res://assets/models/fx_grave_command.glb")
	failed += _expect(command != null, "grave command GLB instantiates")
	if command:
		parent.add_child(command)
		GrimSkillFx.prepare_fx(command)
		failed += _expect(GrimSkillFx.missing_materials(command) == 0, "grave command GLB has no null materials")
	var spawn_fx := models.instantiate("res://assets/models/fx_skeleton_spawn.glb")
	failed += _expect(spawn_fx != null, "skeleton spawn GLB instantiates")
	if spawn_fx:
		parent.add_child(spawn_fx)
		GrimSkillFx.prepare_fx(spawn_fx)
		failed += _expect(GrimSkillFx.missing_materials(spawn_fx) == 0, "skeleton spawn GLB has no null materials")
	var golem_fx := models.instantiate("res://assets/models/fx_bone_golem_spawn.glb")
	failed += _expect(golem_fx != null, "bone golem spawn GLB instantiates")
	if golem_fx:
		parent.add_child(golem_fx)
		GrimSkillFx.prepare_fx(golem_fx)
		failed += _expect(GrimSkillFx.missing_materials(golem_fx) == 0, "bone golem spawn GLB has no null materials")
	var charnel_rings := 0
	for child in parent.get_children():
		if child is MeshInstance3D and (child as MeshInstance3D).mesh is TorusMesh:
			var torus := (child as MeshInstance3D).mesh as TorusMesh
			if torus.outer_radius >= 50.0:
				charnel_rings += 1
	failed += _expect(charnel_rings == 0, "charnel detonation does not stack a radius-56 generic ring")
	parent.free()
	return failed


func _class_look(class_id: String) -> Dictionary:
	match class_id:
		"warrior", "knight":
			return {"path": "res://assets/models/orc_warrior.glb", "fallback": "res://assets/models/kaykit_knight.glb", "height": 37.8, "yaw": 0.0, "hide": [], "weapon_style": "sword", "class_id": "knight"}
		"reaver":
			return {"path": "res://assets/models/reaver_hooded.glb", "fallback": "", "height": 37.8, "yaw": 0.0, "hide": [], "weapon_style": "dual", "class_id": "reaver"}
		"ranger":
			return {"path": "res://assets/models/ranger.glb", "fallback": "", "height": 37.8, "yaw": 0.0, "hide": [], "weapon_style": "bow", "class_id": "ranger"}
		"mage":
			return {"path": "res://assets/models/mage.glb", "fallback": "", "height": 37.8, "yaw": 0.0, "hide": [], "weapon_style": "magic", "class_id": "mage"}
		_:
			return {"path": "res://assets/models/necromancer.glb", "fallback": "", "height": 37.8, "yaw": 0.0, "hide": [], "weapon_style": "necro", "class_id": "necromancer"}


func _model_checks() -> int:
	var failed := 0
	var models := GrimModels.new()
	var files := {
		"warrior": "orc_warrior.glb",
		"reaver": "reaver_hooded.glb",
		"ranger": "ranger.glb",
		"mage": "mage.glb",
		"necromancer": "necromancer.glb",
	}
	for class_id in files.keys():
		var path := "res://assets/models/" + str(files[class_id])
		failed += _expect(FileAccess.file_exists(path), "%s model synced" % class_id)
		failed += _expect(ResourceLoader.exists(path), "%s model imported" % class_id)
		var look := _class_look(str(class_id))
		var node := models.spawn_look(look)
		failed += _expect(node != null, "%s spawned" % class_id)
		if node == null:
			continue
		var stats := _mesh_stats(node)
		failed += _expect(int(stats["meshes"]) > 0, "%s has meshes" % class_id)
		failed += _expect(int(stats["visible"]) > 0, "%s has a visible mesh" % class_id)
		failed += _expect(int(stats["surfaces"]) > 0, "%s has surfaces" % class_id)
		failed += _expect(int(stats["materials"]) > 0, "%s has materials" % class_id)
		failed += _expect(float(stats["height"]) > 20.0, "%s fitted body is large enough to see" % class_id)
		failed += _expect(float(stats["height"]) < 55.0, "%s fitted body is not stuck in quantized space" % class_id)
		var fitted := models._merged_aabb(node)
		failed += _expect(fitted.size.y > 8.0, "%s fitted height is visible in the world" % class_id)
		var anim := GrimActor.find_anim(node)
		failed += _expect(anim != null, "%s has an AnimationPlayer" % class_id)
		if anim:
			GrimActor.prepare_player(anim)
			var clips := GrimActor.collect_anims(anim)
			failed += _expect(clips.size() >= 8, "%s clip list is populated" % class_id)
			var style := str(look.get("weapon_style", "sword"))
			failed += _expect(GrimActor.find_clip(clips, "Idle_%s" % style) != "" or GrimActor.find_clip(clips, "Idle") != "", "%s has a style idle clip" % class_id)
			failed += _expect(GrimActor.find_clip(clips, "Walk_%s" % style) != "" or GrimActor.find_clip(clips, "Walk") != "", "%s has a style walk clip" % class_id)
			failed += _expect(GrimActor.find_clip(clips, "Run_%s" % style) != "" or GrimActor.find_clip(clips, "Run") != "", "%s has a style run clip" % class_id)
			if str(class_id) == "necromancer":
				failed += _expect(GrimActor.find_clip(clips, "Cast_necro") != "", "necromancer has Cast_necro")
				failed += _expect(GrimActor.find_clip(clips, "Summon_necro") != "", "necromancer has Summon_necro")
			var idle_name := GrimActor.find_clip(clips, "Idle_%s" % style)
			if idle_name == "":
				idle_name = GrimActor.find_clip(clips, "Idle")
			var idle := anim.get_animation(idle_name)
			failed += _expect(idle != null and idle.loop_mode == Animation.LOOP_LINEAR, "%s idle loops" % class_id)
			var death_name := GrimActor.find_clip(clips, "Death")
			if death_name != "":
				var death := anim.get_animation(death_name)
				failed += _expect(death != null and death.loop_mode == Animation.LOOP_NONE, "%s death does not loop" % class_id)
		GrimModels.release_visual(node)
	var orc := models.instantiate("res://assets/models/orc_warrior.glb")
	failed += _expect(orc != null, "orc_warrior instantiates")
	if orc:
		var body := _mesh_stats(orc)
		failed += _expect(int(body["visible"]) >= 4, "orc body pieces are present")
		failed += _expect(float(body["height"]) > 1.0 and float(body["height"]) < 3.5, "orc bind pose is about two metres")
		GrimModels.release_visual(orc)
	var warrior := models.spawn_look({"path": "res://assets/models/skeleton_warrior.glb", "fallback": "", "height": 40.0, "yaw": 0.0, "hide": []})
	failed += _expect(warrior != null, "skeleton warrior spawned")
	if warrior:
		var skel_anim := GrimActor.find_anim(warrior)
		failed += _expect(skel_anim != null, "skeleton warrior has an AnimationPlayer")
		if skel_anim:
			GrimActor.prepare_player(skel_anim)
			var skel_clips := GrimActor.collect_anims(skel_anim)
			for want in ["Spawn", "Idle", "Walk", "Attack", "Death"]:
				failed += _expect(GrimActor.find_clip(skel_clips, want) != "", "skeleton warrior has %s" % want)
		GrimModels.release_visual(warrior)
	var archer := models.spawn_look({"path": "res://assets/models/skeleton_archer.glb", "fallback": "", "height": 40.0, "yaw": 0.0, "hide": []})
	failed += _expect(archer != null, "skeleton archer spawned")
	if archer:
		var archer_anim := GrimActor.find_anim(archer)
		failed += _expect(archer_anim != null, "skeleton archer has an AnimationPlayer")
		if archer_anim:
			GrimActor.prepare_player(archer_anim)
			var archer_clips := GrimActor.collect_anims(archer_anim)
			for want in ["Spawn", "Idle", "Walk", "Attack", "Death"]:
				failed += _expect(GrimActor.find_clip(archer_clips, want) != "", "skeleton archer has %s" % want)
		GrimModels.release_visual(archer)
	var golem := models.spawn_look({"path": "res://assets/models/bone_golem.glb", "fallback": "", "height": 57.0, "yaw": 0.0, "hide": []})
	failed += _expect(golem != null, "bone golem spawned")
	if golem:
		var golem_anim := GrimActor.find_anim(golem)
		failed += _expect(golem_anim != null, "bone golem has an AnimationPlayer")
		if golem_anim:
			GrimActor.prepare_player(golem_anim)
			var golem_clips := GrimActor.collect_anims(golem_anim)
			for want in ["Spawn", "Idle", "Walk", "Attack", "Death"]:
				failed += _expect(GrimActor.find_clip(golem_clips, want) != "", "bone golem has %s" % want)
		GrimModels.release_visual(golem)
	var necro_actor := GrimActor.new()
	root.add_child(necro_actor)
	necro_actor.setup(_class_look("necromancer"), "Nyx", models)
	failed += _expect(GrimActor.find_clip(necro_actor.get("_anims"), "Skill_necro_call_skeleton") != "" or GrimActor.find_clip(necro_actor.get("_anims"), "Summon_necro") != "", "necromancer can play a Call Skeleton cast")
	necro_actor.play_pose(false, true, false, true)
	failed += _expect(str(necro_actor.get("_clip")).contains("Cast_necro") or str(necro_actor.get("_clip")).contains("Summon_necro"), "necromancer basic attack plays a necro cast clip")
	necro_actor.play_skill("call_skeleton", "necro", 1.0)
	failed += _expect(str(necro_actor.get("_clip")).contains("call_skeleton") or str(necro_actor.get("_clip")).contains("Summon_necro") or str(necro_actor.get("_clip")).contains("Cast_necro"), "Call Skeleton plays a cast clip")
	GrimModels.clear_overrides(necro_actor)
	necro_actor.queue_free()
	var risen := GrimActor.new()
	root.add_child(risen)
	risen.setup({"path": "res://assets/models/skeleton_warrior.glb", "fallback": "res://assets/models/skeleton.glb", "height": 40.0, "yaw": 0.0, "hide": []}, "Skeleton", models)
	risen.set_kind("minion")
	risen.play_spawn()
	failed += _expect(str(risen.get("_clip")).contains("Spawn"), "a newly raised skeleton plays Spawn")
	risen.play_minion(false, false, true)
	failed += _expect(str(risen.get("_clip")).contains("Death"), "a fallen skeleton plays Death")
	GrimModels.clear_overrides(risen)
	risen.queue_free()
	var risen_golem := GrimActor.new()
	root.add_child(risen_golem)
	risen_golem.setup({"path": "res://assets/models/bone_golem.glb", "fallback": "res://assets/models/skeleton.glb", "height": 57.0, "yaw": 0.0, "hide": []}, "Golem", models)
	risen_golem.set_kind("minion")
	risen_golem.play_spawn()
	failed += _expect(str(risen_golem.get("_clip")).contains("Spawn"), "a newly raised bone golem plays Spawn")
	risen_golem.play_minion(false, false, true)
	failed += _expect(str(risen_golem.get("_clip")).contains("Death"), "a fallen bone golem plays Death")
	GrimModels.clear_overrides(risen_golem)
	risen_golem.queue_free()
	return failed


func _skill_track_checks() -> int:
	var failed := 0
	var models := GrimModels.new()
	var skills := {
		"knight": ["basic_swing", "sword"],
		"reaver": ["basic_swing", "dual"],
		"ranger": ["basic_shot", "bow"],
		"mage": ["basic_bolt", "magic"],
		"necromancer": ["call_skeleton", "necro"],
	}
	var wanted := PackedStringArray([
		"Skill_sword_basic_swing",
		"Skill_dual_basic_swing",
		"Skill_bow_basic_shot",
		"Skill_bow_split_shot",
		"Skill_bow_skewer_shot",
		"Skill_bow_arrow_rain",
		"Skill_bow_pitch_arrow",
		"Skill_bow_hoarfrost_shot",
		"Skill_bow_wyrmgall_arrow",
		"Skill_bow_ricochet_shot",
		"Skill_magic_basic_bolt",
		"Skill_magic_emberburst",
		"Skill_magic_rime_ring",
		"Skill_magic_storm_chain",
		"Skill_magic_falling_star",
		"Skill_magic_veil_step",
		"Skill_magic_scorching_beam",
		"Skill_necro_call_skeleton",
		"Skill_necro_bone_volley",
		"Skill_necro_raise_archer",
		"Skill_necro_charnel_detonation",
		"Skill_necro_bone_cage",
		"Skill_necro_soul_drain",
		"Skill_necro_curse_of_rot",
		"Skill_necro_grave_command",
		"Skill_necro_bone_golem",
		"Skill_dual_shadow_step",
		"Skill_dual_fan_of_knives",
		"Skill_dual_serrated_dance",
		"Skill_sword_serrated_dance",
		"Skill_dual_venom_edge",
		"Skill_dual_razor_gale",
		"Skill_dual_throat_cut",
		"Skill_dual_tumble",
		"Skill_dual_thousand_cuts",
	])
	for class_id in skills.keys():
		var actor := GrimActor.new()
		root.add_child(actor)
		actor.setup(_class_look(str(class_id)), str(class_id), models)
		var anim: AnimationPlayer = actor.get("_anim")
		failed += _expect(anim != null, "%s skill actor has an AnimationPlayer" % class_id)
		if anim:
			var anim_root := GrimActor.anim_root_node(anim)
			failed += _expect(anim_root != null, "%s animation root exists" % class_id)
			var clips := GrimActor.collect_anims(anim)
			for skill_name in wanted:
				var found := GrimActor.find_clip(clips, skill_name)
				failed += _expect(found != "", "%s copied %s" % [class_id, skill_name])
				if found == "" or anim_root == null:
					continue
				var clip := anim.get_animation(found)
				failed += _expect(clip != null, "%s has clip %s" % [class_id, skill_name])
				if clip == null:
					continue
				failed += _expect(_clip_tracks_resolve(anim_root, clip), "%s %s tracks resolve on the live rig" % [class_id, skill_name])
			if str(class_id) == "ranger":
				var shot := GrimActor.find_clip(clips, "Skill_bow_basic_shot")
				var bow_clip := anim.get_animation(shot) if shot != "" else null
				var remapped := false
				if bow_clip:
					for i in bow_clip.get_track_count():
						var path := str(bow_clip.track_get_path(i))
						if path.contains("Weapon_Bow") and path.ends_with(":Draw"):
							remapped = true
						failed += _expect(not path.contains("BowString"), "ranger bow skill does not keep a BowString track")
				failed += _expect(remapped, "ranger bow skill remaps Draw onto Weapon_Bow")
			var row: Array = skills[class_id]
			actor.play_skill(str(row[0]), str(row[1]), 1.0)
			failed += _expect(str(actor.get("_clip")).to_lower().contains("skill_") or str(actor.get("_clip")) != "", "%s plays a skill clip" % class_id)
		GrimModels.clear_overrides(actor)
		actor.queue_free()
	return failed


func _clip_tracks_resolve(anim_root: Node, clip: Animation) -> bool:
	if anim_root == null or clip == null:
		return false
	for i in clip.get_track_count():
		var raw := str(clip.track_get_path(i))
		var colon := raw.rfind(":")
		var node_path := raw.substr(0, colon) if colon >= 0 else raw
		var node := anim_root.get_node_or_null(NodePath(node_path))
		if node == null:
			return false
		if node is Skeleton3D and colon >= 0:
			var bone := raw.substr(colon + 1)
			if (node as Skeleton3D).find_bone(bone) < 0:
				return false
	return true


func _weapon_checks() -> int:
	var failed := 0
	var models := GrimModels.new()
	var classes := {
		"warrior": "knight",
		"reaver": "reaver",
		"ranger": "ranger",
		"mage": "mage",
		"necromancer": "necromancer",
	}
	var styles := ["axe", "sword", "dual", "bow", "magic", "necro"]
	for label in classes.keys():
		var class_id := str(classes[label])
		var look := _class_look(class_id)
		var node := models.spawn_look(look)
		failed += _expect(node != null, "%s weapon rig spawned" % label)
		if node == null:
			continue
		var preview := str(look.get("weapon_style", GrimWeapons.class_style(class_id)))
		GrimWeapons.apply_style(node, preview)
		failed += _assert_weapon_visibility(node, preview, "%s preview" % label)
		for style in styles:
			GrimWeapons.apply_style(node, style)
			failed += _assert_weapon_visibility(node, style, "%s %s" % [label, style])
		GrimWeapons.hide_all(node)
		failed += _assert_all_weapons_hidden(node, "%s unique hides built-ins" % label)
		GrimModels.release_visual(node)
	return failed


func _combat_checks() -> int:
	var failed := 0
	var data_src := FileAccess.get_file_as_string("res://scripts/game_data.gd")
	var net_src := FileAccess.get_file_as_string("res://scripts/network.gd")
	failed += _expect(data_src.contains("CAM_FOV := 38.0"), "camera fov is 38")
	failed += _expect(data_src.contains("CAM_DIST_WILD := 314.0"), "wild camera sits near the browser framing")
	failed += _expect(data_src.contains("CAM_DIST_TOWN := 314.0"), "town camera matches the closer browser framing")
	failed += _expect(data_src.contains("CAM_AZIMUTH_DEG := 35.0") and data_src.contains("CAM_PITCH_DEG := 48.0"), "camera uses the 35 degree diagonal pitch")
	failed += _expect(data_src.contains("CAM_ZOOM_MIN := 0.62") and data_src.contains("CAM_ZOOM_MAX := 2.15"), "wheel zoom can pull in and well out")
	failed += _expect(is_equal_approx(GrimSim.PLAYER_SPEED, 88.0), "player pace is a grounded 88")
	failed += _expect(GrimActor.play_rate(88.0, 67.0) > 1.1 and GrimActor.play_rate(88.0, 67.0) < 1.6, "run playback stays near the stride at 88")
	failed += _expect(GrimActor.pick_gait(10.0, "idle", 30.0, 70.0) == "idle", "slow gait stays idle")
	failed += _expect(GrimActor.pick_gait(88.0, "idle", 30.0, 67.0) == "run", "full pace runs")
	failed += _expect(net_src.contains("PING_EVERY := 150.0") and net_src.contains("/healthz"), "health ping is every 150 seconds")
	failed += _expect(net_src.contains("_stop_healthz") and net_src.contains("cancel_request"), "health ping stops when the link closes")
	failed += _expect(net_src.contains("https://") and net_src.contains("/healthz"), "healthz url from https")
	failed += _expect(net_src.contains("WAKE_COPY") and net_src.contains("reconnecting"), "drop shows that the server is waking")
	failed += _expect(net_src.contains("Stay on this page."), "desktop waking copy matches the browser")
	failed += _expect(net_src.contains("Your account is still signed in on this page."), "desktop Retry copy matches the browser")
	failed += _expect(net_src.contains("HANDSHAKE_TIMEOUT") and net_src.contains("STATE_CONNECTING"), "a stuck reconnect handshake times out and tries again")
	failed += _expect(net_src.contains("Time.get_ticks_msec") and net_src.contains("_reconnect_at_msec"), "desktop reconnect waits follow the clock")
	failed += _expect(net_src.contains("RECONNECT_DELAYS") and net_src.contains("retry_now"), "reconnect uses backoff and a Retry button")
	failed += _expect(net_src.contains("remember_auth") and not net_src.contains("set_setting(\"session\", \"password\""), "password is not written to the settings file")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("The server is waking up") or FileAccess.get_file_as_string("res://scripts/network.gd").contains("The server is waking up"), "world can show the waking copy")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/character_select.gd").contains("_status.text = \"\""), "the book clears a wake-up message once the roster is back")
	var models := GrimModels.new()
	var actor := GrimActor.new()
	var look := {"path": "res://assets/models/grave_rat.glb", "fallback": "", "height": 13.0, "yaw": PI, "hide": [], "kind": "enemy"}
	actor.setup(look, "Grave Rat", models)
	actor.set_kind("enemy")
	actor.set_bar(1.0, Color.WHITE)
	failed += _expect(actor.life_bar() != null and actor.life_bar().name == "LifeBar", "enemy life bar node exists")
	failed += _expect(actor.life_bar().visible, "living enemy shows a life bar at full health")
	failed += _expect(actor.life_bar().position.y > 10.0, "life bar sits above the rat")
	actor.set_bar(0.4, Color.WHITE)
	failed += _expect(actor.life_bar().visible, "damaged enemy keeps the life bar")
	actor.play_pose(false, false, true)
	failed += _expect(not actor.life_bar().visible, "dead enemy hides the life bar")
	GrimModels.clear_overrides(actor)
	actor.free()
	failed += _expect(FileAccess.get_file_as_string("res://scripts/vendor_panel.gd").contains("fit_to_view"), "shop can fit the view")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/gem_panel.gd").contains("fit_to_view"), "gem bench can fit the view")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("CAM_DIST_WILD"), "world uses the closer diagonal camera")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("camera_eye"), "world aims the 35 degree camera eye")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("_fade_south_gate"), "south gatehouse fades when it hides the player")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/map_builder.gd").contains("south_gate"), "south yard gate is tagged for camera fade")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/map_builder.gd").contains("MultiMeshInstance3D"), "repeated props batch into MultiMesh")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/map_builder.gd").contains("_modeled_walls"), "kit and modeled zones keep wall tiles flat")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/map_builder.gd").contains("town_brazier"), "town remaps lanterns onto braziers")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/map_builder.gd").contains("town_ground.gdshader"), "town ground uses the photo cobble shader")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/map_builder.gd").contains("omni.light_energy = 18.0 if town"), "town braziers throw a wide warm pool")
	failed += _expect(FileAccess.file_exists("res://shaders/town_ground.gdshader"), "town ground shader is in the project")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world_chrome.gd").contains("unproject_position"), "life bars project in 2D")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("enemy_nameplate"), "enemy nameplates include level")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("enemy_is_trivial"), "trivial enemies grey out on the nameplate")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world_chrome.gd").contains("display_name.length()"), "nameplates widen for the level label")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/hud.gd").contains("toggle_fps_debug"), "F8 toggles the FPS debug readout")
	failed += _expect(FileAccess.get_file_as_string("res://project.godot").contains("msaa_3d=1"), "MSAA stays at 2x")
	return failed


func _facing_checks() -> int:
	var failed := 0
	var dirs := {
		"east": Vector2(1, 0),
		"south": Vector2(0, 1),
		"west": Vector2(-1, 0),
		"north": Vector2(0, -1),
		"south-east": Vector2(1, 1).normalized(),
	}
	for label in dirs.keys():
		var travel: Vector2 = dirs[label]
		var facing := atan2(travel.y, travel.x)
		var forward := GrimActor.facing_forward(facing, 0.0)
		var dot := Vector2(forward.x, forward.z).dot(travel)
		failed += _expect(dot > 0.99, "facing %s points the model along travel (dot %.3f)" % [label, dot])
	failed += _expect(is_equal_approx(GrimActor.yaw_for_facing(0.0), PI * 0.5), "east facing turns a +Z rig toward +X")
	failed += _expect(is_equal_approx(GrimActor.yaw_for_facing(PI * 0.5), 0.0), "south facing leaves a +Z rig pointing south")
	var models := GrimModels.new()
	var actor := GrimActor.new()
	root.add_child(actor)
	actor.setup({"path": "res://assets/models/orc_warrior.glb", "fallback": "", "height": 37.8, "yaw": 0.0, "hide": [], "weapon_style": "sword", "class_id": "knight"}, "You", models)
	var local_nose := _local_toe_forward(actor)
	failed += _expect(local_nose.dot(Vector2(0, 1)) > 0.9, "orc bind pose toes point along local +Z")
	GrimModels.clear_overrides(actor)
	actor.queue_free()
	return failed


func _local_toe_forward(actor: GrimActor) -> Vector2:
	var bones := {}
	_collect_bones(actor, bones)
	var foot := _bone_local(bones, ["foot_l", "foot.l"])
	var toe := _bone_local(bones, ["toe_l", "toes_l", "toe.l"])
	if foot == Vector3.INF or toe == Vector3.INF:
		return Vector2(0, 1)
	var delta := toe - foot
	return Vector2(delta.x, delta.z).normalized()


func _bone_local(bones: Dictionary, names: Array) -> Vector3:
	for want in names:
		var needle := str(want).to_lower().replace(".", "_")
		for have in bones.keys():
			if str(have).to_lower().replace(".", "_") == needle:
				var info: Dictionary = bones[have]
				var skel: Skeleton3D = info["skel"]
				return skel.get_bone_global_pose(int(info["idx"])).origin
	return Vector3.INF


func _collect_bones(node: Node, out: Dictionary) -> void:
	if node is Skeleton3D:
		var skel := node as Skeleton3D
		for i in skel.get_bone_count():
			out[skel.get_bone_name(i)] = {"skel": skel, "idx": i}
	for child in node.get_children():
		_collect_bones(child, out)


func _attack_packet_checks() -> int:
	var failed := 0
	var attack := GrimSim.input_packet({"attack": true, "aim": 0.4, "focusId": null, "moveTo": null})
	failed += _expect(str(attack.get("type")) == "input" and bool(attack.get("attack")) and attack.get("focusId") == null, "basic attack packet matches the server input handler")
	failed += _expect(attack.has("aim") and attack.has("up") and attack.has("moveTo") and attack.has("pickupId"), "attack packet carries the fields server/index.js reads")
	var focus := GrimSim.input_packet({"attack": false, "focusId": "e", "aim": 1.2})
	failed += _expect(str(focus.get("focusId")) == "e" and not bool(focus.get("attack")), "clicking a foe sends focusId without a stuck attack flag")
	var cast := GrimSim.cast_packet(0, 120.0, 80.0, 0.3)
	failed += _expect(str(cast.get("type")) == "castSkill" and int(cast.get("slot")) == 0 and is_equal_approx(float(cast.get("x")), 120.0), "skill packet matches castSkill")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("GrimSim.input_packet"), "world sends the shared input packet")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("GrimSim.cast_packet"), "world sends the shared skill packet")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("\"planted\": false"), "world prediction no longer plants on attack")
	failed += _expect(not FileAccess.get_file_as_string("res://scripts/world.gd").contains("_action_lock"), "world no longer keeps an attack movement lock")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("height * 0.55"), "enemy pick uses the body, not only the feet")
	return failed


func _attack_timing_checks() -> int:
	var failed := 0
	var sword := GrimSim.attack_playback("sword", "knight", 0.46, 0.46, 1.0)
	failed += _expect(is_equal_approx(float(sword["duration"]), 1.1333), "sword base duration is the Attack_sword clip")
	failed += _expect(is_equal_approx(float(sword["rate"]), 1.0), "a default sword plays its clip at 1.0")
	failed += _expect(float(sword["interval"]) + 0.0001 >= float(sword["duration"]) / float(sword["rate"]), "sword cooldown covers the clip")
	var dual := GrimSim.attack_playback("dual", "reaver", 0.2, 0.2, 1.0)
	failed += _expect(float(dual["duration"]) < float(sword["duration"]), "dual basic clip is shorter than the sword clip")
	failed += _expect(float(dual["interval"]) < float(sword["interval"]), "twin blades still finish sooner than a sword")
	var fast := GrimSim.attack_playback("dual", "reaver", 0.17, 0.2, 0.9)
	failed += _expect(float(fast["rate"]) > float(dual["rate"]), "attack speed raises playback rate")
	failed += _expect(is_equal_approx(float(fast["interval"]) * float(fast["rate"]), float(fast["duration"])), "faster attacks stay locked to the clip")
	failed += _expect(float(fast["rate"]) <= GrimSim.ATTACK_RATE_MAX + 0.0001, "playback stays inside the natural cap")
	var spam := GrimSim.attack_playback("sword", "knight", 0.05, 0.46, 0.45)
	failed += _expect(float(spam["rate"]) <= GrimSim.ATTACK_RATE_MAX + 0.0001, "rapid wanted speed still caps playback")
	failed += _expect(float(spam["interval"]) + 0.0001 >= float(spam["duration"]) / GrimSim.ATTACK_RATE_MAX, "capped attacks cannot beat the sped-up clip")
	var skill := GrimSim.skill_playback(0.8667, 0.45)
	failed += _expect(float(skill["cooldown"]) + 0.0001 >= 0.8667 / GrimSim.ATTACK_RATE_MAX, "basic swing skill waits out its clip")
	var world_src := FileAccess.get_file_as_string("res://scripts/world.gd")
	failed += _expect(not world_src.contains("_swing_show = 0.46"), "world no longer shows every swing for a fixed 0.46s")
	failed += _expect(world_src.contains("set_attack_rate"), "world syncs animation playback with attack rate")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/actor.gd").contains("attack_busy"), "actor will not restart a swing that is still playing")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/actor.gd").contains("play_spawn"), "skeleton minions can play Spawn")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("play_minion"), "world drives skeleton walk, attack, and death")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/skill_fx.gd").contains("spawn_rise"), "Call Skeleton plays a rise VFX")
	failed += _expect(is_equal_approx(GrimSim.basic_attack_duration("necro", "necromancer"), 1.4333), "necro basic attack uses the Cast_necro clip length")
	var necro_play := GrimSim.attack_playback("necro", "necromancer", 0.4, 0.4, 1.0)
	failed += _expect(float(necro_play["interval"]) + 0.0001 >= float(necro_play["duration"]) / float(necro_play["rate"]), "necro cooldown covers the cast clip")
	var clips := _read_json("res://assets/data/attack-clips.json")
	failed += _expect(typeof(clips) == TYPE_DICTIONARY and clips.has("basic"), "Godot reads the shared attack clip table")
	if typeof(clips) == TYPE_DICTIONARY:
		var basic: Dictionary = clips.get("basic", {})
		var sword_row: Dictionary = basic.get("sword", {})
		failed += _expect(is_equal_approx(float(sword_row.get("duration", 0)), 1.1333), "shared table keeps the sword clip length")
	return failed


func _hud_playtest_checks() -> int:
	var failed := 0
	failed += _expect(GrimSim.attack_family("sword") == "melee", "sword is a melee basic attack")
	failed += _expect(GrimSim.attack_family("axe") == "melee", "axe is a melee basic attack")
	failed += _expect(GrimSim.attack_family("dual") == "melee", "daggers are a melee basic attack")
	failed += _expect(GrimSim.attack_family("bow") == "bow", "bow is a bow basic attack")
	failed += _expect(GrimSim.attack_family("staff") == "caster", "staff is a caster basic attack")
	failed += _expect(GrimSim.attack_family("wand") == "caster", "wand is a caster basic attack")
	failed += _expect(GrimSim.attack_family("scepter") == "caster", "scepter is a caster basic attack")
	var unarmed := GrimSim.basic_attack({})
	failed += _expect(str(unarmed.get("family")) == "melee" and float(unarmed.get("damage")) > 0.0, "unarmed resolves a basic attack")
	failed += _expect(float(GrimSim.basic_attack({"style": "bow", "range": 320}).get("range")) >= 300.0, "bow basic attack keeps bow range")
	failed += _expect(str(GrimSim.basic_attack({"style": "magic"}).get("family")) == "caster", "staff resolves a caster basic attack")
	failed += _expect(str(GrimSim.basic_attack({"style": "necro"}).get("family")) == "caster", "scepter resolves a caster basic attack")
	var items := _items_by_id()
	for weapon_id in ["rusty_sword", "twin_daggers", "hunters_bow", "ash_staff", "grave_charm", "shadowfang", "crowfeather_bow", "rimeheart_staff", "gravetenders_scepter"]:
		var row: Dictionary = items.get(weapon_id, {})
		var resolved := GrimSim.basic_attack(row)
		failed += _expect(float(resolved.get("damage")) > 0.0 and float(resolved.get("range")) > 0.0, "%s resolves a basic attack" % weapon_id)
	failed += _expect(FileAccess.file_exists("res://scenes/hud.tscn"), "hud scene loads")
	var hud_src := FileAccess.get_file_as_string("res://scripts/hud.gd")
	failed += _expect(hud_src.contains("CHAT_ENABLED := false"), "chat stays disabled behind a flag")
	failed += _expect(hud_src.contains("func chat_hidden"), "hud reports whether chat is hidden")
	failed += _expect(hud_src.contains("flask.visible = true") and hud_src.contains("btn.visible = true"), "flask slots stay visible")
	failed += _expect(hud_src.contains("for i in 5:"), "hud builds five flask slots")
	failed += _expect(hud_src.contains("BasicAttack"), "basic attack stays on the HUD bar")
	failed += _expect(hud_src.contains("manaCost") and hud_src.contains("No mana cost"), "skill bar tooltip shows the current mana cost")
	failed += _expect(hud_src.contains("func weapon_slot_tooltip") and hud_src.contains("No mana cost"), "weapon slot tooltip says the basic attack has no mana cost")
	var vendor_src := FileAccess.get_file_as_string("res://scripts/vendor_panel.gd")
	failed += _expect(vendor_src.contains("_sell_tip_item") and vendor_src.contains("find_pack"), "sell tab tooltip uses the bag item so the sell value matches")
	failed += _expect(not hud_src.contains("The stone streets are safe."), "safe-street prose is gone from the top-left")
	failed += _expect(not hud_src.contains("%d gold"), "gold readout is gone from the top-left")
	failed += _expect(not hud_src.contains("var _who") and not hud_src.contains("var _zone"), "top-left character and zone labels are gone")
	failed += _expect(hud_src.contains("func top_left_blank"), "hud reports a blank top-left")
	failed += _expect(hud_src.contains("func show_notice"), "hud can show pickup and socket notices")
	failed += _expect(hud_src.contains("func layout_notice_for") and hud_src.contains("func notice_rect"), "hud exposes the skill hint toast bounds")
	failed += _expect(hud_src.contains("AUTOWRAP_WORD_SMART") and hud_src.contains("SkillHintToast"), "skill hint toast wraps instead of clipping")
	failed += _expect(not hud_src.contains("_notice.position = Vector2(-280, 68)"), "skill hint toast is not parked off the left edge")
	var world_src := FileAccess.get_file_as_string("res://scripts/world.gd")
	failed += _expect(world_src.contains("useFlask") and world_src.contains("KEY_1, KEY_2, KEY_3, KEY_4, KEY_5"), "keys 1-5 drink flasks")
	failed += _expect(world_src.contains("KEY_B") and world_src.contains("townPortal"), "B opens a Town Portal")
	failed += _expect(world_src.contains("KEY_M") and world_src.contains("KEY_TAB"), "M and Tab control the minimap")
	failed += _expect(hud_src.contains("TownPortal") and hud_src.contains("GrimMinimap"), "HUD has a Town Portal button and a minimap")
	failed += _expect(FileAccess.file_exists("res://scripts/portal.gd") and FileAccess.file_exists("res://scripts/minimap.gd"), "portal and minimap scripts exist")
	failed += _expect(world_src.contains("_sync_shots"), "world draws arrows and bolts")
	failed += _expect(world_src.contains("chat_hidden"), "Enter does not open a hidden chat")
	failed += _expect(not world_src.contains("label.pixel_size = 0.015"), "loot names are not tiny Label3D text")
	failed += _expect(world_src.contains("_pick_drop(screen, ground)"), "clicking a loot beam uses the screen pick")
	failed += _expect(world_src.contains("_begin_pickup"), "loot clicks walk in and pick up")
	failed += _expect(world_src.contains("sync_loot"), "world draws 2D loot nameplates")
	var inv_src := FileAccess.get_file_as_string("res://scripts/inventory_panel.gd")
	failed += _expect(inv_src.contains("_paint_sockets") and inv_src.contains("_unsocket"), "inventory paints sockets and unsockets gems")
	failed += _expect(inv_src.contains("_socket_into"), "inventory can socket into a chosen hole")
	failed += _expect(inv_src.contains("press_item") and inv_src.contains("_start_hold") and inv_src.contains("cursor_item_visible"), "inventory picks items up onto the cursor")
	failed += _expect(inv_src.contains("_ghost") and inv_src.contains("MOUSE_FILTER_IGNORE"), "inventory cursor ghost ignores the mouse")
	failed += _expect(inv_src.contains("_hover_under_mouse") and inv_src.contains("_place_tip"), "inventory shows clamped hover tooltips")
	failed += _expect(inv_src.contains("_loadout_sig"), "inventory does not rebuild the bag on every vitals tick")
	failed += _expect(inv_src.contains("DOLL_COLS") and inv_src.contains("mainHand") and inv_src.contains("FLASK_SLOTS"), "inventory uses the original paperdoll slot grid")
	failed += _expect(GrimItems.item_fits_slot({"baseId": "rusty_sword", "equip": "weapon"}, "mainHand"), "sword fits the main hand")
	failed += _expect(not GrimItems.item_fits_slot({"type": "gem", "gemId": "heavy_cleave"}, "mainHand"), "a gem does not equip as a weapon")
	var gem_src := FileAccess.get_file_as_string("res://scripts/gem_panel.gd")
	failed += _expect(gem_src.contains("Pack sockets") and gem_src.contains("Unsocket"), "gem bench sockets pack gear and unsockets")
	failed += _expect(GrimItems.first_empty_socket({"sockets": [{"gem": null}, {"gem": {"uid": "g"}}]}) == 0, "first empty socket")
	failed += _expect(GrimItems.loot_label_color({"itemId": "gold", "name": "Gold"}) == Color("#e0b45a"), "gold loot is brass")
	failed += _expect(GrimItems.loot_label_color({"rarity": "rare"}) == Color("#f2d230"), "rare loot is gold")
	return failed


func _mouse_filter_checks() -> int:
	var failed := 0
	var chrome_src := FileAccess.get_file_as_string("res://scripts/world_chrome.gd")
	failed += _expect(chrome_src.contains("MOUSE_FILTER_IGNORE"), "WorldChrome ignores the mouse")
	failed += _expect(chrome_src.contains("LootOverlay") and chrome_src.contains("MOUSE_FILTER_IGNORE"), "loot overlay ignores clicks outside pills")
	failed += _expect(chrome_src.contains("pill.mouse_filter = Control.MOUSE_FILTER_STOP"), "loot pills take the click")
	failed += _expect(not chrome_src.contains("MOUSE_FILTER_PASS"), "WorldChrome never passes clicks through a pill")
	var hud_src := FileAccess.get_file_as_string("res://scripts/hud.gd")
	failed += _expect(hud_src.contains("_root.mouse_filter = Control.MOUSE_FILTER_IGNORE"), "HUD root ignores the mouse")
	failed += _expect(hud_src.contains("label.mouse_filter = Control.MOUSE_FILTER_IGNORE"), "HUD labels ignore the mouse")
	return failed


func _theme_checks() -> int:
	var failed := 0
	failed += _expect(FileAccess.file_exists("res://theme/grimhaven_theme.tres"), "theme resource exists")
	var loaded = load("res://theme/grimhaven_theme.tres")
	failed += _expect(loaded is Theme, "theme resource loads")
	var built := GrimhavenTheme.build()
	failed += _expect(built is Theme, "runtime theme builds")
	failed += _expect(built.get_stylebox("panel", "PanelContainer") != null, "theme has panel style")
	failed += _expect(built.get_stylebox("normal", "Button") != null, "theme has button style")
	failed += _expect(FileAccess.file_exists("res://assets/textures/login-frame.png"), "login frame synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/inventory-frame.png"), "inventory frame synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/dragon-orb-frame.png"), "dragon orb frame synced")
	failed += _expect(FileAccess.file_exists("res://assets/textures/hud-tray-frame.png"), "hud tray frame synced")
	failed += _expect(FileAccess.file_exists("res://assets/fonts/Cinzel-wght.ttf"), "cinzel font synced")
	failed += _expect(FileAccess.file_exists("res://scenes/login.tscn"), "login scene exists")
	failed += _expect(FileAccess.file_exists("res://scenes/character_select.tscn"), "character select scene exists")
	failed += _expect(FileAccess.file_exists("res://scenes/hud.tscn"), "hud scene exists")
	failed += _expect(FileAccess.file_exists("res://scenes/world.tscn"), "world scene exists")
	failed += _expect(FileAccess.file_exists("res://scripts/login.gd"), "login script exists")
	failed += _expect(FileAccess.file_exists("res://scripts/character_select.gd"), "character select script exists")
	failed += _expect(FileAccess.file_exists("res://scripts/hud.gd"), "hud script exists")
	failed += _expect(FileAccess.file_exists("res://scripts/inventory_panel.gd"), "inventory script exists")
	failed += _expect(FileAccess.file_exists("res://scripts/tree_panel.gd"), "passive tree script exists")
	failed += _expect(FileAccess.file_exists("res://scripts/vendor_panel.gd"), "shop script exists")
	failed += _expect(FileAccess.file_exists("res://scripts/orb.gd"), "orb script exists")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/login.gd").contains("login-frame") and FileAccess.get_file_as_string("res://scripts/login.gd").contains("0.155"), "login uses the dragon frame and PR 38 padding")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/hud.gd").contains("apply_theme") and FileAccess.get_file_as_string("res://scripts/hud.gd").contains("_life_tray"), "hud uses the split dragon trays")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/inventory_panel.gd").contains("inventory-frame") and FileAccess.get_file_as_string("res://scripts/inventory_panel.gd").contains("fit_to_view"), "inventory uses the dragon frame and proportional scale")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/inventory_panel.gd").contains("res://ui/") and FileAccess.get_file_as_string("res://scripts/inventory_panel.gd").contains("#141218"), "inventory uses the painted frame and a dark obsidian panel")
	failed += _expect(not FileAccess.get_file_as_string("res://scripts/inventory_panel.gd").contains("ui-dark-iron"), "inventory panel no longer paints the blotchy grey iron texture")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/inventory_panel.gd").contains("Watermark") and FileAccess.get_file_as_string("res://scripts/inventory_panel.gd").contains("GameData.item_icon"), "inventory paints item icons and slot watermarks")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/inventory_panel.gd").contains("I N V E N T O R Y"), "inventory banner keeps the original letter spacing")
	failed += _expect(FileAccess.file_exists("res://ui/inventory-frame.png") and FileAccess.file_exists("res://ui/ui-dark-iron.png"), "painted inventory frame and iron live in godot/ui")
	failed += _expect(FileAccess.file_exists("res://ui/dragon-orb-frame.png"), "PR 33 dragon orb art is in godot/ui")
	failed += _expect(FileAccess.file_exists("res://ui/login-frame.png"), "PR 38 login frame art is in godot/ui")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/vendor_panel.gd").contains("framed_panel") and FileAccess.get_file_as_string("res://scripts/vendor_panel.gd").contains("fit_to_view"), "shop uses the ornate frame and fits the view")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/gem_panel.gd").contains("fit_to_view") and FileAccess.get_file_as_string("res://scripts/network.gd").contains("/healthz"), "gem bench fits the view and the client pings healthz")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/orb.gd").contains("dragon-orb-frame"), "orbs use the dragon frame")
	failed += _expect(FileAccess.file_exists("res://scripts/updater.gd"), "updater script exists")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/login.gd").contains("GrimUpdater"), "login starts the updater")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/login.gd").contains("UpdateStatus") and FileAccess.get_file_as_string("res://scripts/login.gd").contains("Retry"), "login shows updater status and Retry")
	return failed


func _updater_checks() -> int:
	var failed := 0
	failed += _expect(FileAccess.file_exists("res://version.json"), "embedded version.json exists")
	var local := GrimUpdater.load_version_file("res://version.json")
	failed += _expect(not local.is_empty(), "version.json loads cleanly")
	failed += _expect(local.has("commit") and local.has("short"), "version.json has commit fields")
	failed += _expect(GrimUpdater.is_dev_build(local) or str(local.get("commit", "")).length() >= 7, "version.json commit is usable")
	failed += _expect(not GrimUpdater.should_update({"commit": "dev"}, {"commit": "abc1234", "windowsUrl": "https://example.invalid/Grimhaven.exe"}), "dev builds never update")
	failed += _expect(not GrimUpdater.should_update({"commit": ""}, {"commit": "abc1234"}), "empty local commit never updates")
	failed += _expect(not GrimUpdater.should_update({"commit": "aaa1111"}, {"commit": "aaa1111", "windowsUrl": "https://example.invalid/Grimhaven.exe"}), "matching commits skip the update")
	failed += _expect(GrimUpdater.should_update({"commit": "aaa1111"}, {"commit": "bbb2222", "windowsUrl": "https://example.invalid/Grimhaven.exe"}), "different commits request an update")
	failed += _expect(GrimUpdater.build_caption({"commit": "dev", "short": "dev"}) == "Dev build", "dev caption")
	failed += _expect(GrimUpdater.build_caption({"commit": "b9b38baffffffffffffffffffffffffffffffff", "short": "b9b38ba"}) == "Build b9b38ba", "short build caption")

	var hash_path := "user://grimhaven_sha_test.bin"
	var sample := FileAccess.open(hash_path, FileAccess.WRITE)
	failed += _expect(sample != null, "hash test file opens")
	if sample:
		sample.store_string("abc")
		sample.close()
	failed += _expect(GrimUpdater.sha256_file(hash_path) == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "sha256 of abc")
	var chunked := FileAccess.open(hash_path, FileAccess.WRITE)
	if chunked:
		var blob := PackedByteArray()
		blob.resize(GrimUpdater.HASH_CHUNK * 2 + 17)
		for i in blob.size():
			blob[i] = i % 251
		chunked.store_buffer(blob)
		chunked.close()
		var once := HashingContext.new()
		once.start(HashingContext.HASH_SHA256)
		once.update(blob)
		failed += _expect(GrimUpdater.sha256_file(hash_path) == once.finish().hex_encode(), "chunked sha256 matches a single digest")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(hash_path))

	var spaced := "C:/Program Files/Grim Haven/Grimhaven.exe"
	var script := GrimUpdater.build_update_script(spaced, 4242)
	failed += _expect(script.contains("C:\\Program Files\\Grim Haven\\Grimhaven.exe"), "update script keeps exe paths with spaces")
	failed += _expect(script.contains("C:\\Program Files\\Grim Haven\\Grimhaven.exe.new"), "update script keeps the download path with spaces")
	failed += _expect(script.contains("set \"EXE=") and script.contains("set \"NEW="), "update script quotes path assignments")
	failed += _expect(script.contains("4242"), "update script waits on the running pid")
	failed += _expect(script.contains("tasklist") and script.contains("waitpid"), "update script polls until the old process exits")
	failed += _expect(script.contains("move /Y \"%NEW%\" \"%EXE%\""), "update script replaces the exe with quoted move /Y")
	failed += _expect(script.contains("start \"\" /D \"%EXEDIR%\" \"%EXE%\""), "update script relaunches the quoted exe in its folder")
	failed += _expect(script.contains("C:\\Program Files\\Grim Haven"), "update script keeps the working directory with spaces")
	failed += _expect(script.contains("del \"%~f0\""), "update script deletes itself")
	failed += _expect(script.contains("tasklist /FI \"PID eq %PID%\""), "update script quotes the tasklist pid filter")

	var cmd_path := "C:/Users/Collin/Grim Haven/_grimhaven_update.cmd"
	failed += _expect(GrimUpdater.windows_path(cmd_path) == "C:\\Users\\Collin\\Grim Haven\\_grimhaven_update.cmd", "cmd path uses backslashes")
	var launch := GrimUpdater.cmd_launch_args(cmd_path)
	failed += _expect(launch.size() == 2 and launch[0] == "/c" and launch[1] == "C:\\Users\\Collin\\Grim Haven\\_grimhaven_update.cmd", "cmd.exe launch args keep a backslash script path")
	failed += _expect(not str(launch[1]).contains("/"), "cmd.exe launch path has no forward slashes")

	failed += _expect(GrimUpdater.CHECK_TIMEOUT_SEC == 20.0, "version check timeout is 20 seconds")
	failed += _expect(GrimUpdater.MAX_REDIRECT_HOPS == 6, "manual redirect hop limit is 6")
	failed += _expect(GrimUpdater.is_redirect_code(301) and GrimUpdater.is_redirect_code(302) and GrimUpdater.is_redirect_code(303) and GrimUpdater.is_redirect_code(307) and GrimUpdater.is_redirect_code(308), "manual redirect codes")
	failed += _expect(not GrimUpdater.is_redirect_code(200) and not GrimUpdater.is_redirect_code(404), "success and missing are not redirects")
	var headers := PackedStringArray(["Content-Type: text/html", "Location: https://release-assets.githubusercontent.com/github-production-release-asset/abc?sig=1"])
	failed += _expect(GrimUpdater.header_value(headers, "Location").begins_with("https://release-assets.githubusercontent.com/"), "reads Location case-insensitively")
	failed += _expect(GrimUpdater.header_value(PackedStringArray(["location: /next"]), "Location") == "/next", "reads lowercase location")
	failed += _expect(GrimUpdater.resolve_redirect_url("https://github.com/Farmville2021x/grimhaven/releases/download/latest/version.json", "https://release-assets.githubusercontent.com/file") == "https://release-assets.githubusercontent.com/file", "absolute redirect stays absolute")
	failed += _expect(GrimUpdater.resolve_redirect_url("https://github.com/foo", "/bar") == "https://github.com/bar", "root-relative redirect")
	var github_headers := GrimUpdater.request_headers_for_url(GrimUpdater.VERSION_URL, "check")
	failed += _expect(github_headers.has("Accept: application/json") and github_headers.has("User-Agent: GrimhavenUpdater"), "github check sends Accept and User-Agent")
	var cdn_headers := GrimUpdater.request_headers_for_url("https://release-assets.githubusercontent.com/github-production-release-asset/abc?sig=1", "download")
	failed += _expect(cdn_headers.size() == 1 and cdn_headers[0] == "User-Agent: GrimhavenUpdater", "redirected download host keeps only User-Agent")
	failed += _expect(GrimUpdater.RELEASE_API_URL.contains("/releases/tags/latest"), "API fallback url")
	var release := {"assets": [{"name": "version.json", "browser_download_url": "https://example.invalid/version.json"}, {"name": "Grimhaven.exe", "browser_download_url": "https://example.invalid/Grimhaven.exe"}]}
	failed += _expect(GrimUpdater.version_url_from_release(release) == "https://example.invalid/version.json", "API fallback finds version.json")
	failed += _expect(GrimUpdater.windows_url_from_release(release) == "https://example.invalid/Grimhaven.exe", "API fallback finds Grimhaven.exe")

	failed += _expect(GrimUpdater.status_checking() == "Checking for updates…", "checking status caption")
	failed += _expect(GrimUpdater.status_up_to_date() == "Up to date", "up to date status caption")
	failed += _expect(GrimUpdater.status_available("c9e8175") == "Update available (c9e8175)", "update available status caption")
	failed += _expect(GrimUpdater.status_failed("timeout") == "Update check failed (timeout)", "failed status caption")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/updater.gd").contains("max_redirects = 0"), "updater disables automatic redirects")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/updater.gd").contains("[Updater]"), "updater logs diagnostics")
	failed += _expect(FileAccess.get_file_as_string("res://scripts/updater.gd").contains("windows_path(_cmd_path)"), "updater launches the cmd script with backslashes")
	return failed


func _assert_weapon_visibility(root: Node, style: String, label: String) -> int:
	var failed := 0
	var expected := {}
	for mesh_name in GrimWeapons.STYLES[GrimWeapons.resolve_style(style)]:
		expected[str(mesh_name)] = true
	var seen := {}
	failed += _walk_weapons(root, expected, seen, label)
	for mesh_name in expected.keys():
		if str(mesh_name) == "BowString" and not _has_weapon(root, "BowString"):
			continue
		if str(mesh_name) == "Weapon_Bow" and not _has_weapon(root, "Weapon_Bow"):
			failed += _expect(_has_weapon(root, "BowString"), "%s has a bow mesh" % label)
			failed += _expect(bool(seen.get("BowString", false)), "%s shows the bow" % label)
			continue
		failed += _expect(_has_weapon(root, str(mesh_name)), "%s has %s" % [label, mesh_name])
		failed += _expect(bool(seen.get(mesh_name, false)), "%s shows %s" % [label, mesh_name])
	return failed


func _assert_all_weapons_hidden(root: Node, label: String) -> int:
	var shown := GrimWeapons.visible_weapon_names(root)
	return _expect(shown.is_empty(), "%s (%s)" % [label, ", ".join(shown)])


func _walk_weapons(node: Node, expected: Dictionary, seen: Dictionary, label: String) -> int:
	var failed := 0
	var weapon_name := GrimWeapons.weapon_id(node)
	if node is Node3D and weapon_name != "" and not node.has_meta("unique_model"):
		var want := expected.has(weapon_name)
		failed += _expect((node as Node3D).visible == want, "%s %s visibility" % [label, weapon_name])
		if (node as Node3D).visible:
			seen[weapon_name] = true
	for child in node.get_children():
		failed += _walk_weapons(child, expected, seen, label)
	return failed


func _find_named(root: Node, node_name: String) -> Node:
	return root.find_child(node_name, true, false)


func _has_weapon(root: Node, weapon_name: String) -> bool:
	if GrimWeapons.weapon_id(root) == weapon_name:
		return true
	for child in root.get_children():
		if _has_weapon(child, weapon_name):
			return true
	return false


func _mesh_stats(root: Node) -> Dictionary:
	var stats := {"meshes": 0, "visible": 0, "surfaces": 0, "materials": 0, "height": 0.0, "min_y": 0.0, "max_y": 0.0, "has": false}
	_collect_mesh_stats(root, Transform3D.IDENTITY, stats, false)
	if bool(stats["has"]):
		stats["height"] = float(stats["max_y"]) - float(stats["min_y"])
	return stats


func _collect_mesh_stats(node: Node, xform: Transform3D, stats: Dictionary, under_weapon: bool) -> void:
	var here := xform
	if node is Node3D:
		here = xform * (node as Node3D).transform
	var weapon := under_weapon or GrimWeapons.is_weapon_name(str(node.name))
	if node is MeshInstance3D and (node as MeshInstance3D).mesh != null:
		var mesh := node as MeshInstance3D
		stats["meshes"] = int(stats["meshes"]) + 1
		if mesh.visible:
			stats["visible"] = int(stats["visible"]) + 1
		stats["surfaces"] = int(stats["surfaces"]) + mesh.mesh.get_surface_count()
		for i in mesh.mesh.get_surface_count():
			if mesh.get_active_material(i) != null:
				stats["materials"] = int(stats["materials"]) + 1
		if not weapon:
			var box: AABB = here * mesh.mesh.get_aabb()
			if not bool(stats["has"]):
				stats["min_y"] = box.position.y
				stats["max_y"] = box.position.y + box.size.y
				stats["has"] = true
			else:
				stats["min_y"] = minf(float(stats["min_y"]), box.position.y)
				stats["max_y"] = maxf(float(stats["max_y"]), box.position.y + box.size.y)
	for child in node.get_children():
		_collect_mesh_stats(child, here, stats, weapon)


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


func _icon_tex(path: String) -> Texture2D:
	if path == "":
		return null
	if ResourceLoader.exists(path):
		var loaded = load(path)
		if loaded is Texture2D:
			return loaded
	if FileAccess.file_exists(path):
		var image := Image.new()
		if image.load(path) == OK:
			return ImageTexture.create_from_image(image)
	return null


func _notice_layout_checks() -> int:
	var failed := 0
	var packed = load("res://scenes/hud.tscn")
	failed += _expect(packed != null, "hud scene loads for the skill hint toast")
	if packed == null:
		return failed
	var hud: Node = packed.instantiate()
	root.add_child(hud)
	await process_frame
	await process_frame
	var hint := "That skill slot is empty. Socket a skill, then put it on Q, R, T, G, or the right mouse button."
	failed += _expect(hud.has_method("show_notice"), "hud can show the empty skill-slot hint")
	if hud.has_method("show_notice"):
		hud.show_notice(hint)
	await process_frame
	var sizes := [Vector2(1024, 768), Vector2(1280, 800), Vector2(1366, 768), Vector2(1600, 900), Vector2(1920, 1080)]
	for view in sizes:
		if hud.has_method("layout_notice_for"):
			hud.layout_notice_for(view)
		var rect := Rect2()
		if hud.has_method("notice_rect"):
			rect = hud.notice_rect()
		var label := "skill hint toast stays on screen at %dx%d" % [int(view.x), int(view.y)]
		failed += _expect(rect.size.x > 0.0 and rect.size.y > 0.0, label + " with a visible toast")
		failed += _expect(rect.position.x >= 0.0, label + " (x >= 0)")
		failed += _expect(rect.position.x + rect.size.x <= view.x + 0.5, label + " (right <= viewport width)")
		failed += _expect(rect.position.y >= 100.0 or rect.position.x >= 220.0, label + " and clear of the top-left corner")
		failed += _expect(rect.position.y + rect.size.y <= view.y + 0.5, label + " (bottom <= viewport height)")
		var mid := rect.position.x + rect.size.x * 0.5
		failed += _expect(absf(mid - view.x * 0.5) <= 2.0, label + " and stays horizontally centered")
	hud.queue_free()
	await process_frame
	return failed


func _north_road_map() -> Dictionary:
	var raw := ""
	if FileAccess.file_exists("res://assets/north_road_map.json"):
		raw = FileAccess.get_file_as_string("res://assets/north_road_map.json")
	elif FileAccess.file_exists("/tmp/north-road-map.json"):
		raw = FileAccess.get_file_as_string("/tmp/north-road-map.json")
	if raw == "":
		return {}
	var parsed: Variant = JSON.parse_string(raw)
	if typeof(parsed) != TYPE_DICTIONARY:
		return {}
	return parsed


func _count_multimesh(node: Node, counts: Dictionary) -> void:
	if node is MultiMeshInstance3D:
		counts["nodes"] = int(counts.get("nodes", 0)) + 1
		var inst := node as MultiMeshInstance3D
		if inst.multimesh:
			counts["instances"] = int(counts.get("instances", 0)) + inst.multimesh.instance_count
	for child in node.get_children():
		_count_multimesh(child, counts)


func _north_road_multimesh_checks() -> int:
	var failed := 0
	var map := _north_road_map()
	failed += _expect(not map.is_empty() and str(map.get("art", "")) == "road", "north road map is available for the MultiMesh budget check")
	if map.is_empty():
		return failed
	var built := GrimMapBuilder.new().build(map)
	var counts := {"nodes": 0, "instances": 0}
	_count_multimesh(built, counts)
	var nodes := int(counts["nodes"])
	var instances := int(counts["instances"])
	print("NORTH_ROAD_MULTIMESH_NODES ", nodes)
	print("NORTH_ROAD_MULTIMESH_INSTANCES ", instances)
	failed += _expect(nodes <= 150, "North Road MultiMesh nodes stay <= 150 (got %s)" % nodes)
	failed += _expect(instances <= 30000, "North Road MultiMesh instances stay <= 30000 (got %s)" % instances)
	built.free()
	return failed


func _expect(ok: bool, label: String) -> int:
	if ok:
		print("ok  ", label)
		return 0
	push_error("not ok  %s" % label)
	return 1
