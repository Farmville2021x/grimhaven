extends Node

# Boots the HUD with autoloads so chat, flasks, and the basic-attack slot can
# be inspected as live nodes. Also opens the world scene once.


func _ready() -> void:
	var failed := 0
	var packed = load("res://scenes/hud.tscn")
	if packed == null:
		failed += _fail("hud scene loads")
	else:
		var hud: Node = packed.instantiate()
		add_child(hud)
		await get_tree().process_frame
		failed += _expect(hud.has_method("chat_hidden") and bool(hud.chat_hidden()), "chat is hidden")
		failed += _expect(hud.has_method("flask_slot_count") and int(hud.flask_slot_count()) == 5, "five flask slots are visible in the HUD")
		failed += _expect(hud.has_method("basic_attack_visible") and bool(hud.basic_attack_visible()), "basic attack stays on the HUD bar")
		failed += _expect(hud.has_method("is_typing") and not bool(hud.is_typing()), "hidden chat is not typing")
		failed += _expect(hud.has_method("top_left_blank") and bool(hud.top_left_blank()), "top-left HUD is completely blank")
		failed += _expect(hud.has_method("town_portal_button") and hud.town_portal_button() != null, "Town Portal button is on the HUD")
		failed += _expect(hud.has_method("minimap_visible") and bool(hud.minimap_visible()), "minimap starts visible in the top-right")
		var portal := GrimTownPortal.new()
		portal.setup("town:test", "Portal to The Graveyard")
		hud.add_child(portal)
		await get_tree().process_frame
		failed += _expect(portal.portal_id == "town:test", "Town Portal visual builds without a script error")
		portal.queue_free()
		failed += _expect(hud.has_method("show_notice"), "HUD can show loot and socket notices")
		failed += await _notice_playtest(hud)
		failed += _skill_tooltip_playtest(hud)
		failed += await _inventory_playtest(hud)
		failed += await _tree_playtest(hud)
		hud.queue_free()
		await get_tree().process_frame

	var world_packed = load("res://scenes/world.tscn")
	if world_packed == null:
		failed += _fail("world scene loads")
	else:
		var world: Node = world_packed.instantiate()
		add_child(world)
		await get_tree().process_frame
		failed += _expect(world.get_node_or_null("HUD") != null, "world scene boots with the HUD")
		failed += _expect(world.get_node_or_null("WorldChrome") != null, "world scene boots with 2D chrome")
		failed += _expect(GrimSim.enemy_nameplate("Grave Rat", 1) == "Grave Rat  Lv. 1", "playtest nameplate shows enemy level")
		failed += _expect(FileAccess.get_file_as_string("res://scripts/world.gd").contains("enemy_nameplate"), "world writes Lv. on enemy nameplates")
		var live_hud = world.get_node_or_null("HUD")
		if live_hud and live_hud.has_method("top_left_blank"):
			failed += _expect(bool(live_hud.top_left_blank()), "world top-left stays blank")
		world.queue_free()
		await get_tree().process_frame

	if failed == 0:
		print("GRIMHAVEN_PLAYTEST_OK")
	else:
		push_error("GRIMHAVEN_PLAYTEST_FAIL %s" % failed)
	get_tree().quit(failed)


func _notice_playtest(hud: Node) -> int:
	var failed := 0
	var hint := "That skill slot is empty. Socket a skill, then put it on Q, R, T, G, or the right mouse button."
	hud.show_notice(hint)
	await get_tree().process_frame
	failed += _expect(hud.has_method("top_left_blank") and bool(hud.top_left_blank()), "empty skill-slot hint leaves the top-left blank")
	var sizes := [Vector2(1024, 768), Vector2(1280, 800), Vector2(1366, 768), Vector2(1600, 900), Vector2(1920, 1080)]
	for view in sizes:
		if hud.has_method("layout_notice_for"):
			hud.layout_notice_for(view)
		var rect: Rect2 = hud.notice_rect() if hud.has_method("notice_rect") else Rect2()
		failed += _expect(rect.position.x >= 0.0 and rect.position.x + rect.size.x <= view.x + 0.5, "skill hint toast stays inside %dx%d" % [int(view.x), int(view.y)])
		failed += _expect(rect.position.y >= 100.0, "skill hint toast stays below the top-left at %dx%d" % [int(view.x), int(view.y)])
	return failed


