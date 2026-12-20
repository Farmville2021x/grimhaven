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
	if _art == "road":
		_build_road_heights(map)
	root.add_child(_terrain(map, _art))
	if _art == "road":
		root.add_child(_road_water(map))
		root.add_child(_road_scatter(map))
	root.add_child(_props(map))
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
				_box(st, x0, z0, x1, z1, 0.0, 10.0, GameData.tile_tint(tile))
				continue
			var tint := GameData.tile_tint(tile)
			if art == "kit" and (tile == GrimSim.T_WALL or tile == GrimSim.T_WELL):
				tint = GameData.tile_tint(GrimSim.T_STONE)
			if art == "graveyard":
				_quad_yard(st, tiles, cols, rows, col, row, x0, z0, x1, z1, y)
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
	elif art == "road":
		inst.material_override = _road_ground_material()
	else:
		var mat := StandardMaterial3D.new()
		mat.roughness = 0.92
		mat.metallic = 0.0
		mat.vertex_color_use_as_albedo = true
		var tex_path := GameData.ground_texture(GrimSim.T_GRASS, art)
		var tex := _load_tex(tex_path)
		if tex:
			mat.albedo_texture = tex
			mat.uv1_scale = Vector3(0.08, 0.08, 1)
		inst.material_override = mat
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	return inst


func _town_ground_material() -> Material:
	var shader := load("res://shaders/town_ground.gdshader")
	var albedo := _load_tex(GameData.ground_texture(GrimSim.T_STONE, "kit"))
	var nrm := _load_tex("res://assets/textures/town_cobble_normal.png")
	var rough := _load_tex("res://assets/textures/town_cobble_rough.png")
	if shader is Shader and albedo:
		var mat := ShaderMaterial.new()
		mat.shader = shader
		mat.set_shader_parameter("albedo_tex", albedo)
		if nrm:
			mat.set_shader_parameter("normal_tex", nrm)
		if rough:
			mat.set_shader_parameter("rough_tex", rough)
		mat.set_shader_parameter("normal_depth", 2.15)
		return mat
	var fallback := StandardMaterial3D.new()
	fallback.roughness = 0.62
	fallback.metallic = 0.0
	fallback.vertex_color_use_as_albedo = false
	fallback.albedo_color = Color.WHITE
	if albedo:
		fallback.albedo_texture = albedo
		fallback.uv1_scale = Vector3(1.0 / 92.0, 1.0 / 92.0, 1.0)
		fallback.texture_repeat = true
	if nrm:
		fallback.normal_enabled = true
		fallback.normal_texture = nrm
		fallback.normal_scale = 2.15
	if rough:
		fallback.roughness_texture = rough
	return fallback


func _graveyard_ground_material() -> Material:
	var shader := load("res://shaders/graveyard_ground.gdshader")
	var earth := _load_tex("res://assets/textures/yard_earth_albedo.jpg")
	var path := _load_tex("res://assets/textures/yard_path_albedo.jpg")
	var stone := _load_tex("res://assets/textures/yard_stone_albedo.jpg")
	var nrm := _load_tex("res://assets/textures/yard_earth_normal.png")
	var rough := _load_tex("res://assets/textures/yard_earth_rough.png")
	if shader is Shader and earth and path and stone:
		var mat := ShaderMaterial.new()
		mat.shader = shader
		mat.set_shader_parameter("earth_tex", earth)
		mat.set_shader_parameter("path_tex", path)
		mat.set_shader_parameter("stone_tex", stone)
		if nrm:
			mat.set_shader_parameter("earth_n", nrm)
		if rough:
			mat.set_shader_parameter("earth_r", rough)
		mat.set_shader_parameter("normal_depth", 2.15)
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


