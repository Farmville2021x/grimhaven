class_name GrimSim
extends RefCounted

# Movement and protocol numbers shared with server/world.js, shared/balance.js,
# shared/tiles.js, shared/move.js, shared/actionlock.js, and client/music.js.

const TILE_SIZE := 32.0
const PLAYER_SPEED := 88.0
const PLAYER_RADIUS := 10.0
const PICKUP_RANGE := 44.0
const TALK_RANGE := 56.0
const XP_UNDERLEVEL_CUTOFF := 15
const LEAD_SEC := 0.5
const LEAD_SLACK := 12.0
const SNAP_DISTANCE := 640.0
const ACTION_LOCK_MIN := 0.12
const ACTION_LOCK_MAX := 0.35
const ATTACK_RATE_MIN := 0.6
const ATTACK_RATE_MAX := 2.0
const BOSS_ENGAGE_IN := 640.0
const BOSS_ENGAGE_OUT := 880.0

const T_GRASS := 0
const T_PATH := 1
const T_STONE := 2
const T_WALL := 3
const T_WATER := 4
const T_TREE := 5
const T_GRAVE := 6
const T_CRYPT := 7
const T_BRIDGE := 8
const T_WELL := 9

const DEFAULT_HTTP := "https://grimhaven.noconfig.online"


static func input_packet(opts: Dictionary) -> Dictionary:
	var focus = opts.get("focusId", null)
	if str(focus) == "":
		focus = null
	var move = opts.get("moveTo", null)
	return {
		"type": "input",
		"up": bool(opts.get("up", false)),
		"down": bool(opts.get("down", false)),
		"left": bool(opts.get("left", false)),
		"right": bool(opts.get("right", false)),
		"aim": float(opts.get("aim", 0.0)),
		"attack": bool(opts.get("attack", false)),
		"focusId": focus,
		"moveTo": move,
		"interact": bool(opts.get("interact", false)),
		"pickupId": opts.get("pickupId", null),
		"dx": float(opts.get("dx", 0.0)),
		"dy": float(opts.get("dy", 0.0)),
	}


static func cast_packet(slot: int, x: float, y: float, angle: float) -> Dictionary:
	return {
		"type": "castSkill",
		"slot": slot,
		"x": x,
		"y": y,
		"angle": angle,
	}


static func ws_url_from(raw: String) -> String:
	var text := raw.strip_edges().trim_suffix("/")
	if text.begins_with("https://"):
		return "wss://" + text.substr(8)
	if text.begins_with("http://"):
		return "ws://" + text.substr(7)
	if text.begins_with("wss://") or text.begins_with("ws://"):
		return text
	if text.is_empty():
		return "wss://grimhaven.noconfig.online"
	return "wss://" + text


static func is_solid(tile: int) -> bool:
	return tile == T_WALL or tile == T_WATER or tile == T_TREE or tile == T_WELL


static func is_safe_tile(tile: int) -> bool:
	return tile == T_STONE


static func tile_at(map: Dictionary, x: float, y: float) -> int:
	var ts := float(map.get("tileSize", TILE_SIZE))
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var col := int(floor(x / ts))
	var row := int(floor(y / ts))
	if col < 0 or row < 0 or col >= cols or row >= rows:
		return -1
	var tiles: Array = map.get("tiles", [])
	var i := row * cols + col
	if i < 0 or i >= tiles.size():
		return -1
	return int(tiles[i])


static func is_safe_position(map: Dictionary, x: float, y: float) -> bool:
	var tile := tile_at(map, x, y)
	return tile >= 0 and is_safe_tile(tile)


static func blocked_circle(map: Dictionary, x: float, y: float, radius: float) -> bool:
	var ts := float(map.get("tileSize", TILE_SIZE))
	var cols := int(map.get("cols", 0))
	var rows := int(map.get("rows", 0))
	var tiles: Array = map.get("tiles", [])
	if ts <= 0.0 or cols <= 0 or rows <= 0:
		return true
	var min_col := int(floor((x - radius) / ts))
	var max_col := int(floor((x + radius) / ts))
	var min_row := int(floor((y - radius) / ts))
	var max_row := int(floor((y + radius) / ts))
	for row in range(min_row, max_row + 1):
		for col in range(min_col, max_col + 1):
			if col < 0 or row < 0 or col >= cols or row >= rows:
				return true
			var i := row * cols + col
			if i < 0 or i >= tiles.size():
				return true
			if is_solid(int(tiles[i])):
				return true
	return false


