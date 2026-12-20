class_name GrimTreePanel
extends Control

signal closed

const MIN_ZOOM := 0.06
const MAX_ZOOM := 2.6
const CLASS_ZOOM := 0.92
const DRAG_PX := 5.0
const HEADER_H := 78.0
const FOOTER_H := 86.0

var tree := GrimPassives.new()
var _you: Dictionary = {}
var _cam := Vector2.ZERO
var _zoom := CLASS_ZOOM
var _drag := false
var _drag_button := 0
var _drag_moved := false
var _press := Vector2.ZERO
var _last := Vector2.ZERO
var _hover: Dictionary = {}
var _selected := ""
var _arcs: Dictionary = {}
var _stars: PackedVector2Array = PackedVector2Array()
var _points: Label
var _note: Label
var _tip: PanelContainer
var _tip_label: Label
var _status: Label
var _header: PanelContainer
var _footer: PanelContainer
var last_request: Dictionary = {}


func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	clip_contents = true
	focus_mode = Control.FOCUS_NONE
	GameData.apply_theme(self)
	_build_stars()
	_build_chrome()
	set_process_unhandled_input(true)
	fit_to_view(_view_size())


func load_tree(data: Dictionary) -> void:
	tree.load_from(data)
	_index_arcs()
	queue_redraw()


func fit_to_view(view: Vector2) -> void:
	if view.x < 8.0 or view.y < 8.0:
		view = _view_size()
	set_anchors_preset(Control.PRESET_TOP_LEFT)
	position = Vector2.ZERO
	custom_minimum_size = Vector2.ZERO
	size = view
	_layout_chrome()
	queue_redraw()


func show_panel(you: Dictionary) -> void:
	fit_to_view(_view_size())
	visible = true
	move_to_front()
	refresh(you)
	_center_class()
	_status.text = ""


func hide_panel() -> void:
	visible = false
	_drag = false
	_hover = {}
	if _tip:
		_tip.visible = false
	closed.emit()


func refresh(you: Dictionary) -> void:
	_you = you
	var points := int(you.get("points", 0))
	var spent := int(you.get("spent", 0))
	var left := maxi(0, points - spent)
	if _points:
		_points.text = "%d passive point%s left   ·   %d spent" % [left, "" if left == 1 else "s", spent]
	var respec: Dictionary = you.get("respec", {})
	var refund := tree.cost_text(respec.get("refund", tree.respec_cost(int(you.get("level", 1)), "refund")))
	var reset := tree.cost_text(respec.get("reset", tree.respec_cost(int(you.get("level", 1)), "reset")))
	if _note:
		if not bool(you.get("nearBram", false)):
			_note.text = "Spend points anywhere. Refunds and respecs happen beside Bram.  Refund: %s  Respec: %s" % [refund, reset]
		elif refund.begins_with("Free"):
			_note.text = "Bram will change your tree for free through level 10."
		else:
			_note.text = "Beside Bram: refund %s  respec %s" % [refund, reset]
	queue_redraw()
	if not _hover.is_empty():
		_paint_tip(_screen(Vector2(float(_hover.get("x", 0)), float(_hover.get("y", 0)))))


func show_status(text: String) -> void:
	if _status:
		_status.text = text


func center_class() -> void:
	_center_class()


func fit_all() -> void:
	var box := tree.bounds()
	_cam = box.get_center()
	var canvas := _canvas_size()
	var zx := canvas.x / maxf(1.0, box.size.x)
	var zy := canvas.y / maxf(1.0, box.size.y)
	_zoom = clampf(minf(zx, zy), MIN_ZOOM, MAX_ZOOM)
	queue_redraw()


func zoom_by(factor: float, screen: Vector2 = Vector2.INF) -> void:
	if screen == Vector2.INF:
		screen = size * 0.5
	_zoom_at(screen, factor)


func pan_pixels(delta: Vector2) -> void:
	_cam -= delta / maxf(_zoom, 0.001)
	queue_redraw()


