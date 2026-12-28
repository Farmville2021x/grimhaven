extends Node

# Class models, zone mood, and the small settings file. Model paths match client/looks.js.

const SAVE_PATH := "user://grimhaven.cfg"
const FIGHTER := 37.8

# Closer diagonal ARPG framing matching client/iso.js: azimuth 35°, pitch 48°,
# FOV 38, CAMERA_DIST 314 in both town and the wilds. Wheel zoom multiplies distance.
const CAM_FOV := 38.0
const CAM_DIST_WILD := 314.0
const CAM_DIST_TOWN := 314.0
const CAM_AZIMUTH_DEG := 35.0
const CAM_PITCH_DEG := 48.0
const CAM_ZOOM_MIN := 0.62
const CAM_ZOOM_MAX := 2.15
const CAM_ZOOM_STEP := 1.12

const RATS := ["grave_rat", "river_leech", "mire_crawler", "thornling"]
const HOUNDS := ["feral_hound", "dire_wolf", "ash_hound"]
const UNDEAD := [
	"shambling_dead", "barrow_wight", "cage_dead", "bog_dead", "cave_dead", "revenant",
	"ghoul", "bone_construct", "crypt_dead", "kneeling_dead", "plague_knight",
	"drowned_miller", "drowned_villager", "bound_thrall",
]
const CASTERS := [
	"bog_hag", "hedge_witch", "pale_cultist", "plague_doctor", "ash_wraith",
	"inquisitor_acolyte", "bell_thrall",
]
const BANDITS := [
	"bandit", "grave_robber", "deserter_bowman", "gallows_knight", "court_husk",
	"ashen_crossbowman", "cult_miner", "ashen_guard",
]

var font: Font
var theme: Theme
var items_by_id: Dictionary = {}
var passives: Dictionary = {}
var gems: Dictionary = {}
var _icon_cache: Dictionary = {}
var _cfg := ConfigFile.new()
var _cfg_ready := false


func _ready() -> void:
	_ensure()
	_load_font()
	_load_theme()
	_load_catalogs()


func _ensure() -> void:
	if _cfg_ready:
		return
	_cfg_ready = true
	_cfg.load(SAVE_PATH)


func get_setting(section: String, key: String, default_value = null):
	_ensure()
	return _cfg.get_value(section, key, default_value)


func set_setting(section: String, key: String, value) -> void:
	_ensure()
	_cfg.set_value(section, key, value)
	_cfg.save(SAVE_PATH)


func _load_font() -> void:
	var path := "res://assets/fonts/Cinzel-wght.ttf"
	if ResourceLoader.exists(path):
		var loaded = load(path)
		if loaded is Font:
			font = loaded


func _load_theme() -> void:
	theme = GrimhavenTheme.build()
	if font and theme:
		theme.default_font = font


func apply_theme(node: Node) -> void:
	if theme == null:
		_load_theme()
	if node is Control:
		(node as Control).theme = theme
	elif node is CanvasLayer:
		for child in node.get_children():
			apply_theme(child)


func model_file(file_name: String) -> String:
	return "res://assets/models/" + file_name


func _load_catalogs() -> void:
	items_by_id.clear()
	var items_doc = _read_json("res://assets/data/items.json")
	var rows = items_doc.get("items", items_doc) if typeof(items_doc) == TYPE_DICTIONARY else items_doc
	if typeof(rows) == TYPE_ARRAY:
		for item in rows:
			if typeof(item) == TYPE_DICTIONARY and str(item.get("id", "")) != "":
				items_by_id[str(item.get("id"))] = item
	passives = _read_json("res://assets/data/passives.json")
	if typeof(passives) != TYPE_DICTIONARY:
		passives = {}
	gems = {}
	_index_gems(_read_json("res://assets/data/gems.json"), "skill")
	_index_gems(_read_json("res://assets/data/supports.json"), "support")


func _index_gems(doc, kind: String) -> void:
	if typeof(doc) == TYPE_ARRAY:
		for gem in doc:
			if typeof(gem) == TYPE_DICTIONARY and str(gem.get("id", "")) != "":
				gems[str(gem.get("id"))] = gem
	elif typeof(doc) == TYPE_DICTIONARY:
		for key in doc.keys():
			if str(key).begins_with("_"):
				continue
			var gem = doc[key]
			if typeof(gem) == TYPE_DICTIONARY:
				if str(gem.get("id", "")) == "":
					gem["id"] = str(key)
				gems[str(gem.get("id"))] = gem


