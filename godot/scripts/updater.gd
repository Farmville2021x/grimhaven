class_name GrimUpdater
extends Node

# Windows self-update from the rolling GitHub Release tagged "latest".
# Login stays usable if GitHub is down, the player skips, or a download fails.

const VERSION_URL := "https://github.com/Farmville2021x/grimhaven/releases/download/latest/version.json"
const RELEASE_API_URL := "https://api.github.com/repos/Farmville2021x/grimhaven/releases/tags/latest"
const CHECK_TIMEOUT_SEC := 20.0
const MAX_REDIRECT_HOPS := 6
const MIN_EXE_BYTES := 10 * 1024 * 1024
const HASH_CHUNK := 65536
const NEW_NAME := "Grimhaven.exe.new"
const CMD_NAME := "_grimhaven_update.cmd"
const USER_AGENT_HEADER := "User-Agent: GrimhavenUpdater"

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
var _checking := false
var _used_api_fallback := false
var _retried_stale_redirect := false
var _hop := 0
var _phase := ""
var _origin_url := ""
var _current_url := ""
var _req_id := 0
var _resolved_download_url := ""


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


static func remote_short(info: Dictionary) -> String:
	var short := str(info.get("short", "")).strip_edges()
	if short == "" or short == "dev":
		short = str(info.get("commit", "")).strip_edges().substr(0, 7)
	return short


static func status_checking() -> String:
	return "Checking for updates…"


static func status_up_to_date() -> String:
	return "Up to date"


static func status_available(short: String) -> String:
	return "Update available (%s)" % short


static func status_failed(reason: String) -> String:
	var short := reason.strip_edges()
	if short == "":
		short = "unknown error"
	return "Update check failed (%s)" % short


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


static func cmd_launch_args(cmd_path: String) -> PackedStringArray:
	return PackedStringArray(["/c", windows_path(cmd_path)])


static func header_value(headers: PackedStringArray, name: String) -> String:
	var prefix := name.strip_edges().to_lower() + ":"
	for header in headers:
		var line := str(header)
		if line.to_lower().begins_with(prefix):
			return line.substr(line.find(":") + 1).strip_edges()
	return ""


static func is_redirect_code(code: int) -> bool:
	return code == 301 or code == 302 or code == 303 or code == 307 or code == 308


static func resolve_redirect_url(current_url: String, location: String) -> String:
	var target := location.strip_edges()
	if target == "":
		return ""
	if target.begins_with("http://") or target.begins_with("https://"):
		return target
	if target.begins_with("//"):
		var scheme := "https:"
		if current_url.begins_with("http://"):
			scheme = "http:"
		return scheme + target
	var origin := current_url
	var scheme_split := origin.find("://")
	if scheme_split < 0:
		return target
	var path_split := origin.find("/", scheme_split + 3)
	var root := origin if path_split < 0 else origin.substr(0, path_split)
	if target.begins_with("/"):
		return root + target
	var base := origin
	var last_slash := base.rfind("/")
	if last_slash > scheme_split + 2:
		base = base.substr(0, last_slash + 1)
	else:
		base = root + "/"
	return base + target


static func is_github_api_url(url: String) -> bool:
	return url.begins_with("https://api.github.com/")


static func is_github_release_url(url: String) -> bool:
	return url.begins_with("https://github.com/") and url.contains("/releases/")


static func request_headers_for_url(url: String, kind: String) -> PackedStringArray:
	# GitHub release pages want a UA. The signed Azure hop should not inherit
	# Accept / custom headers, which can make the CDN reject the download.
	if is_github_api_url(url):
		return PackedStringArray([USER_AGENT_HEADER, "Accept: application/vnd.github+json"])
	if is_github_release_url(url):
		if kind == "download":
			return PackedStringArray([USER_AGENT_HEADER, "Accept: application/octet-stream"])
		return PackedStringArray([USER_AGENT_HEADER, "Accept: application/json"])
	return PackedStringArray([USER_AGENT_HEADER])