func hover_node(node_id: String) -> void:
	_hover = tree.node_by_id(node_id)
	if _hover.is_empty():
		if _tip:
			_tip.visible = false
		return
	_paint_tip(_screen(Vector2(float(_hover.get("x", 0)), float(_hover.get("y", 0)))))
	queue_redraw()


func click_node(node_id: String) -> void:
	var node := tree.node_by_id(node_id)
	if node.is_empty():
		return
	_click_node(node)


func screen_of(node_id: String) -> Vector2:
	var node := tree.node_by_id(node_id)
	if node.is_empty():
		return Vector2.ZERO
	return _screen(Vector2(float(node.get("x", 0)), float(node.get("y", 0))))


func node_in_view(node_id: String, margin: float = 8.0) -> bool:
	var pos := screen_of(node_id)
	return pos.x >= margin and pos.y >= margin and pos.x <= size.x - margin and pos.y <= size.y - margin


func all_nodes_in_view(margin: float = 4.0) -> bool:
	if tree.node_count() == 0 or size.x < 8.0:
		return false
	for node in tree.data.get("nodes", []):
		if typeof(node) != TYPE_DICTIONARY:
			continue
		if not node_in_view(str(node.get("id", "")), margin):
			return false
	return true


func tooltip_text() -> String:
	if _tip_label == null or _tip == null or not _tip.visible:
		return ""
	return _tip_label.text


func view_state() -> Dictionary:
	return {
		"size": size,
		"cam": _cam,
		"zoom": _zoom,
		"hover": str(_hover.get("id", "")),
		"selected": _selected,
		"tip": tooltip_text(),
	}


func _build_chrome() -> void:
	_header = PanelContainer.new()
	_header.mouse_filter = Control.MOUSE_FILTER_STOP
	_header.add_theme_stylebox_override("panel", _bar_box(true))
	add_child(_header)
	var header := HBoxContainer.new()
	header.add_theme_constant_override("separation", 14)
	_header.add_child(header)
	var title := Label.new()
	title.text = "PASSIVE TREE"
	GameData.apply_font(title, 22)
	title.modulate = Color("#e4c56a")
	header.add_child(title)
	_points = Label.new()
	_points.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_points.custom_minimum_size = Vector2(220, 0)
	GameData.apply_font(_points, 15)
	_points.modulate = Color("#f3e6c8")
	header.add_child(_points)
	_add_tool(header, "Center", _center_class)
	_add_tool(header, "Fit All", fit_all)
	_add_tool(header, "Zoom -", func(): zoom_by(1.0 / 1.18))
	_add_tool(header, "Zoom +", func(): zoom_by(1.18))
	_add_tool(header, "Respec", _respec)
	_add_tool(header, "X", hide_panel)

	_footer = PanelContainer.new()
	_footer.mouse_filter = Control.MOUSE_FILTER_STOP
	_footer.add_theme_stylebox_override("panel", _bar_box(false))
	add_child(_footer)
	var foot := HBoxContainer.new()
	foot.add_theme_constant_override("separation", 10)
	_footer.add_child(foot)
	var notes := VBoxContainer.new()
	notes.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	foot.add_child(notes)
	_note = Label.new()
	_note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	GameData.apply_font(_note, 13)
	_note.modulate = Color("#c8b49a")
	notes.add_child(_note)
	_status = Label.new()
	GameData.apply_font(_status, 13)
	_status.modulate = Color("#f0d78a")
	notes.add_child(_status)
	_add_tool(foot, "Refund point", _refund)
	_add_tool(foot, "Reset tree", _respec)

	_tip = PanelContainer.new()
	_tip.visible = false
	_tip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tip.z_index = 8
	var tip_box := StyleBoxFlat.new()
	tip_box.bg_color = Color(0.06, 0.045, 0.035, 0.96)
	tip_box.border_color = Color("#c4a05a")
	tip_box.set_border_width_all(1)
	tip_box.content_margin_left = 12
	tip_box.content_margin_right = 12
	tip_box.content_margin_top = 10
	tip_box.content_margin_bottom = 10
	_tip.add_theme_stylebox_override("panel", tip_box)
	_tip_label = Label.new()
	_tip_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_tip_label.custom_minimum_size = Vector2(260, 0)
	_tip_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	GameData.apply_font(_tip_label, 14)
	_tip_label.modulate = Color("#f3e6c8")
	_tip.add_child(_tip_label)
	add_child(_tip)


