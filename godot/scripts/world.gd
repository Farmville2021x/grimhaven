extends Node3D

const INPUT_HZ := 30.0

var _hud: CanvasLayer
var _chrome: GrimWorldChrome
var _camera: Camera3D
var _sun: DirectionalLight3D
var _fill: DirectionalLight3D
var _player_light: OmniLight3D
var _env: WorldEnvironment
var _map_root: Node3D
var _actor_root: Node3D
var _fx_root: Node3D
var _models := GrimModels.new()
var _actors: Dictionary = {}
var _drops: Dictionary = {}
var _hazards: Array[Node3D] = []
var _shots: Dictionary = {}
var _floaters: Array = []
var _marker: MeshInstance3D

var _keys := {"w": false, "a": false, "s": false, "d": false}
var _attack_held := false
var _attack_pulse := 0.0
var _rmb_held := false
var _rmb_cd := 0.0
var _move_to: Variant = null
var _focus_id := ""
var _aim := 0.0
var _aim_point := Vector2.ZERO
var _interact := false
var _pickup := ""
var _pickup_hold := ""
var _pickup_hold_t := 0.0
var _input_acc := 0.0
var _swing_show := 0.0
var _prev_swing := 0.0
var _attack_cd := 0.0
var _attack_restart := false
var _minion_swing: Dictionary = {}
var _risen: Dictionary = {}
var _bone_cages: Dictionary = {}
var _soul_drains: Dictionary = {}
var _curses: Dictionary = {}
var _grave_commands: Dictionary = {}
var _rally_rings: Dictionary = {}
var _ghost := {"x": 0.0, "y": 0.0, "speed": 0.0, "angle": 0.0}
var _memory := GrimSim.create_memory()
var _ghost_ready := false
var _zone_id := ""
var _snap_cam := true
var _cam := Vector2.ZERO
var _leaving := false
var _zoom := 1.0
var _zoom_target := 1.0
var _hazard_sig := ""
var _portals: Dictionary = {}
var _hover_portal := ""
var _portal_hold := ""
var _veil: CanvasLayer
var _veil_fill: ColorRect
var _veil_label: Label
var _veil_token := 0
var _zone_ready := false
var _south_gate: Node3D = null
var _shake := 0.0
var _hp_seen: Dictionary = {}
var _sprays: Array = []
var _held_hits: Array = []
var _held_hit_age := 0.0


func _ready() -> void:
	_build_veil()
	_build_wake()
	_show_veil("Entering Grimhaven...")
	_env = WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("#120e0c")
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#c4a888")
	environment.ambient_light_energy = 0.45
	environment.tonemap_mode = Environment.TONE_MAPPER_ACES
	environment.fog_enabled = true
	environment.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	environment.fog_density = 0.001
	environment.glow_enabled = true
	environment.glow_intensity = 0.50
	environment.glow_bloom = 0.10
	environment.glow_hdr_threshold = 0.72
	environment.adjustment_enabled = true
	environment.adjustment_contrast = 1.08
	environment.adjustment_saturation = 0.92
	environment.adjustment_brightness = 1.02
	_env.environment = environment
	add_child(_env)

	_sun = DirectionalLight3D.new()
	_sun.shadow_enabled = true
	_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	_sun.directional_shadow_max_distance = 520
	_sun.shadow_blur = 0.6
	_sun.rotation_degrees = Vector3(-48, 32, 0)
	add_child(_sun)
	_fill = DirectionalLight3D.new()
	_fill.shadow_enabled = false
	_fill.rotation_degrees = Vector3(-30, 210, 0)
	add_child(_fill)
	_player_light = OmniLight3D.new()
	_player_light.light_color = Color("#e0d0b4")
	_player_light.omni_range = 150
	_player_light.shadow_enabled = false
	add_child(_player_light)

	_camera = Camera3D.new()
	_camera.fov = GameData.CAM_FOV
	_camera.current = true
	_camera.near = 1
	_camera.far = 4000
	add_child(_camera)

	_map_root = Node3D.new()
	add_child(_map_root)
	_actor_root = Node3D.new()
	add_child(_actor_root)
	_fx_root = Node3D.new()
	add_child(_fx_root)
	_marker = _ring(Color("#e4c56a"), 14.0)
	_marker.visible = false
	_fx_root.add_child(_marker)

	_hud = $HUD
	_chrome = GrimWorldChrome.new()
	_chrome.name = "WorldChrome"
	add_child(_chrome)
	_chrome.bind_camera(_camera)
	_chrome.loot_pressed.connect(_begin_pickup_id)
	_hud.cast_pressed.connect(_cast_slot)
	_hud.attack_pressed.connect(func(): _attack_pulse = 0.15)
	_hud.flask_pressed.connect(func(slot): Network.send_msg({"type": "useFlask", "slot": slot}))
	_hud.respawn_pressed.connect(func(): Network.send_msg({"type": "respawn"}))
	_hud.characters_pressed.connect(func():
		Network.clear_resume()
		Network.send_msg({"type": "characters"})
	)
	_hud.chat_sent.connect(func(text): Network.send_msg({"type": "chat", "text": text}))
	if _hud.has_signal("town_portal_pressed"):
		_hud.town_portal_pressed.connect(func(): Network.send_msg({"type": "townPortal"}))
	if typeof(Network.passives) == TYPE_DICTIONARY and not Network.passives.is_empty():
		_hud.tree.load_tree(Network.passives)

	Network.message_received.connect(_on_message)
	Network.connection_changed.connect(_on_connection)
	if not Network.map_data.is_empty():
		_rebuild_map(Network.map_data)
	if not Network.world_state.is_empty():
		_on_state(Network.world_state)
	if _zone_ready:
		_reveal_zone()


func _exit_tree() -> void:
	if Network.message_received.is_connected(_on_message):
		Network.message_received.disconnect(_on_message)
	if Network.connection_changed.is_connected(_on_connection):
		Network.connection_changed.disconnect(_on_connection)


var _wake: CanvasLayer
var _wake_label: Label
var _wake_retry: Button


func _build_wake() -> void:
	_wake = CanvasLayer.new()
	_wake.layer = 80
	_wake.visible = false
	add_child(_wake)
	var dim := ColorRect.new()
	dim.color = Color(0.02, 0.015, 0.012, 0.72)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_STOP
	_wake.add_child(dim)
	var box := VBoxContainer.new()
	box.set_anchors_preset(Control.PRESET_CENTER)
	box.offset_left = -240
	box.offset_right = 240
	box.offset_top = -80
	box.offset_bottom = 80
	box.add_theme_constant_override("separation", 12)
	_wake.add_child(box)
	_wake_label = Label.new()
	_wake_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_wake_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_wake_label.modulate = Color("#fff4d8")
	GameData.apply_font(_wake_label, 20)
	box.add_child(_wake_label)
	_wake_retry = Button.new()
	_wake_retry.text = "Retry"
	_wake_retry.visible = false
	GameData.style_button(_wake_retry, true)
	_wake_retry.pressed.connect(func(): Network.retry_now())
	box.add_child(_wake_retry)


func _on_connection(state: String, detail: String) -> void:
	if _wake == null:
		_build_wake()
	if state == "reconnecting":
		_wake.visible = true
		_wake_label.text = detail if detail != "" else Network.WAKE_COPY
		_wake_retry.visible = true
	elif state == "retry":
		_wake.visible = true
		_wake_label.text = detail if detail != "" else Network.RETRY_COPY
		_wake_retry.visible = true
	elif state == "open":
		# Stay covered until welcome puts the same character back in the world.
		if not Network.reconnecting and Network.self_id != "":
			_wake.visible = false
	elif state == "closed" or state == "error":
		Network.last_error = detail if detail != "" else "The connection closed."
		_go_login()


func _on_message(msg: Dictionary) -> void:
	var kind := str(msg.get("type", ""))
	if kind == "state":
		_on_state(msg)
	elif kind == "events":
		_on_events(msg.get("events", []))
	elif kind == "roster":
		# A wake-up login sends the book first, then Play puts the same life back.
		# Stay in the world so that roster does not kick the player out.
		if Network.reconnecting and Network.resume_world:
			return
		_go("res://scenes/character_select.tscn")
	elif kind == "auth":
		_hud.push_log(str(msg.get("error", "")))
	elif kind == "welcome":
		if _wake:
			_wake.visible = false
		if typeof(msg.get("passives")) == TYPE_DICTIONARY:
			_hud.tree.load_tree(msg.get("passives"))
		if typeof(msg.get("map")) == TYPE_DICTIONARY:
			_rebuild_map(msg.get("map"))
	elif kind == "treeResult":
		if not bool(msg.get("ok", false)) and str(msg.get("error", "")) != "":
			_hud.push_log(str(msg.get("error", "")))
			if _hud.tree and _hud.tree.visible:
				_hud.tree.show_status(str(msg.get("error", "")))
		elif _hud.tree and _hud.tree.visible:
			_hud.tree.show_status("")


func _on_state(msg: Dictionary) -> void:
	var rebuilt := typeof(msg.get("map")) == TYPE_DICTIONARY
	if rebuilt:
		_rebuild_map(msg.get("map"))
	var zone := str(msg.get("zoneId", _zone_id))
	if zone != _zone_id:
		_zone_id = zone
		_snap_cam = true
		_move_to = null
		_focus_id = ""
		if rebuilt and _zone_ready:
			_reveal_zone()
		else:
			_show_veil(_enter_copy(str(msg.get("zoneName", zone))))
	var you: Dictionary = msg.get("you", {})
	if you.is_empty():
		return
	var pace := GrimSim.PLAYER_SPEED * float(you.get("moveSpeed", 1.0))
	var jumped := GrimSim.note_server_sample(_memory, float(you.get("x", 0)), float(you.get("y", 0)), Time.get_ticks_msec(), pace)
	if not _ghost_ready or jumped:
		_ghost["x"] = float(you.get("x", 0))
		_ghost["y"] = float(you.get("y", 0))
		_ghost_ready = true
		_snap_cam = true
	var swing := float(you.get("swing", 0.0))
	if swing > 0.04 and swing > _prev_swing + 0.03:
		_swing_show = maxf(swing, float(you.get("cooldown", GrimSim.basic_attack_duration(str(you.get("style", "sword")), str(you.get("classId", ""))))))
		var self_actor: GrimActor = _actors.get("you") as GrimActor
		_attack_restart = self_actor == null or not self_actor.attack_busy()
		AudioManager.play_swing()
	_prev_swing = swing
	_sync_actors(msg, you)
	_sync_drops(msg.get("drops", []))
	_sync_shots(msg.get("projectiles", []))
	_sync_hazards(msg.get("hazards", []), msg.get("enemies", []))
	_sync_portals(msg.get("portals", []))
	if _hud.has_method("sync_minimap"):
		_hud.sync_minimap(Network.map_data, msg, Vector2(float(_ghost["x"]), float(_ghost["y"])), float(you.get("facing", 0.0)), str(msg.get("zoneName", zone)))
	var safe := GrimSim.is_safe_position(Network.map_data, float(_ghost["x"]), float(_ghost["y"])) if not Network.map_data.is_empty() else false
	_hud.set_vitals(you, str(msg.get("zoneName", zone)), safe)
	var bosses: Array = []
	for enemy in msg.get("enemies", []):
		if typeof(enemy) == TYPE_DICTIONARY and int(enemy.get("boss", 0)) == 1:
			bosses.append(enemy)
	var kind := "town" if zone == "grimhaven" else ""
	AudioManager.sync_world(zone, kind, bosses, float(_ghost["x"]), float(_ghost["y"]), _focus_id)
	_apply_mood(zone, str(Network.map_data.get("art", "")))


