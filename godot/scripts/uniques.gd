class_name GrimUniques
extends RefCounted

# Unique weapons, hip flasks, ground drops, glow pulse, and bow Draw morphs.
# Paths and sockets match client/uniques.js and shared/uniques.js.

const RIGHT_SOCKETS: PackedStringArray = ["hand_R_socket", "handslot.r", "hand.r", "hand_R"]
const LEFT_SOCKETS: PackedStringArray = ["hand_L_socket", "handslot.l", "hand.l", "hand_L"]
const HIP_SOCKETS: PackedStringArray = ["pelvis", "hips"]
const DROP_SCALE := 20.0
const UNIQUE_IDS: PackedStringArray = [
	"shadowfang", "cairn_cleaver", "wrathbrand", "duskwhisper", "widowmakers",
	"crowfeather_bow", "nightpiercer", "plaguewood_longbow", "rimeheart_staff",
	"pyre_of_the_hollow_saint", "mourning_star", "gravetenders_scepter", "lichbone",
	"pallbearers_tithe", "wardens_lantern", "bloodgroove_tonic", "twinflash_draught",
	"fletchers_philter", "cinder_measure", "grave_milk", "wardens_reserve",
	"ashen_ward", "kingsblood",
]


static func model_path(rel: String) -> String:
	if rel == "":
		return ""
	if rel.begins_with("res://"):
		return rel
	return "res://assets/models/" + rel.trim_prefix("/")


static func icon_path(rel: String) -> String:
	if rel == "":
		return ""
	if rel.begins_with("res://"):
		return rel
	return "res://assets/icons/" + rel.trim_prefix("/")


static func is_built_in_weapon(node_name: String) -> bool:
	if node_name.begins_with("Weapon_"):
		return true
	return node_name.begins_with("1H_") or node_name.begins_with("2H_") or node_name == "Knife" or node_name.begins_with("Throwable")


static func glow_factor(time: float, phase: float = 0.0) -> float:
	return 0.82 + 0.18 * sin(time * 2.15 + phase)


static func glow_phase(text: String) -> float:
	var n := 0
	for i in text.length():
		n = (n * 33 + text.unicode_at(i)) % 1000
	return (float(n) / 1000.0) * TAU


static func find_skeleton(root: Node) -> Skeleton3D:
	if root is Skeleton3D:
		return root
	for child in root.get_children():
		var found := find_skeleton(child)
		if found:
			return found
	return null


static func find_bone(skel: Skeleton3D, names: PackedStringArray) -> int:
	if skel == null:
		return -1
	for bone_name in names:
		var idx := skel.find_bone(bone_name)
		if idx >= 0:
			return idx
	return -1


static func attach_to_bone(skel: Skeleton3D, bone_idx: int, model: Node3D, tag: String) -> BoneAttachment3D:
	if skel == null or bone_idx < 0 or model == null:
		return null
	var attach := BoneAttachment3D.new()
	attach.name = tag
	attach.bone_idx = bone_idx
	skel.add_child(attach)
	model.position = Vector3.ZERO
	model.rotation = Vector3.ZERO
	model.scale = Vector3.ONE
	attach.add_child(model)
	return attach


static func hide_built_in_weapons(root: Node) -> void:
	if root is Node3D and is_built_in_weapon(root.name) and not _under_unique(root):
		(root as Node3D).visible = false
	for child in root.get_children():
		hide_built_in_weapons(child)


static func show_built_in_weapons(root: Node) -> void:
	if root is Node3D and is_built_in_weapon(root.name) and not _under_unique(root):
		(root as Node3D).visible = true
	for child in root.get_children():
		show_built_in_weapons(child)


static func _under_unique(node: Node) -> bool:
	var current := node
	while current:
		if current.has_meta("unique_model"):
			return true
		current = current.get_parent()
	return false


static func collect_glow(root: Node, glow_name: String, phase: float) -> Array:
	var entries: Array = []
	_collect_glow(root, glow_name, phase, entries)
	return entries


static func _collect_glow(node: Node, glow_name: String, phase: float, entries: Array) -> void:
	if node is MeshInstance3D:
		var mesh := node as MeshInstance3D
		var count := mesh.get_surface_override_material_count()
		if mesh.mesh:
			count = maxi(count, mesh.mesh.get_surface_count())
		for i in count:
			var mat := mesh.get_active_material(i)
			if mat == null:
				continue
			var named := glow_name != "" and mat.resource_name == glow_name
			if not named and not str(mat.resource_name).ends_with("_glow"):
				continue
			var copy := mat.duplicate()
			mesh.set_surface_override_material(i, copy)
			var base := 1.0
			if copy is StandardMaterial3D:
				var std := copy as StandardMaterial3D
				std.emission_enabled = true
				if std.emission_energy_multiplier > 0.0:
					base = std.emission_energy_multiplier
			entries.append({"mat": copy, "base": base, "phase": phase})
	for child in node.get_children():
		_collect_glow(child, glow_name, phase, entries)


static func apply_glow(entries: Array, time: float) -> void:
	for entry in entries:
		if typeof(entry) != TYPE_DICTIONARY:
			continue
		var mat = entry.get("mat")
		if mat is StandardMaterial3D:
			(mat as StandardMaterial3D).emission_energy_multiplier = float(entry.get("base", 1.0)) * glow_factor(time, float(entry.get("phase", 0.0)))


static func blend_shape_index(mesh: MeshInstance3D, shape_name: String) -> int:
	if mesh == null or mesh.mesh == null:
		return -1
	for i in mesh.mesh.get_blend_shape_count():
		if str(mesh.mesh.get_blend_shape_name(i)) == shape_name:
			return i
	return -1


static func read_draw(root: Node, shape_name: String) -> float:
	var found := {"value": -1.0}
	_read_draw(root, shape_name, found, false)
	return float(found["value"])


static func _read_draw(node: Node, shape_name: String, found: Dictionary, under_unique: bool) -> void:
	if float(found["value"]) >= 0.0:
		return
	var unique := under_unique or node.has_meta("unique_model")
	if node is MeshInstance3D and not unique:
		var mesh := node as MeshInstance3D
		var idx := blend_shape_index(mesh, shape_name)
		if idx >= 0:
			found["value"] = mesh.get_blend_shape_value(idx)
			return
	for child in node.get_children():
		_read_draw(child, shape_name, found, unique)


static func write_draw(root: Node, shape_name: String, value: float) -> void:
	_write_draw(root, shape_name, value, false)


static func _write_draw(node: Node, shape_name: String, value: float, under_unique: bool) -> void:
	var unique := under_unique or node.has_meta("unique_model")
	if node is MeshInstance3D and unique:
		var mesh := node as MeshInstance3D
		var idx := blend_shape_index(mesh, shape_name)
		if idx >= 0:
			mesh.set_blend_shape_value(idx, value)
	for child in node.get_children():
		_write_draw(child, shape_name, value, unique)


static func make_drop(models: GrimModels, visual: Dictionary) -> Node3D:
	var path := model_path(str(visual.get("drop", "")))
	var node := models.instantiate(path)
	if node == null:
		return null
	node.set_meta("unique_model", true)
	node.scale = Vector3.ONE * DROP_SCALE
	var ring := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = 0.62
	torus.outer_radius = 0.82
	ring.mesh = torus
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color("#e0a040")
	mat.emission_enabled = true
	mat.emission = Color("#e0a040")
	mat.emission_energy_multiplier = 1.15
	ring.material_override = mat
	ring.rotation.x = PI * 0.5
	ring.position.y = 0.04
	ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var root := Node3D.new()
	root.add_child(ring)
	root.add_child(node)
	return root