static func try_move(pos: Vector2, dx: float, dy: float, map: Dictionary, radius: float = PLAYER_RADIUS) -> Vector2:
	var next := pos
	if dx != 0.0 and not blocked_circle(map, pos.x + dx, pos.y, radius):
		next.x += dx
	if dy != 0.0 and not blocked_circle(map, next.x, pos.y + dy, radius):
		next.y += dy
	return next


static func step_toward(pos: Vector2, target: Vector2, speed: float, dt: float, map: Dictionary, speed_scale: float = 1.0, radius: float = PLAYER_RADIUS) -> Vector2:
	var delta := target - pos
	var length := delta.length()
	if length < 1.0:
		return pos
	var step := speed * speed_scale * dt
	if step >= length:
		return try_move(pos, delta.x, delta.y, map, radius)
	var dir := delta / length
	return try_move(pos, dir.x * step, dir.y * step, map, radius)


# Azimuth 35° from east toward south, pitch 48°. Matches client/iso.js.
const CAM_AZIMUTH_DEG := 35.0
const CAM_PITCH_DEG := 48.0


static func camera_eye() -> Vector3:
	var pitch := deg_to_rad(CAM_PITCH_DEG)
	var azimuth := deg_to_rad(CAM_AZIMUTH_DEG)
	return Vector3(cos(pitch) * cos(azimuth), sin(pitch), cos(pitch) * sin(azimuth)).normalized()


# W is up the screen. The result is a world step: +x east, +y south.
# Matches client/iso.js screenKeysToWorld for the 35° / 48° camera.
static func screen_flags(up: bool, down: bool, left: bool, right: bool) -> Dictionary:
	var back := camera_eye()
	var up_x := -back.x
	var up_y := -back.z
	var right_x := back.z
	var right_y := -back.x
	var up_len := sqrt(up_x * up_x + up_y * up_y)
	if up_len < 0.0001:
		up_len = 1.0
	var right_len := sqrt(right_x * right_x + right_y * right_y)
	if right_len < 0.0001:
		right_len = 1.0
	var dx := 0.0
	var dy := 0.0
	if up:
		dx += up_x / up_len
		dy += up_y / up_len
	if down:
		dx -= up_x / up_len
		dy -= up_y / up_len
	if right:
		dx += right_x / right_len
		dy += right_y / right_len
	if left:
		dx -= right_x / right_len
		dy -= right_y / right_len
	return {
		"up": dy < 0.0,
		"down": dy > 0.0,
		"left": dx < 0.0,
		"right": dx > 0.0,
		"dx": dx,
		"dy": dy,
	}


static func resolve_style(style: String) -> String:
	match style.strip_edges().to_lower():
		"dual", "dagger", "daggers", "claw", "claws":
			return "dual"
		"bow", "crossbow":
			return "bow"
		"magic", "staff":
			return "magic"
		"necro", "wand", "scepter", "sceptre":
			return "necro"
		"sword", "axe", "mace", "club", "greatsword", "maul", "":
			return "sword"
		_:
			return "sword"


static func attack_family(style: String) -> String:
	var resolved := resolve_style(style)
	if resolved == "bow":
		return "bow"
	if resolved == "magic" or resolved == "necro":
		return "caster"
	return "melee"


