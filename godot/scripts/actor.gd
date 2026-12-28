class_name GrimActor
extends Node3D

# Locomotion, combat clips, and the small life bar that sits over a figure.
# Clip names, stride, and pelvis planting match client/orc-weapons.js,
# client/motion.js, and client/render.js.

const IDLE_ON := 14.0
const IDLE_OFF := 26.0
const RATE_MIN := 0.65
const RATE_MAX := 2.45
const LOD_FAR := 1400.0

static var view_focus := Vector3.ZERO
static var view_camera: Camera3D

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
var _bar_root: Node3D
var _name_label: Label3D
var _local := false
var _models: GrimModels
var _gear_key := ""
var _glow: Array = []
var _draw_name := ""
var _skill_hold := 0.0
var _weapon_style := "axe"
var _class_id := ""
var _kind := "player"
var _boss := false
var _dead := false
var _attacking := false
var _gait := "idle"
var _speed := 0.0
var _speed_override := -1.0
var _last_pos := Vector3.ZERO
var _have_pos := false
var _bar_ratio := 1.0
var _bar_shown := 1.0
var _bar_color := Color("#8d2e2e")
var _bar_always := false
var _head := 40.0
var _model_scale := 1.0
var _walk_units := 1.62
var _run_units := 3.7
var _skel: Skeleton3D
var _clip_idle := ""
var _clip_walk := ""
var _clip_run := ""
var _clip_death := ""
var _clip_attack := ""
var _rate_applied := -1.0
var _attack_rate := 1.0
var _near := true
var _draw_src: MeshInstance3D
var _draw_src_idx := -1
var _draw_dst: Array = []
var _title_color := Color("#f3e6c8")
var _spawning := false
var _spawn_hold := 0.0
var _minion_attack_hold := 0.0
var _flash := 0.0
var _flash_mats: Array = []
var _flash_emit: Array = []
var _flash_energy: Array = []
var _grim_tinted := false
var _enemy_wash := Color(0.58, 0.52, 0.44)
var _gait_scale := 1.0
var _flash_stamp := 0
var _recoil := 0.0
var _undead_kit := ""


func setup(look: Dictionary, title: String, models: GrimModels) -> void:
	height = float(look.get("height", 40.0))
	model_yaw = float(look.get("yaw", 0.0))
	display_name = title
	_models = models
	_class_id = str(look.get("class_id", ""))
	_weapon_style = str(look.get("weapon_style", GrimWeapons.class_style(_class_id)))
	_kind = str(look.get("kind", "player" if _class_id != "" else "enemy"))
	if look.get("wash") is Color:
		_enemy_wash = look.get("wash")
	_gait_scale = clampf(float(look.get("gait", 1.0)), 0.55, 1.15)
	_undead_kit = str(look.get("kit", ""))
	_visual = models.spawn_look(look)
	add_child(_visual)
	_model_scale = _visual.scale.x if _visual else 1.0
	_head = _measure_head()
	_skel = GrimUniques.find_skeleton(_visual)
	_anim = find_anim(_visual)
	if _anim:
		prepare_player(_anim)
		_anims = collect_anims(_anim)
		if _class_id != "":
			_adopt_skill_clips()
		_detect_rig()
		_cache_clips()
	_name_label = Label3D.new()
	_name_label.name = "NameLabel"
	_name_label.text = title
	_name_label.font_size = 42
	_name_label.pixel_size = 0.011
	_name_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_name_label.no_depth_test = true
	_name_label.outline_size = 8
	_name_label.modulate = Color("#f3e6c8")
	_name_label.visible = false
	if ResourceLoader.exists("res://assets/fonts/Cinzel-wght.ttf"):
		var font = load("res://assets/fonts/Cinzel-wght.ttf")
		if font is Font:
			_name_label.font = font
	add_child(_name_label)
	_name_label.visible = false
	_build_bar()
	_place_chrome()
	_play_gait("idle", 1.0)


func set_kind(kind: String, boss: bool = false) -> void:
	_kind = kind
	_boss = boss
	_bar_always = kind == "enemy" or kind == "minion"
	if kind == "enemy" and not _grim_tinted:
		_tint_enemy()
		_dress_undead()
	_place_chrome()
	_refresh_bar_visibility()
	if _name_label:
		_name_label.visible = false


func set_title(title: String, color: Color = Color("#f3e6c8")) -> void:
	display_name = title
	_title_color = color
	if _name_label:
		_name_label.text = title
		_name_label.modulate = color


func set_bar(ratio: float, color: Color) -> void:
	_bar_ratio = clampf(ratio, 0.0, 1.0)
	_bar_color = color if _kind != "enemy" else Color("#8d2e2e")
	if _boss:
		_bar_color = Color("#7a3ea8")
	_refresh_bar_visibility()


func set_local(on: bool) -> void:
	_local = on
	_refresh_bar_visibility()


