class_name GrimTownPortal
extends Node3D

# Dark medieval return portal: a runed ring, a slow swirl, and a cold violet glow.

var portal_id := ""
var label_text := "Portal"
var _ring: MeshInstance3D
var _inner: MeshInstance3D
var _glow: OmniLight3D
var _label: Label3D
var _hover := false
var _age := 0.0


func setup(id: String, text: String) -> void:
	portal_id = id
	label_text = text
	_build()
	set_label(text)


func set_label(text: String) -> void:
	label_text = text
	if _label:
		_label.text = text


func set_hover(on: bool) -> void:
	_hover = on
	if _label:
		_label.visible = on
		_label.modulate = Color("#f6e2a8") if on else Color("#d8c49a")
	if _ring and _ring.material_override:
		var mat := _ring.material_override as StandardMaterial3D
		mat.emission_energy_multiplier = 2.4 if on else 1.35
		mat.albedo_color = Color("#c9a6ff") if on else Color("#7a4ad0")


func _process(dt: float) -> void:
	_age += dt
	if _inner:
		_inner.rotate_y(dt * 1.35)
		_inner.rotate_x(dt * 0.22)
	if _ring:
		_ring.rotate_y(-dt * 0.55)
	if _glow:
		_glow.light_energy = (1.55 if _hover else 1.05) + sin(_age * 3.2) * 0.18


func _build() -> void:
	if _ring:
		return
	_ring = _torus(18.0, 22.5, Color("#7a4ad0"), 1.35)
	_ring.rotation.x = PI * 0.5
	_ring.position.y = 1.2
	add_child(_ring)

	_inner = _torus(8.0, 14.0, Color("#3a1868"), 1.8)
	_inner.rotation.x = PI * 0.42
	_inner.position.y = 16.0
	add_child(_inner)

	var disc := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 16.0
	cyl.bottom_radius = 16.0
	cyl.height = 0.6
	disc.mesh = cyl
	var disc_mat := StandardMaterial3D.new()
	disc_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	disc_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	disc_mat.albedo_color = Color(0.18, 0.06, 0.28, 0.55)
	disc_mat.emission_enabled = true
	disc_mat.emission = Color("#4a2088")
	disc_mat.emission_energy_multiplier = 0.8
	disc.material_override = disc_mat
	disc.position.y = 0.4
	disc.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(disc)

	var runes := MeshInstance3D.new()
	var rune_mesh := TorusMesh.new()
	rune_mesh.inner_radius = 20.5
	rune_mesh.outer_radius = 23.5
	runes.mesh = rune_mesh
	var rune_mat := StandardMaterial3D.new()
	rune_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rune_mat.albedo_color = Color("#d8b56a")
	rune_mat.emission_enabled = true
	rune_mat.emission = Color("#e4c56a")
	rune_mat.emission_energy_multiplier = 0.7
	runes.material_override = rune_mat
	runes.rotation.x = PI * 0.5
	runes.position.y = 0.8
	add_child(runes)

	var particles := GPUParticles3D.new()
	particles.amount = 28
	particles.lifetime = 1.6
	particles.visibility_aabb = AABB(Vector3(-30, -4, -30), Vector3(60, 70, 60))
	var pmat := ParticleProcessMaterial.new()
	pmat.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_RING
	pmat.emission_ring_radius = 14.0
	pmat.emission_ring_inner_radius = 6.0
	pmat.emission_ring_height = 1.0
	pmat.emission_ring_axis = Vector3(0, 1, 0)
	pmat.direction = Vector3(0, 1, 0)
	pmat.spread = 18.0
	pmat.initial_velocity_min = 8.0
	pmat.initial_velocity_max = 18.0
	pmat.gravity = Vector3(0, 6, 0)
	pmat.scale_min = 0.18
	pmat.scale_max = 0.42
	pmat.color = Color(0.62, 0.38, 0.95, 0.85)
	particles.process_material = pmat
	var draw := SphereMesh.new()
	draw.radius = 0.55
	draw.height = 1.1
	particles.draw_pass_1 = draw
	particles.position.y = 2.0
	add_child(particles)

	_glow = OmniLight3D.new()
	_glow.light_color = Color("#8a5cff")
	_glow.light_energy = 1.1
	_glow.omni_range = 90.0
	_glow.shadow_enabled = false
	_glow.position.y = 18.0
	add_child(_glow)

	_label = Label3D.new()
	_label.text = label_text
	_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_label.no_depth_test = true
	_label.font_size = 42
	_label.outline_size = 10
	_label.modulate = Color("#f0d78a")
	_label.position = Vector3(0, 42, 0)
	_label.visible = false
	if GameData.font:
		_label.font = GameData.font
	add_child(_label)


func _torus(inner: float, outer: float, color: Color, energy: float) -> MeshInstance3D:
	var mesh := TorusMesh.new()
	mesh.inner_radius = inner
	mesh.outer_radius = outer
	var inst := MeshInstance3D.new()
	inst.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(color.r, color.g, color.b, 0.88)
	mat.emission_enabled = true
	mat.emission = color
	mat.emission_energy_multiplier = energy
	inst.material_override = mat
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return inst
