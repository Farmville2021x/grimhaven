extends Node

# Builds a graveyard fight from the gameplay camera: warrior, a pack, loot
# beams, nameplates, and the HUD. Used for before/after pictures.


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
	world.add_child(sun)
	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-30, 210, 0)
	world.add_child(fill)
	GameData.apply_zone_look(environment, sun, fill, "graveyard", "graveyard")
	var lantern := OmniLight3D.new()
	var lamp := GameData.lantern_look("graveyard", "graveyard")
	lantern.light_color = lamp.get("color", Color("#e0d0b4"))
	lantern.omni_range = float(lamp.get("range", 150.0))
	lantern.light_energy = float(lamp.get("energy", 1.55))
	world.add_child(lantern)

	var built := GrimMapBuilder.new().build(map)
	world.add_child(built)

	var focus := Vector2(1808.0, 3856.0)
	lantern.global_position = Vector3(focus.x, 18.0, focus.y)

	var models := GrimModels.new()
	var actors: Dictionary = {}
	var hero := GrimActor.new()
	hero.setup(GameData.class_look("knight"), "You", models)
	hero.set_kind("player")
	hero.set_local(true)
	hero.set_feet(focus.x, focus.y, 0.6)
	hero.play_pose(false, true, false, true)
	world.add_child(hero)
	actors["you"] = hero

	var pack := [
		{"kind": "grave_rat", "name": "Grave Rat  Lv. 2", "dx": 46.0, "dy": -18.0, "hp": 0.42, "rarity": "common"},
		{"kind": "grave_rat", "name": "Grave Rat  Lv. 2", "dx": 62.0, "dy": 8.0, "hp": 0.78, "rarity": "common"},
		{"kind": "shambling_dead", "name": "Shambling Dead  Lv. 2", "dx": 28.0, "dy": 52.0, "hp": 0.61, "rarity": "magic"},
		{"kind": "cage_dead", "name": "Cage Dead  Lv. 2", "dx": -36.0, "dy": 44.0, "hp": 1.0, "rarity": "common"},
		{"kind": "grave_rat", "name": "Grave Rat  Lv. 1", "dx": 80.0, "dy": -40.0, "hp": 0.9, "rarity": "common"},
		{"kind": "barrow_wight", "name": "Barrow Wight  Lv. 3", "dx": -18.0, "dy": -58.0, "hp": 0.33, "rarity": "rare"},
	]
	for i in pack.size():
		var row: Dictionary = pack[i]
		var foe := GrimActor.new()
		foe.setup(GameData.enemy_look(str(row["kind"])), str(row["name"]), models)
		foe.set_kind("enemy")
		foe.set_title(str(row["name"]), GameData.rarity_color(str(row["rarity"])))
		foe.set_feet(focus.x + float(row["dx"]), focus.y + float(row["dy"]), 3.4)
		foe.set_bar(float(row["hp"]), GameData.rarity_color(str(row["rarity"])))
		foe.play_pose(true, false, false)
		world.add_child(foe)
		if i == 2:
			foe.flash_hit()
			_hit_sparks(world, focus.x + float(row["dx"]), focus.y + float(row["dy"]))
			_hit_blood(world, focus.x + float(row["dx"]), focus.y + float(row["dy"]))
		actors["e:%d" % i] = foe

	var drops: Dictionary = {}
	var loot := [
		{"id": "d1", "name": "Rusty Sword", "rarity": "common", "dx": -70.0, "dy": 10.0},
		{"id": "d2", "name": "Heavy Iron Sword", "rarity": "magic", "dx": -88.0, "dy": 28.0},
		{"id": "d3", "name": "Brutal Paired Sabers", "rarity": "rare", "dx": 18.0, "dy": 86.0},
		{"id": "d4", "name": "Shadowfang", "rarity": "unique", "dx": 96.0, "dy": 36.0},
	]
	for row in loot:
		var drop := {
			"id": str(row["id"]),
			"name": str(row["name"]),
			"rarity": str(row["rarity"]),
			"itemId": "rusty_sword",
			"x": focus.x + float(row["dx"]),
			"y": focus.y + float(row["dy"]),
		}
		var node := _make_drop(drop)
		world.add_child(node)
		drops[str(row["id"])] = node

	var camera := Camera3D.new()
	camera.fov = GameData.CAM_FOV
	camera.current = true
	camera.near = 1
	camera.far = 4000
	world.add_child(camera)
	var eye := GrimSim.camera_eye()
	var look := Vector3(focus.x, 0.0, focus.y)
	camera.global_position = look + eye * GameData.CAM_DIST_WILD
	camera.look_at(look, Vector3.UP)
	GrimActor.view_camera = camera
	GrimActor.view_focus = look

	var chrome := GrimWorldChrome.new()
	add_child(chrome)
	chrome.bind_camera(camera)
	await get_tree().process_frame

	var hud_packed = load("res://scenes/hud.tscn")
	var hud: Node = hud_packed.instantiate()
	add_child(hud)
	await get_tree().process_frame
	if hud.has_method("set_vitals"):
		hud.set_vitals({
			"hp": 92,
			"maxHp": 140,
			"mana": 38,
			"maxMana": 70,
			"xp": 18,
			"xpNext": 90,
			"equipment": {"mainHand": {"id": "rusty_sword", "name": "Rusty Sword", "style": "sword"}},
			"flasks": [
				{"name": "Life Flask", "charges": 18, "maxCharges": 30, "flask": "life"},
				{"name": "Mana Flask", "charges": 12, "maxCharges": 24, "flask": "mana"},
			],
			"skillBar": [
				{"name": "Heavy Cleave", "gemId": "heavy_cleave", "usable": true},
				{"name": "", "usable": false},
				{"name": "", "usable": false},
				{"name": "", "usable": false},
				{"name": "", "usable": false},
			],
		}, "The Graveyard", false)
	if hud.has_method("sync_minimap"):
		hud.sync_minimap(map, {"enemies": [], "players": [], "drops": []}, focus, 0.6, "The Graveyard")

	chrome.sync(actors)
	chrome.sync_loot(drops)
	for _i in 10:
		await get_tree().process_frame
		chrome.sync(actors)
		chrome.sync_loot(drops)
	await get_tree().create_timer(0.45).timeout
	if actors.has("e:0"):
		(actors["e:0"] as GrimActor).flash_hit()
	chrome.sync(actors)
	chrome.sync_loot(drops)
	await get_tree().process_frame
	var path := OS.get_environment("GRIM_COMBAT_SHOT")
	if path == "":
		path = "/opt/cursor/artifacts/godot-graveyard-combat.png"
	get_viewport().get_texture().get_image().save_png(path)
	print("COMBAT_SHOT ", path)
	get_tree().quit(0)


