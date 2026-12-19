class_name GrimGemPanel
extends PanelContainer

signal closed

var _you: Dictionary = {}
var _body: VBoxContainer
var _picked_gem := ""
var _bind_slot := -1
var _sig := ""
var _scroll: ScrollContainer
var _hint: Label


func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	GameData.apply_theme(self)
	add_theme_stylebox_override("panel", GrimhavenTheme.framed_panel("inventory"))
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
	_hint = Label.new()
	_hint.text = "Pick a gem, then an empty socket. Right-click or Unsocket pulls a gem back to the pack. Bind skills to Q R T G or RMB."
	_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	GameData.apply_font(_hint, 13)
	_hint.modulate = Color("#c8b49a")
	root.add_child(_hint)
	_scroll = ScrollContainer.new()
	_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root.add_child(_scroll)
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 6)
	_scroll.add_child(_body)


func fit_to_view(view: Vector2, hud_top: float) -> void:
	var width := clampf(view.x * 0.38, 340.0, 520.0)
	if view.x <= 1100.0:
		width = clampf(view.x - 48.0, 300.0, 460.0)
	var top := 18.0
	var bottom := hud_top - 16.0 if hud_top > 0.0 else view.y - 18.0
	var height := maxf(300.0, bottom - top)
	custom_minimum_size = Vector2(width, height)
	size = Vector2(width, height)
	position = Vector2((view.x - width) * 0.5, top)
	if _scroll:
		_scroll.custom_minimum_size = Vector2(width - 56.0, maxf(160.0, height - 150.0))


func show_panel(you: Dictionary) -> void:
	visible = true
	_sig = ""
	refresh(you)


func hide_panel() -> void:
	visible = false
	_picked_gem = ""
	_bind_slot = -1
	_sig = ""
	closed.emit()


func refresh(you: Dictionary) -> void:
	_you = you
	var next := JSON.stringify({
		"bar": you.get("skillBar", []),
		"eq": you.get("equipment", {}),
		"inv": you.get("inventory", []),
		"board": you.get("gemBoard", {}),
		"pick": _picked_gem,
		"slot": _bind_slot,
	})
	if next == _sig:
		return
	_sig = next
	for child in _body.get_children():
		_body.remove_child(child)
		child.free()
	_section("Skill bar")
	var bar: Array = you.get("skillBar", [])
	var keys := ["Q  1", "R  2", "T  3", "G  4", "RMB  5"]
	for i in 5:
		var row: Dictionary = bar[i] if i < bar.size() and typeof(bar[i]) == TYPE_DICTIONARY else {}
		_body.add_child(_skill_row(i, keys[i], row))

	_section("Worn sockets")
	var equipment: Dictionary = you.get("equipment", {})
	var any_socket := false
	for slot in GrimItems.EQUIPMENT_SLOTS:
		var host = equipment.get(slot)
		if typeof(host) != TYPE_DICTIONARY:
			continue
		if _add_host_sockets(host, str(GrimItems.SLOT_LABEL.get(slot, slot))):
			any_socket = true
	if not any_socket:
		_body.add_child(_note("No sockets on worn gear yet."))

	_section("Pack sockets")
	var any_pack := false
	for entry in you.get("inventory", []):
		var host := GrimItems.item_of(entry)
		if host.is_empty() or GrimItems.is_gem(host):
			continue
		if _add_host_sockets(host, "Pack"):
			any_pack = true
	if not any_pack:
		_body.add_child(_note("No socketed gear in the pack."))

	_section("Gems in the pack")
	var any := false
	for entry in you.get("inventory", []):
		var gem := GrimItems.item_of(entry)
		if not GrimItems.is_gem(gem):
			continue
		any = true
		_body.add_child(_gem_row(gem))
	if not any:
		_body.add_child(_note("No gems in the pack. Mira sells them in town."))

	_section("Socketed skills")
	var board = you.get("gemBoard", {})
	var any_skill := false
	if typeof(board) == TYPE_DICTIONARY:
		for gem in board.get("socketed", []):
			if typeof(gem) != TYPE_DICTIONARY:
				continue
			if str(gem.get("gemKind", gem.get("kind", ""))) == "support":
				continue
			any_skill = true
			_body.add_child(_bind_row(gem))
	if not any_skill:
		_body.add_child(_note("Socket a skill gem, then bind it to a key."))


func _skill_row(slot: int, key: String, row: Dictionary) -> Control:
	var line := HBoxContainer.new()
	line.add_theme_constant_override("separation", 6)
	var label := Label.new()
	label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	label.clip_text = true
	var skill := str(row.get("name", ""))
	label.text = "%s   %s" % [key, skill if skill != "" else "Empty"]
	GameData.apply_font(label, 14)
	label.modulate = Color("#f0d78a") if _bind_slot == slot else Color("#f3e6c8")
	line.add_child(label)
	var bind := Button.new()
	bind.text = "Bind"
	GameData.style_button(bind, _bind_slot == slot)
	bind.pressed.connect(func():
		_bind_slot = slot
		_sig = ""
		refresh(_you)
	)
	line.add_child(bind)
	var clear := Button.new()
	clear.text = "Clear"
	GameData.style_button(clear)
	clear.pressed.connect(func(): Network.send_msg(GrimItems.bind_message(slot, null)))
	line.add_child(clear)
	return line


