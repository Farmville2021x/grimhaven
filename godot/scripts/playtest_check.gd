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
		failed += _expect(hud.has_method("show_notice"), "HUD can show loot and socket notices")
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


func _expect(ok: bool, label: String) -> int:
	if ok:
		print("ok  ", label)
		return 0
	return _fail(label)


func _fail(label: String) -> int:
	push_error("not ok  %s" % label)
	return 1
