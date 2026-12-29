extends Control

var _list: ItemList
var _status: Label
var _play_hint: Label
var _name: LineEdit
var _blurb: Label
var _preview: Node3D
var _title: Label
var _play: Button
var _delete: Button
var _stage: SubViewportContainer
var _form: PanelContainer
var _classes: HBoxContainer
var _class_id := "knight"
var _selected := -1
var _delete_armed := false
var _leaving := false
var _models := GrimModels.new()
var _retry_btn: Button


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	GameData.apply_theme(self)
	AudioManager.play_menu()
	var bg := ColorRect.new()
	bg.color = Color("#120e0c")
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)

	_title = Label.new()
	_title.text = "The book"
	_title.position = Vector2(36, 24)
	_title.modulate = Color("#e4c56a")
	GameData.apply_font(_title, 32)
	add_child(_title)

	_list = ItemList.new()
	_list.position = Vector2(36, 80)
	_list.custom_minimum_size = Vector2(420, 420)
	_list.size = Vector2(420, 420)
	GameData.apply_font(_list, 14)
	_list.add_theme_color_override("font_color", Color("#f3e6c8"))
	_list.item_selected.connect(_on_picked)
	add_child(_list)

	_play = Button.new()
	_play.text = "Play"
	_play.position = Vector2(36, 516)
	GameData.style_button(_play, true)
	_play.pressed.connect(_play_pressed)
	add_child(_play)
	_delete = Button.new()
	_delete.text = "Delete"
	_delete.position = Vector2(140, 516)
	_delete.name = "Delete"
	GameData.style_button(_delete)
	_delete.pressed.connect(_delete_pressed)
	add_child(_delete)
	_play_hint = Label.new()
	_play_hint.position = Vector2(248, 522)
	_play_hint.custom_minimum_size = Vector2(220, 24)
	_play_hint.modulate = Color("#f0d0c4")
	_play_hint.autowrap_mode = TextServer.AUTOWRAP_OFF
	_play_hint.clip_text = false
	_play_hint.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	GameData.apply_font(_play_hint, 14)
	_play_hint.visible = false
	add_child(_play_hint)

	_stage = SubViewportContainer.new()
	_stage.position = Vector2(500, 70)
	_stage.custom_minimum_size = Vector2(520, 460)
	_stage.stretch = true
	add_child(_stage)
	var stage := _stage
	var vp := SubViewport.new()
	vp.size = Vector2i(520, 460)
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	stage.add_child(vp)
	var world := Node3D.new()
	vp.add_child(world)
	var env := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("#1b221c")
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#c4b49a")
	environment.ambient_light_energy = 0.6
	environment.fog_enabled = true
	environment.fog_density = 0.02
	environment.fog_light_color = Color("#1b221c")
	env.environment = environment
	world.add_child(env)
	var sun := DirectionalLight3D.new()
	sun.light_color = Color("#ffe0b8")
	sun.light_energy = 1.3
	sun.rotation_degrees = Vector3(-38, 40, 0)
	world.add_child(sun)
	var rim := DirectionalLight3D.new()
	rim.light_color = Color("#8eb4d8")
	rim.light_energy = 0.45
	rim.rotation_degrees = Vector3(-20, 200, 0)
	world.add_child(rim)
	var cam := Camera3D.new()
	cam.position = Vector3(48, 30, 62)
	cam.fov = 32
	cam.current = true
	world.add_child(cam)
	cam.look_at(Vector3(0, 16, 0), Vector3.UP)
	var floor := MeshInstance3D.new()
	var disc := CylinderMesh.new()
	disc.top_radius = 22
	disc.bottom_radius = 22
	disc.height = 2
	floor.mesh = disc
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#3a342c")
	mat.roughness = 0.9
	floor.material_override = mat
	floor.position.y = -1
	world.add_child(floor)
	_preview = Node3D.new()
	world.add_child(_preview)

	_form = PanelContainer.new()
	_form.position = Vector2(1040, 70)
	_form.custom_minimum_size = Vector2(420, 520)
	_form.add_theme_stylebox_override("panel", _form_panel())
	_form.clip_contents = false
	add_child(_form)
	var form := _form
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 8)
	form.add_child(box)
	var create_title := Label.new()
	create_title.text = "A new life"
	create_title.modulate = Color("#e4c56a")
	GameData.apply_font(create_title, 22)
	box.add_child(create_title)
	_name = LineEdit.new()
	_name.placeholder_text = "Name, 3 to 16 letters or numbers"
	_name.max_length = 16
	GameData.style_line(_name)
	box.add_child(_name)
	_classes = HBoxContainer.new()
	_classes.add_theme_constant_override("separation", 4)
	_classes.alignment = BoxContainer.ALIGNMENT_CENTER
	box.add_child(_classes)
	for class_id in GameData.class_ids():
		var btn := Button.new()
		btn.text = _class_name(class_id)
		btn.name = class_id
		btn.clip_text = false
		btn.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		_style_class_button(btn, class_id == _class_id)
		_bind_class(btn, class_id)
		_classes.add_child(btn)
	_blurb = Label.new()
	_blurb.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_blurb.custom_minimum_size = Vector2(380, 160)
	_blurb.modulate = Color("#f3e6c8")
	GameData.apply_font(_blurb, 15)
	box.add_child(_blurb)
	var create := Button.new()
	create.text = "Write this name"
	GameData.style_button(create, true)
	create.pressed.connect(_create)
	box.add_child(create)
	_status = Label.new()
	_status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_status.modulate = Color("#f0d0c4")
	GameData.apply_font(_status, 14)
	box.add_child(_status)

	Network.message_received.connect(_on_message)
	Network.connection_changed.connect(_on_connection)
	_refresh()
	_show_class(_class_id)
	_layout()
	get_viewport().size_changed.connect(_layout)


