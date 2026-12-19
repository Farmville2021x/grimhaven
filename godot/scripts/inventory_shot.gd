extends SceneTree

# Opens a 1920×1080 inventory, captures hover and cursor-hold screenshots.


func _init() -> void:
	call_deferred("_run")


func _run() -> void:
	DisplayServer.window_set_size(Vector2i(1920, 1080))
	var packed = load("res://scenes/hud.tscn")
	if packed == null:
		push_error("hud scene missing")
		quit(1)
		return
	var hud: Node = packed.instantiate()
	root.add_child(hud)
	await process_frame
	await process_frame
	var inventory = hud.get("inventory")
	if inventory == null:
		push_error("inventory missing")
		quit(1)
		return
	var you := _sample_you()
	inventory.fit_to_view(Vector2(1920, 1080), 900)
	inventory.show_panel(you)
	await process_frame
	await process_frame
	var ring: Vector2 = inventory.item_global_center("ring-1")
	if ring != Vector2.ZERO:
		Input.warp_mouse(ring)
	inventory.hover_uid("ring-1")
	await process_frame
	inventory.hover_uid("ring-1")
	await _save_shot("/opt/cursor/artifacts/inventory-hover-tooltip-1920.png")
	inventory.pick_up_uid("sword-bag")
	var pack = inventory.get("_pack")
	if pack:
		Input.warp_mouse(pack.get_global_rect().position + Vector2(inventory.cell * 10.4, inventory.cell * 1.4))
	await process_frame
	if pack:
		Input.warp_mouse(pack.get_global_rect().position + Vector2(inventory.cell * 10.4, inventory.cell * 1.4))
	await process_frame
	await process_frame
	await process_frame
	await _save_shot("/opt/cursor/artifacts/inventory-cursor-hold-1920.png")
	quit(0)


func _save_shot(path: String) -> void:
	await process_frame
	await RenderingServer.frame_post_draw
	var image := root.get_viewport().get_texture().get_image()
	if image:
		image.save_png(path)
		print("saved ", path, " ", image.get_width(), "x", image.get_height())
	else:
		push_error("no viewport image for %s" % path)


func _sample_you() -> Dictionary:
	return {
		"vendor": {"gold": 42},
		"equipment": {
			"mainHand": {"uid": "sword-worn", "baseId": "rusty_sword", "name": "Rusty Sword", "rarity": "common", "w": 1, "h": 3, "style": "sword", "equip": "weapon", "sockets": [{"gem": null}, {"gem": null}], "links": [[0, 1]]},
			"offHand": {"uid": "shield-1", "baseId": "wooden_targe", "name": "Wooden Targe", "rarity": "magic", "w": 2, "h": 2, "slot": "offHand", "sockets": [{"gem": null}], "links": []},
			"helmet": null,
			"body": {"uid": "body-1", "baseId": "rusted_cuirass", "name": "Rusted Cuirass", "rarity": "rare", "itemLevel": 8, "w": 2, "h": 3, "slot": "body", "sockets": [{"gem": null}, {"gem": null}, {"gem": {"uid": "gem-worn", "type": "gem", "gemKind": "support", "name": "Bleed", "color": "#c45a3a"}}], "links": [[0, 1]], "affixes": [{"text": "+18% increased Armour", "active": true}]},
			"gloves": {"uid": "gloves-1", "baseId": "torn_gloves", "name": "Torn Gloves", "rarity": "common", "w": 2, "h": 2, "slot": "gloves"},
			"boots": null,
			"belt": null,
			"amulet": {"uid": "amulet-1", "baseId": "bone_amulet", "name": "Bone Amulet", "rarity": "magic", "w": 1, "h": 1, "slot": "amulet"},
			"ring1": null,
			"ring2": null,
			"flask1": {"uid": "flask-worn", "baseId": "life_flask", "name": "Life Flask", "rarity": "common", "w": 1, "h": 1, "maxCharges": 30, "charges": 18, "flask": "life", "itemLevel": 1},
			"flask2": null, "flask3": null, "flask4": null, "flask5": null,
		},
		"inventory": [
			{"item": {"uid": "gold-1", "baseId": "gold", "name": "Gold", "qty": 18, "w": 1, "h": 1, "rarity": "common"}, "x": 0, "y": 0},
			{"item": {"uid": "ring-1", "baseId": "copper_ring", "name": "Copper Ring", "rarity": "magic", "itemLevel": 6, "w": 1, "h": 1, "slot": "ring", "affixes": [{"text": "+12 to maximum Life", "active": true}]}, "x": 1, "y": 0},
			{"item": {"uid": "flask-1", "baseId": "mana_flask", "name": "Mana Flask", "rarity": "common", "w": 1, "h": 1, "maxCharges": 24, "flask": "mana"}, "x": 2, "y": 0},
			{"item": {"uid": "helm-1", "baseId": "ashen_visor", "name": "Ashen Visor", "rarity": "rare", "w": 2, "h": 2, "slot": "helmet", "equip": "helmet"}, "x": 3, "y": 0},
			{"item": {"uid": "gem-1", "type": "gem", "gemId": "heavy_cleave", "gemKind": "skill", "name": "Heavy Cleave", "rarity": "common", "w": 1, "h": 1, "color": "#d23a3a"}, "x": 5, "y": 0},
			{"item": {"uid": "sword-bag", "baseId": "iron_sword", "name": "Iron Sword", "rarity": "unique", "w": 1, "h": 3, "style": "sword", "equip": "weapon", "sockets": [{"gem": null}, {"gem": null}], "links": [[0, 1]]}, "x": 6, "y": 0},
			{"item": {"uid": "bow-1", "baseId": "hunters_bow", "name": "Hunter's Bow", "rarity": "magic", "w": 2, "h": 3, "style": "bow", "equip": "weapon", "sockets": [{"gem": null}, {"gem": null}, {"gem": null}], "links": [[0, 1, 2]]}, "x": 8, "y": 0},
		],
	}
