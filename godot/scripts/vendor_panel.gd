class_name GrimVendorPanel
extends PanelContainer

signal closed

var _you: Dictionary = {}
var _list: VBoxContainer
var _title: Label
var _sub: Label
var _lines: Label
var _tabs: HBoxContainer
var _tab := "gear"
var _sig := ""
var _scroll: ScrollContainer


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
	_title = Label.new()
	_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_title.clip_text = true
	GameData.apply_font(_title, 22)
	_title.modulate = Color("#e4c56a")
	head.add_child(_title)
	var close := Button.new()
	close.text = "Close"
	GameData.style_button(close)
	close.pressed.connect(hide_panel)
	head.add_child(close)
	_sub = Label.new()
	_sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	GameData.apply_font(_sub, 14)
	_sub.modulate = Color("#c8b49a")
	root.add_child(_sub)
	_lines = Label.new()
	_lines.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	GameData.apply_font(_lines, 14)
	_lines.modulate = Color("#f3e6c8")
	root.add_child(_lines)
	_tabs = HBoxContainer.new()
	_tabs.add_theme_constant_override("separation", 6)
	root.add_child(_tabs)
	_add_tab("gear", "Gear")
	_add_tab("gems", "Gems")
	_add_tab("sell", "Sell")
	_scroll = ScrollContainer.new()
	_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root.add_child(_scroll)
	_list = VBoxContainer.new()
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_list.add_theme_constant_override("separation", 6)
	_scroll.add_child(_list)


func _add_tab(id: String, caption: String) -> void:
	var btn := Button.new()
	btn.name = id
	btn.text = caption
	btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	GameData.style_button(btn, id == _tab)
	btn.pressed.connect(func(): _pick_tab(id))
	_tabs.add_child(btn)


func _pick_tab(id: String) -> void:
	_tab = id
	_sig = ""
	_paint_tabs()
	if typeof(_you.get("vendor")) == TYPE_DICTIONARY:
		refresh(_you)


func _paint_tabs() -> void:
	for child in _tabs.get_children():
		if child is Button:
			GameData.style_button(child as Button, str(child.name) == _tab)


func fit_to_view(view: Vector2, hud_top: float) -> void:
	var width := clampf(view.x * 0.34, 320.0, 460.0)
	if view.x <= 1100.0:
		width = clampf(view.x * 0.42, 300.0, 400.0)
	var top := 18.0
	var bottom := hud_top - 16.0 if hud_top > 0.0 else view.y - 18.0
	var height := maxf(280.0, bottom - top)
	custom_minimum_size = Vector2(width, height)
	size = Vector2(width, height)
	position = Vector2(16.0, top)
	if _scroll:
		_scroll.custom_minimum_size = Vector2(width - 56.0, maxf(140.0, height - 210.0))


func show_dialogue(name: String, lines) -> void:
	visible = true
	_sig = ""
	_tabs.visible = false
	_title.text = name if name != "" else "Talk"
	_sub.text = "A word in town."
	var text := ""
	if typeof(lines) == TYPE_ARRAY:
		for line in lines:
			text += str(line) + "\n"
	_lines.text = text.strip_edges()
	_clear_list()


func show_vendor(you: Dictionary) -> void:
	visible = true
	_tabs.visible = true
	_sig = ""
	refresh(you)


func hide_panel() -> void:
	visible = false
	_sig = ""
	closed.emit()


func refresh(you: Dictionary) -> void:
	_you = you
	var vendor = you.get("vendor")
	if typeof(vendor) != TYPE_DICTIONARY:
		return
	visible = true
	_tabs.visible = true
	var next := JSON.stringify({
		"n": vendor.get("name", ""),
		"g": vendor.get("gold", 0),
		"t": _tab,
		"o": vendor.get("offers", []),
		"s": vendor.get("sell", []),
	})
	if next == _sig:
		return
	_sig = next
	_title.text = str(vendor.get("name", "Vendor"))
	_sub.text = "%s  ·  %d gold" % [str(vendor.get("title", "Shop")), int(vendor.get("gold", GrimItems.gold_of(you)))]
	_lines.text = "Buy gear and gems up to your level. Sell pays a quarter of the shop price."
	_paint_tabs()
	_clear_list()
	if _tab == "sell":
		_fill_sell(vendor)
	elif _tab == "gems":
		_fill_offers(vendor, true)
	else:
		_fill_offers(vendor, false)


func _fill_offers(vendor: Dictionary, gems_only: bool) -> void:
	var any := false
	for offer in vendor.get("offers", []):
		if typeof(offer) != TYPE_DICTIONARY:
			continue
		var item: Dictionary = offer.get("item", {}) if typeof(offer.get("item")) == TYPE_DICTIONARY else {}
		var gem := GrimItems.is_gem(item)
		if gems_only != gem:
			continue
		any = true
		_list.add_child(_offer_row(offer, item))
	if not any:
		_list.add_child(_empty("Nothing in this tray right now."))


