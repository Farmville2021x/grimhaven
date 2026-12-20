class_name GrimSkillFx
extends RefCounted

# Readable 3D skill flashes. Blade skills, bows, spells, and necro casts
# each get a short burst so a hit reads at a glance.

const BLADE_GEMS: PackedStringArray = [
	"basic_swing", "heavy_cleave", "whirling_reap", "ram_charge", "rending_strike",
	"riposte", "dread_shout", "pyre_brand", "judgment_leap",
]
const MOVE_GEMS: PackedStringArray = [
	"judgment_leap", "ram_charge", "shadow_step", "tumble", "veil_step",
]


static func is_blade(gem_id: String) -> bool:
	return BLADE_GEMS.has(gem_id)


static func is_movement_gem(gem_id: String, tags = []) -> bool:
	if MOVE_GEMS.has(gem_id):
		return true
	return GrimSim.is_movement_skill(tags)


static func clip_for(gem_id: String, style: String) -> PackedStringArray:
	var wants := PackedStringArray()
	if is_blade(gem_id):
		var hand := "dual" if style == "dual" else "sword"
		wants.append("Skill_%s_%s" % [hand, gem_id])
		wants.append("Skill_sword_%s" % gem_id)
	match gem_id:
		"basic_shot", "split_shot", "skewer_shot", "arrow_rain", "pitch_arrow", "hoarfrost_shot", "wyrmgall_arrow", "ricochet_shot":
			wants.append("Skill_bow_basic_shot" if gem_id == "basic_shot" else "Skill_bow_split_shot")
			wants.append("Attack_bow")
		"basic_bolt", "emberburst", "rime_ring", "storm_chain", "falling_star", "scorching_beam", "icicle_lance", "blight_cloud":
			wants.append("Skill_magic_basic_bolt")
			wants.append("Cast_magic")
		"call_skeleton", "bone_golem", "grave_command":
			wants.append("Skill_necro_call_skeleton")
			wants.append("Summon_necro")
		"raise_archer":
			wants.append("Skill_necro_raise_archer")
			wants.append("Skill_necro_call_skeleton")
			wants.append("Summon_necro")
		"charnel_detonation":
			wants.append("Skill_necro_charnel_detonation")
			wants.append("Skill_necro_bone_volley")
			wants.append("Cast_necro")
		"bone_volley", "bone_cage", "soul_drain", "curse_of_rot":
			wants.append("Skill_necro_bone_volley")
			wants.append("Cast_necro")
		"judgment_leap":
			wants.append("Attack_leap")
		"dread_shout":
			wants.append("Attack_slam")
		"pyre_brand":
			wants.append("Attack_sword")
		_:
			pass
	if style == "bow":
		wants.append("Attack_bow")
	elif style == "magic":
		wants.append("Cast_magic")
	elif style == "necro":
		wants.append("Cast_necro")
	elif style == "dual":
		wants.append("Attack_dual")
	else:
		wants.append("Attack_sword")
	return wants


static func color_for(gem_id: String, tags = []) -> Color:
	match gem_id:
		"dread_shout":
			return Color("#c8a060")
		"pyre_brand", "emberburst", "scorching_beam", "falling_star":
			return Color("#ff6a28")
		"judgment_leap":
			return Color("#f0d080")
		"rime_ring", "icicle_lance", "hoarfrost_shot":
			return Color("#9ad4f0")
		"storm_chain":
			return Color("#d8c8ff")
		"bone_volley", "call_skeleton", "raise_archer", "bone_golem", "charnel_detonation", "bone_cage", "soul_drain", "curse_of_rot", "grave_command":
			return Color("#b8e0b0")
		"venom_edge", "blight_cloud":
			return Color("#7dcc62")
		_:
			if typeof(tags) == TYPE_ARRAY and (tags as Array).has("Fire"):
				return Color("#ff8a32")
			if typeof(tags) == TYPE_ARRAY and (tags as Array).has("Cold"):
				return Color("#9ad4f0")
			return Color("#f0e2c8")