func _road_scatter(map: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = "RoadScatter"
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var ts := float(map.get("tileSize", GrimSim.TILE_SIZE))
	var grass: Array[Transform3D] = []
	var grass_colors: Array[Color] = []
	var weeds: Array[Transform3D] = []
	var weed_colors: Array[Color] = []
	var pebbles: Array[Transform3D] = []
	var twigs: Array[Transform3D] = []
	for row in range(1, rows - 1):
		for col in range(1, cols - 1):
			var tile := _road_tile(map, col, row)
			if tile == GrimSim.T_WATER or tile == GrimSim.T_BRIDGE:
				continue
			var verge := tile == GrimSim.T_PATH
			var count := 2 if verge else 11
			for n in count:
				var hx := _road_hash(col * 3.1 + n, row * 1.7)
				var hz := _road_hash(row * 2.3 + n * 1.4, col * 4.4)
				var lx := 0.08 + hx * 0.84
				var lz := 0.08 + hz * 0.84
				if verge and lx > 0.22 and lx < 0.78 and lz > 0.22 and lz < 0.78:
					continue
				var x := (col + lx) * ts
				var z := (row + lz) * ts
				var y := road_height_at(map, x, z)
				if y < -0.4:
					continue
				var yaw := hx * TAU
				var tall := 0.9 + hz * 0.85
				if verge:
					tall *= 0.38
				var tilt := (hx - 0.5) * 0.35
				var basis := Basis.from_euler(Vector3(tilt, yaw, tilt * 0.4)).scaled(Vector3(0.85 + hz * 0.3, tall, 0.85 + hx * 0.25))
				var xf := Transform3D(basis, Vector3(x, y, z))
				var shade := 0.82 + hx * 0.28
				if n % 3 == 0 and not verge:
					weeds.append(xf)
					weed_colors.append(Color(0.92 * shade, 0.88 * shade, 0.72 * shade))
				else:
					grass.append(xf)
					grass_colors.append(Color(0.86 * shade, 0.94 * shade, 0.70 * shade))
			if verge or _road_hash(col, row) > 0.62:
				var px := (col + 0.2 + _road_hash(col, row + 2.2) * 0.6) * ts
				var pz := (row + 0.2 + _road_hash(row, col + 1.4) * 0.6) * ts
				if verge:
					var edge := _road_hash(col + 0.4, row + 0.8)
					if edge > 0.5:
						px = (col + 0.08 + edge * 0.12) * ts
					else:
						px = (col + 0.80 + edge * 0.12) * ts
				var py := road_height_at(map, px, pz)
				if py >= -0.4:
					var ps := 1.15 + _road_hash(col + 8.0, row) * 0.8
					pebbles.append(Transform3D(Basis.from_euler(Vector3(0, edge_yaw(col, row), 0)).scaled(Vector3(ps, ps * 0.45, ps * 0.8)), Vector3(px, py, pz)))
			if not verge and _road_hash(col + 3.3, row + 1.1) > 0.78:
				var tx := (col + 0.3 + _road_hash(col, row) * 0.4) * ts
				var tz := (row + 0.3 + _road_hash(row, col) * 0.4) * ts
				var ty := road_height_at(map, tx, tz)
				if ty >= -0.4:
					twigs.append(Transform3D(Basis.from_euler(Vector3(1.35, _road_hash(col, row) * TAU, 0.2)).scaled(Vector3(0.7, 0.7, 1.1)), Vector3(tx, ty + 0.4, tz)))
	_add_scatter_mesh(root, _grass_blade_mesh(false), grass, grass_colors)
	_add_scatter_mesh(root, _grass_blade_mesh(true), weeds, weed_colors)
	_add_scatter_mesh(root, _pebble_mesh(), pebbles, [])
	_add_scatter_mesh(root, _twig_mesh(), twigs, [])
	return root


func edge_yaw(col: int, row: int) -> float:
	return _road_hash(col + 0.2, row + 0.6) * TAU


func _add_scatter_mesh(root: Node3D, mesh: ArrayMesh, spots: Array[Transform3D], colors: Array[Color]) -> void:
	if spots.is_empty():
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
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(inst)


func _grass_blade_mesh(weed: bool) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.22, 0.26, 0.12) if not weed else Color(0.24, 0.22, 0.12)
	mat.vertex_color_use_as_albedo = true
	mat.roughness = 0.9
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	st.set_material(mat)
	var blades := 6 if weed else 5
	for i in blades:
		var yaw := float(i) * 1.15
		var c: float = cos(yaw)
		var s: float = sin(yaw)
		var prev_l := Vector3.ZERO
		var prev_r := Vector3.ZERO
		for step in 5:
			var t := float(step) / 4.0
			var w := (1.25 if weed else 0.95) * (1.0 - t * 0.86)
			var bend := t * t * (3.6 if weed else 2.8)
			var h := t * (7.8 if weed else 6.6)
			var mid := Vector3(c * bend, h, s * bend)
			var left := mid + Vector3(-s * w, 0, c * w)
			var right := mid + Vector3(s * w, 0, -c * w)
			if step > 0:
				st.set_normal(Vector3(s, 0.25, -c))
				st.add_vertex(prev_l)
				st.add_vertex(prev_r)
				st.add_vertex(right)
				st.add_vertex(prev_l)
				st.add_vertex(right)
				st.add_vertex(left)
			prev_l = left
			prev_r = right
	return st.commit()