func _process(dt: float) -> void:
	if _preview:
		_preview.rotate_y(dt * 0.35)


func _exit_tree() -> void:
	if Network.message_received.is_connected(_on_message):
		Network.message_received.disconnect(_on_message)
	if Network.connection_changed.is_connected(_on_connection):
		Network.connection_changed.disconnect(_on_connection)
	if get_viewport().size_changed.is_connected(_layout):
		get_viewport().size_changed.disconnect(_layout)


func _layout() -> void:
	var view := size
	if view.x < 64.0 or view.y < 64.0:
		view = get_viewport().get_visible_rect().size
	var compact := view.x < 1320.0
	var margin := 20.0 if compact else 24.0
	var gap := 12.0 if compact else 16.0
	var list_w := clampf(view.x * 0.30, 320.0, 480.0)
	var form_w := clampf(view.x * 0.36, 400.0, 480.0)
	var used := margin * 2.0 + list_w + form_w + gap * 2.0
	if used + 200.0 > view.x:
		var overflow := used + 200.0 - view.x
		list_w = maxf(280.0, list_w - overflow * 0.45)
		form_w = maxf(360.0, form_w - overflow * 0.55)
	var stage_w := maxf(180.0, view.x - margin * 2.0 - list_w - form_w - gap * 2.0)
	var top := 72.0
	var hint_below := _hint_needs_second_row(list_w, view.x)
	var bottom_reserve := 228.0 if hint_below else 196.0
	var list_h := maxf(220.0, view.y - bottom_reserve)
	if _title:
		_title.position = Vector2(margin, 20)
	if _list:
		_list.position = Vector2(margin, top)
		_list.size = Vector2(list_w, list_h)
		_list.custom_minimum_size = _list.size
	if _play:
		_play.position = Vector2(margin, top + list_h + 12.0)
	if _delete:
		_delete.position = Vector2(margin + 104.0, top + list_h + 12.0)
	_place_play_hint(margin, top, list_w, list_h, hint_below)
	if _stage:
		_stage.position = Vector2(margin + list_w + gap, top)
		_stage.size = Vector2(stage_w, list_h)
		_stage.custom_minimum_size = _stage.size
	if _form:
		_form.position = Vector2(view.x - form_w - margin, top)
		_form.size = Vector2(form_w, minf(520.0, view.y - top - 24.0))
		_form.custom_minimum_size = Vector2(form_w, 360.0)
	if _blurb:
		_blurb.custom_minimum_size = Vector2(maxf(200.0, form_w - 28.0), 120.0)
	_fit_class_row(form_w)


func _form_panel() -> StyleBox:
	var box := GameData.panel_box()
	if box is StyleBoxTexture:
		var copy := (box as StyleBoxTexture).duplicate() as StyleBoxTexture
		copy.content_margin_left = 12
		copy.content_margin_right = 12
		copy.content_margin_top = 16
		copy.content_margin_bottom = 14
		return copy
	if box is StyleBoxFlat:
		var flat := (box as StyleBoxFlat).duplicate() as StyleBoxFlat
		flat.content_margin_left = 12
		flat.content_margin_right = 12
		return flat
	return box


func _style_class_button(button: Button, primary: bool = false) -> void:
	GameData.style_button(button, primary)
	GameData.apply_font(button, 13)
	button.clip_text = false
	for state in ["normal", "hover", "pressed", "focus", "disabled"]:
		var box := button.get_theme_stylebox(state)
		if box is StyleBoxFlat:
			var copy := (box as StyleBoxFlat).duplicate() as StyleBoxFlat
			copy.content_margin_left = 5
			copy.content_margin_right = 5
			copy.content_margin_top = 5
			copy.content_margin_bottom = 5
			button.add_theme_stylebox_override(state, copy)


