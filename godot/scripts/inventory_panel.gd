class_name GrimInventoryPanel
extends Control

signal closed

const DOLL_COLS := [1.45, 0.95, 1.85, 0.95, 1.45]
const DOLL_ROWS := [1.15, 0.72, 0.95, 0.55, 1.05]
const REST_HINT := "Drag or click to move gear. Hold Alt to see sockets. A gem in your pack can drop onto an empty socket."

var cell := 32.0
var gap := 3.0

var _you: Dictionary = {}
var _held_uid := ""
var _held_slot := ""
var _tip: PanelContainer
var _tip_box: VBoxContainer
var _tip_name: Label
var _tip_tier: Label
var _tip_body: Label
var _tip_board: Control
var _gold: Label
var _pack: Control
var _slots: Dictionary = {}
var _hint: Label
var _shell: PanelContainer
var _frame: TextureRect
var _doll: Control
var _statues: Control
var _flask_row: Control
var _banner: PanelContainer
var _drag: Dictionary = {}
var _hold: Dictionary = {}
var _alt_sockets := false
var _highlights: Array = []
var _painted_sig := ""
var _ghost: Control
var _ghost_art: TextureRect
var _drop_marks: Array = []
var _press_data: Dictionary = {}
var _press_size := Vector2(32, 32)
var _pinned_tip_uid := ""
var _fitting := false


func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	clip_contents = false
	set_anchors_preset(Control.PRESET_TOP_LEFT)
	GameData.apply_theme(self)
	_frame = TextureRect.new()
	_frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_frame.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_frame.stretch_mode = TextureRect.STRETCH_SCALE
	_frame.texture = _ui_tex("inventory-frame.png")
	add_child(_frame)

	_shell = PanelContainer.new()
	_shell.mouse_filter = Control.MOUSE_FILTER_STOP
	_shell.clip_contents = true
	_shell.add_theme_stylebox_override("panel", _panel_style())
	add_child(_shell)

	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 6)
	_shell.add_child(root)

	_banner = PanelContainer.new()
	var banner_box := StyleBoxFlat.new()
	banner_box.bg_color = Color("#2a2016")
	banner_box.border_color = Color("#f0d090")
	banner_box.border_width_top = 2
	banner_box.border_width_bottom = 2
	banner_box.content_margin_left = 12
	banner_box.content_margin_right = 12
	banner_box.content_margin_top = 6
	banner_box.content_margin_bottom = 6
	_banner.add_theme_stylebox_override("panel", banner_box)
	root.add_child(_banner)
	var head := HBoxContainer.new()
	_banner.add_child(head)
	var title := Label.new()
	title.text = "I N V E N T O R Y"
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	GameData.apply_font(title, 18)
	title.modulate = Color("#f6e2a8")
	head.add_child(title)
	_gold = Label.new()
	GameData.apply_font(_gold, 13)
	_gold.modulate = Color("#f0d78a")
	head.add_child(_gold)
	var close := Button.new()
	close.text = "×"
	close.flat = true
	close.custom_minimum_size = Vector2(22, 22)
	close.focus_mode = Control.FOCUS_NONE
	GameData.apply_font(close, 16)
	close.add_theme_color_override("font_color", Color("#f0d090"))
	close.pressed.connect(func(): hide_panel())
	head.add_child(close)

	_doll = Control.new()
	_doll.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(_doll)
	_statues = StatuePair.new()
	_statues.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_doll.add_child(_statues)
	_build_doll_slots()

	_flask_row = Control.new()
	_flask_row.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(_flask_row)
	for slot in GrimItems.FLASK_SLOTS:
		_flask_row.add_child(_make_slot(slot))

	_pack = PackGrid.new()
	_pack.panel = self
	_pack.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(_pack)

	_hint = Label.new()
	_hint.text = REST_HINT
	_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	GameData.apply_font(_hint, 11)
	_hint.modulate = Color("#d2c4ae")
	root.add_child(_hint)

	_tip = PanelContainer.new()
	_tip.visible = false
	_tip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tip.add_theme_stylebox_override("panel", _tip_style())
	_tip.z_index = 40
	_tip.z_as_relative = false
	add_child(_tip)
	_tip_box = VBoxContainer.new()
	_tip_box.add_theme_constant_override("separation", 4)
	_tip.add_child(_tip_box)
	_tip_name = Label.new()
	_tip_name.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_tip_name.custom_minimum_size = Vector2(240, 0)
	GameData.apply_font(_tip_name, 15)
	_tip_box.add_child(_tip_name)
	_tip_tier = Label.new()
	GameData.apply_font(_tip_tier, 11)
	_tip_tier.modulate = Color("#a89880")
	_tip_box.add_child(_tip_tier)
	_tip_body = Label.new()
	_tip_body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_tip_body.custom_minimum_size = Vector2(240, 0)
	GameData.apply_font(_tip_body, 12)
	_tip_box.add_child(_tip_body)
	_tip_board = Control.new()
	_tip_board.custom_minimum_size = Vector2(160, 72)
	_tip_box.add_child(_tip_board)
	_ghost = PanelContainer.new()
	_ghost.visible = false
	_ghost.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ghost.z_index = 50
	_ghost.z_as_relative = false
	var ghost_box := StyleBoxFlat.new()
	ghost_box.bg_color = Color(0.04, 0.035, 0.04, 0.92)
	ghost_box.border_color = Color("#f0d090")
	ghost_box.set_border_width_all(2)
	ghost_box.content_margin_left = 3
	ghost_box.content_margin_right = 3
	ghost_box.content_margin_top = 3
	ghost_box.content_margin_bottom = 3
	_ghost.add_theme_stylebox_override("panel", ghost_box)
	_ghost_art = TextureRect.new()
	_ghost_art.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ghost_art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_ghost_art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_ghost.add_child(_ghost_art)
	add_child(_ghost)
	set_process_input(true)
	fit_to_view(get_viewport().get_visible_rect().size, 0.0)


func show_panel(you: Dictionary) -> void:
	visible = true
	_fit_from_hud()
	refresh(you)


func _hud_node() -> Node:
	var node := get_parent()
	while node:
		if node.has_method("minimap_rect") and node.has_method("mana_orb_top"):
			return node
		node = node.get_parent()
	return null


func _fit_from_hud() -> void:
	var view := get_viewport().get_visible_rect().size
	var mana_top := 0.0
	var map_rect := Rect2()
	var hud := _hud_node()
	if hud:
		mana_top = float(hud.mana_orb_top())
		map_rect = hud.minimap_rect()
	fit_to_view(view, mana_top, map_rect)


func fit_to_view(view: Vector2, mana_top: float, map_rect: Rect2 = Rect2()) -> void:
	_fitting = true
	var top := 28.0
	var right := 16.0
	if map_rect.size.x > 1.0:
		right = maxf(16.0, view.x - map_rect.position.x + 22.0)
	var limit := view.y - 16.0
	if mana_top > 0.0:
		limit = minf(limit, mana_top - 16.0)
	var avail_w := maxf(220.0, view.x - right - 16.0)
	var next := 32.0
	while next > 14.0:
		cell = next
		gap = maxf(2.0, roundf(next * 3.0 / 32.0))
		var width := minf(view.x * 0.46, avail_w)
		var height := _panel_height()
		if height + 28.0 <= limit - top and width >= _panel_width():
			break
		next -= 1.0
	_apply_scale()
	_painted_sig = ""
	var panel := Vector2(minf(_panel_width(), avail_w), _panel_height())
	set_anchors_preset(Control.PRESET_TOP_LEFT)
	custom_minimum_size = panel
	size = panel
	position = Vector2(maxf(8.0, view.x - panel.x - right), top)
	_shell.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_shell.custom_minimum_size = panel
	_shell.position = Vector2.ZERO
	_shell.size = panel
	_frame.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_frame.position = Vector2(-18, -22)
	_frame.size = panel + Vector2(36, 40)
	_layout_doll()
	_layout_flasks()
	if not _you.is_empty():
		_paint_pack()
	_fitting = false


func _panel_width() -> float:
	var pad := cell * 42.0 / 32.0 * 2.0
	return GrimItems.GRID_COLS * cell + (GrimItems.GRID_COLS - 1) * gap + pad


