extends Node

# Headless drop-and-return check. Talks to a local server only.
# GRIM_URL, GRIM_USER, GRIM_PASS, and GRIM_HOLD_SEC come from the environment.

var _phase := "boot"
var _saw_reconnect := false
var _played := false
var _character_id := 0


func _ready() -> void:
	var url := OS.get_environment("GRIM_URL")
	if url == "":
		url = "http://127.0.0.1:3456"
	Network.connection_changed.connect(_on_connection)
	Network.message_received.connect(_on_message)
	Network.remember_auth("login", OS.get_environment("GRIM_USER"), OS.get_environment("GRIM_PASS"))
	Network.connect_to(url)
	Network.send_msg({
		"type": "login",
		"username": OS.get_environment("GRIM_USER"),
		"password": OS.get_environment("GRIM_PASS"),
	})
	print("GRIM_RECONNECT_BOOT")


func _on_connection(state: String, detail: String) -> void:
	print("GRIM_RECONNECT_STATE ", state, " ", detail)
	if state == "reconnecting":
		_saw_reconnect = true
		_phase = "reconnecting"
	elif state == "retry":
		print("GRIM_RECONNECT_RETRY")
		get_tree().quit(2)


func _on_message(msg: Dictionary) -> void:
	var kind := str(msg.get("type", ""))
	if kind == "roster" and not _played:
		var rows: Array = msg.get("characters", [])
		if rows.is_empty():
			Network.send_msg({"type": "create", "name": "Ada", "classId": "knight"})
			return
		_character_id = int(rows[0].get("id", 0))
		Network.remember_character(_character_id)
		Network.send_msg({"type": "play", "characterId": _character_id})
		_played = true
	elif kind == "welcome":
		if _saw_reconnect:
			print("GRIM_RECONNECT_RESUMED")
			get_tree().quit(0)
		else:
			print("GRIM_RECONNECT_READY")
			_phase = "ready"
	elif kind == "auth":
		print("GRIM_RECONNECT_AUTH ", msg.get("error", ""))
