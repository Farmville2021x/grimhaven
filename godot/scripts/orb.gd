class_name GrimOrb
extends Control

var ratio := 1.0
var fill := Color("#c4472f")
var caption := ""
var amount := ""
var mana := false
var _frame: Texture2D
var _time := 0.0


func _ready() -> void:
	custom_minimum_size = Vector2(168, 168)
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
	draw_circle(center, radius + 3.0, Color(0.03, 0.02, 0.02, 0.95))
	var liquid := Color("#c20e18") if not mana else Color("#1658c8")
	var deep := Color("#3a0408") if not mana else Color("#040c22")
	var light := Color("#ff5c48") if not mana else Color("#7ec4ff")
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
		draw_circle(center + Vector2(-radius * 0.22, -radius * 0.28), radius * 0.22, Color(light, 0.28))
		draw_circle(center + Vector2(-radius * 0.08, -radius * 0.38), radius * 0.08, Color(1, 1, 1, 0.35))
	if _frame:
		var frame_size := Vector2(side, side)
		var dest := Rect2(origin, frame_size)
		if mana:
			draw_set_transform(origin + Vector2(side, 0), 0.0, Vector2(-1, 1))
			draw_texture_rect(_frame, Rect2(Vector2.ZERO, frame_size), false)
			draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		else:
			draw_texture_rect(_frame, dest, false)
	else:
		draw_arc(center, radius + 8.0, 0, TAU, 64, Color("#e4c56a"), 4.0, true)
	var font := GameData.font if GameData.font else ThemeDB.fallback_font
	var value_size := 16
	var value_w := font.get_string_size(amount, HORIZONTAL_ALIGNMENT_CENTER, -1, value_size).x
	draw_string(font, center + Vector2(-value_w * 0.5, 6), amount, HORIZONTAL_ALIGNMENT_LEFT, -1, value_size, Color("#f6edd4"))
	var cap_size := 13
	var cap_w := font.get_string_size(caption, HORIZONTAL_ALIGNMENT_CENTER, -1, cap_size).x
	draw_string(font, Vector2(center.x - cap_w * 0.5, origin.y + side - 8), caption, HORIZONTAL_ALIGNMENT_LEFT, -1, cap_size, Color("#e4c56a"))