func _panel_height() -> float:
	var pad := cell * (54.0 + 36.0) / 32.0
	return pad + cell * 0.95 + cell * 5.6 + 6.0 + cell * 1.45 + 6.0 + GrimItems.GRID_ROWS * cell + (GrimItems.GRID_ROWS - 1) * gap + 32.0


func _apply_scale() -> void:
	var iron := _shell.get_theme_stylebox("panel")
	if iron is StyleBoxFlat:
		var box := iron as StyleBoxFlat
		box.content_margin_left = cell * 42.0 / 32.0
		box.content_margin_right = cell * 42.0 / 32.0
		box.content_margin_top = cell * 54.0 / 32.0
		box.content_margin_bottom = cell * 36.0 / 32.0
	_pack.custom_minimum_size = Vector2(GrimItems.GRID_COLS * cell + (GrimItems.GRID_COLS - 1) * gap, GrimItems.GRID_ROWS * cell + (GrimItems.GRID_ROWS - 1) * gap)
	if _hint:
		_hint.custom_minimum_size = Vector2(_pack.custom_minimum_size.x, 28)
	if _doll:
		_doll.custom_minimum_size = Vector2(_panel_width() - cell * 42.0 / 32.0 * 2.0, cell * 5.6)
	if _flask_row:
		_flask_row.custom_minimum_size = Vector2(0, cell * 1.45)


func hide_panel() -> void:
	visible = false
	_held_uid = ""
	_held_slot = ""
	_drag.clear()
	_cancel_hold()
	_clear_highlights()
	_hide_tip()
	closed.emit()


func refresh(you: Dictionary) -> void:
	_you = you
	_gold.text = "%d gold" % GrimItems.gold_of(you)
	var sig := _loadout_sig()
	if sig != _painted_sig or _pack.get_child_count() == 0:
		_paint_doll()
		_paint_pack()
		_painted_sig = sig
		_dim_held_source()
	if _hold.is_empty() and _drag.is_empty():
		_hint.text = REST_HINT


func _build_doll_slots() -> void:
	for slot in ["mainHand", "offHand", "helmet", "amulet", "body", "ring1", "ring2", "gloves", "belt", "boots"]:
		_doll.add_child(_make_slot(slot))


func _make_slot(slot: String) -> SlotWell:
	var well := SlotWell.new()
	well.panel = self
	well.slot = slot
	well.mouse_filter = Control.MOUSE_FILTER_STOP
	_slots[slot] = well
	return well


func _layout_doll() -> void:
	if _doll == null:
		return
	var area := _doll.custom_minimum_size
	if area.x < 8.0:
		area = _doll.size
	var doll_w := minf(area.x, cell * 11.2)
	var doll_h := cell * 5.6
	var origin_x := (area.x - doll_w) * 0.5
	var gap_px := maxf(3.0, cell * 5.0 / 32.0)
	var col_sum := 0.0
	for value in DOLL_COLS:
		col_sum += value
	var row_sum := 0.0
	for value in DOLL_ROWS:
		row_sum += value
	var inner_w := doll_w - gap_px * float(DOLL_COLS.size() - 1)
	var inner_h := doll_h - gap_px * float(DOLL_ROWS.size() - 1)
	var col_x: Array = []
	var col_w: Array = []
	var x := origin_x
	for value in DOLL_COLS:
		var width: float = inner_w * float(value) / col_sum
		col_x.append(x)
		col_w.append(width)
		x += width + gap_px
	var row_y: Array = []
	var row_h: Array = []
	var y := 0.0
	for value in DOLL_ROWS:
		var height: float = inner_h * float(value) / row_sum
		row_y.append(y)
		row_h.append(height)
		y += height + gap_px
	_place_slot("mainHand", col_x[0], row_y[0], col_w[0], row_y[4] + row_h[4] - row_y[0])
	_place_slot("offHand", col_x[4], row_y[0], col_w[4], row_y[4] + row_h[4] - row_y[0])
	_place_slot("helmet", col_x[2], row_y[0], col_w[2], row_h[0])
	_place_slot("amulet", col_x[3], row_y[0], col_w[3], row_h[0])
	_place_slot("ring1", col_x[1], row_y[1], col_w[1], row_y[2] + row_h[2] - row_y[1])
	_place_slot("body", col_x[2], row_y[1], col_w[2], row_y[3] + row_h[3] - row_y[1])
	_place_slot("ring2", col_x[3], row_y[1], col_w[3], row_y[2] + row_h[2] - row_y[1])
	_place_slot("gloves", col_x[1], row_y[4], col_w[1], row_h[4])
	_place_slot("belt", col_x[2], row_y[4], col_w[2], row_h[4])
	_place_slot("boots", col_x[3], row_y[4], col_w[3], row_h[4])
	if _statues:
		_statues.position = Vector2(area.x * 0.04, 0)
		_statues.size = Vector2(area.x * 0.92, doll_h)
		_statues.queue_redraw()


func _place_slot(slot: String, x: float, y: float, w: float, h: float) -> void:
	var well: Control = _slots.get(slot)
	if well == null:
		return
	well.position = Vector2(x, y)
	well.size = Vector2(maxf(12.0, w), maxf(12.0, h))
	well.custom_minimum_size = well.size


func _layout_flasks() -> void:
	if _flask_row == null:
		return
	var flask_w := cell * 1.15
	var flask_h := cell * 1.45
	var gap_px := maxf(4.0, cell * 6.0 / 32.0)
	var total := flask_w * 5.0 + gap_px * 4.0
	var start := maxf(0.0, (_flask_row.size.x if _flask_row.size.x > 1.0 else _pack.custom_minimum_size.x) - total) * 0.5
	for i in GrimItems.FLASK_SLOTS.size():
		var well: Control = _slots.get(GrimItems.FLASK_SLOTS[i])
		if well == null:
			continue
		well.position = Vector2(start + float(i) * (flask_w + gap_px), 0)
		well.size = Vector2(flask_w, flask_h)
		well.custom_minimum_size = well.size


func _paint_doll() -> void:
	var equipment: Dictionary = _you.get("equipment", {})
	for slot in _slots.keys():
		var well: SlotWell = _slots[slot]
		var item = equipment.get(slot)
		well.paint(item if typeof(item) == TYPE_DICTIONARY else {})


func _loadout_sig() -> String:
	return JSON.stringify({
		"cell": cell,
		"gap": gap,
		"inv": _you.get("inventory", []),
		"eq": _you.get("equipment", {}),
		"alt": _alt_sockets,
		"hold": str(_hold.get("uid", "")) + str(_hold.get("slot", "")) + str(_hold.get("index", "")),
	})


func _panel_style() -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = Color("#141218")
	box.border_color = Color("#8a7044")
	box.set_border_width_all(2)
	box.shadow_color = Color(0, 0, 0, 0.7)
	box.shadow_size = 10
	box.content_margin_left = 42
	box.content_margin_right = 42
	box.content_margin_top = 54
	box.content_margin_bottom = 36
	return box


func _paint_pack() -> void:
	for child in _pack.get_children():
		_pack.remove_child(child)
		child.free()
	_pack.custom_minimum_size = Vector2(GrimItems.GRID_COLS * cell + (GrimItems.GRID_COLS - 1) * gap, GrimItems.GRID_ROWS * cell + (GrimItems.GRID_ROWS - 1) * gap)
	_pack.size = _pack.custom_minimum_size
	for y in GrimItems.GRID_ROWS:
		for x in GrimItems.GRID_COLS:
			var well := PackCell.new()
			well.panel = self
			well.cell_x = x
			well.cell_y = y
			well.position = Vector2(x * (cell + gap), y * (cell + gap))
			well.size = Vector2(cell, cell)
			well.mouse_filter = Control.MOUSE_FILTER_STOP
			_pack.add_child(well)
	for entry in _you.get("inventory", []):
		if typeof(entry) != TYPE_DICTIONARY:
			continue
		var item := GrimItems.item_of(entry)
		if item.is_empty():
			continue
		var piece := PackItem.new()
		piece.panel = self
		piece.uid = GrimItems.uid_of(item)
		piece.item = item
		piece.origin = Vector2i(int(entry.get("x", 0)), int(entry.get("y", 0)))
		var w := maxi(1, int(item.get("w", 1)))
		var h := maxi(1, int(item.get("h", 1)))
		piece.position = Vector2(piece.origin.x * (cell + gap), piece.origin.y * (cell + gap))
		piece.size = Vector2(w * cell + (w - 1) * gap, h * cell + (h - 1) * gap)
		piece.mouse_filter = Control.MOUSE_FILTER_STOP
		_pack.add_child(piece)
		piece.paint()