func set_speed(speed: float) -> void:
	_speed_override = maxf(0.0, speed)


func flash_hit() -> void:
	_flash = 0.22
	_flash_stamp = Time.get_ticks_msec()
	_ensure_flash_mats()
	_paint_flash()
	if _kind == "enemy" or _kind == "minion":
		_recoil = 0.16


func flashed_recently() -> bool:
	return Time.get_ticks_msec() - _flash_stamp < 180


func is_swinging() -> bool:
	return _attacking and not _dead


func swing_impact_due() -> bool:
	if not _attacking or _anim == null:
		return true
	var chosen := _clip_attack if _clip_attack != "" else _pick_attack()
	if chosen == "" or not _anim.has_animation(chosen):
		return true
	var clip := _anim.get_animation(chosen)
	if clip == null or clip.length <= 0.01:
		return true
	return _anim.current_animation_position >= clip.length * 0.38


func name_label_3d_visible() -> bool:
	return _name_label != null and _name_label.visible


func hide_life() -> void:
	_dead = true
	if _bar_root:
		_bar_root.visible = false
	if _name_label:
		_name_label.visible = false


func life_bar() -> Node3D:
	return _bar_root


func life_shown() -> float:
	return _bar_shown


func life_color() -> Color:
	return _bar_color


func name_color() -> Color:
	return _title_color


func is_boss() -> bool:
	return _boss


func wants_life_bar() -> bool:
	if _dead or _bar_ratio <= 0.001:
		return false
	if _bar_always:
		return true
	return _bar_ratio < 0.999


func wants_name() -> bool:
	if _dead:
		return false
	if _kind == "player" and _local:
		return false
	return display_name != ""


func wants_chrome() -> bool:
	return wants_life_bar() or wants_name()


func chrome_anchor() -> Vector3:
	if _bar_root and _bar_root.is_inside_tree():
		return _bar_root.global_position
	if is_inside_tree():
		return global_position + Vector3(0, _head + 4.0, 0)
	return Vector3(0, _head + 4.0, 0)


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


func set_attack_rate(rate: float) -> void:
	_attack_rate = GrimSim.clamp_attack_rate(rate)


func attack_busy() -> bool:
	if _skill_hold > 0.0:
		return true
	if not _attacking or _anim == null:
		return false
	var chosen := _clip_attack if _clip_attack != "" else _pick_attack()
	if chosen == "" or _clip != chosen:
		return _attacking
	if not _anim.is_playing():
		return false
	var clip := _anim.get_animation(chosen)
	if clip == null:
		return _anim.is_playing()
	return _anim.current_animation_position < clip.length - 0.02


func play_pose(moving: bool, attacking: bool, dead: bool, restart: bool = false) -> void:
	_dead = dead
	var was_attacking := _attacking
	_attacking = attacking and not dead
	if dead:
		hide_life()
		_gait = "death"
		_play_named(_clip_death if _clip_death != "" else _pick_pose("death"), false, 1.0, 0.12)
		return
	if _bar_root:
		_refresh_bar_visibility()
	if _skill_hold > 0.0:
		return
	if attacking:
		_gait = "attack"
		var busy := was_attacking and attack_busy()
		_play_named(_clip_attack if _clip_attack != "" else _pick_attack(), false, _attack_rate, 0.1, (restart or not was_attacking) and not busy)
		return
	var speed := _speed_override if _speed_override >= 0.0 else _speed
	if speed <= 1.0 and moving:
		speed = IDLE_OFF
	_drive_locomotion(speed)


func play_spawn() -> void:
	if _anim == null or _dead:
		return
	var chosen := find_clip(_anims, "Spawn")
	if chosen == "":
		return
	_spawning = true
	_gait = "spawn"
	_play_named(chosen, false, 1.0, 0.08, true)
	var clip := _anim.get_animation(chosen)
	_spawn_hold = clip.length if clip else 1.05


func play_minion(moving: bool, attacking: bool, dead: bool, restart: bool = false) -> void:
	if dead:
		_spawning = false
		_spawn_hold = 0.0
		play_pose(false, false, true)
		return
	if _spawning:
		if _spawn_hold > 0.0:
			return
		_spawning = false
	if attacking:
		var hold := 0.55
		if _clip_attack != "" and _anim:
			var clip := _anim.get_animation(_clip_attack)
			if clip:
				hold = maxf(hold, clip.length)
		_minion_attack_hold = hold
	play_pose(moving, attacking or _minion_attack_hold > 0.0, false, restart)


func play_skill(gem_id: String, style: String, rate: float = 1.0) -> void:
	if _anim == null:
		return
	if _skill_hold > 0.0:
		return
	var play_rate := GrimSim.clamp_attack_rate(rate)
	for want in GrimSkillFx.clip_for(gem_id, style):
		var chosen := find_clip(_anims, want)
		if chosen == "":
			continue
		_clip = chosen
		_anim.speed_scale = play_rate
		_rate_applied = play_rate
		_anim.active = true
		_anim.play(chosen, 0.1)
		var anim := _anim.get_animation(chosen)
		_skill_hold = (anim.length / play_rate) if anim else 0.45
		_gait = "attack"
		return
	play_pose(false, true, false)
	_skill_hold = 0.4 / play_rate


