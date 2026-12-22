class_name GrimMapBuilder
extends RefCounted

const METRE := 21.0
const CHUNK := 384.0
const SMALL_RANGE := 1800.0

var _models := GrimModels.new()
var _materials: Dictionary = {}
var _lights := 0
var _mesh_cache: Dictionary = {}
var _art := ""
var _road_map: Dictionary = {}
var _town_map: Dictionary = {}
var _road_heights := PackedFloat32Array()
var _road_grid_w := 0
var _road_grid_h := 0
var _road_step := 8.0


func build(map: Dictionary) -> Node3D:
	_lights = 0
	_mesh_cache.clear()
	var root := Node3D.new()
	root.name = "Zone"
	_art = str(map.get("art", ""))
	_road_map = map if _art == "road" else {}
	_town_map = map if _art == "kit" else {}
	if _art == "road":
		_build_road_heights(map)
	root.add_child(_terrain(map, _art))
	if _art == "road":
		root.add_child(_road_water(map))
		root.add_child(_road_scatter(map))
	elif _art == "graveyard":
		root.add_child(_yard_scatter(map))
	elif _art == "barrow":
		root.add_child(_barrow_scatter(map))
	elif _art == "mill":
		root.add_child(_mill_scatter(map))
	if _art == "kit":
		root.add_child(_town_scatter(map))
	if _art == "crypt":
		root.add_child(_crypt_scatter(map))
	root.add_child(_props(map))
	GrimModels.ensure_tree_materials(root)
	return root


func _modeled_walls(art: String) -> bool:
	# Act 1 zones draw buildings, cliffs, and dungeon walls as 3D models.
	# Collision stays on T_WALL / T_WELL; the tiles themselves stay at ground
	# level so those models do not sit on extruded platforms.
	return art == "kit" or art == "graveyard" or art == "road" or art == "crypt" or art == "barrow" or art == "mill" or art == "gallows"


func _terrain(map: Dictionary, art: String) -> MeshInstance3D:
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var tiles: Array = map.get("tiles", [])
	var modeled := _modeled_walls(art)
	if art == "road":
		return _road_terrain(map)
	if art == "kit":
		return _town_terrain(map)
	if art == "crypt":
		return _crypt_terrain(map)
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
			elif (tile == GrimSim.T_WALL or tile == GrimSim.T_WELL) and not modeled:
				_box(st, x0, z0, x1, z1, 0.0, 10.0, _tile_tint(tile))
				continue
			var tint := _tile_tint(tile)
			if art == "kit" and (tile == GrimSim.T_WALL or tile == GrimSim.T_WELL):
				tint = _tile_tint(GrimSim.T_STONE)
			if art == "graveyard" or art == "barrow":
				_quad_yard(st, tiles, cols, rows, col, row, x0, z0, x1, z1, y)
			elif art == "mill":
				_quad_mill(st, map, tiles, cols, rows, col, row, x0, z0, x1, z1, 0.0)
			else:
				_quad(st, x0, z0, x1, z1, y, tint)
	var mesh := st.commit()
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.name = "Ground"
	if art == "kit":
		inst.material_override = _town_ground_material()
	elif art == "graveyard":
		inst.material_override = _graveyard_ground_material()
	elif art == "barrow":
		inst.material_override = _barrow_ground_material()
	elif art == "road":
		inst.material_override = _road_ground_material()
	elif art == "crypt":
		inst.material_override = _crypt_ground_material()
	elif art == "mill":
		inst.material_override = _mill_ground_material()
	else:
		var mat := StandardMaterial3D.new()
		mat.roughness = 0.92
		mat.metallic = 0.0
		mat.vertex_color_use_as_albedo = true
		var tex_path := _ground_texture(GrimSim.T_GRASS, art)
		var tex := _load_tex(tex_path)
		if tex:
			mat.albedo_texture = tex
			mat.uv1_scale = Vector3(0.08, 0.08, 1)
		inst.material_override = mat
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	return inst


func _crypt_ground_material() -> Material:
	var shader := load("res://shaders/crypt_ground.gdshader")
	var flag := _load_tex("res://assets/textures/crypt_flag_albedo.jpg")
	var mortar := _load_tex("res://assets/textures/crypt_mortar_albedo.jpg")
	if shader is Shader and flag and mortar:
		var mat := ShaderMaterial.new()
		mat.shader = shader
		mat.set_shader_parameter("flag_tex", flag)
		mat.set_shader_parameter("mortar_tex", mortar)
		var pairs := {
			"flag_n": "crypt_flag_normal.jpg",
			"mortar_n": "crypt_mortar_normal.jpg",
			"flag_h": "crypt_flag_height.png",
			"mortar_h": "crypt_mortar_height.png",
			"flag_r": "crypt_flag_rough.png",
			"mortar_r": "crypt_mortar_rough.png",
			"flag_ao": "crypt_flag_ao.png",
			"mortar_ao": "crypt_mortar_ao.png",
		}
		for key in pairs.keys():
			var tex := _load_tex("res://assets/textures/" + str(pairs[key]))
			if tex:
				mat.set_shader_parameter(key, tex)
		mat.set_shader_parameter("normal_depth", 1.85)
		return mat
	var fallback := StandardMaterial3D.new()
	fallback.roughness = 0.82
	fallback.metallic = 0.0
	if flag:
		fallback.albedo_texture = flag
		fallback.uv1_scale = Vector3(1.0 / 86.0, 1.0 / 86.0, 1.0)
		fallback.texture_repeat = true
	return fallback


func _crypt_terrain(map: Dictionary) -> MeshInstance3D:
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
			var x0 := col * ts
			var z0 := row * ts
			var x1 := x0 + ts
			var z1 := z0 + ts
			_quad(st, x0, z0, x1, z1, 0.0, Color.WHITE)
	st.generate_normals()
	st.generate_tangents()
	var inst := MeshInstance3D.new()
	inst.mesh = st.commit()
	inst.name = "Ground"
	inst.material_override = _crypt_ground_material()
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	return inst


func _crypt_near_wall(map: Dictionary, col: int, row: int, radius: int) -> bool:
	for dz in range(-radius, radius + 1):
		for dx in range(-radius, radius + 1):
			var tile := _town_tile(map, col + dx, row + dz)
			if tile == GrimSim.T_WALL or tile == GrimSim.T_WELL:
				return true
	return false