func _ui_tex(name: String) -> Texture2D:
	for path in ["res://ui/%s" % name, "res://assets/textures/%s" % name]:
		if ResourceLoader.exists(path):
			var loaded = load(path)
			if loaded is Texture2D:
				return loaded
		if FileAccess.file_exists(path):
			var image := Image.new()
			if image.load(path) == OK:
				return ImageTexture.create_from_image(image)
	return null


func _tip_style() -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = Color(0.04, 0.03, 0.03, 0.96)
	box.border_color = Color("#6e5a38")
	box.set_border_width_all(1)
	box.content_margin_left = 10
	box.content_margin_right = 10
	box.content_margin_top = 8
	box.content_margin_bottom = 9
	return box


func begin_drag(source: Control, data: Dictionary) -> Dictionary:
	_drag = data.duplicate(true)
	_held_uid = ""
	_held_slot = ""
	_hide_tip()
	_start_hold(data, source.size if source else Vector2(cell, cell), "drag")
	_mark_drop_targets()
	return data


func press_item(data: Dictionary, source_size: Vector2) -> void:
	if not _hold.is_empty() and str(_hold.get("mode", "")) == "click":
		_hold["placing"] = true
		return
	_press_data = data.duplicate(true)
	_press_size = source_size
	_press_data["mode"] = "press"
	_press_data["start"] = get_global_mouse_position()
	_hide_tip()


func holding_item() -> bool:
	return not _hold.is_empty()


func cursor_item_visible() -> bool:
	return _ghost != null and _ghost.visible


func tooltip_visible() -> bool:
	return _tip != null and _tip.visible


func tooltip_plain_text() -> String:
	if _tip_name == null:
		return ""
	return "%s\n%s\n%s" % [_tip_name.text, _tip_tier.text, _tip_body.text]


func hover_uid(uid: String) -> void:
	_pinned_tip_uid = uid
	_show_tip(_item_by_uid(uid))
	_place_tip()


func item_global_center(uid: String) -> Vector2:
	if _pack:
		for child in _pack.get_children():
			if child is PackItem and (child as PackItem).uid == uid:
				return (child as Control).get_global_rect().get_center()
			if child is PackItem:
				for socket in GrimItems.sockets_of((child as PackItem).item):
					var gem := GrimItems.socket_gem(socket)
					if GrimItems.uid_of(gem) == uid:
						return (child as Control).get_global_rect().get_center()
	for slot in _slots.keys():
		var well: SlotWell = _slots[slot]
		if well == null:
			continue
		if GrimItems.uid_of(well.item) == uid:
			return well.get_global_rect().get_center()
		for socket in GrimItems.sockets_of(well.item):
			var gem := GrimItems.socket_gem(socket)
			if GrimItems.uid_of(gem) == uid:
				return well.get_global_rect().get_center()
	return Vector2.ZERO


func _item_by_uid(uid: String) -> Dictionary:
	var item := GrimItems.item_of(GrimItems.find_pack(_you, uid))
	if not item.is_empty():
		return _gem_inside(item, uid)
	for slot in _slots.keys():
		var worn = _you.get("equipment", {}).get(slot)
		if typeof(worn) != TYPE_DICTIONARY:
			continue
		if GrimItems.uid_of(worn) == uid:
			return worn
		var nested := _gem_inside(worn, uid)
		if not nested.is_empty() and GrimItems.uid_of(nested) == uid:
			return nested
	return {}


func _gem_inside(host: Dictionary, uid: String) -> Dictionary:
	if GrimItems.uid_of(host) == uid:
		return host
	for socket in GrimItems.sockets_of(host):
		var gem := GrimItems.socket_gem(socket)
		if GrimItems.uid_of(gem) == uid:
			return gem
	return host if GrimItems.uid_of(host) == uid else {}


func pick_up_uid(uid: String) -> void:
	var entry := GrimItems.find_pack(_you, uid)
	var item := GrimItems.item_of(entry)
	var size := Vector2(cell, cell)
	if not item.is_empty():
		size = Vector2(maxi(1, int(item.get("w", 1))) * cell, maxi(1, int(item.get("h", 1))) * cell)
		_start_hold({"kind": "pack", "uid": uid, "grab_x": 0, "grab_y": 0}, size, "click")
		return
	for slot in _slots.keys():
		var worn = _you.get("equipment", {}).get(slot)
		if typeof(worn) == TYPE_DICTIONARY and GrimItems.uid_of(worn) == uid:
			var well: Control = _slots[slot]
			_start_hold({"kind": "slot", "slot": slot, "uid": uid}, well.size if well else size, "click")
			return


func _start_hold(data: Dictionary, source_size: Vector2, mode: String) -> void:
	_hold = data.duplicate(true)
	_hold["mode"] = mode
	_hold["size"] = source_size
	_held_uid = str(data.get("uid", "")) if str(data.get("kind", "")) == "pack" else ""
	_held_slot = str(data.get("slot", "")) if str(data.get("kind", "")) == "slot" else ""
	_hide_tip()
	_paint_ghost()
	_dim_held_source()
	_hint.text = "Click or release to place. Right-click or Esc puts it back."


func _paint_ghost() -> void:
	if _ghost == null:
		return
	var item := _item_from_drag(_hold)
	if item.is_empty():
		_ghost.visible = false
		return
	var rarity := str(item.get("rarity", "common"))
	var box := _ghost.get_theme_stylebox("panel") as StyleBoxFlat
	if box:
		box.border_color = GrimItems.socket_color_for(item, false) if GrimItems.is_gem(item) else GameData.rarity_color(rarity)
	_ghost_art.texture = GameData.item_icon(item)
	var hold_size: Vector2 = _hold.get("size", Vector2(cell, cell))
	_ghost.custom_minimum_size = hold_size
	_ghost.size = hold_size
	_ghost.visible = true
	_follow_ghost()


func _follow_ghost() -> void:
	if _ghost == null or not _ghost.visible:
		return
	var mouse := get_global_mouse_position()
	_ghost.global_position = mouse - _ghost.size * 0.5


func _cancel_hold() -> void:
	_hold.clear()
	_press_data.clear()
	_held_uid = ""
	_held_slot = ""
	if _ghost:
		_ghost.visible = false
	_clear_drop_marks()
	_clear_highlights()
	_dim_held_source()
	if _hint:
		_hint.text = REST_HINT


func _dim_held_source() -> void:
	if _pack:
		for child in _pack.get_children():
			if child is PackItem:
				var piece := child as PackItem
				piece.modulate = Color(1, 1, 1, 0.22) if str(_hold.get("kind", "")) == "pack" and piece.uid == str(_hold.get("uid", "")) else Color.WHITE
	for slot in _slots.keys():
		var well: SlotWell = _slots[slot]
		if well == null:
			continue
		var dim := str(_hold.get("kind", "")) == "slot" and str(_hold.get("slot", "")) == str(slot)
		well.modulate = Color(1, 1, 1, 0.22) if dim else Color.WHITE


func can_drop(target: Control, data: Dictionary) -> bool:
	if typeof(data) != TYPE_DICTIONARY or str(data.get("kind", "")) == "":
		return false
	return _drop_ok(target, data)


func drop_on(target: Control, data: Dictionary) -> void:
	_clear_highlights()
	_drag.clear()
	if not _drop_ok(target, data):
		return
	_apply_drop(target, data)


func end_drag() -> void:
	_drag.clear()
	if str(_hold.get("mode", "")) == "drag":
		_cancel_hold()
	_clear_highlights()
	if _hold.is_empty():
		_hint.text = REST_HINT


