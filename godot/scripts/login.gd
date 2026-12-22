extends Control

# Dragon-brass account card from PR #38. The frame keeps a 768×870 aspect,
# and the controls sit inside the brass with 19% / 15.5% / 13.5% padding.

var _status: Label
var _server: LineEdit
var _user: LineEdit
var _password: LineEdit
var _submit_btn: Button
var _tab_login: Button
var _tab_register: Button
var _frame: Control
var _panel: MarginContainer
var _mode := "login"
var _busy := false
var _leaving := false
var _updater: GrimUpdater
var _update_status: Label
var _update_retry: Button
var _retry_btn: Button


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	GameData.apply_theme(self)
	AudioManager.play_menu()
	var backdrop := ColorRect.new()
	backdrop.color = Color("#06070c")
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
		tex.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(tex)
		var shade := ColorRect.new()
		shade.color = Color(0.02, 0.03, 0.05, 0.42)
		shade.set_anchors_preset(Control.PRESET_FULL_RECT)
		shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(shade)

	_frame = Control.new()
	_frame.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(_frame)
	var frame_path := "res://assets/textures/login-frame.png"
	if ResourceLoader.exists(frame_path):
		var frame_art := TextureRect.new()
		frame_art.name = "FrameArt"
		frame_art.set_anchors_preset(Control.PRESET_FULL_RECT)
		frame_art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		frame_art.stretch_mode = TextureRect.STRETCH_SCALE
		frame_art.texture = load(frame_path)
		frame_art.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_frame.add_child(frame_art)

	_panel = MarginContainer.new()
	_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	_frame.add_child(_panel)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 6)
	_panel.add_child(box)

	var kicker := Label.new()
	kicker.text = "A SMALL MULTIPLAYER WORLD"
	kicker.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	kicker.modulate = Color("#e4c48a")
	GameData.apply_font(kicker, 12)
	box.add_child(kicker)
	var title := Label.new()
	title.text = "GRIMHAVEN"
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.modulate = Color("#f2dba4")
	GameData.apply_font(title, 36)
	box.add_child(title)
	var lede := Label.new()
	lede.text = "The gate remembers the account. After you enter, choose which life walks through."
	lede.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lede.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	lede.modulate = Color("#eadcc8")
	GameData.apply_font(lede, 14)
	box.add_child(lede)

	var tabs := HBoxContainer.new()
	tabs.add_theme_constant_override("separation", 4)
	box.add_child(tabs)
	_tab_login = Button.new()
	_tab_login.text = "SIGN IN"
	_tab_login.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_tab_login.pressed.connect(func(): _set_mode("login"))
	tabs.add_child(_tab_login)
	_tab_register = Button.new()
	_tab_register.text = "CREATE ACCOUNT"
	_tab_register.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_tab_register.pressed.connect(func(): _set_mode("register"))
	tabs.add_child(_tab_register)

	box.add_child(_caption("Server"))
	_server = LineEdit.new()
	_server.text = Network.http_base
	_server.placeholder_text = "https://grimhaven.noconfig.online"
	_style_well(_server)
	box.add_child(_server)

	box.add_child(_caption("Account name"))
	_user = LineEdit.new()
	_user.text = str(GameData.get_setting("session", "username", ""))
	_user.placeholder_text = "3 to 16 letters, numbers, or _"
	_user.max_length = 16
	_style_well(_user)
	box.add_child(_user)

	box.add_child(_caption("Password"))
	_password = LineEdit.new()
	_password.secret = true
	_password.placeholder_text = "At least 4 characters"
	_password.max_length = 72
	_style_well(_password)
	box.add_child(_password)

	_status = Label.new()
	_status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_status.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_status.modulate = Color("#ffe4dc")
	GameData.apply_font(_status, 13)
	_status.text = Network.last_error
	box.add_child(_status)

	_submit_btn = Button.new()
	_submit_btn.text = "SIGN IN"
	_style_brass(_submit_btn)
	_submit_btn.pressed.connect(func(): _submit(_mode))
	box.add_child(_submit_btn)

	var fine := Label.new()
	fine.text = "An account holds up to six characters. Each one keeps a level, a class, a tree, and a pack."
	fine.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	fine.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	fine.modulate = Color("#e7d5be")
	GameData.apply_font(fine, 12)
	box.add_child(fine)

	Network.message_received.connect(_on_message)
	Network.connection_changed.connect(_on_connection)
	_password.text_submitted.connect(func(_t): _submit(_mode))
	_set_mode("login")
	_layout()
	get_viewport().size_changed.connect(_layout)
	_add_build_label()
	_updater = GrimUpdater.new()
	_updater.name = "Updater"
	add_child(_updater)
	_updater.attach_login(self)