func _inventory_playtest(hud: Node) -> int:
	var failed := 0
	var inventory = hud.get("inventory")
	if inventory == null:
		return _fail("hud owns the inventory panel")
	var you := _sample_you()
	inventory.show_panel(you)
	await get_tree().process_frame
	failed += _expect(inventory.visible, "inventory opens")
	failed += _expect(inventory.has_method("doll_slot_rect"), "inventory exposes paperdoll slots")
	var main: Rect2 = inventory.doll_slot_rect("mainHand")
	var helm: Rect2 = inventory.doll_slot_rect("helmet")
	var body: Rect2 = inventory.doll_slot_rect("body")
	var off: Rect2 = inventory.doll_slot_rect("offHand")
	failed += _expect(main.size.y > helm.size.y * 2.0, "main hand is a tall paperdoll slot")
	failed += _expect(off.position.x > body.position.x, "off hand sits on the right of the paperdoll")
	failed += _expect(helm.position.x > main.position.x, "helmet sits between the weapon columns")
	inventory.fit_to_view(Vector2(1920, 1080), 900, Rect2(1732, 90, 176, 198))
	failed += _expect(inventory.size.x <= 1920 and inventory.size.y <= 1080, "inventory fits 1920x1080")
	failed += _expect(inventory.position.x + inventory.size.x <= 1732.0, "inventory stays left of the 1920 minimap")
	inventory.fit_to_view(Vector2(1366, 768), 640, Rect2(1222, 90, 132, 154))
	failed += _expect(inventory.size.x <= 1366 and inventory.size.y <= 768, "inventory fits 1366x768")
	failed += _expect(inventory.position.x + inventory.size.x <= 1222.0, "inventory stays left of the 1366 minimap")
	inventory.fit_to_view(Vector2(1024, 768), 640, Rect2(888, 90, 124, 146))
	failed += _expect(inventory.size.x <= 1024 and inventory.size.y <= 768, "inventory fits 1024x768")
	failed += _expect(inventory.position.x + inventory.size.x <= 888.0, "inventory stays left of the 1024 minimap")
	failed += _expect(inventory.position.y + inventory.size.y <= 640.0, "inventory stays above the 1024 mana orb")
	inventory.fit_to_view(Vector2(1600, 900), 760)
	inventory.refresh(you)
	await get_tree().process_frame
	failed += _expect(inventory.has_method("hover_uid") and inventory.has_method("tooltip_visible"), "inventory exposes hover tooltip helpers")
	var ring_at: Vector2 = inventory.item_global_center("ring-1")
	failed += _expect(ring_at != Vector2.ZERO, "bag ring has a hover target")
	Input.warp_mouse(ring_at)
	inventory.hover_uid("ring-1")
	failed += _expect(bool(inventory.tooltip_visible()), "hovering a bag item shows the tooltip")
	failed += _expect(str(inventory.tooltip_plain_text()).contains("Copper Ring"), "bag tooltip names the hovered item")
	failed += _expect(str(inventory.tooltip_plain_text()).contains("+12 to maximum Life"), "magic bag tooltip lists the rolled affix")
	inventory.hover_uid("sword-worn")
	failed += _expect(bool(inventory.tooltip_visible()) and str(inventory.tooltip_plain_text()).contains("Rusty Sword"), "hovering worn gear shows its tooltip")
	inventory.hover_uid("flask-worn")
	failed += _expect(bool(inventory.tooltip_visible()) and str(inventory.tooltip_plain_text()).contains("Life Flask"), "hovering a flask shows its tooltip")
	inventory.hover_uid("gem-worn")
	failed += _expect(bool(inventory.tooltip_visible()) and str(inventory.tooltip_plain_text()).contains("Bleed"), "hovering a socketed gem shows its tooltip")
	inventory.hover_uid("gem-1")
	failed += _expect(bool(inventory.tooltip_visible()) and str(inventory.tooltip_plain_text()).contains("Mana 6"), "hovering a level 10 bag gem shows the scaled mana cost")
	failed += _expect(inventory.has_method("pick_up_uid") and inventory.has_method("cursor_item_visible"), "inventory exposes cursor pickup helpers")
	inventory.pick_up_uid("ring-1")
	await get_tree().process_frame
	failed += _expect(bool(inventory.cursor_item_visible()), "picked bag item rides on the cursor")
	failed += _expect(not bool(inventory.tooltip_visible()), "tooltip hides while an item is held")
	inventory._cancel_hold()
	var moved: Dictionary = inventory.apply_test_drop({"kind": "pack", "uid": "ring-1", "grab_x": 0, "grab_y": 0}, "pack", {"x": 11, "y": 4})
	failed += _expect(str(moved.get("type")) == "moveItem" and str(moved.get("from")) == "ring-1", "drag moves a bag item")
	var swapped: Dictionary = inventory.apply_test_drop({"kind": "pack", "uid": "flask-1", "grab_x": 0, "grab_y": 0}, "pack", {"uid": "ring-1"})
	failed += _expect(str(swapped.get("type")) == "moveItem" and str(swapped.get("from")) == "flask-1", "drag swaps two bag items")
	var equipped: Dictionary = inventory.apply_test_drop({"kind": "pack", "uid": "helm-1", "grab_x": 0, "grab_y": 0}, "slot", {"slot": "helmet"})
	failed += _expect(str(equipped.get("type")) == "equip" and str(equipped.get("slot")) == "helmet", "drag equips gear onto a paperdoll slot")
	var unequipped: Dictionary = inventory.apply_test_drop({"kind": "slot", "slot": "amulet", "uid": "amulet-1"}, "pack", {"x": 11, "y": 4})
	failed += _expect(str(unequipped.get("type")) == "unequip" and str(unequipped.get("slot")) == "amulet", "drag unequips gear into the bag")
	var socked: Dictionary = inventory.apply_test_drop({"kind": "pack", "uid": "gem-1", "grab_x": 0, "grab_y": 0}, "socket", {"host": "body-1", "index": 0})
	failed += _expect(str(socked.get("type")) == "socketGem" and str(socked.get("item")) == "body-1", "drag sockets a gem into worn gear")
	var packed: Dictionary = inventory.apply_test_drop({"kind": "pack", "uid": "gem-1", "grab_x": 0, "grab_y": 0}, "pack", {"uid": "sword-bag"})
	failed += _expect(str(packed.get("type")) == "socketGem" and str(packed.get("item")) == "sword-bag", "drag sockets a gem into bag gear")
	inventory.hide_panel()
	return failed


