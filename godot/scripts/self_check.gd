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
	return failed


func _expect(ok: bool, label: String) -> int:
	if ok:
		print("ok  ", label)
		return 0
	push_error("not ok  %s" % label)
	return 1
