class_name GrimWeapons
extends RefCounted

# Built-in weapon meshes match client/orc-weapons.js and client/uniques.js.
# Hide every Weapon_* / BowString / KayKit prop, then show only the equipped set.

const STYLES := {
	"axe": ["Weapon_Axe"],
	"sword": ["Weapon_Sword"],
	"dual": ["Weapon_DaggerR", "Weapon_DaggerL"],
	"bow": ["Weapon_Bow", "BowString"],
	"magic": ["Weapon_Staff"],
	"necro": ["Weapon_Wand"],
}

const CLASS_STYLE := {
	"knight": "sword",
	"warrior": "sword",
	"reaver": "dual",
	"ranger": "bow",
	"mage": "magic",
	"necromancer": "necro",
}


static func class_style(class_id: String) -> String:
	return str(CLASS_STYLE.get(class_id, "axe"))


static func resolve_style(style: String, fallback: String = "axe") -> String:
	if STYLES.has(style):
		return style
	var key := style.strip_edges().to_lower()
	if key in ["axe", "mace", "club", "greatsword", "maul", "sword"]:
		return "sword"
	if key in ["dagger", "daggers", "claw", "claws"]:
		return "dual"
	if key == "crossbow":
		return "bow"
	if key == "staff":
		return "magic"
	if key in ["wand", "scepter", "sceptre"]:
		return "necro"
	if STYLES.has(fallback):
		return fallback
	return "axe"


static func style_for_item(item: Dictionary, fallback: String = "axe") -> String:
	if item.is_empty():
		return resolve_style("", fallback)
	var style := str(item.get("style", ""))
	if style == "":
		var row := GrimItems.catalog_row(item)
		style = str(row.get("style", ""))
	return resolve_style(style, fallback)


static func has_baked_weapons(root: Node) -> bool:
	if root == null:
		return false
	if weapon_id(root) != "":
		return true
	for child in root.get_children():
		if has_baked_weapons(child):
			return true
	return false


static func canonical_weapon_name(node_name: String) -> String:
	var trimmed := node_name
	var split := trimmed.rfind("_")
	if split > 0 and trimmed.substr(split + 1).is_valid_int():
		trimmed = trimmed.substr(0, split)
	return trimmed


static func is_weapon_name(node_name: String) -> bool:
	var canonical := canonical_weapon_name(node_name)
	if canonical.begins_with("Weapon_"):
		return true
	if canonical == "BowString":
		return true
	return canonical.begins_with("1H_") or canonical.begins_with("2H_") or canonical == "Knife" or canonical.begins_with("Throwable") or canonical.ends_with("_Shield") or canonical == "Mug"


static func weapon_id(node: Node) -> String:
	if node == null:
		return ""
	if is_weapon_name(str(node.name)):
		return canonical_weapon_name(str(node.name))
	var parent := node.get_parent()
	if parent and is_weapon_name(str(parent.name)):
		return canonical_weapon_name(str(parent.name))
	if node is MeshInstance3D:
		var mesh := (node as MeshInstance3D).mesh
		if mesh and is_weapon_name(str(mesh.resource_name)):
			return canonical_weapon_name(str(mesh.resource_name))
		if mesh:
			for i in mesh.get_surface_count():
				var mat := (node as MeshInstance3D).get_active_material(i)
				if mat == null:
					continue
				var hint := str(mat.resource_name)
				if hint.begins_with("M_"):
					hint = hint.substr(2)
				if is_weapon_name(hint):
					return canonical_weapon_name(hint)
	return ""


static func apply_style(root: Node, style: String) -> String:
	var resolved := resolve_style(style)
	if root == null:
		return resolved
	var show := {}
	for mesh_name in STYLES[resolved]:
		show[str(mesh_name)] = true
	_apply(root, resolved, show, false)
	return resolved


static func hide_all(root: Node) -> void:
	if root == null:
		return
	_apply(root, "", {}, false)


static func visible_weapon_names(root: Node) -> PackedStringArray:
	var names := PackedStringArray()
	_collect_visible(root, names, false)
	names.sort()
	return names


static func expected_visible(style: String) -> PackedStringArray:
	var resolved := resolve_style(style)
	var names := PackedStringArray()
	for mesh_name in STYLES[resolved]:
		names.append(str(mesh_name))
	names.sort()
	return names


static func _apply(node: Node, style: String, show: Dictionary, under_unique: bool) -> void:
	var unique := under_unique or node.has_meta("unique_model")
	if node is Node3D and not unique:
		var weapon_name := weapon_id(node)
		if weapon_name != "":
			var want := show.has(weapon_name)
			if not want and style != "":
				want = _tagged_style(node) == style
			(node as Node3D).visible = want
	if node is GeometryInstance3D:
		(node as GeometryInstance3D).extra_cull_margin = 8.0
	for child in node.get_children():
		_apply(child, style, show, unique)


static func _collect_visible(node: Node, names: PackedStringArray, under_unique: bool) -> void:
	var unique := under_unique or node.has_meta("unique_model")
	if node is Node3D and not unique and (node as Node3D).visible:
		var weapon_name := weapon_id(node)
		if weapon_name != "" and not names.has(weapon_name):
			names.append(weapon_name)
	for child in node.get_children():
		_collect_visible(child, names, unique)


static func _is_weapon_node(node: Node) -> bool:
	if is_weapon_name(str(node.name)):
		return true
	var parent := node.get_parent()
	if parent and is_weapon_name(str(parent.name)) and node is MeshInstance3D:
		return false
	return false


static func _tagged_style(node: Node) -> String:
	if node.has_meta("weaponStyle"):
		return str(node.get_meta("weaponStyle"))
	if node.has_meta("extras"):
		var extras = node.get_meta("extras")
		if typeof(extras) == TYPE_DICTIONARY:
			return str(extras.get("weaponStyle", ""))
	return ""
