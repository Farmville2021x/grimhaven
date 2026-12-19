class_name GrimItems
extends RefCounted

# Pack, paper doll, tooltips, and the item messages the live server accepts.
# Slot ids and the 12 by 5 pack match docs/items-protocol.md.

const GRID_COLS := 12
const GRID_ROWS := 5
const EQUIPMENT_SLOTS: PackedStringArray = [
	"mainHand", "offHand", "helmet", "body", "gloves", "boots", "belt",
	"amulet", "ring1", "ring2", "flask1", "flask2", "flask3", "flask4", "flask5",
]
const DOLL_SLOTS: PackedStringArray = [
	"helmet", "amulet", "mainHand", "body", "offHand", "gloves", "belt", "boots", "ring1", "ring2",
]
const FLASK_SLOTS: PackedStringArray = ["flask1", "flask2", "flask3", "flask4", "flask5"]
const SLOT_LABEL := {
	"mainHand": "Main hand",
	"offHand": "Off hand",
	"helmet": "Helmet",
	"body": "Body armour",
	"gloves": "Gloves",
	"boots": "Boots",
	"belt": "Belt",
	"amulet": "Amulet",
	"ring1": "Ring",
	"ring2": "Ring",
	"flask1": "Flask",
	"flask2": "Flask",
	"flask3": "Flask",
	"flask4": "Flask",
	"flask5": "Flask",
}
const KEEP_SELL: PackedStringArray = ["gold", "bandit_token", "warden_crest", "ancient_coin"]


static func rarity_label(rarity: String) -> String:
	match rarity:
		"magic":
			return "Magic"
		"rare":
			return "Rare"
		"unique":
			return "Unique"
		_:
			return "Common"


static func item_of(entry) -> Dictionary:
	if typeof(entry) != TYPE_DICTIONARY:
		return {}
	if typeof(entry.get("item")) == TYPE_DICTIONARY:
		return entry.get("item")
	return entry


static func uid_of(item: Dictionary) -> String:
	return str(item.get("uid", ""))


static func base_id(item: Dictionary) -> String:
	var id := str(item.get("baseId", item.get("itemId", item.get("id", ""))))
	return id


static func is_gem(item: Dictionary) -> bool:
	return str(item.get("type", "")) == "gem" or str(item.get("gemId", "")) != ""


static func gold_of(you: Dictionary) -> int:
	var vendor = you.get("vendor")
	if typeof(vendor) == TYPE_DICTIONARY and vendor.has("gold"):
		return int(vendor.get("gold", 0))
	var total := 0
	for entry in you.get("inventory", []):
		var item := item_of(entry)
		if base_id(item) == "gold" or str(item.get("name", "")).to_lower() == "gold":
			total += int(item.get("qty", entry.get("qty", 1) if typeof(entry) == TYPE_DICTIONARY else 1))
	return total


static var _catalog: Dictionary = {}


static func catalog_row(item: Dictionary) -> Dictionary:
	var id := base_id(item)
	var row = _items().get(id, {})
	if typeof(row) == TYPE_DICTIONARY:
		return row
	return {}


static func _items() -> Dictionary:
	if not _catalog.is_empty():
		return _catalog
	var path := "res://assets/data/items.json"
	if not FileAccess.file_exists(path):
		return _catalog
	var parsed = JSON.parse_string(FileAccess.get_file_as_string(path))
	var rows = parsed.get("items", []) if typeof(parsed) == TYPE_DICTIONARY else parsed
	if typeof(rows) == TYPE_ARRAY:
		for entry in rows:
			if typeof(entry) == TYPE_DICTIONARY and str(entry.get("id", "")) != "":
				_catalog[str(entry.get("id"))] = entry
	return _catalog


static func visual_of(item: Dictionary) -> Dictionary:
	if typeof(item.get("visual")) == TYPE_DICTIONARY:
		return item.get("visual")
	var row := catalog_row(item)
	if typeof(row.get("visual")) == TYPE_DICTIONARY:
		return row.get("visual")
	return {}