static func spawn(parent: Node3D, event: Dictionary, origin: Vector3, aim: Vector3) -> void:
	if parent == null:
		return
	var gem := str(event.get("gemId", ""))
	var kind := str(event.get("kind", ""))
	var color := color_for(gem, event.get("tags", []))
	var at := Vector3(float(event.get("x", origin.x)), 8.0, float(event.get("y", origin.z)))
	if kind == "skill" or kind == "skillCast":
		_cast_burst(parent, gem, origin, aim, color, at, kind)
	elif kind == "slash" or kind == "hit":
		_slash(parent, at, float(event.get("angle", 0.0)), color, gem)
	elif kind == "cast":
		_bolt(parent, origin + Vector3(0, 20, 0), aim + Vector3(0, 14, 0), color, 0.32)
	elif kind == "explosion":
		_ring(parent, at, float(event.get("radius", 28.0)), color, 0.45)
	elif kind == "summon":
		spawn_rise(parent, Vector3(float(event.get("x", origin.x)), 0.0, float(event.get("y", origin.z))))


static func spawn_rise(parent: Node3D, at: Vector3) -> void:
	if parent == null:
		return
	var dirt := Color("#3a2a22")
	var necro := Color("#7dcc8a")
	var bone := Color("#d8d0c0")
	_ring(parent, at, 16.0, dirt, 0.7)
	_ring(parent, at + Vector3(0, 0.4, 0), 11.0, necro, 0.85)
	_puff(parent, at + Vector3(0, 6, 0), necro, 18.0)
	_puff(parent, at + Vector3(2, 14, -1), bone, 10.0)
	_puff(parent, at + Vector3(-2, 10, 2), Color("#4a3a58"), 14.0)


static func _cast_burst(parent: Node3D, gem: String, origin: Vector3, aim: Vector3, color: Color, at: Vector3 = Vector3.ZERO, kind: String = "") -> void:
	var dir := aim - origin
	dir.y = 0.0
	if dir.length() < 0.1:
		dir = Vector3(1, 0, 0)
	dir = dir.normalized()
	match gem:
		"dread_shout":
			_ring(parent, origin + Vector3(0, 2, 0), 110.0, color, 0.55)
			_puff(parent, origin + Vector3(0, 18, 0), color, 22.0)
		"pyre_brand":
			_puff(parent, origin + dir * 18.0 + Vector3(0, 16, 0), color, 16.0)
			_slash(parent, origin + dir * 22.0, atan2(dir.z, dir.x), color, gem)
		"judgment_leap":
			_ring(parent, origin + dir * 36.0, 42.0, color, 0.5)
			_puff(parent, origin + dir * 36.0 + Vector3(0, 6, 0), color, 18.0)
		"whirling_reap", "thousand_cuts", "serrated_dance", "fan_of_knives", "razor_gale":
			_ring(parent, origin, 34.0, color, 0.38)
			_slash(parent, origin + dir * 16.0, atan2(dir.z, dir.x), color, gem)
		"heavy_cleave", "rending_strike", "basic_swing", "riposte", "throat_cut":
			_slash(parent, origin + dir * 20.0 + Vector3(0, 14, 0), atan2(dir.z, dir.x), color, gem)
		"ram_charge":
			var impact := at if kind == "skill" else origin
			_puff(parent, impact + Vector3(0, 8, 0), color, 14.0)
			_slash(parent, impact, atan2(dir.z, dir.x), color, gem)
		"shadow_step", "tumble", "veil_step":
			_puff(parent, origin + Vector3(0, 8, 0), color, 14.0)
			_slash(parent, origin + dir * 28.0, atan2(dir.z, dir.x), color, gem)
		"basic_shot", "split_shot", "skewer_shot", "arrow_rain", "pitch_arrow", "hoarfrost_shot", "wyrmgall_arrow", "ricochet_shot":
			_bolt(parent, origin + Vector3(0, 18, 0), aim + Vector3(0, 14, 0), color, 0.28)
		"basic_bolt", "emberburst", "icicle_lance", "scorching_beam":
			_bolt(parent, origin + Vector3(0, 20, 0), aim + Vector3(0, 14, 0), color, 0.32)
		"rime_ring", "blight_cloud", "bone_cage":
			_ring(parent, aim, 36.0, color, 0.5)
		"storm_chain", "falling_star":
			_puff(parent, aim + Vector3(0, 22, 0), color, 20.0)
			_ring(parent, aim, 24.0, color, 0.4)
		"call_skeleton", "raise_archer", "bone_golem", "grave_command":
			_ring(parent, origin + dir * 20.0, 18.0, color, 0.55)
			_puff(parent, origin + dir * 20.0 + Vector3(0, 10, 0), color, 16.0)
		"charnel_detonation":
			_ring(parent, aim, 56.0, color, 0.55)
			_puff(parent, aim + Vector3(0, 10, 0), color, 18.0)
		"bone_volley", "soul_drain", "curse_of_rot":
			_bolt(parent, origin + Vector3(0, 18, 0), aim + Vector3(0, 12, 0), color, 0.3)
			_puff(parent, aim + Vector3(0, 10, 0), color, 14.0)
		_:
			_slash(parent, origin + dir * 18.0 + Vector3(0, 12, 0), atan2(dir.z, dir.x), color, gem)


