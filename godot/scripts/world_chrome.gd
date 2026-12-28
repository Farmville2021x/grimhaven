class_name GrimWorldChrome
extends CanvasLayer

# Razor-sharp 2D nameplates and life bars. World positions are projected with
# the gameplay camera so dozens of enemies cost no extra 3D draw calls.
# Loot names are the same kind of 2D overlay: crisp pills the player can click.

signal loot_pressed(drop_id: String)

const POOL := 96
const LOOT_POOL := 48

var _bars: Array[Control] = []
var _loot: Array[Button] = []
var _overlay: Control
var _camera: Camera3D
var _shown := 0
var _loot_shown := 0


func _ready() -> void:
	layer = 8
	_overlay = Control.new()
	_overlay.name = "LootOverlay"
	_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	_overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_overlay)
	for i in POOL:
		_bars.append(_make_slot())
		add_child(_bars[i])
	for i in LOOT_POOL:
		_loot.append(_make_loot_pill())
		_overlay.add_child(_loot[i])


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


func sync_loot(drops: Dictionary) -> void:
	if _camera == null:
		_hide_loot_from(0)
		return
	var view := get_viewport().get_visible_rect().size
	var rows: Array = []
	for id in drops.keys():
		var node: Node = drops[id]
		if node == null or not is_instance_valid(node):
			continue
		var drop: Dictionary = node.get_meta("drop", {})
		if drop.is_empty():
			continue
		var height := GameData.beam_height(str(drop.get("rarity", "common")))
		var anchor := Vector3(float(drop.get("x", 0)), height + 8.0, float(drop.get("y", 0)))
		if _camera.is_position_behind(anchor):
			continue
		var screen := _camera.unproject_position(anchor)
		if screen.x < -120.0 or screen.y < -40.0 or screen.x > view.x + 120.0 or screen.y > view.y + 40.0:
			continue
		rows.append({"id": str(drop.get("id", id)), "drop": drop, "screen": screen})
	rows.sort_custom(func(a, b): return float(a["screen"].y) < float(b["screen"].y) or (is_equal_approx(float(a["screen"].y), float(b["screen"].y)) and float(a["screen"].x) < float(b["screen"].x)))
	var placed: Array[Rect2] = []
	var used := 0
	for row in rows:
		if used >= LOOT_POOL:
			break
		var pill := _loot[used]
		_paint_loot(pill, row["drop"], row["screen"], placed)
		placed.append(Rect2(pill.position, pill.size))
		used += 1
	_hide_loot_from(used)
	_loot_shown = used


func shown_count() -> int:
	return _shown


func loot_shown_count() -> int:
	return _loot_shown


func _hide_from(start: int) -> void:
	for i in range(start, _bars.size()):
		_bars[i].visible = false


func _hide_loot_from(start: int) -> void:
	for i in range(start, _loot.size()):
		_loot[i].visible = false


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


func _make_loot_pill() -> Button:
	var pill := Button.new()
	pill.visible = false
	pill.focus_mode = Control.FOCUS_NONE
	pill.mouse_filter = Control.MOUSE_FILTER_STOP
	pill.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	pill.clip_text = false
	pill.alignment = HORIZONTAL_ALIGNMENT_CENTER
	GameData.apply_font(pill, 16)
	pill.pressed.connect(func():
		var drop_id := str(pill.get_meta("drop_id", ""))
		if drop_id != "":
			loot_pressed.emit(drop_id)
	)
	return pill