func _rebuild_map(map: Dictionary) -> void:
	Network.map_data = map
	_show_veil(_enter_copy(str(map.get("name", map.get("zoneName", "Grimhaven")))))
	for child in _map_root.get_children():
		GrimModels.clear_overrides(child)
		child.queue_free()
	var built := GrimMapBuilder.new().build(map)
	_map_root.add_child(built)
	_south_gate = _find_south_gate(built)
	_zone_ready = true
	_reveal_zone()
	var stale: Array = []
	for id in _actors.keys():
		if str(id).begins_with("npc:"):
			stale.append(id)
	for id in stale:
		var node: Node = _actors[id]
		_actors.erase(id)
		node.queue_free()
	_place_npcs(map.get("npcs", []))
	_sync_portals([])
	_portal_hold = ""


func _place_npcs(npcs) -> void:
	if typeof(npcs) != TYPE_ARRAY:
		return
	for npc in npcs:
		if typeof(npc) != TYPE_DICTIONARY:
			continue
		var id := "npc:" + str(npc.get("id", ""))
		if _actors.has(id):
			continue
		var actor := GrimActor.new()
		actor.actor_id = id
		actor.setup(GameData.npc_look(str(npc.get("id", ""))), str(npc.get("name", "NPC")), _models)
		var title := str(npc.get("name", ""))
		var role := str(npc.get("title", ""))
		if role != "":
			title = "%s\n%s" % [title, role]
		actor.set_title(title, Color("#f0d78a"))
		actor.set_kind("npc")
		actor.set_feet(float(npc.get("x", 0)), float(npc.get("y", 0)), 0.0)
		_actor_root.add_child(actor)
		_actors[id] = actor


func _sync_actors(msg: Dictionary, you: Dictionary) -> void:
	var seen := {}
	_touch_actor("you", GameData.class_look(str(you.get("classId", ""))), str(you.get("name", "You")), true)
	seen["you"] = true
	var self_actor: GrimActor = _actors["you"]
	var pace := float(_ghost.get("speed", 0.0))
	var moving := pace > 28.0
	var attacking := _swing_show > 0.0 or float(you.get("swing", 0.0)) > 0.0 or int(you.get("casting", 0)) == 1
	self_actor.set_kind("player")
	self_actor.set_speed(pace)
	self_actor.set_attack_rate(float(you.get("attackRate", 1.0)))
	self_actor.play_pose(moving, attacking, bool(you.get("dead", false)), _attack_restart)
	_attack_restart = false
	self_actor.set_bar(float(you.get("hp", 0)) / maxf(1.0, float(you.get("maxHp", 1))), Color("#c4472f"))
	_note_hit("you", self_actor, float(you.get("hp", 0)))
	self_actor.apply_gear(_gear_visual(you, "visual"), _gear_visual(you, "offHandVisual"), _flask_visual(you), str(you.get("style", "")), _main_hand(you))

	for other in msg.get("players", []):
		if typeof(other) != TYPE_DICTIONARY:
			continue
		if str(other.get("id", "")) == Network.self_id:
			continue
		var id := "p:" + str(other.get("id", ""))
		seen[id] = true
		var actor := _touch_actor(id, GameData.class_look(str(other.get("classId", ""))), str(other.get("name", "")), false)
		actor.set_kind("player")
		actor.push_server(float(other.get("x", 0)), float(other.get("y", 0)), float(other.get("facing", 0)))
		actor.set_attack_rate(float(other.get("attackRate", 1.0)))
		actor.play_pose(int(other.get("moving", 0)) == 1, float(other.get("swing", 0)) > 0.0 or int(other.get("casting", 0)) == 1, bool(other.get("dead", false)))
		actor.set_bar(float(other.get("hp", 0)) / maxf(1.0, float(other.get("maxHp", 1))), Color("#c4472f"))
		_note_hit(id, actor, float(other.get("hp", 0)))
		actor.apply_gear(_gear_visual(other, "visual"), _gear_visual(other, "offHandVisual"), _gear_visual(other, "flaskVisual"), str(other.get("style", "")), _main_hand(other))

	for enemy in msg.get("enemies", []):
		if typeof(enemy) != TYPE_DICTIONARY:
			continue
		var id := "e:" + str(enemy.get("id", ""))
		seen[id] = true
		var look := GameData.enemy_look(str(enemy.get("kind", "")))
		var scaled := float(look.get("height", 40.0)) * float(enemy.get("scale", 1.0))
		if not is_equal_approx(scaled, float(look.get("height", 40.0))):
			look = look.duplicate()
			look["height"] = scaled
		var foe_name := str(enemy.get("name", enemy.get("kind", "Foe")))
		var foe_level := int(enemy.get("level", 1))
		var label := GrimSim.enemy_nameplate(foe_name, foe_level)
		var actor := _touch_actor(id, look, label, false)
		var tint := str(enemy.get("nameColor", ""))
		var color := GameData.rarity_color(str(enemy.get("rarity", "common")))
		if tint.begins_with("#"):
			color = Color(tint)
		if GrimSim.enemy_is_trivial(int(you.get("level", 1)), foe_level):
			color = Color("#8a8478")
		actor.set_kind("enemy", int(enemy.get("boss", 0)) == 1)
		actor.set_title(label, color)
		actor.push_server(float(enemy.get("x", 0)), float(enemy.get("y", 0)), float(enemy.get("facing", 0)))
		var hp := float(enemy.get("hp", 0))
		var foe_moving := Vector2(actor.global_position.x, actor.global_position.z).distance_to(Vector2(float(enemy.get("x", 0)), float(enemy.get("y", 0)))) > 1.4
		actor.play_pose(foe_moving, float(enemy.get("windup", 0)) > 0.05, hp <= 0.0)
		actor.set_bar(hp / maxf(1.0, float(enemy.get("maxHp", 1))), color)
		_note_hit(id, actor, hp)

	for minion in msg.get("minions", []):
		if typeof(minion) != TYPE_DICTIONARY:
			continue
		var id := "m:" + str(minion.get("id", ""))
		var dead := int(minion.get("dead", 0)) == 1
		if dead and not _actors.has(id):
			continue
		seen[id] = true
		var born := not _actors.has(id)
		var minion_kind := str(minion.get("kind", ""))
		var actor := _touch_actor(id, GameData.minion_look(minion_kind), "Skeleton", false)
		actor.set_kind("minion")
		actor.push_server(float(minion.get("x", 0)), float(minion.get("y", 0)), float(minion.get("facing", 0)))
		if born and not dead:
			actor.play_spawn()
			_rise_fx(Vector3(float(minion.get("x", 0)), 0.0, float(minion.get("y", 0))), id, minion_kind)
		var swinging := float(minion.get("swing", 0.0)) > 0.0 or float(_minion_swing.get(id, 0.0)) > 0.0
		var minion_moving := float(minion.get("speed", 0.0)) > 18.0
		actor.play_minion(minion_moving, swinging, dead, swinging and float(_minion_swing.get(id, 0.0)) > 0.4)
		if dead:
			actor.hide_life()
			_drop_rally(id)
		else:
			actor.set_bar(float(minion.get("hp", 0)) / maxf(1.0, float(minion.get("maxHp", 1))), Color("#d7d2c4"))
			if int(minion.get("command", 0)) == 1:
				_rally_minion(id, actor)
			else:
				_drop_rally(id)

	var stale: Array = []
	for id in _actors.keys():
		if str(id).begins_with("npc:"):
			continue
		if not seen.has(id):
			stale.append(id)
	for id in stale:
		var node: Node = _actors[id]
		_actors.erase(id)
		_drop_rally(str(id))
		node.queue_free()


func _touch_actor(id: String, look: Dictionary, title: String, local: bool) -> GrimActor:
	if _actors.has(id) and is_instance_valid(_actors[id]):
		return _actors[id]
	var actor := GrimActor.new()
	actor.actor_id = id
	actor.setup(look, title, _models)
	actor.set_local(local)
	if local:
		actor.set_kind("player")
	_actor_root.add_child(actor)
	_actors[id] = actor
	return actor


func _sync_drops(drops) -> void:
	var seen := {}
	if typeof(drops) == TYPE_ARRAY:
		for drop in drops:
			if typeof(drop) != TYPE_DICTIONARY:
				continue
			var id := str(drop.get("id", ""))
			if id == "":
				continue
			seen[id] = true
			var node: Node3D = _drops.get(id)
			if node == null or not is_instance_valid(node):
				node = _make_drop(drop)
				_fx_root.add_child(node)
				_drops[id] = node
			node.position = Vector3(float(drop.get("x", 0)), 0, float(drop.get("y", 0)))
			node.set_meta("drop", drop)
	var gone: Array = []
	for id in _drops.keys():
		if not seen.has(id):
			gone.append(id)
	for id in gone:
		var node: Node = _drops[id]
		_drops.erase(id)
		if is_instance_valid(node):
			node.queue_free()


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
	beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(beam)
	var visual = drop.get("visual")
	if typeof(visual) != TYPE_DICTIONARY:
		var catalog = GameData.items_by_id.get(str(drop.get("itemId", "")), {})
		if typeof(catalog) == TYPE_DICTIONARY:
			visual = catalog.get("visual", {})
	if typeof(visual) == TYPE_DICTIONARY and str(visual.get("drop", "")) != "":
		var unique := GrimUniques.make_drop(_models, visual)
		if unique:
			root.add_child(unique)
			root.set_meta("glow", GrimUniques.collect_glow(unique, str(visual.get("glow", "")), GrimUniques.glow_phase(str(drop.get("id", "")))))
	else:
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
	return root


func _sync_hazards(hazards, enemies) -> void:
	var sig := JSON.stringify({"h": hazards, "e": _telegraph_sig(enemies)})
	if sig == _hazard_sig:
		return
	_hazard_sig = sig
	for node in _hazards:
		if is_instance_valid(node):
			node.queue_free()
	_hazards.clear()
	if typeof(hazards) == TYPE_ARRAY:
		for hazard in hazards:
			if typeof(hazard) != TYPE_DICTIONARY:
				continue
			_hazards.append(_disc(float(hazard.get("x", 0)), float(hazard.get("y", 0)), float(hazard.get("radius", 16)), Color(str(hazard.get("color", "#e05040")))))
	if typeof(enemies) == TYPE_ARRAY:
		for enemy in enemies:
			if typeof(enemy) != TYPE_DICTIONARY or typeof(enemy.get("telegraph")) != TYPE_DICTIONARY:
				continue
			var mark: Dictionary = enemy.get("telegraph")
			_hazards.append(_disc(float(mark.get("x", enemy.get("x", 0))), float(mark.get("y", enemy.get("y", 0))), float(mark.get("radius", 20)), Color(str(mark.get("color", "#e05040")))))


