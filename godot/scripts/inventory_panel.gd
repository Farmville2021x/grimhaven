class_name GrimInventoryPanel
extends Control

signal closed

var cell := 32.0
var gap := 3.0

var _you: Dictionary = {}
var _held_uid := ""
var _held_slot := ""
var _tip: PanelContainer
var _tip_label: Label
var _gold: Label
var _pack: Control
var _slots: Dictionary = {}
var _hint: Label
var _shell: PanelContainer
var _frame: TextureRect
var _doll: Control
var _flask_row: HBoxContainer
var _banner: PanelContainer


func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	GameData.apply_theme(self)
	_frame = TextureRect.new()
	_frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_frame.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_frame.stretch_mode = TextureRect.STRETCH_SCALE
	_frame.texture = _ui_tex("inventory-frame.png")
	add_child(_frame)

	_shell = PanelContainer.new()
	_shell.mouse_filter = Control.MOUSE_FILTER_STOP
	var iron := StyleBoxTexture.new()
	iron.texture = _ui_tex("ui-dark-iron.png")
	iron.content_margin_left = 56
	iron.content_margin_right = 56
	iron.content_margin_top = 78
	iron.content_margin_bottom = 56
	_shell.add_theme_stylebox_override("panel", iron)
	add_child(_shell)

	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 8)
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
	title.text = "INVENTORY"
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	GameData.apply_font(title, 18)
	title.modulate = Color("#f6e2a8")
	head.add_child(title)
	_gold = Label.new()
	GameData.apply_font(_gold, 14)
	_gold.modulate = Color("#f0d78a")
	head.add_child(_gold)
	var close := Button.new()
	close.text = "×"
	close.custom_minimum_size = Vector2(28, 28)
	GameData.style_button(close)
	close.pressed.connect(func(): hide_panel())
	head.add_child(close)

	_doll = _build_doll()
	root.add_child(_doll)
	_pack = Control.new()
	_pack.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(_pack)

	_hint = Label.new()
	_hint.text = "Click a gem, then click gear or a socket. Right-click a filled socket to unsocket."
	_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	GameData.apply_font(_hint, 12)
	_hint.modulate = Color("#a89880")
	root.add_child(_hint)

	_tip = PanelContainer.new()
	_tip.visible = false
	_tip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tip.add_theme_stylebox_override("panel", GameData.panel_box())
	_tip.z_index = 20
	add_child(_tip)
	_tip_label = Label.new()
	_tip_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_tip_label.custom_minimum_size = Vector2(240, 0)
	GameData.apply_font(_tip_label, 14)
	_tip.add_child(_tip_label)
	fit_to_view(get_viewport().get_visible_rect().size, 0.0)


func show_panel(you: Dictionary) -> void:
	visible = true
	fit_to_view(get_viewport().get_visible_rect().size, 0.0)
	refresh(you)


func fit_to_view(view: Vector2, mana_top: float) -> void:
	var limit := view.y - 16.0
	if mana_top > 0.0:
		limit = minf(limit, mana_top - 16.0)
	var size := 32.0
	while size > 14.0:
		cell = size
		gap = maxf(2.0, roundf(size * 3.0 / 32.0))
		var width := minf(view.x * 0.46, view.x - 32.0)
		var height := _panel_height()
		if height + 64.0 <= limit - 16.0 and width >= _panel_width():
			break
		size -= 1.0
	_apply_scale()
	var panel := Vector2(_panel_width(), _panel_height())
	self.size = panel
	position = Vector2(view.x - panel.x - 16.0, 16.0 + 14.0)
	_shell.position = Vector2.ZERO
	_shell.size = panel
	_frame.position = Vector2(-24, -14)
	_frame.size = panel + Vector2(48, 64)


func _panel_width() -> float:
	return GrimItems.GRID_COLS * cell + (GrimItems.GRID_COLS - 1) * gap + cell * 56.0 / 32.0 * 2.0


func _panel_height() -> float:
	var pad := cell * (78.0 + 56.0) / 32.0
	return pad + cell * 0.9 + cell * 4.6 + 8.0 + cell * 1.45 + GrimItems.GRID_ROWS * cell + (GrimItems.GRID_ROWS - 1) * gap + 36.0