func apply_gear(visual: Dictionary, off_visual: Dictionary, flask_visual: Dictionary, style: String = "", weapon: Dictionary = {}) -> void:
	var resolved := style
	if resolved == "":
		resolved = GrimWeapons.style_for_item(weapon, _weapon_style if _weapon_style != "" else GrimWeapons.class_style(_class_id))
	resolved = GrimWeapons.resolve_style(resolved, _weapon_style if _weapon_style != "" else "axe")
	var key := JSON.stringify({"v": visual, "o": off_visual, "f": flask_visual, "s": resolved})
	if key == _gear_key:
		return
	_gear_key = key
	_clear_flash_mats()
	_weapon_style = resolved
	_clip_attack = ""
	_clear_unique()
	_glow.clear()
	_draw_name = ""
	_draw_src = null
	_draw_src_idx = -1
	_draw_dst.clear()
	if _visual == null:
		return
	if _skel == null:
		_skel = GrimUniques.find_skeleton(_visual)
	var wore_weapon := false
	if not visual.is_empty() and str(visual.get("equipped", "")) != "":
		wore_weapon = _attach_unique(_skel, visual, str(visual.get("hand", "right")), "unique_main")
		if str(visual.get("equippedLeft", "")) != "":
			var left := visual.duplicate()
			left["equipped"] = visual.get("equippedLeft")
			_attach_unique(_skel, left, "left", "unique_off")
		_draw_name = str(visual.get("draw", ""))
	if not off_visual.is_empty() and str(off_visual.get("equipped", "")) != "":
		_attach_unique(_skel, off_visual, str(off_visual.get("hand", "left")), "unique_offhand")
		wore_weapon = true
	if wore_weapon:
		GrimWeapons.hide_all(_visual)
	else:
		GrimWeapons.apply_style(_visual, resolved)
	if not flask_visual.is_empty() and str(flask_visual.get("equipped", "")) != "":
		_attach_flask(_skel, flask_visual)
	_cache_clips()
	if _draw_name != "":
		_cache_draw()


func _attach_unique(skel: Skeleton3D, visual: Dictionary, hand: String, tag: String) -> bool:
	if _models == null:
		return false
	var path := GrimUniques.model_path(str(visual.get("equipped", "")))
	var model := _models.instantiate(path)
	if model == null:
		return false
	model.set_meta("unique_model", true)
	var names := GrimUniques.LEFT_SOCKETS if hand == "left" else GrimUniques.RIGHT_SOCKETS
	var bone := GrimUniques.find_bone(skel, names)
	if bone < 0:
		GrimModels.release_visual(model)
		return false
	GrimUniques.attach_to_bone(skel, bone, model, tag)
	_glow.append_array(GrimUniques.collect_glow(model, str(visual.get("glow", "")), GrimUniques.glow_phase(tag)))
	return true


func _attach_flask(skel: Skeleton3D, visual: Dictionary) -> void:
	if _models == null:
		return
	var path := GrimUniques.model_path(str(visual.get("equipped", "")))
	var model := _models.instantiate(path)
	if model == null:
		return
	model.set_meta("unique_model", true)
	var bone := GrimUniques.find_bone(skel, GrimUniques.HIP_SOCKETS)
	if bone < 0:
		GrimModels.release_visual(model)
		return
	GrimUniques.attach_to_bone(skel, bone, model, "unique_flask")
	_glow.append_array(GrimUniques.collect_glow(model, str(visual.get("glow", "")), GrimUniques.glow_phase("flask")))


func _clear_unique() -> void:
	if _skel == null:
		return
	var stale: Array = []
	for child in _skel.get_children():
		if str(child.name).begins_with("unique_"):
			stale.append(child)
	for child in stale:
		_skel.remove_child(child)
		GrimModels.clear_overrides(child)
		child.queue_free()