func _telegraph_sig(enemies) -> Array:
	var marks: Array = []
	if typeof(enemies) != TYPE_ARRAY:
		return marks
	for enemy in enemies:
		if typeof(enemy) != TYPE_DICTIONARY or typeof(enemy.get("telegraph")) != TYPE_DICTIONARY:
			continue
		var mark: Dictionary = enemy.get("telegraph")
		marks.append([enemy.get("id", ""), mark.get("x", 0), mark.get("y", 0), mark.get("radius", 0), mark.get("color", "")])
	return marks


func _disc(x: float, y: float, radius: float, color: Color) -> MeshInstance3D:
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius
	mesh.bottom_radius = radius
	mesh.height = 0.4
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(color.r, color.g, color.b, 0.35)
	inst.material_override = mat
	inst.position = Vector3(x, 0.3, y)
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_fx_root.add_child(inst)
	return inst


func _on_events(events) -> void:
	if typeof(events) != TYPE_ARRAY:
		return
	for event in events:
		if typeof(event) != TYPE_DICTIONARY:
			continue
		var kind := str(event.get("kind", ""))
		match kind:
			"chat":
				var text := str(event.get("text", ""))
				if bool(event.get("system", false)) or str(event.get("name", "")) == "":
					_hud.push_log(text)
					if _hud.has_method("show_notice") and _hud.chat_hidden():
						_hud.show_notice(text)
				else:
					_hud.push_log("%s: %s" % [event.get("name", ""), text])
			"zone":
				_hud.show_banner(str(event.get("name", event.get("text", ""))))
				_hud.push_log(str(event.get("text", event.get("name", ""))))
			"dmg":
				_queue_hit(float(event.get("x", 0)), float(event.get("y", 0)), str(event.get("amount", "")))
			"hurt":
				_floater(float(event.get("x", 0)), float(event.get("y", 0)), str(event.get("amount", "")), Color("#ff6a5a"), 36.0)
				_blood(float(event.get("x", 0)), float(event.get("y", 0)), true)
				if str(event.get("id", "")) == Network.self_id:
					_shake = 0.18
					AudioManager.play_hurt()
					if _actors.has("you"):
						(_actors["you"] as GrimActor).flash_hit()
			"level":
				_hud.push_log("%s reached level %s." % [event.get("name", "You"), str(event.get("level", ""))])
			"announce":
				_hud.push_log(str(event.get("text", "A unique item fell.")))
			"pickup":
				if str(event.get("id", "")) == Network.self_id:
					AudioManager.play_pickup()
			"dialogue":
				var lines = event.get("lines", [])
				if typeof(lines) == TYPE_ARRAY:
					for line in lines:
						_hud.push_log(str(line))
				_hud.show_banner(str(event.get("name", "")))
				_hud.show_dialogue(str(event.get("name", "")), lines)
			"vendor":
				_hud.open_vendor(Network.you)
				_hud.push_log("Mira's stall is open.")
			"skill", "skillCast":
				_play_skill_event(event)
				if str(event.get("gemId", "")) == "charnel_detonation" or str(event.get("fx", "")) == "charnel":
					_charnel_fx(Vector3(float(event.get("x", 0)), 0.0, float(event.get("y", 0))), float(event.get("radius", 56.0)))
				if str(event.get("kind", "")) == "skill" and str(event.get("gemId", "")) == "bone_cage":
					_bone_cage_fx(event)
				if str(event.get("kind", "")) == "skill" and str(event.get("gemId", "")) == "soul_drain":
					_soul_drain_fx(event)
				if str(event.get("kind", "")) == "skill" and str(event.get("gemId", "")) == "curse_of_rot":
					_curse_rot_fx(event)
				if str(event.get("kind", "")) == "skill" and str(event.get("gemId", "")) == "grave_command":
					_grave_command_fx(event)
			"mark":
				if str(event.get("gemId", "")) == "arrow_rain" or str(event.get("gemId", "")) == "falling_star":
					GrimSkillFx.spawn(_fx_root, event, Vector3(float(event.get("x", 0)), 0.0, float(event.get("y", 0))), Vector3(float(event.get("x", 0)), 0.0, float(event.get("y", 0))))
			"slash", "hit", "explosion", "cast", "burn":
				_play_skill_event(event)
				if str(event.get("minionId", "")) != "":
					_minion_swing["m:" + str(event.get("minionId", ""))] = 0.55
			"slam":
				if _ghost_ready and Vector2(float(event.get("x", 0)) - float(_ghost["x"]), float(event.get("y", 0)) - float(_ghost["y"])).length() < float(event.get("radius", 80.0)) + 30.0:
					_shake = 0.28
			"summon":
				_rise_fx(Vector3(float(event.get("x", 0)), 0.0, float(event.get("y", 0))), "m:" + str(event.get("minionId", event.get("ownerId", ""))), str(event.get("minionKind", "")))
			"death":
				if str(event.get("id", "")) == Network.self_id:
					_hud.show_banner("You fell.")
					_shake = 0.28
					AudioManager.play_hurt()
				elif str(event.get("foe", "")) != "":
					AudioManager.play_death()


func _process(dt: float) -> void:
	var you: Dictionary = Network.you
	_swing_show = maxf(0.0, _swing_show - dt)
	_attack_cd = maxf(0.0, _attack_cd - dt)
	for swing_id in _minion_swing.keys():
		_minion_swing[swing_id] = maxf(0.0, float(_minion_swing[swing_id]) - dt)
	_attack_pulse = maxf(0.0, _attack_pulse - dt)
	_rmb_cd = maxf(0.0, _rmb_cd - dt)
	if _rmb_held and _rmb_cd <= 0.0:
		_rmb_cd = 0.14
		if _slot_has_gem(4):
			_cast_slot(4)
		else:
			_attack_held = true
	if _ghost_ready and not you.is_empty() and not Network.map_data.is_empty():
		_step_ghost(dt, you)
		_face_you(dt, you)
	_input_acc += dt
	if _input_acc >= 1.0 / INPUT_HZ:
		_input_acc = 0.0
		_send_input(you)
	_follow_camera(dt)
	_fade_south_gate()
	_tick_floaters(dt)
	_tick_sprays(dt)
	_flush_held_hits(dt)
	_shake = maxf(0.0, _shake - dt)
	_tick_drop_glow()
	GrimActor.view_focus = Vector3(float(_ghost["x"]), 0.0, float(_ghost["y"]))
	GrimActor.view_camera = _camera
	if _chrome:
		_chrome.sync(_actors)
		_chrome.sync_loot(_drops)
	_hover_portal = str(_pick_portal(_aim_point).get("id", ""))
	for id in _portals.keys():
		var portal_node: GrimTownPortal = _portals[id] as GrimTownPortal
		if portal_node:
			portal_node.set_hover(str(id) == _hover_portal)
	if _hud and _hud.has_method("sync_minimap") and _ghost_ready:
		_hud.sync_minimap(Network.map_data, Network.world_state, Vector2(float(_ghost["x"]), float(_ghost["y"])), float(you.get("facing", 0.0)), str(Network.world_state.get("zoneName", _zone_id)))
	_tick_pickup_hold(dt)
	_tick_necro_fx(dt)
	if _actors.has("you"):
		(_actors["you"] as GrimActor).set_speed(float(_ghost.get("speed", 0.0)))
	if _move_to is Vector2:
		_marker.visible = true
		_marker.position = Vector3((_move_to as Vector2).x, 0.4, (_move_to as Vector2).y)
	else:
		_marker.visible = false


func _step_ghost(dt: float, you: Dictionary) -> void:
	var dead := bool(you.get("dead", false))
	var typing: bool = bool(_hud.is_typing())
	var weapon := _weapon(you)
	var in_town := GrimSim.is_safe_position(Network.map_data, float(_ghost["x"]), float(_ghost["y"]))
	var focus_in_range := false
	if not typing and not dead and _focus_id != "":
		var foe := _enemy(_focus_id)
		if not foe.is_empty():
			var dist := Vector2(float(foe.get("x", 0)) - float(_ghost["x"]), float(foe.get("y", 0)) - float(_ghost["y"])).length()
			focus_in_range = GrimSim.in_attack_range(weapon, dist, float(foe.get("radius", 0)))
	var panel_open: bool = _hud != null and _hud.blocks_world()
	var swinging: bool = not typing and not dead and not in_town and not panel_open and _attack_cd <= 0.0 and (_attack_held or _attack_pulse > 0.0 or focus_in_range)
	if swinging:
		_attack_cd = float(you.get("cooldown", GrimSim.basic_attack_duration(str(you.get("style", "sword")), str(you.get("classId", "")))))
	var flags := GrimSim.screen_flags(_keys["w"], _keys["s"], _keys["a"], _keys["d"])
	var wasd: bool = (absf(float(flags["dx"])) > 0.001 or absf(float(flags["dy"])) > 0.001) and not typing and not dead and not panel_open
	var intent := {"kind": "idle"}
	if dead:
		intent = {"kind": "dead"}
	elif wasd:
		intent = {"kind": "wasd", "dx": flags["dx"], "dy": flags["dy"]}
	elif panel_open:
		intent = {"kind": "idle"}
	elif _focus_id != "" and not _enemy(_focus_id).is_empty():
		var foe2 := _enemy(_focus_id)
		intent = {
			"kind": "chase",
			"tx": float(foe2.get("x", 0)),
			"ty": float(foe2.get("y", 0)),
			"stopRange": GrimSim.attack_stop_range(weapon),
		}
	elif _move_to is Vector2:
		intent = {"kind": "moveto", "tx": (_move_to as Vector2).x, "ty": (_move_to as Vector2).y, "arrive": 8.0}
	var result := GrimSim.step_prediction(_ghost, {"x": float(you.get("x", 0)), "y": float(you.get("y", 0))}, dt, {
		"map": Network.map_data,
		"radius": GrimSim.PLAYER_RADIUS,
		"pace": GrimSim.PLAYER_SPEED * float(you.get("moveSpeed", 1.0)),
		"speedScale": 1.0,
		"planted": false,
		"intent": intent,
		"memory": _memory,
	})
	if bool(result.get("arrived", false)):
		_move_to = null
	var facing := _aim
	var attacking_now := _swing_show > 0.0 or _attack_held or _attack_pulse > 0.0
	if not attacking_now and float(_ghost.get("speed", 0.0)) >= 28.0 and _ghost.get("angle") != null:
		facing = float(_ghost["angle"])
	if _actors.has("you"):
		(_actors["you"] as GrimActor).set_feet(float(_ghost["x"]), float(_ghost["y"]), facing)


func _face_you(dt: float, you: Dictionary) -> void:
	var aim_from := Vector2(float(_ghost["x"]), float(_ghost["y"]))
	if _aim_point != Vector2.ZERO:
		_aim = atan2(_aim_point.y - aim_from.y, _aim_point.x - aim_from.x)
	if _focus_id != "":
		var foe := _enemy(_focus_id)
		if not foe.is_empty():
			_aim = atan2(float(foe.get("y", 0)) - aim_from.y, float(foe.get("x", 0)) - aim_from.x)
	_player_light.global_position = Vector3(float(_ghost["x"]), 18, float(_ghost["y"]))
	var lantern := GameData.lantern_look(_zone_id, str(Network.map_data.get("art", "")))
	var town := float(lantern.get("energy", 0.0)) <= 0.0
	_player_light.visible = not town and not bool(you.get("dead", false))
	_player_light.light_color = lantern.get("color", Color("#e0d0b4"))
	_player_light.omni_range = float(lantern.get("range", 150.0))
	_player_light.light_energy = 0.0 if town else float(lantern.get("energy", 1.6))