func _crypt_scatter(map: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = "CryptScatter"
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var boss: Dictionary = map.get("boss", {})
	var boss_col := float(boss.get("col", cols * 0.5))
	var boss_row := float(boss.get("row", rows * 0.5))
	var pebbles: Array[Transform3D] = []
	var shards: Array[Transform3D] = []
	var rubble: Array[Transform3D] = []
	var moss: Array[Transform3D] = []
	var roots: Array[Transform3D] = []
	var bones: Array[Transform3D] = []
	var step := 18.0
	var x := step
	while x < float(cols - 1) * ts:
		var z := step
		while z < float(rows - 1) * ts:
			var col := int(floor(x / ts))
			var row := int(floor(z / ts))
			var tile := _town_tile(map, col, row)
			if tile == GrimSim.T_WALL or tile == GrimSim.T_WELL or tile == GrimSim.T_BRIDGE:
				z += step
				continue
			if not _crypt_near_wall(map, col, row, 1):
				z += step
				continue
			var hx := _road_hash(x * 0.17, z * 0.13)
			var hz := _road_hash(z * 0.19, x * 0.11)
			var px := x + (hx - 0.5) * step * 0.7
			var pz := z + (hz - 0.5) * step * 0.7
			var pcol := int(floor(px / ts))
			var prow := int(floor(pz / ts))
			if pcol < 1 or prow < 1 or pcol >= cols - 1 or prow >= rows - 1:
				z += step
				continue
			if _town_tile(map, pcol, prow) == GrimSim.T_WALL:
				z += step
				continue
			if Vector2(pcol, prow).distance_to(Vector2(boss_col, boss_row)) < 6.4:
				z += step
				continue
			if hx > 0.42:
				var ps := 2.4 + hz * 1.2
				pebbles.append(_scatter_xform(px, 0.55, pz, hz * TAU, ps, ps * 0.42, ps * 0.8, 0.0))
			if hz > 0.55:
				shards.append(_scatter_xform(px + 3.0, 0.12, pz - 2.0, hx * TAU, 2.6 + hx * 1.1, 0.42, 1.8 + hz * 0.5, 0.0))
			if hx > 0.68:
				var rs := 3.1 + hz
				rubble.append(_scatter_xform(px - 2.0, 0.7, pz + 3.0, hz * TAU, rs, rs * 0.48, rs * 0.82, 0.0))
			if hz > 0.48:
				var ms := 2.1 + hx
				moss.append(_scatter_xform(px, 0.42, pz, hx * TAU, ms, ms * 0.38, ms * 0.82, 0.0))
			if hx > 0.74:
				roots.append(_scatter_xform(px + 1.0, 0.55, pz - 1.0, hz * TAU, 1.6 + hz * 0.6, 1.2, 1.5 + hx * 0.4, 1.15))
			if hz > 0.82:
				bones.append(_scatter_xform(px - 3.0, 0.28, pz + 2.0, hx * TAU, 1.5 + hx * 0.5, 1.5 + hx * 0.5, 1.5 + hx * 0.5, 0.2))
			z += step
		x += step
	_add_scatter_mesh(root, _crypt_pebble_mesh(), pebbles, [])
	_add_scatter_mesh(root, _crypt_shard_mesh(), shards, [])
	_add_scatter_mesh(root, _crypt_rubble_mesh(), rubble, [])
	_add_scatter_mesh(root, _crypt_moss_mesh(), moss, [])
	_add_scatter_mesh(root, _crypt_root_mesh(), roots, [])
	_add_scatter_mesh(root, _crypt_bone_mesh(), bones, [])
	return root


func _crypt_pebble_mesh() -> Mesh:
	return _rock_mesh(Color(0.28, 0.27, 0.25), 1.15, 0.55, 0.9)


func _crypt_rubble_mesh() -> Mesh:
	return _rock_mesh(Color(0.22, 0.21, 0.2), 1.8, 0.42, 1.35)


func _crypt_moss_mesh() -> Mesh:
	return _rock_mesh(Color(0.12, 0.16, 0.1), 1.35, 0.42, 1.15)


func _crypt_root_mesh() -> Mesh:
	var mesh := CylinderMesh.new()
	mesh.top_radius = 0.08
	mesh.bottom_radius = 0.16
	mesh.height = 3.2
	mesh.radial_segments = 6
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#2a2418")
	mat.roughness = 0.92
	mesh.material = mat
	return mesh


func _crypt_shard_mesh() -> Mesh:
	var mesh := BoxMesh.new()
	mesh.size = Vector3(1.6, 0.28, 1.1)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#45423c")
	mat.roughness = 0.9
	mesh.material = mat
	return mesh


func _crypt_bone_mesh() -> Mesh:
	var mesh := CapsuleMesh.new()
	mesh.radius = 0.16
	mesh.height = 1.6
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#6a6558")
	mat.roughness = 0.78
	mesh.material = mat
	return mesh


func _town_ground_material() -> Material:
	var shader := load("res://shaders/town_ground.gdshader")
	var cobble := _load_tex("res://assets/textures/town_cobble_albedo.jpg")
	var dirt := _load_tex("res://assets/textures/town_dirt_albedo.jpg")
	var earth := _load_tex("res://assets/textures/town_earth_albedo.jpg")
	if shader is Shader and cobble and dirt and earth:
		var mat := ShaderMaterial.new()
		mat.shader = shader
		mat.set_shader_parameter("cobble_tex", cobble)
		mat.set_shader_parameter("dirt_tex", dirt)
		mat.set_shader_parameter("earth_tex", earth)
		var pairs := {
			"cobble_n": "town_cobble_normal.jpg",
			"dirt_n": "town_dirt_normal.jpg",
			"earth_n": "town_earth_normal.jpg",
			"cobble_h": "town_cobble_height.png",
			"dirt_h": "town_dirt_height.png",
			"earth_h": "town_earth_height.png",
			"cobble_r": "town_cobble_rough.png",
			"dirt_r": "town_dirt_rough.png",
			"earth_r": "town_earth_rough.png",
			"cobble_ao": "town_cobble_ao.png",
			"dirt_ao": "town_dirt_ao.png",
			"earth_ao": "town_earth_ao.png",
		}
		for key in pairs.keys():
			var tex := _load_tex("res://assets/textures/" + str(pairs[key]))
			if tex:
				mat.set_shader_parameter(key, tex)
		mat.set_shader_parameter("normal_depth", 1.45)
		return mat
	var fallback := StandardMaterial3D.new()
	fallback.roughness = 0.62
	fallback.metallic = 0.0
	fallback.vertex_color_use_as_albedo = false
	fallback.albedo_color = Color.WHITE
	if cobble:
		fallback.albedo_texture = cobble
		fallback.uv1_scale = Vector3(1.0 / 92.0, 1.0 / 92.0, 1.0)
		fallback.texture_repeat = true
	return fallback


func _graveyard_ground_material() -> Material:
	var shader := load("res://shaders/graveyard_ground.gdshader")
	var earth := _load_tex("res://assets/textures/yard_earth_albedo.jpg")
	var path := _load_tex("res://assets/textures/yard_path_albedo.jpg")
	var moss := _load_tex("res://assets/textures/yard_moss_albedo.jpg")
	var stone := _load_tex("res://assets/textures/yard_stone_albedo.jpg")
	if shader is Shader and earth and path and moss and stone:
		var mat := ShaderMaterial.new()
		mat.shader = shader
		mat.set_shader_parameter("earth_tex", earth)
		mat.set_shader_parameter("path_tex", path)
		mat.set_shader_parameter("moss_tex", moss)
		mat.set_shader_parameter("stone_tex", stone)
		var pairs := {
			"earth_n": "yard_earth_normal.jpg",
			"path_n": "yard_path_normal.jpg",
			"moss_n": "yard_moss_normal.jpg",
			"stone_n": "yard_stone_normal.jpg",
			"earth_h": "yard_earth_height.png",
			"path_h": "yard_path_height.png",
			"moss_h": "yard_moss_height.png",
			"stone_h": "yard_stone_height.png",
			"earth_r": "yard_earth_rough.png",
			"path_r": "yard_path_rough.png",
			"moss_r": "yard_moss_rough.png",
			"stone_r": "yard_stone_rough.png",
			"earth_ao": "yard_earth_ao.png",
			"path_ao": "yard_path_ao.png",
		}
		for key in pairs.keys():
			var tex := _load_tex("res://assets/textures/" + str(pairs[key]))
			if tex:
				mat.set_shader_parameter(key, tex)
		mat.set_shader_parameter("normal_depth", 1.35)
		return mat
	var fallback := StandardMaterial3D.new()
	fallback.roughness = 0.78
	fallback.metallic = 0.0
	fallback.vertex_color_use_as_albedo = false
	if earth:
		fallback.albedo_texture = earth
		fallback.uv1_scale = Vector3(1.0 / 92.0, 1.0 / 92.0, 1.0)
		fallback.texture_repeat = true
	return fallback


func _barrow_ground_material() -> Material:
	var shader := load("res://shaders/barrow_ground.gdshader")
	var earth := _load_tex("res://assets/textures/barrow_earth_albedo.jpg")
	var path := _load_tex("res://assets/textures/barrow_path_albedo.jpg")
	var moss := _load_tex("res://assets/textures/barrow_moss_albedo.jpg")
	var stone := _load_tex("res://assets/textures/barrow_stone_albedo.jpg")
	if shader is Shader and earth and path and moss and stone:
		var mat := ShaderMaterial.new()
		mat.shader = shader
		mat.set_shader_parameter("earth_tex", earth)
		mat.set_shader_parameter("path_tex", path)
		mat.set_shader_parameter("moss_tex", moss)
		mat.set_shader_parameter("stone_tex", stone)
		var pairs := {
			"earth_n": "barrow_earth_normal.jpg",
			"path_n": "barrow_path_normal.jpg",
			"moss_n": "barrow_moss_normal.jpg",
			"stone_n": "barrow_stone_normal.jpg",
			"earth_h": "barrow_earth_height.png",
			"path_h": "barrow_path_height.png",
			"moss_h": "barrow_moss_height.png",
			"stone_h": "barrow_stone_height.png",
			"earth_r": "barrow_earth_rough.png",
			"path_r": "barrow_path_rough.png",
			"moss_r": "barrow_moss_rough.png",
			"stone_r": "barrow_stone_rough.png",
			"earth_ao": "barrow_earth_ao.png",
			"path_ao": "barrow_path_ao.png",
		}
		for key in pairs.keys():
			var tex := _load_tex("res://assets/textures/" + str(pairs[key]))
			if tex:
				mat.set_shader_parameter(key, tex)
		mat.set_shader_parameter("normal_depth", 1.4)
		return mat
	var fallback := StandardMaterial3D.new()
	fallback.roughness = 0.78
	fallback.metallic = 0.0
	fallback.vertex_color_use_as_albedo = false
	if earth:
		fallback.albedo_texture = earth
		fallback.uv1_scale = Vector3(1.0 / 92.0, 1.0 / 92.0, 1.0)
		fallback.texture_repeat = true
	return fallback


func _mill_ground_material() -> Material:
	var shader := load("res://shaders/mill_ground.gdshader")
	var mud := _load_tex("res://assets/textures/mill_mud_albedo.jpg")
	var moss := _load_tex("res://assets/textures/mill_moss_albedo.jpg")
	var plank := _load_tex("res://assets/textures/mill_plank_albedo.jpg")
	var water := _load_tex("res://assets/textures/mill_water_albedo.jpg")
	if shader is Shader and mud and moss and plank and water:
		var mat := ShaderMaterial.new()
		mat.shader = shader
		mat.set_shader_parameter("mud_tex", mud)
		mat.set_shader_parameter("moss_tex", moss)
		mat.set_shader_parameter("plank_tex", plank)
		mat.set_shader_parameter("water_tex", water)
		var pairs := {
			"mud_n": "mill_mud_normal.jpg",
			"moss_n": "mill_moss_normal.jpg",
			"plank_n": "mill_plank_normal.jpg",
			"water_n": "mill_water_normal.jpg",
			"mud_h": "mill_mud_height.png",
			"moss_h": "mill_moss_height.png",
			"plank_h": "mill_plank_height.png",
			"water_h": "mill_water_height.png",
			"mud_r": "mill_mud_rough.png",
			"moss_r": "mill_moss_rough.png",
			"plank_r": "mill_plank_rough.png",
			"water_r": "mill_water_rough.png",
			"mud_ao": "mill_mud_ao.png",
			"moss_ao": "mill_moss_ao.png",
		}
		for key in pairs.keys():
			var tex := _load_tex("res://assets/textures/" + str(pairs[key]))
			if tex:
				mat.set_shader_parameter(key, tex)
		mat.set_shader_parameter("normal_depth", 1.35)
		return mat
	var fallback := StandardMaterial3D.new()
	fallback.roughness = 0.78
	fallback.metallic = 0.0
	if mud:
		fallback.albedo_texture = mud
		fallback.uv1_scale = Vector3(1.0 / 86.0, 1.0 / 86.0, 1.0)
		fallback.texture_repeat = true
	return fallback


func _road_ground_material() -> Material:
	var shader := load("res://shaders/road_ground.gdshader")
	var grass := _load_tex("res://assets/textures/road_grass_albedo.jpg")
	var mud := _load_tex("res://assets/textures/road_mud_albedo.jpg")
	var bank := _load_tex("res://assets/textures/road_bank_albedo.jpg")
	var stone := _load_tex("res://assets/textures/road_stone_albedo.jpg")
	if shader is Shader and grass and mud and bank and stone:
		var mat := ShaderMaterial.new()
		mat.shader = shader
		mat.set_shader_parameter("grass_tex", grass)
		mat.set_shader_parameter("mud_tex", mud)
		mat.set_shader_parameter("bank_tex", bank)
		mat.set_shader_parameter("stone_tex", stone)
		var pairs := {
			"grass_n": "road_grass_normal.jpg",
			"mud_n": "road_mud_normal.jpg",
			"bank_n": "road_bank_normal.jpg",
			"stone_n": "road_stone_normal.jpg",
			"water_n": "road_water_normal.jpg",
			"grass_h": "road_grass_height.png",
			"mud_h": "road_mud_height.png",
			"bank_h": "road_bank_height.png",
			"stone_h": "road_stone_height.png",
			"grass_r": "road_grass_rough.png",
			"mud_r": "road_mud_rough.png",
			"bank_r": "road_bank_rough.png",
			"stone_r": "road_stone_rough.png",
			"grass_ao": "road_grass_ao.png",
			"mud_ao": "road_mud_ao.png",
		}
		for key in pairs.keys():
			var tex := _load_tex("res://assets/textures/" + str(pairs[key]))
			if tex:
				mat.set_shader_parameter(key, tex)
		mat.set_shader_parameter("normal_depth", 1.35)
		return mat
	var fallback := StandardMaterial3D.new()
	fallback.roughness = 0.72
	fallback.metallic = 0.0
	fallback.vertex_color_use_as_albedo = false
	if grass:
		fallback.albedo_texture = grass
		fallback.uv1_scale = Vector3(1.0 / 92.0, 1.0 / 92.0, 1.0)
		fallback.texture_repeat = true
	return fallback


func _town_terrain(map: Dictionary) -> MeshInstance3D:
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var tiles: Array = map.get("tiles", [])
	var subdiv := 2
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for row in rows:
		for col in cols:
			var i := row * cols + col
			if i >= tiles.size():
				continue
			for sy in subdiv:
				for sx in subdiv:
					var x0 := (col + float(sx) / subdiv) * ts
					var z0 := (row + float(sy) / subdiv) * ts
					var x1 := (col + float(sx + 1) / subdiv) * ts
					var z1 := (row + float(sy + 1) / subdiv) * ts
					_town_quad(st, map, tiles, cols, rows, x0, z0, x1, z1)
	st.generate_normals()
	var inst := MeshInstance3D.new()
	inst.mesh = st.commit()
	inst.name = "Ground"
	inst.material_override = _town_ground_material()
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	return inst


func _town_quad(st: SurfaceTool, map: Dictionary, tiles: Array, cols: int, rows: int, x0: float, z0: float, x1: float, z1: float) -> void:
	var pts := [Vector2(x0, z0), Vector2(x1, z0), Vector2(x1, z1), Vector2(x0, z1)]
	var order := [0, 1, 2, 0, 2, 3]
	for idx in order:
		var p: Vector2 = pts[idx]
		st.set_color(_town_blend_at(map, tiles, cols, rows, p.x, p.y))
		st.set_normal(Vector3.UP)
		st.set_uv(p)
		st.add_vertex(Vector3(p.x, 0.0, p.y))


func _town_tile(map: Dictionary, col: int, row: int) -> int:
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	if col < 0 or row < 0 or col >= cols or row >= rows:
		return GrimSim.T_WALL
	var tiles: Array = map.get("tiles", [])
	var i := row * cols + col
	if i < 0 or i >= tiles.size():
		return GrimSim.T_WALL
	return int(tiles[i])


func _town_prop(map: Dictionary, model_name: String) -> Dictionary:
	for prop in map.get("props", []):
		if typeof(prop) == TYPE_DICTIONARY and str(prop.get("model", "")) == model_name:
			return prop
	return {}


func _town_near_wall(map: Dictionary, col: int, row: int, radius: int) -> bool:
	for dz in range(-radius, radius + 1):
		for dx in range(-radius, radius + 1):
			if _town_tile(map, col + dx, row + dz) == GrimSim.T_WALL:
				return true
	return false


func _town_blend_at(map: Dictionary, tiles: Array, cols: int, rows: int, x: float, z: float) -> Color:
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var col := clampi(int(floor(x / ts)), 0, cols - 1)
	var row := clampi(int(floor(z / ts)), 0, rows - 1)
	var tile := int(tiles[row * cols + col]) if row * cols + col < tiles.size() else GrimSim.T_WALL
	var spawn: Dictionary = map.get("spawn", {})
	var well := _town_prop(map, "well")
	var gate := _town_prop(map, "town_gate")
	var plaza := Vector2(float(spawn.get("x", x)), float(spawn.get("y", z)))
	if not well.is_empty():
		plaza = Vector2(float(well.get("x", plaza.x)), float(well.get("y", plaza.y)))
	var dist_plaza := Vector2(x, z).distance_to(plaza)
	var dist_gate := 9999.0
	if not gate.is_empty():
		dist_gate = Vector2(x, z).distance_to(Vector2(float(gate.get("x", 0.0)), float(gate.get("y", 0.0))))
	var dirt := 0.16
	var cobble := 0.84
	var earth := 0.0
	if dist_plaza < 150.0:
		cobble = 1.0
		dirt = 0.06
	elif dist_plaza < 250.0:
		cobble = 0.64
		dirt = 0.36
	else:
		cobble = 0.40
		dirt = 0.52
	if dist_gate < 168.0 or tile == GrimSim.T_BRIDGE:
		dirt = maxf(dirt, 0.74)
		cobble = minf(cobble, 0.36)
	if _town_near_wall(map, col, row, 2):
		earth = 0.78
		cobble *= 0.32
		dirt *= 0.42
	if tile == GrimSim.T_WALL:
		earth = 0.58
		cobble = 0.42
		dirt = 0.10
	return Color(dirt, cobble, earth, 1.0)


func _road_walk_tile(tile: int) -> bool:
	return tile != GrimSim.T_WALL and tile != GrimSim.T_WELL and tile != GrimSim.T_WATER


func _road_tile(map: Dictionary, col: int, row: int) -> int:
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	if col < 0 or row < 0 or col >= cols or row >= rows:
		return GrimSim.T_WALL
	var tiles: Array = map.get("tiles", [])
	var i := row * cols + col
	if i < 0 or i >= tiles.size():
		return GrimSim.T_WALL
	return int(tiles[i])


func _road_near_walk(map: Dictionary, col: int, row: int, radius: int) -> bool:
	for dz in range(-radius, radius + 1):
		for dx in range(-radius, radius + 1):
			if _road_walk_tile(_road_tile(map, col + dx, row + dz)):
				return true
	return false


func _road_hash(x: float, z: float) -> float:
	return fposmod(sin(x * 12.9898 + z * 78.233) * 43758.5453, 1.0)


func _road_channel(map: Dictionary, col: int, row: int) -> bool:
	var tile := _road_tile(map, col, row)
	if tile == GrimSim.T_WATER:
		return true
	# Bridge deck tiles sit over the river. The walkable surface is the stone model.
	if tile == GrimSim.T_BRIDGE:
		for dz in range(-2, 3):
			for dx in range(-2, 3):
				if _road_tile(map, col + dx, row + dz) == GrimSim.T_WATER:
					return true
		return false
	# Pull the grassy bank back beside the span so water shows on both sides.
	var beside_bridge := false
	var beside_water := false
	for dz in range(-1, 2):
		for dx in range(-1, 2):
			var near := _road_tile(map, col + dx, row + dz)
			if near == GrimSim.T_BRIDGE:
				beside_bridge = true
			if near == GrimSim.T_WATER:
				beside_water = true
	return beside_bridge and beside_water


func _build_road_heights(map: Dictionary) -> void:
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var subdiv := 4
	_road_step = ts / float(subdiv)
	_road_grid_w = cols * subdiv + 1
	_road_grid_h = rows * subdiv + 1
	var raw := PackedFloat32Array()
	raw.resize(_road_grid_w * _road_grid_h)
	var bed := -3.05 * METRE
	var slope := 2.4 * ts
	for gz in _road_grid_h:
		for gx in _road_grid_w:
			var x := float(gx) * _road_step
			var z := float(gz) * _road_step
			var col := clampi(int(floor(x / ts)), 0, cols - 1)
			var row := clampi(int(floor(z / ts)), 0, rows - 1)
			var h := 0.0
			if _road_channel(map, col, row):
				var best := slope
				for dz in range(-4, 5):
					for dx in range(-4, 5):
						if _road_channel(map, col + dx, row + dz):
							continue
						var cx := (col + dx + 0.5) * ts
						var cz := (row + dz + 0.5) * ts
						best = minf(best, Vector2(x - cx, z - cz).length())
				var t := clampf(best / slope, 0.0, 1.0)
				var curve := 0.5 - 0.5 * cos(t * PI)
				h = bed * curve
			elif not _road_walk_tile(_road_tile(map, col, row)):
				var near := 99.0
				for dz in range(-5, 6):
					for dx in range(-5, 6):
						if _road_walk_tile(_road_tile(map, col + dx, row + dz)):
							near = minf(near, Vector2(float(dx), float(dz)).length())
				var rise_t := clampf((near - 1.2) / 3.6, 0.0, 1.0)
				rise_t = rise_t * rise_t * (3.0 - 2.0 * rise_t)
				h = rise_t * 0.85 * METRE
			raw[gz * _road_grid_w + gx] = h
	for _pass in 3:
		var next := raw.duplicate()
		for gz in range(1, _road_grid_h - 1):
			for gx in range(1, _road_grid_w - 1):
				var sum := 0.0
				for oz in range(-1, 2):
					for ox in range(-1, 2):
						sum += raw[(gz + oz) * _road_grid_w + gx + ox]
				next[gz * _road_grid_w + gx] = sum / 9.0
		raw = next
	# Keep the playable road and banks on the ground plane after smoothing.
	for gz in _road_grid_h:
		for gx in _road_grid_w:
			var x := float(gx) * _road_step
			var z := float(gz) * _road_step
			var col := clampi(int(floor(x / ts)), 0, cols - 1)
			var row := clampi(int(floor(z / ts)), 0, rows - 1)
			var tile := _road_tile(map, col, row)
			if _road_walk_tile(tile) and not _road_channel(map, col, row):
				raw[gz * _road_grid_w + gx] = 0.0
	_road_heights = raw


func _road_prop_ground(prop: Dictionary) -> float:
	var model := str(prop.get("model", ""))
	var x := float(prop.get("x", 0.0))
	var z := float(prop.get("y", 0.0))
	var ts := float(_road_map.get("tileSize", GrimSim.TILE_SIZE))
	var tile := _road_tile(_road_map, int(floor(x / ts)), int(floor(z / ts)))
	# The bridge deck and anything standing on the road stay on the play plane.
	if model == "bridge_stone" or tile == GrimSim.T_PATH or tile == GrimSim.T_BRIDGE:
		return 0.0
	return road_height_at(_road_map, x, z)


func road_height_at(map: Dictionary, x: float, z: float) -> float:
	if _road_heights.is_empty():
		_build_road_heights(map)
	var gx := clampf(x / _road_step, 0.0, float(_road_grid_w - 1))
	var gz := clampf(z / _road_step, 0.0, float(_road_grid_h - 1))
	var x0 := int(floor(gx))
	var z0 := int(floor(gz))
	var x1 := mini(x0 + 1, _road_grid_w - 1)
	var z1 := mini(z0 + 1, _road_grid_h - 1)
	var tx := gx - float(x0)
	var tz := gz - float(z0)
	var h00 := _road_heights[z0 * _road_grid_w + x0]
	var h10 := _road_heights[z0 * _road_grid_w + x1]
	var h01 := _road_heights[z1 * _road_grid_w + x0]
	var h11 := _road_heights[z1 * _road_grid_w + x1]
	return lerpf(lerpf(h00, h10, tx), lerpf(h01, h11, tx), tz)


func _road_terrain(map: Dictionary) -> MeshInstance3D:
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var tiles: Array = map.get("tiles", [])
	var subdiv := 4
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for row in rows:
		for col in cols:
			var i := row * cols + col
			if i >= tiles.size():
				continue
			for sy in subdiv:
				for sx in subdiv:
					var x0 := (col + float(sx) / subdiv) * ts
					var z0 := (row + float(sy) / subdiv) * ts
					var x1 := (col + float(sx + 1) / subdiv) * ts
					var z1 := (row + float(sy + 1) / subdiv) * ts
					_road_sculpt_quad(st, map, tiles, cols, rows, col, row, x0, z0, x1, z1)
	st.generate_normals()
	var inst := MeshInstance3D.new()
	inst.mesh = st.commit()
	inst.name = "Ground"
	inst.material_override = _road_ground_material()
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	return inst


func _road_sculpt_quad(st: SurfaceTool, map: Dictionary, tiles: Array, cols: int, rows: int, col: int, row: int, x0: float, z0: float, x1: float, z1: float) -> void:
	var pts := [Vector2(x0, z0), Vector2(x1, z0), Vector2(x1, z1), Vector2(x0, z1)]
	var order := [0, 1, 2, 0, 2, 3]
	for idx in order:
		var p: Vector2 = pts[idx]
		var y := road_height_at(map, p.x, p.y)
		var tint := _road_corner_tint(tiles, cols, rows, col + (1 if p.x > (col + 0.5) * float(map.get("tileSize", 32)) else 0), row + (1 if p.y > (row + 0.5) * float(map.get("tileSize", 32)) else 0))
		st.set_color(tint)
		st.set_uv(p)
		st.add_vertex(Vector3(p.x, y, p.y))


func _road_value_noise(x: float, z: float) -> float:
	var x0 := floorf(x)
	var z0 := floorf(z)
	var tx := x - x0
	var tz := z - z0
	tx = tx * tx * (3.0 - 2.0 * tx)
	tz = tz * tz * (3.0 - 2.0 * tz)
	var a := _road_hash(x0, z0)
	var b := _road_hash(x0 + 1.0, z0)
	var c := _road_hash(x0, z0 + 1.0)
	var d := _road_hash(x0 + 1.0, z0 + 1.0)
	return lerpf(lerpf(a, b, tx), lerpf(c, d, tx), tz)


func _road_fbm(x: float, z: float) -> float:
	var sum := 0.0
	var amp := 0.52
	var freq := 1.0
	var norm := 0.0
	for _i in 4:
		sum += _road_value_noise(x * freq, z * freq) * amp
		norm += amp
		freq *= 2.07
		amp *= 0.5
	return sum / norm


func _road_anchor(model_name: String) -> bool:
	return model_name.begins_with("road_rock") or model_name.begins_with("road_dead") or model_name == "road_snag" or model_name == "road_alder" or model_name == "road_beech" or model_name == "road_cart" or model_name == "road_wheel"


func _road_anchor_bins(anchors: Array, cell: float) -> Dictionary:
	var bins := {}
	for point in anchors:
		var key := "%d:%d" % [int(floor(float(point.x) / cell)), int(floor(float(point.y) / cell))]
		var bucket: Array = bins.get(key, [])
		bucket.append(point)
		bins[key] = bucket
	return bins


func _road_near_anchor_bin(bins: Dictionary, cell: float, x: float, z: float, radius: float) -> bool:
	var r2 := radius * radius
	var cx := int(floor(x / cell))
	var cz := int(floor(z / cell))
	var reach := int(ceil(radius / cell))
	for dz in range(-reach, reach + 1):
		for dx in range(-reach, reach + 1):
			var bucket: Array = bins.get("%d:%d" % [cx + dx, cz + dz], [])
			for point in bucket:
				var ddx: float = x - float(point.x)
				var ddz: float = z - float(point.y)
				if ddx * ddx + ddz * ddz <= r2:
					return true
	return false


func _road_near_walkable(map: Dictionary, col: int, row: int, radius: int) -> bool:
	for dz in range(-radius, radius + 1):
		for dx in range(-radius, radius + 1):
			if not GrimSim.is_solid(_road_tile(map, col + dx, row + dz)):
				return true
	return false


func _road_near_tile(map: Dictionary, x: float, z: float, tile: int, radius: int) -> bool:
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var col := int(floor(x / ts))
	var row := int(floor(z / ts))
	for dz in range(-radius, radius + 1):
		for dx in range(-radius, radius + 1):
			if _road_tile(map, col + dx, row + dz) == tile:
				return true
	return false


func _road_scatter(map: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = "RoadScatter"
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var anchors: Array = []
	for prop in map.get("props", []):
		if typeof(prop) != TYPE_DICTIONARY:
			continue
		if _road_anchor(str(prop.get("model", ""))):
			anchors.append(Vector2(float(prop.get("x", 0.0)), float(prop.get("y", 0.0))))
	var clumps: Array = [[], [], []]
	var clump_colors: Array = [[], [], []]
	var pebbles: Array[Transform3D] = []
	var stones: Array[Transform3D] = []
	var twigs: Array[Transform3D] = []
	var chips: Array[Transform3D] = []
	var leaves: Array[Transform3D] = []
	var moss: Array[Transform3D] = []
	var ferns: Array[Transform3D] = []
	var reeds: Array[Transform3D] = []
	var sedges: Array[Transform3D] = []
	var anchor_cell := 48.0
	var anchor_bins := _road_anchor_bins(anchors, anchor_cell)
	# Wider spacing keeps roadside clumps organic and inside the GPU budget.
	var step := 20.0
	var x := step
	while x < float(cols - 1) * ts:
		var z := step
		while z < float(rows - 1) * ts:
			var col := int(floor(x / ts))
			var row := int(floor(z / ts))
			var tile := _road_tile(map, col, row)
			if tile == GrimSim.T_WATER or tile == GrimSim.T_BRIDGE:
				z += step
				continue
			var border := col <= 1 or row <= 1 or col >= cols - 2 or row >= rows - 2
			if border and GrimSim.is_solid(tile):
				z += step
				continue
			if GrimSim.is_solid(tile) and not _road_near_walkable(map, col, row, 1):
				z += step
				continue
			var y := road_height_at(map, x, z)
			if y < -0.4:
				z += step
				continue
			var patch := _road_fbm(x / 86.0, z / 86.0)
			var drift := _road_fbm(x / 31.0 + 8.0, z / 31.0 - 3.0)
			var near_water := _road_near_tile(map, x, z, GrimSim.T_WATER, 2)
			var near_path := _road_near_tile(map, x, z, GrimSim.T_PATH, 1)
			var near_wall := _road_near_tile(map, x, z, GrimSim.T_WALL, 1) or _road_near_tile(map, x, z, GrimSim.T_TREE, 1)
			var near_anchor := _road_near_anchor_bin(anchor_bins, anchor_cell, x, z, 46.0)
			var verge := tile == GrimSim.T_PATH
			var cover := patch * 0.62 + drift * 0.38
			if near_anchor:
				cover += 0.16
			if near_path and not verge:
				cover += 0.1
			if near_water:
				cover += 0.08
			var hx := _road_hash(x * 0.17, z * 0.13)
			var hz := _road_hash(z * 0.19, x * 0.11)
			var px := x + (hx - 0.5) * step * 0.85
			var pz := z + (hz - 0.5) * step * 0.85
			y = road_height_at(map, px, pz)
			if y < -0.4:
				z += step
				continue
			if verge:
				var lx := fposmod(px, ts) / ts
				var lz := fposmod(pz, ts) / ts
				var edge := lx < 0.22 or lx > 0.78 or lz < 0.22 or lz > 0.78
				if edge and hx > 0.64:
					var ps := 1.05 + hz * 0.7
					pebbles.append(_scatter_xform(px, y, pz, hx * TAU, ps, ps * 0.42, ps * 0.75, 0.0))
				if edge and hz > 0.9:
					clumps[0].append(_scatter_xform(px, y, pz, hz * TAU, 0.42, 0.28, 0.42, (hx - 0.5) * 0.12))
				z += step
				continue
			var feature := near_anchor or near_water or near_path or near_wall
			if not feature:
				z += step
				continue
			var accent := near_anchor or near_water or near_wall or (near_path and cover > 0.52)
			if accent and cover > 0.52 and hx > 0.36:
				var kind := 0 if drift < 0.42 else (2 if drift > 0.68 else 1)
				var sc := 0.95 + hx * 0.75
				var tall := sc * (0.95 + hz * 0.3) * 0.72
				var tilt := (hz - 0.5) * 0.16
				clumps[kind].append(_scatter_xform(px, y, pz, hx * TAU, sc, tall, sc, tilt))
				clump_colors[kind].append(Color(0.9 + hx * 0.12, 0.92 + hz * 0.1, 0.78 + hx * 0.12))
			if cover > 0.5 and near_anchor and hz > 0.74:
				ferns.append(_scatter_xform(px + 8.0, y, pz - 6.0, hz * TAU, 0.42 + hx * 0.18, 0.42 + hx * 0.18, 0.42 + hx * 0.18, 0.0))
			if cover <= 0.5 and hx > 0.86:
				moss.append(_scatter_xform(px, y + 0.15, pz, hz * TAU, 1.1 + hx, 1.0, 0.9 + hz, 0.0))
			if (near_path or near_anchor or near_wall) and hx > 0.6:
				var ps2 := 1.7 + hz * 1.1
				pebbles.append(_scatter_xform(px + 4.0, y, pz - 3.0, hz * TAU, ps2, ps2 * 0.4, ps2 * 0.8, 0.0))
			if near_path and drift > 0.66 and hz > 0.58:
				stones.append(_scatter_xform(px - 5.0, y, pz + 4.0, hx * TAU, 1.3 + hz, 0.45, 1.0 + hx * 0.4, 0.0))
			if hx > 0.76 and not near_water:
				twigs.append(_scatter_xform(px, y + 0.35, pz, hz * TAU, 1.15 + hx * 0.6, 1.1, 1.3 + hz * 0.7, 1.25))
			if near_anchor and hz > 0.82:
				chips.append(_scatter_xform(px + 3.0, y + 0.2, pz + 2.0, hx * TAU, 0.9 + hz, 0.7, 1.1, 0.15))
			if hz > 0.66:
				leaves.append(_scatter_xform(px - 2.0, y + 0.12, pz + 3.0, hx * TAU, 1.5 + hx * 0.7, 1.0, 1.4 + hz * 0.5, 0.05))
			if near_water and cover > 0.52 and hx > 0.52:
				reeds.append(_scatter_xform(px, y, pz, hx * TAU, 0.55 + hz * 0.25, 0.7 + hx * 0.3, 0.55 + hz * 0.25, 0.0))
				sedges.append(_scatter_xform(px + 5.0, y, pz + 4.0, hz * TAU, 0.8 + hx * 0.4, (1.0 + hz * 0.45) * 0.72, 0.8, (hx - 0.5) * 0.1))
			z += step
		x += step
	for kind in 3:
		_add_scatter_mesh(root, _grass_clump_mesh(kind), clumps[kind], clump_colors[kind])
	_add_scatter_mesh(root, _pebble_mesh(), pebbles, [])
	_add_scatter_mesh(root, _fieldstone_mesh(), stones, [])
	_add_scatter_mesh(root, _twig_mesh(), twigs, [])
	_add_scatter_mesh(root, _bark_chip_mesh(), chips, [])
	_add_scatter_mesh(root, _leaf_cluster_mesh(), leaves, [])
	_add_scatter_mesh(root, _moss_patch_mesh(), moss, [])
	_add_scatter_mesh(root, _grass_clump_mesh(2), sedges, [])
	_add_model_scatter(root, "road_fern", ferns)
	_add_model_scatter(root, "road_reed", reeds)
	return root


func _yard_anchor(model_name: String) -> bool:
	return model_name.begins_with("headstone") or model_name.begins_with("yard_rock") or model_name.begins_with("yard_dead") or model_name == "yard_yew" or model_name == "mausoleum" or model_name == "iron_fence" or model_name == "yard_rail" or model_name == "yard_gate" or model_name == "yard_sarcophagus" or model_name == "yard_column" or model_name == "grave_open" or model_name.begins_with("yard_cliff")


func _yard_path_rim(map: Dictionary, col: int, row: int) -> bool:
	if _yard_tile(map, col, row) != GrimSim.T_PATH:
		return false
	for dz in range(-1, 2):
		for dx in range(-1, 2):
			if dx == 0 and dz == 0:
				continue
			if _yard_tile(map, col + dx, row + dz) != GrimSim.T_PATH:
				return true
	return false


func _yard_tile(map: Dictionary, col: int, row: int) -> int:
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	if col < 0 or row < 0 or col >= cols or row >= rows:
		return GrimSim.T_WALL
	var tiles: Array = map.get("tiles", [])
	var i := row * cols + col
	if i < 0 or i >= tiles.size():
		return GrimSim.T_WALL
	return int(tiles[i])


func _yard_scatter(map: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = "YardScatter"
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var anchors: Array = []
	for prop in map.get("props", []):
		if typeof(prop) != TYPE_DICTIONARY:
			continue
		if _yard_anchor(str(prop.get("model", ""))):
			anchors.append(Vector2(float(prop.get("x", 0.0)), float(prop.get("y", 0.0))))
	var clumps: Array = [[], [], []]
	var clump_colors: Array = [[], [], []]
	var pebbles: Array[Transform3D] = []
	var stones: Array[Transform3D] = []
	var twigs: Array[Transform3D] = []
	var branches: Array[Transform3D] = []
	var chips: Array[Transform3D] = []
	var stone_chips: Array[Transform3D] = []
	var moss: Array[Transform3D] = []
	var ferns: Array[Transform3D] = []
	var anchor_cell := 48.0
	var anchor_bins := _road_anchor_bins(anchors, anchor_cell)
	var step := 11.0
	var x := step
	while x < float(cols - 1) * ts:
		var z := step
		while z < float(rows - 1) * ts:
			var col := int(floor(x / ts))
			var row := int(floor(z / ts))
			var tile := _yard_tile(map, col, row)
			if GrimSim.is_solid(tile):
				z += step
				continue
			var patch := _road_fbm(x / 86.0, z / 86.0)
			var drift := _road_fbm(x / 31.0 + 8.0, z / 31.0 - 3.0)
			var on_path := tile == GrimSim.T_PATH
			var path_border := (not on_path) and _road_near_tile(map, x, z, GrimSim.T_PATH, 1)
			var near_wall := _road_near_tile(map, x, z, GrimSim.T_WALL, 1) or _road_near_tile(map, x, z, GrimSim.T_TREE, 1)
			var near_anchor := _road_near_anchor_bin(anchor_bins, anchor_cell, x, z, 78.0)
			var cover := patch * 0.62 + drift * 0.38
			if near_anchor or near_wall:
				cover += 0.16
			if path_border:
				cover += 0.10
			var hx := _road_hash(x * 0.17, z * 0.13)
			var hz := _road_hash(z * 0.19, x * 0.11)
			var px := x + (hx - 0.5) * step * 0.85
			var pz := z + (hz - 0.5) * step * 0.85
			var placed := _yard_tile(map, int(floor(px / ts)), int(floor(pz / ts)))
			if GrimSim.is_solid(placed):
				z += step
				continue
			var placed_col := int(floor(px / ts))
			var placed_row := int(floor(pz / ts))
			var path_rim := placed == GrimSim.T_PATH and _yard_path_rim(map, placed_col, placed_row)
			if placed == GrimSim.T_PATH and not path_rim:
				z += step
				continue
			if path_rim:
				if hx > 0.24:
					var edge_pebble := 2.3 + hz * 0.9
					pebbles.append(_scatter_xform(px, 0.0, pz, hx * TAU, edge_pebble, edge_pebble * 0.36, edge_pebble * 0.76, 0.0))
				if hz > 0.40:
					stone_chips.append(_scatter_xform(px + 3.0, 0.02, pz - 2.0, hz * TAU, 1.45 + hx * 0.5, 1.0, 1.2 + hz * 0.4, 0.08))
				if drift > 0.58 and hx > 0.58:
					stones.append(_scatter_xform(px - 4.0, 0.0, pz + 3.0, hx * TAU, 1.7 + hz * 0.5, 0.32, 1.35, 0.0))
				if hz > 0.80:
					clumps[0].append(_scatter_xform(px, 0.0, pz, hz * TAU, 0.46, 0.28, 0.46, (hx - 0.5) * 0.12))
					clump_colors[0].append(Color(0.74 + hx * 0.08, 0.80 + hz * 0.06, 0.58 + hx * 0.08))
				if hx > 0.56:
					twigs.append(_scatter_xform(px, 0.26, pz, hz * TAU, 1.45 + hx * 0.4, 1.15, 1.55 + hz * 0.4, 1.25))
				z += step
				continue
			var verge := path_border or near_wall or near_anchor
			var drift_band := drift > 0.40 and drift < 0.74
			var grass_gate := 0.42 if verge else 0.70
			if (verge or (drift_band and cover > 0.50)) and hx > grass_gate:
				var kind := 0 if drift < 0.42 else (2 if drift > 0.68 else 1)
				var sc := 0.86 + hx * 0.55
				var tall := sc * (0.90 + hz * 0.24) * 0.68
				var tilt := (hz - 0.5) * 0.16
				clumps[kind].append(_scatter_xform(px, 0.0, pz, hx * TAU, sc, tall, sc, tilt))
				clump_colors[kind].append(Color(0.76 + hx * 0.08, 0.82 + hz * 0.06, 0.60 + hx * 0.08))
			if (verge or drift_band) and hz > (0.56 if verge else 0.82):
				var fern_scale := 0.40 + hx * 0.16
				ferns.append(_scatter_xform(px + 7.0, 0.0, pz - 5.0, hz * TAU, fern_scale, fern_scale, fern_scale, 0.0))
			if cover <= 0.48 and hx > 0.74:
				moss.append(_scatter_xform(px, 0.10, pz, hz * TAU, 1.15 + hx, 1.0, 0.95 + hz, 0.0))
			if hx > (0.32 if verge else 0.74):
				var ps2 := 2.15 + hz * 1.0
				pebbles.append(_scatter_xform(px + 4.0, 0.0, pz - 3.0, hz * TAU, ps2, ps2 * 0.34, ps2 * 0.76, 0.0))
			if (verge or drift > 0.60) and hz > (0.46 if verge else 0.78):
				stones.append(_scatter_xform(px - 5.0, 0.0, pz + 4.0, hx * TAU, 1.7 + hz * 0.55, 0.32, 1.35 + hx * 0.25, 0.0))
			if (verge or hx > 0.80) and hz > 0.50:
				stone_chips.append(_scatter_xform(px + 2.0, 0.02, pz + 2.0, hx * TAU, 1.35 + hz * 0.45, 1.0, 1.15 + hx * 0.3, 0.1))
			if hx > (0.46 if verge else 0.84):
				twigs.append(_scatter_xform(px, 0.28, pz, hz * TAU, 1.45 + hx * 0.45, 1.15, 1.55 + hz * 0.45, 1.25))
			if verge and hz > 0.70:
				branches.append(_scatter_xform(px - 3.0, 0.30, pz + 2.0, hx * TAU, 1.55 + hz * 0.35, 1.15, 1.65 + hx * 0.3, 1.15))
			if near_anchor and hz > 0.74:
				chips.append(_scatter_xform(px + 3.0, 0.14, pz + 2.0, hx * TAU, 0.95 + hz, 0.7, 1.1, 0.15))
			z += step
		x += step
	for kind in 3:
		_add_scatter_mesh(root, _grass_clump_mesh(kind, true), clumps[kind], clump_colors[kind])
	_add_scatter_mesh(root, _yard_pebble_mesh(), pebbles, [])
	_add_scatter_mesh(root, _yard_stone_mesh(), stones, [])
	_add_scatter_mesh(root, _yard_twig_mesh(), twigs, [])
	_add_scatter_mesh(root, _yard_branch_mesh(), branches, [])
	_add_scatter_mesh(root, _bark_chip_mesh(), chips, [])
	_add_scatter_mesh(root, _yard_stone_chip_mesh(), stone_chips, [])
	_add_scatter_mesh(root, _moss_patch_mesh(), moss, [])
	_add_model_scatter(root, "yard_fern", ferns)
	return root




func _barrow_anchor(model_name: String) -> bool:
	return model_name == "burial_mound" or model_name == "standing_stone" or model_name == "standing_stone_pair" or model_name.begins_with("rock_") or model_name == "outcrop" or model_name.begins_with("cliff_") or model_name == "tree_dead" or model_name == "tree_pine" or model_name.begins_with("yard_dead") or model_name.begins_with("yard_rock") or model_name.begins_with("yard_cliff")


func _barrow_path_rim(map: Dictionary, col: int, row: int) -> bool:
	return _yard_path_rim(map, col, row)


func _barrow_tile(map: Dictionary, col: int, row: int) -> int:
	return _yard_tile(map, col, row)


func _barrow_scatter(map: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = "BarrowScatter"
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var anchors: Array = []
	for prop in map.get("props", []):
		if typeof(prop) != TYPE_DICTIONARY:
			continue
		if _barrow_anchor(str(prop.get("model", ""))):
			anchors.append(Vector2(float(prop.get("x", 0.0)), float(prop.get("y", 0.0))))
	var clumps: Array = [[], [], []]
	var clump_colors: Array = [[], [], []]
	var pebbles: Array[Transform3D] = []
	var stones: Array[Transform3D] = []
	var twigs: Array[Transform3D] = []
	var branches: Array[Transform3D] = []
	var chips: Array[Transform3D] = []
	var stone_chips: Array[Transform3D] = []
	var moss: Array[Transform3D] = []
	var ferns: Array[Transform3D] = []
	var anchor_cell := 48.0
	var anchor_bins := _road_anchor_bins(anchors, anchor_cell)
	var step := 11.0
	var x := step
	while x < float(cols - 1) * ts:
		var z := step
		while z < float(rows - 1) * ts:
			var col := int(floor(x / ts))
			var row := int(floor(z / ts))
			var tile := _barrow_tile(map, col, row)
			if GrimSim.is_solid(tile):
				z += step
				continue
			var patch := _road_fbm(x / 86.0, z / 86.0)
			var drift := _road_fbm(x / 31.0 + 8.0, z / 31.0 - 3.0)
			var on_path := tile == GrimSim.T_PATH
			var path_border := (not on_path) and _road_near_tile(map, x, z, GrimSim.T_PATH, 1)
			var near_wall := _road_near_tile(map, x, z, GrimSim.T_WALL, 1) or _road_near_tile(map, x, z, GrimSim.T_TREE, 1)
			var near_anchor := _road_near_anchor_bin(anchor_bins, anchor_cell, x, z, 82.0)
			var cover := patch * 0.62 + drift * 0.38
			if near_anchor or near_wall:
				cover += 0.16
			if path_border:
				cover += 0.10
			var hx := _road_hash(x * 0.17, z * 0.13)
			var hz := _road_hash(z * 0.19, x * 0.11)
			var px := x + (hx - 0.5) * step * 0.85
			var pz := z + (hz - 0.5) * step * 0.85
			var placed := _barrow_tile(map, int(floor(px / ts)), int(floor(pz / ts)))
			if GrimSim.is_solid(placed):
				z += step
				continue
			var placed_col := int(floor(px / ts))
			var placed_row := int(floor(pz / ts))
			var path_rim := placed == GrimSim.T_PATH and _barrow_path_rim(map, placed_col, placed_row)
			if placed == GrimSim.T_PATH and not path_rim:
				z += step
				continue
			if path_rim:
				if hx > 0.24:
					var edge_pebble := 2.3 + hz * 0.9
					pebbles.append(_scatter_xform(px, 0.0, pz, hx * TAU, edge_pebble, edge_pebble * 0.36, edge_pebble * 0.76, 0.0))
				if hz > 0.40:
					stone_chips.append(_scatter_xform(px + 3.0, 0.02, pz - 2.0, hz * TAU, 1.45 + hx * 0.5, 1.0, 1.2 + hz * 0.4, 0.08))
				if drift > 0.58 and hx > 0.58:
					stones.append(_scatter_xform(px - 4.0, 0.0, pz + 3.0, hx * TAU, 1.7 + hz * 0.5, 0.32, 1.35, 0.0))
				if hz > 0.86:
					clumps[0].append(_scatter_xform(px, 0.0, pz, hz * TAU, 0.46, 0.28, 0.46, (hx - 0.5) * 0.12))
					clump_colors[0].append(Color(0.74 + hx * 0.08, 0.80 + hz * 0.06, 0.58 + hx * 0.08))
				if hx > 0.56:
					twigs.append(_scatter_xform(px, 0.26, pz, hz * TAU, 1.45 + hx * 0.4, 1.15, 1.55 + hz * 0.4, 1.25))
				z += step
				continue
			var verge := path_border or near_wall or near_anchor
			var drift_band := drift > 0.48 and drift < 0.68
			var grass_gate := 0.64 if verge else 0.86
			if (verge or (drift_band and cover > 0.56)) and hx > grass_gate:
				var kind := 0 if drift < 0.42 else (2 if drift > 0.68 else 1)
				var sc := 0.86 + hx * 0.55
				var tall := sc * (0.90 + hz * 0.24) * 0.68
				var tilt := (hz - 0.5) * 0.16
				clumps[kind].append(_scatter_xform(px, 0.0, pz, hx * TAU, sc, tall, sc, tilt))
				clump_colors[kind].append(Color(0.76 + hx * 0.08, 0.82 + hz * 0.06, 0.60 + hx * 0.08))
			if (verge or drift_band) and hz > (0.62 if verge else 0.86):
				var fern_scale := 0.40 + hx * 0.16
				ferns.append(_scatter_xform(px + 7.0, 0.0, pz - 5.0, hz * TAU, fern_scale, fern_scale, fern_scale, 0.0))
			if cover <= 0.48 and hx > 0.74:
				moss.append(_scatter_xform(px, 0.10, pz, hz * TAU, 1.15 + hx, 1.0, 0.95 + hz, 0.0))
			if hx > (0.32 if verge else 0.74):
				var ps2 := 2.15 + hz * 1.0
				pebbles.append(_scatter_xform(px + 4.0, 0.0, pz - 3.0, hz * TAU, ps2, ps2 * 0.34, ps2 * 0.76, 0.0))
			if (verge or drift > 0.60) and hz > (0.46 if verge else 0.78):
				stones.append(_scatter_xform(px - 5.0, 0.0, pz + 4.0, hx * TAU, 1.7 + hz * 0.55, 0.32, 1.35 + hx * 0.25, 0.0))
			if (verge or hx > 0.80) and hz > 0.50:
				stone_chips.append(_scatter_xform(px + 2.0, 0.02, pz + 2.0, hx * TAU, 1.35 + hz * 0.45, 1.0, 1.15 + hx * 0.3, 0.1))
			if hx > (0.46 if verge else 0.84):
				twigs.append(_scatter_xform(px, 0.28, pz, hz * TAU, 1.45 + hx * 0.45, 1.15, 1.55 + hz * 0.45, 1.25))
			if verge and hz > 0.70:
				branches.append(_scatter_xform(px - 3.0, 0.30, pz + 2.0, hx * TAU, 1.55 + hz * 0.35, 1.15, 1.65 + hx * 0.3, 1.15))
			if near_anchor and hz > 0.74:
				chips.append(_scatter_xform(px + 3.0, 0.14, pz + 2.0, hx * TAU, 0.95 + hz, 0.7, 1.1, 0.15))
			z += step
		x += step
	for kind in 3:
		_add_scatter_mesh(root, _grass_clump_mesh(kind, true), clumps[kind], clump_colors[kind])
	_add_scatter_mesh(root, _yard_pebble_mesh(), pebbles, [])
	_add_scatter_mesh(root, _yard_stone_mesh(), stones, [])
	_add_scatter_mesh(root, _yard_twig_mesh(), twigs, [])
	_add_scatter_mesh(root, _yard_branch_mesh(), branches, [])
	_add_scatter_mesh(root, _bark_chip_mesh(), chips, [])
	_add_scatter_mesh(root, _yard_stone_chip_mesh(), stone_chips, [])
	_add_scatter_mesh(root, _moss_patch_mesh(), moss, [])
	_add_model_scatter(root, "yard_fern", ferns)
	_barrow_mound_growth(root, map)
	return root


func _barrow_hill_height(lx: float, lz: float) -> float:
	# glTF flips Blender Y, so the portal faces +Z in Godot.
	var x := lx
	var y := -lz
	var px := x - 0.18
	var py := y + 0.08
	var radial := sqrt((px / 3.85) * (px / 3.85) + (py / 3.22) * (py / 3.22))
	var wobble := 0.045 * sin(x * 1.35 + y * 0.9) + 0.03 * sin(x * 2.6 - y * 1.7)
	var edge := maxf(0.0, 1.0 - radial + wobble)
	var crest := 1.52 * pow(edge, 1.12)
	if y < -2.30 and absf(x) < 1.25:
		crest *= 0.40 + 0.60 * minf(1.0, absf(x) / 1.25)
	if y > -2.26 and absf(x) < 1.50:
		var along := clampf((y + 2.26) / 0.12, 0.0, 1.0)
		var edge_x := absf(x)
		var across := 1.0 if edge_x < 0.92 else maxf(0.0, 1.0 - (edge_x - 0.92) / 0.58)
		across = across * across * (3.0 - 2.0 * across)
		crest += maxf(0.0, 1.42 - crest) * along * across
	return maxf(0.0, crest)


func _mill_hash(ix: int, iy: int) -> float:
	var n := (ix * 374761393 + iy * 668265263) & 0x7fffffff
	n = (n ^ (n >> 13)) * 1274126177
	return float((n ^ (n >> 16)) & 0x7fffffff) / 2147483647.0


func _mill_value(x: float, y: float) -> float:
	var x0 := int(floor(x))
	var y0 := int(floor(y))
	var fx := x - float(x0)
	var fy := y - float(y0)
	var sx := fx * fx * (3.0 - 2.0 * fx)
	var sy := fy * fy * (3.0 - 2.0 * fy)
	var a := _mill_hash(x0, y0)
	var b := _mill_hash(x0 + 1, y0)
	var c := _mill_hash(x0, y0 + 1)
	var d := _mill_hash(x0 + 1, y0 + 1)
	return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy


func _mill_race(c: float, r: float) -> float:
	var pond := Vector2((c - 80.5) / 7.4, (r - 43.2) / 5.6).length()
	var pond_t := 0.0 if pond >= 1.35 else clampf((1.35 - pond) / 1.35, 0.0, 1.0)
	pond_t = pond_t * pond_t * (3.0 - 2.0 * pond_t)
	if c < 66.0 or c > 94.0:
		return pond_t
	var mid := 43.05 + sin((c - 77.0) * 0.07) * 0.9 + sin(c * 0.14 + 0.4) * 0.38
	var half := 3.25 + sin(c * 0.19 + 0.2) * 0.4
	var wobble := (_mill_value(c * 0.33 + 1.7, r * 0.19) - 0.5) * 0.75
	var edge := absf(r - mid) - (half + wobble)
	var race := 0.0
	if edge <= 2.7:
		var t := clampf((2.7 - edge) / 2.7, 0.0, 1.0)
		race = t * t * (3.0 - 2.0 * t)
	return maxf(race, pond_t)


func _mill_corner_tint(map: Dictionary, tiles: Array, cols: int, rows: int, col: int, row: int) -> Color:
	var path := 0.0
	var moss := 0.0
	var flood := 0.0
	var n := 0.0
	for dz in [-1, 0]:
		for dx in [-1, 0]:
			var c: int = col + dx
			var r: int = row + dz
			if c < 0 or r < 0 or c >= cols or r >= rows:
				continue
			var tile := int(tiles[r * cols + c])
			if tile == GrimSim.T_PATH or tile == GrimSim.T_BRIDGE:
				path += 1.0
			elif tile == GrimSim.T_CRYPT:
				moss += 0.22
			flood += _mill_race(float(c), float(r))
			n += 1.0
	if n <= 0.0:
		return Color(0.12, 0.42, 0.16)
	return Color(path / n, moss / n, flood / n)


func _quad_mill(st: SurfaceTool, map: Dictionary, tiles: Array, cols: int, rows: int, col: int, row: int, x0: float, z0: float, x1: float, z1: float, y: float) -> void:
	var c00 := _mill_corner_tint(map, tiles, cols, rows, col, row)
	var c10 := _mill_corner_tint(map, tiles, cols, rows, col + 1, row)
	var c11 := _mill_corner_tint(map, tiles, cols, rows, col + 1, row + 1)
	var c01 := _mill_corner_tint(map, tiles, cols, rows, col, row + 1)
	st.set_color(c00)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z0))
	st.add_vertex(Vector3(x0, y, z0))
	st.set_color(c10)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z0))
	st.add_vertex(Vector3(x1, y, z0))
	st.set_color(c11)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z1))
	st.add_vertex(Vector3(x1, y, z1))
	st.set_color(c00)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z0))
	st.add_vertex(Vector3(x0, y, z0))
	st.set_color(c11)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z1))
	st.add_vertex(Vector3(x1, y, z1))
	st.set_color(c01)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z1))
	st.add_vertex(Vector3(x0, y, z1))


