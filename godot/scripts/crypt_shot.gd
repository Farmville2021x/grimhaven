extends Node

# Builds Crypt of the Warden from a dumped map and captures the gameplay camera.


func _ready() -> void:
	DisplayServer.window_set_size(Vector2i(1600, 900))
	var raw := FileAccess.get_file_as_string("/tmp/crypt-map.json")
	if raw == "":
		push_error("crypt map missing")
		get_tree().quit(1)
		return
	var parsed: Variant = JSON.parse_string(raw)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_error("crypt map is not a dictionary")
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
	environment.ssao_radius = 1.45
	environment.ssao_intensity = 2.8
	environment.glow_enabled = true
	environment.glow_intensity = 0.64
	environment.glow_bloom = 0.14
	environment.glow_hdr_threshold = 0.58
	var mood := GameData.zone_mood("crypt", "crypt")
	environment.background_color = mood["fog"]
	environment.fog_light_color = mood["fog"]
	environment.fog_density = float(mood["density"]) * 1.1
	environment.ambient_light_color = mood["sky"]
	environment.ambient_light_energy = float(mood["fill"]) * 0.58
	env.environment = environment
	world.add_child(env)

	var sun := DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.light_color = mood["sun"]
	sun.light_energy = float(mood["sun_energy"]) * 0.85
	sun.rotation_degrees = Vector3(-52, 28, 0)
	sun.shadow_blur = 0.34
	world.add_child(sun)
	var fill := DirectionalLight3D.new()
	fill.light_color = mood["ground"]
	fill.light_energy = float(mood["fill"]) * 0.28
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
	print("CRYPT_GROUND_MAX_Y ", max_y)

	var ts := float(map.get("tileSize", 32.0))
	var corridor := Vector2(688.0, 1496.0)
	var checkpoint: Variant = map.get("checkpoint", {})
	if typeof(checkpoint) == TYPE_DICTIONARY:
		corridor = Vector2(float(checkpoint.get("x", 656.0)) + 32.0, float(checkpoint.get("y", 1488.0)) + 8.0)
	var arena := Vector2(2640.0, 1552.0)
	var boss: Variant = map.get("boss", {})
	if typeof(boss) == TYPE_DICTIONARY:
		arena = Vector2((float(boss.get("col", 82.0)) + 0.5) * ts, (float(boss.get("row", 48.0)) + 0.5) * ts)
	print("CRYPT_SHOT_FOCUS corridor=", corridor, " arena=", arena)
	for prop in map.get("props", []):
		if typeof(prop) != TYPE_DICTIONARY:
			continue
		var model := str(prop.get("model", ""))
		if model != "crypt_brazier" and model != "crypt_sconce":
			continue
		var omni := OmniLight3D.new()
		omni.light_color = Color("#ff7820")
		omni.light_energy = 22.0
		omni.omni_range = 280.0
		omni.position = Vector3(float(prop.get("x", 0.0)), 28.0, float(prop.get("y", 0.0)))
		world.add_child(omni)

	var camera := Camera3D.new()
	camera.fov = GameData.CAM_FOV
	camera.current = true
	camera.near = 1
	camera.far = 4000
	world.add_child(camera)
	await _shot(camera, corridor, 300.0, "/opt/cursor/artifacts/godot-crypt-corridor.png")
	await _shot(camera, arena, 560.0, "/opt/cursor/artifacts/godot-crypt-boss-arena.png")
	get_tree().quit(0)


func _shot(camera: Camera3D, focus: Vector2, dist: float, path: String) -> void:
	var eye := GrimSim.camera_eye()
	var look := Vector3(focus.x, 0.0, focus.y)
	camera.global_position = look + eye * dist
	camera.look_at(look, Vector3.UP)
	for _i in 8:
		await get_tree().process_frame
	await get_tree().create_timer(0.45).timeout
	var img := get_viewport().get_texture().get_image()
	img.save_png(path)
	print("CRYPT_SHOT ", path)