func _drag_preview(data: Dictionary) -> Control:
	var item := _item_from_drag(data)
	var wrap := PanelContainer.new()
	var box := StyleBoxFlat.new()
	box.bg_color = Color(0.05, 0.04, 0.035, 0.92)
	box.border_color = GameData.rarity_color(str(item.get("rarity", "common")))
	if GrimItems.is_gem(item):
		box.border_color = GrimItems.socket_color_for(item, false)
	box.set_border_width_all(2)
	box.content_margin_left = 4
	box.content_margin_right = 4
	box.content_margin_top = 4
	box.content_margin_bottom = 4
	wrap.add_theme_stylebox_override("panel", box)
	var art := TextureRect.new()
	art.custom_minimum_size = Vector2(48, 48)
	art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	art.texture = GameData.item_icon(item)
	wrap.add_child(art)
	wrap.modulate = Color(1, 1, 1, 0.92)
	return wrap


func _item_from_drag(data: Dictionary) -> Dictionary:
	match str(data.get("kind", "")):
		"pack":
			return GrimItems.item_of(GrimItems.find_pack(_you, str(data.get("uid", ""))))
		"slot":
			var worn = _you.get("equipment", {}).get(str(data.get("slot", "")))
			return worn if typeof(worn) == TYPE_DICTIONARY else {}
		"socket":
			var host := GrimItems.host_by_uid(_you, str(data.get("host", "")))
			var sockets := GrimItems.sockets_of(host)
			var index := int(data.get("index", -1))
			if index >= 0 and index < sockets.size():
				return GrimItems.socket_gem(sockets[index])
	return {}


func _drop_ok(target: Control, data: Dictionary) -> bool:
	var kind := str(data.get("kind", ""))
	var item := _item_from_drag(data)
	if item.is_empty():
		return false
	if target is SocketPip:
		var pip := target as SocketPip
		if kind != "pack" or not GrimItems.is_gem(item):
			return false
		var host := GrimItems.host_by_uid(_you, pip.host_uid)
		var sockets := GrimItems.sockets_of(host)
		return pip.index >= 0 and pip.index < sockets.size() and GrimItems.socket_empty(sockets[pip.index])
	if target is SlotWell:
		var well := target as SlotWell
		if kind == "pack" and GrimItems.is_gem(item):
			var worn = _you.get("equipment", {}).get(well.slot)
			return typeof(worn) == TYPE_DICTIONARY and GrimItems.can_socket_into(item, worn)
		if kind == "pack":
			return GrimItems.item_fits_slot(item, well.slot)
		return false
	if target is PackItem:
		var host_item := (target as PackItem).item
		if kind == "pack" and GrimItems.is_gem(item) and GrimItems.uid_of(host_item) != str(data.get("uid", "")):
			return GrimItems.can_socket_into(item, host_item)
		if kind == "pack":
			return str(data.get("uid", "")) != GrimItems.uid_of(host_item)
		if kind == "slot" or kind == "socket":
			return true
		return false
	if target is PackCell:
		var cell_pos := target as PackCell
		if kind == "pack":
			return _pack_move_ok(str(data.get("uid", "")), cell_pos.cell_x - int(data.get("grab_x", 0)), cell_pos.cell_y - int(data.get("grab_y", 0)))
		if kind == "slot":
			return GrimItems.can_place(_you, item, cell_pos.cell_x, cell_pos.cell_y)
		if kind == "socket":
			return GrimItems.can_place(_you, item, cell_pos.cell_x, cell_pos.cell_y)
		return false
	if target is PackGrid:
		return kind in ["pack", "slot", "socket"]
	return false


func _pack_move_ok(uid: String, x: int, y: int) -> bool:
	var item := GrimItems.item_of(GrimItems.find_pack(_you, uid))
	if item.is_empty():
		return false
	if GrimItems.can_place(_you, item, x, y, uid):
		return true
	var hits := _occupants(item, x, y, uid)
	if hits.size() != 1:
		return false
	var other := GrimItems.item_of(hits[0])
	var entry := GrimItems.find_pack(_you, uid)
	var ax := int(entry.get("x", 0))
	var ay := int(entry.get("y", 0))
	var bx := int(hits[0].get("x", 0))
	var by := int(hits[0].get("y", 0))
	var stripped := _you.duplicate(true)
	var kept: Array = []
	for row in stripped.get("inventory", []):
		var held := GrimItems.item_of(row)
		if GrimItems.uid_of(held) == uid or GrimItems.uid_of(held) == GrimItems.uid_of(other):
			continue
		kept.append(row)
	stripped["inventory"] = kept
	return GrimItems.can_place(stripped, item, bx, by) and GrimItems.can_place(stripped, other, ax, ay)


func _occupants(item: Dictionary, x: int, y: int, ignore_uid: String) -> Array:
	var hits: Array = []
	var seen := {}
	var w := maxi(1, int(item.get("w", 1)))
	var h := maxi(1, int(item.get("h", 1)))
	for yy in range(y, y + h):
		for xx in range(x, x + w):
			var entry := GrimItems.pack_entry_at(_you, xx, yy, ignore_uid)
			if entry.is_empty():
				continue
			var other_uid := GrimItems.uid_of(GrimItems.item_of(entry))
			if seen.has(other_uid):
				continue
			seen[other_uid] = true
			hits.append(entry)
	return hits


func _apply_drop(target: Control, data: Dictionary) -> void:
	var kind := str(data.get("kind", ""))
	var item := _item_from_drag(data)
	if target is SocketPip:
		_socket_into(item, GrimItems.host_by_uid(_you, (target as SocketPip).host_uid), (target as SocketPip).index)
		return
	if target is SlotWell:
		var well := target as SlotWell
		if kind == "pack" and GrimItems.is_gem(item):
			var worn = _you.get("equipment", {}).get(well.slot)
			if typeof(worn) == TYPE_DICTIONARY:
				_socket_first_empty(item, worn)
			return
		if kind == "pack":
			Network.send_msg(GrimItems.equip_message(str(data.get("uid", "")), well.slot))
		return
	if target is PackItem:
		var host := target as PackItem
		if kind == "pack" and GrimItems.is_gem(item):
			_socket_first_empty(item, host.item)
			return
		if kind == "pack":
			Network.send_msg(GrimItems.move_message(str(data.get("uid", "")), host.origin.x, host.origin.y))
			return
		if kind == "slot":
			_unequip_to(str(data.get("slot", "")), host.origin.x, host.origin.y)
			return
		if kind == "socket":
			_unsocket_at(str(data.get("host", "")), int(data.get("index", -1)), host.origin.x, host.origin.y)
			return
	if target is PackCell:
		var spot := target as PackCell
		if kind == "pack":
			var x := spot.cell_x - int(data.get("grab_x", 0))
			var y := spot.cell_y - int(data.get("grab_y", 0))
			var moving := GrimItems.item_of(GrimItems.find_pack(_you, str(data.get("uid", ""))))
			var hits := _occupants(moving, x, y, str(data.get("uid", "")))
			if hits.size() == 1:
				Network.send_msg(GrimItems.move_message(str(data.get("uid", "")), int(hits[0].get("x", 0)), int(hits[0].get("y", 0))))
			else:
				Network.send_msg(GrimItems.move_message(str(data.get("uid", "")), x, y))
			return
		if kind == "slot":
			_unequip_to(str(data.get("slot", "")), spot.cell_x, spot.cell_y)
			return
		if kind == "socket":
			_unsocket_at(str(data.get("host", "")), int(data.get("index", -1)), spot.cell_x, spot.cell_y)
			return
	if target is PackGrid:
		var grid := target as PackGrid
		var local := grid.get_local_mouse_position()
		var cell_pos := _cell_at(local)
		if kind == "pack":
			Network.send_msg(GrimItems.move_message(str(data.get("uid", "")), cell_pos.x - int(data.get("grab_x", 0)), cell_pos.y - int(data.get("grab_y", 0))))
		elif kind == "slot":
			_unequip_to(str(data.get("slot", "")), cell_pos.x, cell_pos.y)
		elif kind == "socket":
			_unsocket_at(str(data.get("host", "")), int(data.get("index", -1)), cell_pos.x, cell_pos.y)


