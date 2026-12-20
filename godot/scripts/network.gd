extends Node

# One WebSocket to the live Grimhaven server. Messages are JSON text.
# Login, characters, and the world all talk through this autoload.

signal message_received(msg: Dictionary)
signal connection_changed(state: String, detail: String)

const DEFAULT_HTTP := GrimSim.DEFAULT_HTTP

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
var _outbox: Array[String] = []
var _want_open := false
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


func connect_to(base: String) -> void:
	var cleaned := base.strip_edges()
	if cleaned.is_empty():
		cleaned = DEFAULT_HTTP
	http_base = cleaned
	GameData.set_setting("session", "url", http_base)
	_close_socket()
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
	if err != OK:
		last_error = "Could not open %s." % ws_url
		connection_changed.emit("error", last_error)
		_want_open = false
		_stop_healthz()
		_close_socket()
		return
	connection_changed.emit("connecting", ws_url)
	_ping_wait = PING_EVERY
	_send_healthz()


func send_msg(msg: Dictionary) -> void:
	var text := JSON.stringify(msg)
	if socket != null and socket.get_ready_state() == WebSocketPeer.STATE_OPEN:
		socket.send_text(text)
	else:
		_outbox.append(text)


func close_link() -> void:
	_want_open = false
	_stop_healthz()
	_close_socket()
	connected = false
	connection_changed.emit("closed", "")


func _close_socket() -> void:
	_outbox.clear()
	if socket != null:
		socket.close()
		socket = null
	connected = false


func _process(dt: float) -> void:
	_tick_ping(dt)
	if socket == null:
		return
	socket.poll()
	var state := socket.get_ready_state()
	if state == WebSocketPeer.STATE_OPEN:
		if not connected:
			connected = true
			connection_changed.emit("open", ws_url)
			for text in _outbox:
				socket.send_text(text)
			_outbox.clear()
		while socket.get_available_packet_count() > 0:
			var packet := socket.get_packet()
			var parsed = JSON.parse_string(packet.get_string_from_utf8())
			if typeof(parsed) != TYPE_DICTIONARY:
				continue
			_route(parsed)
	elif state == WebSocketPeer.STATE_CLOSING:
		return
	elif state == WebSocketPeer.STATE_CLOSED and _want_open:
		var why := str(socket.get_close_reason())
		var code := socket.get_close_code()
		_want_open = false
		_stop_healthz()
		socket = null
		connected = false
		if why.is_empty():
			why = "The connection closed (%s). The server may have gone to sleep. Sign in again." % code
		last_error = why
		connection_changed.emit("closed", why)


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
		"roster":
			roster = msg
			self_id = ""
			you = {}
			world_state = {}
		"welcome":
			welcome = msg
			self_id = str(msg.get("id", ""))
			if typeof(msg.get("map")) == TYPE_DICTIONARY:
				map_data = msg.get("map")
			_index_items(msg.get("items", []))
			if typeof(msg.get("passives")) == TYPE_DICTIONARY:
				passives = msg.get("passives")
			last_error = ""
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