func _read_json(path: String):
	if not FileAccess.file_exists(path):
		return {}
	var parsed = JSON.parse_string(FileAccess.get_file_as_string(path))
	return parsed if parsed != null else {}


func item_icon(item: Dictionary) -> Texture2D:
	var path := GrimItems.icon_path(item)
	if path == "":
		return null
	var tex := _load_icon(path)
	if tex:
		return tex
	var glyph := GrimItems.silhouette(item)
	if glyph == "skill":
		glyph = "gem"
	elif glyph == "support":
		glyph = "gem-support"
	return _load_icon("res://assets/icons/items/%s.png" % glyph)


func slot_icon(slot: String) -> Texture2D:
	var glyph := "stack"
	match slot:
		"mainHand":
			glyph = "sword"
		"offHand":
			glyph = "lantern"
		"helmet":
			glyph = "helmet"
		"body":
			glyph = "body"
		"gloves":
			glyph = "gloves"
		"boots":
			glyph = "boots"
		"belt":
			glyph = "belt"
		"amulet":
			glyph = "amulet"
		"ring1", "ring2":
			glyph = "ring"
		_:
			if slot.begins_with("flask"):
				glyph = "flask"
	return _load_icon("res://assets/icons/items/%s.png" % glyph)


func _load_icon(path: String) -> Texture2D:
	if path == "":
		return null
	if _icon_cache.has(path):
		return _icon_cache[path]
	if ResourceLoader.exists(path):
		var loaded = load(path)
		if loaded is Texture2D:
			_icon_cache[path] = loaded
			return loaded
	if FileAccess.file_exists(path):
		var image := Image.new()
		if image.load(path) == OK:
			var made := ImageTexture.create_from_image(image)
			_icon_cache[path] = made
			return made
	_icon_cache[path] = null
	return null


func class_ids() -> PackedStringArray:
	return PackedStringArray(["knight", "reaver", "ranger", "mage", "necromancer"])


func class_look(class_id: String) -> Dictionary:
	match class_id:
		"knight", "warrior":
			return {
				"path": model_file("orc_warrior.glb"),
				"fallback": model_file("kaykit_knight.glb"),
				"height": FIGHTER,
				"yaw": 0.0,
				"hide": [],
				"weapon_style": "sword",
				"class_id": "knight",
			}
		"reaver":
			return {"path": model_file("reaver_hooded.glb"), "fallback": "", "height": FIGHTER, "yaw": 0.0, "hide": [], "weapon_style": "dual", "class_id": "reaver"}
		"ranger":
			return {"path": model_file("ranger.glb"), "fallback": "", "height": FIGHTER, "yaw": 0.0, "hide": [], "weapon_style": "bow", "class_id": "ranger"}
		"mage":
			return {"path": model_file("mage.glb"), "fallback": "", "height": FIGHTER, "yaw": 0.0, "hide": [], "weapon_style": "magic", "class_id": "mage"}
		"necromancer":
			return {"path": model_file("necromancer.glb"), "fallback": "", "height": FIGHTER, "yaw": 0.0, "hide": [], "weapon_style": "necro", "class_id": "necromancer"}
		_:
			return {
				"path": model_file("kaykit_knight.glb"),
				"fallback": "",
				"height": 42.0,
				"yaw": PI,
				"hide": ["1H_Sword_Offhand", "Badge_Shield", "Rectangle_Shield", "Round_Shield", "Spike_Shield", "2H_Sword"],
			}


func npc_look(npc_id: String) -> Dictionary:
	if npc_id == "bram":
		return {"path": model_file("npc_bram.glb"), "fallback": model_file("bram.glb"), "height": 40.0, "yaw": 0.0, "hide": []}
	if npc_id == "mira":
		return {"path": model_file("npc_mira.glb"), "fallback": model_file("bram.glb"), "height": 36.5, "yaw": 0.0, "hide": []}
	return {"path": model_file("bram.glb"), "fallback": "", "height": 40.0, "yaw": PI, "hide": []}