func apply_test_drop(data: Dictionary, target_kind: String, extra: Dictionary = {}) -> Dictionary:
	# Headless tests call the same drop rules the mouse uses.
	var before := Network._outbox.size()
	if target_kind == "slot":
		var well: SlotWell = _slots.get(str(extra.get("slot", "")))
		if well:
			drop_on(well, data)
	elif target_kind == "pack":
		var uid := str(extra.get("uid", ""))
		for child in _pack.get_children():
			if child is PackItem and (child as PackItem).uid == uid:
				drop_on(child, data)
				break
		if Network._outbox.size() == before:
			for child in _pack.get_children():
				if child is PackCell and (child as PackCell).cell_x == int(extra.get("x", -1)) and (child as PackCell).cell_y == int(extra.get("y", -1)):
					drop_on(child, data)
					break
	elif target_kind == "socket":
		_drop_socket_for_test(data, str(extra.get("host", "")), int(extra.get("index", -1)))
	if Network._outbox.size() <= before:
		return {}
	var parsed = JSON.parse_string(Network._outbox[Network._outbox.size() - 1])
	return parsed if typeof(parsed) == TYPE_DICTIONARY else {}


func _drop_socket_for_test(data: Dictionary, host_uid: String, index: int) -> void:
	for child in _pack.get_children():
		if child is PackItem:
			for pip in child.get_children():
				if pip is SocketPip and (pip as SocketPip).host_uid == host_uid and (pip as SocketPip).index == index:
					drop_on(pip, data)
					return
	for slot in _slots.keys():
		var well: SlotWell = _slots[slot]
		for pip in well.find_children("*", "", true, false):
			if pip is SocketPip and (pip as SocketPip).host_uid == host_uid and (pip as SocketPip).index == index:
				drop_on(pip, data)
				return


func _click_pack_item(uid: String, x: int, y: int) -> void:
	if _held_slot != "":
		_unequip_to(_held_slot, x, y)
		return
	if _held_uid != "" and _held_uid != uid:
		var held := GrimItems.item_of(GrimItems.find_pack(_you, _held_uid))
		var host := GrimItems.item_of(GrimItems.find_pack(_you, uid))
		if GrimItems.is_gem(held) and GrimItems.sockets_of(host).size() > 0:
			_socket_first_empty(held, host)
			return
		Network.send_msg(GrimItems.move_message(_held_uid, x, y))
		_held_uid = ""
		return
	_held_uid = uid
	_held_slot = ""
	refresh(_you)


func _click_slot(slot: String) -> void:
	if _held_uid != "":
		var held := GrimItems.item_of(GrimItems.find_pack(_you, _held_uid))
		var worn = _you.get("equipment", {}).get(slot)
		if GrimItems.is_gem(held) and typeof(worn) == TYPE_DICTIONARY:
			_socket_first_empty(held, worn)
			return
		Network.send_msg(GrimItems.equip_message(_held_uid, slot))
		_held_uid = ""
		refresh(_you)
		return
	var item = _you.get("equipment", {}).get(slot)
	if typeof(item) == TYPE_DICTIONARY:
		_held_slot = slot
		_held_uid = ""


func _pack_item_right(uid: String) -> void:
	var item := GrimItems.item_of(GrimItems.find_pack(_you, uid))
	if int(item.get("maxCharges", 0)) > 0:
		return
	var slot := GrimItems.default_slot(item)
	if slot != "":
		Network.send_msg(GrimItems.equip_message(uid, slot))


func _slot_right(slot: String) -> void:
	if slot.begins_with("flask"):
		Network.send_msg(GrimItems.flask_message(slot))
	else:
		var item = _you.get("equipment", {}).get(slot)
		if typeof(item) == TYPE_DICTIONARY:
			var spot := GrimItems.find_free(_you, item)
			if spot.x >= 0:
				Network.send_msg(GrimItems.unequip_message(slot, spot.x, spot.y))


func _unequip_to(slot: String, x: int, y: int) -> void:
	Network.send_msg(GrimItems.unequip_message(slot, x, y))
	_held_slot = ""


func _socket_first_empty(gem: Dictionary, host: Dictionary) -> void:
	var index := GrimItems.first_empty_socket(host)
	if index < 0:
		_hint.text = "That item has no empty socket."
		return
	_socket_into(gem, host, index)


func _socket_into(gem: Dictionary, host: Dictionary, index: int) -> void:
	if gem.is_empty() or host.is_empty():
		return
	var sockets := GrimItems.sockets_of(host)
	if index < 0 or index >= sockets.size():
		_hint.text = "That socket is not there."
		return
	if not GrimItems.socket_empty(sockets[index]):
		_hint.text = "That socket is already full."
		return
	Network.send_msg(GrimItems.socket_message(GrimItems.uid_of(gem), GrimItems.uid_of(host), index))
	_held_uid = ""
	_hint.text = "Socketing %s into %s." % [str(gem.get("name", "gem")), str(host.get("name", "gear"))]


func _unsocket(host: Dictionary, index: int) -> void:
	var gem := GrimItems.socket_gem(GrimItems.sockets_of(host)[index]) if index >= 0 and index < GrimItems.sockets_of(host).size() else {}
	if gem.is_empty():
		return
	var spot := GrimItems.find_free(_you, gem)
	if spot.x < 0:
		_hint.text = "Your pack is full."
		_hud_notice("Your pack is full.")
		return
	_unsocket_at(GrimItems.uid_of(host), index, spot.x, spot.y)


func _unsocket_at(host_uid: String, index: int, x: int, y: int) -> void:
	var host := GrimItems.host_by_uid(_you, host_uid)
	var sockets := GrimItems.sockets_of(host)
	if index < 0 or index >= sockets.size():
		return
	var gem := GrimItems.socket_gem(sockets[index])
	if gem.is_empty():
		return
	if not GrimItems.can_place(_you, gem, x, y):
		_hint.text = "That pack space is taken."
		return
	Network.send_msg(GrimItems.unsocket_message(host_uid, index, x, y))
	_hint.text = "Unsocketing %s." % str(gem.get("name", "gem"))


func _hud_notice(text: String) -> bool:
	var hud := get_parent()
	while hud and not hud.has_method("show_notice"):
		hud = hud.get_parent()
	if hud and hud.has_method("show_notice"):
		hud.show_notice(text)
		return true
	return false


func _held_gem() -> Dictionary:
	if _held_uid == "":
		return {}
	var held := GrimItems.item_of(GrimItems.find_pack(_you, _held_uid))
	return held if GrimItems.is_gem(held) else {}


func _paint_sockets(host_ctrl: Control, item: Dictionary) -> void:
	var sockets := GrimItems.sockets_of(item)
	if sockets.is_empty() or item.is_empty():
		return
	var cols := GrimItems.socket_columns(item)
	var rows := maxi(1, int(ceil(float(sockets.size()) / float(cols))))
	var board := SocketBoard.new()
	board.name = "SocketRow"
	board.host_uid = GrimItems.uid_of(item)
	board.item = item
	board.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if _alt_sockets:
		board.set_anchors_preset(Control.PRESET_FULL_RECT)
		board.offset_left = -4
		board.offset_top = -4
		board.offset_right = 4
		board.offset_bottom = 4
	else:
		board.anchor_left = 0.08
		board.anchor_right = 0.92
		board.anchor_top = 0.28
		board.anchor_bottom = 0.92
	host_ctrl.add_child(board)
	board.layout_pips(self, cols, rows, _alt_sockets)
	_paint_links(host_ctrl, item)


func _paint_links(_btn: Control, _item: Dictionary) -> void:
	pass


func _mark_drop_targets() -> void:
	_clear_highlights()
	if _drag.is_empty():
		return
	var item := _item_from_drag(_drag)
	for slot in _slots.keys():
		var well: SlotWell = _slots[slot]
		if _drop_ok(well, _drag):
			well.set_highlight(true, true)
			_highlights.append(well)
		elif str(_drag.get("kind", "")) == "pack" and not GrimItems.is_gem(item):
			well.set_highlight(true, false)
			_highlights.append(well)
	if GrimItems.is_gem(item):
		_hint.text = "Drop the gem onto an empty socket."
	elif str(_drag.get("kind", "")) == "slot":
		_hint.text = "Drop the gear into the pack."
	elif str(_drag.get("kind", "")) == "socket":
		_hint.text = "Drop the gem in the pack."


