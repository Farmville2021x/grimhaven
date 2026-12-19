class_name GrimhavenTheme
extends RefCounted

# Dark-medieval gothic UI. Textures come from the browser client after sync.

const GOLD := Color("#e4c56a")
const GOLD_DIM := Color("#8a7044")
const INK := Color("#f3e6c8")
const DIM := Color("#c8b49a")
const PANEL := Color(0.07, 0.045, 0.035, 0.94)
const IRON := Color("#1a1410")
const BLOOD := Color("#9a1c24")


static func build() -> Theme:
	var theme := Theme.new()
	var font := _font()
	if font:
		theme.default_font = font
	theme.default_font_size = 16

	var panel := _panel_box()
	theme.set_stylebox("panel", "Panel", panel)
	theme.set_stylebox("panel", "PanelContainer", panel)
	theme.set_stylebox("panel", "PopupPanel", panel)
	theme.set_stylebox("panel", "TooltipPanel", _tooltip_box())

	theme.set_stylebox("normal", "Button", _button_box(Color("#2a1c14"), GOLD_DIM))
	theme.set_stylebox("hover", "Button", _button_box(Color("#3d2818"), GOLD))
	theme.set_stylebox("pressed", "Button", _button_box(Color("#1a100c"), Color("#c4a05a")))
	theme.set_stylebox("focus", "Button", _button_box(Color("#3d2818"), GOLD))
	theme.set_stylebox("disabled", "Button", _button_box(Color("#16110e"), Color("#4a3c2c")))
	theme.set_color("font_color", "Button", INK)
	theme.set_color("font_hover_color", "Button", Color("#fff6df"))
	theme.set_color("font_pressed_color", "Button", GOLD)
	theme.set_color("font_disabled_color", "Button", Color("#6a5c4c"))
	theme.set_font_size("font_size", "Button", 16)

	theme.set_stylebox("normal", "LineEdit", _line_box(false))
	theme.set_stylebox("focus", "LineEdit", _line_box(true))
	theme.set_color("font_color", "LineEdit", INK)
	theme.set_color("font_placeholder_color", "LineEdit", Color("#8d7d68"))
	theme.set_color("caret_color", "LineEdit", GOLD)

	theme.set_color("font_color", "Label", INK)
	theme.set_font_size("font_size", "Label", 16)

	theme.set_stylebox("panel", "ItemList", _panel_box())
	theme.set_color("font_color", "ItemList", INK)
	theme.set_color("font_selected_color", "ItemList", Color("#1a1008"))
	theme.set_stylebox("selected", "ItemList", _button_box(GOLD, GOLD))
	theme.set_stylebox("selected_focus", "ItemList", _button_box(GOLD, GOLD))
	theme.set_stylebox("cursor", "ItemList", _button_box(Color("#3d2818"), GOLD))

	theme.set_stylebox("background", "ProgressBar", _line_box(false))
	theme.set_stylebox("fill", "ProgressBar", _button_box(Color("#c4a05a"), GOLD))

	theme.set_stylebox("slider", "HSlider", _line_box(false))
	theme.set_stylebox("grabber_area", "HSlider", _button_box(Color("#6a4a22"), GOLD))
	theme.set_stylebox("grabber_area_highlight", "HSlider", _button_box(Color("#8a6230"), GOLD))

	theme.set_stylebox("panel", "ScrollContainer", StyleBoxEmpty.new())
	return theme


static func apply_to(node: Node) -> void:
	var theme := build()
	_apply(node, theme)


static func framed_panel(kind: String = "iron") -> StyleBox:
	var path := "res://assets/textures/ui-dark-iron.png"
	if kind == "login":
		path = "res://assets/textures/login-frame.png"
	elif kind == "inventory":
		path = "res://assets/textures/inventory-frame.png"
	elif kind == "tray":
		path = "res://assets/textures/hud-tray-frame.png"
	if ResourceLoader.exists(path):
		var box := StyleBoxTexture.new()
		box.texture = load(path)
		if kind == "tray":
			box.texture_margin_left = 28
			box.texture_margin_right = 28
			box.texture_margin_top = 22
			box.texture_margin_bottom = 22
		elif kind == "login" or kind == "inventory":
			box.texture_margin_left = 48
			box.texture_margin_right = 48
			box.texture_margin_top = 56
			box.texture_margin_bottom = 48
		else:
			box.texture_margin_left = 18
			box.texture_margin_right = 18
			box.texture_margin_top = 18
			box.texture_margin_bottom = 18
		box.content_margin_left = 22
		box.content_margin_right = 22
		box.content_margin_top = 18
		box.content_margin_bottom = 16
		return box
	return _panel_box()


static func skill_slot(primary: bool = false) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = Color("#120e0b") if not primary else Color("#2a160e")
	box.border_color = GOLD if primary else GOLD_DIM
	box.set_border_width_all(2)
	box.border_width_top = 2
	box.border_width_left = 2
	box.set_corner_radius_all(2)
	box.shadow_color = Color(0, 0, 0, 0.55)
	box.shadow_size = 4
	box.content_margin_left = 6
	box.content_margin_right = 6
	box.content_margin_top = 6
	box.content_margin_bottom = 6
	return box


static func _font() -> Font:
	var path := "res://assets/fonts/Cinzel-wght.ttf"
	if ResourceLoader.exists(path):
		var loaded = load(path)
		if loaded is Font:
			return loaded
	return null


static func _panel_box() -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = PANEL
	box.border_color = GOLD_DIM
	box.set_border_width_all(2)
	box.set_corner_radius_all(3)
	box.shadow_color = Color(0, 0, 0, 0.55)
	box.shadow_size = 10
	box.content_margin_left = 16
	box.content_margin_right = 16
	box.content_margin_top = 14
	box.content_margin_bottom = 14
	return box


static func _tooltip_box() -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = Color(0.08, 0.05, 0.03, 0.96)
	box.border_color = GOLD
	box.set_border_width_all(1)
	box.set_corner_radius_all(2)
	box.content_margin_left = 10
	box.content_margin_right = 10
	box.content_margin_top = 8
	box.content_margin_bottom = 8
	return box


static func _button_box(bg: Color, border: Color) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = bg
	box.border_color = border
	box.set_border_width_all(1)
	box.border_width_top = 2
	box.set_corner_radius_all(2)
	box.content_margin_left = 12
	box.content_margin_right = 12
	box.content_margin_top = 8
	box.content_margin_bottom = 8
	return box


static func _line_box(focus: bool) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = Color("#100c0a")
	box.border_color = GOLD if focus else GOLD_DIM
	box.set_border_width_all(1)
	box.set_corner_radius_all(2)
	box.content_margin_left = 10
	box.content_margin_right = 10
	box.content_margin_top = 8
	box.content_margin_bottom = 8
	return box


static func _apply(node: Node, theme: Theme) -> void:
	if node is Control:
		(node as Control).theme = theme
	for child in node.get_children():
		_apply(child, theme)
