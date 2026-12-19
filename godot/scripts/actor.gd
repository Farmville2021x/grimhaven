class_name GrimActor
extends Node3D

# Locomotion, combat clips, and the small life bar that sits over a figure.
# Clip names, stride, and pelvis planting match client/orc-weapons.js,
# client/motion.js, and client/render.js.

const IDLE_ON := 14.0
const IDLE_OFF := 26.0
const RATE_MIN := 0.65
const RATE_MAX := 2.45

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
var _bar_fill: MeshInstance3D
var _bar_track: MeshInstance3D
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


func setup(look: Dictionary, title: String, models: GrimModels) -> void:
	height = float(look.get("height", 40.0))
	model_yaw = float(look.get("yaw", 0.0))
	display_name = title
	_models = models
	_class_id = str(look.get("class_id", ""))
	_weapon_style = str(look.get("weapon_style", GrimWeapons.class_style(_class_id)))
	_kind = str(look.get("kind", "player" if _class_id != "" else "enemy"))
	_visual = models.spawn_look(look)
	add_child(_visual)
	_model_scale = _visual.scale.x if _visual else 1.0
	_head = _measure_head()
	_anim = find_anim(_visual)
	if _anim:
		prepare_player(_anim)
		_anims = collect_anims(_anim)
		_adopt_skill_clips()
		_detect_rig()
	_name_label = Label3D.new()
	_name_label.name = "NameLabel"
	_name_label.text = title
	_name_label.font_size = 42
	_name_label.pixel_size = 0.011
	_name_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_name_label.no_depth_test = true
	_name_label.outline_size = 8
	_name_label.modulate = Color("#f3e6c8")
	if ResourceLoader.exists("res://assets/fonts/Cinzel-wght.ttf"):
		var font = load("res://assets/fonts/Cinzel-wght.ttf")
		if font is Font:
			_name_label.font = font
	add_child(_name_label)
	_build_bar()
	_place_chrome()
	_play_gait("idle", 1.0)


func set_kind(kind: String, boss: bool = false) -> void:
	_kind = kind
	_boss = boss
	_bar_always = kind == "enemy" or kind == "minion"
	if _name_label:
		_name_label.visible = kind != "player" or not _local
		if kind == "enemy" or kind == "minion":
			_name_label.font_size = 46 if boss else 34
	_place_chrome()
	_refresh_bar_visibility()


func set_title(title: String, color: Color = Color("#f3e6c8")) -> void:
	display_name = title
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
	if _name_label and _kind == "player":
		_name_label.visible = not on
	_refresh_bar_visibility()


func set_speed(speed: float) -> void:
	_speed_override = maxf(0.0, speed)


func hide_life() -> void:
	_dead = true
	if _bar_root:
		_bar_root.visible = false
	if _name_label:
		_name_label.visible = false


func life_bar() -> Node3D:
	return _bar_root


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
	_dead = dead
	_attacking = attacking and not dead
	if dead:
		hide_life()
		_gait = "death"
		_play_named(_pick_pose("death"), false, 1.0, 0.12)
		return
	if _bar_root:
		_refresh_bar_visibility()
	if _skill_hold > 0.0:
		return
	if attacking:
		_gait = "attack"
		_play_named(_pick_attack(), false, 1.0, 0.1)
		return
	var speed := _speed_override if _speed_override >= 0.0 else _speed
	if speed <= 1.0 and moving:
		speed = IDLE_OFF
	_drive_locomotion(speed)


func play_skill(gem_id: String, style: String) -> void:
	if _anim == null:
		return
	for want in GrimSkillFx.clip_for(gem_id, style):
		var chosen := find_clip(_anims, want)
		if chosen == "":
			continue
		var anim := _anim.get_animation(chosen)
		if anim:
			anim.loop_mode = Animation.LOOP_NONE
		_clip = chosen
		_anim.speed_scale = 1.0
		_anim.play(chosen, 0.1)
		_skill_hold = anim.length if anim else 0.45
		_gait = "attack"
		return
	play_pose(false, true, false)
	_skill_hold = 0.4