func enemy_look(kind: String) -> Dictionary:
	if kind == "crypt_warden":
		return {"path": model_file("crypt_warden.glb"), "fallback": "", "height": 74.0, "yaw": 0.0, "hide": []}
	if kind == "old_tom":
		return {
			"path": model_file("reaver.glb"),
			"fallback": "",
			"height": 70.0,
			"yaw": 0.0,
			"hide": ["1H_Axe", "1H_Axe_Offhand", "Barbarian_Round_Shield", "Mug"],
		}
	if kind == "gallows_crow":
		return {"path": "", "procedural": "bird", "height": 14.0, "yaw": 0.0, "hide": []}
	if kind == "twisted_treant" or kind == "root_horror":
		return {"path": model_file("tree_dead_large.glb"), "fallback": model_file("env/tree_dead.glb"), "height": 52.0, "yaw": 0.0, "hide": []}
	if kind == "stone_gargoyle":
		return {"path": model_file("pillar.glb"), "fallback": "", "height": 36.0, "yaw": 0.0, "hide": []}
	if RATS.has(kind):
		return {"path": model_file("grave_rat.glb"), "fallback": "", "height": 13.0, "yaw": PI, "hide": []}
	if HOUNDS.has(kind):
		return {"path": model_file("hound.glb"), "fallback": "", "height": 22.0, "yaw": PI, "hide": []}
	if UNDEAD.has(kind):
		# Graveyard packs need more than one body. Hulks wear the golem,
		# lurkers wear the hooded archer, and the rest wear the warrior.
		if kind == "barrow_wight" or kind == "bone_construct" or kind == "bound_thrall" or kind == "bog_dead":
			var hulk := 64.0 if kind == "bone_construct" else (58.0 if kind == "barrow_wight" else 54.0)
			var iron := "helm_rect" if kind == "barrow_wight" or kind == "bone_construct" else "helm_spike"
			var stone := Color(0.20, 0.19, 0.18) if kind != "bog_dead" else Color(0.24, 0.28, 0.22)
			return {"path": model_file("bone_golem.glb"), "fallback": model_file("skeleton_warrior.glb"), "height": hulk, "yaw": 0.0, "hide": [], "wash": stone, "kit": "rect" if iron == "helm_rect" else "spike"}
		if kind == "cage_dead" or kind == "crypt_dead" or kind == "kneeling_dead" or kind == "cave_dead":
			var lurk_h := 36.0 if kind == "kneeling_dead" else (42.0 if kind == "crypt_dead" else 38.0)
			var lurk_wash := Color(0.34, 0.22, 0.18) if kind == "cage_dead" else Color(0.26, 0.28, 0.24)
			return {"path": model_file("skeleton_archer.glb"), "fallback": model_file("skeleton_warrior.glb"), "height": lurk_h, "yaw": 0.0, "hide": [], "wash": lurk_wash}
		var shambling := kind == "shambling_dead" or kind == "ghoul"
		if shambling:
			return {"path": model_file("skeleton_warrior.glb"), "fallback": model_file("skeleton.glb"), "height": 34.0 if kind == "ghoul" else 36.0, "yaw": 0.0, "hide": [], "wash": Color(0.46, 0.24, 0.18), "gait": 0.68, "kit": "round" if kind == "ghoul" else ""}
		var kit := "round" if kind == "plague_knight" else ("spike" if kind == "revenant" else "round")
		var wash := Color(0.40, 0.30, 0.24) if kind == "plague_knight" else Color(0.48, 0.42, 0.34)
		var tall := 48.0 if kind == "plague_knight" else (45.0 if kind == "revenant" else 42.0)
		return {"path": model_file("skeleton_warrior.glb"), "fallback": model_file("skeleton.glb"), "height": tall, "yaw": 0.0, "hide": [], "wash": wash, "kit": kit}
	if CASTERS.has(kind):
		return {"path": model_file("mage.glb"), "fallback": "", "height": FIGHTER, "yaw": 0.0, "hide": [], "weapon_style": "magic"}
	return {
		"path": model_file("bandit.glb"),
		"fallback": "",
		"height": 40.0,
		"yaw": 0.0,
		"hide": ["1H_Crossbow", "2H_Crossbow", "Throwable"],
	}


func minion_look(kind: String) -> Dictionary:
	if kind == "archer":
		return {"path": model_file("skeleton_archer.glb"), "fallback": model_file("skeleton.glb"), "height": 40.0, "yaw": 0.0, "hide": []}
	if kind == "golem":
		return {"path": model_file("bone_golem.glb"), "fallback": model_file("skeleton.glb"), "height": 57.0, "yaw": 0.0, "hide": []}
	return {"path": model_file("skeleton_warrior.glb"), "fallback": model_file("skeleton.glb"), "height": 40.0, "yaw": 0.0, "hide": []}


func rarity_color(rarity: String) -> Color:
	match rarity:
		"magic":
			return Color("#3d8bff")
		"rare":
			return Color("#f2d230")
		"unique":
			return Color("#ff7a18")
		_:
			return Color("#f4f4f4")