func _exit_tree() -> void:
	if Network.message_received.is_connected(_on_message):
		Network.message_received.disconnect(_on_message)
	if Network.connection_changed.is_connected(_on_connection):
		Network.connection_changed.disconnect(_on_connection)
	if get_viewport().size_changed.is_connected(_layout):
		get_viewport().size_changed.disconnect(_layout)


func _add_build_label() -> void:
	var row := HBoxContainer.new()
	row.name = "BuildRow"
	row.mouse_filter = Control.MOUSE_FILTER_PASS
	row.z_index = 20
	row.add_theme_constant_override("separation", 10)
	row.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	row.offset_left = 16
	row.offset_top = -30
	row.offset_right = 620
	row.offset_bottom = -8
	add_child(row)

	var build := Label.new()
	build.name = "BuildLabel"
	build.text = GrimUpdater.build_caption()
	build.modulate = Color(0.89, 0.78, 0.58, 0.72)
	build.mouse_filter = Control.MOUSE_FILTER_IGNORE
	GameData.apply_font(build, 12)
	row.add_child(build)

	_update_status = Label.new()
	_update_status.name = "UpdateStatus"
	_update_status.text = ""
	_update_status.modulate = Color(0.89, 0.78, 0.58, 0.62)
	_update_status.mouse_filter = Control.MOUSE_FILTER_IGNORE
	GameData.apply_font(_update_status, 12)
	row.add_child(_update_status)

	_update_retry = Button.new()
	_update_retry.name = "UpdateRetry"
	_update_retry.text = "Retry"
	_update_retry.visible = false
	_update_retry.focus_mode = Control.FOCUS_NONE
	_update_retry.flat = true
	_update_retry.modulate = Color(0.95, 0.84, 0.62, 0.9)
	GameData.apply_font(_update_retry, 12)
	_update_retry.pressed.connect(_on_update_retry)
	row.add_child(_update_retry)


func set_updater_status(text: String, can_retry: bool = false) -> void:
	if _update_status:
		_update_status.text = text
	if _update_retry:
		_update_retry.visible = can_retry


func _on_update_retry() -> void:
	if _updater:
		_updater.retry_check()


func _layout() -> void:
	var view := get_viewport().get_visible_rect().size
	var width := minf(760.0, view.x - 48.0)
	width = minf(width, (view.y - 36.0) * 768.0 / 870.0)
	if view.y < 640.0:
		width = minf(760.0, view.x - 24.0)
		width = minf(width, (view.y - 12.0) * 768.0 / 870.0)
	var height := width * 870.0 / 768.0
	_frame.size = Vector2(width, height)
	_frame.position = (view - _frame.size) * 0.5
	var top := 0.19
	var side := 0.155
	var bottom := 0.135
	if view.y < 640.0:
		top = 0.164
		bottom = 0.118
	elif view.y < 740.0:
		top = 0.168
		bottom = 0.122
	elif view.y < 820.0:
		top = 0.174
		bottom = 0.128
	_panel.add_theme_constant_override("margin_left", int(width * side))
	_panel.add_theme_constant_override("margin_right", int(width * side))
	_panel.add_theme_constant_override("margin_top", int(width * top))
	_panel.add_theme_constant_override("margin_bottom", int(width * bottom))


func _set_mode(mode: String) -> void:
	_mode = "register" if mode == "register" else "login"
	_style_tab(_tab_login, _mode == "login")
	_style_tab(_tab_register, _mode == "register")
	_submit_btn.text = "CREATE ACCOUNT" if _mode == "register" else "SIGN IN"


func _caption(text: String) -> Label:
	var label := Label.new()
	label.text = text.to_upper()
	label.modulate = Color("#ecd7b2")
	GameData.apply_font(label, 13)
	return label