func _pebble_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.46, 0.42, 0.36)
	mat.roughness = 0.92
	st.set_material(mat)
	var rings := 4
	var segs := 6
	for i in rings:
		var v0 := float(i) / float(rings)
		var v1 := float(i + 1) / float(rings)
		for s in segs:
			var a0 := TAU * float(s) / float(segs)
			var a1 := TAU * float(s + 1) / float(segs)
			var p := func(v: float, a: float) -> Vector3:
				var rr := sin(v * PI) * 1.6
				return Vector3(cos(a) * rr, cos(v * PI) * 0.7, sin(a) * rr)
			var p00: Vector3 = p.call(v0, a0)
			var p10: Vector3 = p.call(v0, a1)
			var p01: Vector3 = p.call(v1, a0)
			var p11: Vector3 = p.call(v1, a1)
			st.add_vertex(p00)
			st.add_vertex(p10)
			st.add_vertex(p11)
			st.add_vertex(p00)
			st.add_vertex(p11)
			st.add_vertex(p01)
	st.generate_normals()
	return st.commit()


func _twig_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.28, 0.20, 0.12)
	mat.roughness = 0.88
	st.set_material(mat)
	for s in 5:
		var a0 := TAU * float(s) / 5.0
		var a1 := TAU * float(s + 1) / 5.0
		var r := 0.18
		var z0 := -2.4
		var z1 := 2.4
		var p00 := Vector3(cos(a0) * r, sin(a0) * r, z0)
		var p10 := Vector3(cos(a1) * r, sin(a1) * r, z0)
		var p01 := Vector3(cos(a0) * r * 0.4, sin(a0) * r * 0.4, z1)
		var p11 := Vector3(cos(a1) * r * 0.4, sin(a1) * r * 0.4, z1)
		st.add_vertex(p00)
		st.add_vertex(p10)
		st.add_vertex(p11)
		st.add_vertex(p00)
		st.add_vertex(p11)
		st.add_vertex(p01)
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
			acc += GameData.tile_tint(tile)
			n += 1
	if n == 0:
		return GameData.tile_tint(GrimSim.T_GRASS)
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


func _drawn_prop(prop: Dictionary) -> Dictionary:
	if _art != "kit":
		return prop
	var drawn := prop.duplicate()
	drawn["model"] = _town_mesh(str(prop.get("model", "")), prop)
	return drawn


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
			return "town_rock_a"
		"rock_c":
			return "town_rock_c"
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
		node.free()
	if _art == "road" and (path.contains("road_dead") or path.contains("road_snag") or path.contains("road_alder") or path.contains("road_beech")):
		for part in parts:
			_tint_bark_mesh(part["mesh"])
	if _art == "road" and (path.contains("road_rock_") or path.contains("road_lantern")):
		for part in parts:
			_matte_road_mesh(part["mesh"], path.contains("road_lantern"))
	if _art == "road" and path.contains("bridge_stone"):
		for part in parts:
			_darken_bridge_mesh(part["mesh"])
	_mesh_cache[path] = parts
	return parts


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
			copy.albedo_color = Color(0.36, 0.30, 0.24)
			mesh.surface_set_material(i, copy)


