extends Node

# Builds Grimhaven Town from a dumped map and captures the gameplay camera.


func _ready() -> void:
	DisplayServer.window_set_size(Vector2i(1600, 900))
	var raw := FileAccess.get_file_as_string("/tmp/town-map.json")
	if raw == "":
		push_error("town map missing")
		get_tree().quit(1)
		return
	var parsed: Variant = JSON.parse_string(raw)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_error("town map is not a dictionary")
		get_tree().quit(1)
		return
	var map: Dictionary = parsed
	var world := Node3D.new()
	add_child(world)

	var env := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.tonemap_mode = Environment.TONE_MAPPER_ACES
	environment.fog_enabled = true
	environment.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	environment.ssao_enabled = true
	environment.ssao_radius = 1.35
	environment.ssao_intensity = 2.2
	environment.glow_enabled = true
	environment.glow_intensity = 0.52
	environment.glow_bloom = 0.11
	environment.glow_hdr_threshold = 0.70
	var mood := GameData.zone_mood("grimhaven", "kit")
	environment.background_color = mood["fog"]
	environment.fog_light_color = mood["fog"]
	environment.fog_density = float(mood["density"]) * 1.2
	environment.ambient_light_color = mood["sky"]
	environment.ambient_light_energy = float(mood["fill"]) * 0.82
	env.environment = environment
	world.add_child(env)

	var sun := DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.light_color = mood["sun"]
	sun.light_energy = float(mood["sun_energy"])
	sun.rotation_degrees = Vector3(-42, 48, 0)
	sun.shadow_blur = 0.28
	sun.directional_shadow_max_distance = 980.0
	world.add_child(sun)
	var fill := DirectionalLight3D.new()
	fill.light_color = mood["ground"]
	fill.light_energy = float(mood["fill"]) * 0.42
	fill.rotation_degrees = Vector3(-30, 210, 0)
	world.add_child(fill)

	var built := GrimMapBuilder.new().build(map)
	world.add_child(built)
	var ground := built.get_node_or_null("Ground") as MeshInstance3D
	var max_y := 0.0
	if ground and ground.mesh:
		var arrays := ground.mesh.surface_get_arrays(0)
		var verts: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
		for v in verts:
			max_y = maxf(max_y, v.y)
	print("TOWN_GROUND_MAX_Y ", max_y)

	var spawn: Dictionary = map.get("spawn", {})
	var plaza := Vector2(float(spawn.get("x", 0.0)), float(spawn.get("y", 0.0)))
	var stall := plaza
	var wall := plaza
	for prop in map.get("props", []):
		if typeof(prop) != TYPE_DICTIONARY:
			continue
		var model := str(prop.get("model", ""))
		if model == "well":
			plaza = Vector2(float(prop.get("x", plaza.x)), float(prop.get("y", plaza.y)))
		elif model == "market_stall" and stall == Vector2(float(spawn.get("x", 0.0)), float(spawn.get("y", 0.0))):
			stall = Vector2(float(prop.get("x", stall.x)), float(prop.get("y", stall.y)))
		elif model == "town_wall" and wall == Vector2(float(spawn.get("x", 0.0)), float(spawn.get("y", 0.0))):
			wall = Vector2(float(prop.get("x", wall.x)), float(prop.get("y", wall.y)))

	var camera := Camera3D.new()
	camera.fov = GameData.CAM_FOV
	camera.current = true
	camera.near = 1
	camera.far = 4000
	world.add_child(camera)
	await _shot(camera, plaza, "/opt/cursor/artifacts/godot-town-plaza.png")
	await _shot(camera, stall.lerp(wall, 0.35), "/opt/cursor/artifacts/godot-town-outskirts.png")
	get_tree().quit(0)


func _shot(camera: Camera3D, focus: Vector2, path: String) -> void:
	var eye := GrimSim.camera_eye()
	var look := Vector3(focus.x, 0.0, focus.y)
	camera.global_position = look + eye * GameData.CAM_DIST_TOWN
	camera.look_at(look, Vector3.UP)
	for _i in 8:
		await get_tree().process_frame
	await get_tree().create_timer(0.45).timeout
	var img := get_viewport().get_texture().get_image()
	img.save_png(path)
	print("TOWN_SHOT ", path)