func _clear_highlights() -> void:
	for node in _highlights:
		if is_instance_valid(node) and node.has_method("set_highlight"):
			node.set_highlight(false, false)
	_highlights.clear()


func _cell_at(pos: Vector2) -> Vector2i:
	return Vector2i(int(pos.x / (cell + gap)), int(pos.y / (cell + gap)))


func _show_tip(item: Dictionary) -> void:
	if item.is_empty() or not _hold.is_empty():
		_hide_tip()
		return
	var card := GrimItems.tooltip_card(item)
	var rarity := str(card.get("rarity", item.get("rarity", "common")))
	_tip_name.text = str(card.get("name", item.get("name", "Item")))
	_tip_name.modulate = GameData.rarity_color(rarity)
	_tip_tier.text = str(card.get("tier", GrimItems.rarity_label(rarity).to_upper()))
	_tip_tier.modulate = GameData.rarity_color(rarity)
	var body: PackedStringArray = []
	for line in card.get("body", []):
		body.append(str(line))
	_tip_body.text = "\n".join(body)
	_tip_body.modulate = Color("#f0e6d4")
	for child in _tip_board.get_children():
		_tip_board.remove_child(child)
		child.free()
	if GrimItems.sockets_of(item).size() > 0:
		_tip_board.visible = true
		_tip_board.custom_minimum_size = Vector2(168, 84)
		var board := SocketBoard.new()
		board.item = item
		board.host_uid = GrimItems.uid_of(item)
		board.set_anchors_preset(Control.PRESET_FULL_RECT)
		_tip_board.add_child(board)
		board.layout_pips(self, GrimItems.socket_columns(item), maxi(1, int(ceil(float(GrimItems.sockets_of(item).size()) / float(GrimItems.socket_columns(item))))), true)
	else:
		_tip_board.visible = false
		_tip_board.custom_minimum_size = Vector2.ZERO
	_tip.visible = true
	_place_tip()


func _hide_tip() -> void:
	_tip.visible = false


func _place_tip() -> void:
	if _tip == null or not _tip.visible:
		return
	_tip.reset_size()
	var view := get_viewport().get_visible_rect().size
	var mouse := get_viewport().get_mouse_position()
	if _pinned_tip_uid != "":
		var pinned := item_global_center(_pinned_tip_uid)
		if pinned != Vector2.ZERO:
			mouse = pinned
	var tip_size := _tip.size
	if tip_size.x < 8.0:
		tip_size = Vector2(260, 120)
	var pos := mouse + Vector2(18, 18)
	if pos.x + tip_size.x > view.x - 8.0:
		pos.x = mouse.x - tip_size.x - 14.0
	if pos.y + tip_size.y > view.y - 8.0:
		pos.y = mouse.y - tip_size.y - 14.0
	pos.x = clampf(pos.x, 8.0, maxf(8.0, view.x - tip_size.x - 8.0))
	pos.y = clampf(pos.y, 8.0, maxf(8.0, view.y - tip_size.y - 8.0))
	_tip.global_position = pos


func _hover_under_mouse() -> void:
	if not visible or not _hold.is_empty():
		_hide_tip()
		return
	if _pinned_tip_uid != "":
		_show_tip(_item_by_uid(_pinned_tip_uid))
		return
	var item := _item_under_mouse()
	if item.is_empty():
		_hide_tip()
	else:
		_show_tip(item)


func _item_under_mouse() -> Dictionary:
	var mouse := get_global_mouse_position()
	if _pack:
		for child in _pack.get_children():
			if not (child is PackItem):
				continue
			var piece := child as PackItem
			for pip in piece.find_children("*", "", true, false):
				if pip is SocketPip and (pip as Control).get_global_rect().has_point(mouse):
					var gem := (pip as SocketPip).gem
					return gem if not gem.is_empty() else piece.item
			if piece.get_global_rect().has_point(mouse):
				return piece.item
	for slot in _slots.keys():
		var well: SlotWell = _slots[slot]
		if well == null:
			continue
		for pip in well.find_children("*", "", true, false):
			if pip is SocketPip and (pip as Control).get_global_rect().has_point(mouse):
				var gem := (pip as SocketPip).gem
				return gem if not gem.is_empty() else well.item
		if well.get_global_rect().has_point(mouse) and not well.item.is_empty():
			return well.item
	return {}


func _drop_target_at_mouse() -> Control:
	var mouse := get_global_mouse_position()
	if _pack:
		for child in _pack.get_children():
			if child is PackItem:
				for pip in (child as PackItem).find_children("*", "", true, false):
					if pip is SocketPip and (pip as Control).get_global_rect().has_point(mouse):
						return pip as Control
				if (child as Control).get_global_rect().has_point(mouse):
					return child as Control
		for child in _pack.get_children():
			if child is PackCell and (child as Control).get_global_rect().has_point(mouse):
				return child as Control
		if _pack.get_global_rect().has_point(mouse):
			return _pack
	for slot in _slots.keys():
		var well: SlotWell = _slots[slot]
		if well == null:
			continue
		for pip in well.find_children("*", "", true, false):
			if pip is SocketPip and (pip as Control).get_global_rect().has_point(mouse):
				return pip as Control
		if well.get_global_rect().has_point(mouse):
			return well
	return null


func _try_drop_at_mouse() -> void:
	if _hold.is_empty():
		return
	var target := _drop_target_at_mouse()
	if target == null:
		return
	if not _drop_ok(target, _hold):
		_hint.text = "That spot cannot take this item."
		return
	var data := _hold.duplicate(true)
	_cancel_hold()
	drop_on(target, data)


func _update_live_marks() -> void:
	_clear_drop_marks()
	if _hold.is_empty():
		return
	var item := _item_from_drag(_hold)
	if item.is_empty() or _pack == null:
		return
	var local := _pack.get_local_mouse_position()
	var cell_pos := _cell_at(local)
	var grab_x := int(_hold.get("grab_x", 0))
	var grab_y := int(_hold.get("grab_y", 0))
	var origin := Vector2i(cell_pos.x - grab_x, cell_pos.y - grab_y)
	var w := maxi(1, int(item.get("w", 1)))
	var h := maxi(1, int(item.get("h", 1)))
	var kind := "bad"
	if str(_hold.get("kind", "")) == "pack" and GrimItems.is_gem(item):
		kind = "socket"
	elif GrimItems.can_place(_you, item, origin.x, origin.y, str(_hold.get("uid", "")) if str(_hold.get("kind", "")) == "pack" else ""):
		kind = "ok"
	elif str(_hold.get("kind", "")) == "pack" and _pack_move_ok(str(_hold.get("uid", "")), origin.x, origin.y):
		kind = "swap"
	var color := Color(0.82, 0.22, 0.18, 0.55)
	if kind == "ok":
		color = Color(0.28, 0.72, 0.32, 0.55)
	elif kind == "swap":
		color = Color(0.86, 0.62, 0.18, 0.55)
	elif kind == "socket":
		color = Color(0.9, 0.76, 0.32, 0.55)
	for yy in range(origin.y, origin.y + h):
		for xx in range(origin.x, origin.x + w):
			if xx < 0 or yy < 0 or xx >= GrimItems.GRID_COLS or yy >= GrimItems.GRID_ROWS:
				continue
			for child in _pack.get_children():
				if child is PackCell and (child as PackCell).cell_x == xx and (child as PackCell).cell_y == yy:
					(child as PackCell).set_drop_tint(color)
					_drop_marks.append(child)
					break
	var target := _drop_target_at_mouse()
	if target is SlotWell:
		var well := target as SlotWell
		well.set_highlight(true, _drop_ok(well, _hold))
		_highlights.append(well)
	elif target is SocketPip:
		var pip := target as SocketPip
		pip.modulate = Color(1.2, 1.1, 0.6) if _drop_ok(pip, _hold) else Color(1, 0.4, 0.4)


