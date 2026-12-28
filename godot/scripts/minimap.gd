class_name GrimMinimap
extends Control

# Top-right zone map. Axes follow the 35° ARPG camera so W walks up the glass.

signal zoom_in_pressed
signal zoom_out_pressed
signal overlay_pressed

const AZIMUTH := deg_to_rad(35.0)
const PITCH := deg_to_rad(48.0)

var _map: Dictionary = {}
var _state: Dictionary = {}
var _you := Vector2.ZERO
var _facing := 0.0
var _zone_name := ""
var _zoom := 1.0
var _overlay := false
var _terrain: ImageTexture
var _terrain_key := ""
var _title: Label
var _plus: Button
var _minus: Button
var _expand: Button


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_STOP
	clip_contents = true
	_title = Label.new()
	_title.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	GameData.apply_font(_title, 12)
	_title.modulate = Color("#d8c8a4")
	add_child(_title)
	_minus = _tool("-", func(): zoom_out_pressed.emit())
	_plus = _tool("+", func(): zoom_in_pressed.emit())
	_expand = _tool("Tab", func(): overlay_pressed.emit())
	set_process(true)


func bind(map: Dictionary, state: Dictionary, you: Vector2, facing: float, zone_name: String) -> void:
	_map = map
	_state = state
	_you = you
	_facing = facing
	_zone_name = zone_name
	_rebuild_terrain()
	queue_redraw()


func set_zoom(value: float) -> void:
	_zoom = clampf(value, 0.7, 2.4)
	queue_redraw()


func zoom() -> float:
	return _zoom


func set_overlay(on: bool) -> void:
	_overlay = on
	queue_redraw()


func overlay() -> bool:
	return _overlay


func layout_for(view: Vector2) -> void:
	var compact := view.x <= 1100.0 or view.y <= 800.0
	var side := 236.0 if _overlay else (148.0 if compact else 176.0)
	if view.x <= 1100.0:
		side = 210.0 if _overlay else 132.0
	if view.y <= 768.0:
		side = minf(side, 196.0 if _overlay else 124.0)
	size = Vector2(side, side + 22.0)
	position = Vector2(view.x - size.x - 12.0, 90.0 if not _overlay else maxf(90.0, (view.y - size.y) * 0.18))
	if _overlay:
		position.x = (view.x - size.x) * 0.5
	_title.position = Vector2(4, 2)
	_title.size = Vector2(size.x - 8, 18)
	_title.text = _zone_name
	_minus.position = Vector2(6, size.y - 24)
	_plus.position = Vector2(30, size.y - 24)
	_expand.position = Vector2(size.x - 46, size.y - 24)
	queue_redraw()


func _draw() -> void:
	var glass := Rect2(Vector2(0, 18), Vector2(size.x, size.x))
	draw_rect(glass, Color(0.02, 0.016, 0.012, 0.96), true)
	draw_rect(glass, Color("#4a3826"), false, 3.0)
	draw_rect(glass.grow(-2.0), Color("#7a6240"), false, 1.0)
	if _map.is_empty() or _terrain == null:
		return
	var cols := float(_map.get("cols", 1))
	var rows := float(_map.get("rows", 1))
	var ts := float(_map.get("tileSize", 32))
	var world_w := cols * ts
	var world_h := rows * ts
	var fit := minf(glass.size.x, glass.size.y) / maxf(world_w, world_h)
	var scale := fit * _zoom * (1.55 if not _overlay else 1.15)
	var center := glass.position + glass.size * 0.5
	var up := _screen_up()
	var right := _screen_right()
	# Draw the terrain by sampling the baked map through the camera basis.
	var step := 2.0 if cols > 90.0 else 1.0
	var tiles: Array = _map.get("tiles", [])
	var icols := int(cols)
	for row in range(0, int(rows), int(step)):
		for col in range(0, icols, int(step)):
			var i := row * icols + col
			if i >= tiles.size():
				continue
			var wx := (col + 0.5) * ts
			var wy := (row + 0.5) * ts
			var p := _project(wx, wy, center, scale, up, right)
			if not glass.grow(4).has_point(p):
				continue
			var tile := int(tiles[i])
			draw_rect(Rect2(p - Vector2(step, step) * scale * ts * 0.5, Vector2(step, step) * scale * ts), _tile_color(tile), true)
	_mark_props(center, scale, up, right, glass)
	_mark_actors(center, scale, up, right, glass)
	_mark_player(center)


