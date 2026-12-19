class_name GrimTreePanel
extends Control

signal closed

var tree := GrimPassives.new()
var _you: Dictionary = {}
var _cam := Vector2.ZERO
var _zoom := 0.55
var _drag := false
var _last := Vector2.ZERO
var _hover: Dictionary = {}
var _selected := ""
var _points: Label
var _note: Label
var _tip: Label
var _status: Label


func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	set_anchors_preset(Control.PRESET_FULL_RECT)
	GameData.apply_theme(self)
	var bg := ColorRect.new()
	bg.color = Color(0.04, 0.028, 0.022, 0.96)
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)

	var header := HBoxContainer.new()
	header.set_anchors_preset(Control.PRESET_TOP_WIDE)
	header.offset_left = 24
	header.offset_right = -24
	header.offset_top = 16
	header.offset_bottom = 64
	add_child(header)
	var title := Label.new()
	title.text = "Passive tree"
	GameData.apply_font(title, 26)
	title.modulate = Color("#e4c56a")
	header.add_child(title)
	_points = Label.new()
	_points.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	GameData.apply_font(_points, 16)
	_points.modulate = Color("#f3e6c8")
	header.add_child(_points)
	_add_tool(header, "−", func(): _zoom = clampf(_zoom / 1.15, 0.18, 2.4))
	_add_tool(header, "+", func(): _zoom = clampf(_zoom * 1.15, 0.18, 2.4))
	_add_tool(header, "My class", _center_class)
	_add_tool(header, "Close", hide_panel)

	_note = Label.new()
	_note.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	_note.offset_left = 24
	_note.offset_right = -24
	_note.offset_top = -78
	_note.offset_bottom = -48
	GameData.apply_font(_note, 14)
	_note.modulate = Color("#c8b49a")
	add_child(_note)
	_status = Label.new()
	_status.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	_status.offset_left = 24
	_status.offset_right = -420
	_status.offset_top = -46
	_status.offset_bottom = -18
	GameData.apply_font(_status, 14)
	_status.modulate = Color("#f0d78a")
	add_child(_status)

	var footer := HBoxContainer.new()
	footer.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	footer.offset_left = -400
	footer.offset_right = -24
	footer.offset_top = -50
	footer.offset_bottom = -14
	footer.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	add_child(footer)
	_add_tool(footer, "Refund point", _refund)
	_add_tool(footer, "Reset tree", func(): Network.send_msg({"type": "respec", "mode": "reset"}))

	_tip = Label.new()
	_tip.visible = false
	_tip.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_tip.custom_minimum_size = Vector2(260, 0)
	GameData.apply_font(_tip, 14)
	_tip.modulate = Color("#f3e6c8")
	add_child(_tip)


func load_tree(data: Dictionary) -> void:
	tree.load_from(data)


func show_panel(you: Dictionary) -> void:
	visible = true
	refresh(you)
	_center_class()


func hide_panel() -> void:
	visible = false
	closed.emit()


func refresh(you: Dictionary) -> void:
	_you = you
	var points := int(you.get("points", 0))
	var spent := int(you.get("spent", 0))
	_points.text = "   %d points left   ·   %d spent" % [maxi(0, points - spent), spent]
	var respec: Dictionary = you.get("respec", {})
	var refund := tree.cost_text(respec.get("refund", tree.respec_cost(int(you.get("level", 1)), "refund")))
	var reset := tree.cost_text(respec.get("reset", tree.respec_cost(int(you.get("level", 1)), "reset")))
	_note.text = "Click a linked point to spend. Drag to pan, wheel to zoom. Refund: %s  Reset: %s" % [refund, reset]
	queue_redraw()


func _add_tool(parent: Node, text: String, cb: Callable) -> void:
	var btn := Button.new()
	btn.text = text
	GameData.style_button(btn)
	btn.pressed.connect(cb)
	parent.add_child(btn)


func _center_class() -> void:
	var start := tree.node_by_id(tree.start_node(str(_you.get("classId", ""))))
	if start.is_empty():
		_cam = Vector2.ZERO
	else:
		_cam = Vector2(float(start.get("x", 0)), float(start.get("y", 0)))
	queue_redraw()


func _refund() -> void:
	if _selected == "":
		_status.text = "Pick a point you already own, then refund it."
		return
	Network.send_msg({"type": "respec", "mode": "refund", "nodeId": _selected})