func _layout_chrome() -> void:
	var compact := size.x < 1280.0
	if _header:
		_header.position = Vector2(10, 10)
		_header.size = Vector2(maxf(120.0, size.x - 20.0), 56.0 if not compact else 52.0)
	if _footer:
		_footer.position = Vector2(10, maxf(70.0, size.y - 76.0))
		_footer.size = Vector2(maxf(120.0, size.x - 20.0), 66.0)
	if _points:
		_points.visible = size.x >= 1100.0


func _add_tool(parent: Node, text: String, cb: Callable) -> void:
	var btn := Button.new()
	btn.text = text
	btn.focus_mode = Control.FOCUS_NONE
	btn.mouse_filter = Control.MOUSE_FILTER_STOP
	GameData.style_button(btn)
	btn.pressed.connect(cb)
	parent.add_child(btn)


func _bar_box(top: bool) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = Color(0.07, 0.05, 0.038, 0.94)
	box.border_color = Color("#b08d57")
	box.border_width_top = 0 if top else 1
	box.border_width_bottom = 1 if top else 0
	box.border_width_left = 1
	box.border_width_right = 1
	box.content_margin_left = 14
	box.content_margin_right = 14
	box.content_margin_top = 8
	box.content_margin_bottom = 8
	return box


func _center_class() -> void:
	var start := tree.node_by_id(tree.start_node(str(_you.get("classId", ""))))
	if start.is_empty():
		_cam = Vector2.ZERO
	else:
		_cam = Vector2(float(start.get("x", 0)), float(start.get("y", 0)))
	_zoom = CLASS_ZOOM
	queue_redraw()


func _refund() -> void:
	if _selected == "":
		_status.text = "Pick a point you already own, then refund it."
		return
	last_request = {"type": "respec", "mode": "refund", "nodeId": _selected}
	Network.send_msg(last_request)


func _respec() -> void:
	last_request = {"type": "respec", "mode": "reset"}
	Network.send_msg(last_request)


func _gui_input(event: InputEvent) -> void:
	if _handle_pointer(event):
		accept_event()


func _input(event: InputEvent) -> void:
	if not visible:
		return
	if event is InputEventMouseButton and event.pressed and (event.button_index == MOUSE_BUTTON_WHEEL_UP or event.button_index == MOUSE_BUTTON_WHEEL_DOWN):
		_zoom_at(get_local_mouse_position(), 1.12 if event.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0 / 1.12)
		get_viewport().set_input_as_handled()
		return
	if _drag and event is InputEventMouseMotion:
		var local := make_input_local(event) as InputEventMouseMotion
		_on_motion(local)
		get_viewport().set_input_as_handled()
		return
	if _drag and event is InputEventMouseButton and not event.pressed and event.button_index == _drag_button:
		_end_drag(get_local_mouse_position())
		get_viewport().set_input_as_handled()


func _handle_pointer(event: InputEvent) -> bool:
	if event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP or event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			return true
		if event.button_index == MOUSE_BUTTON_LEFT or event.button_index == MOUSE_BUTTON_RIGHT or event.button_index == MOUSE_BUTTON_MIDDLE:
			if event.pressed:
				_begin_drag(event.button_index, event.position)
			else:
				_end_drag(event.position)
			return true
	elif event is InputEventMouseMotion:
		if not _drag:
			_on_motion(event)
		return true
	return false


func _begin_drag(button: int, pos: Vector2) -> void:
	_drag = true
	_drag_button = button
	_drag_moved = button != MOUSE_BUTTON_LEFT
	_press = pos
	_last = pos


