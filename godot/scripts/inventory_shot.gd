extends Node

# Opens the inventory with a dressed paperdoll and a filled pack, then writes a PNG.
# Sample items use the live server shape: uid, baseId, name, rarity, size, sockets.
# Slot and style are left off so icon lookup has to use the item catalogs.


func _ready() -> void:
	var shot_w := int(OS.get_environment("GRIM_INV_W")) if OS.get_environment("GRIM_INV_W") != "" else 1600
	var shot_h := int(OS.get_environment("GRIM_INV_H")) if OS.get_environment("GRIM_INV_H") != "" else 900
	var view := Vector2(shot_w, shot_h)
	DisplayServer.window_set_size(Vector2i(shot_w, shot_h))
	await get_tree().process_frame
	await get_tree().process_frame
	view = get_viewport().get_visible_rect().size
	var bg := ColorRect.new()
	bg.color = Color("#120e0c")
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var panel := GrimInventoryPanel.new()
	add_child(panel)
	panel.show_panel(_sample_you())
	panel.fit_to_view(view, view.y - 140.0)
	await get_tree().process_frame
	await get_tree().process_frame
	await get_tree().create_timer(0.35).timeout
	var image := get_viewport().get_texture().get_image()
	var out := OS.get_environment("GRIM_INV_SHOT")
	if out == "":
		out = "/opt/cursor/artifacts/godot-inventory.png"
	image.save_png(out)
	print("GRIMHAVEN_INVENTORY_SHOT ", out)
	get_tree().quit()


func _sample_you() -> Dictionary:
	return {
		"vendor": {"gold": 128},
		"equipment": {
			"mainHand": {"uid": "sword-worn", "baseId": "rusty_sword", "name": "Rusty Sword", "rarity": "common", "w": 1, "h": 3, "sockets": [{"gem": {"uid": "g1", "type": "gem", "gemKind": "skill", "name": "Heavy Cleave", "color": "#d23a3a"}}, {"gem": null}], "links": [[0, 1]]},
			"offHand": {"uid": "shield-1", "baseId": "wooden_targe", "name": "Wooden Targe", "rarity": "magic", "w": 2, "h": 2, "sockets": [{"gem": null}, {"gem": null}], "links": [[0, 1]]},
			"helmet": {"uid": "helm-worn", "baseId": "rusted_helm", "name": "Rusted Helm", "rarity": "rare", "w": 2, "h": 2, "sockets": [{"gem": null}], "links": []},
			"body": {"uid": "body-1", "baseId": "rusted_cuirass", "name": "Rusted Cuirass", "rarity": "rare", "w": 2, "h": 3, "sockets": [{"gem": {"uid": "g2", "type": "gem", "gemKind": "skill", "name": "Cleave", "color": "#d23a3a"}}, {"gem": {"uid": "g3", "type": "gem", "gemKind": "support", "name": "Bleed", "color": "#3caf5a"}}, {"gem": null}, {"gem": null}], "links": [[0, 1]]},
			"gloves": {"uid": "gloves-1", "baseId": "rusted_gauntlets", "name": "Rusted Gauntlets", "rarity": "common", "w": 2, "h": 2, "sockets": [{"gem": null}, {"gem": null}], "links": []},
			"boots": {"uid": "boots-1", "baseId": "rusted_greaves", "name": "Rusted Greaves", "rarity": "magic", "w": 2, "h": 2},
			"belt": {"uid": "belt-1", "baseId": "rope_belt", "name": "Rope Belt", "rarity": "common", "w": 2, "h": 1},
			"amulet": {"uid": "amulet-1", "baseId": "tin_charm", "name": "Tin Charm", "rarity": "magic", "w": 1, "h": 1},
			"ring1": {"uid": "ring-worn", "baseId": "copper_ring", "name": "Copper Ring", "rarity": "magic", "w": 1, "h": 1},
			"ring2": {"uid": "ring-worn-2", "baseId": "iron_band", "name": "Iron Band", "rarity": "rare", "w": 1, "h": 1},
			"flask1": {"uid": "flask-worn", "baseId": "life_flask", "name": "Life Flask", "rarity": "common", "w": 1, "h": 1, "maxCharges": 30, "charges": 18},
			"flask2": {"uid": "flask-mana", "baseId": "mana_flask", "name": "Mana Flask", "rarity": "common", "w": 1, "h": 1, "maxCharges": 24, "charges": 24},
			"flask3": null, "flask4": null, "flask5": null,
		},
		"inventory": [
			{"item": {"uid": "gold-1", "baseId": "gold", "name": "Gold", "qty": 18, "w": 1, "h": 1, "rarity": "common"}, "x": 0, "y": 0},
			{"item": {"uid": "gem-1", "type": "gem", "gemId": "heavy_cleave", "gemKind": "skill", "name": "Heavy Cleave", "rarity": "common", "w": 1, "h": 1, "color": "#d23a3a"}, "x": 1, "y": 0},
			{"item": {"uid": "gem-2", "type": "gem", "gemId": "added_fire", "gemKind": "support", "name": "Added Fire", "rarity": "common", "w": 1, "h": 1, "color": "#3caf5a"}, "x": 2, "y": 0},
			{"item": {"uid": "ring-1", "baseId": "copper_ring", "name": "Copper Ring", "rarity": "magic", "w": 1, "h": 1}, "x": 3, "y": 0},
			{"item": {"uid": "flask-1", "baseId": "life_flask", "name": "Life Flask", "rarity": "common", "w": 1, "h": 1, "maxCharges": 30, "qty": 1}, "x": 4, "y": 0},
			{"item": {"uid": "sword-bag", "baseId": "shadowfang", "name": "Shadowfang", "rarity": "unique", "w": 1, "h": 3, "visual": {"icon": "uniques/shadowfang.png"}, "sockets": [{"gem": {"uid": "g4", "type": "gem", "gemKind": "skill", "name": "Cleave", "color": "#d23a3a"}}, {"gem": null}], "links": [[0, 1]]}, "x": 5, "y": 0},
			{"item": {"uid": "bow-1", "baseId": "hunters_bow", "name": "Hunter's Bow", "rarity": "magic", "w": 2, "h": 3, "sockets": [{"gem": null}, {"gem": null}, {"gem": {"uid": "g5", "type": "gem", "gemKind": "support", "name": "Pierce", "color": "#3c78e6"}}], "links": [[0, 1, 2]]}, "x": 7, "y": 0},
			{"item": {"uid": "staff-1", "baseId": "ash_staff", "name": "Ash Staff", "rarity": "rare", "w": 1, "h": 3, "sockets": [{"gem": null}, {"gem": null}], "links": [[0, 1]]}, "x": 9, "y": 0},
			{"item": {"uid": "helm-1", "baseId": "iron_helm", "name": "Iron Helm", "rarity": "common", "w": 2, "h": 2}, "x": 10, "y": 0},
			{"item": {"uid": "body-bag", "baseId": "iron_cuirass", "name": "Iron Cuirass", "rarity": "magic", "w": 2, "h": 3, "sockets": [{"gem": null}, {"gem": null}, {"gem": null}], "links": [[1, 2]]}, "x": 0, "y": 2},
		],
	}
