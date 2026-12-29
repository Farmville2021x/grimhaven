extends CanvasLayer

signal cast_pressed(slot: int)
signal attack_pressed
signal flask_pressed(slot_name: String)
signal respawn_pressed
signal characters_pressed
signal chat_sent(text: String)
signal town_portal_pressed

# Chat stays in the scene so it can come back later. Flip this to true to
# restore the history, the input bar, and Enter-to-speak.
const CHAT_ENABLED := false

var _root: Control
var _life: GrimOrb
var _mana: GrimOrb
var _life_read: Label
var _mana_read: Label
var _life_tray: PanelContainer
var _mana_tray: PanelContainer
var _xp: ProgressBar
var _xp_fill: ColorRect
var _log: Label
var _banner: Label
var _notice: Label
var _notice_left := 0.0
var _death: Control
var _death_text: Label
var _chat: LineEdit
var _vol_label: Label
var _volume: HSlider
var _skill_buttons: Array[Button] = []
var _flask_buttons: Array[Button] = []
var _flask_fills: Array[ColorRect] = []
var _flask_keys: Array[Label] = []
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
var _town_portal: Button
var _minimap: GrimMinimap
var _minimap_zoom := 1.0
var _minimap_overlay := false
var _minimap_on := true


func _ready() -> void:
	layer = 10
	_root = Control.new()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_root)
	GameData.apply_theme(_root)

	_fps = _label(_root, "", 13, Color(0.89, 0.84, 0.72, 0.72))
	_fps.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_fps.custom_minimum_size = Vector2(148, 18)
	set_process(true)

	_vol_label = _label(_root, "Music", 13, Color("#e4c56a"))
	_vol_label.custom_minimum_size = Vector2(52, 20)
	_volume = HSlider.new()
	_volume.min_value = 0
	_volume.max_value = 100
	_volume.step = 1
	_volume.value = AudioManager.volume * 100.0
	_volume.custom_minimum_size = Vector2(120, 22)
	_volume.tooltip_text = "Music volume"
	_volume.value_changed.connect(func(v): AudioManager.set_volume(float(v) / 100.0))
	_root.add_child(_volume)

	_banner = _label(_root, "", 28, Color("#f0d78a"))
	_banner.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_banner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_banner.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART

	_notice = _label(_root, "", 16, Color("#f6e2a8"))
	_notice.name = "SkillHintToast"
	_notice.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_notice.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_notice.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_notice.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_notice.clip_text = false
	_notice.visible = false

	_life_read = _label(_root, "Life", 14, Color("#f7f1e6"))
	_life_read.z_index = 8
	_life_read.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	_mana_read = _label(_root, "Mana", 14, Color("#f7f1e6"))
	_mana_read.z_index = 8
	_mana_read.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT

	_life = GrimOrb.new()
	_life.caption = "Life"
	_life.fill = Color("#a83228")
	_life.z_index = 3
	_root.add_child(_life)
	_mana = GrimOrb.new()
	_mana.caption = "Mana"
	_mana.fill = Color("#2f5fb5")
	_mana.z_index = 3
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
	flask_row.name = "FlaskRow"
	flask_row.add_theme_constant_override("separation", 4)
	life_box.add_child(flask_row)
	for i in 5:
		var flask := _make_flask_slot(i)
		flask_row.add_child(flask)
		_flask_buttons.append(flask)

	_mana_tray = _tray()
	_root.add_child(_mana_tray)
	var mana_box := HBoxContainer.new()
	mana_box.add_theme_constant_override("separation", 4)
	_mana_tray.add_child(mana_box)
	_attack = Button.new()
	_attack.name = "BasicAttack"
	_attack.text = "RMB"
	_attack.custom_minimum_size = Vector2(52, 52)
	_attack.expand_icon = true
	_style_slot(_attack)
	_attack.focus_mode = Control.FOCUS_NONE
	_attack.tooltip_text = "Basic attack. Hold Space, click a foe, or right-click."
	_attack.pressed.connect(func(): attack_pressed.emit())
	mana_box.add_child(_attack)
	var hints := ["Q", "R", "T", "G", "RMB"]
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
	_town_portal = Button.new()
	_town_portal.name = "TownPortal"
	_town_portal.text = "Town"
	_town_portal.custom_minimum_size = Vector2(52, 52)
	_style_slot(_town_portal)
	_town_portal.focus_mode = Control.FOCUS_NONE
	_town_portal.tooltip_text = "Town Portal (B). Opens a return portal and sends you to Grimhaven."
	_town_portal.pressed.connect(func(): town_portal_pressed.emit())
	tools.add_child(_town_portal)
	_tool(tools, "☰", func(): characters_pressed.emit())

	_minimap = GrimMinimap.new()
	_minimap.name = "Minimap"
	_root.add_child(_minimap)
	_minimap.zoom_in_pressed.connect(func(): nudge_minimap_zoom(1.15))
	_minimap.zoom_out_pressed.connect(func(): nudge_minimap_zoom(1.0 / 1.15))
	_minimap.overlay_pressed.connect(toggle_minimap_overlay)

	_log = _label(_root, "", 14, Color("#f3e6c8"))
	_log.name = "ChatLog"
	_log.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_chat = LineEdit.new()
	_chat.name = "ChatInput"
	_chat.placeholder_text = "Press Enter to speak"
	GameData.style_line(_chat)
	_chat.text_submitted.connect(_on_chat)
	_root.add_child(_chat)
	_set_chat_enabled(CHAT_ENABLED)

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
	if _notice_left > 0.0:
		_notice_left = maxf(0.0, _notice_left - dt)
		if _notice_left <= 0.0 and _notice:
			_notice.visible = false
			_notice.text = ""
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
	return CHAT_ENABLED and _chat != null and _chat.visible and _chat.has_focus()