func _end_drag(pos: Vector2) -> void:
	if _drag and _drag_button == MOUSE_BUTTON_LEFT and not _drag_moved and _press.distance_to(pos) < DRAG_PX:
		_click(pos)
	_drag = false
	_drag_button = 0
	_drag_moved = false


func _on_motion(event: InputEventMouseMotion) -> void:
	if _drag:
		_drag_to(event.position)
	_hover = _pick(event.position)
	_paint_tip(event.position)
	queue_redraw()


func _drag_to(pos: Vector2) -> void:
	var delta := pos - _last
	if not _drag_moved and _press.distance_to(pos) >= DRAG_PX:
		_drag_moved = true
	if _drag_moved:
		_cam -= delta / maxf(_zoom, 0.001)
		queue_redraw()
	_last = pos


func _zoom_at(screen: Vector2, factor: float) -> void:
	var before := _world(screen)
	_zoom = clampf(_zoom * factor, MIN_ZOOM, MAX_ZOOM)
	var after := _world(screen)
	_cam += before - after
	queue_redraw()


func _click(screen: Vector2) -> void:
	var node := _pick(screen)
	if node.is_empty():
		return
	_click_node(node)


func _click_node(node: Dictionary) -> void:
	_selected = str(node.get("id", ""))
	var owned: Array = _you.get("passives", [])
	if owned.has(_selected):
		_status.text = "%s is already yours. Refund spends from the end of a branch." % str(node.get("name", _selected))
		queue_redraw()
		return
	var check := tree.can_allocate(owned, str(_you.get("classId", "")), int(_you.get("level", 1)), _selected, int(_you.get("bonusPoints", 0)))
	if not bool(check.get("ok", false)):
		var err := str(check.get("error", ""))
		_status.text = "Connect an adjacent node" if err.contains("does not touch") else err
		queue_redraw()
		return
	last_request = {"type": "allocate", "nodeId": _selected}
	Network.send_msg(last_request)
	_status.text = "Allocating %s…" % str(node.get("name", _selected))
	queue_redraw()


func _pick(screen: Vector2) -> Dictionary:
	var best := {}
	var best_d := 22.0
	for node in tree.data.get("nodes", []):
		if typeof(node) != TYPE_DICTIONARY:
			continue
		var pos := _screen(Vector2(float(node.get("x", 0)), float(node.get("y", 0))))
		var reach := maxf(10.0, tree.node_radius(node) * _zoom + 6.0)
		var d := screen.distance_to(pos)
		if d < minf(best_d, reach):
			best = node
			best_d = d
	return best


func _world(screen: Vector2) -> Vector2:
	return _cam + (screen - size * 0.5) / maxf(_zoom, 0.001)


func _screen(world: Vector2) -> Vector2:
	return size * 0.5 + (world - _cam) * _zoom


func _paint_tip(screen: Vector2) -> void:
	if _tip == null:
		return
	if _hover.is_empty():
		_tip.visible = false
		return
	var owned: Array = _you.get("passives", [])
	var lines := tree.tooltip_lines(_hover, owned, str(_you.get("classId", "")), int(_you.get("level", 1)), int(_you.get("bonusPoints", 0)))
	_tip_label.text = "\n".join(lines)
	_tip.visible = true
	_tip.reset_size()
	var tip_size := _tip.get_combined_minimum_size()
	tip_size.x = maxf(tip_size.x, 260.0)
	var pos := screen + Vector2(18, 18)
	pos.x = clampf(pos.x, 8.0, maxf(8.0, size.x - tip_size.x - 8.0))
	pos.y = clampf(pos.y, HEADER_H, maxf(HEADER_H, size.y - FOOTER_H - tip_size.y))
	_tip.position = pos
	_tip.size = tip_size