func _mill_scatter(map: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = "MillScatter"
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var clumps: Array = [[], [], []]
	var clump_colors: Array = [[], [], []]
	var pebbles: Array[Transform3D] = []
	var stones: Array[Transform3D] = []
	var twigs: Array[Transform3D] = []
	var moss: Array[Transform3D] = []
	var ferns: Array[Transform3D] = []
	var reeds: Array[Transform3D] = []
	var trees: Array[Transform3D] = []
	var trees_b: Array[Transform3D] = []
	var boulders: Array[Transform3D] = []
	var step := 11.0
	var x := step
	while x < float(cols - 1) * ts:
		var z := step
		while z < float(rows - 1) * ts:
			var col := int(floor(x / ts))
			var row := int(floor(z / ts))
			var tile := _yard_tile(map, col, row)
			if GrimSim.is_solid(tile):
				z += step
				continue
			var patch := _road_fbm(x / 86.0, z / 86.0)
			var drift := _road_fbm(x / 31.0 + 8.0, z / 31.0 - 3.0)
			var on_path := tile == GrimSim.T_PATH or tile == GrimSim.T_BRIDGE
			var path_border := (not on_path) and (_road_near_tile(map, x, z, GrimSim.T_PATH, 1) or _road_near_tile(map, x, z, GrimSim.T_BRIDGE, 1))
			var near_wall := _road_near_tile(map, x, z, GrimSim.T_WALL, 1)
			var flood := _mill_race(float(col), float(row))
			if flood > 0.42:
				z += step
				continue
			var cover := patch * 0.62 + drift * 0.38
			if near_wall:
				cover += 0.16
			if path_border:
				cover += 0.10
			var hx := _road_hash(x * 0.17, z * 0.13)
			var hz := _road_hash(z * 0.19, x * 0.11)
			var px := x + (hx - 0.5) * step * 0.85
			var pz := z + (hz - 0.5) * step * 0.85
			var placed := _yard_tile(map, int(floor(px / ts)), int(floor(pz / ts)))
			if GrimSim.is_solid(placed):
				z += step
				continue
			var placed_path := placed == GrimSim.T_PATH or placed == GrimSim.T_BRIDGE
			if placed_path and not path_border and hx < 0.72:
				z += step
				continue
			if placed_path and path_border:
				if hx > 0.24:
					var edge_pebble := 2.2 + hz * 0.8
					pebbles.append(_scatter_xform(px, 0.0, pz, hx * TAU, edge_pebble, edge_pebble * 0.36, edge_pebble * 0.76, 0.0))
				if hx > 0.58:
					twigs.append(_scatter_xform(px, 0.05, pz, hz * TAU, 0.72 + hx * 0.28, 0.55 + hz * 0.22, 0.78 + hx * 0.18, PI * 0.5 + (hz - 0.5) * 0.16))
				z += step
				continue
			var verge := path_border or near_wall
			if (verge or (drift > 0.46 and drift < 0.7 and cover > 0.5)) and hx > (0.62 if verge else 0.78) and flood < 0.2:
				var kind := 0 if drift < 0.42 else (2 if drift > 0.68 else 1)
				var sc := 0.52 + hx * 0.28
				clumps[kind].append(_scatter_xform(px, 0.0, pz, hx * TAU, sc, sc * 0.48, sc, (hz - 0.5) * 0.16))
				clump_colors[kind].append(Color(0.42 + hx * 0.06, 0.48 + hz * 0.05, 0.30 + hx * 0.04))
			if verge and flood < 0.2 and hz > 0.82:
				var fern_scale := 0.32 + hx * 0.10
				ferns.append(_scatter_xform(px + 7.0, 0.0, pz - 5.0, hz * TAU, fern_scale, fern_scale, fern_scale, 0.0))
			if flood > 0.06 and flood < 0.48 and hx > 0.38:
				var reed_scale := 0.72 + hz * 0.32
				reeds.append(_scatter_xform(px, 0.0, pz, hx * TAU, reed_scale, reed_scale, reed_scale, 0.0))
			if (near_wall or path_border) and flood < 0.22 and hx > 0.955:
				var tree_scale := 0.92 + hz * 0.22
				if hx > 0.93:
					trees_b.append(_scatter_xform(px, 0.0, pz, hz * TAU, tree_scale, tree_scale, tree_scale, 0.0))
				else:
					trees.append(_scatter_xform(px, 0.0, pz, hz * TAU, tree_scale, tree_scale, tree_scale, 0.0))
			if (near_wall or path_border) and hz > 0.78 and flood < 0.35:
				var rock_scale := 0.38 + hx * 0.16
				boulders.append(_scatter_xform(px - 6.0, 0.0, pz + 5.0, hx * TAU, rock_scale, rock_scale, rock_scale, 0.0))
			if hx > (0.34 if verge else 0.76):
				var ps2 := 2.05 + hz * 0.9
				pebbles.append(_scatter_xform(px + 4.0, 0.0, pz - 3.0, hz * TAU, ps2, ps2 * 0.34, ps2 * 0.76, 0.0))
			if (verge or drift > 0.60) and hz > (0.48 if verge else 0.80):
				stones.append(_scatter_xform(px - 5.0, 0.0, pz + 4.0, hx * TAU, 1.6 + hz * 0.5, 0.32, 1.3, 0.0))
			if hx > (0.48 if verge else 0.84):
				twigs.append(_scatter_xform(px, 0.05, pz, hz * TAU, 0.72 + hx * 0.28, 0.55 + hz * 0.22, 0.78 + hx * 0.18, PI * 0.5 + (hz - 0.5) * 0.16))
			z += step
		x += step
	for kind in 3:
		_add_scatter_mesh(root, _grass_clump_mesh(kind, true), clumps[kind], clump_colors[kind])
	_add_scatter_mesh(root, _yard_pebble_mesh(), pebbles, [])
	_add_scatter_mesh(root, _yard_stone_mesh(), stones, [])
	_add_scatter_mesh(root, _mill_twig_mesh(), twigs, [])
	_add_model_scatter(root, "yard_fern", ferns)
	_add_model_scatter(root, "road_reed", reeds)
	_add_model_scatter(root, "mill_dead", trees)
	_add_model_scatter(root, "mill_dead_b", trees_b)
	_add_model_scatter(root, "road_rock_a", boulders)
	return root


func _barrow_mound_growth(root: Node3D, map: Dictionary) -> void:
	var clumps: Array = [[], [], []]
	var colors: Array = [[], [], []]
	var ferns: Array[Transform3D] = []
	for prop in map.get("props", []):
		if typeof(prop) != TYPE_DICTIONARY or str(prop.get("model", "")) != "burial_mound":
			continue
		var ox := float(prop.get("x", 0.0))
		var oz := float(prop.get("y", 0.0))
		var yaw := float(prop.get("yaw", 0.0))
		var scale := float(prop.get("scale", 1.0))
		var cy := cos(yaw)
		var sy := sin(yaw)
		for i in 28:
			var hx := _road_hash(ox * 0.01 + float(i) * 1.7, oz * 0.01)
			var hz := _road_hash(oz * 0.01, ox * 0.01 + float(i) * 2.3)
			var lx := (hx - 0.5) * 5.4
			var lz := (hz - 0.5) * 4.6
			if lz > 1.05 and absf(lx) < 1.55:
				continue
			var h := _barrow_hill_height(lx, lz)
			if h < 0.08:
				continue
			var wx := ox + (lx * cy + lz * sy) * METRE * scale
			var wz := oz + (-lx * sy + lz * cy) * METRE * scale
			var wy := h * METRE * scale
			if i % 3 == 0:
				var fern_scale := 0.34 + hx * 0.12
				ferns.append(_scatter_xform(wx, wy, wz, hz * TAU, fern_scale, fern_scale, fern_scale, 0.0))
			else:
				var kind := i % 3
				var sc := 0.72 + hx * 0.35
				clumps[kind].append(_scatter_xform(wx, wy, wz, hx * TAU, sc, sc * 0.72, sc, (hz - 0.5) * 0.12))
				colors[kind].append(Color(0.70 + hx * 0.08, 0.78 + hz * 0.05, 0.56))
	for kind in 3:
		_add_scatter_mesh(root, _grass_clump_mesh(kind, true), clumps[kind], colors[kind])
	_add_model_scatter(root, "yard_fern", ferns)


func _town_anchor(model_name: String) -> bool:
	return model_name.begins_with("tree_") or model_name.begins_with("rock_") or model_name.begins_with("bush_") or model_name.begins_with("house_") or model_name == "inn" or model_name == "chapel" or model_name == "town_wall" or model_name == "town_gate" or model_name == "well" or model_name == "market_stall" or model_name == "road_beech" or model_name == "road_alder" or model_name.begins_with("road_rock")


func _town_scatter(map: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = "TownScatter"
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var spawn: Dictionary = map.get("spawn", {})
	var plaza := Vector2(float(spawn.get("x", 0.0)), float(spawn.get("y", 0.0)))
	var well := _town_prop(map, "well")
	if not well.is_empty():
		plaza = Vector2(float(well.get("x", plaza.x)), float(well.get("y", plaza.y)))
	var anchors: Array = []
	for prop in map.get("props", []):
		if typeof(prop) != TYPE_DICTIONARY:
			continue
		if _town_anchor(str(prop.get("model", ""))):
			anchors.append(Vector2(float(prop.get("x", 0.0)), float(prop.get("y", 0.0))))
	var clumps: Array = [[], [], []]
	var clump_colors: Array = [[], [], []]
	var pebbles: Array[Transform3D] = []
	var stones: Array[Transform3D] = []
	var twigs: Array[Transform3D] = []
	var moss: Array[Transform3D] = []
	var ferns: Array[Transform3D] = []
	var anchor_cell := 48.0
	var anchor_bins := _road_anchor_bins(anchors, anchor_cell)
	var step := 20.0
	var x := step
	while x < float(cols - 1) * ts:
		var z := step
		while z < float(rows - 1) * ts:
			var col := int(floor(x / ts))
			var row := int(floor(z / ts))
			var tile := _town_tile(map, col, row)
			if tile != GrimSim.T_STONE and tile != GrimSim.T_BRIDGE:
				z += step
				continue
			var patch := _road_fbm(x / 78.0, z / 78.0)
			var drift := _road_fbm(x / 29.0 + 5.0, z / 29.0 - 2.0)
			var near_wall := _town_near_wall(map, col, row, 2)
			var near_anchor := _road_near_anchor_bin(anchor_bins, anchor_cell, x, z, 38.0)
			var plaza_dist := Vector2(x, z).distance_to(plaza)
			var hx := _road_hash(x * 0.17, z * 0.13)
			var hz := _road_hash(z * 0.19, x * 0.11)
			var px := x + (hx - 0.5) * step * 0.8
			var pz := z + (hz - 0.5) * step * 0.8
			var cover := patch * 0.58 + drift * 0.42
			if near_wall:
				cover += 0.12
			if near_anchor:
				cover += 0.10
			if plaza_dist < 250.0:
				z += step
				continue
			var accent := near_wall or near_anchor
			if accent and cover > 0.56 and hx > 0.58:
				var kind := 0 if drift < 0.42 else (2 if drift > 0.68 else 1)
				var sc := 0.62 + hx * 0.38
				var tall := sc * (0.88 + hz * 0.18) * 0.62
				var tilt := (hz - 0.5) * 0.12
				clumps[kind].append(_scatter_xform(px, 0.0, pz, hx * TAU, sc, tall, sc, tilt))
				clump_colors[kind].append(Color(0.92 + hx * 0.1, 0.94 + hz * 0.08, 0.80 + hx * 0.1))
			if cover > 0.58 and accent and hz > 0.84:
				ferns.append(_scatter_xform(px + 7.0, 0.0, pz - 5.0, hz * TAU, 0.36 + hx * 0.12, 0.36 + hx * 0.12, 0.36 + hx * 0.12, 0.0))
			if cover <= 0.46 and hx > 0.86:
				moss.append(_scatter_xform(px, 0.12, pz, hz * TAU, 0.9 + hx, 1.0, 0.8 + hz, 0.0))
			if accent and hx > 0.62:
				var ps2 := 1.25 + hz * 0.7
				pebbles.append(_scatter_xform(px + 3.0, 0.0, pz - 2.0, hz * TAU, ps2, ps2 * 0.38, ps2 * 0.74, 0.0))
			if near_wall and drift > 0.66 and hz > 0.58:
				stones.append(_scatter_xform(px - 4.0, 0.0, pz + 3.0, hx * TAU, 1.1 + hz, 0.40, 0.9 + hx * 0.3, 0.0))
			if hx > 0.78 and near_anchor:
				twigs.append(_scatter_xform(px, 0.28, pz, hz * TAU, 0.95 + hx * 0.4, 1.0, 1.05 + hz * 0.4, 1.25))
			z += step
		x += step
	for kind in 3:
		_add_scatter_mesh(root, _grass_clump_mesh(kind), clumps[kind], clump_colors[kind])
	_add_scatter_mesh(root, _pebble_mesh(), pebbles, [])
	_add_scatter_mesh(root, _fieldstone_mesh(), stones, [])
	_add_scatter_mesh(root, _twig_mesh(), twigs, [])
	_add_scatter_mesh(root, _moss_patch_mesh(), moss, [])
	_add_model_scatter(root, "road_fern", ferns)
	return root


func _scatter_xform(x: float, y: float, z: float, yaw: float, sx: float, sy: float, sz: float, tilt: float) -> Transform3D:
	var basis := Basis.from_euler(Vector3(tilt, yaw, tilt * 0.45)).scaled(Vector3(sx, sy, sz))
	return Transform3D(basis, Vector3(x, y, z))


func _add_scatter_mesh(root: Node3D, mesh: Mesh, spots: Array, colors: Array) -> void:
	if spots.is_empty() or mesh == null:
		return
	var multi := MultiMesh.new()
	multi.transform_format = MultiMesh.TRANSFORM_3D
	multi.use_colors = colors.size() == spots.size()
	multi.mesh = mesh
	multi.instance_count = spots.size()
	for i in spots.size():
		multi.set_instance_transform(i, spots[i])
		if multi.use_colors:
			multi.set_instance_color(i, colors[i])
	var inst := MultiMeshInstance3D.new()
	inst.multimesh = multi
	_bind_multimesh_material(inst, mesh)
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(inst)


func _add_model_scatter(root: Node3D, model_name: String, spots: Array) -> void:
	if spots.is_empty():
		return
	var path := _model_path(model_name)
	if path == "":
		return
	var parts := _mesh_parts(path)
	for part in parts:
		var mesh: Mesh = part["mesh"]
		if mesh == null:
			continue
		var local: Transform3D = part["xform"]
		var placed: Array[Transform3D] = []
		for spot in spots:
			var scaled := Transform3D(Basis.from_scale(Vector3.ONE * METRE), Vector3.ZERO)
			placed.append(spot * scaled * local)
		_add_scatter_mesh(root, mesh, placed, [])
		if _art == "mill" and model_name.contains("rock"):
			var inst := root.get_child(root.get_child_count() - 1)
			if inst is MultiMeshInstance3D:
				var rock := inst as MultiMeshInstance3D
				_darken_mill_rock_mesh(rock.multimesh.mesh)
				_bind_multimesh_material(rock, rock.multimesh.mesh)


func _grass_clump_mesh(kind: int, yard: bool = false) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color.WHITE
	mat.vertex_color_use_as_albedo = true
	mat.roughness = 0.94
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	st.set_material(mat)
	var blades := 9 if kind == 0 else (11 if kind == 1 else 14)
	for i in blades:
		var hx := _road_hash(float(kind) * 3.1 + float(i), 1.7)
		var hz := _road_hash(float(i) * 2.4, float(kind) + 4.2)
		var outer := i >= int(blades * 0.45)
		var straw := hz > 0.82
		var yaw := float(i) / float(blades) * TAU + hx * 0.35
		var length := (7.4 + hx * 2.2) if not outer else (11.5 + hz * 4.2)
		if kind == 2:
			length *= 1.16
		var width := ((0.95 + hx * 0.28) if not outer else (1.2 + hz * 0.35)) * 0.35
		var droop := (4.2 + hx * 1.8) if not outer else (7.4 + hz * 2.8)
		var twist := (hx - 0.5) * 0.7
		_add_grass_blade(st, yaw, length, width, droop, twist, straw, yard)
	return st.commit()


func _add_grass_blade(st: SurfaceTool, yaw: float, length: float, width: float, droop: float, twist: float, straw: bool, yard: bool = false) -> void:
	var rings: Array = []
	for step in 5:
		var t := float(step) / 4.0
		var bend_yaw := yaw + twist * t
		var c := cos(bend_yaw)
		var s := sin(bend_yaw)
		var outward := droop * t * t
		var rise := length * (t - 0.32 * t * t * t)
		var half := width * (1.0 - t * 0.92)
		var mid := Vector3(c * outward, rise, s * outward)
		var side := Vector3(-s * half, 0.0, c * half)
		var shade := _grass_blade_color(t, straw, yard)
		var normal := Vector3(s * 0.35, 0.9, -c * 0.35).normalized()
		rings.append([mid - side, mid + side, shade, normal])
	for step in 4:
		var a: Array = rings[step]
		var b: Array = rings[step + 1]
		_grass_tri(st, a[0], a[2], a[3], a[1], a[2], a[3], b[1], b[2], b[3])
		_grass_tri(st, a[0], a[2], a[3], b[1], b[2], b[3], b[0], b[2], b[3])


func _grass_blade_color(t: float, straw: bool, yard: bool = false) -> Color:
	var root := Color(0.10, 0.12, 0.06) if yard else Color(0.07, 0.08, 0.04)
	var mid := (Color(0.36, 0.42, 0.20) if not straw else Color(0.40, 0.34, 0.16)) if yard else (Color(0.2, 0.24, 0.11) if not straw else Color(0.26, 0.2, 0.1))
	var tip := (Color(0.52, 0.56, 0.28) if not straw else Color(0.58, 0.48, 0.24)) if yard else (Color(0.32, 0.34, 0.16) if not straw else Color(0.42, 0.33, 0.16))
	if t < 0.45:
		return root.lerp(mid, t / 0.45)
	return mid.lerp(tip, (t - 0.45) / 0.55)


func _grass_tri(st: SurfaceTool, a: Vector3, ca: Color, na: Vector3, b: Vector3, cb: Color, nb: Vector3, c: Vector3, cc: Color, nc: Vector3) -> void:
	st.set_color(ca)
	st.set_normal(na)
	st.add_vertex(a)
	st.set_color(cb)
	st.set_normal(nb)
	st.add_vertex(b)
	st.set_color(cc)
	st.set_normal(nc)
	st.add_vertex(c)


func _yard_pebble_mesh() -> ArrayMesh:
	return _rock_mesh(Color(0.40, 0.37, 0.32), 1.4, 0.40, 1.1)


func _yard_stone_mesh() -> ArrayMesh:
	return _rock_mesh(Color(0.30, 0.32, 0.27), 1.9, 0.34, 1.45)


func _yard_stone_chip_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.36, 0.34, 0.30)
	mat.roughness = 0.96
	mat.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	st.set_material(mat)
	var pts := [
		Vector3(-1.3, 0.02, -0.5),
		Vector3(0.2, 0.05, -1.1),
		Vector3(1.4, 0.02, -0.2),
		Vector3(0.7, 0.04, 1.0),
		Vector3(-1.0, 0.03, 0.8),
	]
	for i in range(1, pts.size() - 1):
		st.add_vertex(pts[0])
		st.add_vertex(pts[i])
		st.add_vertex(pts[i + 1])
	st.generate_normals()
	return st.commit()


func _yard_branch_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.34, 0.25, 0.15)
	mat.roughness = 0.9
	st.set_material(mat)
	_yard_branch_stick(st, Vector3(0.0, 0.0, -3.4), Vector3(0.2, 0.05, 3.6), 0.18)
	_yard_branch_stick(st, Vector3(0.1, 0.02, 0.2), Vector3(2.2, 0.08, 1.6), 0.10)
	st.generate_normals()
	return st.commit()