static func icon_path(item: Dictionary) -> String:
	var visual := visual_of(item)
	var icon := str(visual.get("icon", ""))
	if icon != "":
		if icon.begins_with("res://"):
			return icon
		if icon.begins_with("uniques/") or icon.ends_with(".png") or icon.ends_with(".svg"):
			return "res://assets/icons/" + icon.trim_prefix("/")
	var glyph := silhouette(item)
	if glyph == "skill":
		glyph = "gem"
	elif glyph == "support":
		glyph = "gem-support"
	return "res://assets/icons/items/%s.png" % glyph


static func silhouette(item: Dictionary) -> String:
	if is_gem(item):
		return "support" if str(item.get("gemKind", "")) == "support" else "skill"
	var row := catalog_row(item)
	var equip := str(row.get("equip", item.get("equip", "")))
	var style := str(row.get("style", item.get("style", "")))
	if style == "bow":
		return "bow"
	if style == "magic":
		return "staff"
	if style == "necro":
		return "charm"
	if style == "dual":
		return "daggers"
	if style == "sword":
		return "sword"
	if str(item.get("baseId", "")) == "gold" or str(row.get("currency", "")) != "":
		return "coin"
	if equip == "weapon":
		return "sword"
	if equip == "offhand" or equip == "shield" or equip == "quiver":
		return "shield" if str(row.get("offhand", item.get("offhand", ""))) in ["shield", "buckler"] else "lantern"
	if equip == "helmet" or equip == "helm":
		return "helmet"
	if equip == "body" or equip == "armour" or equip == "armor" or equip == "chest":
		return "body"
	if equip != "":
		return equip
	if str(item.get("flask", "")) != "" or int(item.get("maxCharges", 0)) > 0:
		return "flask"
	return "stack"


static func tooltip_lines(item: Dictionary) -> PackedStringArray:
	var lines := PackedStringArray()
	if item.is_empty():
		return lines
	var rarity := str(item.get("rarity", "common"))
	lines.append(str(item.get("name", "Item")))
	lines.append("%s  ·  item level %d" % [rarity_label(rarity), int(item.get("itemLevel", 1))])
	var row := catalog_row(item)
	var base_name := str(item.get("baseName", row.get("baseName", row.get("name", ""))))
	if base_name != "" and base_name != str(item.get("name", "")):
		lines.append(base_name)
	if is_gem(item):
		var kind := "Support gem" if str(item.get("gemKind", "")) == "support" else "Skill gem"
		lines.append("%s  ·  gem level %d" % [kind, int(item.get("gemLevel", 1))])
		var need := int(item.get("requiredLevel", 1))
		if need > 1:
			lines.append("Requires level %d" % need)
	if int(item.get("hands", 1)) == 2:
		lines.append("Two-handed")
	if row.has("damage"):
		lines.append("Damage %s" % str(row.get("damage")))
	if row.has("cooldown"):
		lines.append("Attack every %ss" % str(row.get("cooldown")))
	if row.has("range"):
		lines.append("Range %s" % str(row.get("range")))
	if int(item.get("maxCharges", 0)) > 0:
		lines.append("Charges %d / %d" % [int(item.get("charges", 0)), int(item.get("maxCharges", 0))])
	for affix in item.get("affixes", []):
		if typeof(affix) != TYPE_DICTIONARY:
			continue
		var text := str(affix.get("text", ""))
		if text == "":
			continue
		if affix.get("active", true) == false:
			text += "  (Not active yet)"
		lines.append(text)
	if item.get("affixes", []).is_empty():
		for roll in item.get("rolls", []):
			if typeof(roll) == TYPE_DICTIONARY and str(roll.get("text", "")) != "":
				lines.append(str(roll.get("text")))
	var sockets: Array = item.get("sockets", [])
	if sockets.size() > 0:
		lines.append("%d sockets" % sockets.size())
		for group in item.get("links", []):
			if typeof(group) == TYPE_ARRAY and group.size() > 1:
				lines.append("%d linked" % group.size())
	var desc := str(row.get("description", item.get("description", "")))
	if desc != "":
		lines.append(desc)
	if int(item.get("qty", 1)) > 1:
		lines.append("Stack of %d" % int(item.get("qty", 1)))
	return lines