func _draw() -> void:
	if size.x < 2.0 or size.y < 2.0:
		return
	_draw_canvas()
	if tree.node_count() == 0:
		return
	var owned := {}
	for id in _you.get("passives", []):
		owned[str(id)] = true
	var allocatable := {}
	var owned_list: Array = _you.get("passives", [])
	var class_id := str(_you.get("classId", ""))
	var level := int(_you.get("level", 1))
	var bonus := int(_you.get("bonusPoints", 0))
	_draw_medallion()
	_draw_edges(owned)
	for node in tree.data.get("nodes", []):
		if typeof(node) != TYPE_DICTIONARY:
			continue
		var node_id := str(node.get("id", ""))
		if not owned.has(node_id) and bool(tree.can_allocate(owned_list, class_id, level, node_id, bonus).get("ok", false)):
			allocatable[node_id] = true
		_draw_node(node, owned.has(node_id), allocatable.has(node_id))
	_draw_frame()


func _draw_canvas() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color("#070605"), true)
	var mid := size * 0.5
	draw_circle(mid, minf(size.x, size.y) * 0.42, Color(0.12, 0.08, 0.05, 0.55))
	draw_circle(mid, minf(size.x, size.y) * 0.22, Color(0.16, 0.10, 0.06, 0.28))
	for star in _stars:
		var p := Vector2(star.x * size.x, star.y * size.y)
		draw_circle(p, 1.1, Color(0.78, 0.68, 0.46, 0.18 + star.x * 0.12))


func _draw_frame() -> void:
	draw_rect(Rect2(Vector2(3, 3), size - Vector2(6, 6)), Color("#b08d57"), false, 2.0)
	draw_rect(Rect2(Vector2(7, 7), size - Vector2(14, 14)), Color(0.42, 0.32, 0.18, 0.7), false, 1.0)


func _draw_medallion() -> void:
	var radius := float(tree.data.get("medallion", 0))
	if radius <= 0.0:
		return
	var pos := _screen(Vector2.ZERO)
	draw_circle(pos, radius * _zoom, Color("#120e10"))
	draw_arc(pos, radius * _zoom, 0, TAU, 64, Color("#b08d57"), maxf(2.0, 10.0 * _zoom), true)
	draw_arc(pos, maxf(4.0, (radius - 26.0) * _zoom), 0, TAU, 64, Color("#6a3d8f"), maxf(1.4, 4.0 * _zoom), true)


func _draw_edges(owned: Dictionary) -> void:
	var drawn := {}
	for node in tree.data.get("nodes", []):
		if typeof(node) != TYPE_DICTIONARY:
			continue
		var a_id := str(node.get("id", ""))
		var a := Vector2(float(node.get("x", 0)), float(node.get("y", 0)))
		for edge in node.get("edges", []):
			var b_id := str(edge)
			var other := tree.node_by_id(b_id)
			if other.is_empty():
				continue
			var key := a_id + "|" + b_id if a_id < b_id else b_id + "|" + a_id
			if drawn.has(key):
				continue
			drawn[key] = true
			var b := Vector2(float(other.get("x", 0)), float(other.get("y", 0)))
			var lit := owned.has(a_id) and owned.has(b_id)
			var color := Color("#f0d78a") if lit else Color(0.42, 0.34, 0.22, 0.78)
			var width := (2.6 if lit else 1.3) * clampf(_zoom, 0.55, 1.4)
			_draw_link(a, b, key, color, width)


func _draw_link(a: Vector2, b: Vector2, key: String, color: Color, width: float) -> void:
	var arc: Dictionary = _arcs.get(key, {})
	if arc.is_empty():
		draw_line(_screen(a), _screen(b), color, width, true)
		return
	var center := Vector2(float(arc.get("cx", 0)), float(arc.get("cy", 0)))
	var radius := float(arc.get("r", 0))
	var a0 := (a - center).angle()
	var a1 := (b - center).angle()
	var sweep := a1 - a0
	while sweep > PI:
		sweep -= TAU
	while sweep < -PI:
		sweep += TAU
	var steps := 10
	var prev := _screen(a)
	for i in range(1, steps + 1):
		var ang := a0 + sweep * (float(i) / float(steps))
		var world := center + Vector2(cos(ang), sin(ang)) * radius
		var next := _screen(world)
		draw_line(prev, next, color, width, true)
		prev = next