static func version_url_from_release(release: Dictionary) -> String:
	var assets = release.get("assets", [])
	if typeof(assets) != TYPE_ARRAY:
		return ""
	for asset in assets:
		if typeof(asset) != TYPE_DICTIONARY:
			continue
		if str(asset.get("name", "")) == "version.json":
			return str(asset.get("browser_download_url", "")).strip_edges()
	return ""


static func windows_url_from_release(release: Dictionary) -> String:
	var assets = release.get("assets", [])
	if typeof(assets) != TYPE_ARRAY:
		return ""
	for asset in assets:
		if typeof(asset) != TYPE_DICTIONARY:
			continue
		if str(asset.get("name", "")) == "Grimhaven.exe":
			return str(asset.get("browser_download_url", "")).strip_edges()
	return ""


static func result_reason(result: int, response_code: int) -> String:
	match result:
		HTTPRequest.RESULT_TIMEOUT:
			return "timeout"
		HTTPRequest.RESULT_CANT_CONNECT:
			return "could not connect"
		HTTPRequest.RESULT_CANT_RESOLVE:
			return "DNS failed"
		HTTPRequest.RESULT_CONNECTION_ERROR:
			return "connection error"
		HTTPRequest.RESULT_TLS_HANDSHAKE_ERROR:
			return "TLS failed"
		HTTPRequest.RESULT_NO_RESPONSE:
			return "no response"
		HTTPRequest.RESULT_REDIRECT_LIMIT_REACHED:
			if response_code > 0:
				return "redirect %s" % response_code
			return "redirect"
		HTTPRequest.RESULT_REQUEST_FAILED:
			return "request failed"
		HTTPRequest.RESULT_DOWNLOAD_FILE_CANT_OPEN:
			return "could not write file"
		HTTPRequest.RESULT_DOWNLOAD_FILE_WRITE_ERROR:
			return "disk write failed"
		_:
			if result != HTTPRequest.RESULT_SUCCESS:
				return "network error %s" % result
			if response_code > 0:
				return "HTTP %s" % response_code
			return "empty response"