func _paint_slot(slot: Control, actor: GrimActor, screen: Vector2) -> void:
	var wide := 86.0 if actor.is_boss() else 64.0
	var tall := 9.0 if actor.is_boss() else 7.0
	var show_name := actor.wants_name()
	if show_name:
		var text_w := 18.0 + float(actor.display_name.length()) * 7.2
		if GameData.font:
			text_w = GameData.font.get_string_size(actor.display_name, HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x + 16.0
		wide = maxf(wide, text_w)
	slot.visible = true
	slot.size = Vector2(wide + 8.0, 30.0)
	slot.position = Vector2(screen.x - slot.size.x * 0.5, screen.y - 26.0)
	var name := slot.get_node("Name") as Label
	var border := slot.get_node("Border") as ColorRect
	var track := slot.get_node("Track") as ColorRect
	var fill := slot.get_node("Fill") as ColorRect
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
	if ratio < 0.35:
		fill.color = Color("#d44538")
	elif ratio < 0.65:
		fill.color = Color("#c46a32")


func _paint_loot(pill: Button, drop: Dictionary, screen: Vector2, placed: Array[Rect2]) -> void:
	var name := str(drop.get("name", ""))
	if name == "":
		name = Network.item_name(str(drop.get("itemId", "")), "Loot")
	var rarity := str(drop.get("rarity", "common"))
	var color := GrimItems.loot_label_color(drop)
	var view_h := get_viewport().get_visible_rect().size.y
	var font_size := 16 if view_h >= 860.0 else 15
	GameData.apply_font(pill, font_size)
	pill.text = name
	pill.set_meta("drop_id", str(drop.get("id", "")))
	pill.tooltip_text = GrimItems.tooltip_text(_drop_item(drop))
	var text_w := 18.0 + float(name.length()) * (8.4 if font_size >= 16 else 7.8)
	if GameData.font:
		text_w = GameData.font.get_string_size(name, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x + 22.0
	var wide := clampf(text_w, 72.0, 280.0)
	var tall := 26.0 if font_size >= 16 else 24.0
	pill.size = Vector2(wide, tall)
	pill.custom_minimum_size = pill.size
	var pos := Vector2(screen.x - wide * 0.5, screen.y - tall - 6.0)
	pos = _stack_loot(pos, pill.size, placed)
	pill.position = pos
	pill.visible = true
	pill.modulate = Color.WHITE
	_style_loot_pill(pill, color, rarity == "unique")
	pill.add_theme_color_override("font_color", color)
	pill.add_theme_color_override("font_hover_color", Color("#fff6d8"))
	pill.add_theme_color_override("font_pressed_color", Color("#fff6d8"))
	pill.add_theme_color_override("font_outline_color", Color(0.04, 0.03, 0.02, 0.95))
	pill.add_theme_constant_override("outline_size", 4)


func _stack_loot(pos: Vector2, size: Vector2, placed: Array[Rect2]) -> Vector2:
	var next := pos
	var guard := 0
	while guard < 24:
		var rect := Rect2(next, size).grow(2.0)
		var hit := false
		for other in placed:
			if rect.intersects(other):
				next.y = other.position.y - size.y - 4.0
				hit = true
				break
		if not hit:
			return next
		guard += 1
	return next


func _drop_item(drop: Dictionary) -> Dictionary:
	var item := drop.duplicate(true)
	if str(item.get("baseId", "")) == "":
		item["baseId"] = str(drop.get("itemId", ""))
	if str(item.get("name", "")) == "":
		item["name"] = Network.item_name(str(drop.get("itemId", "")), "Loot")
	return item


func _style_loot_pill(pill: Button, border: Color, unique: bool) -> void:
	var box := StyleBoxFlat.new()
	box.bg_color = Color(0.05, 0.04, 0.03, 0.86)
	box.border_color = border
	box.set_border_width_all(3 if unique else 2)
	box.set_corner_radius_all(4)
	box.content_margin_left = 10
	box.content_margin_right = 10
	box.content_margin_top = 3
	box.content_margin_bottom = 3
	box.shadow_color = Color(border.r, border.g, border.b, 0.45 if unique else 0.18)
	box.shadow_size = 8 if unique else 2
	pill.add_theme_stylebox_override("normal", box)
	var hover := box.duplicate() as StyleBoxFlat
	hover.bg_color = Color(0.12, 0.09, 0.06, 0.94)
	hover.border_color = Color("#f6e2a8")
	hover.set_border_width_all(3)
	pill.add_theme_stylebox_override("hover", hover)
	pill.add_theme_stylebox_override("pressed", hover)
	pill.add_theme_stylebox_override("focus", hover)
