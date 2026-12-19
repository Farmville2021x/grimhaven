class_name GrimUpdater
extends Node

# Windows self-update from the rolling GitHub Release tagged "latest".
# Login stays usable if GitHub is down, the player skips, or a download fails.

const VERSION_URL := "https://github.com/Farmville2021x/grimhaven/releases/download/latest/version.json"
const CHECK_TIMEOUT_SEC := 8.0
const MIN_EXE_BYTES := 10 * 1024 * 1024
const HASH_CHUNK := 65536
const NEW_NAME := "Grimhaven.exe.new"
const CMD_NAME := "_grimhaven_update.cmd"

var _login: Control
var _local: Dictionary = {}
var _remote: Dictionary = {}
var _http: HTTPRequest
var _overlay: Control
var _title: Label
var _detail: Label
var _progress: ProgressBar
var _progress_label: Label
var _action_btn: Button
var _exe_path := ""
var _exe_dir := ""
var _new_path := ""
var _cmd_path := ""
var _busy := false
var _downloading := false
var _skipped := false


static func load_version_file(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var parsed = JSON.parse_string(FileAccess.get_file_as_string(path))
	if typeof(parsed) == TYPE_DICTIONARY:
		return parsed
	return {}


static func local_commit(info: Dictionary) -> String:
	return str(info.get("commit", "")).strip_edges()


static func is_dev_build(info: Dictionary) -> bool:
	var commit := local_commit(info)
	return commit == "" or commit == "dev"


static func should_update(local: Dictionary, remote: Dictionary) -> bool:
	if is_dev_build(local):
		return false
	var remote_commit := str(remote.get("commit", "")).strip_edges()
	if remote_commit == "" or remote_commit == "dev":
		return false
	return local_commit(local) != remote_commit


static func build_caption(info: Dictionary = {}) -> String:
	var data := info
	if data.is_empty():
		data = load_version_file("res://version.json")
	if is_dev_build(data):
		return "Dev build"
	var short := str(data.get("short", "")).strip_edges()
	if short == "" or short == "dev":
		short = local_commit(data).substr(0, 7)
	if short == "":
		return "Dev build"
	return "Build %s" % short


static func sha256_file(path: String) -> String:
	if not FileAccess.file_exists(path):
		return ""
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		return ""
	var ctx := HashingContext.new()
	if ctx.start(HashingContext.HASH_SHA256) != OK:
		return ""
	var remaining := file.get_length()
	while remaining > 0:
		var take := mini(remaining, HASH_CHUNK)
		var chunk := file.get_buffer(take)
		if chunk.is_empty():
			break
		ctx.update(chunk)
		remaining -= chunk.size()
	return ctx.finish().hex_encode()


static func windows_path(path: String) -> String:
	return path.replace("/", "\\")


static func quote_windows(path: String) -> String:
	return "\"%s\"" % windows_path(path)


static func build_update_script(exe_path: String, pid: int) -> String:
	var normalized := exe_path.replace("\\", "/")
	var exe := windows_path(normalized)
	var newest := windows_path(normalized.get_base_dir().path_join(NEW_NAME))
	var lines := PackedStringArray([
		"@echo off",
		"setlocal EnableExtensions",
		"set \"PID=%s\"" % pid,
		"set \"EXE=%s\"" % exe,
		"set \"NEW=%s\"" % newest,
		"set /a TRIES=0",
		":waitpid",
		"tasklist /FI \"PID eq %PID%\" 2>nul | find \"%PID%\" >nul",
		"if errorlevel 1 goto replace",
		"set /a TRIES+=1",
		"if %TRIES% GEQ 15 goto replace",
		"ping -n 2 127.0.0.1 >nul",
		"goto waitpid",
		":replace",
		"set /a MOVES=0",
		":retry",
		"move /Y \"%NEW%\" \"%EXE%\"",
		"if not errorlevel 1 goto launch",
		"set /a MOVES+=1",
		"if %MOVES% GEQ 20 goto launch",
		"ping -n 2 127.0.0.1 >nul",
		"goto retry",
		":launch",
		"start \"\" \"%EXE%\"",
		"del \"%~f0\"",
		"",
	])
	return "\r\n".join(lines)


static func cmdline_has_no_update() -> bool:
	for arg in OS.get_cmdline_args():
		if str(arg) == "--no-update":
			return true
	for arg in OS.get_cmdline_user_args():
		if str(arg) == "--no-update":
			return true
	return false


static func can_self_update(info: Dictionary = {}) -> bool:
	if not OS.has_feature("standalone"):
		return false
	if OS.get_name() != "Windows":
		return false
	if cmdline_has_no_update():
		return false
	var data := info
	if data.is_empty():
		data = load_version_file("res://version.json")
	return not is_dev_build(data)


func attach_login(login: Control) -> void:
	_login = login
	_local = load_version_file("res://version.json")
	_exe_path = OS.get_executable_path()
	_exe_dir = _exe_path.get_base_dir()
	_new_path = _exe_dir.path_join(NEW_NAME)
	_cmd_path = _exe_dir.path_join(CMD_NAME)
	if OS.has_feature("standalone") and OS.get_name() == "Windows":
		_cleanup_leftovers()
	if can_self_update(_local):
		_start_check()


func _process(_delta: float) -> void:
	if not _downloading or _http == null:
		return
	var got := _http.get_downloaded_bytes()
	var total := _http.get_body_size()
	if total <= 0:
		total = int(_remote.get("windowsSize", 0))
	_set_progress(got, total)


func _cleanup_leftovers() -> void:
	_remove_if_present(_new_path)
	_remove_if_present(_cmd_path)


func _remove_if_present(path: String) -> void:
	if path == "" or not FileAccess.file_exists(path):
		return
	DirAccess.remove_absolute(path)


func _start_check() -> void:
	_http = HTTPRequest.new()
	_http.timeout = CHECK_TIMEOUT_SEC
	_http.max_redirects = 8
	_http.use_threads = true
	add_child(_http)
	_http.request_completed.connect(_on_check_completed)
	var err := _http.request(VERSION_URL, PackedStringArray(["User-Agent: GrimhavenUpdater", "Accept: application/json"]))
	if err != OK:
		_forget_http()


func _on_check_completed(result: int, response_code: int, _headers: PackedStringArray, body: PackedByteArray) -> void:
	_forget_http()
	if _skipped:
		return
	if result != HTTPRequest.RESULT_SUCCESS or response_code != 200:
		return
	var parsed = JSON.parse_string(body.get_string_from_utf8())
	if typeof(parsed) != TYPE_DICTIONARY:
		return
	_remote = parsed
	if not should_update(_local, _remote):
		return
	if str(_remote.get("windowsUrl", "")).strip_edges() == "":
		return
	_show_update_overlay()
	_start_download()


func _start_download() -> void:
	_busy = true
	_downloading = true
	_remove_if_present(_new_path)
	_http = HTTPRequest.new()
	_http.timeout = 0.0
	_http.max_redirects = 8
	_http.use_threads = true
	_http.download_file = _new_path
	add_child(_http)
	_http.request_completed.connect(_on_download_completed)
	var url := str(_remote.get("windowsUrl", "")).strip_edges()
	var err := _http.request(url, PackedStringArray(["User-Agent: GrimhavenUpdater", "Accept: application/octet-stream"]))
	if err != OK:
		_downloading = false
		_fail_update("The update could not start. You can keep playing this build.")


func _on_download_completed(result: int, response_code: int, _headers: PackedStringArray, _body: PackedByteArray) -> void:
	_downloading = false
	_forget_http()
	if _skipped:
		_remove_if_present(_new_path)
		return
	if result != HTTPRequest.RESULT_SUCCESS or response_code < 200 or response_code >= 300:
		_remove_if_present(_new_path)
		_fail_update("The update download failed. You can keep playing this build.")
		return
	var problem := _verify_download()
	if problem != "":
		_remove_if_present(_new_path)
		_fail_update(problem)
		return
	_apply_update()


func _verify_download() -> String:
	if not FileAccess.file_exists(_new_path):
		return "The update file was missing after download. You can keep playing this build."
	var file := FileAccess.open(_new_path, FileAccess.READ)
	if file == null:
		return "The update file could not be read. You can keep playing this build."
	var size := file.get_length()
	file.close()
	if size <= MIN_EXE_BYTES:
		return "The update file was too small. You can keep playing this build."
	var expected := str(_remote.get("windowsSha256", "")).strip_edges().to_lower()
	if expected != "":
		_set_status("Checking the download…")
		var actual := sha256_file(_new_path)
		if actual == "" or actual.to_lower() != expected:
			return "The update file did not match the published hash. You can keep playing this build."
	return ""


func _apply_update() -> void:
	_set_status("Restarting Grimhaven…")
	var script := build_update_script(_exe_path, OS.get_process_id())
	var file := FileAccess.open(_cmd_path, FileAccess.WRITE)
	if file == null:
		_remove_if_present(_new_path)
		_fail_update("The updater could not write its restart script. You can keep playing this build.")
		return
	file.store_string(script)
	file.close()
	var pid := OS.create_process("cmd.exe", PackedStringArray(["/c", _cmd_path]))
	if pid <= 0:
		_remove_if_present(_cmd_path)
		_remove_if_present(_new_path)
		_fail_update("The updater could not restart the game. You can keep playing this build.")
		return
	get_tree().quit()


func _show_update_overlay() -> void:
	if _login == null:
		return
	_overlay = Control.new()
	_overlay.name = "UpdateOverlay"
	_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	_overlay.mouse_filter = Control.MOUSE_FILTER_STOP
	_overlay.z_index = 80
	_login.add_child(_overlay)

	var dim := ColorRect.new()
	dim.color = Color(0.02, 0.015, 0.012, 0.72)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_STOP
	_overlay.add_child(dim)

	var card := PanelContainer.new()
	card.set_anchors_preset(Control.PRESET_CENTER)
	card.offset_left = -240
	card.offset_right = 240
	card.offset_top = -130
	card.offset_bottom = 130
	var box_style := StyleBoxFlat.new()
	box_style.bg_color = Color("#1a1410")
	box_style.border_color = Color("#c4a05a")
	box_style.set_border_width_all(2)
	box_style.content_margin_left = 22
	box_style.content_margin_right = 22
	box_style.content_margin_top = 18
	box_style.content_margin_bottom = 18
	card.add_theme_stylebox_override("panel", box_style)
	_overlay.add_child(card)

	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 10)
	card.add_child(col)

	_title = Label.new()
	_title.text = "Updating Grimhaven…"
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title.modulate = Color("#f2dba4")
	_apply_font(_title, 22)
	col.add_child(_title)

	_detail = Label.new()
	_detail.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_detail.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_detail.modulate = Color("#eadcc8")
	_apply_font(_detail, 14)
	var from_short := str(_local.get("short", local_commit(_local).substr(0, 7)))
	var to_short := str(_remote.get("short", str(_remote.get("commit", "")).substr(0, 7)))
	_detail.text = "%s  →  %s" % [from_short, to_short]
	col.add_child(_detail)

	_progress = ProgressBar.new()
	_progress.min_value = 0
	_progress.max_value = 100
	_progress.value = 0
	_progress.show_percentage = false
	_progress.custom_minimum_size = Vector2(0, 16)
	col.add_child(_progress)

	_progress_label = Label.new()
	_progress_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_progress_label.modulate = Color("#e4c48a")
	_apply_font(_progress_label, 13)
	_progress_label.text = "0.0 MB / 0.0 MB (0%)"
	col.add_child(_progress_label)

	_action_btn = Button.new()
	_action_btn.text = "Skip for now"
	_style_skip(_action_btn)
	_action_btn.pressed.connect(_on_skip)
	col.add_child(_action_btn)
	_set_progress(0, int(_remote.get("windowsSize", 0)))