static func build_update_script(exe_path: String, pid: int) -> String:
	var normalized := exe_path.replace("\\", "/")
	var exe := windows_path(normalized)
	var exe_dir := windows_path(normalized.get_base_dir())
	var newest := windows_path(normalized.get_base_dir().path_join(NEW_NAME))
	var lines := PackedStringArray([
		"@echo off",
		"setlocal EnableExtensions",
		"set \"PID=%s\"" % pid,
		"set \"EXE=%s\"" % exe,
		"set \"EXEDIR=%s\"" % exe_dir,
		"set \"NEW=%s\"" % newest,
		"set /a TRIES=0",
		":waitpid",
		"tasklist /FI \"PID eq %PID%\" 2>nul | find \"%PID%\" >nul",
		"if errorlevel 1 goto settle",
		"set /a TRIES+=1",
		"if %TRIES% GEQ 30 goto settle",
		"ping -n 2 127.0.0.1 >nul",
		"goto waitpid",
		":settle",
		"ping -n 3 127.0.0.1 >nul",
		"set /a MOVES=0",
		":retry",
		"move /Y \"%NEW%\" \"%EXE%\"",
		"if not errorlevel 1 goto launch",
		"set /a MOVES+=1",
		"if %MOVES% GEQ 30 goto launch",
		"ping -n 2 127.0.0.1 >nul",
		"goto retry",
		":launch",
		"start \"\" /D \"%EXEDIR%\" \"%EXE%\"",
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


static func sibling_pack_exists() -> bool:
	var exe := OS.get_executable_path()
	if exe.strip_edges() == "":
		return false
	return FileAccess.file_exists(exe.get_basename() + ".pck")


static func remote_uses_split_pack(remote: Dictionary) -> bool:
	return str(remote.get("pckUrl", "")).strip_edges() != ""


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
	_log("local %s standalone=%s os=%s" % [build_caption(_local), OS.has_feature("standalone"), OS.get_name()])
	if OS.has_feature("standalone") and OS.get_name() == "Windows":
		_cleanup_leftovers()
	if can_self_update(_local) and not sibling_pack_exists():
		_start_check()
	else:
		_log("skipping update check")


func retry_check() -> void:
	if _busy or _checking or _downloading:
		_log("retry ignored; updater is busy")
		return
	if not can_self_update(_local):
		_log("retry ignored; this build cannot self-update")
		return
	_log("retrying update check")
	_skipped = false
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
	_checking = true
	_used_api_fallback = false
	_retried_stale_redirect = false
	_remote = {}
	_set_login_status(status_checking(), false)
	_log("checking %s" % VERSION_URL)
	_begin_hops("check", VERSION_URL)


func _begin_hops(phase: String, url: String) -> void:
	_phase = phase
	_origin_url = url
	_current_url = url
	_hop = 0
	if phase == "download_resolve" and not is_github_release_url(url):
		_begin_file_download(url)
		return
	_issue_request(url, request_headers_for_url(url, "download" if phase == "download_resolve" else "check"), "")


func _issue_request(url: String, headers: PackedStringArray, download_path: String) -> void:
	_forget_http()
	_req_id += 1
	var req_id := _req_id
	_http = HTTPRequest.new()
	_http.timeout = 0.0 if download_path != "" else CHECK_TIMEOUT_SEC
	_http.max_redirects = 0
	_http.use_threads = download_path != ""
	if download_path != "":
		_http.download_file = download_path
	add_child(_http)
	_http.request_completed.connect(_on_http_completed.bind(req_id))
	_log("GET %s hop=%s phase=%s redirects=0 download_file=%s" % [url, _hop, _phase, download_path])
	var err := _http.request(url, headers)
	if err != OK:
		_log("request() failed immediately: %s" % err)
		_forget_http()
		_on_request_setup_failed()


func _on_request_setup_failed() -> void:
	if _phase == "download" or _phase == "download_resolve":
		_downloading = false
		_fail_update("The update could not start. You can keep playing this build.")
		return
	_fail_check("could not start request")


func _on_http_completed(result: int, response_code: int, headers: PackedStringArray, body: PackedByteArray, req_id: int) -> void:
	if req_id != _req_id:
		_log("ignoring stale HTTP callback %s" % req_id)
		return
	_forget_http()
	if _skipped:
		return
	_log("completed phase=%s result=%s code=%s body=%s hop=%s" % [_phase, result, response_code, body.size(), _hop])
	if _phase == "download":
		_on_download_completed(result, response_code, headers, body)
		return
	if is_redirect_code(response_code) or result == HTTPRequest.RESULT_REDIRECT_LIMIT_REACHED:
		_follow_redirect(response_code, headers)
		return
	if result != HTTPRequest.RESULT_SUCCESS or response_code != 200:
		_on_hop_failed(result, response_code)
		return
	if _phase == "download_resolve":
		# GitHub usually 302s. If this hop is already the file, stream it again
		# to disk instead of keeping a 175 MB buffer from the resolve GET.
		_resolved_download_url = _current_url
		_log("download URL resolved to %s" % _resolved_download_url)
		_begin_file_download(_resolved_download_url)
		return
	if _phase == "api":
		_on_api_body(body)
		return
	_on_version_body(body)


func _follow_redirect(response_code: int, headers: PackedStringArray) -> void:
	var location := header_value(headers, "Location")
	var next_url := resolve_redirect_url(_current_url, location)
	_log("redirect %s -> %s" % [response_code, next_url])
	if next_url == "":
		_on_hop_failed(HTTPRequest.RESULT_REDIRECT_LIMIT_REACHED, response_code)
		return
	_hop += 1
	if _hop > MAX_REDIRECT_HOPS:
		_on_hop_failed(HTTPRequest.RESULT_REDIRECT_LIMIT_REACHED, response_code)
		return
	_current_url = next_url
	if _phase == "download_resolve" and not is_github_release_url(next_url):
		_resolved_download_url = next_url
		_log("streaming final download URL to disk")
		_begin_file_download(next_url)
		return
	var kind := "download" if _phase == "download_resolve" else "check"
	_issue_request(next_url, request_headers_for_url(next_url, kind), "")


func _on_hop_failed(result: int, response_code: int) -> void:
	var reason := result_reason(result, response_code)
	_log("hop failed: %s" % reason)
	if (response_code == 618 or response_code == 403) and not _retried_stale_redirect and _origin_url != "":
		_retried_stale_redirect = true
		_log("retrying original URL after stale GitHub redirect")
		_begin_hops(_phase, _origin_url)
		return
	if _phase == "download_resolve" or _phase == "download":
		_downloading = false
		_remove_if_present(_new_path)
		_fail_update("The update download failed. You can keep playing this build.")
		return
	if _phase == "check" and not _used_api_fallback:
		_start_api_fallback(reason)
		return
	_fail_check(reason)


func _start_api_fallback(reason: String) -> void:
	_used_api_fallback = true
	_retried_stale_redirect = false
	_log("version.json check failed (%s); trying GitHub API" % reason)
	_begin_hops("api", RELEASE_API_URL)


func _on_api_body(body: PackedByteArray) -> void:
	var parsed = JSON.parse_string(body.get_string_from_utf8())
	if typeof(parsed) != TYPE_DICTIONARY:
		_fail_check("GitHub API parse")
		return
	var version_url := version_url_from_release(parsed)
	if version_url == "":
		_fail_check("GitHub API missing version.json")
		return
	_log("API listed version.json at %s" % version_url)
	var exe_url := windows_url_from_release(parsed)
	if exe_url != "":
		_log("API listed Grimhaven.exe at %s" % exe_url)
	_retried_stale_redirect = false
	_begin_hops("check", version_url)


func _on_version_body(body: PackedByteArray) -> void:
	var parsed = JSON.parse_string(body.get_string_from_utf8())
	if typeof(parsed) != TYPE_DICTIONARY:
		if not _used_api_fallback:
			_start_api_fallback("parse")
			return
		_fail_check("parse")
		return
	_remote = parsed
	_log("remote commit=%s short=%s url=%s sha=%s" % [
		_remote.get("commit", ""),
		_remote.get("short", ""),
		_remote.get("windowsUrl", ""),
		_remote.get("windowsSha256", ""),
	])
	if not should_update(_local, _remote):
		_checking = false
		_set_login_status(status_up_to_date(), false)
		_log("already up to date")
		return
	if remote_uses_split_pack(_remote):
		_checking = false
		_set_login_status("Use GrimhavenLauncher to update", false)
		_log("split pack release; launcher owns updates")
		return
	if str(_remote.get("windowsUrl", "")).strip_edges() == "":
		_fail_check("missing windowsUrl")
		return
	_checking = false
	_set_login_status(status_available(remote_short(_remote)), false)
	_show_update_overlay()
	_start_download()


func _fail_check(reason: String) -> void:
	_checking = false
	_log("update check failed: %s" % reason)
	_set_login_status(status_failed(reason), true)


func _start_download() -> void:
	_busy = true
	_downloading = true
	_retried_stale_redirect = false
	_resolved_download_url = ""
	_remove_if_present(_new_path)
	var url := str(_remote.get("windowsUrl", "")).strip_edges()
	_log("resolving download redirects for %s" % url)
	_begin_hops("download_resolve", url)


func _begin_file_download(url: String) -> void:
	_phase = "download"
	_current_url = url
	_remove_if_present(_new_path)
	_issue_request(url, PackedStringArray([USER_AGENT_HEADER]), _new_path)


func _on_download_completed(result: int, response_code: int, _headers: PackedStringArray, _body: PackedByteArray) -> void:
	_downloading = false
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
	_log("downloaded %s bytes to %s" % [size, _new_path])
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
	var launch_path := windows_path(_cmd_path)
	_log("launching updater script %s" % launch_path)
	var pid := OS.create_process("cmd.exe", cmd_launch_args(_cmd_path))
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
	var to_short := remote_short(_remote)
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
	_checking = false
	_log(message)
	if _overlay == null:
		_set_login_status(status_failed("download"), true)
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
	_checking = false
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


func _set_login_status(text: String, can_retry: bool) -> void:
	if _login != null and _login.has_method("set_updater_status"):
		_login.set_updater_status(text, can_retry)


func _forget_http() -> void:
	if _http == null:
		return
	if is_instance_valid(_http):
		_http.queue_free()
	_http = null


func _log(message: String) -> void:
	print("[Updater] %s" % message)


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
