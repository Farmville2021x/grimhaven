class_name GrimWorldChrome
extends CanvasLayer

# Razor-sharp 2D nameplates and life bars. World positions are projected with
# the gameplay camera so dozens of enemies cost no extra 3D draw calls.

const POOL := 96

var _bars: Array[Control] = []
var _camera: Camera3D
var _shown := 0


func _ready() -> void:
	layer = 8
	for i in POOL:
		_bars.append(_make_slot())
		add_child(_bars[i])


func bind_camera(camera: Camera3D) -> void:
	_camera = camera


func sync(actors: Dictionary) -> void:
	if _camera == null:
		_hide_from(0)
		return
	var view := get_viewport().get_visible_rect().size
	var used := 0
	for id in actors.keys():
		if used >= POOL:
			break
		var actor: GrimActor = actors[id]
		if actor == null or not is_instance_valid(actor):
			continue
		if not actor.wants_chrome():
			continue
		var anchor := actor.chrome_anchor()
		if _camera.is_position_behind(anchor):
			continue
		var screen := _camera.unproject_position(anchor)
		if screen.x < -80.0 or screen.y < -40.0 or screen.x > view.x + 80.0 or screen.y > view.y + 40.0:
			continue
		_paint_slot(_bars[used], actor, screen)
		used += 1
	_hide_from(used)
	_shown = used


func shown_count() -> int:
	return _shown


func _hide_from(start: int) -> void:
	for i in range(start, _bars.size()):
		_bars[i].visible = false


func _make_slot() -> Control:
	var slot := Control.new()
	slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	slot.visible = false
	slot.size = Vector2(92, 28)
	var name := Label.new()
	name.name = "Name"
	name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	name.mouse_filter = Control.MOUSE_FILTER_IGNORE
	name.add_theme_color_override("font_outline_color", Color(0.05, 0.04, 0.03, 0.92))
	name.add_theme_constant_override("outline_size", 4)
	GameData.apply_font(name, 13)
	slot.add_child(name)
	var border := ColorRect.new()
	border.name = "Border"
	border.mouse_filter = Control.MOUSE_FILTER_IGNORE
	border.color = Color(0.07, 0.06, 0.05, 0.94)
	slot.add_child(border)
	var track := ColorRect.new()
	track.name = "Track"
	track.mouse_filter = Control.MOUSE_FILTER_IGNORE
	track.color = Color(0.12, 0.05, 0.05, 0.92)
	slot.add_child(track)
	var fill := ColorRect.new()
	fill.name = "Fill"
	fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	fill.color = Color("#8d2e2e")
	slot.add_child(fill)
	return slot


func _paint_slot(slot: Control, actor: GrimActor, screen: Vector2) -> void:
	var wide := 78.0 if actor.is_boss() else 58.0
	var tall := 8.0 if actor.is_boss() else 6.0
	slot.visible = true
	slot.size = Vector2(wide + 8.0, 30.0)
	slot.position = Vector2(screen.x - slot.size.x * 0.5, screen.y - 26.0)
	var name := slot.get_node("Name") as Label
	var border := slot.get_node("Border") as ColorRect
	var track := slot.get_node("Track") as ColorRect
	var fill := slot.get_node("Fill") as ColorRect
	var show_name := actor.wants_name()
	name.visible = show_name
	if show_name:
		name.text = actor.display_name
		name.modulate = actor.name_color()
		name.position = Vector2(0, 0)
		name.size = Vector2(slot.size.x, 16)
	var show_bar := actor.wants_life_bar()
	border.visible = show_bar
	track.visible = show_bar
	fill.visible = show_bar
	if not show_bar:
		return
	var bar_y := 18.0 if show_name else 8.0
	border.position = Vector2(4, bar_y)
	border.size = Vector2(wide, tall)
	track.position = Vector2(5, bar_y + 1.0)
	track.size = Vector2(wide - 2.0, tall - 2.0)
	var ratio := clampf(actor.life_shown(), 0.0, 1.0)
	fill.position = Vector2(6, bar_y + 2.0)
	fill.size = Vector2(maxf(1.0, (wide - 4.0) * ratio), tall - 4.0)
	fill.color = actor.life_color()
