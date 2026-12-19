class_name GrimActor
extends Node3D

var actor_id := ""
var model_yaw := 0.0
var height := 40.0
var display_name := ""
var _visual: Node3D
var _anim: AnimationPlayer
var _anims: PackedStringArray = PackedStringArray()
var _clip := ""
var _from := Vector3.ZERO
var _to := Vector3.ZERO
var _blend := 1.0
var _facing := 0.0
var _facing_target := 0.0
var _bar_fill: MeshInstance3D
var _name_label: Label3D
var _local := false


func setup(look: Dictionary, title: String, models: GrimModels) -> void:
	height = float(look.get("height", 40.0))
	model_yaw = float(look.get("yaw", 0.0))
	display_name = title
	_visual = models.spawn_look(look)
	add_child(_visual)
	_anim = _find_anim(_visual)
	if _anim:
		_anims = _collect_anims(_anim)
	_name_label = Label3D.new()
	_name_label.text = title
	_name_label.font_size = 48
	_name_label.pixel_size = 0.012
	_name_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_name_label.no_depth_test = true
	_name_label.outline_size = 8
	_name_label.modulate = Color("#f3e6c8")
	_name_label.position = Vector3(0, height + 6.0, 0)
	if GameData.font:
		_name_label.font = GameData.font
	add_child(_name_label)
	_build_bar()
	_play("idle", true)


func set_title(title: String, color: Color = Color("#f3e6c8")) -> void:
	display_name = title
	if _name_label:
		_name_label.text = title
		_name_label.modulate = color


func set_bar(ratio: float, color: Color) -> void:
	if _bar_fill == null:
		return
	var shown := clampf(ratio, 0.0, 1.0)
	_bar_fill.visible = shown < 0.999
	_bar_fill.scale.x = maxf(0.04, shown)
	_bar_fill.position.x = -0.55 * (1.0 - shown)
	if _bar_fill.material_override is StandardMaterial3D:
		(_bar_fill.material_override as StandardMaterial3D).albedo_color = color


func set_local(on: bool) -> void:
	_local = on


func push_server(x: float, y: float, facing: float) -> void:
	var dest := Vector3(x, 0.0, y)
	if not _local:
		var jump := global_position.distance_to(dest)
		_from = global_position
		_to = dest
		_blend = 0.0
		if jump > GrimSim.SNAP_DISTANCE or jump < 0.05:
			global_position = dest
			_from = dest
			_blend = 1.0
	_facing_target = facing


func set_feet(x: float, y: float, facing: float) -> void:
	global_position = Vector3(x, 0.0, y)
	_from = global_position
	_to = global_position
	_blend = 1.0
	_facing_target = facing


func play_pose(moving: bool, attacking: bool, dead: bool) -> void:
	if dead:
		_play("death", false)
	elif attacking:
		_play("attack", false)
	elif moving:
		_play("walk", true)
	else:
		_play("idle", true)


func _process(dt: float) -> void:
	if not _local and _blend < 1.0:
		_blend = minf(1.0, _blend + dt / 0.05)
		global_position = _from.lerp(_to, _blend)
	_facing = lerp_angle(_facing, _facing_target, 1.0 - exp(-10.0 * dt))
	# Gameplay angle 0 looks east (+X). Godot faces -Z at rotation 0.
	rotation.y = -_facing - PI * 0.5 + model_yaw
	if _visual:
		_visual.position = Vector3.ZERO


func _build_bar() -> void:
	var root := Node3D.new()
	root.position = Vector3(0, height + 2.2, 0)
	add_child(root)
	var bg := MeshInstance3D.new()
	var quad := QuadMesh.new()
	quad.size = Vector2(1.3, 0.12)
	bg.mesh = quad
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	mat.albedo_color = Color(0.05, 0.04, 0.04, 0.85)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	bg.material_override = mat
	root.add_child(bg)
	_bar_fill = MeshInstance3D.new()
	var fill_quad := QuadMesh.new()
	fill_quad.size = Vector2(1.1, 0.07)
	_bar_fill.mesh = fill_quad
	var fill_mat := mat.duplicate() as StandardMaterial3D
	fill_mat.albedo_color = Color("#c4472f")
	fill_mat.transparency = BaseMaterial3D.TRANSPARENCY_DISABLED
	_bar_fill.material_override = fill_mat
	_bar_fill.position = Vector3(0, 0, 0.02)
	root.add_child(_bar_fill)
	_bar_fill.visible = false


func _find_anim(node: Node) -> AnimationPlayer:
	if node is AnimationPlayer:
		return node
	for child in node.get_children():
		var found := _find_anim(child)
		if found:
			return found
	return null


func _collect_anims(player: AnimationPlayer) -> PackedStringArray:
	var out := PackedStringArray()
	for lib_name in player.get_animation_library_list():
		var library := player.get_animation_library(lib_name)
		if library == null:
			continue
		for anim_name in library.get_animation_list():
			if lib_name == "" or str(lib_name) == "default":
				out.append(str(anim_name))
			else:
				out.append("%s/%s" % [lib_name, anim_name])
	return out


func _play(pose: String, looping: bool) -> void:
	if _anim == null:
		return
	var chosen := _pick(pose)
	if chosen == "":
		return
	if chosen == _clip and (_anim.is_playing() or pose == "death"):
		return
	var anim := _anim.get_animation(chosen)
	if anim:
		anim.loop_mode = Animation.LOOP_LINEAR if looping else Animation.LOOP_NONE
	_clip = chosen
	_anim.play(chosen, 0.12)


func _pick(pose: String) -> String:
	var wants: PackedStringArray = PackedStringArray()
	match pose:
		"death":
			wants = PackedStringArray(["Death", "death", "Die"])
		"attack":
			wants = PackedStringArray(["Attack_sword", "Attack_dual", "Attack_bow", "Cast_magic", "Summon_necro", "Attack", "1H_Melee_Attack_Chop", "2H_Melee_Attack_Chop", "Dualwield_Melee_Attack_Chop"])
		"walk":
			wants = PackedStringArray(["Walk", "Walking_A", "Run", "Running_A", "Walking"])
		_:
			wants = PackedStringArray(["Idle", "Idle_sword", "Idle_A", "idle"])
	for want in wants:
		for have in _anims:
			var short := have.get_slice("/", have.get_slice_count("/") - 1)
			if short == want or short.to_lower() == want.to_lower():
				return have
	var needle := "walk" if pose == "walk" else ("attack" if pose == "attack" else ("death" if pose == "death" else "idle"))
	for have in _anims:
		if needle in have.to_lower():
			return have
	if _anims.size() > 0 and pose == "idle":
		return _anims[0]
	return ""