func _apply_scale() -> void:
	var iron := _shell.get_theme_stylebox("panel")
	if iron is StyleBoxTexture:
		var box := iron as StyleBoxTexture
		box.content_margin_left = cell * 56.0 / 32.0
		box.content_margin_right = cell * 56.0 / 32.0
		box.content_margin_top = cell * 78.0 / 32.0
		box.content_margin_bottom = cell * 56.0 / 32.0
	_pack.custom_minimum_size = Vector2(GrimItems.GRID_COLS * cell + (GrimItems.GRID_COLS - 1) * gap, GrimItems.GRID_ROWS * cell + (GrimItems.GRID_ROWS - 1) * gap)
	if _doll:
		_doll.custom_minimum_size = Vector2(_panel_width() - cell * 3.5, cell * 4.6)
	if _flask_row:
		_flask_row.custom_minimum_size = Vector2(0, cell * 1.45)
	for slot in _slots.keys():
		var btn: Button = _slots[slot]
		if str(slot).begins_with("flask"):
			btn.custom_minimum_size = Vector2(cell * 1.15, cell * 1.45)
		elif str(slot) == "mainHand" or str(slot) == "offHand":
			btn.custom_minimum_size = Vector2(cell * 1.45, cell * 3.4)
		elif str(slot) == "body":
			btn.custom_minimum_size = Vector2(cell * 1.85, cell * 2.2)
		else:
			btn.custom_minimum_size = Vector2(cell * 0.95, cell * 0.95)


func hide_panel() -> void:
	visible = false
	_held_uid = ""
	_held_slot = ""
	_hide_tip()
	closed.emit()


func refresh(you: Dictionary) -> void:
	_you = you
	_gold.text = "%d gold" % GrimItems.gold_of(you)
	_paint_doll()
	_paint_pack()


func _build_doll() -> Control:
	var wrap := VBoxContainer.new()
	wrap.custom_minimum_size = Vector2(280, 180)
	var row1 := HBoxContainer.new()
	row1.alignment = BoxContainer.ALIGNMENT_CENTER
	row1.add_theme_constant_override("separation", 6)
	wrap.add_child(row1)
	row1.add_child(_slot_button("mainHand", Vector2(52, 120)))
	var mid := VBoxContainer.new()
	mid.add_theme_constant_override("separation", 4)
	row1.add_child(mid)
	var top := HBoxContainer.new()
	top.alignment = BoxContainer.ALIGNMENT_CENTER
	top.add_theme_constant_override("separation", 4)
	mid.add_child(top)
	top.add_child(_slot_button("helmet", Vector2(36, 36)))
	top.add_child(_slot_button("amulet", Vector2(36, 36)))
	var rings := HBoxContainer.new()
	rings.alignment = BoxContainer.ALIGNMENT_CENTER
	rings.add_theme_constant_override("separation", 4)
	mid.add_child(rings)
	rings.add_child(_slot_button("ring1", Vector2(32, 32)))
	rings.add_child(_slot_button("body", Vector2(64, 72)))
	rings.add_child(_slot_button("ring2", Vector2(32, 32)))
	var low := HBoxContainer.new()
	low.alignment = BoxContainer.ALIGNMENT_CENTER
	low.add_theme_constant_override("separation", 4)
	mid.add_child(low)
	low.add_child(_slot_button("gloves", Vector2(36, 36)))
	low.add_child(_slot_button("belt", Vector2(48, 28)))
	low.add_child(_slot_button("boots", Vector2(36, 36)))
	row1.add_child(_slot_button("offHand", Vector2(52, 120)))
	_flask_row = HBoxContainer.new()
	_flask_row.alignment = BoxContainer.ALIGNMENT_CENTER
	_flask_row.add_theme_constant_override("separation", 6)
	wrap.add_child(_flask_row)
	for slot in GrimItems.FLASK_SLOTS:
		_flask_row.add_child(_slot_button(slot, Vector2(40, 48)))
	return wrap


