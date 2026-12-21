class_name GrimSkillFx
extends RefCounted

# Readable 3D skill flashes. Blade skills, bows, spells, and necro casts
# each get a short burst so a hit reads at a glance.

const BLADE_GEMS: PackedStringArray = [
	"basic_swing", "heavy_cleave", "whirling_reap", "ram_charge", "rending_strike",
	"riposte", "dread_shout", "pyre_brand", "judgment_leap",
	"shadow_step", "fan_of_knives", "serrated_dance",
	"venom_edge", "razor_gale", "throat_cut",
	"tumble", "thousand_cuts",
]
const MOVE_GEMS: PackedStringArray = [
	"judgment_leap", "ram_charge", "shadow_step", "tumble", "veil_step",
]
const FX_SKEWER := "res://assets/models/fx/fx_skewer_shot.glb"
const FX_RAIN := "res://assets/models/fx/fx_arrow_rain.glb"
const FX_EMBER := "res://assets/models/fx/fx_emberburst.glb"
const FX_PITCH := "res://assets/models/fx/fx_pitch_arrow.glb"
const FX_FROST := "res://assets/models/fx/fx_hoarfrost_shot.glb"
const FX_RIME := "res://assets/models/fx/fx_rime_ring.glb"
const FX_WYRM := "res://assets/models/fx/fx_wyrmgall_arrow.glb"
const FX_RICOCHET := "res://assets/models/fx/fx_ricochet_shot.glb"
const FX_STORM := "res://assets/models/fx/fx_storm_chain.glb"
const FX_STAR := "res://assets/models/fx/fx_falling_star.glb"
const FX_VEIL := "res://assets/models/fx/fx_veil_step.glb"
const FX_BEAM := "res://assets/models/fx/fx_scorching_beam.glb"
const RAIN_RING_RADIUS := 58.0
const EMBER_RING_RADIUS := 40.0
const PITCH_POOL_RADIUS := 30.0
const FROST_PATCH_RADIUS := 24.0
const RIME_RING_RADIUS := 74.0
const WYRM_SPLASH_RADIUS := 28.0
const STORM_RING_RADIUS := 26.0
const STAR_RING_RADIUS := 52.0
const STAR_DELAY := 1.0
const STAR_HEIGHT := 96.0
const STAR_FALL := 0.38
const VEIL_SMOKE_RADIUS := 36.0
const BEAM_LINE := 220.0
const BEAM_LIFE := 1.1
const PITCH_BURN := 4.0
const RIME_CHARGE := 0.36
const STORM_CHARGE := 0.32
const STAR_FLARE := 0.36
const BOLT_LENGTH := 100.0
const WAND_TIP := Vector3(0.0, 0.0, -0.5537)
const RAIN_COUNT := 8
const RAIN_FALL := 0.3
const RAIN_STAGGER := 0.055
const RAIN_HEIGHT := 74.0

static var _fx_cache: Dictionary = {}
static var _live_rains: Dictionary = {}
static var _live_pools: Dictionary = {}
static var _live_rimes: Dictionary = {}
static var _live_stars: Dictionary = {}
static var _live_beams: Dictionary = {}


static func is_blade(gem_id: String) -> bool:
	return BLADE_GEMS.has(gem_id)


static func is_movement_gem(gem_id: String, tags = []) -> bool:
	if MOVE_GEMS.has(gem_id):
		return true
	return GrimSim.is_movement_skill(tags)


static func clip_for(gem_id: String, style: String) -> PackedStringArray:
	var wants := PackedStringArray()
	if is_blade(gem_id):
		if (gem_id == "venom_edge" or gem_id == "tumble") and style == "bow":
			pass
		elif gem_id == "shadow_step" or gem_id == "fan_of_knives" or gem_id == "venom_edge" or gem_id == "razor_gale" or gem_id == "throat_cut" or gem_id == "tumble" or gem_id == "thousand_cuts":
			wants.append("Skill_dual_%s" % gem_id)
		else:
			var hand := "dual" if style == "dual" else "sword"
			wants.append("Skill_%s_%s" % [hand, gem_id])
			wants.append("Skill_sword_%s" % gem_id)
	match gem_id:
		"basic_shot":
			wants.append("Skill_bow_basic_shot")
			wants.append("Attack_bow")
		"split_shot":
			wants.append("Skill_bow_split_shot")
			wants.append("Attack_bow")
		"wyrmgall_arrow":
			wants.append("Skill_bow_wyrmgall_arrow")
			wants.append("Skill_bow_split_shot")
			wants.append("Attack_bow")
		"ricochet_shot":
			wants.append("Skill_bow_ricochet_shot")
			wants.append("Skill_bow_split_shot")
			wants.append("Attack_bow")
		"skewer_shot":
			wants.append("Skill_bow_skewer_shot")
			wants.append("Skill_bow_split_shot")
			wants.append("Attack_bow")
		"arrow_rain":
			wants.append("Skill_bow_arrow_rain")
			wants.append("Skill_bow_split_shot")
			wants.append("Attack_bow")
		"pitch_arrow":
			wants.append("Skill_bow_pitch_arrow")
			wants.append("Skill_bow_split_shot")
			wants.append("Attack_bow")
		"hoarfrost_shot":
			wants.append("Skill_bow_hoarfrost_shot")
			wants.append("Skill_bow_split_shot")
			wants.append("Attack_bow")
		"storm_chain":
			wants.append("Skill_magic_storm_chain")
			wants.append("Skill_magic_basic_bolt")
			wants.append("Cast_magic")
		"falling_star":
			wants.append("Skill_magic_falling_star")
			wants.append("Skill_magic_basic_bolt")
			wants.append("Cast_magic")
		"veil_step":
			wants.append("Skill_magic_veil_step")
			wants.append("Skill_magic_basic_bolt")
			wants.append("Cast_magic")
			wants.append("Cast_necro")
		"scorching_beam":
			wants.append("Skill_magic_scorching_beam")
			wants.append("Skill_magic_basic_bolt")
			wants.append("Cast_magic")
		"basic_bolt", "icicle_lance", "blight_cloud":
			wants.append("Skill_magic_basic_bolt")
			wants.append("Cast_magic")
		"emberburst":
			wants.append("Skill_magic_emberburst")
			wants.append("Skill_magic_basic_bolt")
			wants.append("Cast_magic")
		"rime_ring":
			wants.append("Skill_magic_rime_ring")
			wants.append("Skill_magic_basic_bolt")
			wants.append("Cast_magic")
		"call_skeleton":
			wants.append("Skill_necro_call_skeleton")
			wants.append("Summon_necro")
		"bone_golem":
			wants.append("Skill_necro_bone_golem")
			wants.append("Skill_necro_call_skeleton")
			wants.append("Summon_necro")
		"grave_command":
			wants.append("Skill_necro_grave_command")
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
		"bone_cage":
			wants.append("Skill_necro_bone_cage")
			wants.append("Cast_necro")
		"soul_drain":
			wants.append("Skill_necro_soul_drain")
			wants.append("Cast_necro")
		"curse_of_rot":
			wants.append("Skill_necro_curse_of_rot")
			wants.append("Skill_necro_bone_volley")
			wants.append("Cast_necro")
		"bone_volley":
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
		"pyre_brand", "emberburst", "pitch_arrow":
			return Color("#ff6a28")
		"falling_star":
			return Color("#ffb050")
		"scorching_beam":
			return Color("#ff7030")
		"veil_step":
			return Color("#c8b8e8")
		"judgment_leap":
			return Color("#f0d080")
		"rime_ring", "icicle_lance", "hoarfrost_shot":
			return Color("#9ad4f0")
		"storm_chain":
			return Color("#d8c8ff")
		"bone_volley", "call_skeleton", "raise_archer", "bone_golem", "charnel_detonation", "bone_cage", "soul_drain", "curse_of_rot", "grave_command":
			return Color("#b8e0b0")
		"venom_edge", "blight_cloud", "wyrmgall_arrow":
			return Color("#8dcc44")
		"ricochet_shot":
			return Color("#f0e090")
		"shadow_step":
			return Color("#8a9a88")
		"fan_of_knives":
			return Color("#c0c8b0")
		"serrated_dance":
			return Color("#b04040")
		"razor_gale":
			return Color("#d0d8e0")
		"throat_cut":
			return Color("#e05050")
		"tumble":
			return Color("#b8c8a0")
		"thousand_cuts":
			return Color("#f0e0c0")
		_:
			if typeof(tags) == TYPE_ARRAY and (tags as Array).has("Fire"):
				return Color("#ff8a32")
			if typeof(tags) == TYPE_ARRAY and (tags as Array).has("Cold"):
				return Color("#9ad4f0")
			return Color("#f0e2c8")