func _send_input(you: Dictionary) -> void:
	if not Network.connected or you.is_empty():
		return
	var dead := bool(you.get("dead", false))
	var typing: bool = bool(_hud.is_typing())
	var flags := GrimSim.screen_flags(_keys["w"], _keys["s"], _keys["a"], _keys["d"])
	var wasd: bool = not typing and not dead and (bool(flags["up"]) or bool(flags["down"]) or bool(flags["left"]) or bool(flags["right"]))
	var packet := GrimSim.input_packet({
		"up": not typing and not dead and bool(flags["up"]),
		"down": not typing and not dead and bool(flags["down"]),
		"left": not typing and not dead and bool(flags["left"]),
		"right": not typing and not dead and bool(flags["right"]),
		"dx": 0.0 if typing or dead else float(flags["dx"]),
		"dy": 0.0 if typing or dead else float(flags["dy"]),
		"aim": _aim,
		"attack": not typing and not dead and (_attack_held or _attack_pulse > 0.0),
		"focusId": _focus_id if not dead and _focus_id != "" else null,
		"moveTo": null if dead or wasd or not (_move_to is Vector2) else {"x": (_move_to as Vector2).x, "y": (_move_to as Vector2).y},
		"interact": _interact,
		"pickupId": _pickup if _pickup != "" else (_pickup_hold if _pickup_hold != "" else null),
	})
	_interact = false
	_pickup = ""
	Network.send_msg(packet)


func _cast_slot(slot: int) -> void:
	if not _slot_has_gem(slot):
		return
	var bar: Array = Network.you.get("skillBar", [])
	var row: Dictionary = bar[slot]
	if _actors.has("you"):
		var gem_id := str(row.get("gemId", ""))
		var gem_cd := float(row.get("cooldownMs", 0)) / 1000.0
		var style := str(Network.you.get("style", "sword"))
		var skill_play := GrimSim.skill_playback(GrimSim.skill_clip_duration(gem_id, style, str(Network.you.get("classId", ""))), gem_cd)
		(_actors["you"] as GrimActor).play_skill(gem_id, style, float(skill_play.get("rate", 1.0)))
	var point := _aim_point if _aim_point != Vector2.ZERO else Vector2(float(_ghost["x"]), float(_ghost["y"]))
	Network.send_msg(GrimSim.cast_packet(slot, point.x, point.y, _aim))


func _slot_has_gem(slot: int) -> bool:
	var bar = Network.you.get("skillBar", [])
	if typeof(bar) != TYPE_ARRAY or slot < 0 or slot >= bar.size():
		return false
	if typeof(bar[slot]) != TYPE_DICTIONARY:
		return false
	return str(bar[slot].get("gemId", "")) != ""


func _weapon(you: Dictionary) -> Dictionary:
	var held := _main_hand(you)
	if not held.is_empty():
		var catalog = Network.items_by_id.get(str(held.get("itemId", held.get("baseId", you.get("weaponId", "")))), {})
		if typeof(catalog) == TYPE_DICTIONARY and not catalog.is_empty():
			var merged: Dictionary = catalog.duplicate()
			for key in held.keys():
				merged[key] = held[key]
			return GrimSim.basic_attack(merged)
		return GrimSim.basic_attack(held)
	var row = Network.items_by_id.get(str(you.get("weaponId", "")), {})
	if typeof(row) == TYPE_DICTIONARY and not row.is_empty():
		return GrimSim.basic_attack(row)
	return GrimSim.basic_attack({})


func _main_hand(row: Dictionary) -> Dictionary:
	var equipment = row.get("equipment", {})
	if typeof(equipment) == TYPE_DICTIONARY and typeof(equipment.get("mainHand")) == TYPE_DICTIONARY:
		return equipment.get("mainHand")
	return {}


func _gear_visual(row: Dictionary, key: String) -> Dictionary:
	if typeof(row.get(key)) == TYPE_DICTIONARY:
		return row.get(key)
	if key == "visual":
		var weapon = row.get("equipment", {}).get("mainHand") if typeof(row.get("equipment")) == TYPE_DICTIONARY else null
		if typeof(weapon) == TYPE_DICTIONARY:
			return GrimItems.visual_of(weapon)
	if key == "offHandVisual":
		var off = row.get("equipment", {}).get("offHand") if typeof(row.get("equipment")) == TYPE_DICTIONARY else null
		if typeof(off) == TYPE_DICTIONARY:
			return GrimItems.visual_of(off)
	return {}


func _flask_visual(you: Dictionary) -> Dictionary:
	if typeof(you.get("flaskVisual")) == TYPE_DICTIONARY:
		return you.get("flaskVisual")
	var equipment = you.get("equipment", {})
	if typeof(equipment) != TYPE_DICTIONARY:
		return {}
	for i in 5:
		var flask = equipment.get("flask%d" % (i + 1))
		if typeof(flask) != TYPE_DICTIONARY:
			continue
		var visual := GrimItems.visual_of(flask)
		if str(visual.get("socket", "")) == "pelvis" and str(visual.get("equipped", "")) != "":
			return visual
	return {}


func _sync_shots(projectiles) -> void:
	var seen := {}
	if typeof(projectiles) == TYPE_ARRAY:
		for pr in projectiles:
			if typeof(pr) != TYPE_DICTIONARY:
				continue
			var id := str(pr.get("id", ""))
			if id == "":
				continue
			seen[id] = true
			var node: Node3D = _shots.get(id)
			if node == null or not is_instance_valid(node):
				node = _make_shot(pr)
				_fx_root.add_child(node)
				_shots[id] = node
			var fly_y := float(node.get_meta("fly_y", 14.0))
			node.position = Vector3(float(pr.get("x", 0)), fly_y, float(pr.get("y", 0)))
			var vx := float(pr.get("vx", 0))
			var vy := float(pr.get("vy", 0))
			if absf(vx) + absf(vy) > 0.01:
				var along := node.global_position + Vector3(vx, 0.0, vy)
				var up := GrimSkillFx.aim_up_for(node.global_position, along)
				if bool(node.get_meta("plus_z", false)):
					node.look_at(along, up, true)
				else:
					node.look_at(along, up)
	var gone: Array = []
	for id in _shots.keys():
		if not seen.has(id):
			gone.append(id)
	for id in gone:
		var node: Node = _shots[id]
		_shots.erase(id)
		if is_instance_valid(node):
			node.queue_free()


func _make_shot(pr: Dictionary) -> Node3D:
	var custom := GrimSkillFx.make_projectile(pr)
	if custom:
		return custom
	if str(pr.get("fx", "")) == "arrow":
		var arrow := _models.instantiate("res://assets/models/fx_skeleton_arrow.glb")
		if arrow:
			arrow.scale = Vector3.ONE * 0.5
			arrow.set_meta("plus_z", true)
			var spin := GrimActor.find_anim(arrow)
			if spin:
				GrimActor.prepare_player(spin)
				var clip := GrimActor.find_clip(GrimActor.collect_anims(spin), "Spin")
				if clip != "":
					spin.play(clip)
			return arrow
	var style := str(pr.get("style", "bow"))
	var family := GrimSim.attack_family(style)
	var color := Color("#f0e2c0")
	if family == "caster":
		color = Color("#b8e0b0") if GrimSim.resolve_style(style) == "necro" else Color("#e4d8ff")
	elif str(pr.get("team", "")) == "enemy":
		color = Color("#d090ff")
	var mesh := SphereMesh.new()
	mesh.radius = 3.4 if family == "caster" else 1.8
	mesh.height = mesh.radius * 2.0
	if family == "bow" or GrimSim.resolve_style(style) == "necro" or str(pr.get("fx", "")) == "bone":
		var arrow := CylinderMesh.new()
		var necro := GrimSim.resolve_style(style) == "necro" or str(pr.get("fx", "")) == "bone"
		arrow.top_radius = 0.55 if necro else 0.35
		arrow.bottom_radius = 1.15 if necro else 0.7
		arrow.height = 12.0 if necro else 10.0
		var shaft := MeshInstance3D.new()
		shaft.mesh = arrow
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.albedo_color = color
		mat.emission_enabled = true
		mat.emission = color
		mat.emission_energy_multiplier = 2.1 if necro else 1.0
		shaft.material_override = mat
		shaft.rotation_degrees = Vector3(90, 0, 0)
		shaft.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var root := Node3D.new()
		root.add_child(shaft)
		if necro:
			var glow := MeshInstance3D.new()
			var orb := SphereMesh.new()
			orb.radius = 2.2
			orb.height = 4.4
			glow.mesh = orb
			glow.material_override = mat
			glow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			root.add_child(glow)
		return root
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	var glow := StandardMaterial3D.new()
	glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	glow.albedo_color = color
	glow.emission_enabled = true
	glow.emission = color
	glow.emission_energy_multiplier = 1.8
	inst.material_override = glow
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var bolt := Node3D.new()
	bolt.add_child(inst)
	return bolt


func _fx_clip(node: Node3D, clip_name: String, looping: bool) -> AnimationPlayer:
	var anim := GrimActor.find_anim(node)
	if anim == null:
		return null
	GrimActor.prepare_player(anim)
	var clip := GrimActor.find_clip(GrimActor.collect_anims(anim), clip_name)
	if clip == "":
		return anim
	var res := anim.get_animation(clip)
	if res:
		res.loop_mode = Animation.LOOP_LINEAR if looping else Animation.LOOP_NONE
	anim.play(clip)
	return anim


func _caster_feet(caster: String, fallback: Vector3) -> Vector3:
	if caster == "" or caster == Network.self_id:
		return Vector3(float(_ghost["x"]), 0.0, float(_ghost["y"]))
	if _actors.has("p:" + caster):
		return (_actors["p:" + caster] as Node3D).global_position
	return fallback


func _enemy_feet(target_id: String, fallback: Vector3) -> Vector3:
	if target_id != "" and _actors.has("e:" + target_id):
		return (_actors["e:" + target_id] as Node3D).global_position
	return fallback


func _drain_aim(from: Vector3, to: Vector3) -> Vector3:
	var delta := to - from
	delta.y = 0.0
	var reach := delta.length()
	if reach < 1.0:
		return to
	var dir := delta / reach
	var best := to
	var best_along := reach + 1.0
	for enemy in Network.world_state.get("enemies", []):
		if typeof(enemy) != TYPE_DICTIONARY or int(enemy.get("dead", 0)) == 1:
			continue
		var at := Vector3(float(enemy.get("x", 0)), 0.0, float(enemy.get("y", 0)))
		var offset := at - from
		offset.y = 0.0
		var along := offset.dot(dir)
		var side := absf(offset.x * dir.z - offset.z * dir.x)
		if along > 0.0 and along < reach and side < 18.0 + float(enemy.get("radius", 0)) and along < best_along:
			best = at
			best_along = along
	return best


