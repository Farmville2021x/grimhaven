extends Node

# Opens the passive tree at 1920x1080 and writes Fit All plus a zoomed tooltip shot.


func _ready() -> void:
	var shot_w := 1920
	var shot_h := 1080
	DisplayServer.window_set_size(Vector2i(shot_w, shot_h))
	await get_tree().process_frame
	await get_tree().process_frame
	var view := get_viewport().get_visible_rect().size
	var panel := GrimTreePanel.new()
	add_child(panel)
	if typeof(GameData.passives) == TYPE_DICTIONARY:
		panel.load_tree(GameData.passives)
	var you := {
		"classId": "knight",
		"passives": ["start_knight", "path_5", "path_14"],
		"points": 8,
		"spent": 2,
		"level": 9,
		"bonusPoints": 0,
		"nearBram": true,
	}
	panel.fit_to_view(view)
	panel.show_panel(you)
	panel.fit_all()
	await get_tree().process_frame
	await get_tree().process_frame
	await get_tree().create_timer(0.25).timeout
	var fit_path := OS.get_environment("GRIM_TREE_FIT")
	if fit_path == "":
		fit_path = "/opt/cursor/artifacts/godot-passive-tree-fit-all.png"
	get_viewport().get_texture().get_image().save_png(fit_path)
	print("GRIMHAVEN_TREE_FIT ", fit_path)

	panel.center_class()
	panel.zoom_by(1.15, panel.size * 0.5)
	panel.hover_node("path_15")
	await get_tree().process_frame
	await get_tree().process_frame
	await get_tree().create_timer(0.25).timeout
	var zoom_path := OS.get_environment("GRIM_TREE_ZOOM")
	if zoom_path == "":
		zoom_path = "/opt/cursor/artifacts/godot-passive-tree-zoom-tooltip.png"
	get_viewport().get_texture().get_image().save_png(zoom_path)
	print("GRIMHAVEN_TREE_ZOOM ", zoom_path)
	get_tree().quit()