static func basic_attack(weapon: Dictionary) -> Dictionary:
	var src := weapon if not weapon.is_empty() else {}
	var style := resolve_style(str(src.get("style", "sword" if src.is_empty() else src.get("style", ""))))
	if src.is_empty():
		style = "sword"
	var fallback_range := 46.0
	match style:
		"dual":
			fallback_range = 38.0
		"bow":
			fallback_range = 320.0
		"magic":
			fallback_range = 300.0
		"necro":
			fallback_range = 230.0
	var damage := float(src.get("damage", 0))
	var reach := float(src.get("range", 0))
	var cooldown := float(src.get("cooldown", 0))
	return {
		"id": str(src.get("id", src.get("itemId", src.get("baseId", "unarmed")))),
		"name": str(src.get("name", "Unarmed" if src.is_empty() else "Attack")),
		"style": style,
		"family": attack_family(style),
		"damage": damage if damage > 0.0 else 6.0,
		"range": reach if reach > 0.0 else fallback_range,
		"cooldown": cooldown if cooldown > 0.0 else basic_attack_duration(style),
		"arc": float(src.get("arc", 0.7 if style == "dual" else 1.2)),
		"projectileSpeed": float(src.get("projectileSpeed", 520.0 if style == "bow" else 300.0)),
	}


static func attack_stop_range(weapon: Dictionary) -> float:
	var resolved := basic_attack(weapon)
	var reach := float(resolved.get("range", 40))
	var style := str(resolved.get("style", ""))
	if style == "sword" or style == "dual":
		return reach * 0.7
	return minf(reach * 0.86, 250.0)


static func enemy_is_trivial(player_level: int, enemy_level: int) -> bool:
	return player_level - enemy_level >= XP_UNDERLEVEL_CUTOFF


static func enemy_nameplate(foe_name: String, level: int) -> String:
	return "%s  Lv. %d" % [foe_name if foe_name != "" else "Monster", maxi(1, level)]


static func in_attack_range(weapon: Dictionary, distance: float, enemy_radius: float = 0.0) -> bool:
	var resolved := basic_attack(weapon)
	var reach := float(resolved.get("range", 40))
	var style := str(resolved.get("style", ""))
	if style == "sword" or style == "dual":
		return distance <= reach + enemy_radius * 0.3
	return distance <= reach


static func is_movement_skill(kind_or_tags) -> bool:
	if typeof(kind_or_tags) == TYPE_STRING:
		var kind := str(kind_or_tags)
		return kind == "dash" or kind == "leap" or kind == "blink"
	if typeof(kind_or_tags) == TYPE_ARRAY:
		return (kind_or_tags as Array).has("Movement")
	return false


static func action_lock_duration(time_sec: float) -> float:
	if not (time_sec > 0.0):
		return 0.28
	var scaled := minf(ACTION_LOCK_MAX, maxf(ACTION_LOCK_MIN, time_sec * 0.7))
	return minf(time_sec * 0.9, scaled)


static func max_lead(pace: float, speed_scale: float = 1.0) -> float:
	var speed := maxf(0.0, pace) * (speed_scale if speed_scale > 0.0 else 1.0)
	return speed * LEAD_SEC + LEAD_SLACK


static func create_memory() -> Dictionary:
	return {
		"sx": null,
		"sy": null,
		"at": 0,
		"vx": 0.0,
		"vy": 0.0,
		"still": 0,
		"seenMoving": false,
		"wasMoving": false,
	}


static func _sample_jumped(dist: float, dt: float, pace: float) -> bool:
	if dist > SNAP_DISTANCE:
		return true
	if not (dt > 0.0) or not (dist > 200.0) or not (dt < 0.25):
		return false
	return dist / dt > maxf(pace * 3.0, 650.0)


static func note_server_sample(memory: Dictionary, x: float, y: float, now_ms: int, pace: float = PLAYER_SPEED) -> bool:
	if memory.get("sx") == null:
		memory["sx"] = x
		memory["sy"] = y
		memory["at"] = now_ms
		memory["vx"] = 0.0
		memory["vy"] = 0.0
		memory["still"] = 0
		memory["seenMoving"] = false
		memory["wasMoving"] = false
		return false
	var dt := float(now_ms - int(memory["at"])) / 1000.0
	var dx := x - float(memory["sx"])
	var dy := y - float(memory["sy"])
	var dist := Vector2(dx, dy).length()
	if _sample_jumped(dist, dt, pace):
		memory["sx"] = x
		memory["sy"] = y
		memory["at"] = now_ms
		memory["vx"] = 0.0
		memory["vy"] = 0.0
		memory["still"] = 0
		memory["seenMoving"] = false
		memory["wasMoving"] = false
		return true
	if dt >= 0.001 and dt <= 2.5:
		memory["vx"] = dx / dt
		memory["vy"] = dy / dt
		var inst := dist / dt
		if dt <= 0.08:
			if inst < 36.0:
				memory["still"] = int(memory["still"]) + 1
			else:
				memory["still"] = 0
				if inst > 50.0:
					memory["seenMoving"] = true
		elif inst > 50.0:
			memory["seenMoving"] = true
			memory["still"] = 0
	memory["sx"] = x
	memory["sy"] = y
	memory["at"] = now_ms
	return false