func _process(dt: float) -> void:
	_skill_hold = maxf(0.0, _skill_hold - dt)
	_spawn_hold = maxf(0.0, _spawn_hold - dt)
	_minion_attack_hold = maxf(0.0, _minion_attack_hold - dt)
	if _name_label and _name_label.visible:
		_name_label.visible = false
	if _flash > 0.0:
		_flash = maxf(0.0, _flash - dt)
		_paint_flash()
	if _spawning and _spawn_hold <= 0.0:
		_spawning = false
	if not _local and _blend < 1.0:
		_blend = minf(1.0, _blend + dt / 0.05)
		global_position = _from.lerp(_to, _blend)
	_facing = damp_angle(_facing, _facing_target, 12.0 if _attacking else 8.4, dt)
	rotation.y = yaw_for_facing(_facing, model_yaw)
	if _recoil > 0.0:
		_recoil = maxf(0.0, _recoil - dt)
		if _anim and (_kind == "enemy" or _kind == "minion"):
			_anim.speed_scale = 0.06 if _recoil > 0.07 else maxf(_rate_applied, 0.2)
	if _visual:
		var kick := 7.0 * clampf(_recoil / 0.16, 0.0, 1.0) if _recoil > 0.0 else 0.0
		_visual.position = Vector3(0.0, 0.0, -kick)
	_measure_speed(dt)
	_tick_bar(dt)
	_near = _is_near()
	if _anim:
		_anim.active = _near or _local
	if not _near and not _local:
		return
	if _spawning:
		if _anim and not _anim.is_playing() and _spawn_hold <= 0.0:
			_spawning = false
			_drive_locomotion(_speed_override if _speed_override >= 0.0 else _speed)
	elif _skill_hold <= 0.0 and not _dead:
		if _attacking:
			if _anim and not _anim.is_playing():
				_drive_locomotion(_speed_override if _speed_override >= 0.0 else _speed)
		else:
			_drive_locomotion(_speed_override if _speed_override >= 0.0 else _speed)
	if _glow.size() > 0:
		GrimUniques.apply_glow(_glow, Time.get_ticks_msec() / 1000.0)
	if _draw_name != "":
		_sync_draw()


func _is_near() -> bool:
	if _local:
		return true
	var dist := global_position.distance_to(view_focus)
	if dist > LOD_FAR:
		return false
	if view_camera != null and dist > 90.0 and view_camera.is_position_behind(global_position + Vector3(0.0, height, 0.0)):
		return false
	return true


func _measure_speed(dt: float) -> void:
	if dt <= 0.0:
		return
	if not _have_pos:
		_last_pos = global_position
		_have_pos = true
		return
	var delta := global_position - _last_pos
	_last_pos = global_position
	var dist := Vector2(delta.x, delta.z).length()
	if dist > GrimSim.SNAP_DISTANCE * 0.25:
		_speed = 0.0
		return
	_speed = dist / dt


func _drive_locomotion(speed: float) -> void:
	if _anim == null or _dead:
		return
	var walk_n := _walk_units * maxf(_model_scale, 0.001)
	var run_n := _run_units * maxf(_model_scale, 0.001)
	_gait = pick_gait(speed, _gait, walk_n, run_n)
	var rate := 1.0
	if _gait == "walk":
		rate = play_rate(speed, walk_n) * _gait_scale
	elif _gait == "run":
		rate = play_rate(speed, run_n) * _gait_scale
	_play_gait(_gait, rate)


func _play_gait(gait: String, rate: float) -> void:
	var chosen := _cached_pose(gait)
	_play_named(chosen, gait != "death" and gait != "attack", rate, 0.16 if gait != "idle" else 0.2)


func _cached_pose(pose: String) -> String:
	if pose == "death" and _clip_death != "":
		return _clip_death
	if pose == "walk" and _clip_walk != "":
		return _clip_walk
	if pose == "run" and _clip_run != "":
		return _clip_run
	if pose == "idle" and _clip_idle != "":
		return _clip_idle
	return _pick_pose(pose)


func _play_named(chosen: String, looping: bool, rate: float, fade: float, restart: bool = false) -> void:
	if _anim == null or chosen == "":
		return
	if absf(rate - _rate_applied) > 0.02:
		_anim.speed_scale = rate
		_rate_applied = rate
	if chosen == _clip and _anim.is_playing() and not restart:
		return
	if chosen == _clip and looping and not restart:
		if not _anim.is_playing():
			_anim.play(chosen, fade)
		return
	if chosen == _clip and not looping and not restart:
		return
	_clip = chosen
	_anim.play(chosen, fade)


func _adopt_skill_clips() -> void:
	if _anim == null or _models == null:
		return
	for pack in ["blade_skills_orc.glb", "necro_skill_clips.glb", "skill_clips_bowspell.meshopt.glb"]:
		var node := _models.instantiate("res://assets/models/" + pack)
		if node == null:
			continue
		var extra := find_anim(node)
		if extra:
			copy_library(_anim, extra, true, _visual)
		GrimModels.release_visual(node)
	prepare_player(_anim)
	_anims = collect_anims(_anim)


func _detect_rig() -> void:
	if find_clip(_anims, "Walk_sword") != "" or find_clip(_anims, "Idle_sword") != "":
		_walk_units = 1.62
		_run_units = 3.7
	elif find_clip(_anims, "Walking_A") != "":
		_walk_units = 1.35
		_run_units = 3.1
		if find_clip(_anims, "1H_Melee_Attack_Chop") != "":
			_walk_units = 1.15
			_run_units = 2.6
	elif find_clip(_anims, "Walk") != "" and find_clip(_anims, "Run") != "" and height <= 24.0:
		_walk_units = 1.6
		_run_units = 3.2
	elif find_clip(_anims, "Walk") != "" and find_clip(_anims, "Spawn") != "":
		_walk_units = 2.4 if height >= 54.0 else 3.0
		_run_units = _walk_units
	else:
		_walk_units = 1.25
		_run_units = 2.8