func _collect_mesh_parts(node: Node, xform: Transform3D, parts: Array) -> void:
	var here := xform
	if node is Node3D:
		here = xform * (node as Node3D).transform
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh != null and mesh_node.visible:
			_opaque_mesh(mesh_node)
			parts.append({"mesh": mesh_node.mesh, "xform": here})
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
	return node


func _opaque_tree(node: Node) -> void:
	if node is MeshInstance3D:
		_opaque_mesh(node as MeshInstance3D)
	for child in node.get_children():
		_opaque_tree(child)


func _opaque_mesh(mesh_node: MeshInstance3D) -> void:
	if mesh_node.mesh == null:
		return
	for i in mesh_node.mesh.get_surface_count():
		var mat := mesh_node.get_active_material(i)
		if mat is BaseMaterial3D:
			var copy := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
			var mat_name := str(copy.resource_name).to_lower()
			var cutout := _art == "road" and (mat_name.contains("fern") or mat_name.contains("leaf") or mat_name.contains("grass"))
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
			elif _art == "road" and (mat_name.contains("bark") or mat_name.contains("trunk") or mat_name.contains("dead_bark")):
				copy.albedo_color = Color(0.40, 0.34, 0.28)
			elif _art == "road" and (mat_name.contains("lantern") or mat_name.contains("iron")):
				copy.albedo_color = Color("#26282b")
				copy.metallic = 0.7
				copy.roughness = 0.45
			mesh_node.mesh.surface_set_material(i, copy)
			mesh_node.set_surface_override_material(i, copy)


func _apply_prop_draw(root: Node, model_name: String) -> void:
	var shadows := _casts_shadow(model_name)
	var small := _is_small(model_name)
	_paint_draw(root, shadows, small)
	if _art == "road" and (model_name.begins_with("road_dead") or model_name == "road_snag" or model_name == "road_alder" or model_name == "road_beech"):
		_darken_bark(root)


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
					copy.albedo_color = Color(0.38, 0.32, 0.26)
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
	if _lights >= (28 if _art == "road" else 16):
		return false
	var light := str(prop.get("light", ""))
	var kind := str(prop.get("kind", ""))
	var model_name := str(prop.get("model", ""))
	var warm := light == "torch" or light == "lantern" or kind == "fire" or kind == "torch" or kind == "brazier"
	if not warm and model_name != "crypt_brazier" and model_name != "campfire" and model_name != "town_brazier" and model_name != "town_torch" and model_name != "yard_brazier" and model_name != "yard_lantern" and model_name != "road_brazier" and model_name != "road_lantern":
		return false
	var town := _art == "kit"
	var yard := _art == "graveyard"
	var road := _art == "road"
	var omni := OmniLight3D.new()
	omni.light_color = Color("#ff7820") if town or yard or road else (Color("#ffc090") if light != "lantern" else Color("#ffd8a8"))
	# Grimhaven tiles are 32 world units. Town, graveyard, and North Road fires need a wide, hot pool
	# so the orange fire reads across several tiles against the cool rain ambient.
	omni.light_energy = 18.0 if town or yard or road else 1.6
	omni.omni_range = 280.0 if town or yard or road else 96.0
	omni.omni_attenuation = 1.15 if town or yard or road else 1.0
	omni.light_specular = 0.85 if town or yard or road else 0.5
	omni.shadow_enabled = road
	var lantern := (yard or road) and (light == "lantern" or model_name == "yard_lantern" or model_name == "road_lantern")
	# Lantern cage hangs off the curved arm. Braziers keep the coal bed.
	omni.position = Vector3(9.0 if lantern else 0.0, 40.0 if lantern else (28.0 if town or yard or road else 16.0), 0)
	node.add_child(omni)
	if lantern:
		node.add_child(_lantern_glow())
	elif town or yard or road:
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