static func _smooth(rate: float, dt: float) -> float:
	if not (dt > 0.0):
		return 1.0
	return 1.0 - exp(-rate * dt)


static func _max_correction(dt: float) -> float:
	if not (dt > 0.0):
		return 0.0
	return 520.0 * dt


static func _buried(map: Dictionary, x: float, y: float, radius: float) -> bool:
	return radius > 0.0 and not map.is_empty() and blocked_circle(map, x, y, radius)


static func _extract_toward(ghost: Dictionary, x: float, y: float, map: Dictionary, radius: float) -> bool:
	if not _buried(map, float(ghost["x"]), float(ghost["y"]), radius):
		return false
	if map.is_empty() or not (radius > 0.0) or _buried(map, x, y, radius):
		ghost["x"] = x
		ghost["y"] = y
		return true
	var x0 := float(ghost["x"])
	var y0 := float(ghost["y"])
	var lo := 0.0
	var hi := 1.0
	for _i in 14:
		var mid := (lo + hi) / 2.0
		var px := x0 + (x - x0) * mid
		var py := y0 + (y - y0) * mid
		if _buried(map, px, py, radius):
			lo = mid
		else:
			hi = mid
	ghost["x"] = x0 + (x - x0) * hi
	ghost["y"] = y0 + (y - y0) * hi
	if _buried(map, float(ghost["x"]), float(ghost["y"]), radius):
		ghost["x"] = x
		ghost["y"] = y
	return true


static func _shift_toward(ghost: Dictionary, x: float, y: float, dist: float, map: Dictionary, radius: float) -> void:
	var dx := x - float(ghost["x"])
	var dy := y - float(ghost["y"])
	var err := Vector2(dx, dy).length()
	if not (dist > 0.0) or not (err > 0.0):
		return
	if _extract_toward(ghost, x, y, map, radius):
		return
	var scale := minf(1.0, dist / err)
	var moved := try_move(Vector2(float(ghost["x"]), float(ghost["y"])), dx * scale, dy * scale, map, radius)
	ghost["x"] = moved.x
	ghost["y"] = moved.y