static func spawn(parent: Node3D, event: Dictionary, origin: Vector3, aim: Vector3, actor: Node3D = null) -> void:
	if parent == null:
		return
	var gem := str(event.get("gemId", ""))
	var kind := str(event.get("kind", ""))
	var color := color_for(gem, event.get("tags", []))
	var at := Vector3(float(event.get("x", origin.x)), 8.0, float(event.get("y", origin.z)))
	if kind == "skill" or kind == "skillCast":
		if (gem == "razor_gale" or gem == "thousand_cuts") and event.has("radius"):
			return
		if gem == "pitch_arrow" and float(event.get("radius", 0.0)) > 0.0:
			return
		if gem == "ricochet_shot" and event.has("x2"):
			_ricochet_bounce(parent, event, at)
			return
		if gem == "storm_chain" and kind == "skill":
			_storm_chain(parent, event, origin, aim)
			return
		if gem == "falling_star" and kind == "skill":
			_falling_star(parent, event, origin, aim, actor)
			return
		if gem == "veil_step" and kind == "skill":
			_veil_step(parent, event, origin, aim)
			return
		if gem == "scorching_beam" and kind == "skill":
			_scorching_beam(parent, event, origin, aim, actor)
			return
		if kind == "skillCast" and (gem == "storm_chain" or gem == "wyrmgall_arrow" or gem == "ricochet_shot" or gem == "falling_star" or gem == "veil_step" or gem == "scorching_beam"):
			return
		_cast_burst(parent, gem, origin, aim, color, at, kind, event)
	elif kind == "mark" and gem == "arrow_rain":
		_start_rain(parent, event, true)
	elif kind == "mark" and gem == "falling_star":
		_start_star(parent, event, true)
	elif kind == "slash" or kind == "hit":
		if gem == "skewer_shot":
			_skewer_spark(parent, at, float(event.get("angle", 0.0)))
		elif gem == "hoarfrost_shot":
			_frost_shatter(parent, at)
		elif gem == "wyrmgall_arrow":
			_wyrm_splash(parent, at)
		elif gem == "ricochet_shot":
			_ricochet_spark(parent, at)
		else:
			_slash(parent, at, float(event.get("angle", 0.0)), color, gem)
	elif kind == "cast":
		_bolt(parent, origin + Vector3(0, 20, 0), aim + Vector3(0, 14, 0), color, 0.32)
	elif kind == "explosion":
		if gem == "emberburst":
			_ember_splash(parent, at, float(event.get("radius", EMBER_RING_RADIUS)))
		elif gem == "pitch_arrow":
			_start_pitch_pool(parent, event, at)
		elif gem == "rime_ring":
			_start_rime(parent, event, origin, false)
		else:
			_ring(parent, at, float(event.get("radius", 28.0)), color, 0.45)
	elif kind == "burn" and gem == "pitch_arrow":
		_start_pitch_pool(parent, event, at)
	elif kind == "summon":
		spawn_rise(parent, Vector3(float(event.get("x", origin.x)), 0.0, float(event.get("y", origin.z))))


static func spawn_charnel_fallback(parent: Node3D, at: Vector3, radius: float) -> void:
	if parent == null:
		return
	_puff(parent, at + Vector3(0, 10, 0), Color("#b8e0b0"), 18.0)
	_ring(parent, at, minf(radius, 28.0), Color("#b8e0b0"), 0.45)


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


static func make_projectile(pr: Dictionary) -> Node3D:
	var gem := str(pr.get("gemId", ""))
	if gem == "skewer_shot":
		var lance := _clone_parts(FX_SKEWER, PackedStringArray(["SkewerArrow", "SkewerCore", "SkewerWindCone", "SkewerTrail"]))
		if lance:
			lance.set_meta("plus_z", false)
			lance.set_meta("fly_y", 18.0)
		return lance
	if gem == "emberburst":
		var ember := _clone_parts(FX_EMBER, PackedStringArray(["EmberCore", "EmberFlameHalo", "EmberSwirl", "EmberTrail"]))
		if ember:
			ember.set_meta("plus_z", false)
			ember.set_meta("fly_y", 20.0)
		return ember
	if gem == "pitch_arrow":
		var pitch := _clone_parts(FX_PITCH, PackedStringArray(["PitchArrow", "PitchTipFlame", "PitchSmokeTrail"]))
		if pitch:
			pitch.set_meta("plus_z", false)
			pitch.set_meta("fly_y", 18.0)
		return pitch
	if gem == "hoarfrost_shot":
		var frost := _clone_parts(FX_FROST, PackedStringArray(["FrostArrow", "FrostTipGlimmer", "FrostMistTrail"]))
		if frost:
			frost.set_meta("plus_z", false)
			frost.set_meta("fly_y", 18.0)
		return frost
	if gem == "wyrmgall_arrow":
		var wyrm := _clone_parts(FX_WYRM, PackedStringArray(["WyrmgallArrow", "WyrmgallTipGlow", "WyrmgallTrail"]))
		if wyrm:
			wyrm.set_meta("plus_z", false)
			wyrm.set_meta("fly_y", 18.0)
		return wyrm
	if gem == "ricochet_shot":
		var bounce := _clone_parts(FX_RICOCHET, PackedStringArray(["RicochetArrow", "RicochetTrail"]))
		if bounce:
			bounce.set_meta("plus_z", false)
			bounce.set_meta("fly_y", 18.0)
		return bounce
	return null


