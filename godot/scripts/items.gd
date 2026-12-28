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
static var _gems: Dictionary = {}
static var _potions: Dictionary = {}
static var _prices: Dictionary = {}


static func catalog_row(item: Dictionary) -> Dictionary:
	var id := base_id(item)
	var row = _items().get(id, {})
	if typeof(row) == TYPE_DICTIONARY:
		return row
	return {}


static func _items() -> Dictionary:
	if not _catalog.is_empty():
		return _catalog
	_index_catalog("res://assets/data/items.json", "items")
	_index_catalog("res://assets/data/bases.json", "bases")
	return _catalog


static func _index_catalog(path: String, key: String) -> void:
	if not FileAccess.file_exists(path):
		return
	var parsed = JSON.parse_string(FileAccess.get_file_as_string(path))
	var rows = parsed.get(key, []) if typeof(parsed) == TYPE_DICTIONARY else parsed
	if typeof(rows) != TYPE_ARRAY:
		return
	for entry in rows:
		if typeof(entry) == TYPE_DICTIONARY and str(entry.get("id", "")) != "":
			var id := str(entry.get("id"))
			if not _catalog.has(id):
				_catalog[id] = entry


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
	var id := base_id(item)
	if id == "gold" or str(item.get("name", "")).to_lower() == "gold" or _truthy(row.get("currency", item.get("currency", false))):
		return "coin"
	var style := str(item.get("style", row.get("style", "")))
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
	var slot := str(item.get("slot", row.get("slot", "")))
	var equip := str(item.get("equip", row.get("equip", "")))
	var offhand := str(item.get("offhand", row.get("offhand", "")))
	if equip == "weapon" or slot == "mainHand":
		return "sword"
	if slot == "offHand" or equip in ["offhand", "shield", "quiver"]:
		return "shield" if offhand in ["shield", "buckler"] else "lantern"
	if slot in ["helmet", "helm"] or equip in ["helmet", "helm"]:
		return "helmet"
	if slot in ["body", "armour", "armor", "chest"] or equip in ["body", "armour", "armor", "chest"]:
		return "body"
	if slot == "gloves" or equip == "gloves":
		return "gloves"
	if slot == "boots" or equip == "boots":
		return "boots"
	if slot == "belt" or equip == "belt":
		return "belt"
	if slot == "amulet" or equip == "amulet":
		return "amulet"
	if slot == "ring" or equip == "ring":
		return "ring"
	if slot == "flask" or equip in ["flask", "potion"] or str(item.get("flask", row.get("flask", ""))) != "" or int(item.get("maxCharges", 0)) > 0:
		return "flask"
	if id.ends_with("_token") or id.ends_with("_crest") or id.ends_with("_coin"):
		return "coin"
	return "stack"


static func _truthy(value) -> bool:
	return value == true or str(value) == "true" or str(value) == "1"


static func tooltip_lines(item: Dictionary) -> PackedStringArray:
	var card := tooltip_card(item)
	var lines := PackedStringArray()
	if card.is_empty():
		return lines
	lines.append(str(card.get("name", "Item")))
	lines.append(str(card.get("tier", "")))
	for line in card.get("body", []):
		lines.append(str(line))
	return lines


