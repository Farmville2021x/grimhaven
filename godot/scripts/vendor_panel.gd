class_name GrimVendorPanel
extends PanelContainer

signal closed

var _you: Dictionary = {}
var _list: VBoxContainer
var _title: Label
var _sub: Label
var _lines: Label


func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	custom_minimum_size = Vector2(420, 520)
	GameData.apply_theme(self)
	add_theme_stylebox_override("panel", GrimhavenTheme.framed_panel("inventory"))
	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 8)
	add_child(root)
	var head := HBoxContainer.new()
	root.add_child(head)
	_title = Label.new()
	_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	GameData.apply_font(_title, 22)
	_title.modulate = Color("#e4c56a")
	head.add_child(_title)
	var close := Button.new()
	close.text = "Close"
	GameData.style_button(close)
	close.pressed.connect(hide_panel)
	head.add_child(close)
	_sub = Label.new()
	GameData.apply_font(_sub, 14)
	_sub.modulate = Color("#c8b49a")
	root.add_child(_sub)
	_lines = Label.new()
	_lines.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	GameData.apply_font(_lines, 14)
	_lines.modulate = Color("#f3e6c8")
	root.add_child(_lines)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.custom_minimum_size = Vector2(390, 360)
	root.add_child(scroll)
	_list = VBoxContainer.new()
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_list)


func show_dialogue(name: String, lines) -> void:
	visible = true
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
	refresh(you)


func hide_panel() -> void:
	visible = false
	closed.emit()


func refresh(you: Dictionary) -> void:
	_you = you
	var vendor = you.get("vendor")
	if typeof(vendor) != TYPE_DICTIONARY:
		return
	visible = true
	_title.text = str(vendor.get("name", "Vendor"))
	_sub.text = "%s  ·  %d gold" % [str(vendor.get("title", "Shop")), int(vendor.get("gold", GrimItems.gold_of(you)))]
	_lines.text = "Buy gear and gems up to your level. Sell pays a quarter of the shop price."
	_clear_list()
	var buy_head := Label.new()
	buy_head.text = "For sale"
	GameData.apply_font(buy_head, 16)
	buy_head.modulate = Color("#e4c56a")
	_list.add_child(buy_head)
	for offer in vendor.get("offers", []):
		if typeof(offer) != TYPE_DICTIONARY:
			continue
		_list.add_child(_offer_row(offer))
	var sell_head := Label.new()
	sell_head.text = "Your pack"
	GameData.apply_font(sell_head, 16)
	sell_head.modulate = Color("#e4c56a")
	_list.add_child(sell_head)
	for row in vendor.get("sell", []):
		if typeof(row) != TYPE_DICTIONARY:
			continue
		_list.add_child(_sell_row(row))


func _offer_row(offer: Dictionary) -> Control:
	var item: Dictionary = offer.get("item", {}) if typeof(offer.get("item")) == TYPE_DICTIONARY else {}
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	var icon := TextureRect.new()
	icon.custom_minimum_size = Vector2(28, 28)
	icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	icon.texture = GameData.item_icon(item)
	row.add_child(icon)
	var name := Label.new()
	name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	name.text = str(item.get("name", "Item"))
	name.modulate = GameData.rarity_color(str(item.get("rarity", "common")))
	GameData.apply_font(name, 14)
	name.tooltip_text = GrimItems.tooltip_text(item)
	row.add_child(name)
	var buy := Button.new()
	buy.text = "%d g" % int(offer.get("price", 0))
	GameData.style_button(buy, true)
	var offer_id := str(offer.get("offerId", ""))
	buy.pressed.connect(func(): Network.send_msg(GrimItems.buy_message(offer_id)))
	row.add_child(buy)
	return row


func _sell_row(entry: Dictionary) -> Control:
	var row := HBoxContainer.new()
	var name := Label.new()
	name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var qty := int(entry.get("qty", 1))
	name.text = str(entry.get("name", "Item")) + (("  ×%d" % qty) if qty > 1 else "")
	name.modulate = GameData.rarity_color(str(entry.get("rarity", "common")))
	GameData.apply_font(name, 14)
	row.add_child(name)
	var sell := Button.new()
	sell.text = "Sell %d g" % int(entry.get("price", 0))
	GameData.style_button(sell)
	var uid := str(entry.get("uid", ""))
	sell.pressed.connect(func(): Network.send_msg(GrimItems.sell_message(uid)))
	row.add_child(sell)
	return row


func _clear_list() -> void:
	for child in _list.get_children():
		child.queue_free()