func apply_gear(visual: Dictionary, off_visual: Dictionary, flask_visual: Dictionary, style: String = "", weapon: Dictionary = {}) -> void:
	var resolved := style
	if resolved == "":
		resolved = GrimWeapons.style_for_item(weapon, _weapon_style if _weapon_style != "" else GrimWeapons.class_style(_class_id))
	resolved = GrimWeapons.resolve_style(resolved, _weapon_style if _weapon_style != "" else "axe")
	var key := JSON.stringify({"v": visual, "o": off_visual, "f": flask_visual, "s": resolved})
	if key == _gear_key:
		return
	_gear_key = key
	_weapon_style = resolved
	_clear_unique()
	_glow.clear()
	_draw_name = ""
	if _visual == null:
		return
	var skel := GrimUniques.find_skeleton(_visual)
	var wore_weapon := false
	if not visual.is_empty() and str(visual.get("equipped", "")) != "":
		wore_weapon = _attach_unique(skel, visual, str(visual.get("hand", "right")), "unique_main")
		if str(visual.get("equippedLeft", "")) != "":
			var left := visual.duplicate()
			left["equipped"] = visual.get("equippedLeft")
			_attach_unique(skel, left, "left", "unique_off")
		_draw_name = str(visual.get("draw", ""))
	if not off_visual.is_empty() and str(off_visual.get("equipped", "")) != "":
		_attach_unique(skel, off_visual, str(off_visual.get("hand", "left")), "unique_offhand")
		wore_weapon = true
	if wore_weapon:
		GrimWeapons.hide_all(_visual)
	else:
		GrimWeapons.apply_style(_visual, resolved)
	if not flask_visual.is_empty() and str(flask_visual.get("equipped", "")) != "":
		_attach_flask(skel, flask_visual)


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
		model.queue_free()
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
		model.queue_free()
		return
	GrimUniques.attach_to_bone(skel, bone, model, "unique_flask")
	_glow.append_array(GrimUniques.collect_glow(model, str(visual.get("glow", "")), GrimUniques.glow_phase("flask")))


func _clear_unique() -> void:
	if _visual == null:
		return
	var skel := GrimUniques.find_skeleton(_visual)
	if skel == null:
		return
	var stale: Array = []
	for child in skel.get_children():
		if str(child.name).begins_with("unique_"):
			stale.append(child)
	for child in stale:
		skel.remove_child(child)
		child.queue_free()


func _process(dt: float) -> void:
	_skill_hold = maxf(0.0, _skill_hold - dt)
	if not _local and _blend < 1.0:
		_blend = minf(1.0, _blend + dt / 0.05)
		global_position = _from.lerp(_to, _blend)
	_facing = lerp_angle(_facing, _facing_target, 1.0 - exp(-10.0 * dt))
	rotation.y = -_facing - PI * 0.5 + model_yaw
	if _visual:
		_visual.position = Vector3.ZERO
	_measure_speed(dt)
	_tick_bar(dt)
	if _skill_hold <= 0.0 and not _dead and not _attacking:
		_drive_locomotion(_speed_override if _speed_override >= 0.0 else _speed)
	if _glow.size() > 0:
		GrimUniques.apply_glow(_glow, Time.get_ticks_msec() / 1000.0)
	if _draw_name != "" and _visual:
		var drawn := GrimUniques.read_draw(_visual, _draw_name)
		if drawn >= 0.0:
			GrimUniques.write_draw(_visual, _draw_name, drawn)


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
		rate = play_rate(speed, walk_n)
	elif _gait == "run":
		rate = play_rate(speed, run_n)
	_play_gait(_gait, rate)


func _play_gait(gait: String, rate: float) -> void:
	var chosen := _pick_pose(gait)
	_play_named(chosen, gait != "death" and gait != "attack", rate, 0.16 if gait != "idle" else 0.2)


func _play_named(chosen: String, looping: bool, rate: float, fade: float) -> void:
	if _anim == null or chosen == "":
		return
	var anim := _anim.get_animation(chosen)
	if anim:
		anim.loop_mode = Animation.LOOP_LINEAR if looping else Animation.LOOP_NONE
	_anim.speed_scale = rate
	if chosen == _clip and _anim.is_playing():
		return
	if chosen == _clip and looping:
		_anim.play(chosen, fade)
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
			copy_library(_anim, extra, true)
		node.queue_free()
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
		_walk_units = 3.0
		_run_units = 3.0
	else:
		_walk_units = 1.25
		_run_units = 2.8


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
		var wide := 1.55 if _boss else (1.05 if _kind == "enemy" or _kind == "minion" else 1.2)
		_resize_bar(wide)
	if _name_label:
		_name_label.position = Vector3(0, lift + (3.4 if _boss else 2.6), 0)


