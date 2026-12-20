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
	_prepare_meshes(node)
	_hide_named(node, look.get("hide", []))
	fit_height(node, float(look.get("height", 40.0)))
	_shadows(node)
	var style := str(look.get("weapon_style", ""))
	if style != "" or GrimWeapons.has_baked_weapons(node):
		GrimWeapons.apply_style(node, style if style != "" else "axe")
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
	if node is MeshInstance3D and (node as MeshInstance3D).mesh != null and not _under_weapon(node):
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


func _prepare_meshes(root: Node) -> void:
	if root is MeshInstance3D:
		var mesh := root as MeshInstance3D
		mesh.visible = true
		mesh.extra_cull_margin = 4.0
		mesh.ignore_occlusion_culling = true
		mesh.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		if mesh.mesh:
			var local := mesh.mesh.duplicate() as Mesh
			if local:
				mesh.mesh = local
			ensure_mesh_materials(mesh)
			for i in mesh.mesh.get_surface_count():
				var mat := mesh.get_active_material(i)
				if mat == null:
					mat = fallback_material()
				if mat is BaseMaterial3D:
					var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
					copy.transparency = BaseMaterial3D.TRANSPARENCY_DISABLED
					if copy.albedo_color.a < 0.99:
						copy.albedo_color.a = 1.0
					mesh.mesh.surface_set_material(i, copy)
				elif mat is Material:
					mesh.mesh.surface_set_material(i, mat)
				mesh.set_surface_override_material(i, null)
	if root is Node3D and str(root.name) != "":
		(root as Node3D).visible = true
	for child in root.get_children():
		_prepare_meshes(child)


func _under_weapon(node: Node) -> bool:
	var current := node
	while current:
		if GrimWeapons.is_weapon_name(str(current.name)):
			return true
		current = current.get_parent()
	return false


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


static func fallback_material() -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#6a5a48")
	mat.roughness = 0.9
	mat.metallic = 0.0
	return mat


func ensure_mesh_materials(mesh_node: MeshInstance3D) -> void:
	if mesh_node == null or mesh_node.mesh == null:
		return
	if mesh_node.material_override != null:
		return
	for i in mesh_node.mesh.get_surface_count():
		if mesh_node.get_active_material(i) == null:
			mesh_node.mesh.surface_set_material(i, fallback_material())


static func ensure_tree_materials(root: Node) -> void:
	if root is MeshInstance3D:
		var mesh := root as MeshInstance3D
		if mesh.mesh != null and mesh.material_override == null:
			for i in mesh.mesh.get_surface_count():
				if mesh.get_active_material(i) == null:
					mesh.mesh.surface_set_material(i, fallback_material())
	elif root is MultiMeshInstance3D:
		var multi := root as MultiMeshInstance3D
		if multi.material_override == null and multi.multimesh != null and multi.multimesh.mesh != null:
			var mesh := multi.multimesh.mesh
			var missing := false
			for i in mesh.get_surface_count():
				if mesh.surface_get_material(i) == null:
					missing = true
					mesh.surface_set_material(i, fallback_material())
			if missing and mesh.get_surface_count() == 1 and mesh.surface_get_material(0) != null:
				multi.material_override = mesh.surface_get_material(0)
	for child in root.get_children():
		ensure_tree_materials(child)


static func release_visual(node: Node) -> void:
	if node == null:
		return
	clear_overrides(node)
	node.free()


static func clear_overrides(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh := node as MeshInstance3D
		mesh.material_override = null
		if mesh.mesh != null:
			for i in mesh.mesh.get_surface_count():
				mesh.set_surface_override_material(i, null)
		else:
			for i in mesh.get_surface_override_material_count():
				mesh.set_surface_override_material(i, null)
	elif node is MultiMeshInstance3D:
		(node as MultiMeshInstance3D).material_override = null
	for child in node.get_children():
		clear_overrides(child)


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