func _fill_sell(vendor: Dictionary) -> void:
	var any := false
	for row in vendor.get("sell", []):
		if typeof(row) != TYPE_DICTIONARY:
			continue
		any = true
		_list.add_child(_sell_row(row))
	if not any:
		_list.add_child(_empty("Your pack has nothing Mira will buy."))


func _offer_row(offer: Dictionary, item: Dictionary) -> Control:
	var row := PanelContainer.new()
	row.add_theme_stylebox_override("panel", _row_box())
	var line := HBoxContainer.new()
	line.add_theme_constant_override("separation", 8)
	row.add_child(line)
	var icon := TextureRect.new()
	icon.custom_minimum_size = Vector2(32, 32)
	icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	icon.texture = GameData.item_icon(item)
	line.add_child(icon)
	var copy := VBoxContainer.new()
	copy.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	copy.add_theme_constant_override("separation", 0)
	line.add_child(copy)
	var name := Label.new()
	name.text = str(item.get("name", "Item"))
	name.clip_text = true
	name.modulate = GameData.rarity_color(str(item.get("rarity", "common")))
	GameData.apply_font(name, 15)
	var tip := GrimItems.tooltip_text(item)
	name.tooltip_text = tip
	row.tooltip_text = tip
	copy.add_child(name)
	var meta := Label.new()
	if GrimItems.is_gem(item):
		var kind := "Support gem" if str(item.get("gemKind", "")) == "support" else "Skill gem"
		meta.text = "%s  ·  level %d" % [kind, int(item.get("gemLevel", item.get("requiredLevel", 1)))]
	else:
		meta.text = "%s  ·  item level %d" % [GrimItems.rarity_label(str(item.get("rarity", "common"))), int(item.get("itemLevel", 1))]
	meta.modulate = Color("#c8b49a")
	GameData.apply_font(meta, 12)
	copy.add_child(meta)
	var buy := Button.new()
	buy.text = "%d g" % int(offer.get("price", 0))
	buy.custom_minimum_size = Vector2(72, 36)
	GameData.style_button(buy, true)
	var offer_id := str(offer.get("offerId", ""))
	buy.pressed.connect(func(): Network.send_msg(GrimItems.buy_message(offer_id)))
	line.add_child(buy)
	return row


func _sell_row(entry: Dictionary) -> Control:
	var row := PanelContainer.new()
	row.add_theme_stylebox_override("panel", _row_box())
	var line := HBoxContainer.new()
	line.add_theme_constant_override("separation", 8)
	row.add_child(line)
	var name := Label.new()
	name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	name.clip_text = true
	var qty := int(entry.get("qty", 1))
	name.text = str(entry.get("name", "Item")) + (("  ×%d" % qty) if qty > 1 else "")
	name.modulate = GameData.rarity_color(str(entry.get("rarity", "common")))
	GameData.apply_font(name, 14)
	if str(entry.get("gemId", "")) != "" or str(entry.get("type", "")) == "gem":
		var tip := GrimItems.tooltip_text(_sell_tip_item(entry))
		name.tooltip_text = tip
		row.tooltip_text = tip
	var icon := TextureRect.new()
	icon.custom_minimum_size = Vector2(32, 32)
	icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	icon.texture = GameData.item_icon(entry)
	line.add_child(icon)
	line.add_child(name)
	var sell := Button.new()
	sell.text = "Sell %d g" % int(entry.get("price", 0))
	sell.custom_minimum_size = Vector2(96, 34)
	GameData.style_button(sell)
	var uid := str(entry.get("uid", ""))
	sell.pressed.connect(func(): Network.send_msg(GrimItems.sell_message(uid)))
	line.add_child(sell)
	return row


func _sell_tip_item(entry: Dictionary) -> Dictionary:
	var packed := GrimItems.find_pack(_you, str(entry.get("uid", "")))
	var held := GrimItems.item_of(packed)
	if not held.is_empty():
		return held
	return entry


func _empty(text: String) -> Label:
	var label := Label.new()
	label.text = text
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	GameData.apply_font(label, 14)
	label.modulate = Color("#c8b49a")
	return label


func _row_box() -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = Color(0.08, 0.05, 0.04, 0.72)
	box.border_color = Color("#6a5430")
	box.set_border_width_all(1)
	box.content_margin_left = 8
	box.content_margin_right = 8
	box.content_margin_top = 6
	box.content_margin_bottom = 6
	return box


func _clear_list() -> void:
	for child in _list.get_children():
		_list.remove_child(child)
		child.free()