func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP and event.pressed:
			_zoom_at(event.position, 1.12)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN and event.pressed:
			_zoom_at(event.position, 1.0 / 1.12)
		elif event.button_index == MOUSE_BUTTON_LEFT:
			if event.pressed:
				_drag = true
				_last = event.position
			else:
				if _drag and _last.distance_to(event.position) < 5.0:
					_click(event.position)
				_drag = false
		elif event.button_index == MOUSE_BUTTON_RIGHT or event.button_index == MOUSE_BUTTON_MIDDLE:
			_drag = event.pressed
			_last = event.position
	elif event is InputEventMouseMotion:
		if _drag:
			var delta: Vector2 = event.position - _last
			_cam -= delta / _zoom
			_last = event.position
			queue_redraw()
		_hover = _pick(event.position)
		_paint_tip(event.position)
		queue_redraw()


func _zoom_at(screen: Vector2, factor: float) -> void:
	var before := _world(screen)
	_zoom = clampf(_zoom * factor, 0.18, 2.4)
	var after := _world(screen)
	_cam += before - after
	queue_redraw()


func _click(screen: Vector2) -> void:
	var node := _pick(screen)
	if node.is_empty():
		return
	_selected = str(node.get("id", ""))
	var owned: Array = _you.get("passives", [])
	if owned.has(_selected):
		_status.text = "%s is already yours. Refund spends from the end of a branch." % str(node.get("name", _selected))
		return
	var check := tree.can_allocate(owned, str(_you.get("classId", "")), int(_you.get("level", 1)), _selected, int(_you.get("bonusPoints", 0)))
	if not bool(check.get("ok", false)):
		_status.text = str(check.get("error", ""))
		return
	Network.send_msg({"type": "allocate", "nodeId": _selected})


func _pick(screen: Vector2) -> Dictionary:
	var world := _world(screen)
	var best := {}
	var best_d := 18.0
	for node in tree.data.get("nodes", []):
		if typeof(node) != TYPE_DICTIONARY:
			continue
		var reach := tree.node_radius(node)
		var d := world.distance_to(Vector2(float(node.get("x", 0)), float(node.get("y", 0))))
		if d < minf(best_d, reach + 4.0):
			best = node
			best_d = d
	return best


func _world(screen: Vector2) -> Vector2:
	var center := size * 0.5
	return _cam + (screen - center) / _zoom


func _screen(world: Vector2) -> Vector2:
	return size * 0.5 + (world - _cam) * _zoom


func _paint_tip(screen: Vector2) -> void:
	if _hover.is_empty():
		_tip.visible = false
		return
	var lines := PackedStringArray()
	lines.append(str(_hover.get("name", _hover.get("id", ""))))
	lines.append(str(_hover.get("type", "small")).capitalize())
	var text := str(_hover.get("text", ""))
	if text != "":
		lines.append(text)
	var stats = _hover.get("stats", {})
	if typeof(stats) == TYPE_DICTIONARY:
		for key in stats.keys():
			lines.append("%s %s" % [str(key), str(stats[key])])
	_tip.text = "\n".join(lines)
	_tip.visible = true
	_tip.position = screen + Vector2(16, 16)


func _draw() -> void:
	if not visible:
		return
	var owned := {}
	for id in _you.get("passives", []):
		owned[str(id)] = true
	var drawn := {}
	for node in tree.data.get("nodes", []):
		if typeof(node) != TYPE_DICTIONARY:
			continue
		var a := Vector2(float(node.get("x", 0)), float(node.get("y", 0)))
		for edge in node.get("edges", []):
			var other := tree.node_by_id(str(edge))
			if other.is_empty():
				continue
			var key := str(node.get("id")) + "|" + str(edge) if str(node.get("id")) < str(edge) else str(edge) + "|" + str(node.get("id"))
			if drawn.has(key):
				continue
			drawn[key] = true
			var b := Vector2(float(other.get("x", 0)), float(other.get("y", 0)))
			var lit := owned.has(str(node.get("id"))) and owned.has(str(edge))
			draw_line(_screen(a), _screen(b), Color("#b08d57") if lit else Color(0.35, 0.29, 0.2, 0.7), 2.0 if lit else 1.2, true)
	for node in tree.data.get("nodes", []):
		if typeof(node) != TYPE_DICTIONARY:
			continue
		var pos := _screen(Vector2(float(node.get("x", 0)), float(node.get("y", 0))))
		if pos.x < -20 or pos.y < -20 or pos.x > size.x + 20 or pos.y > size.y + 20:
			continue
		var radius := tree.node_radius(node) * _zoom
		var color := tree.node_color(node)
		if owned.has(str(node.get("id"))):
			color = color.lightened(0.28)
		elif not _hover.is_empty() and str(_hover.get("id")) == str(node.get("id")):
			color = Color("#f0d78a")
		draw_circle(pos, radius, color)
		if str(node.get("id")) == _selected:
			draw_arc(pos, radius + 3.0, 0, TAU, 24, Color("#f0d78a"), 2.0, true)