func _yard_branch_stick(st: SurfaceTool, a: Vector3, b: Vector3, radius: float) -> void:
	var dir := (b - a).normalized()
	var side := dir.cross(Vector3.UP)
	if side.length() < 0.01:
		side = dir.cross(Vector3.RIGHT)
	side = side.normalized() * radius
	var up := dir.cross(side).normalized() * radius
	for s in 5:
		var a0 := TAU * float(s) / 5.0
		var a1 := TAU * float(s + 1) / 5.0
		var o0 := side * cos(a0) + up * sin(a0)
		var o1 := side * cos(a1) + up * sin(a1)
		st.add_vertex(a + o0)
		st.add_vertex(a + o1)
		st.add_vertex(b + o1 * 0.45)
		st.add_vertex(a + o0)
		st.add_vertex(b + o1 * 0.45)
		st.add_vertex(b + o0 * 0.45)


func _pebble_mesh() -> ArrayMesh:
	return _rock_mesh(Color(0.34, 0.31, 0.27), 1.15, 0.55, 0.9)


func _fieldstone_mesh() -> ArrayMesh:
	return _rock_mesh(Color(0.3, 0.28, 0.24), 1.8, 0.38, 1.35)


func _rock_mesh(color: Color, rx: float, ry: float, rz: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.roughness = 0.94
	st.set_material(mat)
	var rings := 4
	var segs := 6
	for i in rings:
		var v0 := float(i) / float(rings)
		var v1 := float(i + 1) / float(rings)
		for s in segs:
			var a0 := TAU * float(s) / float(segs)
			var a1 := TAU * float(s + 1) / float(segs)
			var p00 := Vector3(cos(a0) * sin(v0 * PI) * rx, cos(v0 * PI) * ry, sin(a0) * sin(v0 * PI) * rz)
			var p10 := Vector3(cos(a1) * sin(v0 * PI) * rx, cos(v0 * PI) * ry, sin(a1) * sin(v0 * PI) * rz)
			var p01 := Vector3(cos(a0) * sin(v1 * PI) * rx, cos(v1 * PI) * ry, sin(a0) * sin(v1 * PI) * rz)
			var p11 := Vector3(cos(a1) * sin(v1 * PI) * rx, cos(v1 * PI) * ry, sin(a1) * sin(v1 * PI) * rz)
			st.add_vertex(p00)
			st.add_vertex(p10)
			st.add_vertex(p11)
			st.add_vertex(p00)
			st.add_vertex(p11)
			st.add_vertex(p01)
	st.generate_normals()
	return st.commit()


func _mill_twig_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.16, 0.11, 0.07)
	mat.roughness = 0.94
	st.set_material(mat)
	for s in 5:
		var a0 := TAU * float(s) / 5.0
		var a1 := TAU * float(s + 1) / 5.0
		var r := 0.12
		st.add_vertex(Vector3(cos(a0) * r, sin(a0) * r, -2.2))
		st.add_vertex(Vector3(cos(a1) * r, sin(a1) * r, -2.2))
		st.add_vertex(Vector3(cos(a1) * r * 0.4, sin(a1) * r * 0.4, 2.4))
		st.add_vertex(Vector3(cos(a0) * r, sin(a0) * r, -2.2))
		st.add_vertex(Vector3(cos(a1) * r * 0.4, sin(a1) * r * 0.4, 2.4))
		st.add_vertex(Vector3(cos(a0) * r * 0.4, sin(a0) * r * 0.4, 2.4))
	st.generate_normals()
	return st.commit()