func chat_hidden() -> bool:
	return not CHAT_ENABLED and (_chat == null or not _chat.visible) and (_log == null or not _log.visible)


func top_left_blank() -> bool:
	if _root == null:
		return false
	for child in _root.get_children():
		if not (child is Label):
			continue
		var label := child as Label
		if label == _banner or label == _notice or label == _fps or label == _log:
			continue
		if not label.visible:
			continue
		if label.text.strip_edges() == "":
			continue
		if label.position.x >= 0.0 and label.position.x < 220.0 and label.position.y < 100.0:
			return false
	return true


func show_notice(text: String) -> void:
	var line := text.strip_edges()
	if line == "" or _notice == null:
		return
	_notice.text = line
	_notice.visible = true
	_notice_left = 3.4
	_layout_hud()


func notice_rect() -> Rect2:
	if _notice == null or not _notice.visible:
		return Rect2()
	return Rect2(_notice.position, _notice.size)


func layout_notice_for(view: Vector2) -> void:
	_layout_hud_for(view)


func flask_slot_count() -> int:
	var shown := 0
	for btn in _flask_buttons:
		if btn != null and btn.visible:
			shown += 1
	return shown


func basic_attack_visible() -> bool:
	return _attack != null and _attack.visible


func skill_slot_tooltip(slot: int) -> String:
	if slot < 0 or slot >= _skill_buttons.size() or _skill_buttons[slot] == null:
		return ""
	return str(_skill_buttons[slot].tooltip_text)


func weapon_slot_tooltip() -> String:
	if _attack == null:
		return ""
	return str(_attack.tooltip_text)


func skill_slot_center(slot: int) -> Vector2:
	if slot < 0 or slot >= _skill_buttons.size() or _skill_buttons[slot] == null:
		return Vector2.ZERO
	return _skill_buttons[slot].get_global_rect().get_center()


func blocks_world() -> bool:
	return (inventory != null and inventory.visible) or (tree != null and tree.visible) or (vendor != null and vendor.visible) or (gems != null and gems.visible) or (_minimap != null and _minimap.overlay() and _minimap.visible)


func toggle_minimap() -> void:
	_minimap_on = not _minimap_on
	if _minimap:
		_minimap.visible = _minimap_on
		if not _minimap_on:
			_minimap_overlay = false
			_minimap.set_overlay(false)


func toggle_minimap_overlay() -> void:
	if _minimap == null:
		return
	_minimap_on = true
	_minimap.visible = true
	_minimap_overlay = not _minimap_overlay
	_minimap.set_overlay(_minimap_overlay)
	_layout_hud()


func nudge_minimap_zoom(factor: float) -> void:
	_minimap_zoom = clampf(_minimap_zoom * factor, 0.7, 2.4)
	if _minimap:
		_minimap.set_zoom(_minimap_zoom)