func _cache_clips() -> void:
	_clip_idle = _pick_pose("idle")
	_clip_walk = _pick_pose("walk")
	_clip_run = _pick_pose("run")
	_clip_death = _pick_pose("death")
	_clip_attack = _pick_attack()


func _measure_head() -> float:
	if _models == null or _visual == null:
		return height
	var box := _models._merged_aabb(_visual)
	var top := box.position.y + box.size.y
	if top > 4.0:
		return top
	return height


func _place_chrome() -> void:
	var lift := _head + (5.2 if _boss else 3.4)
	if _bar_root:
		_bar_root.position = Vector3(0, lift, 0)
	if _name_label:
		_name_label.position = Vector3(0, lift + (3.4 if _boss else 2.6), 0)


func _build_bar() -> void:
	_bar_root = Node3D.new()
	_bar_root.name = "LifeBar"
	add_child(_bar_root)
	_bar_root.visible = false


func _tick_bar(dt: float) -> void:
	_bar_shown = lerpf(_bar_shown, _bar_ratio, 1.0 - exp(-14.0 * dt))


func _refresh_bar_visibility() -> void:
	if _bar_root == null:
		return
	_bar_root.visible = wants_life_bar()


func _cache_draw() -> void:
	_draw_src = null
	_draw_src_idx = -1
	_draw_dst.clear()
	if _visual == null or _draw_name == "":
		return
	_find_draw_src(_visual, false)
	_find_draw_dst(_visual, false)


func _find_draw_src(node: Node, under_unique: bool) -> void:
	if _draw_src != null:
		return
	var unique := under_unique or node.has_meta("unique_model")
	if node is MeshInstance3D and not unique:
		var mesh := node as MeshInstance3D
		var idx := GrimUniques.blend_shape_index(mesh, _draw_name)
		if idx >= 0:
			_draw_src = mesh
			_draw_src_idx = idx
			return
	for child in node.get_children():
		_find_draw_src(child, unique)


func _find_draw_dst(node: Node, under_unique: bool) -> void:
	var unique := under_unique or node.has_meta("unique_model")
	if node is MeshInstance3D and unique:
		var mesh := node as MeshInstance3D
		var idx := GrimUniques.blend_shape_index(mesh, _draw_name)
		if idx >= 0:
			_draw_dst.append({"mesh": mesh, "idx": idx})
	for child in node.get_children():
		_find_draw_dst(child, unique)


func _sync_draw() -> void:
	if _draw_src == null or _draw_src_idx < 0:
		return
	var drawn := _draw_src.get_blend_shape_value(_draw_src_idx)
	for entry in _draw_dst:
		var mesh: MeshInstance3D = entry["mesh"]
		if is_instance_valid(mesh):
			mesh.set_blend_shape_value(int(entry["idx"]), drawn)


func _pick_attack() -> String:
	var wants := PackedStringArray()
	match _weapon_style:
		"bow":
			wants = PackedStringArray(["Attack_bow", "Attack"])
		"dual":
			wants = PackedStringArray(["Skill_dual_basic_swing", "Attack_dual", "Attack"])
		"magic":
			wants = PackedStringArray(["Cast_magic", "Attack_magic_bash", "Attack"])
		"necro":
			wants = PackedStringArray(["Cast_necro", "Summon_necro", "Attack"])
		"sword":
			wants = PackedStringArray(["Attack_sword", "Attack"])
		_:
			wants = PackedStringArray(["Attack", "1H_Melee_Attack_Chop", "2H_Melee_Attack_Chop", "Dualwield_Melee_Attack_Chop"])
	for want in wants:
		var found := find_clip(_anims, want)
		if found != "":
			return found
	return _first_exact_contains(["attack", "cast", "chop"])


func _pick_pose(pose: String) -> String:
	var style := _weapon_style
	var wants := PackedStringArray()
	if pose == "death":
		wants = PackedStringArray(["Death", "death", "Die"])
	elif pose == "walk":
		wants = _style_cycle(style, "Walk", "Walking_A")
	elif pose == "run":
		wants = _style_cycle(style, "Run", "Running_A")
		if find_clip(_anims, wants[0] if wants.size() > 0 else "") == "":
			wants.append_array(_style_cycle(style, "Walk", "Walking_A"))
	else:
		wants = _style_cycle(style, "Idle", "Idle_A")
	for want in wants:
		var found := find_clip(_anims, want)
		if found != "":
			return found
	if pose == "idle" and _anims.size() > 0:
		return _anims[0]
	return ""


