extends Control

var _status: Label
var _server: LineEdit
var _user: LineEdit
var _password: LineEdit
var _busy := false
var _leaving := false


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	GameData.apply_theme(self)
	AudioManager.play_menu()
	var backdrop := ColorRect.new()
	backdrop.color = Color("#140e0b")
	backdrop.set_anchors_preset(Control.PRESET_FULL_RECT)
	backdrop.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(backdrop)
	var art := "res://assets/textures/login-backdrop.jpg"
	if ResourceLoader.exists(art):
		var tex := TextureRect.new()
		tex.set_anchors_preset(Control.PRESET_FULL_RECT)
		tex.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tex.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		tex.texture = load(art)
		tex.modulate = Color(0.55, 0.48, 0.42, 1)
		tex.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(tex)
		var shade := ColorRect.new()
		shade.color = Color(0.05, 0.03, 0.02, 0.55)
		shade.set_anchors_preset(Control.PRESET_FULL_RECT)
		shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(shade)

	var frame_path := "res://assets/textures/login-frame.png"
	if ResourceLoader.exists(frame_path):
		var frame := TextureRect.new()
		frame.texture = load(frame_path)
		frame.set_anchors_preset(Control.PRESET_CENTER)
		frame.position = Vector2(-280, -318)
		frame.size = Vector2(560, 636)
		frame.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		frame.stretch_mode = TextureRect.STRETCH_SCALE
		frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(frame)
	var panel := PanelContainer.new()
	panel.set_anchors_preset(Control.PRESET_CENTER)
	panel.position = Vector2(-210, -230)
	panel.custom_minimum_size = Vector2(420, 500)
	var login_box := StyleBoxFlat.new()
	login_box.bg_color = Color(0.05, 0.035, 0.03, 0.28)
	login_box.content_margin_left = 28
	login_box.content_margin_right = 28
	login_box.content_margin_top = 36
	login_box.content_margin_bottom = 24
	panel.add_theme_stylebox_override("panel", login_box)
	add_child(panel)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 10)
	panel.add_child(box)

	var title := Label.new()
	title.text = "GRIMHAVEN"
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.modulate = Color("#e4c56a")
	GameData.apply_font(title, 36)
	box.add_child(title)
	var sub := Label.new()
	sub.text = "A dark medieval road. Write your name in the book."
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sub.modulate = Color("#c8b49a")
	GameData.apply_font(sub, 15)
	box.add_child(sub)

	box.add_child(_caption("Server"))
	_server = LineEdit.new()
	_server.text = Network.http_base
	_server.placeholder_text = "https://grimhaven.noconfig.online"
	GameData.style_line(_server)
	box.add_child(_server)
	var hint := Label.new()
	hint.text = "The live game is already filled in. For a server on this computer, use http://localhost:3000."
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hint.modulate = Color("#8d7d68")
	GameData.apply_font(hint, 13)
	box.add_child(hint)

	box.add_child(_caption("Account name"))
	_user = LineEdit.new()
	_user.text = str(GameData.get_setting("session", "username", ""))
	_user.placeholder_text = "3 to 16 letters, numbers, or _"
	_user.max_length = 16
	GameData.style_line(_user)
	box.add_child(_user)

	box.add_child(_caption("Password"))
	_password = LineEdit.new()
	_password.secret = true
	_password.placeholder_text = "At least 4 characters"
	_password.max_length = 72
	GameData.style_line(_password)
	box.add_child(_password)

	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	box.add_child(row)
	var enter := Button.new()
	enter.text = "Enter"
	GameData.style_button(enter, true)
	enter.pressed.connect(func(): _submit("login"))
	row.add_child(enter)
	var create := Button.new()
	create.text = "Create account"
	GameData.style_button(create)
	create.pressed.connect(func(): _submit("register"))
	row.add_child(create)

	_status = Label.new()
	_status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_status.modulate = Color("#f0d0c4")
	GameData.apply_font(_status, 14)
	_status.text = Network.last_error
	box.add_child(_status)

	Network.message_received.connect(_on_message)
	Network.connection_changed.connect(_on_connection)
	_password.text_submitted.connect(func(_t): _submit("login"))


func _exit_tree() -> void:
	if Network.message_received.is_connected(_on_message):
		Network.message_received.disconnect(_on_message)
	if Network.connection_changed.is_connected(_on_connection):
		Network.connection_changed.disconnect(_on_connection)


func _caption(text: String) -> Label:
	var label := Label.new()
	label.text = text
	label.modulate = Color("#e4c56a")
	GameData.apply_font(label, 14)
	return label


func _submit(kind: String) -> void:
	if _busy:
		return
	var username := _user.text.strip_edges()
	var password := _password.text
	if not _valid_account(username):
		_status.text = "The account name needs 3 to 16 letters, numbers, or underscores."
		return
	if password.length() < 4 or password.length() > 72:
		_status.text = "The password needs 4 to 72 characters."
		return
	_busy = true
	_status.text = "Opening the gate..."
	GameData.set_setting("session", "username", username)
	Network.connect_to(_server.text)
	Network.send_msg({"type": kind, "username": username, "password": password})


func _valid_account(username: String) -> bool:
	if username.length() < 3 or username.length() > 16:
		return false
	for i in username.length():
		var ch := username.substr(i, 1)
		var ok := (ch >= "a" and ch <= "z") or (ch >= "A" and ch <= "Z") or (ch >= "0" and ch <= "9") or ch == "_"
		if not ok:
			return false
	return true


func _on_connection(state: String, detail: String) -> void:
	if state == "connecting":
		_status.text = "Reaching the server..."
	elif state == "error" or state == "closed":
		_busy = false
		_status.text = detail if detail != "" else "The server did not answer. Check the address, then try again."


func _on_message(msg: Dictionary) -> void:
	var kind := str(msg.get("type", ""))
	if kind == "roster":
		_go("res://scenes/character_select.tscn")
	elif kind == "auth":
		_busy = false
		_status.text = str(msg.get("error", "That name or password was refused."))
	elif kind == "full":
		_busy = false
		_status.text = "The town is full."


func _go(path: String) -> void:
	if _leaving:
		return
	_leaving = true
	get_tree().call_deferred("change_scene_to_file", path)