func sync_minimap(map: Dictionary, state: Dictionary, you: Vector2, facing: float, zone_name: String) -> void:
	if _minimap == null or not _minimap_on:
		return
	_minimap.bind(map, state, you, facing, zone_name)
	_minimap.set_zoom(_minimap_zoom)


func minimap_visible() -> bool:
	return _minimap != null and _minimap.visible


func minimap_rect() -> Rect2:
	if _minimap == null or not _minimap.visible or _minimap.overlay():
		return Rect2()
	return Rect2(_minimap.position, _minimap.size)


func mana_orb_top() -> float:
	return _mana.position.y if _mana else 0.0


func town_portal_button() -> Button:
	return _town_portal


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
	if _minimap_overlay:
		_minimap_overlay = false
		if _minimap:
			_minimap.set_overlay(false)
		_layout_hud()
		closed = true
	return closed


func toggle_inventory() -> void:
	if inventory.visible:
		inventory.hide_panel()
	else:
		_layout_hud()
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
		tree.fit_to_view(get_viewport().get_visible_rect().size)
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
	if CHAT_ENABLED and _chat and _chat.visible:
		_chat.grab_focus()


func release_chat() -> void:
	if _chat:
		_chat.release_focus()


func push_log(text: String) -> void:
	if not CHAT_ENABLED or _log == null:
		return
	if text.strip_edges() == "":
		return
	_lines.append(text)
	while _lines.size() > 8:
		_lines.remove_at(0)
	_log.text = "\n".join(_lines)


func show_banner(text: String) -> void:
	_banner.text = text


func set_vitals(you: Dictionary, _zone_name: String, _safe: bool) -> void:
	_you = you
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
	_paint_town_portal(you)
	if inventory.visible:
		inventory.refresh(you)
	if tree.visible:
		tree.refresh(you)
	if vendor.visible and typeof(you.get("vendor")) == TYPE_DICTIONARY:
		vendor.refresh(you)
	if gems.visible:
		gems.refresh(you)


func _paint_town_portal(you: Dictionary) -> void:
	if _town_portal == null:
		return
	var in_town := int(you.get("inTown", 0)) == 1
	var portal = you.get("townPortal")
	_town_portal.disabled = false
	_town_portal.modulate = Color(1, 1, 1, 0.55) if in_town else Color.WHITE
	if in_town and typeof(portal) == TYPE_DICTIONARY:
		_town_portal.tooltip_text = "Already in Grimhaven. Click the return portal to go back to %s." % str(portal.get("zoneName", "the wilds"))
		_town_portal.text = "Town"
	elif in_town:
		_town_portal.tooltip_text = "You are already in Grimhaven."
		_town_portal.text = "Town"
	else:
		_town_portal.tooltip_text = "Town Portal (B). Opens a return portal and sends you to Grimhaven."
		_town_portal.text = "Town"


func _paint_weapon(you: Dictionary) -> void:
	var weapon = you.get("equipment", {}).get("mainHand")
	var resolved := GrimSim.basic_attack(weapon if typeof(weapon) == TYPE_DICTIONARY else {})
	if typeof(weapon) != TYPE_DICTIONARY:
		_attack.icon = GameData.slot_icon("mainHand")
		_attack.text = "" if _attack.icon else "RMB"
		_attack.tooltip_text = "Unarmed. Basic attack, range %d.\nNo mana cost" % int(resolved.get("range", 40))
		return
	var tex := GameData.item_icon(weapon)
	_attack.icon = tex
	_attack.text = "RMB" if tex == null else ""
	_attack.tooltip_text = "%s\nBasic attack. Hold Space, click a foe, or right-click.\nNo mana cost" % GrimItems.tooltip_text(weapon)


func _paint_skills(bar) -> void:
	var hints := ["Q", "R", "T", "G", "RMB"]
	for i in _skill_buttons.size():
		var btn := _skill_buttons[i]
		var row: Dictionary = {}
		if typeof(bar) == TYPE_ARRAY and i < bar.size() and typeof(bar[i]) == TYPE_DICTIONARY:
			row = bar[i]
		var skill := str(row.get("name", ""))
		btn.tooltip_text = _skill_tooltip(row, hints[i])
		if skill == "":
			btn.text = hints[i]
			btn.modulate = Color(1, 1, 1, 0.65)
		else:
			var cd := int(row.get("cooldownRemainingMs", 0))
			btn.text = hints[i] if cd <= 50 else "%0.1f" % (float(cd) / 1000.0)
			btn.modulate = Color(1, 1, 1, 0.55) if not bool(row.get("usable", true)) else Color.WHITE


