extends CanvasLayer

signal cast_pressed(slot: int)
signal attack_pressed
signal flask_pressed(slot_name: String)
signal respawn_pressed
signal characters_pressed
signal chat_sent(text: String)

var _root: Control
var _life: GrimOrb
var _mana: GrimOrb
var _life_read: Label
var _mana_read: Label
var _life_tray: PanelContainer
var _mana_tray: PanelContainer
var _xp: ProgressBar
var _xp_fill: ColorRect
var _who: Label
var _zone: Label
var _safe: Label
var _gold: Label
var _log: Label
var _banner: Label
var _death: Control
var _death_text: Label
var _chat: LineEdit
var _volume: HSlider
var _skill_buttons: Array[Button] = []
var _flask_buttons: Array[Button] = []
var _attack: Button
var _lines: PackedStringArray = PackedStringArray()
var inventory: GrimInventoryPanel
var tree: GrimTreePanel
var vendor: GrimVendorPanel
var gems: GrimGemPanel
var _you: Dictionary = {}
var _fps: Label
var _fps_debug := false
var _fps_acc := 0.0


func _ready() -> void:
	layer = 10
	_root = Control.new()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_root)
	GameData.apply_theme(_root)

	_who = _label(_root, "Grimhaven", 22, Color("#f3e6c8"))
	_who.position = Vector2(24, 16)
	_zone = _label(_root, "", 16, Color("#e4c56a"))
	_zone.position = Vector2(24, 46)
	_safe = _label(_root, "", 15, Color("#9dca8a"))
	_safe.position = Vector2(24, 70)
	_gold = _label(_root, "", 15, Color("#f0d78a"))
	_gold.position = Vector2(24, 92)
	_fps = _label(_root, "", 13, Color(0.89, 0.84, 0.72, 0.72))
	_fps.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	_fps.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_fps.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_fps.position = Vector2(-168, 72)
	_fps.custom_minimum_size = Vector2(148, 18)
	set_process(true)

	var vol_label := _label(_root, "Music", 14, Color("#e4c56a"))
	vol_label.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	vol_label.position = Vector2(-220, 18)
	vol_label.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_volume = HSlider.new()
	_volume.min_value = 0
	_volume.max_value = 100
	_volume.step = 1
	_volume.value = AudioManager.volume * 100.0
	_volume.custom_minimum_size = Vector2(160, 24)
	_volume.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	_volume.position = Vector2(-190, 42)
	_volume.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_volume.value_changed.connect(func(v): AudioManager.set_volume(float(v) / 100.0))
	_root.add_child(_volume)

	_banner = _label(_root, "", 28, Color("#f0d78a"))
	_banner.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_banner.position = Vector2(-280, 28)
	_banner.custom_minimum_size = Vector2(560, 40)
	_banner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER

	_life_read = _label(_root, "Life", 14, Color("#f7f1e6"))
	_mana_read = _label(_root, "Mana", 14, Color("#f7f1e6"))
	_mana_read.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT

	_life = GrimOrb.new()
	_life.caption = "Life"
	_life.fill = Color("#a83228")
	_root.add_child(_life)
	_mana = GrimOrb.new()
	_mana.caption = "Mana"
	_mana.fill = Color("#2f5fb5")
	_root.add_child(_mana)

	_life_tray = _tray()
	_root.add_child(_life_tray)
	var life_box := VBoxContainer.new()
	life_box.add_theme_constant_override("separation", 4)
	_life_tray.add_child(life_box)
	_xp = ProgressBar.new()
	_xp.min_value = 0
	_xp.max_value = 1
	_xp.value = 0
	_xp.show_percentage = false
	_xp.custom_minimum_size = Vector2(180, 6)
	_xp.modulate = Color("#e4c56a")
	life_box.add_child(_xp)
	var flask_row := HBoxContainer.new()
	flask_row.add_theme_constant_override("separation", 4)
	life_box.add_child(flask_row)
	for i in 5:
		var flask := Button.new()
		flask.text = str(i + 1)
		flask.custom_minimum_size = Vector2(42, 48)
		flask.visible = false
		flask.expand_icon = true
		_style_slot(flask)
		flask.focus_mode = Control.FOCUS_NONE
		_bind_flask(flask, "flask%d" % (i + 1))
		flask_row.add_child(flask)
		_flask_buttons.append(flask)

	_mana_tray = _tray()
	_root.add_child(_mana_tray)
	var mana_box := HBoxContainer.new()
	mana_box.add_theme_constant_override("separation", 4)
	_mana_tray.add_child(mana_box)
	_attack = Button.new()
	_attack.text = "RMB"
	_attack.custom_minimum_size = Vector2(52, 52)
	_attack.expand_icon = true
	_style_slot(_attack)
	_attack.focus_mode = Control.FOCUS_NONE
	_attack.pressed.connect(func(): attack_pressed.emit())
	mana_box.add_child(_attack)
	var hints := ["Q", "R", "T", "G", "5"]
	for i in 5:
		var btn := Button.new()
		btn.text = hints[i]
		btn.custom_minimum_size = Vector2(48, 52)
		_style_slot(btn)
		btn.focus_mode = Control.FOCUS_NONE
		_bind_skill(btn, i)
		mana_box.add_child(btn)
		_skill_buttons.append(btn)
	var tools := HBoxContainer.new()
	tools.add_theme_constant_override("separation", 4)
	mana_box.add_child(tools)
	_tool(tools, "I", toggle_inventory)
	_tool(tools, "P", toggle_tree)
	_tool(tools, "Gems", toggle_gems)
	_tool(tools, "☰", func(): characters_pressed.emit())

	_log = _label(_root, "", 14, Color("#f3e6c8"))
	_log.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_chat = LineEdit.new()
	_chat.placeholder_text = "Press Enter to speak"
	GameData.style_line(_chat)
	_chat.text_submitted.connect(_on_chat)
	_root.add_child(_chat)

	_death = PanelContainer.new()
	_death.set_anchors_preset(Control.PRESET_CENTER)
	_death.position = Vector2(-180, -80)
	_death.custom_minimum_size = Vector2(360, 160)
	_death.add_theme_stylebox_override("panel", GameData.panel_box())
	_death.visible = false
	_root.add_child(_death)
	var death_box := VBoxContainer.new()
	death_box.alignment = BoxContainer.ALIGNMENT_CENTER
	_death.add_child(death_box)
	var fallen := _label(death_box, "You fell.", 28, Color("#f0d0c4"))
	fallen.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_death_text = _label(death_box, "", 16, Color("#e4c56a"))
	_death_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var wake := Button.new()
	wake.text = "Wake"
	GameData.style_button(wake, true)
	wake.pressed.connect(func(): respawn_pressed.emit())
	death_box.add_child(wake)

	inventory = GrimInventoryPanel.new()
	_root.add_child(inventory)

	tree = GrimTreePanel.new()
	_root.add_child(tree)
	if typeof(Network.passives) == TYPE_DICTIONARY and not Network.passives.is_empty():
		tree.load_tree(Network.passives)
	elif not GameData.passives.is_empty():
		tree.load_tree(GameData.passives)

	vendor = GrimVendorPanel.new()
	vendor.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_root.add_child(vendor)

	gems = GrimGemPanel.new()
	gems.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_root.add_child(gems)

	_layout_hud()
	get_viewport().size_changed.connect(_layout_hud)