func _tree_playtest(hud: Node) -> int:
	var failed := 0
	var tree = hud.get("tree")
	if tree == null:
		return _fail("hud owns the passive tree")
	if tree.tree.node_count() == 0 and typeof(GameData.passives) == TYPE_DICTIONARY:
		tree.load_tree(GameData.passives)
	failed += _expect(tree.tree.node_count() == 1114, "playtest loads the 1114-node passive tree")
	var you := {
		"classId": "knight",
		"passives": ["start_knight"],
		"points": 3,
		"spent": 0,
		"level": 4,
		"bonusPoints": 0,
		"nearBram": true,
	}
	tree.show_panel(you)
	tree.fit_to_view(Vector2(1920, 1080))
	await get_tree().process_frame
	failed += _expect(tree.visible, "passive tree opens")
	failed += _expect(tree.size.x >= 1910.0 and tree.size.y >= 1070.0, "passive tree fills 1920x1080")
	var start_screen: Vector2 = tree.screen_of("start_knight")
	failed += _expect(start_screen.distance_to(tree.size * 0.5) < 8.0, "tree opens centered on the class start")
	failed += _expect(tree.node_in_view("start_knight"), "class start is on screen")
	var before: Vector2 = tree.view_state()["cam"]
	tree.pan_pixels(Vector2(80, -40))
	var after: Vector2 = tree.view_state()["cam"]
	failed += _expect(after.distance_to(before) > 20.0, "panning moves the tree camera")
	var zoom_before := float(tree.view_state()["zoom"])
	tree.zoom_by(1.2, tree.size * 0.5)
	failed += _expect(float(tree.view_state()["zoom"]) > zoom_before, "zoom in raises the tree scale")
	tree.fit_all()
	failed += _expect(tree.all_nodes_in_view(2.0), "Fit All keeps every passive node inside the viewport")
	tree.center_class()
	tree.hover_node("path_5")
	await get_tree().process_frame
	var tip := str(tree.tooltip_text())
	failed += _expect(tip.contains("Melee Damage") and tip.contains("Click to allocate"), "hovering a neighbour shows an allocate tooltip")
	failed += _expect(tip.contains("sword") or tip.contains("blade"), "weapon-gated nodes mention the weapon requirement")
	tree.click_node("path_5")
	failed += _expect(str(tree.last_request.get("type", "")) == "allocate" and str(tree.last_request.get("nodeId", "")) == "path_5", "clicking a linked node asks the server to allocate")
	you["passives"] = ["start_knight", "path_5"]
	you["spent"] = 1
	tree.refresh(you)
	tree.hover_node("path_5")
	failed += _expect(str(tree.tooltip_text()).contains("Allocated"), "allocated nodes refresh from the server state")
	tree.fit_to_view(Vector2(1366, 768))
	tree.fit_all()
	failed += _expect(tree.size.x <= 1366.0 and tree.size.y <= 768.0 and tree.all_nodes_in_view(2.0), "Fit All still works at 1366x768")
	tree.fit_to_view(Vector2(1024, 768))
	tree.fit_all()
	failed += _expect(tree.size.x <= 1024.0 and tree.size.y <= 768.0 and tree.all_nodes_in_view(2.0), "Fit All still works at 1024x768")
	tree.hide_panel()
	failed += _expect(not tree.visible, "passive tree closes")
	return failed