func _section(text: String) -> void:
	var label := Label.new()
	label.text = text
	GameData.apply_font(label, 16)
	label.modulate = Color("#e4c56a")
	_body.add_child(label)


func _note(text: String) -> Label:
	var empty := Label.new()
	empty.text = text
	empty.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	GameData.apply_font(empty, 14)
	empty.modulate = Color("#c8b49a")
	return empty


func _add_host_sockets(host: Dictionary, where: String) -> bool:
	var sockets := GrimItems.sockets_of(host)
	if sockets.is_empty():
		return false
	var host_label := Label.new()
	host_label.text = "%s  ·  %s" % [where, str(host.get("name", ""))]
	host_label.clip_text = true
	GameData.apply_font(host_label, 14)
	host_label.modulate = GameData.rarity_color(str(host.get("rarity", "common")))
	if _picked_gem != "" and GrimItems.can_socket_into(GrimItems.item_of(GrimItems.find_pack(_you, _picked_gem)), host):
		host_label.modulate = Color("#ffe7a0")
	_body.add_child(host_label)
	var sock_row := HFlowContainer.new()
	sock_row.add_theme_constant_override("h_separation", 6)
	sock_row.add_theme_constant_override("v_separation", 6)
	_body.add_child(sock_row)
	for i in sockets.size():
		sock_row.add_child(_socket_button(host, i, sockets[i]))
	return true


func _socket_button(host: Dictionary, index: int, socket) -> Control:
	var wrap := HBoxContainer.new()
	wrap.add_theme_constant_override("separation", 4)
	var btn := Button.new()
	btn.custom_minimum_size = Vector2(108, 36)
	btn.clip_text = true
	GameData.style_button(btn)
	var gem := GrimItems.socket_gem(socket)
	var color := GrimItems.socket_color_for(gem, gem.is_empty())
	btn.modulate = color
	if not gem.is_empty():
		btn.text = str(gem.get("name", "Gem"))
		btn.tooltip_text = GrimItems.tooltip_text(gem)
	else:
		btn.text = "%s %d" % [GrimItems.socket_attr_name(index, host), index + 1]
		btn.tooltip_text = "Empty socket"
	var host_uid := GrimItems.uid_of(host)
	btn.pressed.connect(func(): _click_socket(host_uid, index, gem))
	btn.gui_input.connect(func(event):
		if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_RIGHT:
			_unsocket_gem(host, index, gem)
			btn.accept_event()
	)
	wrap.add_child(btn)
	if not gem.is_empty():
		var pull := Button.new()
		pull.text = "Unsocket"
		GameData.style_button(pull)
		pull.pressed.connect(func(): _unsocket_gem(host, index, gem))
		wrap.add_child(pull)
	return wrap


func _click_socket(host_uid: String, index: int, gem: Dictionary) -> void:
	if not gem.is_empty():
		var host := GrimItems.host_by_uid(_you, host_uid)
		_unsocket_gem(host, index, gem)
		return
	if _picked_gem != "":
		Network.send_msg(GrimItems.socket_message(_picked_gem, host_uid, index))
		_picked_gem = ""
		_sig = ""
		_hint.text = "Socketing the gem."


func _unsocket_gem(host: Dictionary, index: int, gem: Dictionary) -> void:
	if host.is_empty() or gem.is_empty():
		return
	var spot := GrimItems.find_free(_you, gem)
	if spot.x < 0:
		_hint.text = "Your pack is full."
		return
	Network.send_msg(GrimItems.unsocket_message(GrimItems.uid_of(host), index, spot.x, spot.y))
	_hint.text = "Unsocketing %s." % str(gem.get("name", "gem"))
	_sig = ""


func _gem_row(gem: Dictionary) -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	var btn := Button.new()
	btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn.clip_text = true
	var kind := "support" if str(gem.get("gemKind", "")) == "support" else "skill"
	btn.text = "%s  ·  %s  ·  lv %d" % [str(gem.get("name", "Gem")), kind, int(gem.get("gemLevel", 1))]
	GameData.style_button(btn, GrimItems.uid_of(gem) == _picked_gem)
	btn.tooltip_text = GrimItems.tooltip_text(gem)
	var uid := GrimItems.uid_of(gem)
	btn.pressed.connect(func():
		_picked_gem = uid
		_sig = ""
		refresh(_you)
	)
	row.add_child(btn)
	return row


func _bind_row(gem: Dictionary) -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	var label := Label.new()
	label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	label.clip_text = true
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
		_sig = ""
	)
	row.add_child(bind)
	return row
