class_name GrimMapBuilder
extends RefCounted

const METRE := 21.0
const CHUNK := 384.0
const SMALL_RANGE := 1800.0

var _models := GrimModels.new()
var _materials: Dictionary = {}
var _lights := 0
var _mesh_cache: Dictionary = {}


func build(map: Dictionary) -> Node3D:
	_lights = 0
	_mesh_cache.clear()
	var root := Node3D.new()
	root.name = "Zone"
	var art := str(map.get("art", ""))
	root.add_child(_terrain(map, art))
	root.add_child(_props(map))
	return root


func _terrain(map: Dictionary, art: String) -> MeshInstance3D:
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var tiles: Array = map.get("tiles", [])
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for row in rows:
		for col in cols:
			var i := row * cols + col
			if i >= tiles.size():
				continue
			var tile := int(tiles[i])
			var x0 := col * ts
			var z0 := row * ts
			var x1 := x0 + ts
			var z1 := z0 + ts
			var y := 0.0
			if tile == GrimSim.T_WATER:
				y = -2.5
			elif tile == GrimSim.T_WALL or tile == GrimSim.T_WELL:
				_box(st, x0, z0, x1, z1, 0.0, 10.0, GameData.tile_tint(tile))
				continue
			_quad(st, x0, z0, x1, z1, y, GameData.tile_tint(tile))
	var mesh := st.commit()
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.name = "Ground"
	var mat := StandardMaterial3D.new()
	mat.roughness = 0.92
	mat.metallic = 0.0
	mat.vertex_color_use_as_albedo = true
	var tex_path := GameData.ground_texture(GrimSim.T_GRASS, art)
	if tex_path != "":
		var tex = load(tex_path)
		if tex is Texture2D:
			mat.albedo_texture = tex
			mat.uv1_scale = Vector3(0.08, 0.08, 1)
	inst.material_override = mat
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	return inst


func _quad(st: SurfaceTool, x0: float, z0: float, x1: float, z1: float, y: float, color: Color) -> void:
	st.set_color(color)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z0))
	st.add_vertex(Vector3(x0, y, z0))
	st.set_color(color)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z0))
	st.add_vertex(Vector3(x1, y, z0))
	st.set_color(color)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z1))
	st.add_vertex(Vector3(x1, y, z1))
	st.set_color(color)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z0))
	st.add_vertex(Vector3(x0, y, z0))
	st.set_color(color)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z1))
	st.add_vertex(Vector3(x1, y, z1))
	st.set_color(color)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z1))
	st.add_vertex(Vector3(x0, y, z1))


func _box(st: SurfaceTool, x0: float, z0: float, x1: float, z1: float, y0: float, y1: float, color: Color) -> void:
	_quad(st, x0, z0, x1, z1, y1, color.lightened(0.08))
	_wall(st, Vector3(x0, y0, z0), Vector3(x1, y0, z0), Vector3(x1, y1, z0), Vector3(x0, y1, z0), color)
	_wall(st, Vector3(x1, y0, z1), Vector3(x0, y0, z1), Vector3(x0, y1, z1), Vector3(x1, y1, z1), color.darkened(0.1))
	_wall(st, Vector3(x0, y0, z1), Vector3(x0, y0, z0), Vector3(x0, y1, z0), Vector3(x0, y1, z1), color.darkened(0.16))
	_wall(st, Vector3(x1, y0, z0), Vector3(x1, y0, z1), Vector3(x1, y1, z1), Vector3(x1, y1, z0), color.darkened(0.05))


func _wall(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: Color) -> void:
	var normal := (b - a).cross(d - a).normalized()
	for point in [a, b, c, a, c, d]:
		st.set_color(color)
		st.set_normal(normal)
		st.set_uv(Vector2(point.x, point.z))
		st.add_vertex(point)