func _bone_cage_fx(event: Dictionary) -> void:
	var caster := str(event.get("casterId", event.get("id", "")))
	var at := _caster_feet(caster, Vector3(float(event.get("x", 0)), 0.0, float(event.get("y", 0))))
	if _bone_cages.has(caster) and is_instance_valid(_bone_cages[caster].get("node")):
		(_bone_cages[caster]["node"] as Node).queue_free()
		_bone_cages.erase(caster)
	var node := _models.instantiate("res://assets/models/fx_bone_cage.glb")
	if node == null:
		GrimSkillFx.spawn(_fx_root, {"kind": "skill", "gemId": "rime_ring", "x": at.x, "y": at.z}, at, at)
		return
	_fx_root.add_child(node)
	var radius := float(event.get("radius", 28.0))
	node.scale = Vector3.ONE * (radius / 1.2)
	node.position = at
	GrimSkillFx.prepare_fx(node)
	_fx_clip(node, "Erupt", false)
	_bone_cages[caster] = {
		"node": node,
		"age": 0.0,
		"hold": float(event.get("duration", 5.0)),
		"phase": "erupt",
		"caster": caster,
	}


func _soul_drain_fx(event: Dictionary) -> void:
	var caster := str(event.get("casterId", event.get("id", "")))
	var from := _caster_feet(caster, Vector3(float(event.get("x", 0)), 0.0, float(event.get("y", 0))))
	var angle := float(event.get("angle", 0.0))
	var reach := 200.0
	var end := Vector3(float(event.get("x2", from.x + cos(angle) * reach)), 0.0, float(event.get("y2", from.z + sin(angle) * reach)))
	var beam := end
	end = _drain_aim(from, beam)
	var fresh := not (_soul_drains.has(caster) and is_instance_valid(_soul_drains[caster].get("node")))
	var node: Node3D = null
	if fresh:
		node = _models.instantiate("res://assets/models/fx_soul_drain.glb")
		if node == null:
			GrimSkillFx.spawn(_fx_root, {"kind": "skill", "gemId": "bone_volley", "x": end.x, "y": end.z}, from, end)
			return
		_fx_root.add_child(node)
		GrimSkillFx.prepare_fx(node)
		_fx_clip(node, "Drain", true)
	else:
		node = _soul_drains[caster]["node"]
	_place_drain(node, from, end)
	var channel := float(event.get("duration", 1.2))
	var left := channel if fresh else maxf(float(_soul_drains.get(caster, {}).get("left", 0.0)), 0.28)
	_soul_drains[caster] = {"node": node, "left": left, "caster": caster, "end": end, "beam": beam}


func _place_drain(node: Node3D, from: Vector3, to: Vector3) -> void:
	if node == null:
		return
	var delta := to - from
	delta.y = 0.0
	var dist := maxf(8.0, delta.length())
	var unit := 28.0 / 1.2
	node.position = from
	node.scale = Vector3(unit, unit, dist / 4.0)
	if delta.length() > 0.01:
		node.look_at(from + delta, GrimSkillFx.aim_up_for(from, from + delta), true)


func _tick_necro_fx(dt: float) -> void:
	var gone_cages: Array = []
	for caster in _bone_cages.keys():
		var row: Dictionary = _bone_cages[caster]
		var node: Node3D = row.get("node")
		if node == null or not is_instance_valid(node):
			gone_cages.append(caster)
			continue
		row["age"] = float(row.get("age", 0.0)) + dt
		node.position = _caster_feet(str(row.get("caster", caster)), node.position)
		var phase := str(row.get("phase", "erupt"))
		if phase == "erupt" and float(row["age"]) >= 0.367:
			_fx_clip(node, "Hold", true)
			row["phase"] = "hold"
			phase = "hold"
		if phase != "crumble" and float(row["age"]) >= float(row.get("hold", 5.0)):
			_fx_clip(node, "Crumble", false)
			row["phase"] = "crumble"
			phase = "crumble"
		if phase == "crumble" and float(row["age"]) >= float(row.get("hold", 5.0)) + 0.467:
			node.queue_free()
			gone_cages.append(caster)
		else:
			_bone_cages[caster] = row
	for caster in gone_cages:
		_bone_cages.erase(caster)
	var gone_drains: Array = []
	for caster in _soul_drains.keys():
		var row: Dictionary = _soul_drains[caster]
		var node: Node3D = row.get("node")
		if node == null or not is_instance_valid(node):
			gone_drains.append(caster)
			continue
		row["left"] = float(row.get("left", 0.0)) - dt
		var from := _caster_feet(str(row.get("caster", caster)), node.position)
		var beam: Vector3 = row.get("beam", row.get("end", from + Vector3(200, 0, 0)))
		var end := _drain_aim(from, beam)
		_place_drain(node, from, end)
		row["end"] = end
		row["beam"] = beam
		if float(row["left"]) <= 0.0:
			node.queue_free()
			gone_drains.append(caster)
		else:
			_soul_drains[caster] = row
	for caster in gone_drains:
		_soul_drains.erase(caster)
	var gone_curses: Array = []
	for key in _curses.keys():
		var row: Dictionary = _curses[key]
		var node: Node3D = row.get("node")
		if node == null or not is_instance_valid(node):
			gone_curses.append(key)
			continue
		row["age"] = float(row.get("age", 0.0)) + dt
		node.position = _enemy_feet(str(row.get("target", "")), node.position)
		var phase := str(row.get("phase", "apply"))
		if phase == "apply" and float(row["age"]) >= 0.467:
			_fx_clip(node, "Loop", true)
			row["phase"] = "loop"
			phase = "loop"
		if phase != "fade" and float(row["age"]) >= float(row.get("hold", 6.0)):
			_fx_clip(node, "Fade", false)
			row["phase"] = "fade"
			row["fade_at"] = float(row["age"])
			phase = "fade"
		if phase == "fade" and float(row["age"]) >= float(row.get("fade_at", row.get("hold", 6.0))) + 0.4:
			node.queue_free()
			gone_curses.append(key)
		else:
			_curses[key] = row
	for key in gone_curses:
		_curses.erase(key)
	var gone_commands: Array = []
	for caster in _grave_commands.keys():
		var row: Dictionary = _grave_commands[caster]
		var node: Node3D = row.get("node")
		if node == null or not is_instance_valid(node):
			gone_commands.append(caster)
			continue
		row["age"] = float(row.get("age", 0.0)) + dt
		node.position = _caster_feet(str(row.get("caster", caster)), node.position)
		var phase := str(row.get("phase", "command"))
		if phase == "command" and float(row["age"]) >= 0.933:
			_fx_clip(node, "Loop", true)
			row["phase"] = "loop"
			phase = "loop"
		if float(row["age"]) >= float(row.get("hold", 8.0)):
			node.queue_free()
			gone_commands.append(caster)
		else:
			_grave_commands[caster] = row
	for caster in gone_commands:
		_grave_commands.erase(caster)
	_tick_rally()


func _curse_rot_fx(event: Dictionary) -> void:
	var target := str(event.get("targetId", ""))
	var fallback := Vector3(float(event.get("x", 0)), 0.0, float(event.get("y", 0)))
	var at := _enemy_feet(target, fallback)
	var key := target if target != "" else "p:%d:%d" % [int(round(fallback.x)), int(round(fallback.z))]
	if _curses.has(key) and is_instance_valid(_curses[key].get("node")):
		(_curses[key]["node"] as Node).queue_free()
		_curses.erase(key)
	var node := _models.instantiate("res://assets/models/fx_curse_of_rot.glb")
	if node == null:
		GrimSkillFx.spawn(_fx_root, {"kind": "skill", "gemId": "bone_volley", "x": at.x, "y": at.z}, at, at)
		return
	_fx_root.add_child(node)
	var radius := float(event.get("radius", 28.0))
	node.scale = Vector3.ONE * (radius / 1.0)
	node.position = at
	GrimSkillFx.prepare_fx(node)
	_fx_clip(node, "Apply", false)
	_curses[key] = {
		"node": node,
		"age": 0.0,
		"hold": float(event.get("duration", 6.0)),
		"phase": "apply",
		"target": target,
	}


func _grave_command_fx(event: Dictionary) -> void:
	var caster := str(event.get("casterId", event.get("id", "")))
	var at := _caster_feet(caster, Vector3(float(event.get("x", 0)), 0.0, float(event.get("y", 0))))
	if _grave_commands.has(caster) and is_instance_valid(_grave_commands[caster].get("node")):
		(_grave_commands[caster]["node"] as Node).queue_free()
		_grave_commands.erase(caster)
	var node := _models.instantiate("res://assets/models/fx_grave_command.glb")
	if node == null:
		GrimSkillFx.spawn(_fx_root, {"kind": "skill", "gemId": "call_skeleton", "x": at.x, "y": at.z}, at, at)
		return
	_fx_root.add_child(node)
	var radius := float(event.get("radius", 32.0))
	node.scale = Vector3.ONE * (radius / 1.0)
	node.position = at
	GrimSkillFx.prepare_fx(node)
	_fx_clip(node, "Command", false)
	_grave_commands[caster] = {
		"node": node,
		"age": 0.0,
		"hold": float(event.get("duration", 8.0)),
		"phase": "command",
		"caster": caster,
	}


func _rally_minion(id: String, actor: Node3D) -> void:
	if actor == null:
		return
	var ring: MeshInstance3D = _rally_rings.get(id)
	if ring == null or not is_instance_valid(ring):
		ring = MeshInstance3D.new()
		var mesh := TorusMesh.new()
		mesh.inner_radius = 8.0
		mesh.outer_radius = 11.0
		ring.mesh = mesh
		var glow := StandardMaterial3D.new()
		glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		glow.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		glow.albedo_color = Color(0.42, 0.72, 0.38, 0.55)
		glow.emission_enabled = true
		glow.emission = Color("#6a9848")
		glow.emission_energy_multiplier = 1.4
		glow.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
		ring.material_override = glow
		ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		ring.rotation.x = PI * 0.5
		_fx_root.add_child(ring)
		_rally_rings[id] = ring
	ring.position = actor.global_position + Vector3(0, 0.4, 0)
	ring.visible = true


func _drop_rally(id: String) -> void:
	if not _rally_rings.has(id):
		return
	var ring = _rally_rings[id]
	if is_instance_valid(ring):
		ring.queue_free()
	_rally_rings.erase(id)


func _tick_rally() -> void:
	var gone: Array = []
	for id in _rally_rings.keys():
		var ring: MeshInstance3D = _rally_rings[id]
		if ring == null or not is_instance_valid(ring):
			gone.append(id)
			continue
		if _actors.has(id) and is_instance_valid(_actors[id]):
			ring.position = (_actors[id] as Node3D).global_position + Vector3(0, 0.4, 0)
		else:
			ring.queue_free()
			gone.append(id)
	for id in gone:
		_rally_rings.erase(id)