func _yard_twig_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.36, 0.27, 0.16)
	mat.roughness = 0.9
	st.set_material(mat)
	for s in 5:
		var a0 := TAU * float(s) / 5.0
		var a1 := TAU * float(s + 1) / 5.0
		var r := 0.18
		st.add_vertex(Vector3(cos(a0) * r, sin(a0) * r, -2.8))
		st.add_vertex(Vector3(cos(a1) * r, sin(a1) * r, -2.8))
		st.add_vertex(Vector3(cos(a1) * r * 0.35, sin(a1) * r * 0.35, 3.0))
		st.add_vertex(Vector3(cos(a0) * r, sin(a0) * r, -2.8))
		st.add_vertex(Vector3(cos(a1) * r * 0.35, sin(a1) * r * 0.35, 3.0))
		st.add_vertex(Vector3(cos(a0) * r * 0.35, sin(a0) * r * 0.35, 3.0))
	st.generate_normals()
	return st.commit()


func _twig_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.24, 0.17, 0.1)
	mat.roughness = 0.9
	st.set_material(mat)
	for s in 5:
		var a0 := TAU * float(s) / 5.0
		var a1 := TAU * float(s + 1) / 5.0
		var r := 0.16
		st.add_vertex(Vector3(cos(a0) * r, sin(a0) * r, -2.6))
		st.add_vertex(Vector3(cos(a1) * r, sin(a1) * r, -2.6))
		st.add_vertex(Vector3(cos(a1) * r * 0.35, sin(a1) * r * 0.35, 2.8))
		st.add_vertex(Vector3(cos(a0) * r, sin(a0) * r, -2.6))
		st.add_vertex(Vector3(cos(a1) * r * 0.35, sin(a1) * r * 0.35, 2.8))
		st.add_vertex(Vector3(cos(a0) * r * 0.35, sin(a0) * r * 0.35, 2.8))
	st.generate_normals()
	return st.commit()