static func tooltip_card(item: Dictionary) -> Dictionary:
	if item.is_empty():
		return {}
	var rarity := str(item.get("rarity", "common"))
	var row := catalog_row(item)
	var body: PackedStringArray = []
	var base_name := str(item.get("baseName", row.get("baseName", row.get("name", ""))))
	if base_name != "" and base_name != str(item.get("name", "")):
		body.append(base_name)
	elif str(row.get("name", "")) != "" and str(row.get("name", "")) != str(item.get("name", "")):
		body.append(str(row.get("name")))
	var need := int(item.get("requiredLevel", row.get("requiredLevel", 0)))
	if need > 1 and not is_gem(item):
		body.append("Requires level %d" % need)
	if is_gem(item):
		var gem_id := str(item.get("gemId", ""))
		if gem_id == "":
			gem_id = str(item.get("baseId", item.get("itemId", ""))).trim_prefix("gem_")
		var gem := _gem_row(gem_id)
		var kind := "Support gem" if str(item.get("gemKind", gem.get("gemKind", ""))) == "support" else "Skill gem"
		body.append("%s  ·  gem level %d" % [kind, int(item.get("gemLevel", 1))])
		var gem_need := int(item.get("requiredLevel", gem.get("requiredLevel", 1)))
		if gem_need > 1:
			body.append("Requires level %d" % gem_need)
		if str(item.get("gemKind", gem.get("gemKind", gem.get("kind", "")))) != "support":
			var mana_cost := gem_mana_cost(item, gem)
			body.append("No mana cost" if mana_cost <= 0 else "Mana %d" % mana_cost)
		if gem.has("cooldown") or item.has("cooldown"):
			body.append("Cooldown %ss" % str(item.get("cooldown", gem.get("cooldown"))))
		var gem_desc := str(item.get("description", gem.get("description", "")))
		if gem_desc != "":
			body.append(gem_desc)
	if int(item.get("hands", row.get("hands", 1))) == 2:
		body.append("Two-handed")
	if item.has("damage") or row.has("damage"):
		body.append("Damage %s" % str(item.get("damage", row.get("damage"))))
	if item.has("cooldown") or row.has("cooldown"):
		if not is_gem(item):
			var cd := float(item.get("cooldown", row.get("cooldown", 0)))
			if cd > 0.0:
				body.append("Attack speed %.2f/s" % (1.0 / cd))
				body.append("Attack every %ss" % str(item.get("cooldown", row.get("cooldown"))))
	if item.has("crit") or row.has("crit") or item.has("critChance") or row.has("critChance"):
		body.append("Critical strike %s%%" % str(item.get("crit", item.get("critChance", row.get("crit", row.get("critChance"))))))
	if item.has("range") or row.has("range"):
		body.append("Range %s" % str(item.get("range", row.get("range"))))
	if item.has("armour") or row.has("armour") or item.has("armor") or row.has("armor"):
		body.append("Armour %s" % str(item.get("armour", item.get("armor", row.get("armour", row.get("armor"))))))
	if item.has("evasion") or row.has("evasion"):
		body.append("Evasion %s" % str(item.get("evasion", row.get("evasion"))))
	if item.has("bulwark") or row.has("bulwark") or item.has("energyShield") or row.has("energyShield"):
		body.append("Energy shield %s" % str(item.get("energyShield", item.get("bulwark", row.get("energyShield", row.get("bulwark"))))))
	_append_flask_lines(body, item, row)
	for line in affix_lines(item):
		body.append(line)
	var sockets: Array = sockets_of(item)
	if sockets.size() > 0:
		body.append("%d sockets" % sockets.size())
		for i in sockets.size():
			var gem := socket_gem(sockets[i])
			if gem.is_empty():
				body.append("Socket %d  ·  empty  ·  %s" % [i + 1, socket_attr_name(i, item)])
			else:
				body.append("Socket %d  ·  %s" % [i + 1, str(gem.get("name", "Gem"))])
		for group in item.get("links", []):
			if typeof(group) == TYPE_ARRAY and group.size() > 1:
				body.append("%d linked" % group.size())
	var desc := str(row.get("description", item.get("description", "")))
	if desc != "" and not is_gem(item):
		body.append(desc)
	if int(item.get("qty", 1)) > 1:
		body.append("Stack of %d" % int(item.get("qty", 1)))
	var sell := sell_value(item)
	if sell > 0:
		body.append("Sell value %d gold" % sell)
	return {
		"name": str(item.get("name", "Item")),
		"rarity": rarity,
		"tier": "%s  ·  item level %d" % [rarity_label(rarity), int(item.get("itemLevel", 1))],
		"body": body,
	}


static func sell_value(item: Dictionary) -> int:
	if item.is_empty():
		return 0
	var id := base_id(item)
	if id in KEEP_SELL or str(item.get("name", "")).to_lower() == "gold":
		return 0
	var prices := _price_table()
	var listed := float(item.get("price", -1))
	var base := listed
	if not (is_gem(item) and listed >= 0.0):
		var row: Dictionary = prices.get(str(item.get("rarity", "common")), prices.get("common", {"buy": 12, "perLevel": 2}))
		var level := maxi(1, int(item.get("itemLevel", 1)))
		base = float(row.get("buy", 12)) + float(level - 1) * float(row.get("perLevel", 2))
	var rate := float(prices.get("sellRate", 0.25))
	var each := maxi(1, int(floor(base * rate)))
	return each * maxi(1, int(item.get("qty", 1)))


