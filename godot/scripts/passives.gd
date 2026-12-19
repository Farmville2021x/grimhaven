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


func bounds() -> Rect2:
	var nodes: Array = data.get("nodes", [])
	if nodes.is_empty():
		return Rect2(-640, -640, 1280, 1280)
	var min_x := INF
	var min_y := INF
	var max_x := -INF
	var max_y := -INF
	for node in nodes:
		if typeof(node) != TYPE_DICTIONARY:
			continue
		var x := float(node.get("x", 0))
		var y := float(node.get("y", 0))
		min_x = minf(min_x, x)
		min_y = minf(min_y, y)
		max_x = maxf(max_x, x)
		max_y = maxf(max_y, y)
	var pad := 48.0
	return Rect2(min_x - pad, min_y - pad, (max_x - min_x) + pad * 2.0, (max_y - min_y) + pad * 2.0)


func tier_name(node: Dictionary) -> String:
	if bool(node.get("travel", false)) and str(node.get("type", "")) == "small":
		return "Path"
	match str(node.get("type", "")):
		"start":
			return "Class start"
		"keystone":
			return "Keystone"
		"notable":
			return "Notable"
		_:
			return "Small node"


func weapon_note(node: Dictionary) -> String:
	var raw = node.get("weaponStyle", null)
	if raw == null or str(raw) == "":
		return ""
	var styles: Array = raw if typeof(raw) == TYPE_ARRAY else [raw]
	var words: PackedStringArray = PackedStringArray()
	for style in styles:
		words.append(_style_words(str(style)))
	if words.is_empty():
		return ""
	return "Only while you hold %s." % " or ".join(words)


func tooltip_lines(node: Dictionary, owned: Array, class_id: String, level: int, bonus: int = 0) -> PackedStringArray:
	var lines := PackedStringArray()
	lines.append(str(node.get("name", node.get("id", "Node"))))
	lines.append(tier_name(node))
	var text := str(node.get("text", ""))
	if text != "":
		lines.append(text)
	var drawback := str(node.get("drawback", ""))
	if drawback != "":
		lines.append(drawback)
	var stats = node.get("stats", {})
	if typeof(stats) == TYPE_DICTIONARY and text == "":
		for key in stats.keys():
			lines.append("%s %s" % [str(key), str(stats[key])])
	var gate := weapon_note(node)
	if gate != "":
		lines.append(gate)
	lines.append(status_text(node, owned, class_id, level, bonus))
	return lines


func status_text(node: Dictionary, owned: Array, class_id: String, level: int, bonus: int = 0) -> String:
	var node_id := str(node.get("id", ""))
	var start := start_node(class_id)
	if str(node.get("type", "")) == "start" and node_id == start:
		return "Your starting point. It costs nothing."
	if owned.has(node_id):
		return "Allocated"
	var check := can_allocate(owned, class_id, level, node_id, bonus)
	if bool(check.get("ok", false)):
		return "Click to allocate"
	var err := str(check.get("error", ""))
	if err.contains("does not touch"):
		return "Connect an adjacent node"
	if err != "":
		return err
	return "Locked"


func _style_words(style: String) -> String:
	match style:
		"sword":
			return "a sword"
		"dual":
			return "dual blades"
		"bow":
			return "a bow"
		"magic":
			return "a staff"
		"necro":
			return "a grave charm"
		_:
			return style.replace("_", " ")