func toggle_fps_debug() -> void:
	_fps_debug = not _fps_debug
	_paint_fps()


func _process(dt: float) -> void:
	_fps_acc += dt
	if _fps_acc < 0.25:
		return
	_fps_acc = 0.0
	_paint_fps()


func _paint_fps() -> void:
	if _fps == null:
		return
	var fps := int(round(Performance.get_monitor(Performance.TIME_FPS)))
	if _fps_debug:
		var draws := int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
		var objects := int(Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME))
		_fps.text = "FPS %d   draws %d   obj %d" % [fps, draws, objects]
	else:
		_fps.text = "FPS %d" % fps


func is_typing() -> bool:
	return _chat != null and _chat.has_focus()


func blocks_world() -> bool:
	return (inventory != null and inventory.visible) or (tree != null and tree.visible) or (vendor != null and vendor.visible) or (gems != null and gems.visible)


func close_panels() -> bool:
	var closed := false
	if tree and tree.visible:
		tree.hide_panel()
		closed = true
	if inventory and inventory.visible:
		inventory.hide_panel()
		closed = true
	if vendor and vendor.visible:
		vendor.hide_panel()
		closed = true
	if gems and gems.visible:
		gems.hide_panel()
		closed = true
	return closed


func toggle_inventory() -> void:
	if inventory.visible:
		inventory.hide_panel()
	else:
		inventory.show_panel(_you)


func toggle_tree() -> void:
	if tree.visible:
		tree.hide_panel()
	else:
		if tree.tree.node_count() == 0:
			if not Network.passives.is_empty():
				tree.load_tree(Network.passives)
			elif not GameData.passives.is_empty():
				tree.load_tree(GameData.passives)
		tree.show_panel(_you)


func toggle_gems() -> void:
	if gems.visible:
		gems.hide_panel()
	else:
		gems.show_panel(_you)


func open_vendor(you: Dictionary) -> void:
	vendor.show_vendor(you)