func _skill_tooltip(row: Dictionary, hint: String) -> String:
	var skill := str(row.get("name", ""))
	if skill == "":
		return "%s. Empty. Bind a socketed skill gem." % hint
	var mana := int(row.get("manaCost", 0))
	var cost := "No mana cost" if mana <= 0 else "%d mana" % mana
	var lines: PackedStringArray = PackedStringArray([skill, cost])
	var names: PackedStringArray = PackedStringArray()
	var supports = row.get("supports", [])
	if typeof(supports) == TYPE_ARRAY:
		for sup in supports:
			if typeof(sup) != TYPE_DICTIONARY:
				continue
			var label := str(sup.get("name", sup.get("gemId", "")))
			if label != "":
				names.append(label)
	if names.size() > 0:
		lines.append("Linked supports: %s" % ", ".join(names))
	if row.get("usable", true) == false:
		var reason := str(row.get("reason", ""))
		if reason == "mana":
			lines.append("Not enough mana")
		elif reason == "weapon":
			lines.append("This weapon cannot cast it")
		elif reason == "cooldown":
			lines.append("Cooling down")
	return "\n".join(lines)


func _paint_flasks(flasks, equipment) -> void:
	for i in _flask_buttons.size():
		var btn := _flask_buttons[i]
		btn.visible = true
		var row: Dictionary = {}
		if typeof(flasks) == TYPE_ARRAY and i < flasks.size() and typeof(flasks[i]) == TYPE_DICTIONARY:
			row = flasks[i]
		var worn = equipment.get("flask%d" % (i + 1)) if typeof(equipment) == TYPE_DICTIONARY else null
		var filled := typeof(worn) == TYPE_DICTIONARY or str(row.get("name", "")) != ""
		var charges := int(row.get("charges", worn.get("charges", 0) if typeof(worn) == TYPE_DICTIONARY else 0))
		var max_charges := int(row.get("maxCharges", worn.get("maxCharges", 0) if typeof(worn) == TYPE_DICTIONARY else 0))
		var tex: Texture2D = GameData.item_icon(worn) if typeof(worn) == TYPE_DICTIONARY else null
		if tex == null and filled:
			tex = GameData.slot_icon("flask1")
		btn.icon = tex
		btn.text = ""
		btn.modulate = Color(1, 1, 1, 0.55) if filled and charges <= 0 else Color.WHITE
		if i < _flask_fills.size() and _flask_fills[i]:
			var ratio := 0.0 if max_charges <= 0 else clampf(float(charges) / float(max_charges), 0.0, 1.0)
			_flask_fills[i].visible = filled
			_flask_fills[i].anchor_right = ratio
			_flask_fills[i].offset_left = 3.0
			_flask_fills[i].offset_right = -3.0
			_flask_fills[i].color = _flask_fill_color(worn, row)
		if not filled:
			btn.tooltip_text = "Flask %d is empty. Press %d." % [i + 1, i + 1]
		elif typeof(worn) == TYPE_DICTIONARY:
			btn.tooltip_text = "%s\n%d / %d charges. Press %d." % [GrimItems.tooltip_text(worn), charges, max_charges, i + 1]
		else:
			btn.tooltip_text = "%s  %d/%d. Press %d." % [str(row.get("name", "Flask")), charges, max_charges, i + 1]


