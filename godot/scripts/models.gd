class_name GrimModels
extends RefCounted

var _cache: Dictionary = {}


func instantiate(res_path: String) -> Node3D:
	if res_path == "":
		return null
	if _cache.has(res_path):
		var cached = _cache[res_path]
		if cached is PackedScene:
			return (cached as PackedScene).instantiate() as Node3D
		return null
	if not ResourceLoader.exists(res_path):
		_cache[res_path] = null
		return null
	var loaded = load(res_path)
	if loaded is PackedScene:
		_cache[res_path] = loaded
		return (loaded as PackedScene).instantiate() as Node3D
	_cache[res_path] = null
	return null


func spawn_look(look: Dictionary) -> Node3D:
	var node := instantiate(str(look.get("path", "")))
	if node == null:
		node = instantiate(str(look.get("fallback", "")))
	if node == null and str(look.get("procedural", "")) == "bird":
		node = _bird()
	if node == null:
		node = _stand_in(float(look.get("height", 40.0)))
	_hide_named(node, look.get("hide", []))
	fit_height(node, float(look.get("height", 40.0)))
	_shadows(node)
	return node


func fit_height(node: Node3D, height: float) -> void:
	if node == null or height <= 0.0:
		return
	node.scale = Vector3.ONE
	var box := _merged_aabb(node)
	var measured := box.size.y
	if measured < 0.001:
		node.scale = Vector3.ONE * height
		return
	node.scale = Vector3.ONE * (height / measured)


func _merged_aabb(root: Node3D) -> AABB:
	var result := {"box": AABB(), "has": false}
	_collect(root, Transform3D.IDENTITY, result)
	if not bool(result["has"]):
		return AABB(Vector3.ZERO, Vector3(1, 1, 1))
	return result["box"]


func _collect(node: Node, xform: Transform3D, result: Dictionary) -> void:
	var here := xform
	if node is Node3D:
		here = xform * (node as Node3D).transform
	if node is MeshInstance3D and (node as MeshInstance3D).mesh != null:
		var ab: AABB = here * (node as MeshInstance3D).mesh.get_aabb()
		if not bool(result["has"]):
			result["box"] = ab
			result["has"] = true
		else:
			result["box"] = (result["box"] as AABB).merge(ab)
	for child in node.get_children():
		_collect(child, here, result)


func _hide_named(root: Node, names) -> void:
	if typeof(names) != TYPE_ARRAY:
		return
	for entry in names:
		var found := root.find_child(str(entry), true, false)
		if found is Node3D:
			(found as Node3D).visible = false


func _shadows(root: Node) -> void:
	if root is GeometryInstance3D:
		(root as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	for child in root.get_children():
		_shadows(child)


func _stand_in(height: float) -> Node3D:
	var mesh := CapsuleMesh.new()
	mesh.height = height
	mesh.radius = height * 0.18
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#6a5a48")
	mat.roughness = 0.9
	inst.material_override = mat
	inst.position.y = height * 0.5
	return inst


func _bird() -> Node3D:
	var body := MeshInstance3D.new()
	var mesh := SphereMesh.new()
	mesh.radius = 0.35
	mesh.height = 0.7
	body.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#1a1a1c")
	body.material_override = mat
	return body