func _slot_button(slot: String, size: Vector2) -> Button:
	var btn := Button.new()
	btn.custom_minimum_size = size
	btn.clip_text = true
	btn.expand_icon = true
	btn.focus_mode = Control.FOCUS_NONE
	GameData.style_button(btn)
	btn.pressed.connect(func(): _click_slot(slot))
	btn.gui_input.connect(func(event): _slot_gui(slot, event))
	btn.mouse_entered.connect(func(): _hover_slot(slot))
	btn.mouse_exited.connect(_hide_tip)
	_slots[slot] = btn
	return btn


func _paint_doll() -> void:
	var equipment: Dictionary = _you.get("equipment", {})
	for slot in _slots.keys():
		var btn: Button = _slots[slot]
		var item = equipment.get(slot)
		var worn: Dictionary = item if typeof(item) == TYPE_DICTIONARY else {}
		_paint_button(btn, worn, str(GrimItems.SLOT_LABEL.get(slot, slot)))
		_paint_sockets(btn, worn)
		_mark_socket_target(btn, worn)


func _paint_pack() -> void:
	for child in _pack.get_children():
		_pack.remove_child(child)
		child.free()
	var bg := ColorRect.new()
	bg.color = Color(0.06, 0.04, 0.03, 0.7)
	bg.size = _pack.custom_minimum_size
	bg.mouse_filter = Control.MOUSE_FILTER_STOP
	bg.gui_input.connect(_pack_bg_input)
	_pack.add_child(bg)
	for y in GrimItems.GRID_ROWS:
		for x in GrimItems.GRID_COLS:
			var well := TextureRect.new()
			well.texture = _ui_tex("ui-dark-iron.png")
			well.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			well.stretch_mode = TextureRect.STRETCH_SCALE
			well.modulate = Color(0.55, 0.48, 0.38, 0.92)
			well.position = Vector2(x * (cell + gap), y * (cell + gap))
			well.size = Vector2(cell, cell)
			well.mouse_filter = Control.MOUSE_FILTER_IGNORE
			_pack.add_child(well)
	for entry in _you.get("inventory", []):
		if typeof(entry) != TYPE_DICTIONARY:
			continue
		var item := GrimItems.item_of(entry)
		if item.is_empty():
			continue
		var btn := Button.new()
		var w := maxi(1, int(item.get("w", 1)))
		var h := maxi(1, int(item.get("h", 1)))
		btn.position = Vector2(int(entry.get("x", 0)) * (cell + gap), int(entry.get("y", 0)) * (cell + gap))
		btn.custom_minimum_size = Vector2(w * cell + (w - 1) * gap, h * cell + (h - 1) * gap)
		btn.size = btn.custom_minimum_size
		btn.focus_mode = Control.FOCUS_NONE
		GameData.style_button(btn)
		_paint_button(btn, item, "")
		_paint_sockets(btn, item)
		_mark_socket_target(btn, item)
		var uid := GrimItems.uid_of(item)
		btn.pressed.connect(func(): _click_pack_item(uid, int(entry.get("x", 0)), int(entry.get("y", 0))))
		btn.gui_input.connect(func(event): _pack_item_gui(uid, event))
		btn.mouse_entered.connect(func(): _show_tip(item))
		btn.mouse_exited.connect(_hide_tip)
		_pack.add_child(btn)


func _paint_button(btn: Button, item: Dictionary, empty_label: String) -> void:
	btn.icon = null
	btn.expand_icon = true
	btn.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	btn.vertical_icon_alignment = VERTICAL_ALIGNMENT_CENTER
	_clear_marks(btn)
	if item.is_empty():
		btn.text = ""
		btn.modulate = Color.WHITE
		_style_slot_box(btn, Color("#6a5430"), true)
		var mark := TextureRect.new()
		mark.name = "Watermark"
		mark.mouse_filter = Control.MOUSE_FILTER_IGNORE
		mark.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		mark.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		mark.texture = GameData.slot_icon(_slot_of(btn))
		mark.modulate = Color(0.78, 0.7, 0.52, 0.28)
		mark.set_anchors_preset(Control.PRESET_FULL_RECT)
		mark.offset_left = 6
		mark.offset_top = 6
		mark.offset_right = -6
		mark.offset_bottom = -6
		btn.add_child(mark)
		btn.tooltip_text = empty_label
		return
	btn.modulate = Color.WHITE
	var rarity := str(item.get("rarity", "common"))
	_style_slot_box(btn, GameData.rarity_color(rarity), false)
	var tex := GameData.item_icon(item)
	if tex:
		btn.icon = tex
		btn.text = ""
	else:
		var name := str(item.get("name", GrimItems.silhouette(item)))
		btn.text = name if name.length() <= 12 else name.substr(0, 11)
	btn.add_theme_color_override("font_color", GameData.rarity_color(rarity))
	var qty := int(item.get("qty", 1))
	if qty > 1:
		_corner_label(btn, str(qty), false)


