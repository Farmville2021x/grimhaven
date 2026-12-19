extends Node3D

# Builds the live Graveyard map and writes a gameplay-camera still.


func _ready() -> void:
	DisplayServer.window_set_size(Vector2i(1600, 900))
	await get_tree().process_frame
	var raw := FileAccess.get_file_as_string("/tmp/graveyard-map.json")
	var parsed = JSON.parse_string(raw)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_error("graveyard map json missing")
		get_tree().quit(1)
		return
	var map: Dictionary = parsed
	var env_node := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("#3a5164")
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#c5d8ee")
	environment.ambient_light_energy = 0.52
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	environment.fog_enabled = true
	environment.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	environment.fog_density = 0.00092
	environment.fog_light_color = Color("#3a5164")
	environment.glow_enabled = true
	environment.glow_intensity = 0.32
	env_node.environment = environment
	add_child(env_node)

	var sun := DirectionalLight3D.new()
	sun.light_color = Color("#d7e6f8")
	sun.light_energy = 1.42
	sun.shadow_enabled = true
	sun.rotation_degrees = Vector3(-48, 32, 0)
	add_child(sun)
	var fill := DirectionalLight3D.new()
	fill.light_color = Color("#454038")
	fill.light_energy = 0.4
	fill.rotation_degrees = Vector3(-30, 210, 0)
	add_child(fill)

	var builder := GrimMapBuilder.new()
	var zone := builder.build(map)
	add_child(zone)

	# Aim just past the east tomb so the closed mausoleum, gravestones, a dead
	# tree, and the nearby brazier pool share the gameplay frame.
	var focus := Vector3(3088.0, 0.0, 2360.0)
	var camera := Camera3D.new()
	camera.fov = GameData.CAM_FOV
	camera.current = true
	camera.near = 1.0
	camera.far = 4000.0
	var eye := GrimSim.camera_eye()
	camera.position = focus + eye * GameData.CAM_DIST_WILD
	add_child(camera)
	camera.look_at(focus, Vector3.UP)

	for _i in 8:
		await get_tree().process_frame
	await get_tree().create_timer(0.4).timeout
	var path := OS.get_environment("GRIM_GRAVEYARD_SHOT")
	if path == "":
		path = "/opt/cursor/artifacts/godot-graveyard.png"
	var img := get_viewport().get_texture().get_image()
	img.save_png(path)
	print("GRIMHAVEN_GRAVEYARD_SHOT ", path)
	get_tree().quit(0)
