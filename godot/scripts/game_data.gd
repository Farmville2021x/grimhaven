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
	if npc_id == "sister_maud":
		return {"path": model_file("npc_maud.glb"), "fallback": model_file("bram.glb"), "height": 36.3, "yaw": 0.0, "hide": []}
	if npc_id == "reeve_hollin":
		return {"path": model_file("npc_hollin.glb"), "fallback": model_file("bram.glb"), "height": 39.2, "yaw": 0.0, "hide": []}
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
		return {"path": model_file("skeleton.glb"), "fallback": "", "height": 40.0, "yaw": 0.0, "hide": []}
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
			return 78.0
		"rare":
			return 120.0
		"unique":
			return 190.0
		_:
			return 42.0


func zone_mood(zone_id: String, art: String) -> Dictionary:
	var key := art if art != "" else zone_id
	match key:
		"kit", "grimhaven":
			return _mood(Color("#243140"), 0.00105, Color("#6a7e96"), Color("#3a3228"), Color("#c5d4e6"), 1.08, 0.78, true)
		"graveyard":
			return _mood(Color("#243444"), 0.00105, Color("#8aa0b4"), Color("#3a3228"), Color("#c5d4e6"), 1.12, 0.82, false)
		"road", "north_road":
			return _mood(Color("#243848"), 0.00098, Color("#b4c8dc"), Color("#2c2822"), Color("#d0deee"), 1.22, 0.96, false)
		"crypt":
			return _mood(Color("#141c26"), 0.00105, Color("#8aa0b8"), Color("#241c16"), Color("#c5d0de"), 0.82, 0.64, false)
		"barrow", "barrow_downs":
			return _mood(Color("#243444"), 0.00135, Color("#9aadc0"), Color("#2a241c"), Color("#d0dae6"), 1.10, 0.92, false)
		"mill", "drowned_mill":
			return _mood(Color("#2a3330"), 0.00048, Color("#d2c4ae"), Color("#3a2c20"), Color("#ffe2c4"), 1.08, 1.0, false)
		"gallows", "gallows_road", "gibbet_fields":
			return _mood(Color("#1c2630"), 0.00132, Color("#96a8b8"), Color("#241c16"), Color("#c3d0de"), 1.05, 0.92, false)
		"chapel", "hanged_chapel", "pilgrims_rest":
			return _mood(Color("#241c28"), 0.0014, Color("#b0a0c0"), Color("#2a221c"), Color("#e4d4c0"), 0.9, 0.7, false)
		_:
			return _mood(Color("#243848"), 0.00105, Color("#a4c4ec"), Color("#3a3026"), Color("#b7d4f4"), 1.05, 0.85, false)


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