func _slot_of(btn: Button) -> String:
	for slot in _slots.keys():
		if _slots[slot] == btn:
			return str(slot)
	return ""


func _clear_marks(btn: Button) -> void:
	for child in btn.get_children():
		if str(child.name) in ["Watermark", "Qty", "Sockets", "SocketRow"]:
			btn.remove_child(child)
			child.free()


func _corner_label(btn: Button, text: String, sockets: bool) -> void:
	var label := Label.new()
	label.name = "Sockets" if sockets else "Qty"
	label.text = text
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	GameData.apply_font(label, 11)
	label.modulate = Color("#f0d78a") if sockets else Color("#f6e2a8")
	label.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT if not sockets else Control.PRESET_TOP_RIGHT)
	label.offset_left = -28
	label.offset_right = -3
	label.offset_top = 2 if sockets else -16
	label.offset_bottom = 16 if sockets else -2
	btn.add_child(label)


func _style_slot_box(btn: Button, border: Color, empty: bool) -> void:
	var box := StyleBoxFlat.new()
	box.bg_color = Color(0.07, 0.05, 0.04, 0.88) if empty else Color(0.1, 0.07, 0.05, 0.92)
	box.border_color = border
	box.set_border_width_all(2 if not empty else 1)
	box.set_corner_radius_all(2)
	box.content_margin_left = 3
	box.content_margin_right = 3
	box.content_margin_top = 3
	box.content_margin_bottom = 3
	btn.add_theme_stylebox_override("normal", box)
	var hover := box.duplicate() as StyleBoxFlat
	hover.border_color = Color("#f0d090")
	btn.add_theme_stylebox_override("hover", hover)
	btn.add_theme_stylebox_override("pressed", box)
	btn.add_theme_stylebox_override("focus", hover)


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


func _pack_bg_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		var cell := _cell_at(event.position)
		if _held_uid != "":
			Network.send_msg(GrimItems.move_message(_held_uid, cell.x, cell.y))
			_held_uid = ""
		elif _held_slot != "":
			_unequip_to(_held_slot, cell.x, cell.y)