func _make_flask_slot(index: int) -> Button:
	var flask := Button.new()
	flask.name = "Flask%d" % (index + 1)
	flask.text = ""
	flask.custom_minimum_size = Vector2(42, 48)
	flask.visible = true
	flask.expand_icon = true
	flask.clip_contents = true
	_style_slot(flask)
	flask.focus_mode = Control.FOCUS_NONE
	_bind_flask(flask, "flask%d" % (index + 1))
	var key := Label.new()
	key.name = "Hotkey"
	key.text = str(index + 1)
	key.mouse_filter = Control.MOUSE_FILTER_IGNORE
	key.position = Vector2(3, 1)
	GameData.apply_font(key, 11)
	key.modulate = Color("#f0d78a")
	flask.add_child(key)
	_flask_keys.append(key)
	var track := ColorRect.new()
	track.name = "ChargeTrack"
	track.mouse_filter = Control.MOUSE_FILTER_IGNORE
	track.color = Color(0.08, 0.06, 0.05, 0.9)
	track.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	track.offset_left = 3
	track.offset_right = -3
	track.offset_top = -7
	track.offset_bottom = -3
	flask.add_child(track)
	var fill := ColorRect.new()
	fill.name = "ChargeFill"
	fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	fill.color = Color("#c4472f")
	fill.anchor_left = 0.0
	fill.anchor_right = 1.0
	fill.anchor_top = 1.0
	fill.anchor_bottom = 1.0
	fill.offset_left = 3
	fill.offset_right = -3
	fill.offset_top = -7
	fill.offset_bottom = -3
	fill.visible = false
	flask.add_child(fill)
	_flask_fills.append(fill)
	return flask


func _flask_fill_color(worn, row: Dictionary) -> Color:
	var kind := ""
	if typeof(worn) == TYPE_DICTIONARY:
		kind = str(worn.get("flask", ""))
		if kind == "":
			kind = str(GrimItems.catalog_row(worn).get("flask", ""))
	if kind == "":
		kind = str(row.get("flask", ""))
	if kind == "mana":
		return Color("#3d7ad6")
	if kind == "utility":
		return Color("#d7c56a")
	if kind == "hybrid":
		return Color("#c898c8")
	return Color("#c4472f")


func _bind_flask(button: Button, slot_name: String) -> void:
	button.pressed.connect(func(): flask_pressed.emit(slot_name))


func _bind_skill(button: Button, slot: int) -> void:
	button.pressed.connect(func(): cast_pressed.emit(slot))


func _on_chat(text: String) -> void:
	if _chat:
		_chat.clear()
		_chat.release_focus()
	if not CHAT_ENABLED:
		return
	var clean := text.strip_edges()
	if clean != "":
		chat_sent.emit(clean)


func _set_chat_enabled(enabled: bool) -> void:
	if _log:
		_log.visible = enabled
	if _chat:
		_chat.visible = enabled
		_chat.editable = enabled
		_chat.focus_mode = Control.FOCUS_ALL if enabled else Control.FOCUS_NONE
		_chat.mouse_filter = Control.MOUSE_FILTER_STOP if enabled else Control.MOUSE_FILTER_IGNORE
		if not enabled:
			_chat.release_focus()


func _layout_hud() -> void:
	if _root == null:
		return
	_layout_hud_for(get_viewport().get_visible_rect().size)


