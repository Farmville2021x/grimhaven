class_name GrimOrb
extends Control

var ratio := 1.0
var fill := Color("#c4472f")
var caption := ""
var amount := ""


func _ready() -> void:
	custom_minimum_size = Vector2(118, 132)
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func set_values(next_ratio: float, next_amount: String) -> void:
	ratio = clampf(next_ratio, 0.0, 1.0)
	amount = next_amount
	queue_redraw()


func _draw() -> void:
	var center := Vector2(size.x * 0.5, size.y * 0.42)
	var radius := minf(size.x, size.y * 0.78) * 0.46
	draw_circle(center, radius, Color(0.04, 0.025, 0.02, 0.95))
	var inner := radius * 0.86
	if ratio > 0.02:
		var level := center.y + inner - inner * 2.0 * ratio
		var points := PackedVector2Array()
		points.append(Vector2(center.x - inner, center.y + inner))
		var steps := 28
		for i in steps + 1:
			var a := PI * 0.15 + (PI * 1.7) * (float(i) / float(steps))
			var p := center + Vector2(cos(a), sin(a)) * inner
			if p.y >= level - 1.0:
				points.append(p)
		points.append(Vector2(center.x + inner, center.y + inner))
		if points.size() >= 3:
			draw_colored_polygon(points, fill)
		draw_circle(center + Vector2(0, inner * 0.15), inner * 0.55 * ratio + inner * 0.15, fill.lightened(0.12))
	draw_arc(center, radius, 0, TAU, 64, Color("#e4c56a"), 3.0, true)
	var font := GameData.font if GameData.font else ThemeDB.fallback_font
	var value_size := 15
	var value_w := font.get_string_size(amount, HORIZONTAL_ALIGNMENT_CENTER, -1, value_size).x
	draw_string(font, center + Vector2(-value_w * 0.5, 5), amount, HORIZONTAL_ALIGNMENT_LEFT, -1, value_size, Color("#f6edd4"))
	var cap_size := 13
	var cap_w := font.get_string_size(caption, HORIZONTAL_ALIGNMENT_CENTER, -1, cap_size).x
	draw_string(font, Vector2(center.x - cap_w * 0.5, size.y - 6), caption, HORIZONTAL_ALIGNMENT_LEFT, -1, cap_size, Color("#e4c56a"))