func _bark_chip_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.2, 0.14, 0.09)
	mat.roughness = 0.92
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	st.set_material(mat)
	st.add_vertex(Vector3(-1.1, 0.0, -0.4))
	st.add_vertex(Vector3(0.8, 0.05, -0.7))
	st.add_vertex(Vector3(1.2, 0.0, 0.5))
	st.add_vertex(Vector3(-1.1, 0.0, -0.4))
	st.add_vertex(Vector3(1.2, 0.0, 0.5))
	st.add_vertex(Vector3(-0.6, 0.04, 0.8))
	st.generate_normals()
	return st.commit()


func _leaf_cluster_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.4, 0.26, 0.12)
	mat.roughness = 0.9
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	st.set_material(mat)
	for i in 4:
		var yaw := float(i) * 1.4
		var c := cos(yaw)
		var s := sin(yaw)
		var ox := c * 0.8
		var oz := s * 0.8
		st.add_vertex(Vector3(ox, 0.02, oz))
		st.add_vertex(Vector3(ox + c * 1.3 - s * 0.35, 0.06, oz + s * 1.3 + c * 0.35))
		st.add_vertex(Vector3(ox + c * 1.3 + s * 0.35, 0.04, oz + s * 1.3 - c * 0.35))
	st.generate_normals()
	return st.commit()


func _moss_patch_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.12, 0.16, 0.08)
	mat.roughness = 0.96
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	st.set_material(mat)
	for i in 6:
		var a0 := TAU * float(i) / 6.0
		var a1 := TAU * float(i + 1) / 6.0
		st.add_vertex(Vector3.ZERO)
		st.add_vertex(Vector3(cos(a0) * 1.6, 0.08, sin(a0) * 1.3))
		st.add_vertex(Vector3(cos(a1) * 1.6, 0.08, sin(a1) * 1.3))
	st.generate_normals()
	return st.commit()


func _road_water(map: Dictionary) -> MeshInstance3D:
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
			if not _road_channel(map, col, row):
				continue
			var x0 := col * ts
			var z0 := row * ts
			_quad(st, x0 - 2.0, z0 - 2.0, x0 + ts + 2.0, z0 + ts + 2.0, -1.55 * METRE, Color(0.05, 0.08, 0.09))
	var inst := MeshInstance3D.new()
	inst.name = "River"
	inst.mesh = st.commit()
	var shader := load("res://shaders/road_water.gdshader")
	if shader is Shader:
		var water_mat := ShaderMaterial.new()
		water_mat.shader = shader
		var nrm := _load_tex("res://assets/textures/road_water_normal.jpg")
		if nrm:
			water_mat.set_shader_parameter("water_n", nrm)
		inst.material_override = water_mat
	else:
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(0.04, 0.07, 0.08, 0.88)
		mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		mat.roughness = 0.06
		inst.material_override = mat
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return inst


func _autoload_game_data() -> Node:
	var tree := Engine.get_main_loop() as SceneTree
	if tree == null or tree.root == null:
		return null
	return tree.root.get_node_or_null("GameData")


func _tile_tint(tile: int) -> Color:
	var data := _autoload_game_data()
	if data and data.has_method("tile_tint"):
		return data.tile_tint(tile)
	match tile:
		GrimSim.T_GRASS:
			return Color("#3d4a32")
		GrimSim.T_PATH:
			return Color("#6a5340")
		GrimSim.T_STONE:
			return Color("#7a7368")
		GrimSim.T_WALL, GrimSim.T_WELL:
			return Color("#3a3530")
		GrimSim.T_WATER:
			return Color("#1c3a44")
		GrimSim.T_TREE:
			return Color("#2a3324")
		GrimSim.T_GRAVE:
			return Color("#4a463c")
		GrimSim.T_CRYPT:
			return Color("#3a4048")
		GrimSim.T_BRIDGE:
			return Color("#c4a15a")
		_:
			return Color("#333028")


func _ground_texture(tile: int, art: String) -> String:
	var data := _autoload_game_data()
	if data and data.has_method("ground_texture"):
		return str(data.ground_texture(tile, art))
	var file := "grass.png"
	if tile == GrimSim.T_STONE:
		file = "cobble.png"
	elif tile == GrimSim.T_PATH or tile == GrimSim.T_BRIDGE:
		file = "dirt.png"
	var path := "res://assets/textures/" + file
	if ResourceLoader.exists(path) or FileAccess.file_exists(path):
		return path
	return ""


func _load_tex(path: String) -> Texture2D:
	if path == "":
		return null
	if ResourceLoader.exists(path):
		var loaded = load(path)
		if loaded is Texture2D:
			return loaded
	if FileAccess.file_exists(path):
		var image := Image.new()
		if image.load(path) == OK:
			return ImageTexture.create_from_image(image)
	return null