static func tooltip_text(item: Dictionary) -> String:
	return "\n".join(tooltip_lines(item))


static func find_pack(you: Dictionary, uid: String) -> Dictionary:
	for entry in you.get("inventory", []):
		if typeof(entry) != TYPE_DICTIONARY:
			continue
		var item := item_of(entry)
		if uid_of(item) == uid or str(entry.get("uid", "")) == uid:
			return entry
	return {}


static func find_free(you: Dictionary, item: Dictionary) -> Vector2i:
	var w := maxi(1, int(item.get("w", 1)))
	var h := maxi(1, int(item.get("h", 1)))
	var taken := {}
	for entry in you.get("inventory", []):
		if typeof(entry) != TYPE_DICTIONARY:
			continue
		var held := item_of(entry)
		var x0 := int(entry.get("x", 0))
		var y0 := int(entry.get("y", 0))
		for y in range(y0, y0 + maxi(1, int(held.get("h", 1)))):
			for x in range(x0, x0 + maxi(1, int(held.get("w", 1)))):
				taken["%d:%d" % [x, y]] = true
	for y in GRID_ROWS:
		for x in GRID_COLS:
			if x + w > GRID_COLS or y + h > GRID_ROWS:
				continue
			var ok := true
			for yy in range(y, y + h):
				for xx in range(x, x + w):
					if taken.has("%d:%d" % [xx, yy]):
						ok = false
			if ok:
				return Vector2i(x, y)
	return Vector2i(-1, -1)


static func default_slot(item: Dictionary) -> String:
	var row := catalog_row(item)
	var equip := str(row.get("equip", item.get("equip", "")))
	match equip:
		"weapon":
			return "mainHand"
		"offhand", "shield", "quiver":
			return "offHand"
		"helmet", "helm":
			return "helmet"
		"body", "armour", "armor", "chest":
			return "body"
		"gloves":
			return "gloves"
		"boots":
			return "boots"
		"belt":
			return "belt"
		"amulet":
			return "amulet"
		"ring":
			return "ring1"
		"flask", "potion":
			return "flask1"
		_:
			if is_gem(item):
				return ""
			if int(item.get("maxCharges", 0)) > 0:
				return "flask1"
			return ""


static func equip_message(uid: String, slot: String = "") -> Dictionary:
	if slot == "":
		return {"type": "equip", "uid": uid, "from": uid}
	return {"type": "equip", "from": uid, "slot": slot}


static func unequip_message(slot: String, x: int, y: int) -> Dictionary:
	return {"type": "unequip", "slot": slot, "x": x, "y": y}


static func move_message(uid: String, x: int, y: int) -> Dictionary:
	return {"type": "moveItem", "from": uid, "x": x, "y": y}


static func socket_message(gem_uid: String, host_uid: String, socket_index: int) -> Dictionary:
	return {"type": "socketGem", "from": gem_uid, "item": host_uid, "socketIndex": socket_index}


static func unsocket_message(host_uid: String, socket_index: int, x: int, y: int) -> Dictionary:
	return {"type": "unsocketGem", "item": host_uid, "socketIndex": socket_index, "x": x, "y": y}


static func sell_message(uid: String) -> Dictionary:
	return {"type": "vendorSell", "uid": uid}


static func buy_message(offer_id: String) -> Dictionary:
	return {"type": "vendorBuy", "offerId": offer_id}


static func flask_message(slot: String) -> Dictionary:
	return {"type": "useFlask", "slot": slot}


static func bind_message(slot: int, gem_uid) -> Dictionary:
	return {"type": "setSkillSlot", "slot": slot, "gemItemId": gem_uid}