func beam_height(rarity: String) -> float:
	match rarity:
		"magic":
			return 52.0
		"rare":
			return 74.0
		"unique":
			return 108.0
		_:
			return 30.0


func zone_mood(zone_id: String, art: String) -> Dictionary:
	var key := art if art != "" else zone_id
	match key:
		"kit", "grimhaven":
			return _mood(Color("#1a1614"), 0.00118, Color("#8a7460"), Color("#2c241c"), Color("#e8d2b0"), 1.12, 0.70, true)
		"graveyard":
			return _mood(Color("#1c2224"), 0.00088, Color("#a8b0b4"), Color("#3c342a"), Color("#f0e2cc"), 1.28, 0.96, false)
		"road", "north_road":
			return _mood(Color("#161c24"), 0.00112, Color("#8aa0b4"), Color("#241e18"), Color("#d4c8b4"), 1.16, 0.74, false)
		"crypt":
			return _mood(Color("#10141a"), 0.00118, Color("#7a8898"), Color("#241c16"), Color("#d0c4b0"), 0.88, 0.70, false)
		"barrow", "barrow_downs":
			return _mood(Color("#14181c"), 0.00142, Color("#7e8c9a"), Color("#241e18"), Color("#d0c8b8"), 1.06, 0.72, false)
		"mill", "drowned_mill":
			return _mood(Color("#1c221e"), 0.00072, Color("#b8a890"), Color("#2c2218"), Color("#f0d4b0"), 1.04, 0.82, false)
		"gallows", "gallows_road", "gibbet_fields":
			return _mood(Color("#14181e"), 0.00142, Color("#7e8c9a"), Color("#221c16"), Color("#cfc4b4"), 1.02, 0.74, false)
		"chapel", "hanged_chapel", "pilgrims_rest":
			return _mood(Color("#18141c"), 0.00148, Color("#9a8aa4"), Color("#241c18"), Color("#e0ccb4"), 0.92, 0.66, false)
		_:
			return _mood(Color("#161c24"), 0.00118, Color("#8aa0b4"), Color("#2a241c"), Color("#d4c8b4"), 1.04, 0.72, false)


func _mood(fog: Color, density: float, sky: Color, ground: Color, sun: Color, sun_energy: float, fill: float, town: bool) -> Dictionary:
	return {
		"fog": fog,
		"density": density,
		"sky": sky,
		"ground": ground,
		"sun": sun,
		"sun_energy": sun_energy,
		"fill": fill,
		"town": town,
		"cam_dist": CAM_DIST_TOWN if town else CAM_DIST_WILD,
	}