static func step_prediction(ghost: Dictionary, server: Dictionary, dt: float, opts: Dictionary) -> Dictionary:
	var memory: Dictionary = opts.get("memory", create_memory())
	var pace := float(opts.get("pace", 0.0))
	var speed_scale := float(opts.get("speedScale", 1.0))
	if not (speed_scale > 0.0):
		speed_scale = 1.0
	var intent: Dictionary = opts.get("intent", {"kind": "idle"})
	var map: Dictionary = opts.get("map", {})
	var radius := float(opts.get("radius", PLAYER_RADIUS))
	var sx := float(server.get("x", ghost.get("x", 0.0)))
	var sy := float(server.get("y", ghost.get("y", 0.0)))
	var planted := bool(opts.get("planted", false))

	if str(intent.get("kind", "")) == "dead":
		ghost["x"] = sx
		ghost["y"] = sy
		ghost["speed"] = 0.0
		memory["wasMoving"] = false
		return {"snapped": false, "arrived": false}

	if planted:
		# Attacks no longer freeze the feet. Keep the flag for old callers,
		# but walk the same prediction as an unplanted step.
		planted = false
		speed_scale = 1.0 if not (speed_scale > 0.0) else speed_scale

	var err_before := Vector2(sx - float(ghost["x"]), sy - float(ghost["y"])).length()
	if err_before > SNAP_DISTANCE:
		ghost["x"] = sx
		ghost["y"] = sy
		ghost["speed"] = 0.0
		return {"snapped": true, "arrived": false}

	_extract_toward(ghost, sx, sy, map, radius)
	var body := Vector2(float(ghost["x"]), float(ghost["y"]))
	var move_x := body.x
	var move_y := body.y
	var moving := false
	var arrived := false
	var dir_x := 0.0
	var dir_y := 0.0
	var kind := str(intent.get("kind", "idle"))

	if kind == "wasd":
		var wish := Vector2(float(intent.get("dx", 0.0)), float(intent.get("dy", 0.0)))
		var length := wish.length()
		if length > 0.0:
			dir_x = wish.x / length
			dir_y = wish.y / length
			body = try_move(body, dir_x * pace * speed_scale * dt, dir_y * pace * speed_scale * dt, map, radius)
			moving = true
	elif kind == "chase":
		var target := Vector2(float(intent.get("tx", body.x)), float(intent.get("ty", body.y)))
		var delta := target - body
		var dist := delta.length()
		if dist > float(intent.get("stopRange", 0.0)):
			dir_x = delta.x / dist
			dir_y = delta.y / dist
			body = step_toward(body, target, pace, dt, map, speed_scale, radius)
			moving = true
	elif kind == "moveto":
		var target2 := Vector2(float(intent.get("tx", body.x)), float(intent.get("ty", body.y)))
		var delta2 := target2 - body
		var dist2 := delta2.length()
		if dist2 > 0.5:
			dir_x = delta2.x / dist2
			dir_y = delta2.y / dist2
		body = step_toward(body, target2, pace, dt, map, speed_scale, radius)
		if target2.distance_to(body) < float(intent.get("arrive", 8.0)):
			arrived = true
		else:
			moving = true

	var moved := Vector2(body.x - move_x, body.y - move_y).length()
	var commanded := pace * speed_scale * dt
	var blocked := moving and commanded > 0.001 and moved < commanded * 0.35
	if moving and not bool(memory.get("wasMoving", false)):
		memory["seenMoving"] = false
		memory["still"] = 0
	memory["wasMoving"] = moving
	ghost["x"] = body.x
	ghost["y"] = body.y
	var step_x := move_x
	var step_y := move_y
	# step_x was the pre-move body; the drawn step uses the ghost before reconcile.
	step_x = move_x
	step_y = move_y
	_reconcile(ghost, sx, sy, dt, moving, blocked, dir_x, dir_y, pace, speed_scale, memory, map, radius)
	var step := Vector2(float(ghost["x"]) - step_x, float(ghost["y"]) - step_y)
	var step_dist := step.length()
	if step_dist > 80.0 or not (dt > 0.0):
		ghost["speed"] = 0.0
	else:
		ghost["speed"] = minf(step_dist / dt, pace * speed_scale * 1.3)
		if step_dist > 0.2:
			ghost["angle"] = atan2(step.y, step.x)
	return {"snapped": false, "arrived": arrived}