static func _slash(parent: Node3D, at: Vector3, angle: float, color: Color, _gem: String) -> void:
	var mesh := QuadMesh.new()
	mesh.size = Vector2(28, 8)
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.material_override = _glow_mat(color, 0.85)
	inst.position = at
	inst.rotation = Vector3(-0.4, -angle, 0.6)
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(inst)
	_fade(inst, 0.22, Vector3(1.4, 1.0, 1.0))


static func _ring(parent: Node3D, at: Vector3, radius: float, color: Color, life: float) -> void:
	var mesh := TorusMesh.new()
	mesh.inner_radius = maxf(2.0, radius * 0.82)
	mesh.outer_radius = maxf(3.0, radius)
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.material_override = _glow_mat(color, 0.7)
	inst.position = Vector3(at.x, 0.6, at.z)
	inst.rotation.x = PI * 0.5
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(inst)
	_fade(inst, life, Vector3(1.25, 1.25, 1.25))


static func _puff(parent: Node3D, at: Vector3, color: Color, radius: float) -> void:
	var mesh := SphereMesh.new()
	mesh.radius = radius * 0.35
	mesh.height = radius * 0.7
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.material_override = _glow_mat(color, 0.55)
	inst.position = at
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(inst)
	_fade(inst, 0.32, Vector3(1.8, 1.8, 1.8))


static func _bolt(parent: Node3D, from: Vector3, to: Vector3, color: Color, life: float) -> void:
	var mesh := CylinderMesh.new()
	var delta := to - from
	var length := maxf(8.0, delta.length())
	mesh.top_radius = 0.7
	mesh.bottom_radius = 1.3
	mesh.height = length
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.material_override = _glow_mat(color, 0.9)
	inst.position = from.lerp(to, 0.5)
	if delta.length() > 0.01:
		inst.look_at(to, Vector3.UP)
		inst.rotate_object_local(Vector3.RIGHT, PI * 0.5)
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(inst)
	_fade(inst, life, Vector3.ONE)


static func _glow_mat(color: Color, alpha: float) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(color.r, color.g, color.b, alpha)
	mat.emission_enabled = true
	mat.emission = color
	mat.emission_energy_multiplier = 1.6
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_DISABLED
	return mat


static func _fade(node: Node3D, life: float, grow: Vector3) -> void:
	var tween := node.create_tween()
	tween.tween_property(node, "scale", grow, life)
	tween.tween_callback(func():
		if is_instance_valid(node):
			node.queue_free()
	)