func _style_cycle(style: String, base: String, kaykit: String) -> PackedStringArray:
	var wants := PackedStringArray()
	if style != "" and style != "axe":
		wants.append("%s_%s" % [base, style])
	wants.append(base)
	wants.append(kaykit)
	if base == "Walk":
		wants.append("Walking")
	return wants


func _first_exact_contains(needles: Array) -> String:
	for have in _anims:
		var short := have.get_slice("/", have.get_slice_count("/") - 1).to_lower()
		for needle in needles:
			if short == str(needle) or short.begins_with(str(needle) + "_"):
				return have
	return ""


# Gameplay angle 0 looks east (+X). Imported glTF rigs face +Z at yaw 0.
# Same conversion as client/animate.js: PI/2 - angle + modelYaw.
static func damp_angle(current: float, target: float, rate: float, dt: float) -> float:
	if dt <= 0.0:
		return current
	var diff := wrapf(target - current, -PI, PI)
	var step := maxf(0.0, rate) * dt
	if absf(diff) <= step:
		return target
	return current + signf(diff) * step


static func yaw_for_facing(facing: float, model_yaw: float = 0.0) -> float:
	return PI * 0.5 - facing + model_yaw


static func facing_forward(facing: float, model_yaw: float = 0.0) -> Vector3:
	var yaw := yaw_for_facing(facing, model_yaw)
	# Godot yaw maps local +Z to (sin(yaw), 0, cos(yaw)).
	return Vector3(sin(yaw), 0.0, cos(yaw))


static func pick_gait(speed: float, prev: String, walk_natural: float, run_natural: float) -> String:
	var run_on := run_natural * 1.05
	var run_off := run_natural * 0.8
	var gait := prev if prev == "walk" or prev == "run" else "idle"
	if gait == "run":
		if speed < IDLE_ON:
			return "idle"
		if speed < run_off:
			return "walk"
		return "run"
	if gait == "walk":
		if speed < IDLE_ON:
			return "idle"
		if speed >= run_on:
			return "run"
		return "walk"
	if speed >= run_on:
		return "run"
	if speed >= IDLE_OFF:
		return "walk"
	return "idle"


static func play_rate(speed: float, natural: float) -> float:
	if natural <= 1.0 or speed <= 1.0:
		return 1.0
	return clampf(speed / natural, RATE_MIN, RATE_MAX)


static func find_anim(node: Node) -> AnimationPlayer:
	if node is AnimationPlayer:
		return node
	for child in node.get_children():
		var found := find_anim(child)
		if found:
			return found
	return null


static func collect_anims(player: AnimationPlayer) -> PackedStringArray:
	var out := PackedStringArray()
	if player == null:
		return out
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


static func find_clip(anims: PackedStringArray, want: String) -> String:
	if want == "":
		return ""
	for have in anims:
		var short := have.get_slice("/", have.get_slice_count("/") - 1)
		if short == want or short.to_lower() == want.to_lower():
			return have
	return ""


static func prepare_player(player: AnimationPlayer) -> void:
	if player == null:
		return
	for lib_name in player.get_animation_library_list():
		var library := player.get_animation_library(lib_name)
		if library == null:
			continue
		for anim_name in library.get_animation_list():
			var clip := library.get_animation(anim_name)
			if clip == null:
				continue
			var looping := is_loop_clip(str(anim_name))
			clip.loop_mode = Animation.LOOP_LINEAR if looping else Animation.LOOP_NONE
			if looping:
				plant_pelvis(clip)


static func is_loop_clip(anim_name: String) -> bool:
	var short := anim_name.get_slice("/", anim_name.get_slice_count("/") - 1)
	if short in ["Idle", "Walk", "Run", "Idle_A", "Walking_A", "Running_A", "Walking"]:
		return true
	return short.begins_with("Idle_") or short.begins_with("Walk_") or short.begins_with("Run_")


static func plant_pelvis(clip: Animation) -> void:
	if clip == null:
		return
	for i in clip.get_track_count():
		if clip.track_get_type(i) != Animation.TYPE_POSITION_3D:
			continue
		var path := str(clip.track_get_path(i)).to_lower()
		if not (path.ends_with(":pelvis") or path.ends_with("/pelvis") or path.ends_with(":root")):
			continue
		if clip.track_get_key_count(i) <= 0:
			continue
		var first: Vector3 = clip.track_get_key_value(i, 0)
		for k in clip.track_get_key_count(i):
			var value: Vector3 = clip.track_get_key_value(i, k)
			value.x = first.x
			value.z = first.z
			clip.track_set_key_value(i, k, value)


static func copy_library(dest: AnimationPlayer, source: AnimationPlayer, shared: bool, dest_visual: Node = null) -> void:
	var dest_lib := dest.get_animation_library("")
	if dest_lib == null:
		dest_lib = AnimationLibrary.new()
		dest.add_animation_library("", dest_lib)
	for lib_name in source.get_animation_library_list():
		var library := source.get_animation_library(lib_name)
		if library == null:
			continue
		for anim_name in library.get_animation_list():
			if dest_lib.has_animation(anim_name):
				continue
			var clip := library.get_animation(anim_name)
			if clip == null:
				continue
			var copy := clip.duplicate(true) as Animation
			if shared:
				remap_shared_clip(copy, dest, dest_visual)
				strip_foreign_positions(copy)
			dest_lib.add_animation(anim_name, copy)


