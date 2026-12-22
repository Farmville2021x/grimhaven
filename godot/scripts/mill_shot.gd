extends Node

# Builds the Drowned Mill from a dumped map and captures the gameplay camera.


func _ready() -> void:
	DisplayServer.window_set_size(Vector2i(1600, 900))
	var raw := FileAccess.get_file_as_string("/tmp/mill-map.json")
	if raw == "":
		push_error("mill map missing")
		get_tree().quit(1)
		return
	var parsed: Variant = JSON.parse_string(raw)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_error("mill map is not a dictionary")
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
	environment.ssao_radius = 1.15
	environment.ssao_intensity = 0.85
	environment.glow_enabled = true
	environment.glow_intensity = 0.42
	environment.glow_bloom = 0.08
	environment.glow_hdr_threshold = 0.74
	var mood := GameData.zone_mood("drowned_mill", "mill")
	environment.background_color = mood["fog"]
	environment.fog_light_color = mood["fog"]
	environment.fog_density = float(mood["density"]) * 0.85
	environment.ambient_light_color = mood["sky"]
	environment.ambient_light_energy = float(mood["fill"]) * 1.22
	env.environment = environment
	world.add_child(env)

	var sun := DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.light_color = mood["sun"]
	sun.light_energy = float(mood["sun_energy"]) * 1.05
	sun.rotation_degrees = Vector3(-32, 40, 0)
	sun.shadow_blur = 0.62
	sun.directional_shadow_max_distance = 980.0
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	world.add_child(sun)
	var fill := DirectionalLight3D.new()
	fill.light_color = mood["ground"]
	fill.light_energy = float(mood["fill"]) * 0.68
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
	print("MILL_GROUND_MAX_Y ", max_y)

	var mill_focus := Vector2(2464.0, 1376.0)
	var path_focus := Vector2(float(map.get("spawn", {}).get("x", 224.0)), float(map.get("spawn", {}).get("y", 1600.0)))
	for prop in map.get("props", []):
		if typeof(prop) != TYPE_DICTIONARY:
			continue
		if str(prop.get("model", "")) == "mill_wheel_broken":
			mill_focus = Vector2(float(prop.get("x", 2464.0)), float(prop.get("y", 1376.0)))
		if str(prop.get("light", "")) == "lantern" or str(prop.get("model", "")) == "lantern_post":
			var omni := OmniLight3D.new()
			omni.light_color = Color("#ffb060")
			omni.light_energy = 16.0
			omni.omni_range = 260.0
			omni.position = Vector3(float(prop.get("x", 0.0)), 36.0, float(prop.get("y", 0.0)))
			world.add_child(omni)

	# Muddy marsh trail through a timber walkway, with trees and bank clutter.
	path_focus = Vector2(2160.0, 1504.0)
	var door := OmniLight3D.new()
	door.light_color = Color("#ff9a3c")
	door.light_energy = 28.0
	door.omni_range = 320.0
	door.position = Vector3(mill_focus.x, 42.0, mill_focus.y + 78.0)
	world.add_child(door)

	var camera := Camera3D.new()
	camera.fov = GameData.CAM_FOV
	camera.current = true
	camera.near = 1
	camera.far = 4000
	world.add_child(camera)
	await _hero_shot(camera, mill_focus, "/opt/cursor/artifacts/godot-drowned-mill-hero.png")
	await _path_shot(camera, path_focus, "/opt/cursor/artifacts/godot-drowned-mill-path.png")
	await _wheel_shot(camera, mill_focus, "/opt/cursor/artifacts/godot-drowned-mill-wheel.png")
	get_tree().quit(0)


func _hero_shot(camera: Camera3D, focus: Vector2, path: String) -> void:
	# Diagonal ARPG view of the watermill: 35 deg azimuth, 48 deg pitch, 38 deg FOV.
	camera.fov = 38.0
	var look := Vector3(focus.x + 10.0, 28.0, focus.y + 20.0)
	var pitch := deg_to_rad(42.0)
	var azimuth := deg_to_rad(48.0)
	var dist := 430.0
	camera.global_position = look + Vector3(sin(azimuth) * cos(pitch), sin(pitch), cos(azimuth) * cos(pitch)) * dist
	camera.look_at(look, Vector3.UP)
	for _i in 8:
		await get_tree().process_frame
	await get_tree().create_timer(0.45).timeout
	var img := get_viewport().get_texture().get_image()
	img.save_png(path)
	print("MILL_SHOT ", path)


func _path_shot(camera: Camera3D, focus: Vector2, path: String) -> void:
	camera.fov = 38.0
	var look := Vector3(focus.x, 8.0, focus.y)
	var pitch := deg_to_rad(48.0)
	var azimuth := deg_to_rad(35.0)
	var dist := 310.0
	camera.global_position = look + Vector3(sin(azimuth) * cos(pitch), sin(pitch), cos(azimuth) * cos(pitch)) * dist
	camera.look_at(look, Vector3.UP)
	for _i in 8:
		await get_tree().process_frame
	await get_tree().create_timer(0.45).timeout
	var img := get_viewport().get_texture().get_image()
	img.save_png(path)
	print("MILL_SHOT ", path)


func _wheel_shot(camera: Camera3D, focus: Vector2, path: String) -> void:
	camera.fov = 34.0
	var look := Vector3(focus.x + 28.0, 36.0, focus.y + 42.0)
	var pitch := deg_to_rad(28.0)
	var azimuth := deg_to_rad(38.0)
	var dist := 210.0
	camera.global_position = look + Vector3(sin(azimuth) * cos(pitch), sin(pitch), cos(azimuth) * cos(pitch)) * dist
	camera.look_at(look, Vector3.UP)
	for _i in 8:
		await get_tree().process_frame
	await get_tree().create_timer(0.45).timeout
	var img := get_viewport().get_texture().get_image()
	img.save_png(path)
	print("MILL_SHOT ", path)