func show_dialogue(npc_name: String, lines) -> void:
	vendor.show_dialogue(npc_name, lines)


func focus_chat() -> void:
	if _chat:
		_chat.grab_focus()


func push_log(text: String) -> void:
	if text.strip_edges() == "":
		return
	_lines.append(text)
	while _lines.size() > 8:
		_lines.remove_at(0)
	_log.text = "\n".join(_lines)


func show_banner(text: String) -> void:
	_banner.text = text


func set_vitals(you: Dictionary, zone_name: String, safe: bool) -> void:
	_you = you
	var name := str(you.get("name", ""))
	var cls := str(you.get("className", ""))
	var level := int(you.get("level", 1))
	_who.text = "%s   ·   %s   ·   level %d" % [name, cls if cls != "" else "Unchosen", level]
	_zone.text = zone_name
	_safe.text = "The stone streets are safe." if safe else ""
	_gold.text = "%d gold" % GrimItems.gold_of(you)
	var hp := float(you.get("hp", 0))
	var max_hp := maxf(1.0, float(you.get("maxHp", 1)))
	_life.set_values(hp / max_hp, "%d" % int(maxf(0.0, hp)))
	_life_read.text = "Life %d/%d" % [int(maxf(0.0, hp)), int(max_hp)]
	var mana := float(you.get("mana", 0))
	var max_mana := maxf(1.0, float(you.get("maxMana", 1)))
	_mana.set_values(mana / max_mana if float(you.get("maxMana", 0)) > 0.0 else 0.0, "%d" % int(mana))
	_mana_read.text = "Mana %d/%d" % [int(mana), int(max_mana)]
	var xp := float(you.get("xp", 0))
	var xp_next := maxf(1.0, float(you.get("xpNext", 1)))
	_xp.value = clampf(xp / xp_next, 0.0, 1.0)
	_xp.tooltip_text = "Experience %d / %d" % [int(xp), int(xp_next)]
	_death.visible = bool(you.get("dead", false))
	if bool(you.get("dead", false)):
		var left := int(ceil(float(you.get("respawnIn", 0))))
		var wake := str(you.get("wake", "Grimhaven"))
		_death_text.text = "You wake in %s.  %s" % [wake, ("%ds" % left) if left > 0 else ""]
	_paint_skills(you.get("skillBar", []))
	_paint_flasks(you.get("flasks", []), you.get("equipment", {}))
	_paint_weapon(you)
	if inventory.visible:
		inventory.refresh(you)
	if tree.visible:
		tree.refresh(you)
	if vendor.visible and typeof(you.get("vendor")) == TYPE_DICTIONARY:
		vendor.refresh(you)
	if gems.visible:
		gems.refresh(you)


func _paint_weapon(you: Dictionary) -> void:
	var weapon = you.get("equipment", {}).get("mainHand")
	if typeof(weapon) != TYPE_DICTIONARY:
		_attack.icon = null
		_attack.text = "RMB"
		return
	var tex := GameData.item_icon(weapon)
	_attack.icon = tex
	_attack.text = "RMB" if tex == null else ""
	_attack.tooltip_text = GrimItems.tooltip_text(weapon)


func _paint_skills(bar) -> void:
	var hints := ["Q", "R", "T", "G", "5"]
	for i in _skill_buttons.size():
		var btn := _skill_buttons[i]
		var row: Dictionary = {}
		if typeof(bar) == TYPE_ARRAY and i < bar.size() and typeof(bar[i]) == TYPE_DICTIONARY:
			row = bar[i]
		var skill := str(row.get("name", ""))
		if skill == "":
			btn.text = hints[i]
			btn.modulate = Color(1, 1, 1, 0.65)
		else:
			var cd := int(row.get("cooldownRemainingMs", 0))
			btn.text = hints[i] if cd <= 50 else "%0.1f" % (float(cd) / 1000.0)
			btn.tooltip_text = skill
			btn.modulate = Color(1, 1, 1, 0.55) if not bool(row.get("usable", true)) else Color.WHITE


func _paint_flasks(flasks, equipment) -> void:
	for i in _flask_buttons.size():
		var btn := _flask_buttons[i]
		if typeof(flasks) != TYPE_ARRAY or i >= flasks.size() or typeof(flasks[i]) != TYPE_DICTIONARY:
			btn.visible = false
			continue
		var row: Dictionary = flasks[i]
		var name := str(row.get("name", ""))
		btn.visible = name != ""
		var worn = equipment.get("flask%d" % (i + 1)) if typeof(equipment) == TYPE_DICTIONARY else null
		var tex: Texture2D = GameData.item_icon(worn) if typeof(worn) == TYPE_DICTIONARY else null
		btn.icon = tex
		btn.text = "" if tex else (name if name.length() <= 10 else "F%d" % (i + 1))
		btn.tooltip_text = "%s  %s/%s" % [name, str(row.get("charges", "")), str(row.get("maxCharges", ""))]
		if typeof(worn) == TYPE_DICTIONARY:
			btn.tooltip_text = GrimItems.tooltip_text(worn)