func _skill_tooltip_playtest(hud: Node) -> int:
	var failed := 0
	failed += _expect(hud.has_method("set_vitals") and hud.has_method("skill_slot_tooltip"), "HUD exposes skill slot tooltips")
	if not hud.has_method("set_vitals") or not hud.has_method("skill_slot_tooltip"):
		return failed
	hud.set_vitals({
		"hp": 40,
		"maxHp": 40,
		"mana": 50,
		"maxMana": 70,
		"xp": 0,
		"xpNext": 90,
		"equipment": {},
		"flasks": [],
		"skillBar": [
			{"name": "Heavy Cleave", "manaCost": 6, "usable": true, "supports": [{"gemId": "ember_touch", "name": "Ember Touch"}]},
			{"name": "Basic Swing", "manaCost": 0, "usable": true, "supports": []},
			{"name": "", "manaCost": 0, "usable": false},
			{"name": "", "manaCost": 0, "usable": false},
			{"name": "", "manaCost": 0, "usable": false},
		],
	}, "Grimhaven", true)
	var paid := str(hud.skill_slot_tooltip(0))
	failed += _expect(paid.contains("Heavy Cleave") and paid.contains("6 mana"), "skill bar tooltip shows the linked mana cost")
	failed += _expect(paid.contains("Ember Touch"), "skill bar tooltip names the linked support")
	var free := str(hud.skill_slot_tooltip(1))
	failed += _expect(free.contains("Basic Swing") and free.contains("No mana cost"), "free basic attack tooltip says it costs no mana")
	failed += _expect(not free.contains("0 mana"), "free basic attack tooltip does not say 0 mana")
	failed += _expect(hud.has_method("weapon_slot_tooltip"), "HUD exposes the weapon slot tooltip")
	if hud.has_method("weapon_slot_tooltip"):
		hud.set_vitals({
			"hp": 40,
			"maxHp": 40,
			"mana": 50,
			"maxMana": 70,
			"xp": 0,
			"xpNext": 90,
			"equipment": {"mainHand": {"uid": "sword-worn", "baseId": "rusty_sword", "name": "Rusty Sword", "rarity": "common", "style": "sword"}},
			"flasks": [],
			"skillBar": [],
		}, "Grimhaven", true)
		var weapon_tip := str(hud.weapon_slot_tooltip())
		failed += _expect(weapon_tip.contains("Basic attack") and weapon_tip.contains("No mana cost"), "weapon slot tooltip says the basic attack has no mana cost")
	return failed