func _pack_item_gui(uid: String, event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_RIGHT:
		var item := GrimItems.item_of(GrimItems.find_pack(_you, uid))
		if int(item.get("maxCharges", 0)) > 0:
			return
		var slot := GrimItems.default_slot(item)
		if slot != "":
			Network.send_msg(GrimItems.equip_message(uid, slot))
		get_viewport().set_input_as_handled()


func _slot_gui(slot: String, event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_RIGHT:
		if slot.begins_with("flask"):
			Network.send_msg(GrimItems.flask_message(slot))
		else:
			var item = _you.get("equipment", {}).get(slot)
			if typeof(item) == TYPE_DICTIONARY:
				var spot := GrimItems.find_free(_you, item)
				if spot.x >= 0:
					Network.send_msg(GrimItems.unequip_message(slot, spot.x, spot.y))
		get_viewport().set_input_as_handled()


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
	var sockets := GrimItems.sockets_of(host)
	if index < 0 or index >= sockets.size():
		return
	var gem := GrimItems.socket_gem(sockets[index])
	if gem.is_empty():
		return
	var spot := GrimItems.find_free(_you, gem)
	if spot.x < 0:
		_hint.text = "Your pack is full."
		_hud_notice("Your pack is full.")
		return
	Network.send_msg(GrimItems.unsocket_message(GrimItems.uid_of(host), index, spot.x, spot.y))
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


func _mark_socket_target(btn: Button, item: Dictionary) -> void:
	var gem := _held_gem()
	if gem.is_empty() or item.is_empty():
		return
	if GrimItems.can_socket_into(gem, item):
		btn.modulate = Color("#ffe7a0")
		btn.tooltip_text = "Socket %s into %s" % [str(gem.get("name", "gem")), str(item.get("name", "gear"))]


func _paint_sockets(btn: Button, item: Dictionary) -> void:
	var sockets := GrimItems.sockets_of(item)
	if sockets.is_empty() or item.is_empty():
		return
	var row := HBoxContainer.new()
	row.name = "SocketRow"
	row.mouse_filter = Control.MOUSE_FILTER_STOP
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 2)
	row.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	row.offset_left = 2
	row.offset_right = -2
	row.offset_top = -16
	row.offset_bottom = -2
	btn.add_child(row)
	var host_uid := GrimItems.uid_of(item)
	for i in sockets.size():
		row.add_child(_socket_dot(item, host_uid, i, sockets[i]))
	_paint_links(btn, item)


func _socket_dot(host: Dictionary, host_uid: String, index: int, socket) -> Button:
	var gem := GrimItems.socket_gem(socket)
	var empty := gem.is_empty()
	var dot := Button.new()
	dot.custom_minimum_size = Vector2(12, 12)
	dot.focus_mode = Control.FOCUS_NONE
	dot.mouse_filter = Control.MOUSE_FILTER_STOP
	dot.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	var color := GrimItems.socket_color_for(gem, empty)
	var box := StyleBoxFlat.new()
	box.bg_color = color if not empty else Color(0.08, 0.07, 0.06, 0.95)
	box.border_color = color
	box.set_border_width_all(2)
	box.set_corner_radius_all(6 if str(gem.get("gemKind", "")) != "support" else 2)
	dot.add_theme_stylebox_override("normal", box)
	var hover := box.duplicate() as StyleBoxFlat
	hover.border_color = Color("#f6e2a8")
	dot.add_theme_stylebox_override("hover", hover)
	dot.add_theme_stylebox_override("pressed", hover)
	dot.add_theme_stylebox_override("focus", hover)
	dot.tooltip_text = str(gem.get("name", "Empty socket")) if not empty else "Empty %s socket" % GrimItems.socket_attr_name(index, host)
	dot.pressed.connect(func(): _click_socket(host_uid, index))
	dot.gui_input.connect(func(event):
		if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_RIGHT:
			_unsocket(host, index)
			dot.accept_event()
	)
	return dot


func _click_socket(host_uid: String, index: int) -> void:
	var host := GrimItems.host_by_uid(_you, host_uid)
	if host.is_empty():
		return
	var gem := _held_gem()
	if not gem.is_empty():
		_socket_into(gem, host, index)
		return
	_unsocket(host, index)


func _paint_links(btn: Button, item: Dictionary) -> void:
	var links = item.get("links", [])
	if typeof(links) != TYPE_ARRAY or links.is_empty():
		return
	var mark := Label.new()
	mark.name = "Sockets"
	mark.text = "L"
	mark.mouse_filter = Control.MOUSE_FILTER_IGNORE
	GameData.apply_font(mark, 10)
	mark.modulate = Color("#f0d78a")
	mark.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	mark.offset_left = -16
	mark.offset_right = -2
	mark.offset_top = 1
	mark.offset_bottom = 14
	btn.add_child(mark)


func _cell_at(pos: Vector2) -> Vector2i:
	return Vector2i(int(pos.x / (cell + gap)), int(pos.y / (cell + gap)))


func _hover_slot(slot: String) -> void:
	var item = _you.get("equipment", {}).get(slot)
	if typeof(item) == TYPE_DICTIONARY:
		_show_tip(item)
	else:
		_hide_tip()


func _show_tip(item: Dictionary) -> void:
	_tip_label.text = GrimItems.tooltip_text(item)
	_tip_label.modulate = GameData.rarity_color(str(item.get("rarity", "common")))
	_tip.visible = true
	_tip.position = get_local_mouse_position() + Vector2(18, 18)


func _hide_tip() -> void:
	_tip.visible = false


func _process(_dt: float) -> void:
	if _tip.visible:
		_tip.position = get_local_mouse_position() + Vector2(18, 18)


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED and visible:
		fit_to_view(get_viewport().get_visible_rect().size, 0.0)