func _draw_node(node: Dictionary, owned: bool, allocatable: bool) -> void:
	var pos := _screen(Vector2(float(node.get("x", 0)), float(node.get("y", 0))))
	if pos.x < -28 or pos.y < -28 or pos.x > size.x + 28 or pos.y > size.y + 28:
		return
	var kind := str(node.get("type", "small"))
	var radius := maxf(2.2, tree.node_radius(node) * _zoom)
	var fill := tree.node_color(node)
	var ring := Color("#8a7044")
	if owned:
		fill = Color("#f0d78a") if kind != "keystone" else Color("#d4543a")
		if kind == "start":
			fill = Color("#c9a0ef")
		ring = Color("#ffe7a0")
	elif allocatable:
		fill = fill.lightened(0.18)
		ring = Color("#f0d78a")
	else:
		fill = fill.darkened(0.45)
		ring = Color(0.28, 0.24, 0.18, 0.9)
	if not _hover.is_empty() and str(_hover.get("id")) == str(node.get("id")):
		ring = Color("#fff1c2")
	if kind == "keystone":
		_draw_diamond(pos, radius, fill, ring, 2.0 if owned or allocatable else 1.2)
	else:
		draw_circle(pos, radius, fill)
		draw_arc(pos, radius, 0, TAU, 24, ring, 2.2 if owned or allocatable else 1.2, true)
	if allocatable:
		draw_arc(pos, radius + 4.0, 0, TAU, 24, Color("#f0d78a"), 1.6, true)
	if owned:
		draw_arc(pos, radius + 2.4, 0, TAU, 24, Color("#ffe7a0"), 1.8, true)
	if str(node.get("id")) == _selected:
		draw_arc(pos, radius + 6.0, 0, TAU, 24, Color("#fff6df"), 2.0, true)
	if kind == "start" and _zoom >= 0.45:
		var font := GameData.font if GameData.font else ThemeDB.fallback_font
		var label := str(node.get("name", "")).replace(" start", "").to_upper()
		var font_size := 13
		var label_w := font.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
		while font_size > 10 and label_w > 168.0:
			font_size -= 1
			label_w = font.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
		var draw_w := maxf(label_w + 8.0, 72.0)
		draw_string(font, pos + Vector2(-draw_w * 0.5, -radius - 10), label, HORIZONTAL_ALIGNMENT_CENTER, draw_w, font_size, Color("#e6d7c3"))


func _draw_diamond(pos: Vector2, radius: float, fill: Color, stroke: Color, width: float) -> void:
	var pts := PackedVector2Array([
		pos + Vector2(0, -radius),
		pos + Vector2(radius, 0),
		pos + Vector2(0, radius),
		pos + Vector2(-radius, 0),
	])
	draw_colored_polygon(pts, fill)
	var loop := pts.duplicate()
	loop.append(pts[0])
	draw_polyline(loop, stroke, width, true)


func _index_arcs() -> void:
	_arcs.clear()
	for arc in tree.data.get("arcs", []):
		if typeof(arc) != TYPE_DICTIONARY:
			continue
		var a := str(arc.get("a", ""))
		var b := str(arc.get("b", ""))
		var key := a + "|" + b if a < b else b + "|" + a
		_arcs[key] = arc


func _build_stars() -> void:
	_stars = PackedVector2Array()
	var rng := RandomNumberGenerator.new()
	rng.seed = 17
	for i in 90:
		_stars.append(Vector2(rng.randf(), rng.randf()))


func _canvas_size() -> Vector2:
	return Vector2(maxf(80.0, size.x - 48.0), maxf(80.0, size.y - HEADER_H - FOOTER_H))


func _view_size() -> Vector2:
	var view := get_viewport().get_visible_rect().size if is_inside_tree() else Vector2(1600, 900)
	if view.x < 8.0 or view.y < 8.0:
		return Vector2(1600, 900)
	return view


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED:
		_layout_chrome()
		queue_redraw()