func _make_drop(drop: Dictionary) -> Node3D:
	var root := Node3D.new()
	var rarity := str(drop.get("rarity", "common"))
	var color := GameData.rarity_color(rarity)
	var height := GameData.beam_height(rarity)
	var mesh := CylinderMesh.new()
	mesh.top_radius = 0.28
	mesh.bottom_radius = 0.72
	mesh.height = height
	var beam := MeshInstance3D.new()
	beam.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(color.r, color.g, color.b, 0.22 if rarity == "unique" else (0.16 if rarity == "rare" or rarity == "magic" else 0.10))
	mat.emission_enabled = true
	mat.emission = color
	mat.emission_energy_multiplier = 0.72 if rarity == "unique" else (0.42 if rarity == "rare" or rarity == "magic" else 0.22)
	beam.material_override = mat
	beam.position.y = height * 0.5
	root.add_child(beam)
	var gem := MeshInstance3D.new()
	var gem_mesh := SphereMesh.new()
	gem_mesh.radius = 2.1
	gem_mesh.height = 4.2
	gem.mesh = gem_mesh
	var gem_mat := StandardMaterial3D.new()
	gem_mat.albedo_color = color
	gem_mat.emission_enabled = true
	gem_mat.emission = color
	gem_mat.emission_energy_multiplier = 0.55
	gem.material_override = gem_mat
	gem.position.y = 4.2
	root.add_child(gem)
	root.position = Vector3(float(drop.get("x", 0)), 0.0, float(drop.get("y", 0)))
	root.set_meta("drop", drop)
	return root


func _hit_blood(world: Node3D, x: float, y: float) -> void:
	var pool := MeshInstance3D.new()
	var disc := CylinderMesh.new()
	disc.top_radius = 6.4
	disc.bottom_radius = 7.0
	disc.height = 0.08
	pool.mesh = disc
	var pool_mat := StandardMaterial3D.new()
	pool_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	pool_mat.albedo_color = Color(0.16, 0.02, 0.02, 0.7)
	pool_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	pool.material_override = pool_mat
	pool.position = Vector3(x, 0.3, y)
	world.add_child(pool)
	for i in 8:
		var bit := MeshInstance3D.new()
		var mesh := SphereMesh.new()
		mesh.radius = 1.5 + float(i % 3) * 0.4
		mesh.height = mesh.radius * 2.0
		bit.mesh = mesh
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.albedo_color = Color("#7a1412")
		bit.material_override = mat
		var ang := float(i) * 0.8
		bit.position = Vector3(x + cos(ang) * 6.0, 12.0 + float(i % 3), y + sin(ang) * 6.0)
		world.add_child(bit)


func _hit_sparks(world: Node3D, x: float, y: float) -> void:
	for i in 8:
		var bit := MeshInstance3D.new()
		var mesh := SphereMesh.new()
		mesh.radius = 0.7 + float(i % 3) * 0.2
		mesh.height = mesh.radius * 2.0
		bit.mesh = mesh
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.albedo_color = Color("#f6e2b8")
		mat.emission_enabled = true
		mat.emission = Color("#f6e2b8")
		mat.emission_energy_multiplier = 0.9
		bit.material_override = mat
		bit.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var ang := float(i) * 1.4
		bit.position = Vector3(x + cos(ang) * 4.0, 14.0 + float(i), y + sin(ang) * 4.0)
		world.add_child(bit)
