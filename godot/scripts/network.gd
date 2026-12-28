extends Node

# One WebSocket to the live Grimhaven server. Messages are JSON text.
# Login, characters, and the world all talk through this autoload.
# After a drop, this node waits and tries again. It does not ping the host
# on a timer to keep a free app awake.

signal message_received(msg: Dictionary)
signal connection_changed(state: String, detail: String)

const DEFAULT_HTTP := GrimSim.DEFAULT_HTTP
const WAKE_COPY := "The server is waking up. Reconnecting… A cold start can take about 20 seconds. Stay on this page."
const RETRY_COPY := "The server did not answer. Wait a moment, then press Retry. Your account is still signed in on this page."
# Same waits as shared/reconnect.js. The sum is over 30 seconds.
const RECONNECT_DELAYS := [0.4, 0.8, 1.6, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5]
# A handshake that never opens or never finishes closing would leave the
# waking overlay up. Time it out and try again. This is reconnect, not a
# timer that keeps the host awake.
const HANDSHAKE_TIMEOUT := 8.0

var http_base := DEFAULT_HTTP
var socket: WebSocketPeer
var ws_url := ""
var connected := false
var self_id := ""
var roster: Dictionary = {}
var welcome: Dictionary = {}
var you: Dictionary = {}
var world_state: Dictionary = {}
var map_data: Dictionary = {}
var items_by_id: Dictionary = {}
var passives: Dictionary = {}
var last_error := ""
var character_id := 0
var resume_world := false
var reconnecting := false
var _outbox: Array[String] = []
var _want_open := false
var _intentional := false
var _reconnect_attempt := 0
# Wall clock, not frame delta. The desktop window can report a short delta
# while real time moves faster, which would stretch the wake-up waits.
var _reconnect_at_msec := 0
var _handshake_started_msec := 0
var _session_kind := ""
var _session_user := ""
var _session_pass := ""
var _session_name := ""
var _ping: HTTPRequest
var _ping_wait := 0.0
const PING_EVERY := 150.0


func _ready() -> void:
	http_base = str(GameData.get_setting("session", "url", DEFAULT_HTTP))
	_ping = HTTPRequest.new()
	_ping.name = "HealthPing"
	_ping.timeout = 8.0
	_ping.use_threads = true
	add_child(_ping)
	_ping.request_completed.connect(_on_ping)


func remember_auth(kind: String, username: String, password: String, guest_name: String = "") -> void:
	_session_kind = kind
	_session_user = username
	_session_pass = password
	_session_name = guest_name
	# Password stays in memory for this run only. It is never written to disk.


func remember_character(id: int) -> void:
	character_id = id
	resume_world = id > 0


func clear_resume() -> void:
	resume_world = false


func connect_to(base: String) -> void:
	var cleaned := base.strip_edges()
	if cleaned.is_empty():
		cleaned = DEFAULT_HTTP
	http_base = cleaned
	GameData.set_setting("session", "url", http_base)
	_intentional = false
	reconnecting = false
	_reconnect_attempt = 0
	_reconnect_at_msec = 0
	_open_socket(true)


func retry_now() -> void:
	_intentional = false
	reconnecting = true
	_reconnect_attempt = 0
	_reconnect_at_msec = 0
	last_error = WAKE_COPY
	connection_changed.emit("reconnecting", WAKE_COPY)
	_open_socket(false)


func send_msg(msg: Dictionary) -> void:
	var text := JSON.stringify(msg)
	if socket != null and socket.get_ready_state() == WebSocketPeer.STATE_OPEN:
		socket.send_text(text)
	else:
		_outbox.append(text)


func close_link() -> void:
	_intentional = true
	_want_open = false
	reconnecting = false
	_stop_healthz()
	_close_socket()
	connected = false
	_session_pass = ""
	connection_changed.emit("closed", "")


func _open_socket(reset_session_view: bool) -> void:
	_close_socket()
	if reset_session_view:
		self_id = ""
		roster = {}
		welcome = {}
		you = {}
		world_state = {}
		map_data = {}
		last_error = ""
	ws_url = GrimSim.ws_url_from(http_base)
	socket = WebSocketPeer.new()
	# The welcome packet carries the passive tree and a full tile map.
	socket.inbound_buffer_size = 8 * 1024 * 1024
	socket.outbound_buffer_size = 1024 * 1024
	var err := socket.connect_to_url(ws_url)
	_want_open = true
	_handshake_started_msec = Time.get_ticks_msec()
	if err != OK:
		last_error = "Could not open %s." % ws_url
		_want_open = false
		_stop_healthz()
		_close_socket()
		_reconnect_attempt += 1
		_begin_reconnect()
		return
	if not reconnecting:
		connection_changed.emit("connecting", ws_url)
	_ping_wait = PING_EVERY
	_send_healthz()


func _close_socket() -> void:
	_outbox.clear()
	if socket != null:
		socket.close()
		socket = null
	connected = false
	_handshake_started_msec = 0