func _mark_props(center: Vector2, scale: float, up: Vector2, right: Vector2, glass: Rect2) -> void:
	for prop in _map.get("props", []):
		if typeof(prop) != TYPE_DICTIONARY:
			continue
		var kind := str(prop.get("kind", ""))
		if kind != "exit" and kind != "shrine":
			continue
		var p := _project(float(prop.get("x", 0)), float(prop.get("y", 0)), center, scale, up, right)
		if not glass.has_point(p):
			continue
		draw_circle(p, 3.2, Color("#e0b040") if kind == "exit" else Color("#8fd4ff"))
	for npc in _map.get("npcs", []):
		if typeof(npc) != TYPE_DICTIONARY:
			continue
		var p := _project(float(npc.get("x", 0)), float(npc.get("y", 0)), center, scale, up, right)
		if glass.has_point(p):
			draw_circle(p, 3.0, Color("#7dcea0"))
	for portal in _state.get("portals", []):
		if typeof(portal) != TYPE_DICTIONARY:
			continue
		var p := _project(float(portal.get("x", 0)), float(portal.get("y", 0)), center, scale, up, right)
		if glass.has_point(p):
			draw_circle(p, 5.0, Color("#b07cff"))
			draw_arc(p, 7.0, 0, TAU, 16, Color("#f0d78a"), 1.2)


func _mark_actors(center: Vector2, scale: float, up: Vector2, right: Vector2, glass: Rect2) -> void:
	for enemy in _state.get("enemies", []):
		if typeof(enemy) != TYPE_DICTIONARY:
			continue
		var p := _project(float(enemy.get("x", 0)), float(enemy.get("y", 0)), center, scale, up, right)
		if not glass.has_point(p):
			continue
		var rarity := str(enemy.get("rarity", "common"))
		var boss := int(enemy.get("boss", 0)) == 1
		var color := Color("#d070ff") if boss else Color("#f2d230") if rarity == "rare" else Color("#3d8bff") if rarity == "magic" else Color("#c45050")
		draw_circle(p, 3.4 if boss else 2.2, color)
	for other in _state.get("players", []):
		if typeof(other) != TYPE_DICTIONARY:
			continue
		if str(other.get("id", "")) == Network.self_id:
			continue
		var p := _project(float(other.get("x", 0)), float(other.get("y", 0)), center, scale, up, right)
		if glass.has_point(p):
			draw_circle(p, 2.6, Color("#8ec8ff"))


func _mark_player(center: Vector2) -> void:
	var tip := center + Vector2(0, -7)
	var left := center + Vector2(-4.5, 5)
	var right := center + Vector2(4.5, 5)
	draw_colored_polygon(PackedVector2Array([tip, right, left]), Color("#ffd060"))
	draw_circle(center, 2.2, Color("#fff4c8"))


func _project(wx: float, wy: float, center: Vector2, scale: float, up: Vector2, right: Vector2) -> Vector2:
	var dx := wx - _you.x
	var dy := wy - _you.y
	var mx := dx * right.x + dy * right.y
	var my := -(dx * up.x + dy * up.y)
	return center + Vector2(mx, my) * scale


func _screen_up() -> Vector2:
	var back := Vector3(cos(PITCH) * cos(AZIMUTH), sin(PITCH), cos(PITCH) * sin(AZIMUTH)).normalized()
	var v := Vector2(-back.x, -back.z)
	return v.normalized()


func _screen_right() -> Vector2:
	var back := Vector3(cos(PITCH) * cos(AZIMUTH), sin(PITCH), cos(PITCH) * sin(AZIMUTH)).normalized()
	var v := Vector2(back.z, -back.x)
	return v.normalized()


func _tile_color(tile: int) -> Color:
	match tile:
		2:
			return Color("#5a574e")
		3:
			return Color("#2a241e")
		4:
			return Color("#1a3848")
		7:
			return Color("#3a2430")
		1, 8:
			return Color("#6a5040")
		6:
			return Color("#4a4038")
		5:
			return Color("#16301c")
		9:
			return Color("#3a3834")
		_:
			return Color("#243222")


func _rebuild_terrain() -> void:
	var key := "%s:%s:%s" % [_map.get("id", ""), _map.get("cols", 0), _map.get("rows", 0)]
	if key == _terrain_key and _terrain != null:
		return
	_terrain_key = key
	_terrain = ImageTexture.new()


func _tool(text: String, cb: Callable) -> Button:
	var btn := Button.new()
	btn.text = text
	btn.custom_minimum_size = Vector2(22, 20)
	btn.focus_mode = Control.FOCUS_NONE
	btn.mouse_filter = Control.MOUSE_FILTER_STOP
	btn.pressed.connect(cb)
	add_child(btn)
	return btn