static func anim_root_node(player: AnimationPlayer) -> Node:
	if player == null:
		return null
	if str(player.root_node) != "":
		var rooted := player.get_node_or_null(player.root_node)
		if rooted:
			return rooted
	return player.get_parent()


static func remap_shared_clip(clip: Animation, dest: AnimationPlayer, dest_visual: Node = null) -> void:
	if clip == null or dest == null:
		return
	var visual := dest_visual if dest_visual else anim_root_node(dest)
	var anim_root := anim_root_node(dest)
	if visual == null or anim_root == null:
		return
	var skel := GrimUniques.find_skeleton(visual)
	var skel_path := ""
	if skel:
		skel_path = str(anim_root.get_path_to(skel))
	var draw_path := _draw_mesh_path(visual, anim_root)
	for i in clip.get_track_count():
		var raw := str(clip.track_get_path(i))
		var mapped := remap_track_path(raw, clip.track_get_type(i), skel, skel_path, draw_path)
		if mapped != "" and mapped != raw:
			clip.track_set_path(i, NodePath(mapped))


static func remap_track_path(raw: String, track_type: int, skel: Skeleton3D, skel_path: String, draw_path: String) -> String:
	if raw == "":
		return raw
	if _is_bow_draw_track(raw, track_type) and draw_path != "":
		return draw_path
	var bone := track_bone_name(raw)
	if bone != "" and skel != null and skel_path != "" and skel.find_bone(bone) >= 0:
		return "%s:%s" % [skel_path, bone]
	return raw


static func track_bone_name(raw: String) -> String:
	var text := raw.strip_edges()
	if text == "":
		return ""
	var colon := text.rfind(":")
	if colon >= 0:
		var head := text.substr(0, colon)
		var tail := text.substr(colon + 1)
		if head.ends_with("Skeleton3D") or head.ends_with("/Skeleton3D"):
			return tail
		return ""
	var slash := text.rfind("/")
	if slash >= 0:
		return text.substr(slash + 1)
	return text


static func _is_bow_draw_track(raw: String, track_type: int) -> bool:
	if track_type != Animation.TYPE_BLEND_SHAPE:
		return false
	var text := raw.to_lower()
	return text.contains("bowstring") or text.ends_with(":draw")


static func _draw_mesh_path(visual: Node, anim_root: Node) -> String:
	var mesh := _find_draw_mesh(visual, "BowString")
	if mesh == null:
		mesh = _find_draw_mesh(visual, "Weapon_Bow")
	if mesh == null or anim_root == null:
		return ""
	return "%s:Draw" % str(anim_root.get_path_to(mesh))


static func _find_draw_mesh(node: Node, want: String) -> MeshInstance3D:
	if node is MeshInstance3D:
		var mesh := node as MeshInstance3D
		var named := str(node.name) == want or GrimWeapons.canonical_weapon_name(str(node.name)) == want
		if named and GrimUniques.blend_shape_index(mesh, "Draw") >= 0:
			return mesh
	for child in node.get_children():
		var found := _find_draw_mesh(child, want)
		if found:
			return found
	return null


static func strip_foreign_positions(clip: Animation) -> void:
	if clip == null:
		return
	for i in range(clip.get_track_count() - 1, -1, -1):
		if clip.track_get_type(i) != Animation.TYPE_POSITION_3D:
			continue
		var path := str(clip.track_get_path(i)).to_lower()
		if path.ends_with(":pelvis") or path.ends_with(":root") or path.ends_with("/pelvis") or path.ends_with("/root"):
			continue
		clip.remove_track(i)


static func play_idle(player: AnimationPlayer, style: String) -> void:
	if player == null:
		return
	prepare_player(player)
	var anims := collect_anims(player)
	var wants := PackedStringArray()
	if style != "" and style != "axe":
		wants.append("Idle_%s" % style)
	wants.append_array(PackedStringArray(["Idle", "Idle_A"]))
	for want in wants:
		var found := find_clip(anims, want)
		if found == "":
			continue
		var clip := player.get_animation(found)
		if clip:
			clip.loop_mode = Animation.LOOP_LINEAR
		player.play(found, 0.12)
		return
	if anims.size() > 0:
		player.play(anims[0])


func _ensure_flash_mats() -> void:
	if _flash_mats.size() > 0 or _visual == null:
		return
	_collect_flash_mats(_visual, false)


