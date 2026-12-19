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
var _models: GrimModels
var _gear_key := ""
var _glow: Array = []
var _draw_name := ""
var _skill_hold := 0.0
var _weapon_style := "axe"
var _class_id := ""


func setup(look: Dictionary, title: String, models: GrimModels) -> void:
	height = float(look.get("height", 40.0))
	model_yaw = float(look.get("yaw", 0.0))
	display_name = title
	_models = models
	_class_id = str(look.get("class_id", ""))
	_weapon_style = str(look.get("weapon_style", GrimWeapons.class_style(_class_id)))
	_visual = models.spawn_look(look)
	add_child(_visual)
	_anim = _find_anim(_visual)
	if _anim:
		_anims = _collect_anims(_anim)
		_adopt_skill_clips()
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
	if _skill_hold > 0.0 and not dead:
		return
	if dead:
		_play("death", false)
	elif attacking:
		_play("attack", false)
	elif moving:
		_play("walk", true)
	else:
		_play("idle", true)


func play_skill(gem_id: String, style: String) -> void:
	if _anim == null:
		return
	for want in GrimSkillFx.clip_for(gem_id, style):
		var chosen := _find_clip(want)
		if chosen == "":
			continue
		var anim := _anim.get_animation(chosen)
		if anim:
			anim.loop_mode = Animation.LOOP_NONE
		_clip = chosen
		_anim.play(chosen, 0.08)
		_skill_hold = anim.length if anim else 0.45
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
	if _glow.size() > 0:
		GrimUniques.apply_glow(_glow, Time.get_ticks_msec() / 1000.0)
	if _draw_name != "" and _visual:
		var drawn := GrimUniques.read_draw(_visual, _draw_name)
		if drawn >= 0.0:
			GrimUniques.write_draw(_visual, _draw_name, drawn)


func _adopt_skill_clips() -> void:
	if _anim == null or _models == null:
		return
	for pack in ["blade_skills_orc.glb", "necro_skill_clips.glb", "skill_clips_bowspell.meshopt.glb"]:
		var node := _models.instantiate(GameData.model_file(pack))
		if node == null:
			continue
		var extra := _find_anim(node)
		if extra:
			_copy_library(extra)
		node.queue_free()
	_anims = _collect_anims(_anim)


func _copy_library(source: AnimationPlayer) -> void:
	var dest_lib := _anim.get_animation_library("")
	if dest_lib == null:
		dest_lib = AnimationLibrary.new()
		_anim.add_animation_library("", dest_lib)
	for lib_name in source.get_animation_library_list():
		var library := source.get_animation_library(lib_name)
		if library == null:
			continue
		for anim_name in library.get_animation_list():
			if dest_lib.has_animation(anim_name):
				continue
			dest_lib.add_animation(anim_name, library.get_animation(anim_name))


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


func _find_clip(want: String) -> String:
	for have in _anims:
		var short := have.get_slice("/", have.get_slice_count("/") - 1)
		if short == want or short.to_lower() == want.to_lower():
			return have
	return ""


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
		var found := _find_clip(want)
		if found != "":
			return found
	var needle := "walk" if pose == "walk" else ("attack" if pose == "attack" else ("death" if pose == "death" else "idle"))
	for have in _anims:
		if needle in have.to_lower():
			return have
	if _anims.size() > 0 and pose == "idle":
		return _anims[0]
	return ""