static func _reconcile(ghost: Dictionary, sx: float, sy: float, dt: float, moving: bool, blocked: bool, dir_x: float, dir_y: float, pace: float, speed_scale: float, memory: Dictionary, map: Dictionary, radius: float) -> void:
	var dx := sx - float(ghost["x"])
	var dy := sy - float(ghost["y"])
	var err := Vector2(dx, dy).length()
	if err > SNAP_DISTANCE:
		ghost["x"] = sx
		ghost["y"] = sy
		return
	if _extract_toward(ghost, sx, sy, map, radius):
		dx = sx - float(ghost["x"])
		dy = sy - float(ghost["y"])
		err = Vector2(dx, dy).length()
	if not (err > 0.0):
		return
	var cap := max_lead(pace, speed_scale)
	var server_speed := Vector2(float(memory.get("vx", 0.0)), float(memory.get("vy", 0.0))).length()
	var away := float(memory.get("vx", 0.0)) * dx + float(memory.get("vy", 0.0)) * dy
	if not moving:
		var closing := -away
		if server_speed > 30.0 and closing > 0.0 and err <= cap:
			return
		_shift_toward(ghost, sx, sy, minf(err * _smooth(12.0, dt), _max_correction(dt)), map, radius)
		return
	if blocked:
		var stopped_here := bool(memory.get("seenMoving", false)) and int(memory.get("still", 0)) >= 2
		var contact_gap := pace * speed_scale / 30.0 + 4.0
		var left_behind := err > minf(cap, 140.0)
		var trapped_away := server_speed > 30.0 and away > 0.0
		if stopped_here and err > contact_gap and not trapped_away:
			_shift_toward(ghost, sx, sy, minf(err * _smooth(8.0, dt), _max_correction(dt)), map, radius)
		elif trapped_away and (left_behind or err > contact_gap):
			var surplus_b := (err - minf(cap, 96.0)) if left_behind else err
			var follow := maxf(pace * speed_scale * dt * 1.35, surplus_b * _smooth(8.0, dt))
			_shift_toward(ghost, sx, sy, minf(err, minf(follow, _max_correction(dt))), map, radius)
		return
	if dir_x != 0.0 or dir_y != 0.0:
		var along := dx * dir_x + dy * dir_y
		var lat_x := dx - dir_x * along
		var lat_y := dy - dir_y * along
		var lateral := Vector2(lat_x, lat_y).length()
		if lateral > 3.0:
			var fix := _smooth(6.0, dt)
			var mx := lat_x * fix
			var my := lat_y * fix
			var into_wall := not map.is_empty() and radius > 0.0 and blocked_circle(map, float(ghost["x"]) + mx, float(ghost["y"]) + my, radius)
			if not into_wall:
				_shift_toward(ghost, float(ghost["x"]) + mx, float(ghost["y"]) + my, Vector2(mx, my).length(), map, radius)
				dx = sx - float(ghost["x"])
				dy = sy - float(ghost["y"])
				err = Vector2(dx, dy).length()
	var stopped := bool(memory.get("seenMoving", false)) and int(memory.get("still", 0)) >= 2
	if not (stopped and err > 4.0) and not (err > cap):
		return
	var surplus := err if stopped else err - cap
	if not (surplus > 0.05) or not (err > 0.0):
		return
	var pull := minf(err, surplus * _smooth(12.0 if stopped else 8.0, dt))
	_shift_toward(ghost, sx, sy, pull, map, radius)


static func boss_hot(boss: Dictionary, focus_id: String) -> bool:
	if int(boss.get("dead", 0)) == 1:
		return false
	if float(boss.get("hp", 1.0)) <= 0.0:
		return false
	var is_boss := int(boss.get("boss", 0)) == 1 or bool(boss.get("miniBoss", false))
	if not is_boss:
		return false
	if int(boss.get("aggro", 0)) == 1:
		return true
	if float(boss.get("windup", 0.0)) > 0.05:
		return true
	return focus_id != "" and str(boss.get("id", "")) == focus_id


static func resolve_music(menu: bool, welcomed: bool, zone_id: String, zone_kind: String, bosses: Array, x: float, y: float, focus_id: String, memory: Dictionary) -> String:
	var town := zone_kind == "town" or zone_id == "grimhaven"
	var latched := bool(memory.get("boss", false))
	var closest := INF
	var hot := false
	for boss in bosses:
		if typeof(boss) != TYPE_DICTIONARY:
			continue
		if not boss_hot(boss, focus_id):
			continue
		hot = true
		var d := Vector2(float(boss.get("x", 0.0)) - x, float(boss.get("y", 0.0)) - y).length()
		if d < closest:
			closest = d
	var boss_on := false
	if hot:
		boss_on = closest <= (BOSS_ENGAGE_OUT if latched else BOSS_ENGAGE_IN)
	memory["boss"] = boss_on
	if menu or not welcomed:
		return "login"
	if not town and boss_on:
		return "boss"
	if town:
		return "town"
	return "graveyard"


static func clamp_attack_rate(rate: float) -> float:
	if not (rate > 0.0):
		return 1.0
	return clampf(rate, ATTACK_RATE_MIN, ATTACK_RATE_MAX)


static func basic_attack_duration(style: String, class_id: String = "") -> float:
	var resolved := resolve_style(style)
	var duration := 1.1333
	match resolved:
		"dual":
			duration = 0.8
		"bow":
			duration = 1.4
		"magic":
			duration = 1.2667
		"necro":
			duration = 1.4333
		_:
			duration = 1.1333
	if class_id == "mage":
		match resolved:
			"sword":
				duration = 1.125
			"bow":
				duration = 1.375
			"magic":
				duration = 1.25
			"necro":
				duration = 1.4167
	return duration


