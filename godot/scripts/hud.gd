extends CanvasLayer

signal cast_pressed(slot: int)
signal attack_pressed
signal flask_pressed(slot_name: String)
signal respawn_pressed
signal characters_pressed
signal chat_sent(text: String)

var _life: GrimOrb
var _mana: GrimOrb
var _xp: ProgressBar
var _who: Label
var _zone: Label
var _safe: Label
var _log: Label
var _banner: Label
var _death: Control
var _death_text: Label
var _chat: LineEdit
var _volume: HSlider
var _skill_buttons: Array[Button] = []
var _flask_buttons: Array[Button] = []
var _lines: PackedStringArray = PackedStringArray()


func _ready() -> void:
	layer = 10
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)

	_who = _label(root, "Grimhaven", 22, Color("#f3e6c8"))
	_who.position = Vector2(24, 16)
	_zone = _label(root, "", 16, Color("#e4c56a"))
	_zone.position = Vector2(24, 46)
	_safe = _label(root, "", 15, Color("#9dca8a"))
	_safe.position = Vector2(24, 70)

	var chars := Button.new()
	chars.text = "Characters"
	chars.position = Vector2(24, 100)
	GameData.style_button(chars)
	chars.pressed.connect(func(): characters_pressed.emit())
	root.add_child(chars)

	var vol_label := _label(root, "Music", 14, Color("#e4c56a"))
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
	root.add_child(_volume)

	_banner = _label(root, "", 28, Color("#f0d78a"))
	_banner.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_banner.position = Vector2(-280, 28)
	_banner.custom_minimum_size = Vector2(560, 40)
	_banner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER

	var left := Control.new()
	left.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	left.position = Vector2(28, -168)
	left.custom_minimum_size = Vector2(280, 150)
	left.grow_vertical = Control.GROW_DIRECTION_BEGIN
	root.add_child(left)
	_life = GrimOrb.new()
	_life.caption = "Life"
	_life.fill = Color("#a83228")
	_life.position = Vector2(0, 0)
	left.add_child(_life)
	_xp = ProgressBar.new()
	_xp.min_value = 0
	_xp.max_value = 1
	_xp.value = 0
	_xp.show_percentage = false
	_xp.custom_minimum_size = Vector2(240, 14)
	_xp.position = Vector2(128, 96)
	_xp.modulate = Color("#e4c56a")
	left.add_child(_xp)
	var flask_row := HBoxContainer.new()
	flask_row.position = Vector2(128, 118)
	flask_row.add_theme_constant_override("separation", 6)
	left.add_child(flask_row)
	for i in 5:
		var flask := Button.new()
		flask.text = "F%d" % (i + 1)
		flask.custom_minimum_size = Vector2(42, 32)
		flask.visible = false
		GameData.style_button(flask)
		_bind_flask(flask, "flask%d" % (i + 1))
		flask_row.add_child(flask)
		_flask_buttons.append(flask)

	var right := Control.new()
	right.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	right.position = Vector2(-150, -168)
	right.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	right.grow_vertical = Control.GROW_DIRECTION_BEGIN
	root.add_child(right)
	_mana = GrimOrb.new()
	_mana.caption = "Mana"
	_mana.fill = Color("#2f5fb5")
	right.add_child(_mana)

	var bar := HBoxContainer.new()
	bar.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	bar.position = Vector2(-360, -92)
	bar.grow_horizontal = Control.GROW_DIRECTION_BOTH
	bar.add_theme_constant_override("separation", 8)
	root.add_child(bar)
	var attack := Button.new()
	attack.text = "Attack\nLMB"
	attack.custom_minimum_size = Vector2(92, 64)
	GameData.style_button(attack, true)
	attack.pressed.connect(func(): attack_pressed.emit())
	bar.add_child(attack)
	var hints := ["1  Q", "2  R", "3  T", "4  G", "5  RMB"]
	for i in 5:
		var btn := Button.new()
		btn.text = "Empty\n%s" % hints[i]
		btn.custom_minimum_size = Vector2(108, 64)
		GameData.style_button(btn)
		_bind_skill(btn, i)
		bar.add_child(btn)
		_skill_buttons.append(btn)

	_log = _label(root, "", 14, Color("#f3e6c8"))
	_log.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	_log.position = Vector2(24, -250)
	_log.custom_minimum_size = Vector2(460, 70)
	_log.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_log.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_chat = LineEdit.new()
	_chat.placeholder_text = "Press Enter to speak"
	_chat.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	_chat.position = Vector2(24, -176)
	_chat.custom_minimum_size = Vector2(420, 36)
	_chat.grow_vertical = Control.GROW_DIRECTION_BEGIN
	GameData.style_line(_chat)
	_chat.text_submitted.connect(_on_chat)
	root.add_child(_chat)

	var hint := _label(root, "Left click walks or attacks  ·  Right click casts  ·  1–5 skills  ·  Q R T G  ·  Space swings  ·  E loot  ·  F talk", 13, Color("#c8b49a"))
	hint.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	hint.position = Vector2(-420, -22)
	hint.custom_minimum_size = Vector2(840, 20)
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER

	_death = PanelContainer.new()
	_death.set_anchors_preset(Control.PRESET_CENTER)
	_death.position = Vector2(-180, -80)
	_death.custom_minimum_size = Vector2(360, 160)
	_death.add_theme_stylebox_override("panel", GameData.panel_box())
	_death.visible = false
	root.add_child(_death)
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