func _collect_flash_mats(node: Node, under_unique: bool) -> void:
	var unique := under_unique or str(node.name).begins_with("unique_") or node.has_meta("unique_model")
	if not unique and node is MeshInstance3D:
		var mesh := node as MeshInstance3D
		if mesh.mesh != null:
			for i in mesh.mesh.get_surface_count():
				var src := mesh.get_active_material(i)
				if src is StandardMaterial3D:
					var copy := (src as StandardMaterial3D).duplicate() as StandardMaterial3D
					mesh.set_surface_override_material(i, copy)
					_flash_mats.append(copy)
					_flash_emit.append(copy.emission)
					_flash_energy.append(copy.emission_energy_multiplier if copy.emission_enabled else 0.0)
	for child in node.get_children():
		_collect_flash_mats(child, unique)


func _paint_flash() -> void:
	var on := _flash > 0.0
	var punch := clampf(_flash / 0.18, 0.0, 1.0)
	for i in _flash_mats.size():
		var mat: StandardMaterial3D = _flash_mats[i]
		if mat == null:
			continue
		if on:
			mat.emission_enabled = true
			mat.emission = Color("#ffe7c4")
			mat.emission_energy_multiplier = 1.45 * punch
		else:
			mat.emission = _flash_emit[i]
			mat.emission_energy_multiplier = float(_flash_energy[i])
			mat.emission_enabled = float(_flash_energy[i]) > 0.0


func _clear_flash_mats() -> void:
	_flash = 0.0
	_paint_flash()
	_flash_mats.clear()
	_flash_emit.clear()
	_flash_energy.clear()


func _dress_undead() -> void:
	if _undead_kit == "" or _skel == null or _models == null:
		return
	var knight := _models.instantiate("res://assets/models/kaykit_knight.glb")
	if knight == null:
		return
	var shield := ""
	if _undead_kit.contains("rect"):
		shield = "Rectangle_Shield"
	elif _undead_kit.contains("spike"):
		shield = "Spike_Shield"
	elif _undead_kit.contains("round"):
		shield = "Round_Shield"
	if shield != "":
		_wear_piece(knight, shield, "forearm_L", Vector3(0.12, 0.02, 0.08), Vector3(0.2, 1.4, 0.4), 0.62)
	knight.queue_free()


func _wear_piece(source: Node, piece_name: String, bone_name: String, offset: Vector3, tilt: Vector3, piece_scale: float) -> void:
	var found := source.find_child(piece_name, true, false)
	if found == null or not (found is Node3D):
		return
	var bone := _skel.find_bone(bone_name)
	if bone < 0:
		return
	var piece := (found as Node3D).duplicate() as Node3D
	piece.name = "undead_" + piece_name
	_darken_piece(piece)
	var attach := BoneAttachment3D.new()
	attach.name = "undead_" + bone_name + "_" + piece_name
	attach.bone_idx = bone
	_skel.add_child(attach)
	piece.position = offset
	piece.rotation = tilt
	piece.scale = Vector3.ONE * piece_scale
	attach.add_child(piece)


func _darken_piece(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh := node as MeshInstance3D
		if mesh.mesh != null:
			for i in mesh.mesh.get_surface_count():
				var src := mesh.get_active_material(i)
				if src is BaseMaterial3D:
					var copy := (src as BaseMaterial3D).duplicate() as BaseMaterial3D
					copy.albedo_color = copy.albedo_color * Color(0.22, 0.18, 0.14, 1.0)
					copy.roughness = maxf(copy.roughness, 0.78)
					copy.metallic = minf(maxf(copy.metallic, 0.18), 0.42)
					mesh.set_surface_override_material(i, copy)
	for child in node.get_children():
		_darken_piece(child)


func _tint_enemy() -> void:
	if _visual == null:
		return
	_grim_tinted = true
	_clear_flash_mats()
	_tint_enemy_node(_visual)


func _tint_enemy_node(node: Node) -> void:
	if node is MeshInstance3D:
		var mesh := node as MeshInstance3D
		var glow := str(mesh.name).to_lower().contains("glow") or str(mesh.name).to_lower().contains("eye")
		if mesh.mesh != null:
			for i in mesh.mesh.get_surface_count():
				var src := mesh.get_active_material(i)
				if src is BaseMaterial3D:
					var copy := (src as BaseMaterial3D).duplicate() as BaseMaterial3D
					if glow or copy.emission_enabled:
						copy.albedo_color = Color(0.16, 0.05, 0.04, 1.0)
						copy.emission_enabled = true
						copy.emission = Color("#7a2418")
						copy.emission_energy_multiplier = 0.42
						copy.roughness = 0.7
					else:
						copy.albedo_color = copy.albedo_color * Color(_enemy_wash.r, _enemy_wash.g, _enemy_wash.b, 1.0)
						copy.albedo_color.a = 1.0
						copy.roughness = maxf(copy.roughness, 0.84)
						copy.metallic = minf(copy.metallic, 0.06)
					mesh.set_surface_override_material(i, copy)
	for child in node.get_children():
		_tint_enemy_node(child)