static func _append_flask_lines(body: PackedStringArray, item: Dictionary, row: Dictionary) -> void:
	var max_charges := int(item.get("maxCharges", row.get("maxCharges", 0)))
	if max_charges <= 0 and str(item.get("flask", row.get("flask", ""))) == "":
		return
	if max_charges > 0:
		body.append("Charges %d / %d" % [int(item.get("charges", max_charges)), max_charges])
	var flask_kind := str(item.get("flask", row.get("flask", "")))
	var tier := _flask_tier(int(item.get("itemLevel", row.get("itemLevel", 1))))
	if item.has("life") or row.has("life") or (flask_kind in ["life", "hybrid"] and not tier.is_empty()):
		body.append("Restores %s life" % str(item.get("life", row.get("life", tier.get("life", "")))))
	if item.has("mana") or row.has("mana") or (flask_kind in ["mana", "hybrid"] and not tier.is_empty()):
		body.append("Restores %s mana" % str(item.get("mana", row.get("mana", tier.get("mana", "")))))
	if item.has("duration") or row.has("duration") or tier.has("duration"):
		body.append("Over %ss" % str(item.get("duration", row.get("duration", tier.get("duration", "")))))
	if item.has("useCost") or row.has("useCost") or tier.has("useCost"):
		body.append("Sip uses %s charges" % str(item.get("useCost", row.get("useCost", tier.get("useCost", "")))))


static func affix_lines(item: Dictionary) -> PackedStringArray:
	var lines := PackedStringArray()
	if item.is_empty():
		return lines
	var rows: Array = []
	for key in ["affixes", "mods", "rolledAffixes", "rolls"]:
		var value = item.get(key, [])
		if typeof(value) == TYPE_ARRAY and not value.is_empty():
			rows = value
			break
	for affix in rows:
		if typeof(affix) == TYPE_STRING:
			var plain := str(affix).strip_edges()
			if plain != "":
				lines.append(plain)
			continue
		if typeof(affix) != TYPE_DICTIONARY:
			continue
		var text := str(affix.get("text", affix.get("label", "")))
		if text == "":
			continue
		if text.contains("{value}"):
			var sample := ""
			if affix.get("value") != null:
				sample = str(affix.get("value"))
			elif affix.get("min") != null and affix.get("max") != null:
				sample = "%s–%s" % [str(affix.get("min")), str(affix.get("max"))]
			text = text.replace("{value}", sample)
		var inactive: bool = affix.get("active", true) == false or text.begins_with("Not active yet")
		if inactive and not text.contains("Not active yet"):
			text += "  (Not active yet)"
		if not lines.has(text):
			lines.append(text)
	return lines


static func gem_mana_cost(item: Dictionary, gem: Dictionary = {}) -> int:
	if item.has("mana"):
		return maxi(0, int(item.get("mana", 0)))
	var row := gem if not gem.is_empty() else _gem_row(str(item.get("gemId", item.get("baseId", ""))).trim_prefix("gem_"))
	var base := float(row.get("mana", 0))
	var level := maxi(1, int(item.get("gemLevel", 1)))
	var per := 0.0
	var per_level = row.get("perLevel", {})
	if typeof(per_level) == TYPE_DICTIONARY:
		per = float(per_level.get("mana", 0))
	return maxi(0, int(round(base * (1.0 + float(level - 1) * per))))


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


static func item_fits_slot(item: Dictionary, slot: String) -> bool:
	if item.is_empty() or slot == "":
		return false
	if is_gem(item):
		return false
	var row := catalog_row(item)
	var equip := str(row.get("equip", item.get("equip", "")))
	var item_slot := str(row.get("slot", item.get("slot", "")))
	if slot == "mainHand":
		return equip == "weapon" or item_slot == "mainHand"
	if slot == "offHand":
		return item_slot == "offHand" or equip in ["offhand", "shield", "quiver"]
	if slot == "ring1" or slot == "ring2":
		return item_slot == "ring" or equip == "ring"
	if slot.begins_with("flask"):
		return item_slot == "flask" or equip in ["flask", "potion"] or int(item.get("maxCharges", 0)) > 0
	if slot == "helmet":
		return item_slot == "helmet" or equip in ["helmet", "helm"]
	if slot == "body":
		return item_slot == "body" or equip in ["body", "armour", "armor", "chest"]
	return item_slot == slot or equip == slot