func _yard_corner_tint(tiles: Array, cols: int, rows: int, col: int, row: int) -> Color:
	var acc := Color(0, 0, 0, 1)
	var n := 0
	for dz in [-1, 0]:
		for dx in [-1, 0]:
			var c: int = col + dx
			var r: int = row + dz
			if c < 0 or r < 0 or c >= cols or r >= rows:
				continue
			var tile := int(tiles[r * cols + c])
			acc += _tile_tint(tile)
			n += 1
	if n == 0:
		return _tile_tint(GrimSim.T_GRASS)
	return acc / float(n)


func _road_tile_tint(tile: int) -> Color:
	match tile:
		GrimSim.T_PATH:
			return Color("#d16b33")
		GrimSim.T_BRIDGE:
			return Color("#73766f")
		GrimSim.T_WATER:
			return Color("#143044")
		GrimSim.T_WALL, GrimSim.T_WELL:
			return Color("#2f4a28")
		_:
			return Color("#2f4a28")


func _road_corner_tint(tiles: Array, cols: int, rows: int, col: int, row: int) -> Color:
	var acc := Color(0, 0, 0, 1)
	var n := 0
	for dz in [-1, 0]:
		for dx in [-1, 0]:
			var c: int = col + dx
			var r: int = row + dz
			if c < 0 or r < 0 or c >= cols or r >= rows:
				continue
			acc += _road_tile_tint(int(tiles[r * cols + c]))
			n += 1
	if n == 0:
		return _road_tile_tint(GrimSim.T_GRASS)
	return acc / float(n)


func _quad_road(st: SurfaceTool, tiles: Array, cols: int, rows: int, col: int, row: int, x0: float, z0: float, x1: float, z1: float, y: float) -> void:
	var c00 := _road_corner_tint(tiles, cols, rows, col, row)
	var c10 := _road_corner_tint(tiles, cols, rows, col + 1, row)
	var c11 := _road_corner_tint(tiles, cols, rows, col + 1, row + 1)
	var c01 := _road_corner_tint(tiles, cols, rows, col, row + 1)
	st.set_color(c00)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z0))
	st.add_vertex(Vector3(x0, y, z0))
	st.set_color(c10)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z0))
	st.add_vertex(Vector3(x1, y, z0))
	st.set_color(c11)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z1))
	st.add_vertex(Vector3(x1, y, z1))
	st.set_color(c00)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z0))
	st.add_vertex(Vector3(x0, y, z0))
	st.set_color(c11)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z1))
	st.add_vertex(Vector3(x1, y, z1))
	st.set_color(c01)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z1))
	st.add_vertex(Vector3(x0, y, z1))


func _quad_yard(st: SurfaceTool, tiles: Array, cols: int, rows: int, col: int, row: int, x0: float, z0: float, x1: float, z1: float, y: float) -> void:
	var c00 := _yard_corner_tint(tiles, cols, rows, col, row)
	var c10 := _yard_corner_tint(tiles, cols, rows, col + 1, row)
	var c11 := _yard_corner_tint(tiles, cols, rows, col + 1, row + 1)
	var c01 := _yard_corner_tint(tiles, cols, rows, col, row + 1)
	st.set_color(c00)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z0))
	st.add_vertex(Vector3(x0, y, z0))
	st.set_color(c10)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z0))
	st.add_vertex(Vector3(x1, y, z0))
	st.set_color(c11)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z1))
	st.add_vertex(Vector3(x1, y, z1))
	st.set_color(c00)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z0))
	st.add_vertex(Vector3(x0, y, z0))
	st.set_color(c11)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x1, z1))
	st.add_vertex(Vector3(x1, y, z1))
	st.set_color(c01)
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(x0, z1))
	st.add_vertex(Vector3(x0, y, z1))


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
		prop = _drawn_prop(prop)
		var model_name := str(prop.get("model", ""))
		if _art == "kit" and model_name == "grass_tufts":
			continue
		if _art == "graveyard" and (model_name == "yard_bush_a" or model_name == "yard_bush_b" or model_name == "yard_grass"):
			continue
		if _art == "barrow" and (model_name == "bush_a" or model_name == "bush_b" or model_name == "grass_tufts"):
			continue
		if model_name == "":
			singles.append(prop)
			continue
		if _art == "graveyard" and _is_south_yard_gate(prop):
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


func _drawn_prop(prop: Dictionary) -> Dictionary:
	if _art == "kit":
		var drawn := prop.duplicate()
		drawn["model"] = _town_mesh(str(prop.get("model", "")), prop)
		return drawn
	if _art == "barrow":
		var drawn := prop.duplicate()
		var source := str(prop.get("model", ""))
		drawn["model"] = _barrow_mesh(source, prop)
		drawn["scale"] = _barrow_draw_scale(source, float(prop.get("scale", 1.0)))
		return drawn
	if _art == "mill":
		var drawn := prop.duplicate()
		drawn["model"] = _mill_mesh(str(prop.get("model", "")), prop)
		return drawn
	return prop


func _barrow_draw_scale(model_name: String, scale: float) -> float:
	if model_name == "cliff_a" or model_name == "cliff_b" or model_name == "cliff_end":
		return scale * 2.35
	if model_name == "outcrop":
		return scale * 1.55
	if model_name == "tree_dead" or model_name == "tree_pine":
		return scale * 1.12
	return scale


func _barrow_mesh(model_name: String, prop: Dictionary = {}) -> String:
	var hx := int(round(float(prop.get("x", 0.0))))
	var hy := int(round(float(prop.get("y", 0.0))))
	if model_name == "tree_dead" and ((hx + hy) & 1) == 1:
		return "road_dead"
	if model_name == "rock_b" and ((int(round(float(prop.get("x", 0.0)) * 0.1)) + int(round(float(prop.get("y", 0.0)) * 0.1))) & 1) == 1:
		return "road_rock_b"
	if model_name == "rock_c" and ((int(round(float(prop.get("x", 0.0)) * 0.07)) + int(round(float(prop.get("y", 0.0)) * 0.13))) & 1) == 1:
		return "yard_rock_c"
	match model_name:
		"tree_pine":
			return "road_dead_b"
		"tree_dead":
			return "yard_dead"
		"rock_a":
			return "road_rock_a"
		"rock_b":
			return "yard_rock_b"
		"rock_c":
			return "road_rock_c"
		"outcrop":
			return "yard_rock_a"
		"cliff_a":
			return "road_rock_a"
		"cliff_b":
			return "yard_rock_a"
		"cliff_end":
			return "road_rock_b"
		"torch_post":
			return "yard_brazier"
		"lantern_post":
			return "yard_lantern"
		_:
			return model_name


func _mill_mesh(model_name: String, prop: Dictionary = {}) -> String:
	var hx := int(round(float(prop.get("x", 0.0))))
	var hy := int(round(float(prop.get("y", 0.0))))
	if model_name == "tree_dead" and ((hx + hy) & 1) == 1:
		return "mill_dead_b"
	if model_name == "rock_b" and ((int(round(float(prop.get("x", 0.0)) * 0.1)) + int(round(float(prop.get("y", 0.0)) * 0.1))) & 1) == 1:
		return "road_rock_b"
	if model_name == "rock_c" and ((int(round(float(prop.get("x", 0.0)) * 0.07)) + int(round(float(prop.get("y", 0.0)) * 0.13))) & 1) == 1:
		return "yard_rock_c"
	match model_name:
		"tree_pine":
			return "mill_dead_b"
		"tree_dead":
			return "mill_dead"
		"rock_a":
			return "road_rock_a"
		"rock_b":
			return "yard_rock_b"
		"rock_c":
			return "road_rock_c"
		"barrel":
			return "road_barrel"
		"crate":
			return "road_crate"
		"torch_post":
			return "yard_brazier"
		"lantern_post":
			return "yard_lantern"
		_:
			return model_name


func _town_mesh(model_name: String, prop: Dictionary) -> String:
	if model_name == "market_stall" and ((int(round(float(prop.get("x", 0.0)))) + int(round(float(prop.get("y", 0.0))))) & 1) == 1:
		return "market_stall_b"
	match model_name:
		"lantern_post":
			return "town_brazier"
		"torch_post":
			return "town_torch"
		"barrel":
			return "town_barrel"
		"crate", "chest":
			return "town_crate"
		"signpost":
			return "town_notice"
		"banner":
			return "town_banner"
		"rock_a":
			return "road_rock_a"
		"rock_c":
			return "road_rock_c"
		"tree_oak":
			return "road_beech"
		"tree_pine":
			return "road_alder"
		"bush_a":
			return "road_bush_a"
		"bush_b":
			return "road_bush_b"
		_:
			return model_name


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
	if _art == "road":
		# North Road batches each mesh across the zone so fern, rock, and tree
		# buckets stay few instead of splitting into hundreds of chunk nodes.
		chunks["zone"] = list
	else:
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
			_bind_multimesh_material(inst, mesh)
			if _art == "crypt" and (model_name.begins_with("crypt_face") or model_name.begins_with("crypt_cap") or model_name == "crypt_corner"):
				inst.material_override = _crypt_wall_material(model_name.contains("moss"), model_name.begins_with("crypt_cap"))
			if _art == "mill" and (model_name.begins_with("mill_face") or model_name.begins_with("mill_cap") or model_name == "mill_corner"):
				_darken_mill_wall_mesh(mesh)
			if _art == "crypt" and model_name == "iron_grate":
				inst.material_override = _crypt_grate_material()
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
	var py := float(prop.get("lift", 0.0))
	if _art == "road" and not _road_map.is_empty():
		py += _road_prop_ground(prop)
	node.position = Vector3(float(prop.get("x", 0.0)), py, float(prop.get("y", 0.0)))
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
	var y := float(prop.get("lift", 0.0))
	if _art == "road" and not _road_map.is_empty():
		y += _road_prop_ground(prop)
	return Transform3D(basis, Vector3(float(prop.get("x", 0.0)), y, float(prop.get("y", 0.0))))


func _chunk_key(x: float, z: float) -> String:
	return "%d:%d" % [int(floor(x / CHUNK)), int(floor(z / CHUNK))]


func _mesh_parts(path: String) -> Array:
	if _mesh_cache.has(path):
		return _mesh_cache[path]
	var parts: Array = []
	var node := _models.instantiate(path)
	if node:
		_collect_mesh_parts(node, Transform3D.IDENTITY, parts)
		GrimModels.release_visual(node)
	if ((_art == "road" or _art == "kit" or _art == "barrow" or _art == "mill") and (path.contains("road_dead") or path.contains("road_snag") or path.contains("road_alder") or path.contains("road_beech"))) or ((_art == "graveyard" or _art == "barrow" or _art == "mill") and path.contains("yard_dead")) or (_art == "mill" and path.contains("mill_dead")):
		for part in parts:
			_tint_bark_mesh(part["mesh"])
	if ((_art == "road" or _art == "kit" or _art == "barrow" or _art == "mill") and (path.contains("road_rock_") or path.contains("road_lantern"))) or ((_art == "graveyard" or _art == "barrow" or _art == "mill") and (path.contains("yard_rock_") or path.contains("yard_lantern"))):
		for part in parts:
			_matte_road_mesh(part["mesh"], path.contains("lantern"))
			if _art == "barrow" and not path.contains("lantern"):
				_darken_barrow_rock(part["mesh"])
	if _art == "road" and path.contains("bridge_stone"):
		for part in parts:
			_darken_bridge_mesh(part["mesh"])
	if path.contains("fern"):
		for part in parts:
			_cutout_foliage_mesh(part["mesh"])
	if path.contains("burial_mound"):
		for part in parts:
			_unshade_barrow_void(part["mesh"])
	_mesh_cache[path] = parts
	return parts


func _bake_mesh(mesh_node: MeshInstance3D) -> Mesh:
	if mesh_node == null or mesh_node.mesh == null:
		return null
	var baked := mesh_node.mesh.duplicate() as Mesh
	if baked == null:
		baked = mesh_node.mesh
	for i in baked.get_surface_count():
		var mat := mesh_node.get_active_material(i)
		if mat == null:
			mat = GrimModels.fallback_material()
		baked.surface_set_material(i, mat)
	return baked


func _bind_multimesh_material(inst: MultiMeshInstance3D, mesh: Mesh) -> void:
	if inst == null or mesh == null:
		return
	for i in mesh.get_surface_count():
		if mesh.surface_get_material(i) == null:
			mesh.surface_set_material(i, GrimModels.fallback_material())
	if mesh.get_surface_count() == 1:
		var only := mesh.surface_get_material(0)
		if only == null:
			only = GrimModels.fallback_material()
			mesh.surface_set_material(0, only)
		inst.material_override = only


