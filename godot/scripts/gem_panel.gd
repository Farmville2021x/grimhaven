class_name GrimGemPanel
extends PanelContainer

signal closed

var _you: Dictionary = {}
var _body: VBoxContainer
var _picked_gem := ""
var _bind_slot := -1


func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	custom_minimum_size = Vector2(460, 540)
	GameData.apply_theme(self)
	add_theme_stylebox_override("panel", GrimhavenTheme.framed_panel("iron"))
	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 8)
	add_child(root)
	var head := HBoxContainer.new()
	root.add_child(head)
	var title := Label.new()
	title.text = "Gems and skills"
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	GameData.apply_font(title, 22)
	title.modulate = Color("#e4c56a")
	head.add_child(title)
	var close := Button.new()
	close.text = "Close"
	GameData.style_button(close)
	close.pressed.connect(hide_panel)
	head.add_child(close)
	var hint := Label.new()
	hint.text = "Pick a gem in the pack, then an empty socket. Bind a socketed skill to Q R T G or the right mouse button."
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	GameData.apply_font(hint, 13)
	hint.modulate = Color("#c8b49a")
	root.add_child(hint)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.custom_minimum_size = Vector2(430, 420)
	root.add_child(scroll)
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_body)


func show_panel(you: Dictionary) -> void:
	visible = true
	refresh(you)


func hide_panel() -> void:
	visible = false
	_picked_gem = ""
	_bind_slot = -1
	closed.emit()


func refresh(you: Dictionary) -> void:
	_you = you
	for child in _body.get_children():
		child.queue_free()
	_section("Skill bar")
	var bar: Array = you.get("skillBar", [])
	var keys := ["Q  1", "R  2", "T  3", "G  4", "RMB  5"]
	for i in 5:
		var row: Dictionary = bar[i] if i < bar.size() and typeof(bar[i]) == TYPE_DICTIONARY else {}
		var line := HBoxContainer.new()
		var label := Label.new()
		label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var skill := str(row.get("name", ""))
		label.text = "%s   %s" % [keys[i], skill if skill != "" else "Empty"]
		GameData.apply_font(label, 14)
		label.modulate = Color("#f3e6c8")
		line.add_child(label)
		var bind := Button.new()
		bind.text = "Bind"
		GameData.style_button(bind)
		var slot := i
		bind.pressed.connect(func(): _bind_slot = slot)
		line.add_child(bind)
		var clear := Button.new()
		clear.text = "Clear"
		GameData.style_button(clear)
		clear.pressed.connect(func(): Network.send_msg(GrimItems.bind_message(slot, null)))
		line.add_child(clear)
		_body.add_child(line)

	_section("Worn sockets")
	var equipment: Dictionary = you.get("equipment", {})
	for slot in GrimItems.EQUIPMENT_SLOTS:
		var host = equipment.get(slot)
		if typeof(host) != TYPE_DICTIONARY:
			continue
		var sockets: Array = host.get("sockets", [])
		if sockets.is_empty():
			continue
		var host_label := Label.new()
		host_label.text = "%s  ·  %s" % [str(GrimItems.SLOT_LABEL.get(slot, slot)), str(host.get("name", ""))]
		GameData.apply_font(host_label, 14)
		host_label.modulate = GameData.rarity_color(str(host.get("rarity", "common")))
		_body.add_child(host_label)
		var sock_row := HBoxContainer.new()
		sock_row.add_theme_constant_override("separation", 6)
		_body.add_child(sock_row)
		for i in sockets.size():
			sock_row.add_child(_socket_button(host, i, sockets[i]))

	_section("Gems in the pack")
	var any := false
	for entry in you.get("inventory", []):
		var gem := GrimItems.item_of(entry)
		if not GrimItems.is_gem(gem):
			continue
		any = true
		_body.add_child(_gem_row(gem))
	if not any:
		var empty := Label.new()
		empty.text = "No gems in the pack. Mira sells them in town."
		GameData.apply_font(empty, 14)
		empty.modulate = Color("#c8b49a")
		_body.add_child(empty)

	_section("Socketed skills")
	var board = you.get("gemBoard", {})
	if typeof(board) == TYPE_DICTIONARY:
		for gem in board.get("socketed", []):
			if typeof(gem) != TYPE_DICTIONARY:
				continue
			if str(gem.get("gemKind", gem.get("kind", ""))) == "support":
				continue
			_body.add_child(_bind_row(gem))


func _section(text: String) -> void:
	var label := Label.new()
	label.text = text
	GameData.apply_font(label, 16)
	label.modulate = Color("#e4c56a")
	_body.add_child(label)


func _socket_button(host: Dictionary, index: int, socket) -> Button:
	var btn := Button.new()
	btn.custom_minimum_size = Vector2(72, 36)
	GameData.style_button(btn)
	var gem = socket.get("gem") if typeof(socket) == TYPE_DICTIONARY else null
	if typeof(gem) == TYPE_DICTIONARY:
		btn.text = str(gem.get("name", "Gem"))
		btn.tooltip_text = GrimItems.tooltip_text(gem)
	else:
		btn.text = "Empty"
	var host_uid := GrimItems.uid_of(host)
	btn.pressed.connect(func(): _click_socket(host_uid, index, gem))
	return btn


func _click_socket(host_uid: String, index: int, gem) -> void:
	if typeof(gem) == TYPE_DICTIONARY:
		var spot := GrimItems.find_free(_you, gem)
		if spot.x >= 0:
			Network.send_msg(GrimItems.unsocket_message(host_uid, index, spot.x, spot.y))
		return
	if _picked_gem != "":
		Network.send_msg(GrimItems.socket_message(_picked_gem, host_uid, index))
		_picked_gem = ""


func _gem_row(gem: Dictionary) -> Control:
	var row := HBoxContainer.new()
	var btn := Button.new()
	btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn.text = "%s  ·  %s" % [str(gem.get("name", "Gem")), "support" if str(gem.get("gemKind", "")) == "support" else "skill"]
	GameData.style_button(btn)
	btn.tooltip_text = GrimItems.tooltip_text(gem)
	var uid := GrimItems.uid_of(gem)
	btn.pressed.connect(func(): _picked_gem = uid)
	row.add_child(btn)
	return row


func _bind_row(gem: Dictionary) -> Control:
	var row := HBoxContainer.new()
	var label := Label.new()
	label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	label.text = "%s  in %s" % [str(gem.get("name", "Skill")), str(gem.get("hostName", "gear"))]
	GameData.apply_font(label, 14)
	label.modulate = Color("#f3e6c8")
	row.add_child(label)
	var bind := Button.new()
	bind.text = "Use"
	GameData.style_button(bind, true)
	var uid := str(gem.get("uid", ""))
	bind.pressed.connect(func():
		var slot := _bind_slot if _bind_slot >= 0 else 0
		Network.send_msg(GrimItems.bind_message(slot, uid))
		_bind_slot = -1
	)
	row.add_child(bind)
	return row