func apply_zone_look(environment: Environment, sun: DirectionalLight3D, fill: DirectionalLight3D, zone_id: String, art: String) -> void:
	if environment == null:
		return
	var mood := zone_mood(zone_id, art)
	var town := bool(mood.get("town", false))
	var key := art if art != "" else zone_id
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = mood["fog"]
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = mood["sky"]
	environment.fog_enabled = true
	environment.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	environment.fog_light_color = mood["fog"]
	environment.fog_density = float(mood["density"])
	environment.tonemap_mode = Environment.TONE_MAPPER_ACES
	environment.glow_enabled = true
	environment.ssao_enabled = true
	environment.adjustment_enabled = true
	environment.adjustment_contrast = 1.08
	environment.adjustment_saturation = 0.92
	environment.adjustment_brightness = 1.02
	if sun:
		sun.light_color = mood["sun"]
		sun.light_energy = float(mood["sun_energy"])
		sun.shadow_enabled = true
	if fill:
		fill.light_color = mood["ground"]
	if town:
		environment.ssao_radius = 1.35
		environment.ssao_intensity = 2.3
		environment.ambient_light_energy = float(mood["fill"]) * 0.78
		environment.glow_intensity = 0.56
		environment.glow_bloom = 0.12
		environment.glow_hdr_threshold = 0.68
		if sun:
			sun.rotation_degrees = Vector3(-42, 48, 0)
			sun.shadow_blur = 0.28
		if fill:
			fill.light_energy = float(mood["fill"]) * 0.38
	elif key == "graveyard" or zone_id == "graveyard":
		environment.ssao_radius = 1.25
		environment.ssao_intensity = 1.9
		environment.ambient_light_energy = float(mood["fill"]) * 0.98
		environment.glow_intensity = 0.42
		environment.glow_bloom = 0.08
		environment.glow_hdr_threshold = 0.78
		environment.adjustment_brightness = 1.04
		if sun:
			sun.rotation_degrees = Vector3(-36, 42, 0)
			sun.shadow_blur = 0.28
			sun.directional_shadow_max_distance = 980.0
		if fill:
			fill.light_energy = float(mood["fill"]) * 0.48
	elif key == "road" or zone_id == "north_road":
		environment.ssao_radius = 1.4
		environment.ssao_intensity = 2.5
		environment.ambient_light_energy = float(mood["fill"]) * 0.76
		environment.glow_intensity = 0.58
		environment.glow_bloom = 0.13
		environment.glow_hdr_threshold = 0.64
		if sun:
			sun.rotation_degrees = Vector3(-28, 48, 0)
			sun.shadow_blur = 0.22
			sun.directional_shadow_max_distance = 980.0
		if fill:
			fill.light_energy = float(mood["fill"]) * 0.24
	elif key == "barrow" or zone_id == "barrow_downs":
		environment.ssao_radius = 1.45
		environment.ssao_intensity = 2.6
		environment.ambient_light_energy = float(mood["fill"]) * 0.78
		environment.glow_intensity = 0.58
		environment.glow_bloom = 0.13
		environment.glow_hdr_threshold = 0.64
		if sun:
			sun.rotation_degrees = Vector3(-26, 42, 0)
			sun.shadow_blur = 0.24
			sun.directional_shadow_max_distance = 980.0
		if fill:
			fill.light_energy = float(mood["fill"]) * 0.22
	elif key == "crypt" or zone_id == "crypt":
		environment.ssao_radius = 1.45
		environment.ssao_intensity = 2.6
		environment.ambient_light_energy = float(mood["fill"]) * 0.76
		environment.glow_intensity = 0.68
		environment.glow_bloom = 0.15
		environment.glow_hdr_threshold = 0.54
		if sun:
			sun.rotation_degrees = Vector3(-52, 28, 0)
			sun.shadow_blur = 0.34
			sun.light_energy = float(mood["sun_energy"]) * 0.88
		if fill:
			fill.light_energy = float(mood["fill"]) * 0.30
	elif key == "mill" or zone_id == "drowned_mill":
		environment.ssao_radius = 1.4
		environment.ssao_intensity = 2.4
		environment.ambient_light_energy = float(mood["fill"]) * 0.70
		environment.glow_intensity = 0.58
		environment.glow_bloom = 0.13
		environment.glow_hdr_threshold = 0.64
		if sun:
			sun.rotation_degrees = Vector3(-36, 40, 0)
			sun.shadow_blur = 0.26
		if fill:
			fill.light_energy = float(mood["fill"]) * 0.28
	elif key == "gallows" or zone_id == "gallows_road" or zone_id == "gibbet_fields":
		environment.ssao_radius = 1.42
		environment.ssao_intensity = 2.5
		environment.ambient_light_energy = float(mood["fill"]) * 0.64
		environment.glow_intensity = 0.56
		environment.glow_bloom = 0.12
		environment.glow_hdr_threshold = 0.66
		if sun:
			sun.rotation_degrees = Vector3(-30, 46, 0)
			sun.shadow_blur = 0.24
		if fill:
			fill.light_energy = float(mood["fill"]) * 0.24
	else:
		environment.ssao_radius = 1.4
		environment.ssao_intensity = 2.4
		environment.ambient_light_energy = float(mood["fill"]) * 0.66
		environment.glow_intensity = 0.54
		environment.glow_bloom = 0.12
		environment.glow_hdr_threshold = 0.68
		if sun:
			sun.rotation_degrees = Vector3(-40, 36, 0)
			sun.shadow_blur = 0.28
		if fill:
			fill.light_energy = float(mood["fill"]) * 0.26


func lantern_look(zone_id: String, art: String) -> Dictionary:
	var key := art if art != "" else zone_id
	if key == "kit" or zone_id == "grimhaven":
		return {"color": Color("#ffc090"), "energy": 0.0, "range": 80.0}
	if key == "crypt" or zone_id == "crypt":
		return {"color": Color("#d8c8b0"), "energy": 2.1, "range": 150.0}
	if key == "graveyard" or zone_id == "graveyard":
		return {"color": Color("#e8d4b4"), "energy": 1.85, "range": 168.0}
	if key == "mill" or zone_id == "drowned_mill":
		return {"color": Color("#e4d2b8"), "energy": 1.7, "range": 150.0}
	return {"color": Color("#d4c8b8"), "energy": 1.85, "range": 155.0}