func _layout_hud_for(view: Vector2) -> void:
	if _root == null:
		return
	var glass := clampf(view.y * 0.124, 88.0, 136.0)
	var dock := clampf(view.y * 0.08, 58.0, 84.0)
	if view.x <= 1100.0:
		glass = clampf(view.y * 0.114, 74.0, 92.0)
		dock = clampf(view.y * 0.074, 52.0, 70.0)
	var dragon := glass / 0.45
	var pad := dragon * 0.34
	var orb_inset := pad * 0.55 + 12.0
	_life.size = Vector2(dragon, dragon)
	_mana.size = Vector2(dragon, dragon)
	_life.position = Vector2(orb_inset, view.y - dragon - pad * 0.28)
	_mana.position = Vector2(view.x - dragon - orb_inset, view.y - dragon - pad * 0.28)
	var tray_h := dock + (28.0 if view.x <= 1100.0 else 44.0)
	var flask_w := 34.0 if view.x <= 1100.0 else 42.0
	var flask_h := 40.0 if view.x <= 1100.0 else 48.0
	for btn in _flask_buttons:
		btn.custom_minimum_size = Vector2(flask_w, flask_h)
	var tray_w := maxf(280.0 if view.x > 1100.0 else 230.0, flask_w * 5.0 + 28.0)
	var mana_extra := 122.0 if view.x > 1100.0 else 96.0
	_life_tray.size = Vector2(tray_w, tray_h)
	_life_tray.position = Vector2(_life.position.x + dragon * 0.72, view.y - tray_h - 18.0)
	_mana_tray.size = Vector2(tray_w + mana_extra, tray_h)
	_mana_tray.position = Vector2(_mana.position.x - _mana_tray.size.x + dragon * 0.28, view.y - tray_h - 18.0)
	var read_w := 148.0
	var read_y := _life.position.y + dragon * 0.46
	_life_read.custom_minimum_size = Vector2(read_w, 22)
	_life_read.size = Vector2(read_w, 22)
	_life_read.position = Vector2(_life.position.x + dragon + 8.0, read_y)
	_mana_read.custom_minimum_size = Vector2(read_w, 22)
	_mana_read.size = Vector2(read_w, 22)
	_mana_read.position = Vector2(_mana.position.x - read_w - 8.0, read_y)
	_life_read.move_to_front()
	_mana_read.move_to_front()
	if _log:
		_log.position = Vector2(24, view.y - dragon - 92.0)
		_log.custom_minimum_size = Vector2(minf(460.0, view.x * 0.36), 70)
	if _chat:
		_chat.position = Vector2(24, view.y - dragon - 28.0)
		_chat.custom_minimum_size = Vector2(minf(420.0, view.x * 0.34), 32)
	if _minimap:
		_minimap.layout_for(view)
		_minimap.visible = _minimap_on
	_layout_music(view)
	if inventory:
		inventory.fit_to_view(view, _mana.position.y, minimap_rect())
	if vendor:
		vendor.fit_to_view(view, _mana.position.y)
	if gems:
		gems.fit_to_view(view, _mana.position.y)
	if tree:
		tree.fit_to_view(view)
	if _town_portal:
		_town_portal.custom_minimum_size = Vector2(44.0 if view.x <= 1100.0 else 52.0, 40.0 if view.x <= 1100.0 else 52.0)
	_layout_banner(view)
	_layout_notice(view)


func _layout_banner(view: Vector2) -> void:
	if _banner == null:
		return
	var pad := 24.0
	var width := clampf(view.x - pad * 2.0, 240.0, 640.0)
	_banner.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_banner.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_banner.custom_minimum_size = Vector2(width, 40)
	_banner.size = Vector2(width, 40)
	_banner.position = Vector2((view.x - width) * 0.5, 28.0)


func _layout_notice(view: Vector2) -> void:
	if _notice == null:
		return
	var pad := 16.0
	var width := clampf(view.x - pad * 2.0, 240.0, 640.0)
	_notice.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_notice.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_notice.clip_text = false
	_notice.custom_minimum_size = Vector2(width, 0)
	_notice.size = Vector2(width, 0)
	var text_h := _notice.get_minimum_size().y
	if _notice.text.strip_edges() != "":
		text_h = maxf(text_h, float(_notice.get_line_count()) * 20.0)
	var height := maxf(36.0, text_h + 12.0)
	var tray_top := view.y - 96.0
	if _mana_tray != null and _mana_tray.size.y > 0.0:
		tray_top = _mana_tray.position.y
	elif _life_tray != null and _life_tray.size.y > 0.0:
		tray_top = _life_tray.position.y
	var y := clampf(tray_top - height - 12.0, 112.0, maxf(112.0, view.y - height - 8.0))
	_notice.position = Vector2((view.x - width) * 0.5, y)
	_notice.size = Vector2(width, height)
	_notice.custom_minimum_size = Vector2(width, height)


func _layout_music(view: Vector2) -> void:
	var map_width := 176.0
	if _minimap:
		map_width = _minimap.size.x
	var cluster_w := maxf(map_width, 176.0)
	var cluster_left := view.x - cluster_w - 12.0
	if _vol_label:
		_vol_label.set_anchors_preset(Control.PRESET_TOP_LEFT)
		_vol_label.position = Vector2(cluster_left, 12)
		_vol_label.size = Vector2(52, 20)
	if _volume:
		_volume.set_anchors_preset(Control.PRESET_TOP_LEFT)
		_volume.position = Vector2(cluster_left + 54.0, 12)
		_volume.size = Vector2(maxf(110.0, cluster_w - 54.0), 22)
	if _fps:
		_fps.set_anchors_preset(Control.PRESET_TOP_LEFT)
		_fps.position = Vector2(view.x - 160.0, 40)
		_fps.size = Vector2(148, 18)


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
