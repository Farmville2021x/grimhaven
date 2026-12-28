extends Node

# Loops the Act 1 tracks copied from client/assets/music.
# Login, town, the wilds, and a boss fight each have their own loop.
# Two players crossfade for about two seconds, the same handoff the browser uses.

var volume := 0.5
var current := ""
var boss_memory := {"boss": false}
var _players: Array[AudioStreamPlayer] = []
var _which := 0
var _fade := 1.0
var _fading := false
var _streams: Dictionary = {}


func _ready() -> void:
	for _i in 2:
		var player := AudioStreamPlayer.new()
		player.volume_db = -80.0
		add_child(player)
		_players.append(player)
	var saved = GameData.get_setting("audio", "volume", 0.5)
	set_volume(float(saved))


func _exit_tree() -> void:
	_release_audio()


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		_release_audio()


func _headless_audio() -> bool:
	# The dummy mixer never retires Ogg playback, so a headless boot would
	# otherwise quit with the login stream still held by AudioServer.
	return DisplayServer.get_name() == "headless"


func _release_audio() -> void:
	var doomed: Array[Node] = []
	for child in get_children():
		if child is AudioStreamPlayer:
			var player := child as AudioStreamPlayer
			player.stop()
			player.stream = null
			doomed.append(player)
	for node in doomed:
		remove_child(node)
		node.free()
	_players.clear()
	_streams.clear()
	_fading = false
	current = ""


func set_volume(value: float) -> void:
	volume = clampf(value, 0.0, 1.0)
	GameData.set_setting("audio", "volume", volume)
	_apply_all()


func play_menu() -> void:
	boss_memory["boss"] = false
	play_track("login")


func play_swing() -> void:
	_play_tone(180.0, 90.0, 0.07, 0.35, 0.55)


func play_hit() -> void:
	var path := "res://assets/sfx/hit_flesh.wav"
	if ResourceLoader.exists(path):
		_play_stream(load(path), 0.92)
		return
	_play_tone(150.0, 62.0, 0.11, 0.46, 0.74)
	_play_tone(380.0, 160.0, 0.045, 0.22, 0.42)


func play_hurt() -> void:
	_play_tone(110.0, 60.0, 0.14, 0.38, 0.70)


func play_pickup() -> void:
	_play_tone(620.0, 880.0, 0.07, 0.28, 0.50)


func play_death() -> void:
	_play_tone(160.0, 70.0, 0.16, 0.30, 0.58)


func _play_stream(stream: AudioStream, gain: float) -> void:
	if _headless_audio() or stream == null:
		return
	var player := AudioStreamPlayer.new()
	player.stream = stream
	player.volume_db = linear_to_db(maxf(0.04, volume * gain))
	add_child(player)
	player.finished.connect(player.queue_free)
	player.play()


func _play_tone(start_hz: float, end_hz: float, dur: float, amp: float, gain: float) -> void:
	if _headless_audio():
		return
	var player := AudioStreamPlayer.new()
	player.stream = _tone_stream(start_hz, end_hz, dur, amp)
	player.volume_db = linear_to_db(maxf(0.04, volume * gain))
	add_child(player)
	player.finished.connect(player.queue_free)
	player.play()


func _swing_stream() -> AudioStreamWAV:
	return _tone_stream(180.0, 90.0, 0.07, 0.35)


func _tone_stream(start_hz: float, end_hz: float, dur: float, amp: float) -> AudioStreamWAV:
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_8_BITS
	stream.mix_rate = 22050
	stream.stereo = false
	var frames := maxi(64, int(22050.0 * dur))
	var data := PackedByteArray()
	data.resize(frames)
	for i in frames:
		var t := float(i) / 22050.0
		var env := maxf(0.0, 1.0 - t / dur)
		var hz := lerpf(start_hz, end_hz, t / maxf(dur, 0.001))
		var sample := sin(TAU * hz * t) * env * amp
		data[i] = int(clampf(sample * 127.0 + 128.0, 0.0, 255.0))
	stream.data = data
	return stream


func sync_world(zone_id: String, zone_kind: String, bosses: Array, x: float, y: float, focus_id: String) -> void:
	var track := GrimSim.resolve_music(false, true, zone_id, zone_kind, bosses, x, y, focus_id, boss_memory)
	play_track(track)


func play_track(id: String) -> void:
	if _headless_audio():
		current = id
		return
	if _players.is_empty():
		return
	if id == current and _players[_which].playing and not _fading:
		return
	if id == current and _fading:
		return
	var stream := _stream_for(id)
	if stream == null:
		current = id
		return
	var nxt := 1 - _which
	_players[nxt].stream = stream
	_players[nxt].play()
	_which = nxt
	_fade = 0.0
	_fading = true
	current = id
	_apply_all()


func _stream_for(id: String) -> AudioStream:
	if _streams.has(id):
		return _streams[id]
	for ext in ["ogg", "mp3"]:
		var path := "res://assets/music/%s.%s" % [id, ext]
		if not ResourceLoader.exists(path):
			continue
		var loaded = load(path)
		if loaded is AudioStream:
			var stream := loaded as AudioStream
			_arm_loop(stream)
			_streams[id] = stream
			return stream
	_streams[id] = null
	return null


func _arm_loop(stream: AudioStream) -> void:
	for prop in stream.get_property_list():
		if str(prop.get("name", "")) == "loop":
			stream.set("loop", true)
			return


func _process(dt: float) -> void:
	if not _fading or _players.is_empty():
		return
	_fade = minf(1.0, _fade + dt / 2.0)
	if _fade >= 1.0:
		_fading = false
		_players[1 - _which].stop()
	_apply_all()


func _apply_all() -> void:
	if _players.is_empty():
		return
	var incoming := 1.0
	var outgoing := 0.0
	if _fading:
		incoming = sin(_fade * PI * 0.5)
		outgoing = cos(_fade * PI * 0.5)
	_apply_gain(_which, incoming)
	_apply_gain(1 - _which, outgoing)


func _apply_gain(index: int, amp: float) -> void:
	var linear := amp * volume
	if linear <= 0.001:
		_players[index].volume_db = -80.0
	else:
		_players[index].volume_db = linear_to_db(linear)
