class_name GrimPassives
extends RefCounted

# Passive tree helpers. Allocation still happens on the live server.
# These checks match server/passives.js so the panel can grey out a point
# before the click, and so the headless self-check can read the tree.

var data: Dictionary = {}
var by_id: Dictionary = {}


func load_from(tree: Dictionary) -> void:
	data = tree
	by_id.clear()
	for node in tree.get("nodes", []):
		if typeof(node) == TYPE_DICTIONARY and str(node.get("id", "")) != "":
			by_id[str(node.get("id"))] = node


func node_count() -> int:
	return by_id.size()


func node_by_id(node_id: String) -> Dictionary:
	var row = by_id.get(node_id, {})
	if typeof(row) == TYPE_DICTIONARY:
		return row
	return {}


func class_by_id(class_id: String) -> Dictionary:
	for cls in data.get("classes", []):
		if typeof(cls) == TYPE_DICTIONARY and str(cls.get("id", "")) == class_id:
			return cls
	return {}


func start_node(class_id: String) -> String:
	return str(class_by_id(class_id).get("startNode", ""))


func points_for_level(level: int, bonus: int = 0) -> int:
	var cap := int(data.get("levelCap", 100))
	var per := int(data.get("pointsPerLevel", 1))
	var lv := clampi(level, 1, cap)
	return (lv - 1) * per + maxi(0, bonus)


func can_allocate(owned: Array, class_id: String, level: int, node_id: String, bonus: int = 0) -> Dictionary:
	var cls := class_by_id(class_id)
	if cls.is_empty():
		return {"ok": false, "error": "Choose a class before spending points."}
	var node := node_by_id(node_id)
	if node.is_empty():
		return {"ok": false, "error": "That point is not on the tree."}
	if owned.has(node_id):
		return {"ok": false, "error": "You already have that point."}
	if str(node.get("type", "")) == "start" and node_id == str(cls.get("startNode", "")):
		return {"ok": false, "error": "You already stand on your class start."}
	var touches := false
	for edge in node.get("edges", []):
		if owned.has(str(edge)):
			touches = true
			break
	if not touches:
		return {"ok": false, "error": "That point does not touch your tree."}
	var start := str(cls.get("startNode", ""))
	var spent := 0
	for id in owned:
		if str(id) != start:
			spent += 1
	if spent >= points_for_level(level, bonus):
		return {"ok": false, "error": "You have no points left."}
	return {"ok": true}


func respec_cost(level: int, mode: String) -> Dictionary:
	var rules: Dictionary = data.get("respec", {})
	var free_until := int(rules.get("freeUntilLevel", 10))
	if level <= free_until:
		return {"free": true, "costs": []}
	if mode == "refund":
		return {"free": false, "costs": [{"itemId": str(rules.get("refundItem", "bandit_token")), "qty": int(rules.get("refundQty", 1))}]}
	var crests := maxi(1, int(ceil(float(level) / float(rules.get("resetPerLevels", 10)))))
	var costs: Array = [{"itemId": str(rules.get("resetItem", "warden_crest")), "qty": crests}]
	if mode == "class":
		costs.append({"itemId": str(rules.get("classItem", "ancient_coin")), "qty": int(rules.get("classQty", 1))})
	return {"free": false, "costs": costs}


func cost_text(cost: Dictionary) -> String:
	if bool(cost.get("free", false)):
		return "Free through level 10."
	var bits: PackedStringArray = PackedStringArray()
	for row in cost.get("costs", []):
		if typeof(row) != TYPE_DICTIONARY:
			continue
		bits.append("%d %s" % [int(row.get("qty", 1)), _item_words(str(row.get("itemId", "")))])
	if bits.is_empty():
		return ""
	return "Costs " + ", ".join(bits) + "."


func _item_words(item_id: String) -> String:
	match item_id:
		"bandit_token":
			return "Bandit Token"
		"warden_crest":
			return "Warden Crest"
		"ancient_coin":
			return "Ancient Coin"
		_:
			return item_id.replace("_", " ")


func node_radius(node: Dictionary) -> float:
	match str(node.get("type", "")):
		"start":
			return 22.0
		"keystone":
			return 16.0
		"notable":
			return 14.0
		_:
			return 11.0


func node_color(node: Dictionary) -> Color:
	match str(node.get("type", "")):
		"keystone":
			return Color("#8b1e1e")
		"notable":
			return Color("#b08d57")
		"start":
			return Color("#6a3d8f")
		_:
			return Color("#8a7f70")