func is_typing() -> bool:
	return _chat != null and _chat.has_focus()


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
	var name := str(you.get("name", ""))
	var cls := str(you.get("className", ""))
	var level := int(you.get("level", 1))
	_who.text = "%s   ·   %s   ·   level %d" % [name, cls if cls != "" else "Unchosen", level]
	_zone.text = zone_name
	_safe.text = "The stone streets are safe." if safe else ""
	var hp := float(you.get("hp", 0))
	var max_hp := maxf(1.0, float(you.get("maxHp", 1)))
	_life.set_values(hp / max_hp, "%d" % int(maxf(0.0, hp)))
	var mana := float(you.get("mana", 0))
	var max_mana := maxf(1.0, float(you.get("maxMana", 1)))
	_mana.set_values(mana / max_mana if float(you.get("maxMana", 0)) > 0.0 else 0.0, "%d" % int(mana))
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
	_paint_flasks(you.get("flasks", []))


func _paint_skills(bar) -> void:
	var hints := ["1  Q", "2  R", "3  T", "4  G", "5  RMB"]
	for i in _skill_buttons.size():
		var btn := _skill_buttons[i]
		var row: Dictionary = {}
		if typeof(bar) == TYPE_ARRAY and i < bar.size() and typeof(bar[i]) == TYPE_DICTIONARY:
			row = bar[i]
		var skill := str(row.get("name", ""))
		if skill == "":
			btn.text = "Empty\n%s" % hints[i]
			btn.modulate = Color(1, 1, 1, 0.65)
		else:
			var cd := int(row.get("cooldownRemainingMs", 0))
			var extra := ""
			if cd > 50:
				extra = "  %0.1fs" % (float(cd) / 1000.0)
			btn.text = "%s%s\n%s" % [skill, extra, hints[i]]
			btn.modulate = Color(1, 1, 1, 0.55) if not bool(row.get("usable", true)) else Color.WHITE


func _paint_flasks(flasks) -> void:
	for i in _flask_buttons.size():
		var btn := _flask_buttons[i]
		if typeof(flasks) != TYPE_ARRAY or i >= flasks.size() or typeof(flasks[i]) != TYPE_DICTIONARY:
			btn.visible = false
			continue
		var row: Dictionary = flasks[i]
		var name := str(row.get("name", ""))
		btn.visible = name != ""
		btn.text = name if name.length() <= 10 else "F%d" % (i + 1)
		btn.tooltip_text = "%s  %s/%s" % [name, str(row.get("charges", "")), str(row.get("maxCharges", ""))]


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


func _label(parent: Node, text: String, size: int, color: Color) -> Label:
	var label := Label.new()
	label.text = text
	label.modulate = color
	GameData.apply_font(label, size)
	parent.add_child(label)
	return label