func _sample_you() -> Dictionary:
	return {
		"vendor": {"gold": 42},
		"equipment": {
			"mainHand": {"uid": "sword-worn", "baseId": "rusty_sword", "name": "Rusty Sword", "rarity": "common", "w": 1, "h": 3, "style": "sword", "equip": "weapon", "sockets": [{"gem": null}, {"gem": null}], "links": [[0, 1]]},
			"offHand": {"uid": "shield-1", "baseId": "wooden_targe", "name": "Wooden Targe", "rarity": "magic", "w": 2, "h": 2, "slot": "offHand", "sockets": [{"gem": null}], "links": []},
			"helmet": null,
			"body": {"uid": "body-1", "baseId": "rusted_cuirass", "name": "Rusted Cuirass", "rarity": "rare", "w": 2, "h": 3, "slot": "body", "sockets": [{"gem": null}, {"gem": null}, {"gem": {"uid": "gem-worn", "type": "gem", "gemKind": "support", "name": "Bleed", "color": "#c45a3a"}}], "links": [[0, 1]]},
			"gloves": {"uid": "gloves-1", "baseId": "torn_gloves", "name": "Torn Gloves", "rarity": "common", "w": 2, "h": 2, "slot": "gloves"},
			"boots": null,
			"belt": null,
			"amulet": {"uid": "amulet-1", "baseId": "bone_amulet", "name": "Bone Amulet", "rarity": "magic", "w": 1, "h": 1, "slot": "amulet"},
			"ring1": null,
			"ring2": null,
			"flask1": {"uid": "flask-worn", "baseId": "life_flask", "name": "Life Flask", "rarity": "common", "w": 1, "h": 1, "maxCharges": 30, "charges": 18},
			"flask2": null, "flask3": null, "flask4": null, "flask5": null,
		},
		"inventory": [
			{"item": {"uid": "gold-1", "baseId": "gold", "name": "Gold", "qty": 18, "w": 1, "h": 1, "rarity": "common"}, "x": 0, "y": 0},
			{"item": {"uid": "ring-1", "baseId": "copper_ring", "name": "Stalwart Copper Ring", "rarity": "magic", "itemLevel": 6, "w": 1, "h": 1, "slot": "ring", "affixes": [{"text": "+12 to maximum Life", "active": true}]}, "x": 1, "y": 0},
			{"item": {"uid": "flask-1", "baseId": "mana_flask", "name": "Mana Flask", "rarity": "common", "w": 1, "h": 1, "maxCharges": 24}, "x": 2, "y": 0},
			{"item": {"uid": "helm-1", "baseId": "ashen_visor", "name": "Ashen Visor", "rarity": "rare", "w": 2, "h": 2, "slot": "helmet", "equip": "helmet"}, "x": 3, "y": 0},
			{"item": {"uid": "gem-1", "type": "gem", "gemId": "heavy_cleave", "gemKind": "skill", "name": "Heavy Cleave", "rarity": "common", "w": 1, "h": 1, "color": "#d23a3a", "gemLevel": 10, "mana": 6}, "x": 5, "y": 0},
			{"item": {"uid": "sword-bag", "baseId": "iron_sword", "name": "Iron Sword", "rarity": "unique", "w": 1, "h": 3, "style": "sword", "equip": "weapon", "sockets": [{"gem": null}, {"gem": null}], "links": [[0, 1]]}, "x": 6, "y": 0},
			{"item": {"uid": "bow-1", "baseId": "hunters_bow", "name": "Hunter's Bow", "rarity": "magic", "w": 2, "h": 3, "style": "bow", "equip": "weapon", "sockets": [{"gem": null}, {"gem": null}, {"gem": null}], "links": [[0, 1, 2]]}, "x": 8, "y": 0},
		],
	}


func _expect(ok: bool, label: String) -> int:
	if ok:
		print("ok  ", label)
		return 0
	return _fail(label)


func _fail(label: String) -> int:
	push_error("not ok  %s" % label)
	return 1