func _props(map: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = "Props"
	var props: Array = map.get("props", [])
	var batches := {}
	var singles: Array = []
	for prop in props:
		if typeof(prop) != TYPE_DICTIONARY:
			continue
		var model_name := str(prop.get("model", ""))
		if model_name == "":
			singles.append(prop)
			continue
		var path := _model_path(model_name)
		if path == "":
			singles.append(prop)
			continue
		var list: Array = batches.get(path, [])
		list.append(prop)
		batches[path] = list
	for path in batches.keys():
		var list: Array = batches[path]
		if list.size() >= 3:
			_spawn_batches(root, str(path), list)
		else:
			for prop in list:
				_spawn_single(root, prop)
	for prop in singles:
		_spawn_single(root, prop)
	return root


func _model_path(model_name: String) -> String:
	var env_path := "res://assets/models/env/%s.glb" % model_name
	if ResourceLoader.exists(env_path) or FileAccess.file_exists(env_path):
		return env_path
	var loose_path := "res://assets/models/%s.glb" % model_name
	if ResourceLoader.exists(loose_path) or FileAccess.file_exists(loose_path):
		return loose_path
	return ""


func _spawn_batches(root: Node3D, path: String, list: Array) -> void:
	var parts := _mesh_parts(path)
	if parts.is_empty():
		for prop in list:
			_spawn_single(root, prop)
		return
	var chunks := {}
	for prop in list:
		var key := _chunk_key(float(prop.get("x", 0.0)), float(prop.get("y", 0.0)))
		var bucket: Array = chunks.get(key, [])
		bucket.append(prop)
		chunks[key] = bucket
	var model_name := str(list[0].get("model", ""))
	var shadows := _casts_shadow(model_name)
	var small := _is_small(model_name)
	for key in chunks.keys():
		var bucket: Array = chunks[key]
		for part in parts:
			var mesh: Mesh = part["mesh"]
			if mesh == null:
				continue
			var multi := MultiMesh.new()
			multi.transform_format = MultiMesh.TRANSFORM_3D
			multi.mesh = mesh
			multi.instance_count = bucket.size()
			var local: Transform3D = part["xform"]
			for i in bucket.size():
				multi.set_instance_transform(i, _prop_xform(bucket[i]) * local)
			var inst := MultiMeshInstance3D.new()
			inst.multimesh = multi
			inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
			if small:
				inst.visibility_range_end = SMALL_RANGE
				inst.visibility_range_end_margin = 48.0
				inst.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
			root.add_child(inst)
		for prop in bucket:
			_attach_prop_fx(root, prop)


func _spawn_single(root: Node3D, prop: Dictionary) -> void:
	var node := _prop_node(prop)
	if node == null:
		return
	node.position = Vector3(float(prop.get("x", 0.0)), float(prop.get("lift", 0.0)), float(prop.get("y", 0.0)))
	node.rotation.y = float(prop.get("yaw", 0.0))
	root.add_child(node)


func _attach_prop_fx(root: Node3D, prop: Dictionary) -> void:
	var holder := Node3D.new()
	holder.position = Vector3(float(prop.get("x", 0.0)), float(prop.get("lift", 0.0)), float(prop.get("y", 0.0)))
	holder.rotation.y = float(prop.get("yaw", 0.0))
	var lit := _maybe_light(holder, prop)
	var kind := str(prop.get("kind", ""))
	var caption := ""
	if kind == "exit":
		caption = str(prop.get("name", ""))
	if caption != "":
		holder.add_child(_caption(caption, 46.0))
	if lit or caption != "":
		root.add_child(holder)
	else:
		holder.free()


func _prop_xform(prop: Dictionary) -> Transform3D:
	var scale := METRE * float(prop.get("scale", 1.0))
	var basis := Basis.from_euler(Vector3(0.0, float(prop.get("yaw", 0.0)), 0.0)).scaled(Vector3.ONE * scale)
	return Transform3D(basis, Vector3(float(prop.get("x", 0.0)), float(prop.get("lift", 0.0)), float(prop.get("y", 0.0))))


func _chunk_key(x: float, z: float) -> String:
	return "%d:%d" % [int(floor(x / CHUNK)), int(floor(z / CHUNK))]


func _mesh_parts(path: String) -> Array:
	if _mesh_cache.has(path):
		return _mesh_cache[path]
	var parts: Array = []
	var node := _models.instantiate(path)
	if node:
		_collect_mesh_parts(node, Transform3D.IDENTITY, parts)
		node.free()
	_mesh_cache[path] = parts
	return parts


func _collect_mesh_parts(node: Node, xform: Transform3D, parts: Array) -> void:
	var here := xform
	if node is Node3D:
		here = xform * (node as Node3D).transform
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh != null and mesh_node.visible:
			parts.append({"mesh": mesh_node.mesh, "xform": here})
	for child in node.get_children():
		_collect_mesh_parts(child, here, parts)


func _is_small(model_name: String) -> bool:
	return model_name.begins_with("rock_") or model_name.begins_with("bush_") or model_name == "grass_tufts" or model_name == "crow" or model_name.begins_with("headstone_") or model_name == "barrel" or model_name == "crate" or model_name == "mill_sack"


func _casts_shadow(model_name: String) -> bool:
	if _is_small(model_name):
		return false
	if model_name.begins_with("grass") or model_name.begins_with("candle"):
		return false
	return true


func _prop_node(prop: Dictionary) -> Node3D:
	var model_name := str(prop.get("model", ""))
	var node: Node3D = null
	if model_name != "":
		var path := _model_path(model_name)
		if path != "":
			node = _models.instantiate(path)
		if node:
			node.scale = Vector3.ONE * (METRE * float(prop.get("scale", 1.0)))
			_apply_prop_draw(node, model_name)
	var kind := str(prop.get("kind", ""))
	if node == null and kind == "exit":
		node = _arch(str(prop.get("name", prop.get("text", ""))))
	elif node == null and (kind == "shrine" or kind == "checkpoint"):
		node = _shrine()
	elif node == null and kind == "sign":
		node = _sign(str(prop.get("text", "")))
	if node == null:
		return null
	_maybe_light(node, prop)
	if kind == "exit" and model_name != "":
		var caption := str(prop.get("name", ""))
		if caption != "":
			node.add_child(_caption(caption, 46.0))
	return node


func _apply_prop_draw(root: Node, model_name: String) -> void:
	var shadows := _casts_shadow(model_name)
	var small := _is_small(model_name)
	_paint_draw(root, shadows, small)


func _paint_draw(node: Node, shadows: bool, small: bool) -> void:
	if node is GeometryInstance3D:
		var geo := node as GeometryInstance3D
		geo.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		geo.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		if small:
			geo.visibility_range_end = SMALL_RANGE
			geo.visibility_range_end_margin = 48.0
	for child in node.get_children():
		_paint_draw(child, shadows, small)


func _maybe_light(node: Node3D, prop: Dictionary) -> bool:
	if _lights >= 16:
		return false
	var light := str(prop.get("light", ""))
	var kind := str(prop.get("kind", ""))
	var warm := light == "torch" or light == "lantern" or kind == "fire" or kind == "torch" or kind == "brazier"
	if not warm and prop.get("model", "") != "crypt_brazier" and prop.get("model", "") != "campfire":
		return false
	var omni := OmniLight3D.new()
	omni.light_color = Color("#ffc090") if light != "lantern" else Color("#ffd8a8")
	omni.light_energy = 1.6
	omni.omni_range = 96.0
	omni.shadow_enabled = false
	omni.position = Vector3(0, 16, 0)
	node.add_child(omni)
	_lights += 1
	return true


func _arch(caption: String) -> Node3D:
	var root := Node3D.new()
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#b8883a")
	mat.emission_enabled = true
	mat.emission = Color("#c4842a")
	mat.emission_energy_multiplier = 0.35
	mat.roughness = 0.55
	for side in [-1.0, 1.0]:
		var pillar := MeshInstance3D.new()
		var box := BoxMesh.new()
		box.size = Vector3(8, 52, 8)
		pillar.mesh = box
		pillar.material_override = mat
		pillar.position = Vector3(side * 24.0, 26.0, 0)
		pillar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		root.add_child(pillar)
	var lintel := MeshInstance3D.new()
	var bar := BoxMesh.new()
	bar.size = Vector3(60, 8, 8)
	lintel.mesh = bar
	lintel.material_override = mat
	lintel.position = Vector3(0, 54, 0)
	lintel.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	root.add_child(lintel)
	var beam := _beam(Color("#e4c56a"), 90.0, 3.2)
	root.add_child(beam)
	if caption != "":
		root.add_child(_caption(caption, 64.0))
	return root


func _shrine() -> Node3D:
	var root := Node3D.new()
	var stone := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(16, 22, 16)
	stone.mesh = box
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#8aa0b0")
	mat.roughness = 0.8
	stone.material_override = mat
	stone.position.y = 11
	stone.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	root.add_child(stone)
	var light := OmniLight3D.new()
	light.light_color = Color("#9fd8ff")
	light.light_energy = 2.0
	light.omni_range = 80
	light.shadow_enabled = false
	light.position.y = 20
	root.add_child(light)
	return root


func _sign(text: String) -> Node3D:
	var root := Node3D.new()
	var post := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(2, 28, 2)
	post.mesh = box
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#5a4632")
	post.material_override = mat
	post.position.y = 14
	post.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(post)
	if text != "":
		root.add_child(_caption(text, 32.0))
	return root


func _caption(text: String, y: float) -> Label3D:
	var label := Label3D.new()
	label.text = text
	label.font_size = 32
	label.pixel_size = 0.02
	label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	label.no_depth_test = true
	label.modulate = Color("#f0d78a")
	label.outline_size = 6
	label.position = Vector3(0, y, 0)
	if GameData.font:
		label.font = GameData.font
	return label


func _beam(color: Color, height: float, radius: float) -> MeshInstance3D:
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius * 0.35
	mesh.bottom_radius = radius
	mesh.height = height
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(color.r, color.g, color.b, 0.28)
	mat.emission_enabled = true
	mat.emission = color
	mat.emission_energy_multiplier = 0.8
	inst.material_override = mat
	inst.position.y = height * 0.5
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return inst