func _charnel_fx(at: Vector3, radius: float) -> void:
	if radius <= 24.0:
		return
	var node := _models.instantiate("res://assets/models/fx_charnel_detonation.glb")
	if node == null:
		GrimSkillFx.spawn_charnel_fallback(_fx_root, at, radius)
		return
	_fx_root.add_child(node)
	node.position = at
	node.scale = Vector3.ONE * (radius / 2.35)
	GrimSkillFx.prepare_fx(node)
	var anim := GrimActor.find_anim(node)
	if anim:
		GrimActor.prepare_player(anim)
		var clip := GrimActor.find_clip(GrimActor.collect_anims(anim), "Detonate")
		if clip != "":
			anim.play(clip)
	get_tree().create_timer(1.05).timeout.connect(func():
		if is_instance_valid(node):
			node.queue_free()
	)


func _rise_fx(at: Vector3, key: String, minion_kind: String = "") -> void:
	if key != "" and _risen.has(key):
		return
	if key != "":
		_risen[key] = true
	var golem := minion_kind == "golem"
	var path := "res://assets/models/fx_bone_golem_spawn.glb" if golem else "res://assets/models/fx_skeleton_spawn.glb"
	var node := _models.instantiate(path)
	if node == null:
		GrimSkillFx.spawn_rise(_fx_root, at)
		return
	_fx_root.add_child(node)
	node.position = at
	node.scale = Vector3.ONE * (22.0 if golem else 18.0)
	GrimSkillFx.prepare_fx(node)
	var anim := GrimActor.find_anim(node)
	if anim:
		GrimActor.prepare_player(anim)
		var clip := GrimActor.find_clip(GrimActor.collect_anims(anim), "Spawn" if golem else "Spawn_FX")
		if clip != "":
			anim.play(clip)
	var hold := 1.45 if golem else 1.35
	get_tree().create_timer(hold).timeout.connect(func():
		if is_instance_valid(node):
			node.queue_free()
		if key != "":
			_risen.erase(key)
	)


func _play_skill_event(event: Dictionary) -> void:
	var caster := str(event.get("casterId", event.get("id", event.get("ownerId", ""))))
	var origin := Vector3(float(_ghost["x"]), 0.0, float(_ghost["y"]))
	var actor: GrimActor = null
	if caster == "" or caster == Network.self_id:
		actor = _actors.get("you")
	elif _actors.has("p:" + caster):
		actor = _actors["p:" + caster]
	if actor:
		origin = actor.global_position
		if str(event.get("kind", "")) == "skill" or str(event.get("kind", "")) == "skillCast":
			var gem := str(event.get("gemId", ""))
			var rain_land := gem == "arrow_rain" and float(event.get("radius", 0.0)) > 0.0
			var gale_tick := (gem == "razor_gale" or gem == "thousand_cuts") and event.has("radius")
			var pitch_tick := gem == "pitch_arrow" and float(event.get("radius", 0.0)) > 0.0
			var bounce_tick := gem == "ricochet_shot" and event.has("x2")
			var star_land := gem == "falling_star" and float(event.get("radius", 0.0)) > 0.0
			var beam_tick := gem == "scorching_beam" and event.has("x2")
			if not rain_land and not gale_tick and not pitch_tick and not bounce_tick and not star_land and not beam_tick:
				actor.play_skill(gem, str(event.get("style", Network.you.get("style", "sword"))), float(event.get("attackRate", 1.0)))
	if str(event.get("kind", "")) == "skill" and str(event.get("gemId", "")) == "ram_charge" and event.has("x") and event.has("y"):
		if caster == "" or caster == Network.self_id:
			_ghost["x"] = float(event.get("x", _ghost["x"]))
			_ghost["y"] = float(event.get("y", _ghost["y"]))
			if actor:
				actor.set_feet(float(_ghost["x"]), float(_ghost["y"]), float(Network.you.get("facing", _aim)))
				origin = actor.global_position
	var aim := _aim_point if _aim_point != Vector2.ZERO else Vector2(origin.x, origin.z)
	if event.has("x") and event.has("y"):
		aim = Vector2(float(event.get("x", aim.x)), float(event.get("y", aim.y)))
	GrimSkillFx.spawn(_fx_root, event, origin, Vector3(aim.x, 0.0, aim.y), actor)


func _enemy(id: String) -> Dictionary:
	for enemy in Network.world_state.get("enemies", []):
		if typeof(enemy) == TYPE_DICTIONARY and str(enemy.get("id", "")) == id:
			return enemy
	return {}


func _unhandled_input(event: InputEvent) -> void:
	if _hud != null and _hud.blocks_world() and (event is InputEventMouseMotion or event is InputEventMouseButton):
		return
	if event is InputEventMouseMotion:
		_aim_point = _ground_at(event.position)
		return
	if event is InputEventMouseButton and event.pressed and (event.button_index == MOUSE_BUTTON_WHEEL_UP or event.button_index == MOUSE_BUTTON_WHEEL_DOWN):
		if _hud.blocks_world():
			return
		var step := GameData.CAM_ZOOM_STEP if event.button_index == MOUSE_BUTTON_WHEEL_DOWN else 1.0 / GameData.CAM_ZOOM_STEP
		_zoom_target = clampf(_zoom_target * step, GameData.CAM_ZOOM_MIN, GameData.CAM_ZOOM_MAX)
		return
	if _hud.blocks_world() and event is InputEventMouseButton:
		return
	if event is InputEventMouseButton:
		if event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
			_click_left(event.position)
			_send_input(Network.you)
		elif event.button_index == MOUSE_BUTTON_RIGHT:
			_rmb_held = event.pressed
			if event.pressed:
				_focus_id = ""
				if _slot_has_gem(4):
					_cast_slot(4)
					_rmb_cd = 0.14
				else:
					_attack_held = true
					_send_input(Network.you)
			elif not event.pressed and not _slot_has_gem(4):
				_attack_held = false
				_send_input(Network.you)
		return
	if event is InputEventKey:
		_key(event)


func _key(event: InputEventKey) -> void:
	var down := event.pressed
	var typing: bool = bool(_hud.is_typing())
	match event.keycode:
		KEY_W, KEY_UP:
			if not typing and (not down or not _hud.blocks_world()):
				_keys["w"] = down
				if down:
					_clear_click()
		KEY_S, KEY_DOWN:
			if not typing and (not down or not _hud.blocks_world()):
				_keys["s"] = down
				if down:
					_clear_click()
		KEY_A, KEY_LEFT:
			if not typing and (not down or not _hud.blocks_world()):
				_keys["a"] = down
				if down:
					_clear_click()
		KEY_D, KEY_RIGHT:
			if not typing and (not down or not _hud.blocks_world()):
				_keys["d"] = down
				if down:
					_clear_click()
		KEY_SPACE:
			if not typing and (not down or not _hud.blocks_world()):
				_attack_held = down
				_send_input(Network.you)
		KEY_ESCAPE:
			if down:
				_clear_click()
				if _hud.is_typing():
					_hud.release_chat()
				else:
					_hud.close_panels()
		KEY_I:
			if down and not event.echo and not typing:
				_hud.toggle_inventory()
		KEY_P:
			if down and not event.echo and not typing:
				_hud.toggle_tree()
		KEY_ENTER, KEY_KP_ENTER:
			if down and not event.echo and not typing and _hud.has_method("chat_hidden") and not _hud.chat_hidden():
				_hud.focus_chat()
		KEY_E:
			if down and not event.echo and not typing:
				_press_loot()
		KEY_F:
			if down and not event.echo and not typing:
				_press_talk()
		KEY_B:
			if down and not event.echo and not typing:
				Network.send_msg({"type": "townPortal"})
		KEY_M:
			if down and not event.echo and not typing and _hud.has_method("toggle_minimap"):
				_hud.toggle_minimap()
		KEY_TAB:
			if down and not event.echo and not typing and _hud.has_method("toggle_minimap_overlay"):
				_hud.toggle_minimap_overlay()
		KEY_EQUAL, KEY_PLUS, KEY_KP_ADD:
			if down and not event.echo and not typing and _hud.has_method("nudge_minimap_zoom"):
				_hud.nudge_minimap_zoom(1.15)
		KEY_MINUS, KEY_KP_SUBTRACT:
			if down and not event.echo and not typing and _hud.has_method("nudge_minimap_zoom"):
				_hud.nudge_minimap_zoom(1.0 / 1.15)
		KEY_1, KEY_2, KEY_3, KEY_4, KEY_5:
			if down and not event.echo and not typing:
				Network.send_msg({"type": "useFlask", "slot": "flask%d" % (int(event.keycode) - KEY_1 + 1)})
		KEY_Q:
			if down and not event.echo and not typing:
				_cast_slot(0)
		KEY_R:
			if down and not event.echo and not typing:
				_cast_slot(1)
		KEY_T:
			if down and not event.echo and not typing:
				_cast_slot(2)
		KEY_G:
			if down and not event.echo and not typing:
				_cast_slot(3)
		KEY_F8:
			if down and not event.echo and _hud and _hud.has_method("toggle_fps_debug"):
				_hud.toggle_fps_debug()
		KEY_F1, KEY_F2, KEY_F3, KEY_F4, KEY_F5:
			if down and not event.echo:
				Network.send_msg({"type": "useFlask", "slot": "flask%d" % (int(event.keycode) - KEY_F1 + 1)})


func _clear_click() -> void:
	_move_to = null
	_focus_id = ""
	_pickup_hold = ""
	_pickup_hold_t = 0.0


func _click_left(screen: Vector2) -> void:
	if bool(Network.you.get("dead", false)):
		return
	var ground := _ground_at(screen)
	_aim_point = ground
	var enemy := _pick_enemy(screen, ground)
	if not enemy.is_empty():
		_focus_id = str(enemy.get("id", ""))
		_move_to = null
		return
	var portal := _pick_portal(ground)
	if not portal.is_empty():
		_focus_id = ""
		_begin_portal(portal)
		return
	var npc := _pick_npc(ground)
	if not npc.is_empty():
		_focus_id = ""
		_interact = true
		_move_to = Vector2(float(npc.get("x", 0)), float(npc.get("y", 0)))
		return
	var drop := _pick_drop(screen, ground)
	if not drop.is_empty():
		_begin_pickup(drop)
		return
	_focus_id = ""
	_move_to = ground


func _press_loot() -> void:
	var best: Dictionary = {}
	var best_d := 220.0
	var here := Vector2(float(_ghost["x"]), float(_ghost["y"]))
	for id in _drops.keys():
		var node: Node = _drops[id]
		if not is_instance_valid(node):
			continue
		var drop: Dictionary = node.get_meta("drop", {})
		var d := here.distance_to(Vector2(float(drop.get("x", 0)), float(drop.get("y", 0))))
		if d < best_d:
			best_d = d
			best = drop
	if best.is_empty():
		_pickup = "nearest"
		return
	_begin_pickup(best)


func _press_talk() -> void:
	var portal := _nearest_portal(64.0)
	if not portal.is_empty():
		_begin_portal(portal)
		return
	_interact = true
	var best: Dictionary = {}
	var best_d := INF
	var here := Vector2(float(_ghost["x"]), float(_ghost["y"]))
	for npc in Network.map_data.get("npcs", []):
		if typeof(npc) != TYPE_DICTIONARY:
			continue
		var d := here.distance_to(Vector2(float(npc.get("x", 0)), float(npc.get("y", 0))))
		if d < best_d:
			best_d = d
			best = npc
	if not best.is_empty() and best_d > 48.0:
		_focus_id = ""
		_move_to = Vector2(float(best.get("x", 0)), float(best.get("y", 0)))


