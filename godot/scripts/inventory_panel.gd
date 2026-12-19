class_name GrimInventoryPanel
extends PanelContainer

signal closed

const CELL := 36.0
const GAP := 3.0

var _you: Dictionary = {}
var _held_uid := ""
var _held_slot := ""
var _tip: PanelContainer
var _tip_label: Label
var _gold: Label
var _pack: Control
var _slots: Dictionary = {}
var _hint: Label


func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	custom_minimum_size = Vector2(760, 520)
	GameData.apply_theme(self)
	add_theme_stylebox_override("panel", GrimhavenTheme.framed_panel("inventory"))
	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 8)
	add_child(root)

	var head := HBoxContainer.new()
	root.add_child(head)
	var title := Label.new()
	title.text = "Pack"
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	GameData.apply_font(title, 22)
	title.modulate = Color("#e4c56a")
	head.add_child(title)
	_gold = Label.new()
	GameData.apply_font(_gold, 16)
	_gold.modulate = Color("#f0d78a")
	head.add_child(_gold)
	var close := Button.new()
	close.text = "Close"
	GameData.style_button(close)
	close.pressed.connect(func(): hide_panel())
	head.add_child(close)

	var body := HBoxContainer.new()
	body.add_theme_constant_override("separation", 16)
	root.add_child(body)
	body.add_child(_build_doll())
	_pack = Control.new()
	_pack.custom_minimum_size = Vector2(GrimItems.GRID_COLS * (CELL + GAP), GrimItems.GRID_ROWS * (CELL + GAP) + 8)
	_pack.mouse_filter = Control.MOUSE_FILTER_STOP
	body.add_child(_pack)

	_hint = Label.new()
	_hint.text = "Click an item, then a slot or a pack cell. Right click equips, unequips, or drinks a flask. Gems drop onto empty sockets."
	_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	GameData.apply_font(_hint, 13)
	_hint.modulate = Color("#c8b49a")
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


func show_panel(you: Dictionary) -> void:
	visible = true
	refresh(you)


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
	wrap.custom_minimum_size = Vector2(250, 360)
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	wrap.add_child(grid)
	var order := ["", "helmet", "amulet", "mainHand", "body", "offHand", "gloves", "belt", "boots", "ring1", "", "ring2"]
	for slot in order:
		if slot == "":
			var spacer := Control.new()
			spacer.custom_minimum_size = Vector2(72, 72)
			grid.add_child(spacer)
			continue
		grid.add_child(_slot_button(slot, Vector2(72, 72)))
	var flasks := HBoxContainer.new()
	flasks.add_theme_constant_override("separation", 6)
	wrap.add_child(flasks)
	for slot in GrimItems.FLASK_SLOTS:
		flasks.add_child(_slot_button(slot, Vector2(44, 56)))
	return wrap


func _slot_button(slot: String, size: Vector2) -> Button:
	var btn := Button.new()
	btn.custom_minimum_size = size
	btn.clip_text = true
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
		_paint_button(btn, item if typeof(item) == TYPE_DICTIONARY else {}, str(GrimItems.SLOT_LABEL.get(slot, slot)))


func _paint_pack() -> void:
	for child in _pack.get_children():
		child.queue_free()
	var bg := ColorRect.new()
	bg.color = Color(0.06, 0.04, 0.03, 0.7)
	bg.size = _pack.custom_minimum_size
	bg.mouse_filter = Control.MOUSE_FILTER_STOP
	bg.gui_input.connect(_pack_bg_input)
	_pack.add_child(bg)
	for y in GrimItems.GRID_ROWS:
		for x in GrimItems.GRID_COLS:
			var cell := ColorRect.new()
			cell.color = Color(0.16, 0.12, 0.09, 0.55)
			cell.position = Vector2(x * (CELL + GAP), y * (CELL + GAP))
			cell.size = Vector2(CELL, CELL)
			cell.mouse_filter = Control.MOUSE_FILTER_IGNORE
			_pack.add_child(cell)
	for entry in _you.get("inventory", []):
		if typeof(entry) != TYPE_DICTIONARY:
			continue
		var item := GrimItems.item_of(entry)
		if item.is_empty():
			continue
		var btn := Button.new()
		var w := maxi(1, int(item.get("w", 1)))
		var h := maxi(1, int(item.get("h", 1)))
		btn.position = Vector2(int(entry.get("x", 0)) * (CELL + GAP), int(entry.get("y", 0)) * (CELL + GAP))
		btn.custom_minimum_size = Vector2(w * CELL + (w - 1) * GAP, h * CELL + (h - 1) * GAP)
		btn.size = btn.custom_minimum_size
		GameData.style_button(btn)
		_paint_button(btn, item, "")
		var uid := GrimItems.uid_of(item)
		btn.pressed.connect(func(): _click_pack_item(uid, int(entry.get("x", 0)), int(entry.get("y", 0))))
		btn.gui_input.connect(func(event): _pack_item_gui(uid, event))
		btn.mouse_entered.connect(func(): _show_tip(item))
		btn.mouse_exited.connect(_hide_tip)
		_pack.add_child(btn)


func _paint_button(btn: Button, item: Dictionary, empty_label: String) -> void:
	btn.icon = null
	btn.expand_icon = true
	if item.is_empty():
		btn.text = empty_label
		btn.modulate = Color(1, 1, 1, 0.7)
		return
	btn.modulate = Color.WHITE
	var tex := GameData.item_icon(item)
	if tex:
		btn.icon = tex
		btn.text = "" if int(item.get("qty", 1)) <= 1 else str(item.get("qty"))
	else:
		var name := str(item.get("name", GrimItems.silhouette(item)))
		btn.text = name if name.length() <= 12 else name.substr(0, 11)
	btn.add_theme_color_override("font_color", GameData.rarity_color(str(item.get("rarity", "common"))))


func _click_pack_item(uid: String, x: int, y: int) -> void:
	if _held_slot != "":
		_unequip_to(_held_slot, x, y)
		return
	if _held_uid != "" and _held_uid != uid:
		var held := GrimItems.item_of(GrimItems.find_pack(_you, _held_uid))
		var host := GrimItems.item_of(GrimItems.find_pack(_you, uid))
		if GrimItems.is_gem(held) and host.get("sockets", []).size() > 0:
			_socket_first_empty(held, host)
			return
		Network.send_msg(GrimItems.move_message(_held_uid, x, y))
		_held_uid = ""
		return
	_held_uid = uid
	_held_slot = ""


func _click_slot(slot: String) -> void:
	if _held_uid != "":
		var held := GrimItems.item_of(GrimItems.find_pack(_you, _held_uid))
		var worn = _you.get("equipment", {}).get(slot)
		if GrimItems.is_gem(held) and typeof(worn) == TYPE_DICTIONARY:
			_socket_first_empty(held, worn)
			return
		Network.send_msg(GrimItems.equip_message(_held_uid, slot))
		_held_uid = ""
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
	var sockets: Array = host.get("sockets", [])
	for i in sockets.size():
		if typeof(sockets[i]) == TYPE_DICTIONARY and sockets[i].get("gem") == null:
			Network.send_msg(GrimItems.socket_message(GrimItems.uid_of(gem), GrimItems.uid_of(host), i))
			_held_uid = ""
			return
	_hint.text = "That item has no empty socket."


func _cell_at(pos: Vector2) -> Vector2i:
	return Vector2i(int(pos.x / (CELL + GAP)), int(pos.y / (CELL + GAP)))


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