func _bind_flask(button: Button, slot_name: String) -> void:
	button.pressed.connect(func(): flask_pressed.emit(slot_name))


func _bind_skill(button: Button, slot: int) -> void:
	button.pressed.connect(func(): cast_pressed.emit(slot))


func _on_chat(text: String) -> void:
	_chat.clear()
	_chat.release_focus()
	var clean := text.strip_edges()
	if clean != "":
		chat_sent.emit(clean)


func _layout_hud() -> void:
	if _root == null:
		return
	var view := get_viewport().get_visible_rect().size
	var glass := clampf(view.y * 0.124, 88.0, 136.0)
	var dock := clampf(view.y * 0.08, 58.0, 84.0)
	if view.x <= 1100.0:
		glass = clampf(view.y * 0.114, 74.0, 92.0)
		dock = clampf(view.y * 0.074, 52.0, 70.0)
	var dragon := glass / 0.45
	var pad := dragon * 0.34
	_life.size = Vector2(dragon, dragon)
	_mana.size = Vector2(dragon, dragon)
	_life.position = Vector2(pad * 0.35, view.y - dragon - pad * 0.2)
	_mana.position = Vector2(view.x - dragon - pad * 0.35, view.y - dragon - pad * 0.2)
	var tray_h := dock + (28.0 if view.x <= 1100.0 else 44.0)
	var tray_w := 280.0 if view.x > 1100.0 else 230.0
	_life_tray.size = Vector2(tray_w, tray_h)
	_life_tray.position = Vector2(_life.position.x + dragon * 0.72, view.y - tray_h - 18.0)
	_mana_tray.size = Vector2(tray_w + 70.0, tray_h)
	_mana_tray.position = Vector2(_mana.position.x - _mana_tray.size.x + dragon * 0.28, view.y - tray_h - 18.0)
	_life_read.position = Vector2(_life_tray.position.x + 12.0, _life_tray.position.y - 22.0)
	_mana_read.position = Vector2(_mana_tray.position.x + _mana_tray.size.x - 140.0, _mana_tray.position.y - 22.0)
	_mana_read.custom_minimum_size = Vector2(128, 20)
	_log.position = Vector2(24, view.y - dragon - 92.0)
	_log.custom_minimum_size = Vector2(minf(460.0, view.x * 0.36), 70)
	_chat.position = Vector2(24, view.y - dragon - 28.0)
	_chat.custom_minimum_size = Vector2(minf(420.0, view.x * 0.34), 32)
	if inventory:
		inventory.fit_to_view(view, _mana.position.y)
	if vendor:
		vendor.fit_to_view(view, _mana.position.y)
	if gems:
		gems.fit_to_view(view, _mana.position.y)


func _tray() -> PanelContainer:
	var tray := PanelContainer.new()
	tray.mouse_filter = Control.MOUSE_FILTER_STOP
	tray.add_theme_stylebox_override("panel", GrimhavenTheme.framed_panel("tray"))
	return tray


func _style_slot(button: Button) -> void:
	var box := StyleBoxFlat.new()
	box.bg_color = Color("#120e0b")
	box.border_color = Color("#b8924e")
	box.border_width_top = 1
	box.border_width_left = 1
	box.border_width_bottom = 1
	box.border_width_right = 1
	box.content_margin_left = 4
	box.content_margin_right = 4
	box.content_margin_top = 4
	box.content_margin_bottom = 4
	button.add_theme_stylebox_override("normal", box)
	var hover := box.duplicate() as StyleBoxFlat
	hover.border_color = Color("#f0d090")
	button.add_theme_stylebox_override("hover", hover)
	button.add_theme_stylebox_override("pressed", box)
	button.add_theme_color_override("font_color", Color("#f0e2c4"))
	GameData.apply_font(button, 12)


func _tool(parent: Node, text: String, cb: Callable) -> void:
	var btn := Button.new()
	btn.text = text
	btn.custom_minimum_size = Vector2(36, 52)
	_style_slot(btn)
	btn.focus_mode = Control.FOCUS_NONE
	btn.pressed.connect(cb)
	parent.add_child(btn)


func _label(parent: Node, text: String, size: int, color: Color) -> Label:
	var label := Label.new()
	label.text = text
	label.modulate = color
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	GameData.apply_font(label, size)
	parent.add_child(label)
	return label