static func pack_entry_at(you: Dictionary, x: int, y: int, ignore_uid: String = "") -> Dictionary:
	for entry in you.get("inventory", []):
		if typeof(entry) != TYPE_DICTIONARY:
			continue
		var item := item_of(entry)
		if item.is_empty():
			continue
		if ignore_uid != "" and uid_of(item) == ignore_uid:
			continue
		var x0 := int(entry.get("x", 0))
		var y0 := int(entry.get("y", 0))
		var w := maxi(1, int(item.get("w", 1)))
		var h := maxi(1, int(item.get("h", 1)))
		if x >= x0 and y >= y0 and x < x0 + w and y < y0 + h:
			return entry
	return {}


static func can_place(you: Dictionary, item: Dictionary, x: int, y: int, ignore_uid: String = "") -> bool:
	var w := maxi(1, int(item.get("w", 1)))
	var h := maxi(1, int(item.get("h", 1)))
	if x < 0 or y < 0 or x + w > GRID_COLS or y + h > GRID_ROWS:
		return false
	for yy in range(y, y + h):
		for xx in range(x, x + w):
			if not pack_entry_at(you, xx, yy, ignore_uid).is_empty():
				return false
	return true


static func socket_columns(item: Dictionary) -> int:
	var count := sockets_of(item).size()
	if count <= 0:
		return 1
	return maxi(1, mini(maxi(1, int(item.get("w", 1))), count))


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


static func sockets_of(item: Dictionary) -> Array:
	var sockets = item.get("sockets", [])
	if typeof(sockets) != TYPE_ARRAY:
		return []
	return sockets


static func socket_gem(socket) -> Dictionary:
	if typeof(socket) != TYPE_DICTIONARY:
		return {}
	var gem = socket.get("gem")
	if typeof(gem) == TYPE_DICTIONARY:
		return gem
	return {}


static func socket_empty(socket) -> bool:
	return socket_gem(socket).is_empty()


static func first_empty_socket(host: Dictionary) -> int:
	var sockets := sockets_of(host)
	for i in sockets.size():
		if socket_empty(sockets[i]):
			return i
	return -1


static func host_by_uid(you: Dictionary, uid: String) -> Dictionary:
	if uid == "":
		return {}
	var equipment = you.get("equipment", {})
	if typeof(equipment) == TYPE_DICTIONARY:
		for slot in equipment.keys():
			var worn = equipment.get(slot)
			if typeof(worn) == TYPE_DICTIONARY and uid_of(worn) == uid:
				return worn
	return item_of(find_pack(you, uid))


static func gem_attr(gem: Dictionary) -> String:
	var tags: Array = gem.get("tags", [])
	if tags.is_empty():
		var gem_id := str(gem.get("gemId", ""))
		var row := _gem_row(gem_id)
		if not row.is_empty():
			tags = row.get("tags", [])
	var joined := ""
	for tag in tags:
		joined += " " + str(tag).to_lower()
	if joined.contains("minion") or joined.contains("spell") or joined.contains("curse"):
		return "int"
	if joined.contains("bow") or joined.contains("projectile") or joined.contains("trap"):
		return "dex"
	if joined.contains("attack") or joined.contains("melee") or joined.contains("slam") or joined.contains("strike"):
		return "str"
	if str(gem.get("gemKind", "")) == "support":
		return "white"
	return "white"


static func socket_attr_name(index: int, host: Dictionary) -> String:
	var sockets := sockets_of(host)
	if index >= 0 and index < sockets.size():
		var gem := socket_gem(sockets[index])
		if not gem.is_empty():
			match gem_attr(gem):
				"str":
					return "Strength"
				"dex":
					return "Dexterity"
				"int":
					return "Intelligence"
				_:
					return "White"
	return "White"


static func socket_color_for(gem: Dictionary, empty: bool = false) -> Color:
	if empty or gem.is_empty():
		return Color("#d8d0c4")
	var painted := str(gem.get("color", ""))
	if painted.begins_with("#"):
		return Color(painted)
	match gem_attr(gem):
		"str":
			return Color("#d23a3a")
		"dex":
			return Color("#3caf5a")
		"int":
			return Color("#3c78e6")
		_:
			return Color("#d8d0c4")