func _darken_lantern(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh:
			for i in mesh_node.mesh.get_surface_count():
				var mat := mesh_node.get_active_material(i)
				if mat is BaseMaterial3D:
					var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
					var mat_name := str(copy.resource_name).to_lower()
					if mat_name.contains("glass") or mat_name.contains("ember"):
						continue
					copy.albedo_color = Color("#26282b")
					copy.metallic = 0.55
					copy.roughness = 0.5
					mesh_node.set_surface_override_material(i, copy)
	for child in node.get_children():
		_darken_lantern(child)


func _cutout_foliage_mesh(mesh: Mesh) -> void:
	if mesh == null:
		return
	for i in mesh.get_surface_count():
		var mat := mesh.surface_get_material(i)
		if mat is BaseMaterial3D:
			var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
			copy.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
			copy.alpha_scissor_threshold = 0.45
			copy.cull_mode = BaseMaterial3D.CULL_DISABLED
			copy.albedo_color = Color(0.16, 0.20, 0.12)
			mesh.surface_set_material(i, copy)


func _darken_bridge_mesh(mesh: Mesh) -> void:
	if mesh == null:
		return
	for i in mesh.get_surface_count():
		var mat := mesh.surface_get_material(i)
		if mat is BaseMaterial3D:
			var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
			copy.albedo_color = Color(0.42, 0.40, 0.36)
			copy.roughness = 0.86
			copy.metallic = 0.0
			mesh.surface_set_material(i, copy)


func _matte_road_mesh(mesh: Mesh, lantern: bool) -> void:
	if mesh == null:
		return
	for i in mesh.get_surface_count():
		var mat := mesh.surface_get_material(i)
		if mat is BaseMaterial3D:
			var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
			if lantern:
				copy.albedo_color = Color("#26282b")
				copy.metallic = 0.7
				copy.roughness = 0.45
			else:
				copy.metallic = 0.0
				copy.roughness = 0.88
			mesh.surface_set_material(i, copy)


func _tint_bark_mesh(mesh: Mesh) -> void:
	if mesh == null:
		return
	for i in mesh.get_surface_count():
		var mat := mesh.surface_get_material(i)
		if mat is BaseMaterial3D:
			var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
			var mat_name := str(copy.resource_name).to_lower()
			if mat_name.contains("leaf") or mat_name.contains("card"):
				continue
			if copy.transparency != BaseMaterial3D.TRANSPARENCY_DISABLED:
				continue
			copy.albedo_color = Color(0.62, 0.56, 0.48) if _art == "barrow" else Color(0.36, 0.30, 0.24)
			mesh.surface_set_material(i, copy)


func _darken_mill_rock_mesh(mesh: Mesh) -> void:
	if mesh == null:
		return
	for i in mesh.get_surface_count():
		var mat := mesh.surface_get_material(i)
		if mat is BaseMaterial3D:
			var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
			copy.albedo_color = Color(0.36, 0.38, 0.32)
			copy.roughness = 0.94
			mesh.surface_set_material(i, copy)


func _darken_mill_rock_node(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh:
			_darken_mill_rock_mesh(mesh_node.mesh)
			for i in mesh_node.mesh.get_surface_count():
				mesh_node.set_surface_override_material(i, mesh_node.mesh.surface_get_material(i))
	for child in node.get_children():
		_darken_mill_rock_node(child)


func _darken_barrow_rock_node(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh:
			for i in mesh_node.mesh.get_surface_count():
				var mat := mesh_node.get_active_material(i)
				if mat is BaseMaterial3D:
					var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
					copy.albedo_color = Color(0.40, 0.44, 0.36)
					copy.roughness = 0.92
					copy.metallic = 0.0
					mesh_node.set_surface_override_material(i, copy)
	for child in node.get_children():
		_darken_barrow_rock_node(child)


func _unshade_barrow_void(mesh: Mesh) -> void:
	if mesh == null:
		return
	for i in mesh.get_surface_count():
		var mat := mesh.surface_get_material(i)
		if mat == null or not str(mat.resource_name).contains("barrow_dark"):
			continue
		var dark := StandardMaterial3D.new()
		dark.resource_name = "barrow_dark"
		dark.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		dark.albedo_color = Color("#030304")
		dark.roughness = 1.0
		dark.metallic = 0.0
		dark.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
		mesh.surface_set_material(i, dark)


func _darken_barrow_rock(mesh: Mesh) -> void:
	if mesh == null:
		return
	for i in mesh.get_surface_count():
		var mat := mesh.surface_get_material(i)
		if mat is BaseMaterial3D:
			var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
			copy.albedo_color = Color(0.40, 0.44, 0.36)
			copy.roughness = 0.92
			copy.metallic = 0.0
			mesh.surface_set_material(i, copy)


func _collect_mesh_parts(node: Node, xform: Transform3D, parts: Array) -> void:
	var here := xform
	if node is Node3D:
		here = xform * (node as Node3D).transform
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh != null and mesh_node.visible:
			_opaque_mesh(mesh_node)
			parts.append({"mesh": _bake_mesh(mesh_node), "xform": here})
	for child in node.get_children():
		_collect_mesh_parts(child, here, parts)


func _is_small(model_name: String) -> bool:
	return model_name.begins_with("rock_") or model_name.begins_with("yard_rock_") or model_name.begins_with("bush_") or model_name.begins_with("yard_bush_") or model_name.begins_with("road_bush_") or model_name == "grass_tufts" or model_name == "yard_grass" or model_name == "yard_fern" or model_name == "yard_moss" or model_name == "yard_rubble" or model_name == "road_grass" or model_name == "road_fern" or model_name == "road_fern_b" or model_name == "road_reed" or model_name == "crow" or model_name == "barrel" or model_name == "crate" or model_name == "road_barrel" or model_name == "road_crate" or model_name == "mill_sack"


func _casts_shadow(model_name: String) -> bool:
	if _is_small(model_name):
		return false
	if model_name.begins_with("grass") or model_name.begins_with("candle"):
		return false
	# Fire bowls sit inside their own point light. A cast shadow stamps a dark ring on the flagstones.
	if model_name == "town_brazier" or model_name == "town_torch" or model_name == "crypt_brazier" or model_name == "campfire" or model_name == "lantern_post" or model_name == "torch_post" or model_name == "yard_brazier" or model_name == "yard_lantern" or model_name == "road_brazier" or model_name == "road_lantern":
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
			_opaque_tree(node)
			if model_name.contains("fern") or model_name == "yard_moss":
				_cutout_foliage(node)
			if _art == "road" and model_name == "road_lantern":
				_darken_lantern(node)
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
	if _is_south_yard_gate(prop):
		node.set_meta("south_gate", true)
	return node


func _is_south_yard_gate(prop: Dictionary) -> bool:
	if str(prop.get("model", "")) != "yard_gate":
		return false
	var dest := str(prop.get("to", prop.get("name", "")))
	return dest == "north_road" or str(prop.get("edge", "")) == "south"


func _cutout_foliage(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh:
			_cutout_foliage_mesh(mesh_node.mesh)
			for i in mesh_node.mesh.get_surface_count():
				mesh_node.set_surface_override_material(i, mesh_node.mesh.surface_get_material(i))
	for child in node.get_children():
		_cutout_foliage(child)


func _opaque_tree(node: Node) -> void:
	if node is MeshInstance3D:
		_opaque_mesh(node as MeshInstance3D)
	for child in node.get_children():
		_opaque_tree(child)


func _opaque_mesh(mesh_node: MeshInstance3D) -> void:
	if mesh_node.mesh == null:
		return
	_models.ensure_mesh_materials(mesh_node)
	for i in mesh_node.mesh.get_surface_count():
		var mat := mesh_node.get_active_material(i)
		if mat == null:
			mat = GrimModels.fallback_material()
		if mat is BaseMaterial3D:
			var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
			var mat_name := str(copy.resource_name).to_lower()
			var cutout := (_art == "road" or _art == "graveyard" or _art == "kit" or _art == "barrow" or _art == "mill") and (mat_name.contains("fern") or mat_name.contains("leaf") or mat_name.contains("grass") or mat_name.contains("reed"))
			if cutout:
				copy.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
				copy.alpha_scissor_threshold = 0.45
				copy.cull_mode = BaseMaterial3D.CULL_DISABLED
				copy.albedo_color = Color(0.40, 0.48, 0.32)
			else:
				copy.transparency = BaseMaterial3D.TRANSPARENCY_DISABLED
				copy.albedo_color.a = 1.0
			if _art == "kit":
				copy.cull_mode = BaseMaterial3D.CULL_DISABLED
			if mat_name.contains("ember") or (copy.emission_enabled and copy.emission.r > 0.6):
				copy.emission_enabled = true
				copy.emission = Color("#ff6a18")
				copy.emission_energy_multiplier = 5.5
				copy.albedo_color = Color("#ff8a28")
			elif (_art == "road" or _art == "graveyard" or _art == "kit" or _art == "barrow" or _art == "mill") and (mat_name.contains("bark") or mat_name.contains("trunk") or mat_name.contains("dead_bark")):
				copy.albedo_color = Color(0.62, 0.56, 0.48) if _art == "barrow" else Color(0.40, 0.34, 0.28)
			elif (_art == "road" or _art == "graveyard" or _art == "barrow" or _art == "mill") and (mat_name.contains("lantern") or mat_name.contains("iron")):
				copy.albedo_color = Color("#26282b")
				copy.metallic = 0.7
				copy.roughness = 0.45
			elif _art == "mill" and (mat_name.contains("void") or mat_name.contains("dark")):
				copy.albedo_color = Color(0.02, 0.018, 0.016)
				copy.roughness = 1.0
				copy.metallic = 0.0
				copy.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
			elif _art == "graveyard" and (mat_name.contains("thorn") or mat_name.contains("dead_bush") or mat_name.contains("grass")):
				copy.albedo_color = Color(0.22, 0.28, 0.16)
				copy.roughness = 0.94
				copy.metallic = 0.0
				copy.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
			mesh_node.mesh.surface_set_material(i, copy)
		elif mat is Material:
			mesh_node.mesh.surface_set_material(i, mat)
		mesh_node.set_surface_override_material(i, null)


func _darken_mill_wall_mesh(mesh: Mesh) -> void:
	if mesh == null:
		return
	for i in mesh.get_surface_count():
		var mat := mesh.surface_get_material(i)
		if mat is BaseMaterial3D:
			var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
			copy.albedo_color = Color(0.46, 0.48, 0.42)
			copy.roughness = 0.92
			mesh.surface_set_material(i, copy)


func _darken_mill_wall_node(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh:
			_darken_mill_wall_mesh(mesh_node.mesh)
	for child in node.get_children():
		_darken_mill_wall_node(child)


func _crypt_wall_material(moss: bool, cap: bool = false) -> Material:
	var mat := StandardMaterial3D.new()
	var albedo := _load_tex("res://assets/textures/" + ("crypt_moss_albedo.jpg" if moss else "crypt_wall_albedo.jpg"))
	var nrm := _load_tex("res://assets/textures/" + ("crypt_moss_normal.jpg" if moss else "crypt_wall_normal.jpg"))
	var rough := _load_tex("res://assets/textures/" + ("crypt_moss_rough.png" if moss else "crypt_wall_rough.png"))
	var ao := _load_tex("res://assets/textures/" + ("crypt_moss_ao.png" if moss else "crypt_wall_ao.png"))
	if albedo:
		mat.albedo_texture = albedo
		mat.uv1_scale = Vector3(0.42, 0.42, 1.0)
		mat.texture_repeat = true
	mat.albedo_color = Color(0.2, 0.21, 0.22) if cap else Color(0.7, 0.74, 0.78)
	mat.roughness = 0.9
	mat.metallic = 0.0
	if nrm:
		mat.normal_enabled = true
		mat.normal_texture = nrm
		mat.normal_scale = 1.6
	if rough:
		mat.roughness_texture = rough
	if ao:
		mat.ao_enabled = true
		mat.ao_texture = ao
	return mat


func _crypt_grate_material() -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.16, 0.15, 0.14)
	mat.roughness = 0.72
	mat.metallic = 0.55
	return mat


func _paint_crypt_grate(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh:
			var mat := _crypt_grate_material()
			for i in mesh_node.mesh.get_surface_count():
				mesh_node.set_surface_override_material(i, mat)
	for child in node.get_children():
		_paint_crypt_grate(child)


func _paint_crypt_wall(node: Node, model_name: String) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh:
			var moss := model_name.contains("moss")
			var mat := _crypt_wall_material(moss, model_name.begins_with("crypt_cap"))
			for i in mesh_node.mesh.get_surface_count():
				mesh_node.set_surface_override_material(i, mat)
	for child in node.get_children():
		_paint_crypt_wall(child, model_name)


func _apply_prop_draw(root: Node, model_name: String) -> void:
	var shadows := _casts_shadow(model_name)
	var small := _is_small(model_name)
	_paint_draw(root, shadows, small)
	if ((_art == "road" or _art == "kit" or _art == "barrow" or _art == "mill") and (model_name.begins_with("road_dead") or model_name == "road_snag" or model_name == "road_alder" or model_name == "road_beech")) or ((_art == "graveyard" or _art == "barrow" or _art == "mill") and model_name.begins_with("yard_dead")) or (_art == "mill" and model_name.begins_with("mill_dead")):
		_darken_bark(root)
	if _art == "mill" and (model_name.begins_with("mill_face") or model_name.begins_with("mill_cap") or model_name == "mill_corner"):
		_darken_mill_wall_node(root)
	if _art == "barrow" and (model_name.begins_with("road_rock") or model_name.begins_with("yard_rock")):
		_darken_barrow_rock_node(root)
	if _art == "mill" and (model_name.begins_with("road_rock") or model_name.begins_with("yard_rock")):
		_darken_mill_rock_node(root)
	if _art == "crypt" and (model_name.begins_with("crypt_face") or model_name.begins_with("crypt_cap") or model_name == "crypt_corner"):
		_paint_crypt_wall(root, model_name)
	if _art == "crypt" and model_name == "iron_grate":
		_paint_crypt_grate(root)


func _darken_bark(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh:
			for i in mesh_node.mesh.get_surface_count():
				var mat := mesh_node.get_active_material(i)
				if mat is BaseMaterial3D:
					var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
					var mat_name := str(copy.resource_name).to_lower()
					if mat_name.contains("leaf") or mat_name.contains("card") or copy.transparency != BaseMaterial3D.TRANSPARENCY_DISABLED:
						continue
					copy.albedo_color = Color(0.62, 0.56, 0.48) if _art == "barrow" else Color(0.38, 0.32, 0.26)
					mesh_node.set_surface_override_material(i, copy)
	for child in node.get_children():
		_darken_bark(child)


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
	if _lights >= (40 if _art == "crypt" else (28 if _art == "road" or _art == "barrow" or _art == "mill" else 16)):
		return false
	var light := str(prop.get("light", ""))
	var kind := str(prop.get("kind", ""))
	var model_name := str(prop.get("model", ""))
	var warm := light == "torch" or light == "lantern" or kind == "fire" or kind == "torch" or kind == "brazier"
	if not warm and model_name != "crypt_brazier" and model_name != "crypt_sconce" and model_name != "campfire" and model_name != "town_brazier" and model_name != "town_torch" and model_name != "yard_brazier" and model_name != "yard_lantern" and model_name != "road_brazier" and model_name != "road_lantern":
		return false
	var town := _art == "kit"
	var yard := _art == "graveyard"
	var road := _art == "road"
	var barrow := _art == "barrow"
	var mill := _art == "mill"
	var crypt := _art == "crypt"
	var omni := OmniLight3D.new()
	omni.light_color = Color("#ff7820") if town or yard or road or barrow or mill or crypt else (Color("#ffc090") if light != "lantern" else Color("#ffd8a8"))
	# Grimhaven tiles are 32 world units. Town, graveyard, North Road, Barrow Downs, the mill, and crypt fires need a wide, hot pool
	# so the orange fire reads across several tiles against the cool rain ambient.
	omni.light_energy = 18.0 if town or yard or road or barrow or mill else (20.0 if crypt else 1.6)
	omni.omni_range = 280.0 if town or yard or road or barrow or mill or crypt else 96.0
	omni.omni_attenuation = 1.15 if town or yard or road or barrow or mill or crypt else 1.0
	omni.light_specular = 0.85 if town or yard or road or barrow or mill or crypt else 0.5
	omni.shadow_enabled = road
	var lantern := (yard or road or barrow or mill) and (light == "lantern" or model_name == "yard_lantern" or model_name == "road_lantern" or model_name == "lantern_post")
	# Lantern cage hangs off the curved arm. Braziers keep the coal bed.
	omni.position = Vector3(9.0 if lantern else 0.0, 40.0 if lantern else (28.0 if town or yard or road or barrow or mill or crypt else 16.0), 0)
	node.add_child(omni)
	if lantern:
		node.add_child(_lantern_glow())
	elif town or yard or road or barrow or mill or crypt:
		node.add_child(_flame_glow())
	_lights += 1
	return true


func _lantern_glow() -> Node3D:
	var root := Node3D.new()
	root.name = "LanternGlow"
	var cage := MeshInstance3D.new()
	var ball := SphereMesh.new()
	ball.radius = 1.3
	ball.height = 2.6
	cage.mesh = ball
	var glow := StandardMaterial3D.new()
	glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	glow.albedo_color = Color("#ffb45a")
	glow.emission_enabled = true
	glow.emission = Color("#ff8a28")
	glow.emission_energy_multiplier = 2.4
	cage.material_override = glow
	cage.position = Vector3(9.0, 40.0, 0)
	cage.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(cage)
	return root


func _flame_glow() -> Node3D:
	var root := Node3D.new()
	root.name = "FlameGlow"
	var coal := StandardMaterial3D.new()
	coal.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	coal.albedo_color = Color("#ff6a18")
	coal.emission_enabled = true
	coal.emission = Color("#ff4a10")
	coal.emission_energy_multiplier = 5.2
	for i in 5:
		var ember := MeshInstance3D.new()
		var ball := SphereMesh.new()
		ball.radius = 1.6
		ball.height = 2.2
		ember.mesh = ball
		ember.material_override = coal
		ember.position = Vector3(cos(i * 1.3) * 2.4, 24.5, sin(i * 1.3) * 2.4)
		ember.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(ember)
	var wisp_mat := StandardMaterial3D.new()
	wisp_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	wisp_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	wisp_mat.albedo_color = Color(1.0, 0.42, 0.12, 0.38)
	wisp_mat.emission_enabled = true
	wisp_mat.emission = Color("#ff6a18")
	wisp_mat.emission_energy_multiplier = 2.4
	wisp_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	for i in 3:
		for yaw in [0.0, 90.0]:
			var wisp := MeshInstance3D.new()
			var quad := QuadMesh.new()
			quad.size = Vector2(6.4 - i * 0.8, 14.0 - i * 1.8)
			wisp.mesh = quad
			wisp.material_override = wisp_mat
			wisp.position = Vector3((i - 1) * 1.1, 28.5 + i * 0.6, 0)
			wisp.rotation_degrees.y = yaw
			wisp.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			root.add_child(wisp)
	return root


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
	var data := _autoload_game_data()
	if data and data.font:
		label.font = data.font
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