func _pick_enemy(screen: Vector2, ground: Vector2) -> Dictionary:
	var best: Dictionary = {}
	var best_d := 1.0e9
	var view_h := get_viewport().get_visible_rect().size.y
	var pixel_scale := clampf(view_h / 900.0, 0.75, 1.6)
	for enemy in Network.world_state.get("enemies", []):
		if typeof(enemy) != TYPE_DICTIONARY:
			continue
		var height := 40.0 * float(enemy.get("scale", 1.0))
		if int(enemy.get("boss", 0)) == 1:
			height = maxf(height, 70.0)
		elif str(enemy.get("kind", "")) == "grave_rat":
			height = 14.0
		var feet := Vector3(float(enemy.get("x", 0)), 0.0, float(enemy.get("y", 0)))
		var body := Vector3(float(enemy.get("x", 0)), height * 0.55, float(enemy.get("y", 0)))
		if _camera.is_position_behind(feet) and _camera.is_position_behind(body):
			continue
		var feet_s := _camera.unproject_position(feet)
		var body_s := _camera.unproject_position(body)
		var screen_d := minf(feet_s.distance_to(screen), body_s.distance_to(screen))
		var ground_d := ground.distance_to(Vector2(float(enemy.get("x", 0)), float(enemy.get("y", 0))))
		var limit := (64.0 if int(enemy.get("boss", 0)) == 1 else 46.0) * pixel_scale
		var score := screen_d
		if ground_d < float(enemy.get("radius", 12.0)) + 22.0:
			score = minf(score, ground_d * 1.4)
		if score < limit and score < best_d:
			best_d = score
			best = enemy
	return best


func _sync_portals(list) -> void:
	var seen := {}
	if typeof(list) == TYPE_ARRAY:
		for portal in list:
			if typeof(portal) != TYPE_DICTIONARY:
				continue
			var id := str(portal.get("id", ""))
			if id == "":
				continue
			seen[id] = true
			var node: GrimTownPortal = _portals.get(id) as GrimTownPortal
			if node == null or not is_instance_valid(node):
				node = GrimTownPortal.new()
				node.setup(id, str(portal.get("label", "Portal")))
				_fx_root.add_child(node)
				_portals[id] = node
			node.position = Vector3(float(portal.get("x", 0)), 0.0, float(portal.get("y", 0)))
			node.set_label(str(portal.get("label", "Portal")))
			node.set_hover(id == _hover_portal)
	var stale: Array = []
	for id in _portals.keys():
		if not seen.has(id):
			stale.append(id)
	for id in stale:
		var node: Node = _portals[id]
		_portals.erase(id)
		if is_instance_valid(node):
			node.queue_free()
	if _portal_hold != "":
		var held := _nearest_portal(64.0)
		if not held.is_empty() and str(held.get("id", "")) == _portal_hold:
			Network.send_msg({"type": "usePortal", "id": _portal_hold})
			_portal_hold = ""
			_move_to = null


func _pick_portal(ground: Vector2) -> Dictionary:
	var best: Dictionary = {}
	var best_d := 28.0
	for portal in Network.world_state.get("portals", []):
		if typeof(portal) != TYPE_DICTIONARY:
			continue
		var d := ground.distance_to(Vector2(float(portal.get("x", 0)), float(portal.get("y", 0))))
		if d < best_d:
			best_d = d
			best = portal
	_hover_portal = str(best.get("id", ""))
	return best


func _nearest_portal(limit: float) -> Dictionary:
	var best: Dictionary = {}
	var best_d := limit
	var here := Vector2(float(_ghost["x"]), float(_ghost["y"]))
	for portal in Network.world_state.get("portals", []):
		if typeof(portal) != TYPE_DICTIONARY:
			continue
		var d := here.distance_to(Vector2(float(portal.get("x", 0)), float(portal.get("y", 0))))
		if d < best_d:
			best_d = d
			best = portal
	return best


func _begin_portal(portal: Dictionary) -> void:
	var here := Vector2(float(_ghost["x"]), float(_ghost["y"]))
	var at := Vector2(float(portal.get("x", 0)), float(portal.get("y", 0)))
	_portal_hold = str(portal.get("id", ""))
	if here.distance_to(at) <= 64.0:
		Network.send_msg({"type": "usePortal", "id": _portal_hold})
		_portal_hold = ""
		_move_to = null
		return
	_move_to = at


func _pick_npc(ground: Vector2) -> Dictionary:
	var best: Dictionary = {}
	var best_d := 28.0
	for npc in Network.map_data.get("npcs", []):
		if typeof(npc) != TYPE_DICTIONARY:
			continue
		var d := ground.distance_to(Vector2(float(npc.get("x", 0)), float(npc.get("y", 0))))
		if d < best_d:
			best_d = d
			best = npc
	return best


func _begin_pickup_id(drop_id: String) -> void:
	if _drops.has(drop_id) and is_instance_valid(_drops[drop_id]):
		var drop: Dictionary = (_drops[drop_id] as Node).get_meta("drop", {})
		if not drop.is_empty():
			_begin_pickup(drop)
			_send_input(Network.you)
			return
	_pickup = drop_id
	_pickup_hold = drop_id
	_pickup_hold_t = 6.0
	_send_input(Network.you)


func _begin_pickup(drop: Dictionary) -> void:
	_focus_id = ""
	var drop_id := str(drop.get("id", ""))
	_pickup = drop_id
	_pickup_hold = drop_id
	_pickup_hold_t = 6.0
	var spot := Vector2(float(drop.get("x", 0)), float(drop.get("y", 0)))
	var here := Vector2(float(_ghost["x"]), float(_ghost["y"]))
	if spot.distance_to(here) > GrimSim.PICKUP_RANGE - 6.0:
		_move_to = spot
	else:
		_move_to = null


func _tick_pickup_hold(dt: float) -> void:
	if _pickup_hold == "":
		return
	_pickup_hold_t = maxf(0.0, _pickup_hold_t - dt)
	if _pickup_hold_t <= 0.0 or not _drops.has(_pickup_hold):
		_pickup_hold = ""
		return
	var node: Node = _drops[_pickup_hold]
	if not is_instance_valid(node):
		_pickup_hold = ""
		return
	var drop: Dictionary = node.get_meta("drop", {})
	var spot := Vector2(float(drop.get("x", 0)), float(drop.get("y", 0)))
	var here := Vector2(float(_ghost["x"]), float(_ghost["y"]))
	if spot.distance_to(here) > GrimSim.PICKUP_RANGE - 6.0:
		_move_to = spot
	elif _move_to is Vector2 and (_move_to as Vector2).distance_to(spot) < 8.0:
		_move_to = null


func _pick_drop(screen: Vector2, ground: Vector2) -> Dictionary:
	var best: Dictionary = {}
	var best_d := 1.0e9
	var view_h := get_viewport().get_visible_rect().size.y
	var pixel_scale := clampf(view_h / 900.0, 0.75, 1.6)
	for id in _drops.keys():
		var node: Node = _drops[id]
		if not is_instance_valid(node):
			continue
		var drop: Dictionary = node.get_meta("drop", {})
		var rarity := str(drop.get("rarity", "common"))
		var tall := GameData.beam_height(rarity)
		var feet := Vector3(float(drop.get("x", 0)), 0.0, float(drop.get("y", 0)))
		var tip := Vector3(float(drop.get("x", 0)), tall, float(drop.get("y", 0)))
		if _camera.is_position_behind(feet) and _camera.is_position_behind(tip):
			continue
		var feet_s := _camera.unproject_position(feet)
		var tip_s := _camera.unproject_position(tip)
		var min_y := minf(feet_s.y, tip_s.y) - 18.0 * pixel_scale
		var max_y := maxf(feet_s.y, tip_s.y) + 16.0 * pixel_scale
		var dx := absf(screen.x - feet_s.x)
		var ground_d := ground.distance_to(Vector2(float(drop.get("x", 0)), float(drop.get("y", 0))))
		var on_beam := dx < 28.0 * pixel_scale and screen.y >= min_y and screen.y <= max_y
		if on_beam or ground_d < 36.0:
			var score := dx + ground_d * 0.15
			if score < best_d:
				best_d = score
				best = drop
	return best


func _ground_at(screen: Vector2) -> Vector2:
	var origin := _camera.project_ray_origin(screen)
	var dir := _camera.project_ray_normal(screen)
	if absf(dir.y) < 0.00001:
		return Vector2(origin.x, origin.z)
	var t := -origin.y / dir.y
	if t < 0.0:
		return Vector2(float(_ghost["x"]), float(_ghost["y"]))
	var hit := origin + dir * t
	return Vector2(hit.x, hit.z)


func _follow_camera(dt: float) -> void:
	if not _ghost_ready:
		return
	var focus := Vector2(float(_ghost["x"]), float(_ghost["y"]))
	var k := 1.0 if _snap_cam or dt <= 0.0 else minf(1.0, dt * 8.0)
	_cam = _cam.lerp(focus, k)
	_snap_cam = false
	_zoom = lerpf(_zoom, _zoom_target, 1.0 if dt <= 0.0 else minf(1.0, dt * 10.0))
	var dist := GameData.CAM_DIST_WILD
	if str(Network.map_data.get("art", "")) == "kit" or _zone_id == "grimhaven":
		dist = GameData.CAM_DIST_TOWN
	dist *= _zoom
	_sun.directional_shadow_max_distance = clampf(dist * 1.15, 420.0, 640.0)
	_camera.far = maxf(2200.0, dist * 4.2)
	_camera.fov = GameData.CAM_FOV
	var eye := GrimSim.camera_eye()
	var look := Vector3(_cam.x, 0.0, _cam.y)
	if _shake > 0.0:
		var punch := minf(1.0, _shake / 0.18)
		var t := Time.get_ticks_msec() / 1000.0
		look.x += sin(t * 46.0) * 4.0 * punch
		look.z += cos(t * 38.0) * 3.0 * punch
	_camera.global_position = look + eye * dist
	_camera.look_at(look, Vector3.UP)


func _find_south_gate(root: Node) -> Node3D:
	if root == null:
		return null
	if root is Node3D and root.has_meta("south_gate"):
		return root as Node3D
	for child in root.get_children():
		var found := _find_south_gate(child)
		if found:
			return found
	return null


func _south_gate_opacity(player: Vector2, gate: Vector2) -> float:
	var dist := player.distance_to(gate)
	if player.y > gate.y + 36.0 or dist >= 260.0:
		return 1.0
	if dist <= 88.0:
		return 0.16
	var t := (dist - 88.0) / 172.0
	return 0.16 + 0.84 * t