static func style_attack_pace(style: String) -> float:
	match resolve_style(style):
		"dual":
			return 0.2
		"bow":
			return 0.5
		"magic":
			return 1.0
		"necro":
			return 0.4
		_:
			return 0.46


static func attack_playback(style: String, class_id: String, weapon_cooldown: float, style_pace: float = 0.0, haste: float = 1.0) -> Dictionary:
	var duration := basic_attack_duration(style, class_id)
	var pace := style_pace if style_pace > 0.0 else style_attack_pace(style)
	var wanted := weapon_cooldown if weapon_cooldown > 0.0 else pace
	var slow := haste if haste > 0.0 else 1.0
	var rate := clamp_attack_rate(pace / (wanted * slow))
	return {
		"duration": duration,
		"rate": rate,
		"interval": duration / rate,
	}


static func skill_clip_duration(gem_id: String, style: String, class_id: String = "") -> float:
	var resolved := resolve_style(style)
	var sword := {
		"basic_swing": 0.8667,
		"heavy_cleave": 1.2667,
		"whirling_reap": 1.4,
		"ram_charge": 1.2,
		"rending_strike": 1.0667,
		"riposte": 1.2667,
		"dread_shout": 1.1333,
		"pyre_brand": 1.2,
		"judgment_leap": 1.4,
		"shadow_step": 1.067,
		"fan_of_knives": 1.0,
		"serrated_dance": 1.333,
		"venom_edge": 1.133,
		"razor_gale": 1.333,
		"throat_cut": 1.0,
		"tumble": 0.967,
		"thousand_cuts": 1.4,
	}
	var dual := {
		"basic_swing": 0.8,
		"heavy_cleave": 1.2667,
		"whirling_reap": 1.4,
		"ram_charge": 1.2,
		"rending_strike": 1.0,
		"riposte": 1.2667,
		"dread_shout": 1.1333,
		"pyre_brand": 1.2,
		"judgment_leap": 1.4,
		"shadow_step": 1.067,
		"fan_of_knives": 1.0,
		"serrated_dance": 1.333,
		"venom_edge": 1.133,
		"razor_gale": 1.333,
		"throat_cut": 1.0,
		"tumble": 0.967,
		"thousand_cuts": 1.4,
	}
	if resolved == "dual" and dual.has(gem_id):
		return float(dual[gem_id])
	if sword.has(gem_id):
		return float(sword[gem_id])
	match gem_id:
		"basic_shot":
			return 0.8
		"split_shot":
			return 0.8333
		"skewer_shot":
			return 1.0
		"arrow_rain":
			return 1.2
		"pitch_arrow":
			return 0.9333
		"hoarfrost_shot":
			return 0.8333
		"wyrmgall_arrow":
			return 0.9333
		"ricochet_shot":
			return 0.8
		"basic_bolt":
			return 0.7333
		"emberburst":
			return 0.8667
		"rime_ring":
			return 0.9333
		"storm_chain":
			return 0.8333
		"falling_star":
			return 1.1667
		"veil_step":
			return 0.8
		"scorching_beam":
			return 1.2
		"call_skeleton":
			return 1.0
		"bone_volley":
			return 0.7333
		"raise_archer":
			return 0.9333
		"charnel_detonation":
			return 0.8667
		"bone_cage":
			return 0.9
		"soul_drain":
			return 1.0
		"curse_of_rot":
			return 0.9
		"grave_command":
			return 0.9667
		"bone_golem":
			return 1.0667
		_:
			return basic_attack_duration(style, class_id)


static func skill_playback(duration: float, cooldown: float) -> Dictionary:
	var clip := duration if duration > 0.0 else 0.45
	var wanted := cooldown if cooldown > 0.0 else clip
	if wanted + 0.000001 >= clip:
		return {"duration": clip, "rate": 1.0, "cooldown": wanted}
	var rate := clamp_attack_rate(clip / wanted)
	return {"duration": clip, "rate": rate, "cooldown": maxf(wanted, clip / rate)}