func _style_well(line: LineEdit) -> void:
	var box := StyleBoxFlat.new()
	box.bg_color = Color("#0a0807")
	box.border_color = Color("#8a6a3c")
	box.set_border_width_all(1)
	box.content_margin_left = 12
	box.content_margin_right = 12
	box.content_margin_top = 8
	box.content_margin_bottom = 8
	line.add_theme_stylebox_override("normal", box)
	var focus := box.duplicate() as StyleBoxFlat
	focus.border_color = Color("#e8c27a")
	line.add_theme_stylebox_override("focus", focus)
	line.add_theme_color_override("font_color", Color("#f6ead8"))
	line.add_theme_color_override("font_placeholder_color", Color("#8d7d68"))
	GameData.apply_font(line, 15)


func _style_tab(button: Button, active: bool) -> void:
	var box := StyleBoxFlat.new()
	if active:
		box.bg_color = Color("#e2b65c")
		box.border_color = Color("#f6e4b0")
		button.add_theme_color_override("font_color", Color("#2c1c08"))
	else:
		box.bg_color = Color("#241e1a")
		box.border_color = Color("#3d342c")
		button.add_theme_color_override("font_color", Color("#d9c49a"))
	box.set_border_width_all(1)
	box.content_margin_left = 8
	box.content_margin_right = 8
	box.content_margin_top = 8
	box.content_margin_bottom = 8
	button.add_theme_stylebox_override("normal", box)
	button.add_theme_stylebox_override("hover", box)
	button.add_theme_stylebox_override("pressed", box)
	GameData.apply_font(button, 13)


func _style_brass(button: Button) -> void:
	var box := StyleBoxFlat.new()
	box.bg_color = Color("#c4622e")
	box.border_color = Color("#f0d2a4")
	box.set_border_width_all(1)
	box.content_margin_left = 12
	box.content_margin_right = 12
	box.content_margin_top = 10
	box.content_margin_bottom = 10
	button.add_theme_stylebox_override("normal", box)
	var hover := box.duplicate() as StyleBoxFlat
	hover.bg_color = Color("#d47034")
	button.add_theme_stylebox_override("hover", hover)
	button.add_theme_stylebox_override("pressed", box)
	button.add_theme_color_override("font_color", Color("#2a120c"))
	GameData.apply_font(button, 15)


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
	Network.remember_auth(kind, username, password)
	Network.connect_to(_server.text)
	Network.send_msg({"type": kind, "username": username, "password": password})
	_ensure_retry()


func _valid_account(username: String) -> bool:
	if username.length() < 3 or username.length() > 16:
		return false
	for i in username.length():
		var ch := username.substr(i, 1)
		var ok := (ch >= "a" and ch <= "z") or (ch >= "A" and ch <= "Z") or (ch >= "0" and ch <= "9") or ch == "_"
		if not ok:
			return false
	return true


func _ensure_retry() -> void:
	if _retry_btn != null:
		return
	_retry_btn = Button.new()
	_retry_btn.name = "WakeRetry"
	_retry_btn.text = "Retry"
	_retry_btn.visible = false
	_style_brass(_retry_btn)
	_retry_btn.pressed.connect(func(): Network.retry_now())
	if _status and _status.get_parent():
		_status.get_parent().add_child(_retry_btn)
		_status.get_parent().move_child(_retry_btn, _status.get_index() + 1)


func _on_connection(state: String, detail: String) -> void:
	_ensure_retry()
	if state == "connecting":
		_status.text = "Reaching the server..."
		if _retry_btn:
			_retry_btn.visible = false
	elif state == "reconnecting":
		_busy = true
		_status.text = detail if detail != "" else Network.WAKE_COPY
		if _retry_btn:
			_retry_btn.visible = true
	elif state == "retry":
		_busy = false
		_status.text = detail if detail != "" else Network.RETRY_COPY
		if _retry_btn:
			_retry_btn.visible = true
	elif state == "open":
		if _retry_btn:
			_retry_btn.visible = false
	elif state == "error" or state == "closed":
		_busy = false
		_status.text = detail if detail != "" else "The server did not answer. Check the address, then try again."
		if _retry_btn:
			_retry_btn.visible = detail != ""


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