func _fail_update(message: String) -> void:
	_busy = false
	if _overlay == null:
		return
	if _title:
		_title.text = "Update failed"
	if _detail:
		_detail.text = message
	if _progress:
		_progress.visible = false
	if _progress_label:
		_progress_label.visible = false
	if _action_btn:
		_action_btn.text = "Continue to Login"
		if _action_btn.pressed.is_connected(_on_skip):
			_action_btn.pressed.disconnect(_on_skip)
		if not _action_btn.pressed.is_connected(_dismiss_overlay):
			_action_btn.pressed.connect(_dismiss_overlay)


func _on_skip() -> void:
	_skipped = true
	_downloading = false
	if _http:
		_http.cancel_request()
	_forget_http()
	_remove_if_present(_new_path)
	_dismiss_overlay()


func _dismiss_overlay() -> void:
	_busy = false
	if _overlay:
		_overlay.queue_free()
		_overlay = null


func _set_progress(got: int, total: int) -> void:
	var got_mb := float(got) / (1024.0 * 1024.0)
	var total_mb := float(maxi(total, 0)) / (1024.0 * 1024.0)
	var pct := 0.0
	if total > 0:
		pct = clampf(100.0 * float(got) / float(total), 0.0, 100.0)
	if _progress:
		_progress.value = pct
	if _progress_label:
		if total > 0:
			_progress_label.text = "%.1f MB / %.1f MB (%d%%)" % [got_mb, total_mb, int(round(pct))]
		else:
			_progress_label.text = "%.1f MB" % got_mb


func _set_status(text: String) -> void:
	if _progress_label:
		_progress_label.text = text


func _forget_http() -> void:
	if _http == null:
		return
	if is_instance_valid(_http):
		_http.queue_free()
	_http = null


func _style_skip(button: Button) -> void:
	var box := StyleBoxFlat.new()
	box.bg_color = Color("#241e1a")
	box.border_color = Color("#c4a05a")
	box.set_border_width_all(1)
	box.content_margin_left = 12
	box.content_margin_right = 12
	box.content_margin_top = 8
	box.content_margin_bottom = 8
	button.add_theme_stylebox_override("normal", box)
	var hover := box.duplicate() as StyleBoxFlat
	hover.bg_color = Color("#3d2818")
	button.add_theme_stylebox_override("hover", hover)
	button.add_theme_stylebox_override("pressed", box)
	button.add_theme_color_override("font_color", Color("#f2dba4"))
	_apply_font(button, 14)


func _apply_font(control: Control, size: int) -> void:
	var loop := Engine.get_main_loop()
	if loop is SceneTree:
		var data := (loop as SceneTree).root.get_node_or_null("GameData")
		if data != null and data.has_method("apply_font"):
			data.apply_font(control, size)
			return
	control.add_theme_font_size_override("font_size", size)