func _process(dt: float) -> void:
	_tick_ping(dt)
	_tick_reconnect()
	if socket == null:
		return
	socket.poll()
	var state := socket.get_ready_state()
	if state == WebSocketPeer.STATE_OPEN:
		if not connected:
			connected = true
			connection_changed.emit("open", ws_url)
			if reconnecting:
				_send_resume_auth()
			for text in _outbox:
				socket.send_text(text)
			_outbox.clear()
		while socket.get_available_packet_count() > 0:
			var packet := socket.get_packet()
			var parsed = JSON.parse_string(packet.get_string_from_utf8())
			if typeof(parsed) != TYPE_DICTIONARY:
				continue
			_route(parsed)
	elif state == WebSocketPeer.STATE_CONNECTING or state == WebSocketPeer.STATE_CLOSING:
		if _handshake_started_msec <= 0:
			_handshake_started_msec = Time.get_ticks_msec()
		if Time.get_ticks_msec() - _handshake_started_msec < int(HANDSHAKE_TIMEOUT * 1000.0):
			return
		_want_open = false
		_stop_healthz()
		_close_socket()
		if _intentional:
			return
		last_error = "The connection closed."
		_begin_reconnect()
	elif state == WebSocketPeer.STATE_CLOSED and _want_open:
		var why := str(socket.get_close_reason())
		var code := socket.get_close_code()
		_want_open = false
		_stop_healthz()
		socket = null
		connected = false
		_handshake_started_msec = 0
		if _intentional:
			return
		if why.is_empty():
			why = "The connection closed (%s)." % code
		last_error = why
		_begin_reconnect()


func _begin_reconnect() -> void:
	if _intentional:
		connection_changed.emit("closed", last_error)
		return
	if _session_kind == "" and not reconnecting:
		# First boot, before the player signed in. Keep the old error.
		connection_changed.emit("closed", last_error if last_error != "" else "The server did not answer. Check the address, then try again.")
		return
	reconnecting = true
	if _reconnect_attempt >= RECONNECT_DELAYS.size():
		reconnecting = false
		last_error = RETRY_COPY
		connection_changed.emit("retry", RETRY_COPY)
		return
	_reconnect_at_msec = Time.get_ticks_msec() + int(float(RECONNECT_DELAYS[_reconnect_attempt]) * 1000.0)
	_reconnect_attempt += 1
	last_error = WAKE_COPY
	connection_changed.emit("reconnecting", WAKE_COPY)


func _tick_reconnect() -> void:
	if not reconnecting or socket != null:
		return
	if Time.get_ticks_msec() < _reconnect_at_msec:
		return
	_open_socket(false)


func _send_resume_auth() -> void:
	if _session_kind == "join":
		send_msg({"type": "join", "name": _session_name if _session_name != "" else "Wanderer"})
		return
	if _session_user == "" or _session_pass.length() < 4:
		reconnecting = false
		last_error = RETRY_COPY
		connection_changed.emit("retry", RETRY_COPY)
		return
	send_msg({"type": "login", "username": _session_user, "password": _session_pass})


static func healthz_url(base: String) -> String:
	var root := base.strip_edges()
	if root == "":
		root = DEFAULT_HTTP
	if root.begins_with("wss://"):
		root = "https://" + root.substr(6)
	elif root.begins_with("ws://"):
		root = "http://" + root.substr(5)
	root = root.trim_suffix("/")
	return root + "/healthz"


func _tick_ping(dt: float) -> void:
	if not _want_open and not connected:
		return
	_ping_wait += dt
	if _ping_wait < PING_EVERY:
		return
	_ping_wait = 0.0
	_send_healthz()


func _stop_healthz() -> void:
	_ping_wait = 0.0
	if _ping:
		_ping.cancel_request()


func _send_healthz() -> void:
	if _ping == null:
		return
	if _ping.get_http_client_status() != HTTPClient.STATUS_DISCONNECTED:
		return
	var err := _ping.request(healthz_url(http_base))
	if err != OK:
		return


func _on_ping(_result: int, _code: int, _headers: PackedStringArray, _body: PackedByteArray) -> void:
	pass


func _route(msg: Dictionary) -> void:
	var kind := str(msg.get("type", ""))
	match kind:
		"auth":
			last_error = str(msg.get("error", "The account book refused that."))
			if reconnecting and last_error.findn("already in the town") >= 0:
				_want_open = false
				_close_socket()
				_begin_reconnect()
				return
			if reconnecting:
				reconnecting = false
				last_error = RETRY_COPY
				connection_changed.emit("retry", RETRY_COPY)
		"roster":
			roster = msg
			self_id = ""
			you = {}
			world_state = {}
			_session_kind = "login" if _session_kind != "join" else _session_kind
			if reconnecting and resume_world and character_id > 0:
				send_msg({"type": "play", "characterId": character_id})
			else:
				reconnecting = false
				_reconnect_attempt = 0
		"welcome":
			welcome = msg
			self_id = str(msg.get("id", ""))
			if typeof(msg.get("map")) == TYPE_DICTIONARY:
				map_data = msg.get("map")
			_index_items(msg.get("items", []))
			if typeof(msg.get("passives")) == TYPE_DICTIONARY:
				passives = msg.get("passives")
			last_error = ""
			reconnecting = false
			_reconnect_attempt = 0
			resume_world = true
		"full":
			last_error = "The town is full. Wait for someone to leave, then try again."
		"state":
			world_state = msg
			if typeof(msg.get("you")) == TYPE_DICTIONARY:
				you = msg.get("you")
			if typeof(msg.get("map")) == TYPE_DICTIONARY:
				map_data = msg.get("map")
		"events":
			pass
		"treeResult":
			if not bool(msg.get("ok", false)):
				last_error = str(msg.get("error", ""))
	message_received.emit(msg)


func _index_items(items) -> void:
	items_by_id.clear()
	if typeof(items) != TYPE_ARRAY:
		return
	for item in items:
		if typeof(item) != TYPE_DICTIONARY:
			continue
		var id := str(item.get("id", ""))
		if id != "":
			items_by_id[id] = item


func item_name(item_id: String, fallback: String = "") -> String:
	var row = items_by_id.get(item_id, {})
	if typeof(row) == TYPE_DICTIONARY and str(row.get("name", "")) != "":
		return str(row.get("name"))
	if fallback != "":
		return fallback
	return item_id.replace("_", " ")
