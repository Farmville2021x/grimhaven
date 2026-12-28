extends Node

# Builds The Graveyard from a dumped map and captures the gameplay camera.


func _ready() -> void:
	DisplayServer.window_set_size(Vector2i(1600, 900))
	var raw := FileAccess.get_file_as_string("/tmp/graveyard-map.json")
	if raw == "":
		push_error("graveyard map missing")
		get_tree().quit(1)
		return
	var parsed: Variant = JSON.parse_string(raw)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_error("graveyard map is not a dictionary")
		get_tree().quit(1)
		return
	var map: Dictionary = parsed
	var world := Node3D.new()
	add_child(world)

	var env := WorldEnvironment.new()
	var environment := Environment.new()
	env.environment = environment
	world.add_child(env)

	var sun := DirectionalLight3D.new()
	sun.directional_shadow_max_distance = 980.0
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	world.add_child(sun)
	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-30, 210, 0)
	world.add_child(fill)
	GameData.apply_zone_look(environment, sun, fill, "graveyard", "graveyard")

	var built := GrimMapBuilder.new().build(map)
	world.add_child(built)
	var ground := built.get_node_or_null("Ground") as MeshInstance3D
	var max_y := 0.0
	if ground and ground.mesh:
		var arrays := ground.mesh.surface_get_arrays(0)
		var verts: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
		for v in verts:
			max_y = maxf(max_y, v.y)
	print("GRAVEYARD_GROUND_MAX_Y ", max_y)

	var camera := Camera3D.new()
	camera.fov = GameData.CAM_FOV
	camera.current = true
	camera.near = 1
	camera.far = 4000
	world.add_child(camera)
	await _shot(camera, Vector2(1424.0, 3720.0), "/opt/cursor/artifacts/godot-graveyard-mausoleum.png", true)
	await _shot(camera, Vector2(1808.0, 3856.0), "/opt/cursor/artifacts/godot-graveyard-path.png", false)
	get_tree().quit(0)


func _shot(camera: Camera3D, focus: Vector2, path: String, low: bool) -> void:
	var eye := GrimSim.camera_eye()
	var look := Vector3(focus.x, 0.0, focus.y)
	var dist := GameData.CAM_DIST_WILD * (0.92 if low else 0.9)
	if low:
		camera.global_position = look + Vector3(eye.x, eye.y * 0.72, eye.z) * dist
	else:
		camera.global_position = look + eye * dist
	camera.look_at(look, Vector3.UP)
	for _i in 8:
		await get_tree().process_frame
	await get_tree().create_timer(0.4).timeout
	var img := get_viewport().get_texture().get_image()
	img.save_png(path)
	print("GRAVEYARD_SHOT ", path)