func ground_texture(tile: int, art: String) -> String:
	var file := ""
	match tile:
		GrimSim.T_GRASS, GrimSim.T_GRAVE:
			file = "yard_earth_albedo.jpg" if art == "graveyard" else "grass.png"
		GrimSim.T_PATH, GrimSim.T_BRIDGE:
			file = "dirt.png"
		GrimSim.T_STONE:
			file = "town_cobble_albedo.jpg" if art == "kit" else "cobble.png"
		GrimSim.T_WALL, GrimSim.T_WELL:
			file = "town_cobble_albedo.jpg" if art == "kit" else ("crypt_wall_albedo.jpg" if art == "crypt" else "cliff.png")
		GrimSim.T_WATER:
			file = "mill_flood.png"
		GrimSim.T_TREE:
			file = "moss.png"
		GrimSim.T_CRYPT:
			file = "crypt_flag_albedo.jpg"
		_:
			file = "grass.png"
	if art == "crypt" and (tile == GrimSim.T_GRASS or tile == GrimSim.T_PATH or tile == GrimSim.T_CRYPT):
		file = "crypt_flag_albedo.jpg"
	if art == "mill" and tile == GrimSim.T_GRASS:
		file = "mud.png"
	if art == "kit" and (tile == GrimSim.T_GRASS or tile == GrimSim.T_PATH or tile == GrimSim.T_STONE or tile == GrimSim.T_WALL or tile == GrimSim.T_WELL or tile == GrimSim.T_BRIDGE):
		file = "town_cobble_albedo.jpg"
	var path := "res://assets/textures/" + file
	if ResourceLoader.exists(path) or FileAccess.file_exists(path):
		return path
	if art == "kit":
		var fallback := "res://assets/textures/cobble.png"
		if ResourceLoader.exists(fallback) or FileAccess.file_exists(fallback):
			return fallback
	return ""


func tile_tint(tile: int) -> Color:
	match tile:
		GrimSim.T_GRASS:
			return Color("#3d4a32")
		GrimSim.T_PATH:
			return Color("#6a5340")
		GrimSim.T_STONE:
			return Color("#7a7368")
		GrimSim.T_WALL, GrimSim.T_WELL:
			return Color("#3a3530")
		GrimSim.T_WATER:
			return Color("#1c3a44")
		GrimSim.T_TREE:
			return Color("#2a3324")
		GrimSim.T_GRAVE:
			return Color("#4a463c")
		GrimSim.T_CRYPT:
			return Color("#3a4048")
		GrimSim.T_BRIDGE:
			return Color("#c4a15a")
		_:
			return Color("#333028")


func apply_font(control: Control, size: int = 18) -> void:
	if font:
		control.add_theme_font_override("font", font)
	control.add_theme_font_size_override("font_size", size)


func style_button(button: Button, primary: bool = false) -> void:
	var normal := GrimhavenTheme.skill_slot(primary)
	normal.bg_color = Color("#6a2e18") if primary else Color("#241810")
	var hover := normal.duplicate() as StyleBoxFlat
	hover.bg_color = Color("#8a3e20") if primary else Color("#3a2618")
	hover.border_color = Color("#f0d78a")
	var pressed := normal.duplicate() as StyleBoxFlat
	pressed.bg_color = Color("#3a180e")
	button.add_theme_stylebox_override("normal", normal)
	button.add_theme_stylebox_override("hover", hover)
	button.add_theme_stylebox_override("pressed", pressed)
	button.add_theme_stylebox_override("focus", hover)
	button.add_theme_color_override("font_color", Color("#f3e6c8"))
	button.add_theme_color_override("font_hover_color", Color("#fff6df"))
	apply_font(button, 16)


func style_line(line: LineEdit) -> void:
	var box := StyleBoxFlat.new()
	box.bg_color = Color("#140e0b")
	box.border_color = Color("#8a7044")
	box.set_border_width_all(1)
	box.set_corner_radius_all(2)
	box.content_margin_left = 10
	box.content_margin_right = 10
	box.content_margin_top = 8
	box.content_margin_bottom = 8
	line.add_theme_stylebox_override("normal", box)
	line.add_theme_stylebox_override("focus", box)
	line.add_theme_color_override("font_color", Color("#f3e6c8"))
	line.add_theme_color_override("font_placeholder_color", Color("#8d7d68"))
	apply_font(line, 16)


func panel_box() -> StyleBox:
	return GrimhavenTheme.framed_panel("iron")