func _clear_drop_marks() -> void:
	for mark in _drop_marks:
		if is_instance_valid(mark) and mark is PackCell:
			(mark as PackCell).set_drop_tint(Color(0, 0, 0, 0))
		elif is_instance_valid(mark):
			mark.queue_free()
	_drop_marks.clear()
	for slot in _slots.keys():
		var well: SlotWell = _slots[slot]
		if well:
			well.set_highlight(false, false)


func _process(_dt: float) -> void:
	if not visible:
		return
	_follow_ghost()
	if not _hold.is_empty():
		_hide_tip()
		_update_live_marks()
	else:
		_hover_under_mouse()
		_place_tip()


func _input(event: InputEvent) -> void:
	if not visible:
		return
	if event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE and not _hold.is_empty():
		_cancel_hold()
		get_viewport().set_input_as_handled()
		return
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_RIGHT and not _hold.is_empty():
		_cancel_hold()
		get_viewport().set_input_as_handled()
		return
	if event is InputEventMouseMotion:
		_pinned_tip_uid = ""
	if event is InputEventMouseMotion and str(_press_data.get("mode", "")) == "press":
		if get_global_mouse_position().distance_to(_press_data.get("start", Vector2.ZERO)) > 5.0:
			_start_hold(_press_data, _press_size, "drag")
			_press_data.clear()
		return
	if event is InputEventMouseButton and not event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		if str(_press_data.get("mode", "")) == "press":
			_start_hold(_press_data, _press_size, "click")
			_press_data.clear()
			get_viewport().set_input_as_handled()
			return
		if not _hold.is_empty() and (str(_hold.get("mode", "")) == "drag" or bool(_hold.get("placing", false))):
			_try_drop_at_mouse()
			get_viewport().set_input_as_handled()


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED and visible and not _fitting:
		_fit_from_hud()
	elif what == NOTIFICATION_DRAG_END:
		end_drag()


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.keycode == KEY_ALT:
		_alt_sockets = event.pressed
		if visible:
			_painted_sig = ""
			refresh(_you)
	elif event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE and not _hold.is_empty():
		_cancel_hold()


func doll_slot_rect(slot: String) -> Rect2:
	var well: Control = _slots.get(slot)
	if well == null:
		return Rect2()
	return Rect2(well.position, well.size)


class StatuePair extends Control:
	func _draw() -> void:
		_statue(Vector2(size.x * 0.08, size.y * 0.08), size.y * 0.84, false)
		_statue(Vector2(size.x * 0.78, size.y * 0.08), size.y * 0.84, true)

	func _statue(origin: Vector2, height: float, flip: bool) -> void:
		var w := height * 0.42
		var dir := -1.0 if flip else 1.0
		var cx := origin.x + w * 0.5
		var ink := Color(0.08, 0.07, 0.055, 0.55)
		var edge := Color(0.35, 0.29, 0.22, 0.55)
		draw_circle(Vector2(cx, origin.y + height * 0.12), height * 0.08, ink)
		draw_rect(Rect2(cx - w * 0.28, origin.y + height * 0.22, w * 0.56, height * 0.38), ink)
		draw_rect(Rect2(cx - w * 0.38, origin.y + height * 0.58, w * 0.76, height * 0.16), ink)
		draw_rect(Rect2(cx - w * 0.46, origin.y + height * 0.76, w * 0.92, height * 0.06), Color("#1a1612"))
		draw_line(Vector2(cx + dir * w * 0.1, origin.y + height * 0.34), Vector2(cx + dir * w * 0.42, origin.y + height * 0.42), edge, 2.0)


class PackGrid extends Control:
	var panel: GrimInventoryPanel

	func _can_drop_data(_at: Vector2, data: Variant) -> bool:
		return panel != null and panel.can_drop(self, data)

	func _drop_data(_at: Vector2, data: Variant) -> void:
		if panel:
			panel.drop_on(self, data)


class PackCell extends Control:
	var panel: GrimInventoryPanel
	var cell_x := 0
	var cell_y := 0
	var _hot := false
	var _drop := Color(0, 0, 0, 0)

	func set_drop_tint(color: Color) -> void:
		_drop = color
		queue_redraw()

	func _draw() -> void:
		var rect := Rect2(Vector2.ZERO, size)
		draw_rect(rect, Color("#070605"))
		draw_rect(rect.grow(-1), Color("#121016"))
		draw_rect(Rect2(1, 1, size.x - 2, size.y * 0.32), Color(1, 0.86, 0.62, 0.08))
		if _drop.a > 0.01:
			draw_rect(rect.grow(-2), _drop)
		var border := Color("#e0c080") if _hot or _drop.a > 0.01 else Color("#a68448")
		draw_rect(rect, border, false, 1.0)
		draw_line(Vector2(1, 1), Vector2(size.x - 1, 1), Color("#e0c080"), 1.0)
		draw_line(Vector2(1, 1), Vector2(1, size.y - 1), Color("#c4a46a"), 1.0)

	func _can_drop_data(_at: Vector2, data: Variant) -> bool:
		var ok: bool = panel != null and panel.can_drop(self, data)
		_hot = ok
		queue_redraw()
		return ok

	func _drop_data(_at: Vector2, data: Variant) -> void:
		_hot = false
		queue_redraw()
		if panel:
			panel.drop_on(self, data)

	func _notification(what: int) -> void:
		if what == NOTIFICATION_DRAG_END or what == NOTIFICATION_MOUSE_EXIT:
			_hot = false
			queue_redraw()

	func _gui_input(event: InputEvent) -> void:
		if panel == null:
			return
		if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
			if panel.holding_item() and str(panel._hold.get("mode", "")) == "click":
				panel._hold["placing"] = true


class PackItem extends Control:
	var panel: GrimInventoryPanel
	var uid := ""
	var item: Dictionary = {}
	var origin := Vector2i.ZERO

	func paint() -> void:
		for child in get_children():
			remove_child(child)
			child.free()
		var art := TextureRect.new()
		art.mouse_filter = Control.MOUSE_FILTER_IGNORE
		art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		art.texture = GameData.item_icon(item)
		art.set_anchors_preset(Control.PRESET_FULL_RECT)
		art.offset_left = 3
		art.offset_top = 3
		art.offset_right = -3
		art.offset_bottom = -3
		add_child(art)
		var qty := int(item.get("qty", 1))
		if qty > 1:
			var label := Label.new()
			label.text = str(qty)
			label.mouse_filter = Control.MOUSE_FILTER_IGNORE
			label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
			GameData.apply_font(label, 12)
			label.modulate = Color.WHITE
			label.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
			label.offset_left = -28
			label.offset_top = -16
			label.offset_right = -3
			label.offset_bottom = -1
			add_child(label)
		if panel:
			panel._paint_sockets(self, item)
		queue_redraw()

	func _draw() -> void:
		var rarity := str(item.get("rarity", "common"))
		var border := GameData.rarity_color(rarity)
		var fill := Color(0.03, 0.027, 0.024, 0.45)
		if rarity == "magic":
			fill = Color(0.03, 0.04, 0.06, 0.5)
		elif rarity == "rare":
			fill = Color(0.06, 0.05, 0.024, 0.5)
		elif rarity == "unique":
			fill = Color(0.06, 0.03, 0.016, 0.52)
		draw_rect(Rect2(Vector2.ZERO, size), fill)
		draw_rect(Rect2(Vector2.ZERO, size), border, false, 2.0)
		draw_rect(Rect2(Vector2.ZERO, size).grow(1), Color(border, 0.28), false, 2.0)

	func _gui_input(event: InputEvent) -> void:
		if panel == null:
			return
		if event is InputEventMouseButton and event.pressed:
			if event.button_index == MOUSE_BUTTON_LEFT:
				var grab := Vector2i(int(event.position.x / (panel.cell + panel.gap)), int(event.position.y / (panel.cell + panel.gap)))
				panel.press_item({"kind": "pack", "uid": uid, "grab_x": grab.x, "grab_y": grab.y}, size)
				accept_event()
			elif event.button_index == MOUSE_BUTTON_RIGHT:
				if panel.holding_item():
					panel._cancel_hold()
				else:
					panel._pack_item_right(uid)
				accept_event()

	func _mouse_enter() -> void:
		if panel and not panel.holding_item():
			panel._show_tip(item)

	func _mouse_exit() -> void:
		if panel and not panel.holding_item():
			panel._hide_tip()