func _fit_class_row(form_w: float) -> void:
	if _classes == null:
		return
	var inner := maxf(240.0, form_w - 28.0)
	var font_size := 13
	var separation := 4
	_apply_class_metrics(font_size, separation)
	var needed := _class_row_width(font_size, separation)
	if needed > inner:
		font_size = 12
		separation = 3
		_apply_class_metrics(font_size, separation)
		needed = _class_row_width(font_size, separation)
	if needed > inner:
		font_size = 11
		separation = 2
		_apply_class_metrics(font_size, separation)


func _apply_class_metrics(font_size: int, separation: int) -> void:
	_classes.add_theme_constant_override("separation", separation)
	for child in _classes.get_children():
		if child is Button:
			var btn := child as Button
			GameData.apply_font(btn, font_size)
			btn.clip_text = false


func _class_row_width(font_size: int, separation: int) -> float:
	var total := 0.0
	var count := 0
	for child in _classes.get_children():
		if child is Button:
			var btn := child as Button
			var text_w := 72.0
			if GameData.font:
				text_w = GameData.font.get_string_size(btn.text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
			total += text_w + 16.0
			count += 1
	if count > 1:
		total += float(separation * (count - 1))
	return total


func _hint_copy() -> String:
	if _play_hint and _play_hint.text != "":
		return _play_hint.text
	return "Choose a name in the book first."


func _hint_width() -> float:
	if GameData.font:
		return GameData.font.get_string_size(_hint_copy(), HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x
	return 248.0


func _hint_needs_second_row(list_w: float, view_w: float) -> bool:
	if view_w < 1265.0:
		return true
	return list_w - 208.0 < _hint_width() + 10.0


func _place_play_hint(margin: float, top: float, list_w: float, list_h: float, hint_below: bool) -> void:
	if _play_hint == null:
		return
	_play_hint.clip_text = false
	if hint_below:
		_play_hint.autowrap_mode = TextServer.AUTOWRAP_OFF if _hint_width() <= list_w else TextServer.AUTOWRAP_WORD_SMART
		_play_hint.position = Vector2(margin, top + list_h + 50.0)
		_play_hint.size = Vector2(list_w, 28.0 if _play_hint.autowrap_mode == TextServer.AUTOWRAP_OFF else 40.0)
	else:
		_play_hint.autowrap_mode = TextServer.AUTOWRAP_OFF
		_play_hint.position = Vector2(margin + 208.0, top + list_h + 18.0)
		_play_hint.size = Vector2(maxf(180.0, list_w - 208.0), 28.0)
	_play_hint.custom_minimum_size = _play_hint.size


func _bind_class(button: Button, class_id: String) -> void:
	button.pressed.connect(func(): _show_class(class_id))


func _refresh() -> void:
	_list.clear()
	var rows: Array = Network.roster.get("characters", [])
	for row in rows:
		if typeof(row) != TYPE_DICTIONARY:
			continue
		_list.add_item("%s  ·  %s  ·  LEVEL %d  ·  %s" % [
			row.get("name", ""),
			row.get("className", "Unchosen"),
			int(row.get("level", 1)),
			row.get("zoneName", ""),
		])
	var cap := int(Network.roster.get("cap", 6))
	_status.text = "%d of %d names in the book." % [rows.size(), cap]
	if _list.item_count > 0:
		var pick := _selected if _selected >= 0 and _selected < _list.item_count else 0
		_list.select(pick)
		_on_picked(pick)
	else:
		_selected = -1


func _on_picked(index: int) -> void:
	_selected = index
	_delete_armed = false
	if _play_hint:
		_play_hint.visible = false
		_play_hint.text = ""
	var rows: Array = Network.roster.get("characters", [])
	if index >= 0 and index < rows.size() and typeof(rows[index]) == TYPE_DICTIONARY:
		_show_class(str(rows[index].get("classId", "knight")))


func _show_class(class_id: String) -> void:
	if class_id == "":
		class_id = "knight"
	_class_id = class_id
	for child in get_children():
		pass
	var form := _find_buttons()
	for btn in form:
		_style_class_button(btn, str(btn.name) == class_id)
	if _form:
		_fit_class_row(_form.size.x)
	_blurb.text = _class_text(class_id)
	for child in _preview.get_children():
		_preview.remove_child(child)
		GrimModels.release_visual(child)
	var look := GameData.class_look(class_id)
	var model := _models.spawn_look(look)
	GrimWeapons.apply_style(model, str(look.get("weapon_style", GrimWeapons.class_style(class_id))))
	_preview.add_child(model)
	GrimActor.play_idle(GrimActor.find_anim(model), str(look.get("weapon_style", "sword")))


func _find_buttons() -> Array:
	var found: Array = []
	_walk_buttons(self, found)
	return found


func _walk_buttons(node: Node, found: Array) -> void:
	if node is Button and GameData.class_ids().has(str(node.name)):
		found.append(node)
	for child in node.get_children():
		_walk_buttons(child, found)


func _class_name(class_id: String) -> String:
	for row in Network.roster.get("classes", []):
		if typeof(row) == TYPE_DICTIONARY and str(row.get("id", "")) == class_id:
			return str(row.get("name", class_id))
	match class_id:
		"knight":
			return "Warrior"
		"necromancer":
			return "Necromancer"
		_:
			return class_id.capitalize()


func _class_text(class_id: String) -> String:
	for row in Network.roster.get("classes", []):
		if typeof(row) != TYPE_DICTIONARY or str(row.get("id", "")) != class_id:
			continue
		var weapon := str(row.get("starterWeaponName", ""))
		var body := str(row.get("description", row.get("playStyle", "")))
		if weapon != "":
			return "%s\n\nYou begin with %s." % [body, weapon]
		return body
	return "This is one of the five roads out of Grimhaven."


func _play_pressed() -> void:
	var rows: Array = Network.roster.get("characters", [])
	if _selected < 0 or _selected >= rows.size():
		if _play_hint:
			_play_hint.text = "Choose a name in the book first."
			_play_hint.visible = true
		return
	if _play_hint:
		_play_hint.visible = false
		_play_hint.text = ""
	var row: Dictionary = rows[_selected]
	Network.remember_character(int(row.get("id", 0)))
	Network.send_msg({"type": "play", "characterId": int(row.get("id", 0))})
	_status.text = "Walking into the world..."


func _create() -> void:
	var name := _name.text.strip_edges()
	if not _valid_name(name):
		_status.text = "A character name is 3 to 16 letters or numbers, with no spaces."
		return
	Network.send_msg({"type": "create", "name": name, "classId": _class_id})
	_status.text = "Writing the name..."


func _delete_pressed() -> void:
	var rows: Array = Network.roster.get("characters", [])
	if _selected < 0 or _selected >= rows.size():
		_status.text = "Choose the name you want to erase."
		return
	if not _delete_armed:
		_delete_armed = true
		_status.text = "Click Delete again to erase %s." % rows[_selected].get("name", "that name")
		return
	_delete_armed = false
	Network.send_msg({"type": "delete", "characterId": int(rows[_selected].get("id", 0))})


func _valid_name(name: String) -> bool:
	if name.length() < 3 or name.length() > 16:
		return false
	for i in name.length():
		var ch := name.substr(i, 1)
		var ok := (ch >= "a" and ch <= "z") or (ch >= "A" and ch <= "Z") or (ch >= "0" and ch <= "9")
		if not ok:
			return false
	return true


func _on_message(msg: Dictionary) -> void:
	var kind := str(msg.get("type", ""))
	if kind == "roster":
		_selected = -1
		_delete_armed = false
		_refresh()
		_status.text = ""
		if _retry_btn:
			_retry_btn.visible = false
		if _play_hint:
			_play_hint.visible = false
	elif kind == "welcome":
		_go("res://scenes/world.tscn")
	elif kind == "auth":
		_status.text = str(msg.get("error", "The book refused that."))
	elif kind == "full":
		_status.text = "The town is full. Wait, then press Play again."


func _ensure_retry() -> void:
	if _retry_btn != null:
		return
	_retry_btn = Button.new()
	_retry_btn.name = "WakeRetry"
	_retry_btn.text = "Retry"
	_retry_btn.visible = false
	GameData.style_button(_retry_btn, true)
	_retry_btn.pressed.connect(func(): Network.retry_now())
	add_child(_retry_btn)


func _on_connection(state: String, detail: String) -> void:
	_ensure_retry()
	if state == "reconnecting":
		_status.text = detail if detail != "" else Network.WAKE_COPY
		_retry_btn.visible = true
		_retry_btn.position = Vector2(36, 560)
	elif state == "retry":
		_status.text = detail if detail != "" else Network.RETRY_COPY
		_retry_btn.visible = true
		_retry_btn.position = Vector2(36, 560)
	elif state == "open" or state == "connecting":
		_retry_btn.visible = false
	elif state == "closed" or state == "error":
		Network.last_error = detail if detail != "" else "The connection closed."
		_go("res://scenes/login.tscn")


func _go(path: String) -> void:
	if _leaving:
		return
	_leaving = true
	get_tree().call_deferred("change_scene_to_file", path)