static func can_socket_into(gem: Dictionary, host: Dictionary) -> bool:
	if not is_gem(gem) or host.is_empty() or is_gem(host):
		return false
	return first_empty_socket(host) >= 0


static func loot_label_color(drop: Dictionary) -> Color:
	var item_id := str(drop.get("itemId", "")).to_lower()
	var name := str(drop.get("name", "")).to_lower()
	if item_id == "gold" or name == "gold" or item_id.ends_with("_token") or item_id.ends_with("_crest") or item_id.ends_with("_coin"):
		return Color("#e0b45a")
	var gem_kind := str(drop.get("gemKind", ""))
	if gem_kind != "" or item_id.begins_with("gem_"):
		var gem_id := item_id.trim_prefix("gem_")
		var row := _gem_row(gem_id)
		var painted := str(drop.get("color", ""))
		if painted == "":
			painted = str(row.get("color", ""))
		if painted.begins_with("#"):
			var tint := Color(painted)
			if tint.g > tint.r and tint.g > tint.b:
				return Color("#3dcf8a")
			if tint.b > tint.r and tint.b >= tint.g:
				return Color("#4aa3ff")
			if tint.r > 0.55 and tint.g < 0.45:
				return Color("#e24b4b")
			return Color("#2ec4b6")
		return Color("#2ec4b6") if gem_kind != "support" else Color("#7ddec8")
	match str(drop.get("rarity", "common")):
		"magic":
			return Color("#3d8bff")
		"rare":
			return Color("#f2d230")
		"unique":
			return Color("#ff7a18")
		_:
			return Color("#f4f0e6")


static func _gem_row(gem_id: String) -> Dictionary:
	if gem_id == "":
		return {}
	var row = _gem_catalog().get(gem_id, {})
	if typeof(row) == TYPE_DICTIONARY:
		return row
	return {}


static func _flask_tier(item_level: int) -> Dictionary:
	var potions := _potion_file()
	var chosen := {}
	for tier in potions.get("tiers", []):
		if typeof(tier) != TYPE_DICTIONARY:
			continue
		if int(tier.get("itemLevel", 1)) <= item_level:
			chosen = tier
	return chosen


static func _potion_file() -> Dictionary:
	if not _potions.is_empty():
		return _potions
	var path := "res://assets/data/potions.json"
	if FileAccess.file_exists(path):
		var parsed = JSON.parse_string(FileAccess.get_file_as_string(path))
		if typeof(parsed) == TYPE_DICTIONARY:
			_potions = parsed
	return _potions


static func _price_table() -> Dictionary:
	if not _prices.is_empty():
		return _prices
	_prices = {
		"sellRate": 0.25,
		"common": {"buy": 12, "perLevel": 2},
		"magic": {"buy": 40, "perLevel": 8},
		"rare": {"buy": 200, "perLevel": 24},
		"unique": {"buy": 500, "perLevel": 30},
	}
	var path := "res://assets/data/vendors.json"
	if FileAccess.file_exists(path):
		var parsed = JSON.parse_string(FileAccess.get_file_as_string(path))
		if typeof(parsed) == TYPE_DICTIONARY:
			if parsed.has("sellRate"):
				_prices["sellRate"] = parsed.get("sellRate")
			if typeof(parsed.get("prices")) == TYPE_DICTIONARY:
				for key in parsed.get("prices").keys():
					_prices[str(key)] = parsed.get("prices")[key]
	return _prices


static func _gem_catalog() -> Dictionary:
	if not _gems.is_empty():
		return _gems
	for path in ["res://assets/data/gems.json", "res://assets/data/supports.json"]:
		if not FileAccess.file_exists(path):
			continue
		var parsed = JSON.parse_string(FileAccess.get_file_as_string(path))
		if typeof(parsed) == TYPE_ARRAY:
			for gem in parsed:
				if typeof(gem) == TYPE_DICTIONARY and str(gem.get("id", "")) != "":
					_gems[str(gem.get("id"))] = gem
		elif typeof(parsed) == TYPE_DICTIONARY:
			for key in parsed.keys():
				if str(key).begins_with("_"):
					continue
				var gem = parsed[key]
				if typeof(gem) == TYPE_DICTIONARY:
					var id := str(gem.get("id", key))
					_gems[id] = gem
	return _gems