func _set_gate_opacity(node: Node, opacity: float) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh:
			for i in mesh_node.mesh.get_surface_count():
				var mat := mesh_node.get_active_material(i)
				if mat is BaseMaterial3D:
					var copy := mat as BaseMaterial3D
					if opacity >= 0.999:
						copy.transparency = BaseMaterial3D.TRANSPARENCY_DISABLED
						copy.albedo_color.a = 1.0
						copy.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_OPAQUE_ONLY
					else:
						copy.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
						copy.albedo_color.a = opacity
						copy.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_ALWAYS
					mesh_node.set_surface_override_material(i, copy)
		mesh_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if opacity < 0.999 else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	for child in node.get_children():
		_set_gate_opacity(child, opacity)


func _fade_south_gate() -> void:
	if _south_gate == null or not _ghost_ready:
		return
	if str(Network.map_data.get("art", "")) != "graveyard":
		return
	var gate := Vector2(_south_gate.global_position.x, _south_gate.global_position.z)
	var player := Vector2(float(_ghost["x"]), float(_ghost["y"]))
	_set_gate_opacity(_south_gate, _south_gate_opacity(player, gate))


func _apply_mood(zone_id: String, art: String) -> void:
	GameData.apply_zone_look(_env.environment, _sun, _fill, zone_id, art)


func _floater(x: float, y: float, text: String, color: Color, height: float) -> void:
	if text == "":
		return
	var label := Label3D.new()
	label.text = text
	label.modulate = color
	label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	label.no_depth_test = true
	label.outline_size = 10
	label.font_size = 72
	label.pixel_size = 0.020
	label.position = Vector3(x, height, y)
	label.scale = Vector3(1.28, 1.28, 1.28)
	if GameData.font:
		label.font = GameData.font
	_fx_root.add_child(label)
	_floaters.append({"node": label, "age": 0.0})


func _tick_drop_glow() -> void:
	var now := Time.get_ticks_msec() / 1000.0
	for id in _drops.keys():
		var node: Node = _drops[id]
		if is_instance_valid(node) and node.has_meta("glow"):
			GrimUniques.apply_glow(node.get_meta("glow"), now)


func _tick_floaters(dt: float) -> void:
	var keep: Array = []
	for entry in _floaters:
		entry["age"] = float(entry["age"]) + dt
		var node: Label3D = entry["node"]
		if not is_instance_valid(node):
			continue
		node.position.y += 28.0 * dt
		var age := float(entry["age"])
		var pop := 1.0 + maxf(0.0, 0.28 - age) * 1.1
		node.scale = Vector3(pop, pop, pop)
		var life := 1.0 - age / 0.95
		node.modulate.a = clampf(life, 0.0, 1.0)
		if age < 0.95:
			keep.append(entry)
		else:
			node.queue_free()
	_floaters = keep


func _queue_hit(x: float, y: float, amount: String) -> void:
	if _hold_local_hit(x, y):
		_held_hits.append({"x": x, "y": y, "amount": amount})
		return
	_land_hit(x, y, amount)


func _hold_local_hit(x: float, y: float) -> bool:
	if not _actors.has("you"):
		return false
	var you: GrimActor = _actors["you"]
	if you == null or not is_instance_valid(you) or not you.is_swinging() or you.swing_impact_due():
		return false
	return Vector2(you.global_position.x, you.global_position.z).distance_to(Vector2(x, y)) < 92.0


func _flush_held_hits(dt: float) -> void:
	if _held_hits.is_empty():
		_held_hit_age = 0.0
		return
	_held_hit_age += dt
	var you: GrimActor = _actors.get("you") as GrimActor
	var due := you == null or not is_instance_valid(you) or not you.is_swinging() or you.swing_impact_due() or _held_hit_age >= 0.55
	if not due:
		return
	for hit in _held_hits:
		_land_hit(float(hit.get("x", 0)), float(hit.get("y", 0)), str(hit.get("amount", "")))
	_held_hits.clear()
	_held_hit_age = 0.0


func _land_hit(x: float, y: float, amount: String) -> void:
	_floater(x, y, amount, Color("#f4e2a8"), 26.0)
	_blood(x, y, false)
	_spark(x, y)
	AudioManager.play_hit()
	_shake = maxf(_shake, 0.16)
	var struck := _actor_near(x, y)
	if struck:
		struck.flash_hit()
		_blood_pool(struck.global_position.x, struck.global_position.z)


func _actor_near(x: float, y: float) -> GrimActor:
	var best: GrimActor = null
	var best_d := 46.0
	for id in _actors.keys():
		var key := str(id)
		if not key.begins_with("e:") and not key.begins_with("m:"):
			continue
		var actor: GrimActor = _actors[id]
		if actor == null or not is_instance_valid(actor):
			continue
		var dist := Vector2(actor.global_position.x, actor.global_position.z).distance_to(Vector2(x, y))
		if dist < best_d:
			best_d = dist
			best = actor
	return best


func _note_hit(id: String, actor: GrimActor, hp: float) -> void:
	if _hp_seen.has(id) and hp < float(_hp_seen[id]) - 0.05 and not actor.flashed_recently():
		if not _hold_local_hit(actor.global_position.x, actor.global_position.z):
			actor.flash_hit()
			_spark(actor.global_position.x, actor.global_position.z)
	_hp_seen[id] = hp


func _spark(x: float, y: float) -> void:
	for i in 8:
		var bit := MeshInstance3D.new()
		var mesh := SphereMesh.new()
		mesh.radius = 0.72 + float(i % 3) * 0.22
		mesh.height = mesh.radius * 2.0
		bit.mesh = mesh
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.albedo_color = Color("#f6e2b8")
		mat.emission_enabled = true
		mat.emission = Color("#f6e2b8")
		mat.emission_energy_multiplier = 1.15
		bit.material_override = mat
		bit.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var ang := float(i) * 0.78 + randf() * 0.3
		bit.position = Vector3(x, 13.0, y)
		_fx_root.add_child(bit)
		_sprays.append({
			"node": bit,
			"age": 0.0,
			"vx": cos(ang) * 22.0,
			"vz": sin(ang) * 22.0,
			"vy": 20.0 + float(i),
		})


func _blood(x: float, y: float, hurt: bool) -> void:
	var color := Color("#c43a32") if hurt else Color("#7a1412")
	for i in 9:
		var bit := MeshInstance3D.new()
		var mesh := SphereMesh.new()
		mesh.radius = 1.45 + float(i % 3) * 0.45
		mesh.height = mesh.radius * 2.0
		bit.mesh = mesh
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.albedo_color = color
		mat.emission_enabled = true
		mat.emission = color
		mat.emission_energy_multiplier = 0.42
		bit.material_override = mat
		bit.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var ang := float(i) * 0.9 + randf() * 0.4
		bit.position = Vector3(x, 10.0 + float(i % 3), y)
		_fx_root.add_child(bit)
		_sprays.append({
			"node": bit,
			"age": 0.0,
			"vx": cos(ang) * (18.0 + float(i) * 2.0),
			"vz": sin(ang) * (18.0 + float(i) * 2.0),
			"vy": 22.0 + float(i) * 1.4,
		})


func _blood_pool(x: float, y: float) -> void:
	var pool := MeshInstance3D.new()
	var mesh := CylinderMesh.new()
	mesh.top_radius = 6.2
	mesh.bottom_radius = 6.8
	mesh.height = 0.08
	pool.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(0.16, 0.02, 0.02, 0.62)
	pool.material_override = mat
	pool.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	pool.position = Vector3(x, 0.25, y)
	_fx_root.add_child(pool)
	_sprays.append({"node": pool, "age": 0.0, "vx": 0.0, "vz": 0.0, "vy": 0.0, "pool": true})


func _tick_sprays(dt: float) -> void:
	var keep: Array = []
	for entry in _sprays:
		entry["age"] = float(entry["age"]) + dt
		var node: MeshInstance3D = entry["node"]
		if not is_instance_valid(node):
			continue
		var pool := bool(entry.get("pool", false))
		if not pool:
			entry["vy"] = float(entry["vy"]) - 70.0 * dt
			node.position.x += float(entry["vx"]) * dt
			node.position.z += float(entry["vz"]) * dt
			node.position.y = maxf(1.2, node.position.y + float(entry["vy"]) * dt)
		var life := 1.15 if pool else 0.46
		var mat := node.material_override as StandardMaterial3D
		if mat:
			mat.albedo_color.a = clampf(1.0 - float(entry["age"]) / life, 0.0, 1.0)
			mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		if float(entry["age"]) < life:
			keep.append(entry)
		else:
			node.queue_free()
	_sprays = keep


func _ring(color: Color, radius: float) -> MeshInstance3D:
	var mesh := TorusMesh.new()
	mesh.inner_radius = radius * 0.75
	mesh.outer_radius = radius
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = color
	mat.emission_enabled = true
	mat.emission = color
	inst.material_override = mat
	inst.rotation.x = PI * 0.5
	return inst


func _enter_copy(zone_name: String) -> String:
	var place := zone_name.strip_edges()
	if place == "":
		place = "Grimhaven"
	return "Entering %s..." % place


func _build_veil() -> void:
	_veil = CanvasLayer.new()
	_veil.name = "ZoneVeil"
	_veil.layer = 8
	add_child(_veil)
	_veil_fill = ColorRect.new()
	_veil_fill.name = "Fill"
	_veil_fill.color = Color("#120e0c")
	_veil_fill.set_anchors_preset(Control.PRESET_FULL_RECT)
	_veil_fill.mouse_filter = Control.MOUSE_FILTER_STOP
	_veil.add_child(_veil_fill)
	_veil_label = Label.new()
	_veil_label.name = "Status"
	_veil_label.text = "Entering Grimhaven..."
	_veil_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_veil_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_veil_label.set_anchors_preset(Control.PRESET_FULL_RECT)
	_veil_label.modulate = Color("#e4c56a")
	GameData.apply_font(_veil_label, 28)
	_veil_fill.add_child(_veil_label)


func _show_veil(text: String) -> void:
	_veil_token += 1
	if _veil == null:
		_build_veil()
	_veil.visible = true
	if _veil_fill:
		_veil_fill.modulate.a = 1.0
		_veil_fill.mouse_filter = Control.MOUSE_FILTER_STOP
	if _veil_label:
		_veil_label.text = text
		_veil_label.modulate.a = 1.0


func _reveal_zone() -> void:
	if not _zone_ready or _veil == null:
		return
	var token := _veil_token
	get_tree().create_timer(0.12).timeout.connect(func():
		if token != _veil_token or _veil == null:
			return
		_fade_veil()
	, CONNECT_ONE_SHOT)


func _fade_veil() -> void:
	if _veil == null or _veil_fill == null:
		return
	_veil_fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var tween := create_tween()
	tween.tween_property(_veil_fill, "modulate:a", 0.0, 0.38)
	tween.tween_callback(func():
		if _veil:
			_veil.visible = false
		if _veil_fill:
			_veil_fill.modulate.a = 1.0
	)


func zone_veil_visible() -> bool:
	return _veil != null and _veil.visible and _veil_fill != null and _veil_fill.modulate.a > 0.05


func zone_veil_text() -> String:
	return _veil_label.text if _veil_label else ""


func _go(path: String) -> void:
	if _leaving:
		return
	_leaving = true
	get_tree().call_deferred("change_scene_to_file", path)


func _go_login() -> void:
	_go("res://scenes/login.tscn")