static func prepare_fx(root: Node) -> void:
	if root == null:
		return
	if root is GeometryInstance3D:
		(root as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if root is MeshInstance3D:
		var mesh := root as MeshInstance3D
		if mesh.mesh != null:
			for i in mesh.mesh.get_surface_count():
				var mat := mesh.get_active_material(i)
				if mat == null:
					mat = _glow_mat(Color("#f0e2c8"), 0.85)
					mesh.set_surface_override_material(i, mat)
				_tune_fx_material(mat)
	for child in root.get_children():
		prepare_fx(child)


static func missing_materials(root: Node) -> int:
	var missing := 0
	if root is MeshInstance3D:
		var mesh := root as MeshInstance3D
		if mesh.mesh != null:
			for i in mesh.mesh.get_surface_count():
				if mesh.get_active_material(i) == null:
					missing += 1
	for child in root.get_children():
		missing += missing_materials(child)
	return missing


static func _cast_burst(parent: Node3D, gem: String, origin: Vector3, aim: Vector3, color: Color, at: Vector3 = Vector3.ZERO, kind: String = "", event: Dictionary = {}) -> void:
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
		"whirling_reap":
			_ring(parent, origin, 34.0, color, 0.38)
			_slash(parent, origin + dir * 16.0, atan2(dir.z, dir.x), color, gem)
		"heavy_cleave", "rending_strike", "basic_swing", "riposte":
			_slash(parent, origin + dir * 20.0 + Vector3(0, 14, 0), atan2(dir.z, dir.x), color, gem)
		"ram_charge":
			var impact := at if kind == "skill" else origin
			_puff(parent, impact + Vector3(0, 8, 0), color, 14.0)
			_slash(parent, impact, atan2(dir.z, dir.x), color, gem)
		"shadow_step":
			_shadow_step(parent, origin, aim, color, event)
		"fan_of_knives":
			_fan_of_knives(parent, origin, dir, color, event)
		"serrated_dance":
			_serrated_dance(parent, origin, color)
		"venom_edge":
			_venom_edge(parent, origin, color)
		"razor_gale":
			_razor_gale(parent, origin, color)
		"throat_cut":
			_throat_cut(parent, origin, dir, color)
		"tumble":
			_tumble(parent, origin, dir, color, event)
		"thousand_cuts":
			_thousand_cuts(parent, origin, dir, color)
		"veil_step":
			_veil_step(parent, event, origin, aim)
		"skewer_shot":
			_skewer_flash(parent, origin + Vector3(0, 18, 0), aim + Vector3(0, 14, 0))
		"arrow_rain":
			if float(event.get("radius", 0.0)) > 0.0:
				_start_rain(parent, event, true)
			else:
				_rain_launch(parent, origin, aim)
				_start_rain(parent, event, false)
		"basic_shot", "split_shot":
			_bolt(parent, origin + Vector3(0, 18, 0), aim + Vector3(0, 14, 0), color, 0.28)
		"wyrmgall_arrow":
			_wyrm_flash(parent, origin + Vector3(0, 18, 0), aim + Vector3(0, 14, 0))
		"ricochet_shot":
			_ricochet_flash(parent, origin + Vector3(0, 18, 0), aim + Vector3(0, 14, 0))
		"pitch_arrow":
			_pitch_flash(parent, origin + Vector3(0, 18, 0), aim + Vector3(0, 14, 0))
		"hoarfrost_shot":
			_frost_flash(parent, origin + Vector3(0, 18, 0), aim + Vector3(0, 14, 0))
		"emberburst":
			_ember_charge(parent, origin + Vector3(0, 20, 0), aim + Vector3(0, 14, 0))
		"basic_bolt", "icicle_lance":
			_bolt(parent, origin + Vector3(0, 20, 0), aim + Vector3(0, 14, 0), color, 0.32)
		"scorching_beam":
			_scorching_beam(parent, event, origin, aim, null)
		"rime_ring":
			_rime_cast(parent, origin, aim, event)
		"blight_cloud":
			_ring(parent, aim, 36.0, color, 0.5)
		"bone_cage":
			pass
		"falling_star":
			_falling_star(parent, event, origin, aim, null)
		"call_skeleton":
			_ring(parent, origin + dir * 20.0, 18.0, color, 0.55)
			_puff(parent, origin + dir * 20.0 + Vector3(0, 10, 0), color, 16.0)
		"bone_golem":
			pass
		"grave_command":
			pass
		"raise_archer":
			pass
		"charnel_detonation":
			pass
		"soul_drain":
			pass
		"curse_of_rot":
			pass
		"bone_volley":
			_bolt(parent, origin + Vector3(0, 18, 0), aim + Vector3(0, 12, 0), color, 0.3)
			_puff(parent, aim + Vector3(0, 10, 0), color, 14.0)
		_:
			_slash(parent, origin + dir * 18.0 + Vector3(0, 12, 0), atan2(dir.z, dir.x), color, gem)


static func _shadow_step(parent: Node3D, origin: Vector3, aim: Vector3, color: Color, event: Dictionary) -> void:
	var depart := origin
	if event.has("x2") and event.has("y2"):
		depart = Vector3(float(event.get("x2", origin.x)), 0.0, float(event.get("y2", origin.z)))
	var arrive := Vector3(float(event.get("x", aim.x)), 0.0, float(event.get("y", aim.z)))
	if arrive.distance_to(origin) < 1.0:
		arrive = origin
	_ground_decal(parent, depart, 18.0, color, 0.42, "res://assets/textures/fx_ground_ring.png")
	_mist(parent, depart + Vector3(0, 8, 0), color, 0.42)
	_ground_decal(parent, arrive, 22.0, color, 0.55, "res://assets/textures/fx_ground_ring.png")
	_mist(parent, arrive + Vector3(0, 10, 0), color, 0.55)
	var angle := atan2((arrive - depart).z, (arrive - depart).x)
	_slash(parent, arrive + Vector3(-6, 16, 4), angle + 0.5, color, "shadow_step")
	_slash(parent, arrive + Vector3(6, 16, 4), angle - 0.5, color, "shadow_step")


static func _fan_of_knives(parent: Node3D, origin: Vector3, dir: Vector3, color: Color, event: Dictionary) -> void:
	var count := clampi(int(event.get("count", 5)), 1, 5)
	var base := atan2(dir.z, dir.x)
	_sprite(parent, origin + dir * 10.0 + Vector3(0, 16, 0), "res://assets/textures/fx_spark.png", color, 12.0, 0.18)
	for i in count:
		var fan := 0.0 if count == 1 else (float(i) / float(count - 1) - 0.5) * 0.55
		var heading := base + fan
		var shot_dir := Vector3(cos(heading), 0.0, sin(heading))
		_thrown_dagger(parent, origin + Vector3(0, 14, 0), shot_dir, color)


static func _serrated_dance(parent: Node3D, origin: Vector3, color: Color) -> void:
	_spin_ring(parent, origin + Vector3(0, 14, 0), 28.0, color, 0.55, 1.0)
	_spin_ring(parent, origin + Vector3(0, 17, 0), 22.0, Color("#d06060"), 0.55, -1.2)
	_sprite(parent, origin + Vector3(0, 12, 0), "res://assets/textures/fx_bleed_splatter.png", color, 22.0, 0.42)
	_ground_decal(parent, origin, 26.0, color, 0.62, "res://assets/textures/fx_ground_ring.png")
	_spin_ring(parent, origin + Vector3(0, 0.6, 0), 24.0, color, 0.62, 1.0)


static func _venom_edge(parent: Node3D, origin: Vector3, color: Color) -> void:
	var tint := color if color != Color("#f0e2c8") else Color("#7dcc4a")
	var drop := "res://assets/textures/fx_poison_drop.png"
	for i in 4:
		var side := -1.0 if i < 2 else 1.0
		var local := float(i % 2)
		var puff := _sprite_node(drop, tint, 10.0)
		parent.add_child(puff)
		puff.position = origin + Vector3(side * (6.0 + local * 2.0), 12.0 + local * 3.0, 6.0)
		var dest := puff.position + Vector3(side * 8.0, 8.0, 4.0 + local * 2.0)
		var tween := puff.create_tween()
		tween.tween_property(puff, "position", dest, 0.56)
		tween.parallel().tween_property(puff, "scale", Vector3(1.7, 1.7, 1.7), 0.56)
		tween.tween_callback(func():
			if is_instance_valid(puff):
				puff.queue_free()
		)
	_ground_decal(parent, origin, 22.0, Color("#b6e08a") if tint == Color("#7dcc4a") else tint, 0.68, "res://assets/textures/fx_ground_ring.png")
	_ring(parent, origin, 18.0, tint, 0.55)


static func _razor_gale(parent: Node3D, origin: Vector3, color: Color) -> void:
	var tint := color if color != Color("#f0e2c8") else Color("#d0d8e0")
	var bright := Color("#eef3f6") if tint == Color("#d0d8e0") else tint
	_spin_ring(parent, origin + Vector3(0, 14, 0), 30.0, tint, 0.85, 2.0)
	_spin_ring(parent, origin + Vector3(0, 18, 0), 24.0, bright, 0.85, -2.2)
	_ground_decal(parent, origin, 28.0, tint, 0.9, "res://assets/textures/fx_ground_ring.png")
	_spin_ring(parent, origin + Vector3(0, 0.6, 0), 26.0, tint, 0.9, 1.5)
	var ribbon := "res://assets/textures/fx_wind_ribbon.png"
	for i in 4:
		var sprite := _sprite_node(ribbon, tint, 16.0)
		parent.add_child(sprite)
		var ang := float(i) * (PI * 0.5)
		sprite.position = origin + Vector3(sin(ang) * 12.0, 12.0 + float(i % 2) * 4.0, cos(ang) * 12.0)
		var tween := sprite.create_tween()
		tween.tween_property(sprite, "position", origin + Vector3(sin(ang + TAU) * 16.0, 16.0, cos(ang + TAU) * 16.0), 0.85)
		tween.parallel().tween_property(sprite, "scale", Vector3(1.5, 0.7, 1.0), 0.85)
		tween.tween_callback(func():
			if is_instance_valid(sprite):
				sprite.queue_free()
		)
	_sparks(parent, origin + Vector3(0, 14, 0), tint, 8, 18.0)


static func _tumble(parent: Node3D, origin: Vector3, dir: Vector3, color: Color, event: Dictionary) -> void:
	var tint := color if color != Color("#f0e2c8") else Color("#b8c8a0")
	var depart := origin
	if event.has("x2") and event.has("y2"):
		depart = Vector3(float(event.get("x2", origin.x)), 0.0, float(event.get("y2", origin.z)))
	var arrive := Vector3(float(event.get("x", origin.x)), 0.0, float(event.get("y", origin.z)))
	if arrive.distance_to(origin) < 1.0:
		arrive = origin
	_ground_decal(parent, depart, 16.0, tint, 0.38, "res://assets/textures/fx_ground_ring.png")
	_ground_decal(parent, arrive, 22.0, tint, 0.5, "res://assets/textures/fx_ground_ring.png")
	_puff(parent, depart + Vector3(0, 6, 0), Color("#9a8b78"), 12.0)
	_puff(parent, arrive + Vector3(0, 5, 0), Color("#9a8b78"), 14.0)
	var wind := "res://assets/textures/fx_wind_ribbon.png"
	var gust := "res://assets/textures/fx_charge_gust.png"
	for i in 4:
		var along := depart.lerp(arrive, float(i) / 3.0)
		var sprite := _sprite_node(wind, tint, 16.0)
		parent.add_child(sprite)
		sprite.position = along + Vector3(0, 10.0 + float(i % 2) * 2.0, 0)
		var tween := sprite.create_tween()
		tween.tween_property(sprite, "position", sprite.position - dir * 10.0 + Vector3(0, 3, 0), 0.42)
		tween.parallel().tween_property(sprite, "scale", Vector3(1.4, 0.55, 1.0), 0.42)
		tween.tween_callback(func():
			if is_instance_valid(sprite):
				sprite.queue_free()
		)
	_sprite(parent, arrive + Vector3(0, 12, 0), gust, tint, 18.0, 0.36)
	_sprite(parent, arrive + Vector3(0, 14, 0), "res://assets/textures/fx_shadow_mist.png", Color("#dce6cc") if tint == Color("#b8c8a0") else tint, 14.0, 0.4)


static func _thousand_cuts(parent: Node3D, origin: Vector3, dir: Vector3, color: Color) -> void:
	var tint := color if color != Color("#f0e2c8") else Color("#f0e0c0")
	var steel := Color("#e8eef2") if tint == Color("#f0e0c0") else tint
	var flurry := "res://assets/textures/fx_flurry_slash.png"
	var base := atan2(dir.z, dir.x)
	for i in 8:
		var yaw := base - 0.7 + float(i % 5) * 0.35
		var at := origin + Vector3(sin(yaw) * 8.0, 15.0 + float(i % 3), cos(yaw) * 8.0)
		var slash := _sprite_node(flurry, tint if i % 2 == 0 else steel, 18.0)
		parent.add_child(slash)
		slash.position = at
		slash.rotation.y = yaw
		var wait := 0.05 + float(i) * 0.12
		var tween := slash.create_tween()
		tween.tween_interval(wait)
		tween.tween_property(slash, "scale", Vector3(1.15, 1.15, 1.15), 0.04)
		tween.tween_property(slash, "modulate:a", 0.0, 0.08)
		tween.tween_callback(func():
			if is_instance_valid(slash):
				slash.queue_free()
		)
		_sparks(parent, at, tint, 2, 10.0)
	_ground_decal(parent, origin, 20.0, tint, 0.7, "res://assets/textures/fx_ground_ring.png")
	_puff(parent, origin + Vector3(0, 4, 0), Color("#9a8b78"), 12.0)


static func _throat_cut(parent: Node3D, origin: Vector3, dir: Vector3, color: Color) -> void:
	var tint := color if color != Color("#f0e2c8") else Color("#e05050")
	var angle := atan2(dir.z, dir.x)
	_narrow_slash(parent, origin + dir * 18.0 + Vector3(0, 17, 0), angle, tint)
	_sprite(parent, origin + dir * 16.0 + Vector3(0, 18, 0), "res://assets/textures/fx_spark.png", Color("#ff6a6a"), 14.0, 0.18)
	_sprite(parent, origin + dir * 16.0 + Vector3(0, 14, 0), "res://assets/textures/fx_bleed_splatter.png", tint, 20.0, 0.36)
	_sparks(parent, origin + dir * 12.0 + Vector3(0, 16, 0), tint, 8, 12.0)


static func _wyrm_flash(parent: Node3D, from: Vector3, to: Vector3) -> void:
	var flash := _clone_parts(FX_WYRM, PackedStringArray(["WyrmgallReleaseFlash"]))
	if flash == null:
		_bolt(parent, from, to, Color("#8dcc44"), 0.28)
		return
	parent.add_child(flash)
	flash.position = from
	_aim_neg_z(flash, to)
	_fade(flash, 0.18, Vector3(1.4, 1.4, 1.4))


static func _wyrm_splash(parent: Node3D, at: Vector3) -> void:
	var burst := _clone_parts(FX_WYRM, PackedStringArray(["WyrmgallSplashDecal", "WyrmgallBurst", "WyrmgallDroplets"]))
	if burst == null:
		_puff(parent, at + Vector3(0, 10, 0), Color("#8dcc44"), 16.0)
		_ring(parent, at, WYRM_SPLASH_RADIUS, Color("#8dcc44"), 0.5)
		return
	parent.add_child(burst)
	burst.position = Vector3(at.x, 0.0, at.z)
	_fade(burst, 0.62, Vector3(1.15, 1.15, 1.15))


static func _ricochet_flash(parent: Node3D, from: Vector3, to: Vector3) -> void:
	var flash := _clone_parts(FX_RICOCHET, PackedStringArray(["RicochetReleaseFlash"]))
	if flash == null:
		_bolt(parent, from, to, Color("#f0e090"), 0.28)
		return
	parent.add_child(flash)
	flash.position = from
	_aim_neg_z(flash, to)
	_fade(flash, 0.18, Vector3(1.4, 1.4, 1.4))


static func _ricochet_spark(parent: Node3D, at: Vector3) -> void:
	var spark := _clone_parts(FX_RICOCHET, PackedStringArray(["RicochetBounceSpark"]))
	if spark == null:
		_puff(parent, at + Vector3(0, 8, 0), Color("#f0e090"), 12.0)
		return
	parent.add_child(spark)
	spark.position = Vector3(at.x, 16.0, at.z)
	_fade(spark, 0.26, Vector3(1.5, 1.5, 1.5))


static func _ricochet_bounce(parent: Node3D, event: Dictionary, at: Vector3) -> void:
	_ricochet_spark(parent, at)
	var from := Vector3(float(event.get("x", at.x)), 16.0, float(event.get("y", at.z)))
	var to := Vector3(float(event.get("x2", from.x)), 16.0, float(event.get("y2", from.z)))
	_stretch_fx(parent, FX_RICOCHET, PackedStringArray(["RicochetArcTrail"]), from, to, true, 0.28)


static func _storm_charge(parent: Node3D, origin: Vector3, aim: Vector3) -> void:
	var charge := _clone_parts(FX_STORM, PackedStringArray(["StormChargeCore", "StormChargeArcs"]))
	if charge == null:
		_puff(parent, origin + Vector3(0, 22, 0), Color("#f4e27a"), 14.0)
		return
	parent.add_child(charge)
	charge.position = origin + Vector3(0, 22, 0)
	_aim_neg_z(charge, aim + Vector3(0, 14, 0))
	_fade(charge, STORM_CHARGE, Vector3(1.45, 1.45, 1.45))


static func _storm_chain(parent: Node3D, event: Dictionary, origin: Vector3, aim: Vector3) -> void:
	var from := origin + Vector3(0, 22, 0)
	var to := Vector3(float(event.get("x2", aim.x)), 16.0, float(event.get("y2", aim.z)))
	if event.has("x") and event.has("y") and Vector2(float(event.get("x", origin.x)), float(event.get("y", origin.z))).distance_to(Vector2(origin.x, origin.z)) > 8.0:
		from = Vector3(float(event.get("x", origin.x)), 16.0, float(event.get("y", origin.z)))
	else:
		_storm_charge(parent, origin, aim)
	_stretch_fx(parent, FX_STORM, PackedStringArray(["StormBoltMain", "StormBoltFork"]), from, to, true, 0.3)
	var hit := _clone_parts(FX_STORM, PackedStringArray(["StormHitBurst", "StormGroundRing"]))
	if hit == null:
		_puff(parent, to, Color("#f4e27a"), 16.0)
		_ring(parent, Vector3(to.x, 0.0, to.z), STORM_RING_RADIUS, Color("#d8c8ff"), 0.4)
		return
	parent.add_child(hit)
	hit.position = Vector3(to.x, 0.0, to.z)
	_fade(hit, 0.42, Vector3(1.15, 1.15, 1.15))


static func _stretch_fx(parent: Node3D, path: String, names: PackedStringArray, from: Vector3, to: Vector3, plus_z: bool, life: float) -> void:
	var bolt := _clone_parts(path, names)
	if bolt == null:
		_bolt(parent, from, to, Color("#f4e27a"), life)
		return
	parent.add_child(bolt)
	bolt.position = from
	var delta := to - from
	var dist := maxf(8.0, delta.length())
	if delta.length() > 0.01:
		bolt.look_at(to, aim_up_for(from, to), plus_z)
	bolt.scale = Vector3(1.0, 1.0, dist / BOLT_LENGTH)
	_hold_free(bolt, life)


static func wand_tip_of(actor: Node3D, fallback: Vector3) -> Vector3:
	if actor == null or not is_instance_valid(actor):
		return fallback
	var node := actor.find_child("Weapon_Wand", true, false)
	if node == null:
		node = actor.find_child("hand_R_socket", true, false)
	if node is Node3D:
		return (node as Node3D).to_global(WAND_TIP)
	return fallback


static func _falling_star(parent: Node3D, event: Dictionary, origin: Vector3, aim: Vector3, actor: Node3D) -> void:
	var land := float(event.get("radius", 0.0)) > 0.0
	if not land:
		var tip := wand_tip_of(actor, origin + Vector3(0, 22, 0))
		var flare := _clone_parts(FX_STAR, PackedStringArray(["StarWandFlare"]))
		if flare:
			parent.add_child(flare)
			flare.position = tip
			_fade(flare, STAR_FLARE, Vector3(1.45, 1.45, 1.45))
		else:
			_puff(parent, tip, Color("#ffb050"), 14.0)
	_start_star(parent, event, land)


static func _start_star(parent: Node3D, event: Dictionary, impact: bool) -> void:
	if parent == null or not parent.is_inside_tree():
		return
	var x := float(event.get("x2", event.get("x", 0.0))) if not impact else float(event.get("x", 0.0))
	var z := float(event.get("y2", event.get("y", 0.0))) if not impact else float(event.get("y", 0.0))
	if impact or str(event.get("kind", "")) == "mark":
		x = float(event.get("x", x))
		z = float(event.get("y", z))
	var radius := float(event.get("radius", STAR_RING_RADIUS))
	if radius <= 0.0:
		radius = STAR_RING_RADIUS
	var delay := 0.0 if impact else maxf(0.0, float(event.get("delay", STAR_DELAY)))
	var key := "%s:%d:%d" % [str(event.get("casterId", event.get("id", "?"))), int(round(x)), int(round(z))]
	if _live_stars.has(key) and is_instance_valid(_live_stars[key]):
		var live := _live_stars[key] as Node3D
		if impact and live and not bool(live.get_meta("dropping", false)):
			live.set_meta("dropping", true)
			_plunge_star(parent, x, z, radius)
		return
	var ring := _clone_parts(FX_STAR, PackedStringArray(["StarTargetRing"]))
	if ring == null:
		_ring(parent, Vector3(x, 0.0, z), radius, Color("#ffb050"), delay + 0.8)
		return
	parent.add_child(ring)
	ring.position = Vector3(x, 0.4, z)
	ring.scale = Vector3.ONE * (radius / STAR_RING_RADIUS)
	ring.set_meta("dropping", delay <= 0.0)
	_live_stars[key] = ring
	_drop_star(parent, ring, x, z, radius, delay)


static func _drop_star(parent: Node3D, ring: Node3D, x: float, z: float, radius: float, delay: float) -> void:
	if ring == null or not ring.is_inside_tree():
		return
	var life := delay + STAR_FALL + 0.55
	var tween := ring.create_tween()
	tween.tween_interval(life)
	tween.tween_callback(func():
		if is_instance_valid(ring):
			ring.queue_free()
	)
	var wait := ring.create_tween()
	wait.tween_interval(delay)
	wait.tween_callback(func():
		if is_instance_valid(ring):
			ring.set_meta("dropping", true)
		_plunge_star(parent, x, z, radius)
	)


static func _plunge_star(parent: Node3D, x: float, z: float, radius: float) -> void:
	if parent == null or not is_instance_valid(parent) or not parent.is_inside_tree():
		return
	var meteor := _clone_parts(FX_STAR, PackedStringArray(["StarMeteor", "StarMeteorTail"]))
	var from := Vector3(x + 6.0, STAR_HEIGHT, z - 4.0)
	var to := Vector3(x, 0.0, z)
	if meteor:
		parent.add_child(meteor)
		meteor.position = from
		if from.distance_to(to) > 0.01:
			meteor.look_at(to, aim_up_for(from, to), true)
		var tween := meteor.create_tween()
		tween.tween_property(meteor, "position", to, STAR_FALL)
		tween.tween_callback(func():
			if is_instance_valid(meteor):
				meteor.queue_free()
			_star_impact(parent, x, z, radius)
		)
	else:
		_star_impact(parent, x, z, radius)


static func _star_impact(parent: Node3D, x: float, z: float, radius: float) -> void:
	if parent == null or not is_instance_valid(parent):
		return
	var boom := _clone_parts(FX_STAR, PackedStringArray(["StarShockwave", "StarCraterDecal", "StarImpactBurst", "StarEmbers"]))
	if boom == null:
		_ring(parent, Vector3(x, 0.0, z), radius, Color("#ffb050"), 0.5)
		_puff(parent, Vector3(x, 12.0, z), Color("#ffb050"), 20.0)
		return
	parent.add_child(boom)
	boom.position = Vector3(x, 0.0, z)
	boom.scale = Vector3.ONE * (maxf(8.0, radius) / STAR_RING_RADIUS)
	_fade(boom, 0.7, Vector3(1.15, 1.15, 1.15))


static func _veil_step(parent: Node3D, event: Dictionary, origin: Vector3, aim: Vector3) -> void:
	var arrive := Vector3(float(event.get("x", aim.x)), 0.0, float(event.get("y", aim.z)))
	var depart := origin
	if event.has("x2") and event.has("y2"):
		depart = Vector3(float(event.get("x2", origin.x)), 0.0, float(event.get("y2", origin.z)))
	var smoke := float(event.get("radius", VEIL_SMOKE_RADIUS))
	if smoke <= 0.0:
		smoke = VEIL_SMOKE_RADIUS
	var leave := _clone_parts(FX_VEIL, PackedStringArray(["VeilDepartRing", "VeilSmokeCloud"]))
	if leave:
		parent.add_child(leave)
		leave.position = depart
		leave.scale = Vector3.ONE * (smoke / VEIL_SMOKE_RADIUS)
		_fade(leave, 0.55, Vector3(1.2, 1.2, 1.2))
	else:
		_puff(parent, depart + Vector3(0, 8, 0), Color("#c8b8e8"), 14.0)
	_stretch_fx(parent, FX_VEIL, PackedStringArray(["VeilBlinkStreak"]), depart + Vector3(0, 12, 0), arrive + Vector3(0, 12, 0), true, 0.28)
	var land := _clone_parts(FX_VEIL, PackedStringArray(["VeilArriveRing", "VeilArriveWisps"]))
	if land:
		parent.add_child(land)
		land.position = arrive
		land.scale = Vector3.ONE * (smoke / VEIL_SMOKE_RADIUS)
		_fade(land, 0.58, Vector3(1.2, 1.2, 1.2))
	else:
		_ring(parent, arrive, smoke, Color("#c8b8e8"), 0.45)


static func _scorching_beam(parent: Node3D, event: Dictionary, origin: Vector3, aim: Vector3, actor: Node3D) -> void:
	var tip := wand_tip_of(actor, origin + Vector3(0, 22, 0))
	var to := Vector3(float(event.get("x2", aim.x)), 16.0, float(event.get("y2", aim.z)))
	if not event.has("x2"):
		var dir := aim - origin
		dir.y = 0.0
		if dir.length() < 0.1:
			dir = Vector3(1, 0, 0)
		dir = dir.normalized()
		to = origin + dir * BEAM_LINE + Vector3(0, 16, 0)
	var tick := event.has("x2")
	var key := str(event.get("casterId", event.get("id", "?")))
	if tick and _live_beams.has(key) and is_instance_valid(_live_beams[key]):
		_aim_beam(_live_beams[key] as Node3D, tip, to)
		_beam_hit(parent, to)
		return
	var beam := Node3D.new()
	beam.name = "scorching-beam"
	parent.add_child(beam)
	var muzzle := _clone_parts(FX_BEAM, PackedStringArray(["BeamMuzzleFlare"]))
	var core := _clone_parts(FX_BEAM, PackedStringArray(["BeamCore"]))
	var flame := _clone_parts(FX_BEAM, PackedStringArray(["BeamOuterFlame"]))
	var scorch := _clone_parts(FX_BEAM, PackedStringArray(["BeamScorchDecal"]))
	if muzzle:
		beam.add_child(muzzle)
	if core:
		beam.add_child(core)
	if flame:
		beam.add_child(flame)
	if scorch:
		beam.add_child(scorch)
	if beam.get_child_count() == 0:
		beam.queue_free()
		_bolt(parent, tip, to, Color("#ff7030"), 0.32)
		_beam_hit(parent, to)
		return
	_live_beams[key] = beam
	_aim_beam(beam, tip, to)
	_beam_hit(parent, to)
	_hold_free(beam, BEAM_LIFE)


static func _aim_beam(beam: Node3D, tip: Vector3, to: Vector3) -> void:
	if beam == null or not is_instance_valid(beam):
		return
	for child in beam.get_children():
		if not (child is Node3D):
			continue
		var node := child as Node3D
		var names := PackedStringArray()
		for part in node.get_children():
			names.append(str(part.name))
		if names.has("BeamMuzzleFlare"):
			node.global_position = tip
			if tip.distance_to(to) > 0.01:
				node.look_at(to, aim_up_for(tip, to), true)
			node.scale = Vector3.ONE
		elif names.has("BeamScorchDecal"):
			var ground_from := Vector3(tip.x, 0.2, tip.z)
			var ground_to := Vector3(to.x, 0.2, to.z)
			node.global_position = ground_from
			var delta := ground_to - ground_from
			var dist := maxf(8.0, delta.length())
			if delta.length() > 0.01:
				node.look_at(ground_to, aim_up_for(ground_from, ground_to), true)
			node.scale = Vector3(1.0, 1.0, dist / BOLT_LENGTH)
		else:
			node.global_position = tip
			var delta := to - tip
			var dist := maxf(8.0, delta.length())
			if delta.length() > 0.01:
				node.look_at(to, aim_up_for(tip, to), true)
			node.scale = Vector3(1.0, 1.0, dist / BOLT_LENGTH)


static func _beam_hit(parent: Node3D, to: Vector3) -> void:
	var hit := _clone_parts(FX_BEAM, PackedStringArray(["BeamHitBurst", "BeamSparks"]))
	if hit == null:
		_puff(parent, to, Color("#ff7030"), 14.0)
		return
	parent.add_child(hit)
	hit.position = Vector3(to.x, 0.0, to.z)
	_fade(hit, 0.32, Vector3(1.25, 1.25, 1.25))


static func _pitch_flash(parent: Node3D, from: Vector3, to: Vector3) -> void:
	var flash := _clone_parts(FX_PITCH, PackedStringArray(["PitchReleaseFlash"]))
	if flash == null:
		_bolt(parent, from, to, Color("#ff6a28"), 0.28)
		return
	parent.add_child(flash)
	flash.position = from
	_aim_neg_z(flash, to)
	_fade(flash, 0.18, Vector3(1.4, 1.4, 1.4))


static func _frost_flash(parent: Node3D, from: Vector3, to: Vector3) -> void:
	var flash := _clone_parts(FX_FROST, PackedStringArray(["FrostReleaseFlash"]))
	if flash == null:
		_bolt(parent, from, to, Color("#9ad4f0"), 0.28)
		return
	parent.add_child(flash)
	flash.position = from
	_aim_neg_z(flash, to)
	_fade(flash, 0.18, Vector3(1.4, 1.4, 1.4))


static func _frost_shatter(parent: Node3D, at: Vector3) -> void:
	var burst := _clone_parts(FX_FROST, PackedStringArray(["FrostImpactBurst", "FrostShatterShards", "FrostGroundPatch"]))
	if burst == null:
		_puff(parent, at + Vector3(0, 10, 0), Color("#9ad4f0"), 16.0)
		_ring(parent, at, FROST_PATCH_RADIUS, Color("#9ad4f0"), 0.5)
		return
	parent.add_child(burst)
	burst.position = Vector3(at.x, 0.0, at.z)
	_fade(burst, 0.58, Vector3(1.2, 1.2, 1.2))


static func _start_pitch_pool(parent: Node3D, event: Dictionary, at: Vector3) -> void:
	if parent == null or not parent.is_inside_tree():
		return
	var x := float(event.get("x", at.x))
	var z := float(event.get("y", at.z))
	var radius := float(event.get("radius", PITCH_POOL_RADIUS))
	if radius <= 0.0:
		radius = PITCH_POOL_RADIUS
	var duration := float(event.get("burnGround", event.get("duration", PITCH_BURN)))
	if duration <= 0.0:
		duration = PITCH_BURN
	var key := "%s:%d:%d" % [str(event.get("casterId", event.get("id", "?"))), int(round(x)), int(round(z))]
	if _live_pools.has(key) and is_instance_valid(_live_pools[key]):
		return
	var pool := _clone_parts(FX_PITCH, PackedStringArray(["PitchPoolDecal", "PitchPoolFlames", "PitchPoolEmbers"]))
	if pool == null:
		_ring(parent, Vector3(x, 0.0, z), radius, Color("#ff6a28"), minf(duration, 0.8))
		_puff(parent, Vector3(x, 10.0, z), Color("#ff6a28"), 16.0)
		return
	parent.add_child(pool)
	pool.position = Vector3(x, 0.0, z)
	pool.scale = Vector3.ONE * (radius / PITCH_POOL_RADIUS)
	_live_pools[key] = pool
	_hold_free(pool, duration)


static func _rime_cast(parent: Node3D, origin: Vector3, aim: Vector3, event: Dictionary) -> void:
	var charge := _clone_parts(FX_RIME, PackedStringArray(["RimeChargeCore", "RimeChargeSwirl"]))
	if charge == null:
		_puff(parent, origin + Vector3(0, 22, 0), Color("#9ad4f0"), 14.0)
	else:
		parent.add_child(charge)
		charge.position = origin + Vector3(0, 22, 0)
		_aim_neg_z(charge, aim + Vector3(0, 14, 0))
		_fade(charge, RIME_CHARGE, Vector3(1.45, 1.45, 1.45))
	if parent.is_inside_tree():
		var wait := parent.create_tween()
		wait.tween_interval(RIME_CHARGE)
		wait.tween_callback(_start_rime.bind(parent, event, origin, false))
	else:
		_start_rime(parent, event, origin, false)


static func _start_rime(parent: Node3D, event: Dictionary, origin: Vector3, _from_cast: bool) -> void:
	if parent == null or not is_instance_valid(parent) or not parent.is_inside_tree():
		return
	var x := float(event.get("x", origin.x))
	var z := float(event.get("y", origin.z))
	var radius := float(event.get("radius", RIME_RING_RADIUS))
	if radius <= 0.0:
		radius = RIME_RING_RADIUS
	var key := "%s:%d:%d" % [str(event.get("casterId", event.get("id", "?"))), int(round(x)), int(round(z))]
	if _live_rimes.has(key) and is_instance_valid(_live_rimes[key]):
		return
	var nova := _clone_parts(FX_RIME, PackedStringArray(["RimeRuneRing", "RimeShockwave", "RimeIceSpikes", "RimeFrostMist"]))
	if nova == null:
		_ring(parent, Vector3(x, 0.0, z), radius, Color("#9ad4f0"), 0.7)
		_puff(parent, Vector3(x, 12.0, z), Color("#9ad4f0"), 20.0)
		return
	parent.add_child(nova)
	nova.position = Vector3(x, 0.0, z)
	nova.scale = Vector3.ONE * (radius / RIME_RING_RADIUS)
	_live_rimes[key] = nova
	_hold_free(nova, 0.85)


static func _skewer_flash(parent: Node3D, from: Vector3, to: Vector3) -> void:
	var flash := _clone_parts(FX_SKEWER, PackedStringArray(["SkewerMuzzleFlash"]))
	if flash == null:
		_bolt(parent, from, to, Color("#e8d8a0"), 0.28)
		return
	parent.add_child(flash)
	flash.position = from
	_aim_neg_z(flash, to)
	_fade(flash, 0.18, Vector3(1.4, 1.4, 1.4))


static func _skewer_spark(parent: Node3D, at: Vector3, angle: float) -> void:
	var spark := _clone_parts(FX_SKEWER, PackedStringArray(["SkewerPierceSpark"]))
	if spark == null:
		_puff(parent, at + Vector3(0, 8, 0), Color("#fff0b8"), 12.0)
		return
	parent.add_child(spark)
	spark.position = Vector3(at.x, 16.0, at.z)
	_aim_neg_z(spark, spark.position + Vector3(cos(angle), 0.0, sin(angle)))
	_fade(spark, 0.26, Vector3(1.6, 1.6, 1.6))


static func _ember_charge(parent: Node3D, from: Vector3, to: Vector3) -> void:
	var charge := _clone_parts(FX_EMBER, PackedStringArray(["EmberFlameHalo", "EmberSwirl"]))
	if charge == null:
		_bolt(parent, from, to, Color("#ff6a28"), 0.32)
		return
	parent.add_child(charge)
	charge.position = from
	_aim_neg_z(charge, to)
	_fade(charge, 0.36, Vector3(1.45, 1.45, 1.45))


static func _ember_splash(parent: Node3D, at: Vector3, radius: float) -> void:
	var splash := _clone_parts(FX_EMBER, PackedStringArray(["EmberScorchRing", "EmberBurstFlare", "EmberFlamePetals", "EmberSparks"]))
	if splash == null:
		_ring(parent, at, radius, Color("#ff6a28"), 0.5)
		_puff(parent, at + Vector3(0, 12, 0), Color("#ff6a28"), 18.0)
		return
	parent.add_child(splash)
	splash.position = Vector3(at.x, 0.0, at.z)
	var ring := splash.find_child("EmberScorchRing", true, false)
	if ring is Node3D:
		(ring as Node3D).scale = Vector3.ONE * (maxf(8.0, radius) / EMBER_RING_RADIUS)
	_fade(splash, 0.62, Vector3(1.15, 1.15, 1.15))


static func _rain_launch(parent: Node3D, origin: Vector3, _aim: Vector3) -> void:
	var flash := _clone_parts(FX_RAIN, PackedStringArray(["RainLaunchFlash"]))
	if flash:
		parent.add_child(flash)
		flash.position = origin + Vector3(0, 18, 0)
		_fade(flash, 0.28, Vector3(1.5, 1.5, 1.5))
	for i in 3:
		var streak := _clone_parts(FX_RAIN, PackedStringArray(["RainStreak"]))
		if streak == null:
			continue
		parent.add_child(streak)
		streak.position = origin + Vector3(float(i - 1) * 3.0, 18.0, 0.0)
		_aim_neg_z(streak, streak.position + Vector3(0, 18, 0))
		var tween := streak.create_tween()
		tween.tween_property(streak, "position:y", streak.position.y + 18.0, 0.28)
		tween.tween_callback(func():
			if is_instance_valid(streak):
				streak.queue_free()
		)


static func _start_rain(parent: Node3D, event: Dictionary, impact: bool) -> void:
	var x := float(event.get("x2", event.get("x", 0.0))) if not impact else float(event.get("x", 0.0))
	var z := float(event.get("y2", event.get("y", 0.0))) if not impact else float(event.get("y", 0.0))
	if impact:
		x = float(event.get("x", x))
		z = float(event.get("y", z))
	var radius := float(event.get("radius", RAIN_RING_RADIUS))
	if radius <= 0.0:
		radius = RAIN_RING_RADIUS
	var delay := 0.0 if impact else maxf(0.0, float(event.get("delay", 0.55)))
	var key := "%s:%d:%d" % [str(event.get("casterId", event.get("id", "?"))), int(round(x)), int(round(z))]
	if _live_rains.has(key) and is_instance_valid(_live_rains[key]):
		if impact:
			_drop_rain(parent, _live_rains[key] as Node3D, x, z, radius, 0.0)
		return
	var ring := _clone_parts(FX_RAIN, PackedStringArray(["RainTargetRing"]))
	if ring == null:
		_ring(parent, Vector3(x, 0.0, z), radius, Color("#c8b060"), delay + 1.1)
		return
	parent.add_child(ring)
	ring.position = Vector3(x, 0.4, z)
	ring.scale = Vector3.ONE * (radius / RAIN_RING_RADIUS)
	_live_rains[key] = ring
	_drop_rain(parent, ring, x, z, radius, delay)


static func _drop_rain(parent: Node3D, ring: Node3D, x: float, z: float, radius: float, delay: float) -> void:
	if ring == null or not ring.is_inside_tree():
		return
	var life := delay + float(RAIN_COUNT) * RAIN_STAGGER + RAIN_FALL + 0.35
	var tween := ring.create_tween()
	tween.tween_interval(life)
	tween.tween_callback(func():
		if is_instance_valid(ring):
			ring.queue_free()
	)
	for i in RAIN_COUNT:
		var wait := delay + float(i) * RAIN_STAGGER
		var shot := ring.create_tween()
		shot.tween_interval(wait)
		shot.tween_callback(_plunge_arrow.bind(parent, x, z, radius, i))


static func _plunge_arrow(parent: Node3D, x: float, z: float, radius: float, index: int) -> void:
	if parent == null or not is_instance_valid(parent) or not parent.is_inside_tree():
		return
	var arrow := _clone_parts(FX_RAIN, PackedStringArray(["RainArrow", "RainStreak"]))
	if arrow == null:
		return
	var ang := (float(index) / float(RAIN_COUNT)) * TAU + 0.4
	var dist := radius * (0.18 + float(index % 3) * 0.22)
	var px := x + cos(ang) * dist
	var pz := z + sin(ang) * dist
	parent.add_child(arrow)
	arrow.position = Vector3(px, RAIN_HEIGHT, pz)
	_aim_neg_z(arrow, Vector3(px, 0.0, pz))
	var tween := arrow.create_tween()
	tween.tween_property(arrow, "position:y", 0.0, RAIN_FALL)
	tween.tween_callback(func():
		if is_instance_valid(arrow):
			arrow.queue_free()
		if is_instance_valid(parent):
			var puff := _clone_parts(FX_RAIN, PackedStringArray(["RainImpactPuff"]))
			if puff:
				parent.add_child(puff)
				puff.position = Vector3(px, 0.0, pz)
				_fade(puff, 0.32, Vector3(1.4, 1.4, 1.4))
	)


static func _thrown_dagger(parent: Node3D, from: Vector3, dir: Vector3, color: Color) -> void:
	var dagger := _sprite_node("res://assets/textures/fx_thrown_dagger.png", color, 15.0)
	dagger.modulate = Color(color.r, color.g, color.b, 1.0)
	parent.add_child(dagger)
	dagger.position = from
	var trail := MeshInstance3D.new()
	var mesh := QuadMesh.new()
	mesh.size = Vector2(4.6, 16.0)
	trail.mesh = mesh
	var trail_mat := _glow_mat(Color("#f7fbe8"), 0.88)
	trail_mat.emission_energy_multiplier = 2.4
	trail.material_override = trail_mat
	trail.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(trail)
	trail.position = from
	var dest := from + dir * 42.0
	var tween := dagger.create_tween()
	tween.tween_property(dagger, "position", dest, 0.42)
	tween.parallel().tween_property(trail, "position", dest - dir * 7.0, 0.42)
	tween.tween_callback(func():
		if is_instance_valid(dagger):
			dagger.queue_free()
		if is_instance_valid(trail):
			trail.queue_free()
	)
	_aim_neg_z(trail, dest)


static func _mist(parent: Node3D, at: Vector3, color: Color, life: float) -> void:
	for i in 3:
		var puff := _sprite_node("res://assets/textures/fx_shadow_mist.png", color, 12.0)
		parent.add_child(puff)
		var ang := float(i) * 2.1
		puff.position = at + Vector3(sin(ang) * 3.0, float(i) * 2.0, cos(ang) * 3.0)
		var tween := puff.create_tween()
		tween.tween_property(puff, "position", puff.position + Vector3(sin(ang) * 8.0, 8.0, cos(ang) * 8.0), life)
		tween.parallel().tween_property(puff, "scale", Vector3(1.8, 1.8, 1.8), life)
		tween.tween_callback(func():
			if is_instance_valid(puff):
				puff.queue_free()
		)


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


static func _narrow_slash(parent: Node3D, at: Vector3, angle: float, color: Color) -> void:
	var mesh := QuadMesh.new()
	mesh.size = Vector2(22, 4.2)
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.material_override = _glow_mat(color, 0.92)
	inst.position = at
	inst.rotation = Vector3(-0.28, -angle, 0.2)
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(inst)
	_fade(inst, 0.2, Vector3(1.25, 1.0, 1.0))


static func _sparks(parent: Node3D, at: Vector3, color: Color, count: int, reach: float) -> void:
	for i in count:
		var spark := _sprite_node("res://assets/textures/fx_spark.png", color, 6.0)
		parent.add_child(spark)
		spark.position = at
		var ang := (float(i) / float(maxi(count, 1))) * TAU
		var dest := at + Vector3(cos(ang) * reach, 4.0 + float(i % 3), sin(ang) * reach)
		var tween := spark.create_tween()
		tween.tween_property(spark, "position", dest, 0.26)
		tween.tween_callback(func():
			if is_instance_valid(spark):
				spark.queue_free()
		)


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


static func _spin_ring(parent: Node3D, at: Vector3, radius: float, color: Color, life: float, turns: float) -> void:
	var mesh := TorusMesh.new()
	mesh.inner_radius = maxf(2.0, radius * 0.82)
	mesh.outer_radius = maxf(3.0, radius)
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	inst.material_override = _glow_mat(color, 0.78)
	inst.position = at
	inst.rotation.x = PI * 0.5
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(inst)
	var tween := inst.create_tween()
	tween.tween_property(inst, "rotation:y", turns * TAU, life)
	tween.parallel().tween_property(inst, "scale", Vector3(1.25, 1.25, 1.25), life)
	tween.tween_callback(func():
		if is_instance_valid(inst):
			inst.queue_free()
	)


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
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(inst)
	if delta.length() > 0.01:
		inst.look_at(to, aim_up_for(from, to))
		inst.rotate_object_local(Vector3.RIGHT, -PI * 0.5)
	_fade(inst, life, Vector3.ONE)


static func _ground_decal(parent: Node3D, at: Vector3, radius: float, color: Color, life: float, tex_path: String) -> void:
	var mesh := PlaneMesh.new()
	mesh.size = Vector2(radius * 2.0, radius * 2.0)
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	var mat := _glow_mat(color, 0.7)
	var tex := _load_tex(tex_path)
	if tex:
		mat.albedo_texture = tex
	inst.material_override = mat
	inst.position = Vector3(at.x, 0.18, at.z)
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(inst)
	_fade(inst, life, Vector3(1.25, 1.0, 1.25))


static func _sprite(parent: Node3D, at: Vector3, tex_path: String, color: Color, size: float, life: float) -> void:
	var sprite := _sprite_node(tex_path, color, size)
	parent.add_child(sprite)
	sprite.position = at
	_fade(sprite, life, Vector3(1.4, 1.4, 1.4))


static func _sprite_node(tex_path: String, color: Color, size: float) -> Sprite3D:
	var sprite := Sprite3D.new()
	sprite.texture = _load_tex(tex_path)
	sprite.modulate = Color(color.r, color.g, color.b, 0.9)
	sprite.pixel_size = size / 64.0
	sprite.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	sprite.shaded = false
	sprite.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if sprite.texture == null:
		var img := Image.create(8, 8, false, Image.FORMAT_RGBA8)
		img.fill(Color(color.r, color.g, color.b, 0.9))
		sprite.texture = ImageTexture.create_from_image(img)
	return sprite


static func _clone_parts(path: String, names: PackedStringArray) -> Node3D:
	var src := _instantiate_fx(path)
	if src == null:
		return null
	var group := Node3D.new()
	group.name = path.get_file().get_basename()
	for want in names:
		var part := src.find_child(str(want), true, false)
		if part == null:
			continue
		var copy := part.duplicate() as Node
		if copy:
			group.add_child(copy)
	src.free()
	if group.get_child_count() == 0:
		group.free()
		return null
	prepare_fx(group)
	return group


static func _instantiate_fx(path: String) -> Node3D:
	if path == "":
		return null
	if _fx_cache.has(path):
		var cached = _fx_cache[path]
		if cached is PackedScene:
			return (cached as PackedScene).instantiate() as Node3D
		return null
	if not ResourceLoader.exists(path):
		_fx_cache[path] = null
		return null
	var loaded = load(path)
	if loaded is PackedScene:
		_fx_cache[path] = loaded
		return (loaded as PackedScene).instantiate() as Node3D
	_fx_cache[path] = null
	return null


static func aim_up_for(from: Vector3, target: Vector3) -> Vector3:
	var delta := target - from
	if delta.length() < 0.01:
		return Vector3.UP
	var dir := delta.normalized()
	if absf(dir.dot(Vector3.UP)) > 0.98:
		return Vector3.FORWARD
	return Vector3.UP


static func _aim_neg_z(node: Node3D, target: Vector3) -> void:
	if node == null or not node.is_inside_tree():
		return
	if node.global_position.distance_to(target) < 0.01:
		return
	node.look_at(target, aim_up_for(node.global_position, target))


static func _tune_fx_material(mat: Material) -> void:
	if mat is BaseMaterial3D:
		var base := mat as BaseMaterial3D
		base.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		if base.transparency != BaseMaterial3D.TRANSPARENCY_DISABLED or base.albedo_color.a < 0.99:
			base.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			base.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
		base.emission_enabled = true
		if base.emission == Color.BLACK:
			base.emission = Color(base.albedo_color.r, base.albedo_color.g, base.albedo_color.b)


static func _load_tex(path: String) -> Texture2D:
	if path == "":
		return null
	if ResourceLoader.exists(path):
		var loaded = load(path)
		if loaded is Texture2D:
			return loaded
	if FileAccess.file_exists(path):
		var image := Image.new()
		if image.load(path) == OK:
			return ImageTexture.create_from_image(image)
	return null


static func _glow_mat(color: Color, alpha: float) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(color.r, color.g, color.b, alpha)
	mat.emission_enabled = true
	mat.emission = color
	mat.emission_energy_multiplier = 1.6
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_DISABLED
	mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	return mat


static func _fade(node: Node3D, life: float, grow: Vector3) -> void:
	if node == null or not node.is_inside_tree():
		return
	var tween := node.create_tween()
	tween.tween_property(node, "scale", grow, life)
	tween.tween_callback(func():
		if is_instance_valid(node):
			node.queue_free()
	)


static func _hold_free(node: Node3D, life: float) -> void:
	if node == null or not node.is_inside_tree():
		return
	var tween := node.create_tween()
	tween.tween_interval(maxf(0.05, life))
	tween.tween_callback(func():
		if is_instance_valid(node):
			node.queue_free()
	)