func _resize_bar(width: float) -> void:
	if _bar_track and _bar_track.mesh is QuadMesh:
		(_bar_track.mesh as QuadMesh).size = Vector2(width, 0.11 if _boss else 0.085)
	if _bar_fill and _bar_fill.mesh is QuadMesh:
		(_bar_fill.mesh as QuadMesh).size = Vector2(width - 0.12, 0.055 if _boss else 0.042)
	_apply_bar_width(_bar_shown)


func _build_bar() -> void:
	_bar_root = Node3D.new()
	_bar_root.name = "LifeBar"
	add_child(_bar_root)
	var border := MeshInstance3D.new()
	border.name = "LifeBarBorder"
	var border_quad := QuadMesh.new()
	border_quad.size = Vector2(1.18, 0.11)
	border.mesh = border_quad
	border.material_override = _bar_mat(Color(0.07, 0.06, 0.05, 0.94), true)
	border.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_bar_root.add_child(border)
	_bar_track = MeshInstance3D.new()
	_bar_track.name = "LifeBarTrack"
	var track_quad := QuadMesh.new()
	track_quad.size = Vector2(1.08, 0.07)
	_bar_track.mesh = track_quad
	_bar_track.material_override = _bar_mat(Color(0.12, 0.05, 0.05, 0.92), true)
	_bar_track.position = Vector3(0, 0, 0.01)
	_bar_track.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_bar_root.add_child(_bar_track)
	_bar_fill = MeshInstance3D.new()
	_bar_fill.name = "LifeBarFill"
	var fill_quad := QuadMesh.new()
	fill_quad.size = Vector2(1.02, 0.045)
	_bar_fill.mesh = fill_quad
	_bar_fill.material_override = _bar_mat(Color("#8d2e2e"), false)
	_bar_fill.position = Vector3(0, 0, 0.02)
	_bar_fill.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_bar_root.add_child(_bar_fill)
	_bar_root.visible = false


func _bar_mat(color: Color, alpha: bool) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	mat.no_depth_test = true
	mat.albedo_color = color
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA if alpha or color.a < 0.99 else BaseMaterial3D.TRANSPARENCY_DISABLED
	return mat


func _tick_bar(dt: float) -> void:
	if _bar_fill == null:
		return
	_bar_shown = lerpf(_bar_shown, _bar_ratio, 1.0 - exp(-14.0 * dt))
	_apply_bar_width(_bar_shown)
	if _bar_fill.material_override is StandardMaterial3D:
		(_bar_fill.material_override as StandardMaterial3D).albedo_color = _bar_color


func _apply_bar_width(ratio: float) -> void:
	if _bar_fill == null or not (_bar_fill.mesh is QuadMesh):
		return
	var shown := clampf(ratio, 0.0, 1.0)
	var full := (_bar_fill.mesh as QuadMesh).size.x
	_bar_fill.scale.x = maxf(0.02, shown)
	_bar_fill.position.x = -0.5 * full * (1.0 - shown)


func _refresh_bar_visibility() -> void:
	if _bar_root == null:
		return
	if _dead or _bar_ratio <= 0.001:
		_bar_root.visible = false
		return
	if _bar_always:
		_bar_root.visible = true
		return
	_bar_root.visible = _bar_ratio < 0.999


func _pick_attack() -> String:
	var wants := PackedStringArray()
	match _weapon_style:
		"bow":
			wants = PackedStringArray(["Attack_bow", "Attack"])
		"dual":
			wants = PackedStringArray(["Attack_dual", "Attack"])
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


static func copy_library(dest: AnimationPlayer, source: AnimationPlayer, shared: bool) -> void:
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
				strip_foreign_positions(copy)
			dest_lib.add_animation(anim_name, copy)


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
