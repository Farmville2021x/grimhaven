class_name GrimOrb
extends Control

# PR #33: the glass opening is 45% of the painted dragon frame.
# The mana dragon is the same picture, mirrored.

var ratio := 1.0
var fill := Color("#c4472f")
var caption := ""
var amount := ""
var mana := false
var _frame: Texture2D
var _time := 0.0


func _ready() -> void:
	custom_minimum_size = Vector2(220, 220)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	mana = caption.to_lower() == "mana"
	var path := "res://assets/textures/dragon-orb-frame.png"
	if ResourceLoader.exists(path):
		_frame = load(path)
	set_process(true)


func set_values(next_ratio: float, next_amount: String) -> void:
	ratio = clampf(next_ratio, 0.0, 1.0)
	amount = next_amount
	queue_redraw()


func _process(dt: float) -> void:
	_time += dt
	queue_redraw()


func _draw() -> void:
	var side := minf(size.x, size.y)
	var origin := Vector2((size.x - side) * 0.5, (size.y - side) * 0.5)
	var center := origin + Vector2(side, side) * 0.5
	var radius := side * 0.225
	draw_circle(center, radius + 8.0, Color(0.01, 0.008, 0.006, 0.98))
	draw_arc(center, radius + 5.4, 0, TAU, 56, Color(0.16, 0.12, 0.08, 0.98), 4.2, true)
	draw_arc(center, radius + 2.2, 0, TAU, 48, Color(0.42, 0.32, 0.18, 0.9), 1.6, true)
	var liquid := Color("#32060a") if not mana else Color("#071a3c")
	var deep := Color("#0c0102") if not mana else Color("#01040a")
	var light := Color("#6e221c") if not mana else Color("#245888")
	draw_circle(center, radius, deep)
	if ratio > 0.01:
		var inner := radius * 0.96
		var level := center.y + inner - inner * 2.0 * ratio
		var points := PackedVector2Array()
		var steps := 36
		for i in steps + 1:
			var x := center.x - inner + (inner * 2.0) * (float(i) / float(steps))
			var wave := sin(_time * 2.4 + float(i) * 0.45) * 2.4 + sin(_time * 3.7 + float(i) * 0.2) * 1.2
			var y := level + wave
			var dx := x - center.x
			var max_dy := sqrt(maxf(0.0, inner * inner - dx * dx))
			y = clampf(y, center.y - max_dy, center.y + max_dy)
			points.append(Vector2(x, y))
		for i in steps + 1:
			var a := PI * 0.08 + PI * 0.84 * (float(i) / float(steps))
			points.append(center + Vector2(cos(a), sin(a)) * inner)
		if points.size() >= 3:
			draw_colored_polygon(points, liquid)
		draw_circle(center + Vector2(-radius * 0.22, -radius * 0.28), radius * 0.18, Color(light, 0.16))
		draw_circle(center + Vector2(-radius * 0.08, -radius * 0.38), radius * 0.06, Color(1, 1, 1, 0.16))
	if _frame:
		var frame_size := Vector2(side, side)
		var iron := Color(0.42, 0.36, 0.28)
		if mana:
			draw_set_transform(origin + Vector2(side, 0), 0.0, Vector2(-1, 1))
			draw_texture_rect(_frame, Rect2(Vector2.ZERO, frame_size), false, iron)
			draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		else:
			draw_texture_rect(_frame, Rect2(origin, frame_size), false, iron)
	else:
		draw_arc(center, radius + 8.0, 0, TAU, 64, Color("#e4c56a"), 4.0, true)
	var font := GameData.font if GameData.font else ThemeDB.fallback_font
	var value_size := 15
	var value_w := font.get_string_size(amount, HORIZONTAL_ALIGNMENT_CENTER, -1, value_size).x
	draw_string(font, center + Vector2(-value_w * 0.5, 5), amount, HORIZONTAL_ALIGNMENT_LEFT, -1, value_size, Color("#f6edd4"))