class SlotWell extends Control:
	var panel: GrimInventoryPanel
	var slot := ""
	var item: Dictionary = {}
	var _ok := false
	var _bad := false

	func paint(next: Dictionary) -> void:
		item = next
		for child in get_children():
			remove_child(child)
			child.free()
		if item.is_empty():
			var mark := TextureRect.new()
			mark.name = "Watermark"
			mark.mouse_filter = Control.MOUSE_FILTER_IGNORE
			mark.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			mark.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			mark.texture = GameData.slot_icon(slot)
			mark.modulate = Color(0.78, 0.7, 0.52, 0.28)
			mark.set_anchors_preset(Control.PRESET_FULL_RECT)
			mark.offset_left = 6
			mark.offset_top = 6
			mark.offset_right = -6
			mark.offset_bottom = -6
			add_child(mark)
		else:
			var art := TextureRect.new()
			art.mouse_filter = Control.MOUSE_FILTER_IGNORE
			art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			art.texture = GameData.item_icon(item)
			art.set_anchors_preset(Control.PRESET_FULL_RECT)
			art.offset_left = 3
			art.offset_top = 3
			art.offset_right = -3
			art.offset_bottom = -3
			add_child(art)
			if panel:
				panel._paint_sockets(self, item)
		queue_redraw()

	func set_highlight(on: bool, ok: bool) -> void:
		_ok = on and ok
		_bad = on and not ok
		modulate = Color(1, 1, 1, 0.45) if _bad else Color.WHITE
		queue_redraw()

	func _draw() -> void:
		var rect := Rect2(Vector2.ZERO, size)
		draw_rect(rect, Color("#070605"))
		draw_rect(rect.grow(-1), Color("#121016"))
		var border := Color("#e0c080") if _ok else Color("#a68448")
		if not item.is_empty():
			border = GameData.rarity_color(str(item.get("rarity", "common")))
		draw_rect(rect, border, false, 2.0 if not item.is_empty() else 1.0)
		if _ok:
			draw_rect(rect.grow(-2), Color(0.88, 0.75, 0.5, 0.18))

	func _gui_input(event: InputEvent) -> void:
		if panel == null:
			return
		if event is InputEventMouseButton and event.pressed:
			if event.button_index == MOUSE_BUTTON_LEFT:
				if panel.holding_item() and str(panel._hold.get("mode", "")) == "click":
					panel._hold["placing"] = true
				elif not item.is_empty():
					panel.press_item({"kind": "slot", "slot": slot, "uid": GrimItems.uid_of(item)}, size)
				accept_event()
			elif event.button_index == MOUSE_BUTTON_RIGHT:
				if panel.holding_item():
					panel._cancel_hold()
				else:
					panel._slot_right(slot)
				accept_event()

	func _mouse_enter() -> void:
		if panel and not item.is_empty() and not panel.holding_item():
			panel._show_tip(item)

	func _mouse_exit() -> void:
		if panel and not panel.holding_item():
			panel._hide_tip()


class SocketBoard extends Control:
	var host_uid := ""
	var item: Dictionary = {}

	func layout_pips(panel: GrimInventoryPanel, cols: int, rows: int, large: bool) -> void:
		for child in get_children():
			remove_child(child)
			child.free()
		var sockets := GrimItems.sockets_of(item)
		queue_redraw()
		for i in sockets.size():
			var pip := SocketPip.new()
			pip.panel = panel
			pip.host_uid = host_uid
			pip.index = i
			pip.gem = GrimItems.socket_gem(sockets[i])
			pip.mouse_filter = Control.MOUSE_FILTER_STOP
			var col := i % cols
			var row := int(i / cols)
			var pip_size := 18.0 if large else maxf(11.0, minf(size.x, size.y) * 0.28)
			if size.x < 4.0:
				pip_size = 16.0 if large else 12.0
			pip.size = Vector2(pip_size, pip_size)
			pip.custom_minimum_size = pip.size
			var cx := (float(col) + 0.5) / float(cols) * maxf(size.x, 8.0)
			var cy := (float(row) + 0.5) / float(rows) * maxf(size.y, 8.0)
			pip.position = Vector2(cx - pip_size * 0.5, cy - pip_size * 0.5)
			add_child(pip)
		resized.connect(func():
			_relayout(cols, rows, large)
		, CONNECT_ONE_SHOT)

	func _relayout(cols: int, rows: int, large: bool) -> void:
		var i := 0
		for child in get_children():
			if not (child is SocketPip):
				continue
			var pip := child as SocketPip
			var col := i % cols
			var row := int(i / cols)
			var pip_size := 18.0 if large else maxf(11.0, minf(size.x, size.y) * 0.28)
			pip.size = Vector2(pip_size, pip_size)
			var cx := (float(col) + 0.5) / float(cols) * size.x
			var cy := (float(row) + 0.5) / float(rows) * size.y
			pip.position = Vector2(cx - pip_size * 0.5, cy - pip_size * 0.5)
			i += 1
		queue_redraw()

	func _draw() -> void:
		var sockets := GrimItems.sockets_of(item)
		if sockets.is_empty():
			return
		var cols := GrimItems.socket_columns(item)
		var rows := maxi(1, int(ceil(float(sockets.size()) / float(cols))))
		for group in item.get("links", []):
			if typeof(group) != TYPE_ARRAY:
				continue
			for i in range(group.size() - 1):
				var a := int(group[i])
				var b := int(group[i + 1])
				var pa := Vector2((float(a % cols) + 0.5) / float(cols) * size.x, (float(int(a / cols)) + 0.5) / float(rows) * size.y)
				var pb := Vector2((float(b % cols) + 0.5) / float(cols) * size.x, (float(int(b / cols)) + 0.5) / float(rows) * size.y)
				draw_line(pa, pb, Color("#e0c080"), 2.0)


class SocketPip extends Control:
	var panel: GrimInventoryPanel
	var host_uid := ""
	var index := 0
	var gem: Dictionary = {}

	func _draw() -> void:
		var empty := gem.is_empty()
		var color := GrimItems.socket_color_for(gem, empty)
		var rect := Rect2(Vector2.ZERO, size)
		if str(gem.get("gemKind", "")) == "support" and not empty:
			draw_set_transform(size * 0.5, PI * 0.25, Vector2.ONE)
			draw_rect(Rect2(-size * 0.38, size * 0.76), color)
			draw_rect(Rect2(-size * 0.38, size * 0.76), Color("#d5dde6"), false, 2.0)
			draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		else:
			draw_circle(size * 0.5, minf(size.x, size.y) * 0.42, Color("#070605") if empty else color)
			draw_arc(size * 0.5, minf(size.x, size.y) * 0.42, 0, TAU, 20, Color("#e7c56a") if not empty else Color("#c4b49a"), 2.0)

	func _gui_input(event: InputEvent) -> void:
		if panel == null:
			return
		if event is InputEventMouseButton and event.pressed:
			if event.button_index == MOUSE_BUTTON_RIGHT:
				if panel.holding_item():
					panel._cancel_hold()
				elif not gem.is_empty():
					panel._unsocket(GrimItems.host_by_uid(panel._you, host_uid), index)
				accept_event()
			elif event.button_index == MOUSE_BUTTON_LEFT:
				if panel.holding_item() and str(panel._hold.get("mode", "")) == "click":
					panel._hold["placing"] = true
				elif not gem.is_empty():
					panel.press_item({"kind": "socket", "host": host_uid, "index": index, "uid": GrimItems.uid_of(gem)}, size)
				accept_event()

	func _mouse_enter() -> void:
		if panel == null or panel.holding_item():
			return
		if not gem.is_empty():
			panel._show_tip(gem)
		else:
			panel._show_tip(GrimItems.host_by_uid(panel._you, host_uid))

	func _mouse_exit() -> void:
		if panel and not panel.holding_item():
			panel._hide_tip()
