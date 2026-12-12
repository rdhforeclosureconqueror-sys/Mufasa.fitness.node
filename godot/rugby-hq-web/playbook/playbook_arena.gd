extends Node3D

const PLAYER_SCENE = preload("res://scenes/characters/rashad_player.tscn")
const TRAINING_JOYSTICK = preload("res://addons/virtual_joystick_cf/virtual_joystick_cf.tscn")
# Free Play defaults to manual possession control; automated simulation is opt-in.
var live_control_enabled := true
var premium_control_mode: OptionButton
var live_controlled_player: RugbyPlayer
var live_joystick: Control
var live_pass_button: Button
var live_kick_button: Button
var live_kick_active := false
var live_kick_elapsed := 0.0
var live_kick_release_z := 0.0
var live_kick_velocity := Vector3.ZERO
var live_pass_touch_index := -1
var live_pass_receiver: RugbyPlayer
var live_pass_origin := Vector3.ZERO
var live_pass_velocity := Vector3.ZERO
var live_pass_duration := 0.0
var live_pass_elapsed := 0.0
var live_support_elapsed := 0.0
var live_switch_stage := 0
var live_reload_targets: Dictionary = {}
var live_reload_pass_anchor := Vector3.ZERO
var live_switch_cut_elapsed := 0.0

const MobileCardLayer = preload("res://scripts/ui/mobile_card_layer.gd")
var _mobile_cards: MobileCardLayer
var _mobile_phase_selector: OptionButton
var _mobile_decision_button: Button
var _mobile_review_button: Button
var _mobile_watch_button: Button
var _mobile_reaction_actions: HBoxContainer
var _reaction_play_button: Button
var _default_scale_size: Vector2i
var _default_scale_aspect: Window.ContentScaleAspect
var guided_mode := false
var guided_question: Label
var guided_mode_button: Button
var free_phase_selector: OptionButton
var free_state: Dictionary = {}
var guided_index := 0
var guided_next: Button
var guided_preview_button: Button
var guided_pick_button: Button
const GUIDED_LESSONS := [
	{"id": "scrum-breakout", "version": 1, "coaching_profile": "commit_and_pass", "phase": 4, "look": 0, "question": "2v1 | Scrum breakout: Your centre breaks the line from quick scrum ball. You and your support face one covering defender. Read the space and choose your next move.", "review": "Draw the defender, pass into space and reconnect in support. Make your extra attacker count."},
	{"id": "kick-return", "version": 1, "coaching_profile": "carry_or_pass", "phase": 4, "look": 3, "question": "2v1 | Kick return: You beat the first chaser and reconnect with a teammate. One defender remains. How will you create or exploit space?", "review": "If the defender protects the passing lane, threaten the space in front of you. Pass when they commit to you."},
	{"id": "midfield-attack", "version": 1, "coaching_profile": "create_space", "phase": 3, "look": 2, "question": "2v2 | Midfield attack: Quick ball reaches you and your centre partner against two defenders. How will you manipulate their coverage?", "review": "With equal numbers, create the opening. Change your running line, stay connected and attack the space the defense leaves."},
	{"id": "turnover-attack", "version": 1, "coaching_profile": "use_overload", "phase": 5, "look": 0, "question": "3v2 | Turnover attack: Your team wins possession and three attackers face two defenders. How will you use the extra attacker?", "review": "Use the extra attacker. Commit defenders, move the ball into space and keep supporting the next carrier."},
	{"id": "broken-field-attack", "version": 1, "coaching_profile": "closing_pressure", "phase": 5, "look": 1, "question": "3v2 | Broken-field attack: A teammate breaks the line and releases you with two support runners. Two defenders remain. Read their movement and choose your response.", "review": "When pressure closes quickly, trust your support. Move the ball before the defense shuts down your options."}
]

var iq_attempt: Dictionary = {}

var attackers: Array[Node3D] = []
var defenders: Array[Node3D] = []
var ribbons: Node3D
var camera: Camera3D
var status: Label
var camera_mode := 3
var reaction_camera_focus := Vector3.ZERO
var reaction_camera_distance := 0.0
var phase := 0
var playing := false
var progress := 0.0

var start_positions: Array[Vector3] = []
var end_positions: Array[Vector3] = []

func _ready() -> void:
	_build_environment()
	_build_pitch()
	_build_teams()

	ribbons = Node3D.new()
	ribbons.name = "RunningRibbons"
	add_child(ribbons)

	camera = Camera3D.new()
	add_child(camera)
	camera.current = true
	_position_camera()

	_build_hud()
	var return_phase := int(get_tree().get_meta("interactive_free_play_return", THREE_V_TWO_PHASE))
	if get_tree().has_meta("interactive_free_play_return"):
		get_tree().remove_meta("interactive_free_play_return")
	return_phase = clampi(return_phase, 0, 5)
	free_phase_selector.select(return_phase)
	_load_phase(return_phase)
	if get_tree().has_meta("interactive_free_play_selection"):
		var selection: Dictionary = get_tree().get_meta("interactive_free_play_selection")
		get_tree().remove_meta("interactive_free_play_selection")
		interactive_play_id = str(selection.get("play_id", ""))
		if not _interactive_formation_allowed(return_phase):
			interactive_play_id = ""
		for i in range(premium_play.item_count):
			if str(premium_play.get_item_metadata(i)) == interactive_play_id:
				premium_play.select(i)
				break
		var restored_picture := str(selection.get("defense_picture", "hold"))
		if restored_picture in INTERACTIVE_PICTURES:
			interactive_defense_picture = restored_picture
			interactive_defense_auto = false
		var restored_look := int(selection.get("defense_look", -1))
		if restored_look >= 0 and restored_look < DEFENSE_LABELS.size():
			defense_look = restored_look
		_refresh_premium_card()
	_sync_execution_hud()
	_verify_avatars()
	_position_camera()
	if OS.has_feature("web") and "--guided-iq" in OS.get_cmdline_user_args() and not get_tree().has_meta("guided_iq_launched"):
		get_tree().set_meta("guided_iq_launched", true)
		_toggle_guided_mode()

	print("[PLAYBOOK] Arena initialized")
	print("[PLAYBOOK] Attackers: ", attackers.size())
	print("[PLAYBOOK] Defenders: ", defenders.size())


func _exit_tree() -> void:
	if not is_instance_valid(_mobile_cards):
		return
	var window := get_tree().root
	if is_instance_valid(window):
		window.content_scale_size = _default_scale_size
		window.content_scale_aspect = _default_scale_aspect


func _resize_mobile_playbook() -> void:
	# The window may still deliver a deferred resize while switching back to Training.
	if not is_inside_tree() or not camera.is_inside_tree():
		return
	var window := get_window()
	var portrait := window.size.x < window.size.y
	if OS.has_feature("web"):
		# The shell keeps Training at 16:9, so its canvas can initially be landscape on a portrait phone.
		portrait = bool(JavaScriptBridge.eval("window.matchMedia('(orientation: portrait)').matches", true))
	# Keep touch targets legible on the taller portrait field.
	window.content_scale_size = Vector2i(640, 360) if portrait else _default_scale_size
	window.content_scale_aspect = Window.CONTENT_SCALE_ASPECT_EXPAND if portrait else _default_scale_aspect
	_position_camera()
	tactical_top_panel.size.x = clampf(get_viewport().get_visible_rect().size.x - 40.0, 0.0, 1080.0)


func _build_environment() -> void:
	var world := WorldEnvironment.new()
	var environment := Environment.new()

	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("#92b8cf")
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color.WHITE
	environment.ambient_light_energy = 0.8

	world.environment = environment
	add_child(world)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-55, -25, 0)
	sun.light_energy = 1.3
	sun.shadow_enabled = true
	add_child(sun)


func _material(color: Color) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return material


func _box(size: Vector3, position_value: Vector3, color: Color) -> void:
	var instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()

	mesh.size = size
	instance.mesh = mesh
	instance.material_override = _material(color)

	add_child(instance)
	instance.position = position_value


func _build_pitch() -> void:
	_box(Vector3(70, 0.15, 110), Vector3(0, -0.1, 0), Color("#24653e"))
	var floor_body := StaticBody3D.new()
	var floor_shape := CollisionShape3D.new()
	var floor_box := BoxShape3D.new()
	floor_box.size = Vector3(70, 0.15, 110)
	floor_shape.shape = floor_box
	floor_body.add_child(floor_shape)
	add_child(floor_body)
	floor_body.position.y = -0.1

	for i in range(10):
		if i % 2 == 0:
			_box(
				Vector3(68, 0.015, 10),
				Vector3(0, -0.015, -45 + i * 10),
				Color("#2c7447")
			)

	for z in [-50, -40, -22, 0, 22, 40, 50]:
		_box(
			Vector3(68, 0.025, 0.15),
			Vector3(0, 0.015, z),
			Color.WHITE
		)

	for x in [-34, 34]:
		_box(
			Vector3(0.15, 0.025, 100),
			Vector3(x, 0.015, 0),
			Color.WHITE
		)

	for z in [-50, 50]:
		for x in [-2.8, 2.8]:
			_box(
				Vector3(0.18, 10, 0.18),
				Vector3(x, 5, z),
				Color.WHITE
			)

		_box(
			Vector3(5.6, 0.18, 0.18),
			Vector3(0, 3, z),
			Color.WHITE
		)


func _spawn_player(number: int, attacking: bool) -> Node3D:
	var player := PLAYER_SCENE.instantiate() as RugbyPlayer

	player.role = RugbyPlayer.Role.SUPPORT if attacking else RugbyPlayer.Role.DEFENDER

	add_child(player)

	player.control_enabled = false
	player.set_physics_process(false)
	player.set_process_input(false)
	player.collision_layer = 0
	player.collision_mask = 0

	var tag := player.get_node_or_null("NameTag") as Label3D

	if tag:
		tag.text = str(number)
		tag.font_size = 52
		tag.outline_size = 9
		tag.modulate = Color("#ffe08a") if attacking else Color("#ff7777")
		tag.no_depth_test = true
		tag.billboard = BaseMaterial3D.BILLBOARD_ENABLED

	var marker := MeshInstance3D.new()
	var disc := CylinderMesh.new()

	disc.top_radius = 0.56
	disc.bottom_radius = 0.56
	disc.height = 0.035

	marker.mesh = disc
	marker.material_override = _material(
		Color("#f5cc62") if attacking else Color("#e34b4b")
	)

	player.add_child(marker)
	marker.position.y = 0.035

	player._face_visual_direction(
		Vector3.FORWARD if attacking else Vector3.BACK,
		1.0
	)

	return player


func _build_teams() -> void:
	for i in range(15):
		attackers.append(_spawn_player(i + 1, true))
		defenders.append(_spawn_player(i + 1, false))


func _reaction_frame_points() -> PackedVector3Array:
	var points := PackedVector3Array()
	for player in attackers + defenders:
		if player.visible:
			points.append(player.global_position + Vector3.UP)
	if reaction_ball.visible:
		points.append(reaction_ball.global_position)
	return points


func _frame_reaction_camera(delta: float = 0.0) -> void:
	if not camera.is_inside_tree():
		return
	var points := _reaction_frame_points()
	if points.is_empty():
		return
	var bounds := AABB(points[0], Vector3.ZERO)
	for point in points:
		bounds = bounds.expand(point)
	var blend := 1.0 if delta <= 0.0 else 1.0 - exp(-delta * 6.0)
	reaction_camera_focus = reaction_camera_focus.lerp(bounds.get_center(), blend)
	var direction := [Vector3(0, 8, 17.5), Vector3(22, 11, 2.5), Vector3(-17, 17, 15.5), Vector3(0, 27, 13.5)][camera_mode] as Vector3
	var back := direction.normalized()
	var right := Vector3.UP.cross(back).normalized()
	var up := back.cross(right)
	var target_fov := 48.0 if camera_mode == 3 else 55.0
	var viewport_size := get_viewport().get_visible_rect().size
	var aspect := maxf(0.2, viewport_size.x / maxf(1.0, viewport_size.y))
	var vertical := tan(deg_to_rad(target_fov * 0.5))
	var horizontal := vertical * aspect
	var fit := 9.0
	for point in points:
		var offset := point - reaction_camera_focus
		var horizontal_fit := (absf(offset.dot(right)) + 1.35) / (horizontal * 0.84)
		var vertical_fit := (absf(offset.dot(up)) + 1.45) / (vertical * 0.84)
		fit = maxf(fit, offset.dot(back) + maxf(horizontal_fit, vertical_fit))
	reaction_camera_distance = maxf(fit, lerpf(reaction_camera_distance, fit, blend))
	camera.keep_aspect = Camera3D.KEEP_HEIGHT
	camera.fov = target_fov
	camera.position = reaction_camera_focus + back * reaction_camera_distance
	camera.look_at(reaction_camera_focus)


func _position_camera() -> void:
	camera.near = 0.05
	camera.far = 250.0
	if _is_reaction_phase():
		_frame_reaction_camera()
		return
	var viewport_size := get_viewport().get_visible_rect().size
	camera.keep_aspect = Camera3D.KEEP_WIDTH if viewport_size.x < viewport_size.y else Camera3D.KEEP_HEIGHT
	camera.fov = 50.0
	camera.near = 0.05
	camera.far = 250.0

	var focus := attackers[9].global_position

	if camera_mode == 0:
		camera.position = focus + Vector3(4, 3, 7)
		camera.look_at(focus + Vector3(0, 1.0, 0))

	elif camera_mode == 1:
		camera.position = Vector3(30, 12, 10)
		camera.look_at(Vector3(0, 1, 10))
		camera.fov = 65.0

	elif camera_mode == 2:
		camera.position = Vector3(0, 12, 38)
		camera.look_at(Vector3(0, 1, 5))
		camera.fov = 70.0

	else:
		camera.position = Vector3(3, 28, 10)
		camera.look_at(Vector3(3, 0, 4))
		camera.fov = 65.0

	print("[PLAYBOOK CAMERA] Mode: ", camera_mode)


func _tactical_style(fill: Color, edge: Color) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = fill
	style.border_color = edge
	style.set_border_width_all(1)
	style.set_corner_radius_all(9)
	style.content_margin_left = 12
	style.content_margin_right = 12
	style.content_margin_top = 8
	style.content_margin_bottom = 8
	return style

func _button(parent: Control, title_value: String, action: Callable) -> Button:
	var button := Button.new()

	button.text = title_value
	button.custom_minimum_size = Vector2(115, 42)
	button.focus_mode = Control.FOCUS_NONE
	button.add_theme_stylebox_override("normal", _tactical_style(Color("#102b23ed"), Color("#477b65")))
	button.add_theme_stylebox_override("hover", _tactical_style(Color("#245d43"), Color("#d8c28b")))
	button.add_theme_stylebox_override("pressed", _tactical_style(Color("#31694e"), Color("#d8c28b")))
	button.add_theme_color_override("font_color", Color("#e4f3e9"))
	button.pressed.connect(action)

	parent.add_child(button)
	return button


var tactical_top_panel: VBoxContainer

var premium_pitch: Control
var premium_route_clock := 0.0
var premium_routes: Array[PackedVector3Array] = []
var premium_selectors: Array[OptionButton] = []
var premium_card: PanelContainer
var premium_scroll: ScrollContainer
var premium_columns: BoxContainer
var premium_question: Label
var premium_progress: ProgressBar
var premium_counter: Label
var premium_formation: OptionButton
var premium_play: OptionButton
var interactive_play_id: String = ""
var interactive_formats: Dictionary = {}
var premium_second_labels: Array[Label] = []
var premium_plan: Label
var premium_mode_button: Button
var premium_choices: Array[Button] = []
var premium_report_button: Button
var premium_review: RichTextLabel
var premium_next: Button
var premium_execute_button: Button
var premium_countdown: Label
const INTERACTIVE_PICTURES := ["drift", "hold", "rush", "compressed", "wide", "dogleg"]
var interactive_defense_picture: String = "hold"
var interactive_defense_auto := true
var premium_defense: OptionButton
var premium_intensity: OptionButton
var premium_intensity_label: Label
var free_play_match_intensity := false
var premium_camera: OptionButton
var premium_routes_button: Button
var premium_field_controls: HFlowContainer
var premium_field_camera: OptionButton
var premium_field_open := false
var premium_pending := false
var premium_transition: Tween
var reaction_report_ready := false

const CAMERA_LABELS := ["Behind the attack", "Sideline", "Diagonal", "Adaptive tactical"]


func _premium_point(p: Vector3) -> Vector2:
	var scale := minf((premium_pitch.size.x - 48.0) / 24.0, (premium_pitch.size.y - 52.0) / 30.0)
	return Vector2(premium_pitch.size.x * 0.5, (premium_pitch.size.y + 38.0) * 0.5) + Vector2(p.x, p.z) * scale


func _premium_marker(p: Vector3, number: String, tint: Color) -> void:
	var point := _premium_point(p)
	premium_pitch.draw_circle(point, 17, Color(tint, 0.24))
	premium_pitch.draw_circle(point, 13, Color("#091b14"))
	premium_pitch.draw_arc(point, 13, 0, TAU, 30, tint, 2.0, true)
	var font := ThemeDB.fallback_font
	var width := font.get_string_size(number, HORIZONTAL_ALIGNMENT_LEFT, -1, 15).x
	premium_pitch.draw_string(font, point + Vector2(-width / 2.0, 5), number, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color.WHITE)


func _draw_premium_arrow(route: PackedVector3Array, tint: Color, offset: float) -> void:
	var points := PackedVector2Array()
	for position in route:
		points.append(_premium_point(position))
	premium_pitch.draw_polyline(points, Color(tint, 0.44), 2.5, true)
	var cycle := fposmod(premium_route_clock + offset, 2.5) / 2.5
	var index := cycle * (points.size() - 1)
	var segment := mini(int(index), points.size() - 2)
	var direction := (points[segment + 1] - points[segment]).normalized()
	var tip := points[segment].lerp(points[segment + 1], index - segment) + direction * 8.0
	var base := tip - direction * 11.0
	var wing := direction.orthogonal() * 5.0
	var light := 0.30 + 0.70 * (1.0 - smoothstep(0.42, 1.0, cycle))
	premium_pitch.draw_colored_polygon(PackedVector2Array([tip, base + wing, base - wing]), Color(tint, light))


var canonical_geometry_cache: Dictionary = {}

func _canonical_preview_frames() -> Array:
	if guided_mode or interactive_play_id.is_empty():
		return []
	if canonical_geometry_cache.is_empty():
		var catalog = JSON.parse_string(FileAccess.get_file_as_string("res://playbook/interactive_catalog.json"))
		if not catalog is Dictionary:
			return []
		canonical_geometry_cache = catalog.get("geometry", {})
	var format: String = {3: "2v2", 4: "2v1", 5: "3v2"}.get(phase, "")
	return canonical_geometry_cache.get(interactive_play_id, {}).get(format, {}).get(interactive_defense_picture, [])


func _canonical_preview_position(point: Dictionary) -> Vector3:
	return Vector3(float(point["y"]) - 7.0, 0.03, 12.0 - float(point["x"]))


func _draw_premium_pitch() -> void:
	var w := premium_pitch.size.x
	var h := premium_pitch.size.y
	for i in range(12):
		premium_pitch.draw_rect(Rect2(0, h * i / 12.0, w, h / 12.0 + 1), Color("#102b21").lerp(Color("#235b3b"), i / 11.0))
	for i in range(1, 7):
		premium_pitch.draw_line(Vector2(0, h * i / 7.0), Vector2(w, h * i / 7.0), Color("#557c65"), 1, true)
	premium_pitch.draw_string(ThemeDB.fallback_font, Vector2(12, 22), "TACTICAL VIEW  /  " + _reaction_title(), HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("#bed6c8"))
	if not _is_reaction_phase():
		return
	if ribbons.visible and not reaction_report_ready:
		for i in range(premium_routes.size()):
			_draw_premium_arrow(premium_routes[i], Color("#f5ce76") if i == 0 else Color("#79e3ba"), i * 0.45)
	var canonical_frames := _canonical_preview_frames()
	if not canonical_frames.is_empty():
		for side in ["attack", "defense"]:
			for point in canonical_frames[0][side]:
				_premium_marker(_canonical_preview_position(point), str(point["number"]), Color("#79e3ba") if side == "attack" else Color("#ff8f8f"))
		var carrier_point := _premium_point(_canonical_preview_position(canonical_frames[0]["attack"][0]))
		premium_pitch.draw_circle(carrier_point + Vector2(10, -8), 4, Color.WHITE)
		return
	for player in attackers:
		if player.visible:
			var marker_position := player.position
			if not reaction_report_ready and player != attackers[REACTION_CARRIER]:
				var support_index := EXTRA_SUPPORT if phase == THREE_V_TWO_PHASE and reaction_support_choice.selected == 1 else REACTION_SUPPORT
				var lane := [4.0, -4.0, 0.0][reaction_support_choice.selected] as float
				marker_position.x = lane if player == attackers[support_index] else -lane
			_premium_marker(marker_position, str(attackers.find(player) + 1), Color("#79e3ba"))
	for defender in _reaction_defenders():
		_premium_marker(defender.position, str(defenders.find(defender) + 1), Color("#ff8f8f"))
	var ball_point := _premium_point(reaction_ball.position)
	var ball_marker := ball_point + Vector2(10, -8)
	premium_pitch.draw_line(ball_point, ball_marker, Color.WHITE, 1.0, true)
	premium_pitch.draw_circle(ball_marker, 6, Color("#101c16"))
	premium_pitch.draw_circle(ball_marker, 4, Color.WHITE)


func _sample_premium_routes() -> void:
	premium_routes.clear()
	var canonical_frames := _canonical_preview_frames()
	if not canonical_frames.is_empty():
		for i in range(canonical_frames[0]["attack"].size()):
			var route := PackedVector3Array()
			for frame in canonical_frames:
				route.append(_canonical_preview_position(frame["attack"][i]))
			premium_routes.append(route)
		return
	# Snapshot the engine choices while sampling the pre-release geometry.
	var previous := Vector4(reaction_lane, reaction_draw, reaction_finish, pass_timing)
	var previous_line := support_line
	_apply_reaction_choices()
	var horizon := _pass_catch_time() if _switch_active() else minf(_pass_release_time(), 1.1)
	var carrier := PackedVector3Array()
	var support := PackedVector3Array()
	var spare := PackedVector3Array()
	for step in range(17):
		var time := horizon * step / 16.0
		var carrier_point := _reaction_carrier_at(time)
		carrier.append(carrier_point)
		support.append(_pass_support_at(time) if reaction_finish == 0 else _nonpass_support_at(time, carrier_point.x))
		if phase == THREE_V_TWO_PHASE:
			spare.append(_pass_lane_at(time, -reaction_lane, false) if reaction_finish == 0 else Vector3(-reaction_lane, 0.03, 11.5 - 2.75 * time))
	premium_routes.assign([carrier, support])
	if not spare.is_empty():
		premium_routes.append(spare)
	reaction_lane = previous.x
	reaction_draw = previous.y
	reaction_finish = int(previous.z)
	pass_timing = int(previous.w)
	support_line = previous_line


func _premium_label(parent: Control, value: String, font_size: int, tint: Color) -> Label:
	var label := Label.new()
	label.text = value
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	label.add_theme_font_size_override("font_size", font_size)
	label.add_theme_color_override("font_color", tint)
	parent.add_child(label)
	return label


func _premium_button(parent: Control, title_value: String, action: Callable) -> Button:
	var button := _button(parent, title_value, action)
	button.custom_minimum_size.y = 68
	button.add_theme_font_size_override("font_size", 23)
	button.focus_mode = Control.FOCUS_ALL
	return button


func _premium_option(parent: Control, control_name: String) -> OptionButton:
	var choice := OptionButton.new()
	choice.name = control_name
	choice.fit_to_longest_item = false
	choice.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	choice.custom_minimum_size = Vector2(280, 68)
	choice.add_theme_font_size_override("font_size", 23)
	choice.add_theme_stylebox_override("normal", _tactical_style(Color("#172f27"), Color("#456856")))
	parent.add_child(choice)
	return choice


func _premium_camera_control(parent: Control) -> OptionButton:
	var choice := _premium_option(parent, "CameraAngle")
	for label in CAMERA_LABELS:
		choice.add_item(label)
	choice.item_selected.connect(_select_premium_camera)
	return choice


func _build_premium_card(hud: CanvasLayer) -> void:
	premium_card = PanelContainer.new()
	hud.add_child(premium_card)
	premium_card.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	premium_card.offset_left = 12
	premium_card.offset_right = -12
	premium_card.offset_top = 12
	premium_card.offset_bottom = -12
	var style := _tactical_style(Color("#091b14"), Color("#557c65"))
	style.set_corner_radius_all(20)
	style.content_margin_left = 12
	style.content_margin_right = 12
	premium_card.add_theme_stylebox_override("panel", style)
	var layout := VBoxContainer.new()
	layout.add_theme_constant_override("separation", 8)
	premium_card.add_child(layout)
	premium_counter = _premium_label(layout, "", 23, Color("#e5c77d"))
	premium_formation = _premium_option(layout, "FreePlayFormation")
	for i in range(free_phase_selector.item_count):
		premium_formation.add_item(free_phase_selector.get_item_text(i))
	premium_formation.item_selected.connect(_select_premium_formation)
	premium_play = _premium_option(layout, "FreePlayOriginalPlay")
	premium_play.add_item("Choose original play")
	premium_play.set_item_metadata(0, "")
	var catalog = JSON.parse_string(FileAccess.get_file_as_string("res://playbook/interactive_catalog.json"))
	if catalog is Dictionary:
		for entry in catalog.get("plays", []):
			var index := premium_play.item_count
			var supported: bool = entry["formats"].has("2v1") or entry["formats"].has("2v2") or entry["formats"].has("3v2")
			premium_play.add_item(str(entry["name"]) + ("" if supported else " (future 4v4)"))
			interactive_formats[str(entry["id"])] = entry["formats"]
			premium_play.set_item_metadata(index, entry["id"])
			premium_play.set_item_disabled(index, not supported)
	premium_play.item_selected.connect(_select_original_play)
	premium_control_mode = _premium_option(layout, "FreePlayControlMode")
	premium_control_mode.add_item("Player Control (Default)")
	premium_control_mode.add_item("Activate Simulation")
	premium_control_mode.item_selected.connect(_select_free_play_control_mode)
	var actions := HFlowContainer.new()
	layout.add_child(actions)
	premium_execute_button = _premium_button(actions, "EXECUTE PLAY", _premium_execute)
	premium_execute_button.add_theme_stylebox_override("normal", _tactical_style(Color("#d8bc79"), Color("#f5e2ad")))
	premium_execute_button.add_theme_color_override("font_color", Color("#10271b"))
	_premium_button(actions, "PREVIEW DEFENSE", _preview_new_defense)
	premium_report_button = _premium_button(actions, "COACH'S REPORT", _jump_to_premium_report)
	premium_next = _premium_button(actions, "NEXT LESSON", _advance_guided_lesson)
	_premium_button(actions, "VIEW 3D FIELD", _set_premium_field.bind(true))

	premium_scroll = ScrollContainer.new()
	premium_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	premium_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	premium_scroll.follow_focus = true
	layout.add_child(premium_scroll)
	var content := VBoxContainer.new()
	content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	content.add_theme_constant_override("separation", 10)
	premium_scroll.add_child(content)
	premium_progress = ProgressBar.new()
	premium_progress.max_value = GUIDED_LESSONS.size()
	premium_progress.show_percentage = false
	premium_progress.custom_minimum_size.y = 8
	premium_progress.add_theme_stylebox_override("fill", _tactical_style(Color("#d8bc79"), Color("#d8bc79")))
	content.add_child(premium_progress)
	premium_question = _premium_label(content, "", 26, Color("#eef6f0"))
	premium_plan = _premium_label(content, "", 21, Color("#e5c77d"))
	premium_columns = BoxContainer.new()
	premium_columns.vertical = true
	premium_columns.add_theme_constant_override("separation", 12)
	content.add_child(premium_columns)

	var decisions := VBoxContainer.new()
	decisions.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	premium_columns.add_child(decisions)
	var finishes := HFlowContainer.new()
	decisions.add_child(finishes)
	for i in range(6):
		var finish := _premium_button(finishes, ["Pass", "Run", "Dummy", "Kick straight", "Kick left", "Kick right"][i], _premium_select.bind(i))
		finish.toggle_mode = true
		premium_choices.append(finish)
	var settings := GridContainer.new()
	settings.columns = 2
	decisions.add_child(settings)
	var sources := [reaction_support_choice, reaction_draw_choice, pass_timing_choice, support_line_choice, second_action_choice, second_timing_choice]
	for i in range(sources.size()):
		var source: OptionButton = sources[i]
		var setting_label := _premium_label(settings, ["Support / pass target", "Draw the defender", "Pass timing", "Support running line", "After receiving / switch", "Second pass timing"][i], 21, Color("#c6d9cf"))
		setting_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var choice := _premium_option(settings, ["SupportTarget", "DrawDirection", "PassTiming", "SupportRunningLine", "SecondAction", "SecondTiming"][i])
		choice.item_selected.connect(_select_premium_decision.bind(source))
		premium_selectors.append(choice)
		if i >= 4:
			premium_second_labels.append(setting_label)
	_premium_label(settings, "Defender setup", 21, Color("#c6d9cf"))
	premium_defense = _premium_option(settings, "DefenseSetup")
	premium_defense.item_selected.connect(_select_premium_defense)
	premium_intensity_label = _premium_label(settings, "Defensive intensity (Free Play)", 21, Color("#c6d9cf"))
	premium_intensity = _premium_option(settings, "DefenseIntensity")
	premium_intensity.add_item("Training")
	premium_intensity.add_item("Match")
	premium_intensity.item_selected.connect(_select_free_play_intensity)

	var field := VBoxContainer.new()
	field.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	premium_columns.add_child(field)
	premium_pitch = Control.new()
	premium_pitch.clip_contents = true
	premium_pitch.custom_minimum_size.y = 290
	premium_pitch.draw.connect(_draw_premium_pitch)
	field.add_child(premium_pitch)
	var view_actions := HFlowContainer.new()
	field.add_child(view_actions)
	premium_camera = _premium_camera_control(view_actions)
	premium_camera.tooltip_text = "Camera angle for the 3D field and the next rep"
	premium_routes_button = _premium_button(view_actions, "ROUTE ARROWS", _toggle_premium_routes)
	_premium_button(view_actions, "REPLAY REP", _replay_premium_rep)
	_premium_button(view_actions, "RESET REP", _reset_premium_rep)
	_premium_button(view_actions, "TRAINING", _open_training)
	premium_mode_button = _premium_button(view_actions, "RETURN TO FREE PLAY", _toggle_guided_mode)

	premium_review = RichTextLabel.new()
	premium_review.bbcode_enabled = true
	premium_review.fit_content = true
	premium_review.scroll_active = false
	premium_review.mouse_filter = Control.MOUSE_FILTER_PASS
	premium_review.add_theme_font_size_override("normal_font_size", 22)
	content.add_child(premium_review)
	premium_card.hide()

	premium_field_controls = HFlowContainer.new()
	hud.add_child(premium_field_controls)
	premium_field_controls.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	premium_field_controls.offset_left = 12
	premium_field_controls.offset_right = -12
	premium_field_controls.offset_top = 12
	premium_field_camera = _premium_camera_control(premium_field_controls)
	_premium_button(premium_field_controls, "DECISION CARD", _set_premium_field.bind(false))
	_premium_button(premium_field_controls, "EXECUTE PLAY", _premium_execute)
	premium_field_controls.hide()

	premium_countdown = Label.new()
	hud.add_child(premium_countdown)
	premium_countdown.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	premium_countdown.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	premium_countdown.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	premium_countdown.mouse_filter = Control.MOUSE_FILTER_IGNORE
	premium_countdown.add_theme_font_size_override("font_size", 100)
	premium_countdown.add_theme_color_override("font_color", Color("#e5c77d"))
	premium_countdown.hide()
	get_viewport().size_changed.connect(_layout_premium_card, CONNECT_DEFERRED)
	_layout_premium_card()


func _layout_premium_card() -> void:
	if not is_inside_tree():
		return
	premium_columns.vertical = get_viewport().get_visible_rect().size.x < 850.0


func _select_original_play(index: int) -> void:
	if guided_mode or not _mobile_playbook_idle():
		return
	interactive_play_id = str(premium_play.get_item_metadata(index))
	if interactive_play_id.is_empty():
		_refresh_premium_card()
		return
	var target_phase := 4 if interactive_play_id in ["m01", "m02"] else 5
	_select_premium_formation(target_phase)


func _interactive_formation_allowed(index: int) -> bool:
	if interactive_play_id.is_empty():
		return true
	var format: String = {3: "2v2", 4: "2v1", 5: "3v2"}.get(index, "")
	return interactive_formats.get(interactive_play_id, []).has(format)


func _select_premium_formation(index: int) -> void:
	if guided_mode or not _mobile_playbook_idle() or not _interactive_formation_allowed(index):
		return
	premium_field_open = false
	free_phase_selector.select(index)
	_load_phase(index)
	_refresh_premium_card()
	_sync_execution_hud()


func _premium_select(index: int) -> void:
	_select_premium_decision(index, reaction_finish_choice)


func _select_premium_decision(index: int, source: OptionButton) -> void:
	if not _mobile_playbook_idle() or source.is_item_disabled(index):
		return
	source.select(index)
	source.item_selected.emit(index)
	_refresh_premium_card()


func _select_premium_defense(index: int) -> void:
	if not _mobile_playbook_idle():
		return
	if not guided_mode and not interactive_play_id.is_empty():
		interactive_defense_auto = index == 0
		if not interactive_defense_auto:
			interactive_defense_picture = INTERACTIVE_PICTURES[index - 1]
	else:
		defense_look = premium_defense.get_item_id(index)
	_refresh_premium_card()


func _select_premium_camera(index: int) -> void:
	if not _mobile_playbook_idle():
		return
	camera_mode = index
	_position_camera()
	premium_camera.select(index)
	premium_field_camera.select(index)


func _set_premium_field(active: bool) -> void:
	if not _mobile_playbook_idle():
		return
	premium_field_open = active
	_sync_execution_hud()


func _toggle_premium_routes() -> void:
	if not _mobile_playbook_idle():
		return
	ribbons.visible = not ribbons.visible
	_refresh_premium_card()


var premium_replay_requested := false
var free_play_replay_snapshot: Dictionary = {}

func _capture_free_play_replay() -> void:
	free_play_replay_snapshot = {"phase": phase, "play": interactive_play_id, "picture": interactive_defense_picture, "auto": interactive_defense_auto, "look": defense_look, "match": free_play_match_intensity, "manual_control": live_control_enabled, "choices": [reaction_support_choice.selected, reaction_draw_choice.selected, reaction_finish_choice.selected, pass_timing_choice.selected, support_line_choice.selected, second_action_choice.selected, second_timing_choice.selected]}

func _restore_free_play_replay() -> void:
	var snapshot := free_play_replay_snapshot
	interactive_play_id = snapshot["play"]
	interactive_defense_picture = snapshot["picture"]
	interactive_defense_auto = snapshot["auto"]
	defense_look = snapshot["look"]
	free_play_match_intensity = snapshot["match"]
	live_control_enabled = bool(snapshot.get("manual_control", true))
	_select_premium_formation(int(snapshot["phase"]))
	var controls: Array[OptionButton] = [reaction_support_choice, reaction_draw_choice, reaction_finish_choice, pass_timing_choice, support_line_choice, second_action_choice, second_timing_choice]
	for i in range(controls.size()):
		controls[i].select(int(snapshot["choices"][i]))
	for i in range(premium_play.item_count):
		if str(premium_play.get_item_metadata(i)) == interactive_play_id:
			premium_play.select(i)
			break
	_apply_reaction_choices()
	_sync_second_action_choice()
	_refresh_premium_card()

func _replay_premium_rep() -> void:
	if not _mobile_playbook_idle():
		return
	if not guided_mode and not free_play_replay_snapshot.is_empty():
		_restore_free_play_replay()
	elif not reaction_report_ready:
		return
	premium_replay_requested = true
	_premium_execute()

func _reset_premium_rep() -> void:
	if not _mobile_playbook_idle():
		return
	premium_replay_requested = false
	premium_field_open = false
	_apply_reaction_choices()
	_load_phase(phase)
	guided_next.hide()
	_refresh_premium_card()
	_sync_execution_hud()


func _open_training() -> void:
	if _mobile_playbook_idle():
		get_tree().change_scene_to_file.call_deferred("res://scenes/training_drill.tscn")


func _jump_to_premium_report() -> void:
	if _mobile_playbook_idle() and reaction_report_ready:
		premium_scroll.ensure_control_visible(premium_review)


func _planned_combination_text() -> String:
	var finish := reaction_finish_choice.selected
	var plan := "PLAN: A1 — " + reaction_finish_choice.get_item_text(finish)
	if finish == 0:
		plan += " | " + reaction_support_choice.get_item_text(reaction_support_choice.selected)
		plan += " | " + support_line_choice.get_item_text(support_line_choice.selected)
		if _can_choose_pass_timing():
			plan += " | " + pass_timing_choice.get_item_text(pass_timing_choice.selected)
		if phase == THREE_V_TWO_PHASE:
			var first_id := 3 if reaction_support_choice.selected == 1 else 2
			plan += "\nA%d receives → %s" % [first_id, second_action_choice.get_item_text(second_action_choice.selected).trim_prefix("Second: ")]
			if second_action_choice.selected in [1, 2, 3, 4]:
				var receiver := 1 if second_action_choice.selected in [1, 3] else 5 - first_id
				plan += " (A%d)" % receiver
			if second_action_choice.selected in [1, 2]:
				plan += " | " + second_timing_choice.get_item_text(second_timing_choice.selected)
	var kick := _kick_preview_label()
	if not kick.is_empty():
		plan += "\n" + kick
	return plan


func _select_free_play_control_mode(index: int) -> void:
	if guided_mode or not _mobile_playbook_idle():
		return
	live_control_enabled = index == 0
	_refresh_premium_card()

func _refresh_premium_card() -> void:
	if not is_instance_valid(premium_card) or not _is_reaction_phase():
		return
	premium_control_mode.visible = not guided_mode
	premium_control_mode.select(0 if live_control_enabled else 1)
	premium_intensity.visible = not guided_mode
	premium_intensity_label.visible = not guided_mode
	premium_intensity.select(1 if free_play_match_intensity else 0)
	premium_formation.visible = not guided_mode
	premium_play.visible = not guided_mode
	premium_formation.select(phase)
	for i in range(premium_formation.item_count):
		premium_formation.set_item_disabled(i, not guided_mode and not _interactive_formation_allowed(i))
	premium_progress.visible = guided_mode
	premium_question.visible = guided_mode
	premium_mode_button.text = "RETURN TO FREE PLAY" if guided_mode else "GUIDED RUGBY IQ"
	premium_counter.text = "FREE PLAY  ·  PLAN YOUR COMBINATION"
	if guided_mode:
		premium_counter.text = "GUIDED RUGBY IQ  ·  %d / %d" % [guided_index + 1, GUIDED_LESSONS.size()]
		premium_progress.value = guided_index + 1
		premium_question.text = GUIDED_LESSONS[guided_index]["question"]
		if defense_look != int(GUIDED_LESSONS[guided_index]["look"]):
			premium_question.text += "\nPractice look: " + _defense_label(defense_look)
	for i in range(premium_choices.size()):
		var selected := reaction_finish_choice.selected == i
		var style := _tactical_style(Color("#235b43") if selected else Color("#172f27"), Color("#d8bc79") if selected else Color("#345547"))
		premium_choices[i].add_theme_stylebox_override("normal", style)
		premium_choices[i].set_pressed_no_signal(selected)
	for j in range(premium_selectors.size()):
		var source: OptionButton = [reaction_support_choice, reaction_draw_choice, pass_timing_choice, support_line_choice, second_action_choice, second_timing_choice][j]
		var target := premium_selectors[j]
		target.clear()
		for i in range(source.item_count):
			target.add_item(source.get_item_text(i))
			target.set_item_disabled(i, source.is_item_disabled(i))
		target.select(source.selected)
		if j >= 4:
			var eligible := phase == THREE_V_TWO_PHASE and reaction_finish_choice.selected == 0
			var show_second := eligible and (j == 4 or second_action_choice.selected in [1, 2])
			target.visible = show_second
			premium_second_labels[j - 4].visible = show_second
		if j == 3:
			target.disabled = false
		if j == 2:
			target.disabled = not _can_choose_pass_timing()
			if target.disabled:
				target.text = "Switch: fixed timing" if support_line_choice.selected == 5 else "Select Pass"
	premium_defense.clear()
	if not guided_mode and not interactive_play_id.is_empty():
		premium_defense.add_item("Automatic")
		for picture in INTERACTIVE_PICTURES:
			premium_defense.add_item(picture.capitalize())
		premium_defense.select(0 if interactive_defense_auto else INTERACTIVE_PICTURES.find(interactive_defense_picture) + 1)
	else:
		var looks := [DefenseLook.PRESS, DefenseLook.HOLD] if phase == TWO_V_ONE_PHASE else range(DEFENSE_LABELS.size())
		for look: int in looks:
			premium_defense.add_item(_defense_label(look), look)
		premium_defense.select(premium_defense.get_item_index(defense_look))
	premium_camera.select(camera_mode)
	premium_field_camera.select(camera_mode)
	premium_routes_button.text = "ARROWS: ON" if ribbons.visible else "ARROWS: OFF"
	premium_report_button.visible = reaction_report_ready
	premium_review.visible = reaction_report_ready
	premium_review.text = "[color=#e5c77d]COACH'S REPORT[/color]\n" + reaction_feedback.text if reaction_report_ready else ""
	premium_next.visible = guided_mode and guided_next.visible
	premium_plan.text = _planned_combination_text()
	_sample_premium_routes()
	premium_pitch.queue_redraw()


func _premium_execute() -> void:
	if not _is_reaction_phase() or not _mobile_playbook_idle():
		return
	if not guided_mode and not _interactive_formation_allowed(phase):
		return
	premium_pending = true
	for choice in premium_selectors + [premium_defense, premium_camera, premium_field_camera]:
		choice.get_popup().hide()
	if premium_card.visible:
		if is_instance_valid(premium_transition):
			premium_transition.kill()
		premium_transition = create_tween()
		premium_transition.tween_property(premium_card, "modulate:a", 0.0, 0.22)
		await premium_transition.finished
	premium_card.hide()
	premium_field_controls.hide()
	premium_countdown.show()
	for n in [3, 2, 1]:
		premium_countdown.text = str(n)
		await get_tree().create_timer(1.0).timeout
	premium_countdown.hide()
	premium_pending = false
	premium_field_open = false
	premium_scroll.scroll_vertical = 0
	_start_reaction()
	_sync_execution_hud()


func _sync_execution_hud() -> void:
	var active := not _mobile_playbook_idle()
	var shared_card := _is_reaction_phase() and is_instance_valid(premium_card)
	if active and is_instance_valid(_mobile_cards) and _mobile_cards.is_open():
		_mobile_cards.close_card()
	if is_instance_valid(tactical_top_panel):
		tactical_top_panel.visible = not active and not guided_mode and not shared_card
	if is_instance_valid(reaction_panel):
		reaction_panel.visible = not active and _is_reaction_phase() and not guided_mode and not shared_card
	if is_instance_valid(premium_card):
		premium_field_controls.visible = shared_card and premium_field_open and not active
		var show_card := shared_card and not active and not premium_field_open
		if show_card and not premium_card.visible:
			_refresh_premium_card()
			premium_card.modulate.a = 0.0
			premium_card.show()
			premium_transition = create_tween()
			premium_transition.tween_property(premium_card, "modulate:a", 1.0, 0.25)
		elif not show_card and not premium_pending:
			if premium_card.visible and is_instance_valid(premium_transition):
				premium_transition.kill()
			premium_card.hide()

func _build_hud() -> void:
	var hud := CanvasLayer.new()
	add_child(hud)

	var panel := VBoxContainer.new()
	hud.add_child(panel)
	panel.position = Vector2(20, 15)
	tactical_top_panel = panel

	var title := Label.new()
	title.text = "MILELE FIT // RUGBY INTELLIGENCE"
	title.add_theme_color_override("font_color", Color("#e4cf96"))
	title.add_theme_font_size_override("font_size", 24)
	panel.add_child(title)

	status = Label.new()
	status.add_theme_font_size_override("font_size", 18)
	panel.add_child(status)

	var controls := HBoxContainer.new()
	panel.add_child(controls)

	var selector := OptionButton.new()
	selector.add_item("Seam Runner | Setup")
	selector.add_item("Seam Runner | Unders")
	selector.add_item("Outside Arc | Overs")
	selector.add_item("2v2 | Read the defense")
	selector.add_item("2v1 | Draw the defender")
	selector.add_item("3v2 | Find the spare runner")
	selector.custom_minimum_size = Vector2(175, 42)
	controls.add_child(selector)
	selector.item_selected.connect(_load_phase)
	free_phase_selector = selector

	_mobile_watch_button = _button(controls, "WATCH", func():
		if _is_reaction_phase():
			_start_reaction()
			return
		_load_phase(phase)
		playing = true
	)

	_button(controls, "CAMERA", func():
		camera_mode = (camera_mode + 1) % 4
		_position_camera()
	)

	var ribbons_button := _button(controls, "RIBBONS", func():
		ribbons.visible = not ribbons.visible
	)

	_button(controls, "RESET", func():
		_load_phase(phase)
	)

	var training_button := _button(controls, "TRAINING", _open_training)

	_setup_reaction_hud(hud)
	_setup_training_joystick(hud)
	guided_mode_button = _button(panel, "GUIDED RUGBY IQ", _toggle_guided_mode)
	guided_question = Label.new()
	guided_question.custom_minimum_size.x = 0
	guided_question.add_theme_font_size_override("font_size", 22)
	guided_question.add_theme_color_override("font_color", Color("#f5e2ad"))
	guided_question.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	guided_question.text = ""
	panel.add_child(guided_question)
	guided_question.hide()
	guided_mode_button.add_theme_stylebox_override("normal", _tactical_style(Color("#194e38"), Color("#e4cf96")))
	guided_mode_button.add_theme_font_size_override("font_size", 26)
	guided_mode_button.custom_minimum_size.y = 70
	guided_next = _button(panel, "NEXT LESSON", _advance_guided_lesson)
	guided_next.custom_minimum_size.y = 70
	guided_next.add_theme_font_size_override("font_size", 26)
	guided_next.hide()
	if MobileCardLayer.is_mobile():
		_setup_mobile_playbook(panel, controls, selector, ribbons_button, training_button)
	_build_premium_card(hud)


func _toggle_guided_mode() -> void:
	if not _mobile_playbook_idle():
		return
	if not guided_mode:
		free_state = {"phase": phase, "look": defense_look, "deck": defense_deck.duplicate(), "support": reaction_support_choice.selected, "draw": reaction_draw_choice.selected, "finish": reaction_finish_choice.selected, "timing": pass_timing_choice.selected, "line": support_line_choice.selected, "second": second_action_choice.selected, "second_timing": second_timing_choice.selected, "camera": camera_mode, "ribbons": ribbons.visible}
		guided_mode = true
		premium_field_open = false
		free_phase_selector.disabled = true
		guided_preview_button.text = "PREVIEW DEFENSE"
		if is_instance_valid(guided_pick_button):
			guided_pick_button.disabled = true
		guided_index = 0
		_load_guided_lesson()
		guided_mode_button.text = "RETURN TO FREE PLAY"
		guided_question.show()
	else:
		guided_mode = false
		premium_field_open = false
		free_phase_selector.disabled = false
		guided_preview_button.text = "NEW LOOK / PREVIEW"
		if is_instance_valid(guided_pick_button):
			guided_pick_button.disabled = false
		camera_mode = free_state["camera"]
		ribbons.visible = free_state["ribbons"]
		var previous_phase: int = free_state["phase"]
		free_phase_selector.select(previous_phase)
		_load_phase(previous_phase)
		defense_look = free_state["look"]
		defense_deck.assign(free_state["deck"])
		reaction_support_choice.select(free_state["support"])
		reaction_draw_choice.select(free_state["draw"])
		reaction_finish_choice.select(free_state["finish"])
		pass_timing_choice.select(free_state["timing"])
		support_line_choice.select(free_state["line"])
		second_action_choice.select(int(free_state.get("second", 0)))
		second_timing_choice.select(int(free_state.get("second_timing", 0)))
		_sync_second_action_choice()
		_apply_reaction_choices()
		_load_phase(previous_phase)
		guided_mode_button.text = "GUIDED RUGBY IQ"
		guided_question.hide()
		guided_next.hide()
	_sync_execution_hud()

func _load_guided_lesson() -> void:
	var lesson: Dictionary = GUIDED_LESSONS[guided_index]
	var lesson_phase: int = lesson["phase"]
	second_action_choice.select(0)
	second_timing_choice.select(0)
	_sync_second_action_choice()
	free_phase_selector.select(lesson_phase)
	_load_phase(lesson_phase)
	defense_look = lesson["look"]
	guided_question.text = "%d/%d | %s" % [guided_index + 1, GUIDED_LESSONS.size(), lesson["question"]]
	guided_next.hide()
	_refresh_premium_card()

func _advance_guided_lesson() -> void:
	if not guided_mode or not _mobile_playbook_idle() or guided_index + 1 >= GUIDED_LESSONS.size():
		return
	guided_index += 1
	premium_scroll.scroll_vertical = 0
	_load_guided_lesson()

func _load_phase(index: int) -> void:
	if guided_mode and index != int(GUIDED_LESSONS[guided_index]["phase"]):
		return
	if index != phase:
		defense_look = -1
		defense_deck.clear()
	_release_live_player()
	phase = index
	previewing_defense = false
	playing = false
	progress = 0.0

	defensive_velocity.clear()
	defensive_observed_carrier = null
	defensive_pending_carrier = null
	defensive_recognition_at = 0.0
	start_positions.clear()
	end_positions.clear()

	for child in ribbons.get_children():
		ribbons.remove_child(child)
		child.queue_free()

	var reaction := _is_reaction_phase()
	var three_on_two := phase == THREE_V_TWO_PHASE
	reaction_support_choice.set_item_text(0, "Target outside" if three_on_two else "Support outside")
	reaction_support_choice.set_item_text(1, "Target inside" if three_on_two else "Support inside")
	reaction_support_choice.set_item_disabled(2, three_on_two)
	if three_on_two and reaction_support_choice.selected == 2:
		reaction_support_choice.select(0)
	reaction_panel.visible = reaction
	if is_instance_valid(_mobile_decision_button):
		_mobile_watch_button.visible = not reaction
		_mobile_reaction_actions.visible = reaction
		_mobile_decision_button.visible = reaction
		_mobile_review_button.hide()
	reaction_ball.visible = reaction
	reaction_try_line.visible = reaction
	for i in range(attackers.size()):
		attackers[i].visible = (not reaction and i in [9, 11, 12]) or (reaction and (i in [REACTION_CARRIER, REACTION_SUPPORT] or (phase == THREE_V_TWO_PHASE and i == EXTRA_SUPPORT)))
		defenders[i].visible = (not reaction and i in [9, 11, 12]) or (reaction and (i == REACTION_INSIDE_DEFENDER or (phase != TWO_V_ONE_PHASE and i == REACTION_OUTSIDE_DEFENDER)))
	if reaction:
		_load_reaction()
		return

	# Original three-player teaching geometry, independent of team playbooks.
	var attack_slots: Array[Vector2] = []
	var defense_slots: Array[Vector2] = []
	for i in range(15):
		attack_slots.append(Vector2(0, 20))
		defense_slots.append(Vector2(0, -20))
	attack_slots[9] = Vector2(-5, 7)
	attack_slots[11] = Vector2(1, 10)
	attack_slots[12] = Vector2(8, 12)
	defense_slots[9] = Vector2(-5, -1)
	defense_slots[11] = Vector2(2, -1)
	defense_slots[12] = Vector2(10, -1)
	for i in range(15):
		var origin := Vector3(attack_slots[i].x, 0.03, attack_slots[i].y)
		attackers[i].position = origin
		defenders[i].position = Vector3(defense_slots[i].x, 0.03, defense_slots[i].y)
		start_positions.append(origin)
		end_positions.append(origin)
	if phase == 1:
		_assign_route(10, Vector3(-5, 0.03, 1), Color("#f5cc62"))
		_assign_route(12, Vector3(-2, 0.03, 3), Color("#8df1a5"))
		_assign_route(13, Vector3(8, 0.03, 5), Color("#72c9ff"))
	elif phase == 2:
		_assign_route(10, Vector3(-5, 0.03, 1), Color("#f5cc62"))
		_assign_route(12, Vector3(5, 0.03, 4), Color("#8df1a5"))
		_assign_route(13, Vector3(12, 0.03, 6), Color("#72c9ff"))
	status.text = ["MILELE | Seam Runner setup | 3v3", "MILELE | Unders angle | Teaching route", "MILELE | Overs angle | Teaching route"][phase]

	_position_camera()
	print("[PLAYBOOK] Phase loaded: ", phase)


func _assign_route(number: int, destination: Vector3, color: Color) -> void:
	var index := number - 1
	end_positions[index] = destination

	_draw_ribbon(
		start_positions[index],
		destination,
		color
	)


func _draw_ribbon(origin: Vector3, destination: Vector3, color: Color) -> void:
	var start := Vector3(origin.x, 0.065, origin.z)
	var finish := Vector3(destination.x, 0.065, destination.z)

	var direction := (finish - start).normalized()
	var side := direction.cross(Vector3.UP).normalized()

	var length := start.distance_to(finish)

	if length < 0.1:
		return

	var neck := finish - direction * 1.25

	var mesh := ImmediateMesh.new()
	mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES, _material(color))

	var a := start + side * 0.22
	var b := start - side * 0.22
	var c := neck + side * 0.22
	var d := neck - side * 0.22

	for vertex in [a, b, c, b, d, c]:
		mesh.surface_add_vertex(vertex)

	mesh.surface_add_vertex(neck + side * 0.65)
	mesh.surface_add_vertex(neck - side * 0.65)
	mesh.surface_add_vertex(finish)

	mesh.surface_end()

	var instance := MeshInstance3D.new()
	instance.mesh = mesh

	var material := _material(color)
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	instance.material_override = material

	ribbons.add_child(instance)


func _process(delta: float) -> void:
	if is_instance_valid(kick_preview_mesh):
		if playing or previewing_defense or reaction_report_ready or not _is_reaction_phase() or not ribbons.visible:
			kick_preview_mesh.hide()
		elif not kick_preview_mesh.visible:
			_refresh_kick_preview_mesh()
	if is_instance_valid(premium_pitch) and premium_card.visible and ribbons.visible and not reaction_report_ready:
		premium_route_clock = fposmod(premium_route_clock + delta, 2.5)
		premium_pitch.queue_redraw()
	_sync_execution_hud()
	if _is_reaction_phase():
		if previewing_defense:
			_update_defense_preview(delta)
		elif playing:
			if live_control_enabled and not guided_mode and is_instance_valid(live_controlled_player):
				if live_kick_active:
					_update_live_kick_chase(delta)
					_update_live_kick(delta)
				else:
					_update_live_support(delta)
					_update_live_pass(delta)
					if playing and is_instance_valid(live_controlled_player):
						_update_live_defense(delta)
			else:
				_update_reaction(delta)
		_frame_reaction_camera(delta)
		return
	if camera_mode == 0:
		var focus := attackers[9].global_position
		camera.position = focus + Vector3(4, 3, 7)
		camera.look_at(focus + Vector3(0, 1.0, 0))
	if not playing:
		return

	progress = minf(progress + delta / 4.0, 1.0)

	for i in range(attackers.size()):
		var direction := end_positions[i] - start_positions[i]

		if direction.length() > 0.1:
			attackers[i].position = start_positions[i].lerp(
				end_positions[i],
				progress
			)

			var player := attackers[i] as RugbyPlayer
			player._face_visual_direction(direction, delta)
			player._play_animation("Run")

	if progress >= 1.0:
		playing = false

		for node in attackers:
			var player := node as RugbyPlayer
			player._play_animation(player._idle_name)

		status.text = "DEMONSTRATION COMPLETE"
		print("[PLAYBOOK] Demonstration complete")

func _verify_avatars() -> void:
	var mesh_count := 0
	var animated_count := 0

	for node in attackers + defenders:
		var player := node as RugbyPlayer
		var avatar := player.get_node_or_null("AvatarModel") as Node3D

		if avatar:
			avatar.show()

			var meshes := avatar.find_children(
				"*", "MeshInstance3D", true, false
			)

			for mesh in meshes:
				var visual_mesh := mesh as MeshInstance3D
				visual_mesh.show()

				if visual_mesh.mesh != null:
					mesh_count += 1

			var animation := avatar.find_child(
				"AnimationPlayer", true, false
			) as AnimationPlayer

			if animation and animation.has_animation("Run"):
				animated_count += 1

	print("[AVATAR AUDIT] Meshes: ", mesh_count)
	print("[AVATAR AUDIT] Run-enabled players: ", animated_count)

	if mesh_count > 0 and animated_count == 30:
		print("[AVATAR AUDIT] PASS")


# V8B.1: Initial responsibilities, not permanent man marking.
var defensive_assignments: Dictionary = {}

func _recognize_scrum_formation(attack_slots: Array[Vector2]) -> Array[Vector2]:
	defensive_assignments.clear()
	var slots: Array[Vector2] = []
	# Opposing scrum geometry: front row, locks and flankers mirror across the scrum axis.
	var axis: float = attack_slots[1].x
	for i in range(15):
		var origin: Vector2 = attack_slots[i]
		var target: Vector2
		var responsibility: String
		var opponent: int = i + 1
		if i < 8:
			target = Vector2(2.0 * axis - origin.x, -origin.y)
			responsibility = "PACK"
			# Physical opposite numbers differ in the mirrored scrum.
			opponent = [3, 2, 1, 5, 4, 7, 6, 8][i]
		elif i == 8:
			target = Vector2(origin.x, -origin.y)
			responsibility = "SCRUM_HALF"
		elif i == 14:
			target = Vector2(origin.x, -23.0)
			responsibility = "DEEP_COVER"
			opponent = 0
		elif i == 10 or i == 13:
			# Opposing wings defend the same physical channel, not the same jersey.
			opponent = 14 if i == 10 else 11
			target = Vector2(attack_slots[opponent - 1].x, -12.0)
			responsibility = "WING_CHANNEL"
		else:
			target = Vector2(origin.x, -6.0)
			responsibility = "BACKLINE_CHANNEL"
		slots.append(target)
		defensive_assignments[i + 1] = {"role": responsibility, "opponent": opponent, "target": target}
		print("[V8B.1] D", i + 1, " | ", responsibility, " | A", opponent, " | ", target)
	print("[V8B.1] ASSIGNMENTS READY | ", defensive_assignments.size())
	return slots


const REACTION_PHASE := 3
const TWO_V_ONE_PHASE := 4
const THREE_V_TWO_PHASE := 5
const EXTRA_SUPPORT := 12
const REACTION_CARRIER := 9
const REACTION_SUPPORT := 11
const REACTION_INSIDE_DEFENDER := 11
const REACTION_OUTSIDE_DEFENDER := 12
const REACTION_DURATION := 6.0
const EARLY_RELEASE_TIME := 0.55
const RELEASE_TIME := 1.35
const KICK_RELEASE_TIME := 0.95
const KICK_FLIGHT_TIME := 1.8
const CATCH_TIME := 1.72
const DRILL_TRY_LINE := -7.0
const SECOND_KICK_DISTANCE := 15.0
const SECOND_KICK_FLIGHT := 1.8
const SECOND_KICK_CHASE_LIMIT := 5.0
const TOUCH_DISTANCE := 1.0

var reaction_panel: VBoxContainer
var reaction_support_choice: OptionButton
var reaction_draw_choice: OptionButton
var reaction_finish_choice: OptionButton
var reaction_ball: MeshInstance3D
var reaction_lane := 4.0
var reaction_draw := -1.0
var reaction_finish := 0
var reaction_lead := -1
var reaction_release := Vector3.ZERO
var sequential_possession = preload("res://playbook/sequential_possession.gd").new()
var receiver_cut := 0.0
var reaction_try_line: MeshInstance3D

enum DefenseLook { PRESS, BLITZ, DRIFT, HOLD }
const DEFENSE_LABELS := ["Press and cover", "Double blitz", "Outside drift", "Press with deep cover"]
var defense_look := -1
var defense_deck: Array[int] = []
var previewing_defense := false
var reaction_feedback: RichTextLabel
var reaction_space_inside: MeshInstance3D
var reaction_space_outside: MeshInstance3D
var feedback_catch_point := Vector3.ZERO
var feedback_catch_defense: Array[Vector3] = []
var reaction_reviews: Dictionary = {}
var selected_pass_space := 0.0
var other_pass_space := 0.0
const SupportLine = preload("res://playbook/support_running_line.gd")
const SwitchLine = preload("res://playbook/switch_running_line.gd")
var support_line_choice: OptionButton
var support_line := 0
var pass_timing_choice: OptionButton
var pass_timing := 0
const PASS_TIMING_NAMES := ["Auto timing", "Early pass", "Pass after the draw"]

func _is_reaction_phase() -> bool:
	return phase in [REACTION_PHASE, TWO_V_ONE_PHASE, THREE_V_TWO_PHASE]

func _reaction_title() -> String:
	if phase == THREE_V_TWO_PHASE:
		return "3v2"
	return "2v1" if phase == TWO_V_ONE_PHASE else "2v2"

func _reaction_defenders() -> Array[Node3D]:
	var active: Array[Node3D] = [defenders[REACTION_INSIDE_DEFENDER]]
	if phase != TWO_V_ONE_PHASE:
		active.append(defenders[REACTION_OUTSIDE_DEFENDER])
	return active

func _defense_label(look: int) -> String:
	if phase == TWO_V_ONE_PHASE:
		return "Carrier rush" if look == DefenseLook.PRESS else "Hold the pass lane"
	return DEFENSE_LABELS[look]

func _reaction_choice(parent: Control, options: Array[String]) -> OptionButton:
	var choice := OptionButton.new()
	for option in options:
		choice.add_item(option)
	parent.add_child(choice)
	return choice

func _setup_reaction_hud(hud: CanvasLayer) -> void:
	reaction_panel = VBoxContainer.new()
	hud.add_child(reaction_panel)
	reaction_panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	reaction_panel.grow_horizontal = Control.GROW_DIRECTION_BOTH
	reaction_panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
	reaction_panel.position.y -= 16.0
	var feedback_panel := PanelContainer.new()
	reaction_panel.add_child(feedback_panel)
	reaction_feedback = RichTextLabel.new()
	reaction_feedback.bbcode_enabled = true
	reaction_feedback.fit_content = true
	reaction_feedback.scroll_active = false
	reaction_feedback.custom_minimum_size = Vector2(550, 146)
	reaction_feedback.add_theme_font_size_override("normal_font_size", 16)
	reaction_feedback.add_theme_color_override("default_color", Color("#edf6ed"))
	feedback_panel.add_child(reaction_feedback)
	var futuristic_panel := StyleBoxFlat.new()
	futuristic_panel.bg_color = Color("#071a22f3")
	futuristic_panel.border_color = Color("#37d8d4")
	futuristic_panel.set_border_width_all(2)
	futuristic_panel.set_corner_radius_all(14)
	futuristic_panel.shadow_color = Color("#00d9ff55")
	futuristic_panel.shadow_size = 12
	feedback_panel.add_theme_stylebox_override("panel", futuristic_panel)
	feedback_panel.hide()
	for color in [Color("#63de9a"), Color("#4d91ca")]:
		var marker := MeshInstance3D.new()
		var disc := CylinderMesh.new()
		disc.top_radius = 1.0
		disc.bottom_radius = 1.0
		disc.height = 0.025
		marker.mesh = disc
		marker.material_override = _material(color)
		marker.visible = false
		add_child(marker)
		if reaction_space_inside == null:
			reaction_space_inside = marker
		else:
			reaction_space_outside = marker
	var choices := HBoxContainer.new()
	reaction_panel.add_child(choices)
	reaction_support_choice = _reaction_choice(choices, ["Support outside", "Support inside", "Support behind"])
	reaction_draw_choice = _reaction_choice(choices, ["Draw inside", "Draw outside"])
	reaction_finish_choice = _reaction_choice(choices, ["Pass", "Run", "Dummy", "Kick straight", "Kick left", "Kick right"])
	var actions := HBoxContainer.new()
	reaction_panel.add_child(actions)
	pass_timing_choice = _reaction_choice(actions, ["Pass: Auto timing", "Pass: Early", "Pass: After draw"])
	support_line_choice = _reaction_choice(actions, ["Legacy", "Straight", "Unders", "Overs", "Hold width", "Switch / Scissors"])
	support_line_choice.hide()
	second_action_choice = _reaction_choice(actions, ["Second: Carry", "Second: Pass to original carrier", "Second: Pass to third attacker", "Second: Switch with original carrier", "Second: Switch with third attacker", "Second: Dummy and go", "Second: Kick straight", "Second: Kick left", "Second: Kick right"])
	second_action_choice.hide()
	second_timing_choice = _reaction_choice(actions, ["Second timing: Auto", "Second timing: Early", "Second timing: After draw"])
	second_timing_choice.hide()
	kick_preview_label = Label.new()
	kick_preview_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	reaction_panel.add_child(kick_preview_label)
	kick_preview_label.hide()
	kick_preview_mesh = MeshInstance3D.new()
	var preview_material := StandardMaterial3D.new()
	preview_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	preview_material.albedo_color = Color("#f5ce76")
	kick_preview_mesh.material_override = preview_material
	kick_preview_mesh.hide()
	add_child(kick_preview_mesh)
	second_action_choice.item_selected.connect(func(_index: int): _sync_second_action_choice(); _update_pass_timing_control())
	reaction_finish_choice.item_selected.connect(func(_index: int): _update_pass_timing_control())
	reaction_support_choice.item_selected.connect(func(_index: int): _update_pass_timing_control())
	support_line_choice.item_selected.connect(func(_index: int): _update_pass_timing_control())
	guided_preview_button = _button(actions, "NEW LOOK / PREVIEW", _preview_new_defense)
	_reaction_play_button = _button(actions, "PLAY / REPLAY", _start_reaction)
	# Reuse the authoritative Training visual without adding a second physics body.
	var training_ball := preload("res://scenes/ball/rugby_ball.tscn").instantiate()
	reaction_ball = training_ball.get_node("Visual").duplicate() as MeshInstance3D
	training_ball.free()
	add_child(reaction_ball)
	reaction_try_line = MeshInstance3D.new()
	var stripe := BoxMesh.new()
	stripe.size = Vector3(21.0, 0.012, 0.08)
	reaction_try_line.mesh = stripe
	reaction_try_line.material_override = _material(Color("#fff1ce"))
	reaction_try_line.position = Vector3(0, 0.02, DRILL_TRY_LINE)
	add_child(reaction_try_line)

var evidence_start_depth: float = 0.0
var evidence_start_origin: Vector3 = Vector3.ZERO
var evidence_start_defense: Array[Vector3] = []

func _load_reaction() -> void:
	reaction_report_ready = false
	_update_pass_timing_control()
	selected_pass_space = 0.0
	other_pass_space = 0.0
	(reaction_feedback.get_parent() as Control).hide()
	reaction_space_inside.visible = false
	reaction_space_outside.visible = false
	attackers[REACTION_CARRIER].position = Vector3(0, 0.03, 7.0)
	_selected_support().position = Vector3(reaction_lane, 0.03, 11.0 + _original_support_depth(true))
	if phase == THREE_V_TWO_PHASE:
		var spare := _other_support() as RugbyPlayer
		spare.position = Vector3(-reaction_lane, 0.03, 11.0 + _original_support_depth(false) if reaction_finish == 0 else 11.5)
		spare._play_animation(spare._idle_name)
	defenders[REACTION_INSIDE_DEFENDER].position = Vector3(0.0 if phase == TWO_V_ONE_PHASE else -2.5, 0.03, -2.0)
	defenders[REACTION_OUTSIDE_DEFENDER].position = Vector3(2.5, 0.03, -2.0)
	var canonical_frames := _canonical_preview_frames()
	if not canonical_frames.is_empty():
		var pair := _reaction_defenders()
		var points: Array = canonical_frames[0]["defense"]
		if points.size() == pair.size():
			for i in range(pair.size()):
				pair[i].position = _canonical_preview_position(points[i])
	for node in [attackers[REACTION_CARRIER], attackers[REACTION_SUPPORT], defenders[REACTION_INSIDE_DEFENDER], defenders[REACTION_OUTSIDE_DEFENDER]]:
		var player := node as RugbyPlayer
		player._play_animation(player._idle_name)
	evidence_start_origin = attackers[REACTION_CARRIER].position
	evidence_start_depth = _selected_support().position.z - attackers[REACTION_CARRIER].position.z
	evidence_start_defense.clear()
	for opponent in _reaction_defenders():
		evidence_start_defense.append(opponent.position)
	reaction_ball.position = _reaction_hands(attackers[REACTION_CARRIER])
	reaction_lead = -1
	receiver_cut = 0.0
	feedback_catch_defense.clear()
	reaction_release = Vector3.ZERO
	sequential_possession.reset(0)
	second_release_origin = Vector3.ZERO
	second_release_at = -1.0
	second_switch_side = 0.0
	second_kick_recovered_at = -1.0
	first_kick_eligible.clear()
	first_kick_recoverer = null
	first_kick_recovered_at = -1.0
	second_kick_landing = Vector3.ZERO
	second_kick_eligible.clear()
	second_kicker_id = -1
	status.text = _reaction_title() + " | Preview the defense or choose your play"
	_position_camera()

func _deal_defense() -> void:
	if defense_deck.is_empty():
		if phase == TWO_V_ONE_PHASE:
			defense_deck.assign([DefenseLook.PRESS, DefenseLook.HOLD])
		else:
			defense_deck.assign(range(DEFENSE_LABELS.size()))
		defense_deck.shuffle()
		if defense_deck.back() == defense_look:
			defense_deck.push_front(defense_deck.pop_back())
	defense_look = defense_deck.pop_back()

func _preview_new_defense() -> void:
	if not _mobile_playbook_idle():
		return
	if not guided_mode:
		_deal_defense()
	_load_phase(phase)
	previewing_defense = true
	status.text = _reaction_title() + " | Read the first steps"

func _update_defense_preview(delta: float) -> void:
	var time := minf(progress + delta, 1.15)
	var step := time - progress
	progress = time
	var carrier := attackers[REACTION_CARRIER]
	var runner := attackers[REACTION_SUPPORT]
	_reaction_move(carrier, Vector3(0.0, 0.03, 7.0 - 2.75 * progress), step)
	reaction_ball.position = _reaction_hands(carrier)
	var pair := _reaction_defenders()
	_move_reaction_defense(pair, carrier, runner, step, false)
	if progress >= 1.15:
		previewing_defense = false
		for node in [carrier] + pair:
			var player := node as RugbyPlayer
			player._play_animation(player._idle_name)
		status.text = _reaction_title() + " | Pick your response, then play"

func _selected_support() -> Node3D:
	return attackers[EXTRA_SUPPORT] if phase == THREE_V_TWO_PHASE and reaction_lane < 0.0 else attackers[REACTION_SUPPORT]

func _other_support() -> Node3D:
	return attackers[REACTION_SUPPORT] if reaction_lane < 0.0 else attackers[EXTRA_SUPPORT]

func _apply_reaction_choices() -> void:
	reaction_lane = [4.0, -4.0, 0.0][reaction_support_choice.selected]
	reaction_draw = -1.0 if reaction_draw_choice.selected == 0 else 1.0
	reaction_finish = mini(reaction_finish_choice.selected, 3)
	pass_timing = pass_timing_choice.selected if _can_choose_pass_timing() else 0
	support_line = support_line_choice.selected
	if support_line == 5 and (reaction_finish != 0 or is_zero_approx(reaction_lane)):
		support_line = 0


# Canonical pre-play plan; carry remains the default for existing lessons.
var kick_preview_label: Label
var second_action_choice: OptionButton
var second_timing_choice: OptionButton
var second_pass_timing: int = 0

func _second_pass_delay() -> float:
	return [0.45, 0.15, 0.85][clampi(second_pass_timing, 0, 2)]

func _sync_second_action_choice() -> void:
	if not is_instance_valid(second_action_choice):
		return
	var first_id := 2 if reaction_support_choice.selected == 1 else 1
	match second_action_choice.selected:
		1: _configure_second_action(1, 0)
		2: _configure_second_action(2, 3 - first_id)
		3: _configure_second_action(3, 0)
		4: _configure_second_action(3, 3 - first_id)
		5: _configure_second_action(4, 3 - first_id)
		6: _configure_second_action(5, 3 - first_id, 0)
		7: _configure_second_action(5, 3 - first_id, -1)
		8: _configure_second_action(5, 3 - first_id, 1)
		_: _configure_second_action(0, -1)

var planned_second_action: int = 0
var planned_second_receiver: int = -1

var planned_second_kick_direction: int = 0
var second_kick_direction: int = 0

func _configure_second_action(action: int, receiver: int, direction: int = 0) -> void:
	planned_second_kick_direction = clampi(direction, -1, 1)
	planned_second_action = action
	planned_second_receiver = receiver

func _start_reaction() -> void:
	if not guided_mode and not interactive_play_id.is_empty() and interactive_defense_auto and not premium_replay_requested:
		interactive_defense_picture = INTERACTIVE_PICTURES[randi_range(0, INTERACTIVE_PICTURES.size() - 1)]
	if not guided_mode and not interactive_play_id.is_empty():
		defense_look = int({"drift": DefenseLook.DRIFT, "hold": DefenseLook.HOLD, "rush": DefenseLook.BLITZ}.get(interactive_defense_picture, DefenseLook.PRESS))
	elif defense_look < 0:
		_deal_defense()
	premium_replay_requested = false
	_apply_reaction_choices()
	_sync_second_action_choice()
	_load_phase(phase)
	if phase == THREE_V_TWO_PHASE and reaction_finish == 0:
		sequential_possession.reset(0, planned_second_action, planned_second_receiver)
		second_kick_direction = planned_second_kick_direction
	second_pass_timing = second_timing_choice.selected if phase == THREE_V_TWO_PHASE and reaction_finish == 0 and planned_second_action in [1, 2] else 0
	if not guided_mode:
		_capture_free_play_replay()
	iq_attempt = {
		"question_id": "", "question_version": 0, "question": "",
		"phase": phase, "defense": defense_look, "support_lane": reaction_lane,
		"draw": reaction_draw, "finish": reaction_finish, "timing": pass_timing,
		"running_line": support_line, "scissors": _switch_active(),
		"second_action": sequential_possession.second_action, "second_receiver": sequential_possession.second_receiver,
		"second_kick_direction": second_kick_direction, "second_pass_timing": second_pass_timing,
		"first_kick_direction": (-1 if reaction_finish_choice.selected == 4 else (1 if reaction_finish_choice.selected == 5 else 0)) if reaction_finish == 3 else 0,
		"completed": false, "space_samples": []
	}
	if guided_mode:
		var lesson: Dictionary = GUIDED_LESSONS[guided_index]
		iq_attempt["question_id"] = lesson["id"]
		iq_attempt["question_version"] = lesson["version"]
		iq_attempt["question"] = lesson["question"]
		guided_next.hide()
	playing = true
	if live_control_enabled and not guided_mode:
		_activate_live_player(attackers[REACTION_CARRIER] as RugbyPlayer)
	status.text = _reaction_title() + " | Defense steps up"

func _reaction_hands(player: Node3D) -> Vector3:
	return player.position + Vector3(0.25, 1.45, -0.18)

func _switch_active() -> bool:
	return support_line == 5 and reaction_finish == 0 and not is_zero_approx(reaction_lane)

func _pass_release_time() -> float:
	if _switch_active():
		# Release before the closing defender reaches the carrier.
		return 0.95
	if pass_timing == 1:
		return EARLY_RELEASE_TIME
	if pass_timing == 2:
		return RELEASE_TIME
	if phase == THREE_V_TWO_PHASE and defense_look == DefenseLook.BLITZ:
		return EARLY_RELEASE_TIME
	if phase == THREE_V_TWO_PHASE and defense_look in [DefenseLook.PRESS, DefenseLook.HOLD]:
		return 0.95
	if phase == REACTION_PHASE and defense_look == DefenseLook.BLITZ and reaction_finish == 0:
		return EARLY_RELEASE_TIME
	return 1.10 if phase == TWO_V_ONE_PHASE else RELEASE_TIME

func _pass_catch_time() -> float:
	return _pass_release_time() + CATCH_TIME - RELEASE_TIME

func _original_support_depth(receiving: bool) -> float:
	if guided_mode or interactive_play_id.is_empty() or _switch_active() or support_line != 0 or reaction_finish != 0:
		return 0.0
	var frames := _canonical_preview_frames()
	var slot := 1 if receiving else 2
	if frames.is_empty() or frames[0]["attack"].size() <= slot:
		return 0.0
	var origin := _canonical_preview_position(frames[0]["attack"][0])
	var support := _canonical_preview_position(frames[0]["attack"][slot])
	return support.z - origin.z - 4.0


func _original_support_offset(time: float, lane: float, receiving: bool) -> Vector3:
	if guided_mode or interactive_play_id.is_empty() or _switch_active() or support_line != 0:
		return Vector3.ZERO
	var frames := _canonical_preview_frames()
	if frames.size() < 2:
		return Vector3.ZERO
	var slot := 1 if receiving else 2
	if frames[0]["attack"].size() <= slot:
		return Vector3.ZERO
	var sample := clampf(time / maxf(_pass_catch_time(), 0.1), 0.0, 1.0) * float(frames.size() - 1)
	var index := mini(int(floor(sample)), frames.size() - 2)
	var origin := _canonical_preview_position(frames[0]["attack"][slot])
	var point := _canonical_preview_position(frames[index]["attack"][slot]).lerp(_canonical_preview_position(frames[index + 1]["attack"][slot]), sample - float(index))
	var lateral := point.x - origin.x
	return Vector3(lateral * (-1.0 if lane < 0.0 else 1.0), 0, 0)


func _original_carrier_draw(time: float) -> float:
	if guided_mode or interactive_play_id.is_empty() or support_line != 0 or reaction_finish != 0:
		return 0.0
	var frames := _canonical_preview_frames()
	if frames.size() < 2:
		return 0.0
	var sample := clampf(time / maxf(_pass_release_time(), 0.1), 0.0, 1.0) * float(frames.size() - 1)
	var index := mini(int(floor(sample)), frames.size() - 2)
	var origin := _canonical_preview_position(frames[0]["attack"][0])
	var point := _canonical_preview_position(frames[index]["attack"][0]).lerp(_canonical_preview_position(frames[index + 1]["attack"][0]), sample - float(index))
	# Keep the player's chosen draw direction and bound the catalog contribution.
	return minf(absf(point.x - origin.x), 1.5) * signf(reaction_draw)


func _reaction_carrier_at(time: float) -> Vector3:
	if _switch_active():
		return SwitchLine.carrier_at(minf(time, _pass_catch_time()), reaction_lane, _pass_release_time())
	var draw_step := smoothstep(0.32, 1.00, time)
	var outside_step := smoothstep(1.00, RELEASE_TIME, time)
	if phase == TWO_V_ONE_PHASE:
		var release_time := _pass_release_time()
		outside_step = smoothstep(0.92, release_time, time) if release_time > 0.92 else 0.0
	var x := reaction_draw * (2.35 * draw_step - 1.15 * outside_step)
	var z := 7.0 - 2.75 * time
	if reaction_finish == 0:
		z = maxf(z, -0.15)
	elif reaction_finish == 2:
		x += 4.0 * signf(reaction_lane if reaction_lane != 0.0 else -reaction_draw) * smoothstep(0.90, 1.85, time)
	return Vector3(x + _original_carrier_draw(time), 0.03, z)

var defensive_velocity: Dictionary = {}
var defensive_observed_carrier: Node3D
var defensive_pending_carrier: Node3D
var defensive_recognition_at := 0.0
const DEFENSE_RECOGNITION_DELAY := 0.25
const DEFENSE_COMMITMENT_DELAY := 0.45
const DEFENSE_ACCELERATION := 7.0
const DEFENSE_PURSUIT_SPEED := 3.6
const DEFENSE_BLITZ_SPEED := 4.2

func _observe_defensive_carrier(actual: Node3D, pair: Array[Node3D]) -> Node3D:
	if defensive_observed_carrier == null:
		defensive_observed_carrier = actual
	if actual == defensive_observed_carrier:
		defensive_pending_carrier = null
		return actual
	if defensive_pending_carrier != actual:
		defensive_pending_carrier = actual
		var committed := false
		for opponent in pair:
			if opponent.position.distance_to(defensive_observed_carrier.position) <= 3.0:
				committed = true
		var delay := DEFENSE_COMMITMENT_DELAY if committed else DEFENSE_RECOGNITION_DELAY
		if not guided_mode and not free_play_match_intensity:
			delay = 0.60 if committed else 0.35
		defensive_recognition_at = progress + delay
	if progress >= defensive_recognition_at:
		defensive_observed_carrier = actual
		defensive_pending_carrier = null
	return defensive_observed_carrier


# Separate intended destinations, never teleport the actual defenders.
func _space_defensive_targets(targets: Array[Vector3]) -> void:
	if targets.size() != 2:
		return
	if targets[1].x - targets[0].x < 1.45:
		var center := (targets[0].x + targets[1].x) * 0.5
		targets[0].x = center - 0.725
		targets[1].x = center + 0.725


func _select_free_play_intensity(index: int) -> void:
	if not guided_mode:
		free_play_match_intensity = index == 1

func _bounded_defense_move(node: Node3D, target: Vector3, speed: float, step: float) -> void:
	if step <= 0.0:
		return
	var displacement := target - node.position
	displacement.y = 0.0
	var acceleration := DEFENSE_ACCELERATION
	if not guided_mode and free_play_match_intensity:
		acceleration = 8.5
		speed += 0.6
	# Brake before reaching the destination to avoid oscillating around cover slots.
	var arrival_speed := minf(speed, sqrt(2.0 * acceleration * displacement.length()))
	var desired := displacement.limit_length(minf(arrival_speed * step, displacement.length())) / step
	var previous: Vector3 = defensive_velocity.get(node, Vector3.ZERO)
	var velocity := previous.move_toward(desired, acceleration * step).limit_length(speed)
	defensive_velocity[node] = velocity
	_reaction_move(node, node.position + velocity * step, step)
	if not guided_mode:
		var player := node as RugbyPlayer
		if player != null and player._animation_player != null:
			var actual_speed := velocity.length()
			if actual_speed < 0.12:
				player._animation_player.speed_scale = 1.0
				player._play_animation(player._idle_name)
			else:
				player._animation_player.speed_scale = clampf(actual_speed / 3.6, 0.15, 1.5)


func _reaction_move(node: Node3D, target: Vector3, delta: float) -> void:
	var direction := target - node.position
	node.position = target
	if direction.length_squared() > 0.000001:
		var player := node as RugbyPlayer
		player._face_visual_direction(direction, delta)
		player._play_animation("Run")

func _pass_support_at(time: float) -> Vector3:
	return _pass_lane_at(time, reaction_lane, true)


func _nonpass_support_at(time: float, carrier_x: float) -> Vector3:
	if support_line > 0 and support_line < 5:
		return SupportLine.point_at(time, reaction_lane, carrier_x, support_line, _pass_release_time(), reaction_draw)
	return Vector3(carrier_x if reaction_lane == 0.0 else reaction_lane, 0.03, 11.0 - 2.75 * time)

func _pass_lane_at(time: float, lane: float, receiving: bool) -> Vector3:
	if not receiving and _switch_active():
		# Preserve a deeper outside outlet while the receiver crosses inside.
		return Vector3(lane - signf(reaction_lane) * 2.0 * smoothstep(0.0, _pass_catch_time(), time), 0.03, 11.5 - 2.75 * time)
	if receiving and _switch_active():
		return SwitchLine.receiver_at(time, lane, _pass_release_time(), _pass_catch_time())
	# Get depth and width off the carrier's hip before the release.
	var carrier_x := _reaction_carrier_at(minf(time, _pass_release_time())).x
	var adjust := smoothstep(0.4, _pass_release_time(), time)
	var tracking := 0.45 if lane != 0.0 else 1.0
	var width := signf(lane) * 1.75 * adjust
	var x := lane + carrier_x * tracking + width
	var z := 11.0 - 2.75 * time
	if receiving and support_line > 0 and support_line < 5:
		var point := SupportLine.point_at(time, lane, carrier_x, support_line, _pass_release_time(), reaction_draw)
		x = point.x
		z = point.z
	if receiving and time >= _pass_catch_time():
		var exit_time := time - _pass_catch_time()
		x += receiver_cut * smoothstep(0.0, 1.30, exit_time)
		z -= 2.8 * exit_time
	return Vector3(x, 0.03, z + _original_support_depth(receiving)) + _original_support_offset(time, lane, receiving)

func _read_receiver_exit(catch_point: Vector3, pair: Array[Node3D]) -> float:
	# Read both defenders at the catch. Compare two exits upfield.
	var outside_exit := catch_point + Vector3(4.0, 0, -3.0)
	var inside_exit := catch_point + Vector3(-4.0, 0, -3.0)
	var outside_space := INF
	var inside_space := INF
	for opponent in pair:
		outside_space = minf(outside_space, opponent.position.distance_squared_to(outside_exit))
		inside_space = minf(inside_space, opponent.position.distance_squared_to(inside_exit))
	return 4.0 if outside_space >= inside_space else -4.0

var kick_preview_mesh: MeshInstance3D

func _refresh_kick_preview_mesh() -> void:
	if not is_instance_valid(kick_preview_mesh):
		return
	kick_preview_mesh.visible = _is_reaction_phase() and not playing and not previewing_defense and not reaction_report_ready and ribbons.visible
	if not kick_preview_mesh.visible:
		return
	var points := _planned_kick_preview()
	kick_preview_mesh.visible = not points.is_empty()
	if points.is_empty():
		return
	var geometry := ImmediateMesh.new()
	geometry.surface_begin(Mesh.PRIMITIVE_LINES)
	for i in range(points.size() - 1):
		geometry.surface_add_vertex(points[i])
		geometry.surface_add_vertex(points[i + 1])
	var landing := points[points.size() - 1]
	for i in range(24):
		var angle := TAU * float(i) / 24.0
		var next := TAU * float(i + 1) / 24.0
		geometry.surface_add_vertex(landing + Vector3(cos(angle), 0, sin(angle)))
		geometry.surface_add_vertex(landing + Vector3(cos(next), 0, sin(next)))
	geometry.surface_end()
	kick_preview_mesh.mesh = geometry

func _planned_kick_preview() -> PackedVector3Array:
	var previous := Vector4(reaction_lane, reaction_draw, reaction_finish, pass_timing)
	var previous_line := support_line
	_apply_reaction_choices()
	var points := PackedVector3Array()
	var origin := Vector3.ZERO
	var direction := 0
	var active := false
	if reaction_finish == 3:
		origin = _reaction_carrier_at(KICK_RELEASE_TIME)
		direction = -1 if reaction_finish_choice.selected == 4 else (1 if reaction_finish_choice.selected == 5 else 0)
		active = true
	elif phase == THREE_V_TWO_PHASE and reaction_finish == 0 and second_action_choice.selected in [6, 7, 8]:
		origin = _pass_support_at(_pass_catch_time()) + Vector3(0, 0, -3.2 * 0.45)
		direction = -1 if second_action_choice.selected == 7 else (1 if second_action_choice.selected == 8 else 0)
		active = true
	if active:
		var landing := _directional_kick_landing(origin, direction)
		for i in range(17):
			var t := float(i) / 16.0
			var point := origin.lerp(landing, t)
			point.y += sin(t * PI) * 3.0
			points.append(point)
	reaction_lane = previous.x
	reaction_draw = previous.y
	reaction_finish = int(previous.z)
	pass_timing = int(previous.w)
	support_line = previous_line
	return points

func _kick_preview_label() -> String:
	var points := _planned_kick_preview()
	if points.is_empty():
		return ""
	var offset := points[16] - points[0]
	var direction := "LEFT" if offset.x < -0.1 else ("RIGHT" if offset.x > 0.1 else "STRAIGHT")
	return "Planned kick: %s | %.0f m forward | %.0f m lateral | landing estimate" % [direction, -offset.z, absf(offset.x)]

func _reaction_comparison_key() -> Vector4i:
	var variant := reaction_finish + 4 * pass_timing + 16 * support_line
	if reaction_finish == 3:
		variant += 128 * (int(iq_attempt.get("first_kick_direction", 0)) + 1)
	elif phase == THREE_V_TWO_PHASE and reaction_finish == 0:
		variant += 128 * (sequential_possession.second_action * 4 + sequential_possession.second_receiver + 1)
		variant += 4096 * (second_kick_direction + 1 if sequential_possession.second_action == 5 else 0)
		variant += 16384 * second_pass_timing
	return Vector4i(phase, int(reaction_lane), int(reaction_draw), variant)

func _kick_landing() -> Vector3:
	var origin := _reaction_carrier_at(KICK_RELEASE_TIME)
	var direction := -1 if reaction_finish_choice.selected == 4 else (1 if reaction_finish_choice.selected == 5 else 0)
	return _directional_kick_landing(origin, direction)

func _directional_kick_landing(origin: Vector3, direction: int) -> Vector3:
	return Vector3(origin.x + clampi(direction, -1, 1) * 5.0, 0.25, origin.z - SECOND_KICK_DISTANCE)

# Resolve stable possession identities independently of the selected running lane.
func _possession_player(identity: int) -> Node3D:
	match identity:
		0: return attackers[REACTION_CARRIER]
		1: return attackers[REACTION_SUPPORT]
		2:
			if phase == THREE_V_TWO_PHASE:
				return attackers[EXTRA_SUPPORT]
	return null

# Advance a planned second pass only after the first catch and a live carrier.
# The arena movement layer supplies the release and catch gates.
func _advance_second_transfer(release_ready: bool, catch_ready: bool) -> void:
	if phase != THREE_V_TWO_PHASE or sequential_possession.stopped:
		return
	if release_ready and sequential_possession.can_release_second():
		sequential_possession.release_second()
	elif catch_ready and sequential_possession.transfers == 1 and sequential_possession.pending_receiver >= 0:
		sequential_possession.receive(sequential_possession.pending_receiver)

var second_release_origin := Vector3.ZERO
var second_release_at := -1.0
var second_switch_side := 0.0
var second_kick_landing := Vector3.ZERO
var second_kick_eligible: Array[int] = []
var second_kicker_id: int = -1
var second_kick_recovered_at: float = -1.0
var first_kick_eligible: Array[Node3D] = []
var first_kick_recoverer: Node3D = null
var first_kick_recovered_at := -1.0

func _capture_second_kick_eligibility(kicker: Node3D) -> void:
	second_kick_eligible.clear()
	second_kicker_id = -1
	for identity in range(3):
		var attacker := _possession_player(identity)
		if attacker == kicker:
			second_kicker_id = identity
		if attacker == kicker or attacker.position.z >= kicker.position.z:
			second_kick_eligible.append(identity)

func _advance_second_kick(step: float, pair: Array[Node3D]) -> String:
	var flight := clampf((progress - second_release_at) / SECOND_KICK_FLIGHT, 0.0, 1.0)
	var rolling_target := _scripted_kick_roll(second_release_origin, second_kick_landing, progress - second_release_at - SECOND_KICK_FLIGHT)
	var ground := Vector3(rolling_target.x, 0.03, rolling_target.z)
	for identity in range(3):
		var attacker := _possession_player(identity)
		if identity in second_kick_eligible:
			_reaction_move(attacker, attacker.position.move_toward(ground, 5.4 * step), step)
		else:
			var retreat := attacker.position + Vector3(0, 0, 3.2 * step)
			_reaction_move(attacker, retreat, step)
	if second_kicker_id >= 0:
		var kicker := _possession_player(second_kicker_id)
		for identity in range(3):
			if identity not in second_kick_eligible and kicker.position.z <= _possession_player(identity).position.z:
				second_kick_eligible.append(identity)
	for defender in pair:
		_reaction_move(defender, defender.position.move_toward(ground, 5.4 * step), step)
	var previous_ball_position := reaction_ball.position
	reaction_ball.position = second_release_origin.lerp(second_kick_landing, flight) + Vector3(0, sin(flight * PI) * 3.0, 0) if flight < 1.0 else rolling_target
	_rotate_reaction_ball_travel(previous_ball_position)
	if flight < 1.0:
		return ""
	var best := 1.0
	var winner := -1
	for identity in range(3):
		if identity not in second_kick_eligible:
			continue
		var distance := _possession_player(identity).position.distance_to(ground)
		if distance < best:
			best = distance
			winner = identity
	for defender in pair:
		if defender.position.distance_to(ground) <= best:
			sequential_possession.concede_second_kick()
			return _reaction_title() + " | Defense recovered kick"
	if winner >= 0:
		sequential_possession.recover_second_kick(winner)
		reaction_ball.position = _reaction_hands(_possession_player(winner))
		second_kick_recovered_at = progress
		status.text = _reaction_title() + " | Attack recovered kick — reconnect"
	return ""

func _move_connected_second_defense(pair: Array[Node3D], carrier: Node3D, threat: Node3D, step: float) -> void:
	carrier = _observe_defensive_carrier(carrier, pair)
	# Reassign the primary tackler from observed possession, not planned decisions.
	var lead := 0 if pair[0].position.distance_squared_to(carrier.position) <= pair[1].position.distance_squared_to(carrier.position) else 1
	var cover := 1 - lead
	var side := -1.0 if cover == 0 else 1.0
	var targets: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
	targets[lead] = carrier.position
	targets[cover] = carrier.position + Vector3(side * 2.5, 0, -0.75)
	if threat != carrier and defense_look == DefenseLook.PRESS:
		targets[cover].x = lerpf(targets[cover].x, threat.position.x, 0.6)
	var speeds: Array[float] = [DEFENSE_PURSUIT_SPEED, DEFENSE_PURSUIT_SPEED]
	match defense_look:
		DefenseLook.BLITZ:
			targets[cover] = carrier.position + Vector3(side * 0.73, 0, 0)
			speeds = [DEFENSE_BLITZ_SPEED, DEFENSE_BLITZ_SPEED]
		DefenseLook.DRIFT:
			targets[lead] = carrier.position + Vector3(side * 0.6, 0, -0.4)
			targets[cover] = carrier.position + Vector3(side * 3.5, 0, -1.0)
			if threat != carrier:
				targets[cover].x = lerpf(targets[cover].x, threat.position.x, 0.6)
		DefenseLook.HOLD:
			targets[cover].z -= 1.0
			speeds[cover] = 3.2
	_space_defensive_targets(targets)
	for i in range(2):
		_bounded_defense_move(pair[i], targets[i], speeds[i], step)

func _update_second_reaction(delta: float) -> void:
	var deadline := second_release_at + SECOND_KICK_CHASE_LIMIT if sequential_possession.kick_in_flight else 5.25
	if second_kick_recovered_at >= 0.0:
		deadline = second_kick_recovered_at + 2.0
	var step := minf(delta, maxf(0.0, deadline - progress))
	progress += step
	var pair := _reaction_defenders()
	var first := _selected_support()
	var target := _possession_player(sequential_possession.second_receiver)
	if target == null and sequential_possession.second_action == 0:
		target = first
	if target == null:
		sequential_possession.stop()
		playing = false
		return
	if sequential_possession.kick_in_flight:
		var kick_outcome := _advance_second_kick(step, pair)
		if kick_outcome.is_empty() and sequential_possession.kick_in_flight and progress >= deadline:
			kick_outcome = _reaction_title() + " | Kick unrecovered"
		if not kick_outcome.is_empty():
			playing = false
			sequential_possession.stop()
			for node in [_possession_player(0), _possession_player(1), _possession_player(2)] + pair:
				var player := node as RugbyPlayer
				player._play_animation(player._idle_name)
			status.text = kick_outcome
			_show_reaction_feedback(kick_outcome, first, pair)
		return
	var current := _possession_player(sequential_possession.carrier)
	var moving_carrier := current if current != null else first
	var dummy: bool = sequential_possession.second_action == 4
	var dummy_elapsed := progress - _pass_catch_time()
	var selling_dummy := dummy and dummy_elapsed >= 0.2 and dummy_elapsed < 0.55
	var switching: bool = sequential_possession.second_action == 3 and sequential_possession.transfers == 1
	if switching and is_zero_approx(second_switch_side):
		second_switch_side = -1.0 if target.position.x < first.position.x else 1.0
	var speed := 2.2 if selling_dummy else (4.2 if dummy and dummy_elapsed >= 0.55 else 4.2)
	_reaction_move(moving_carrier, moving_carrier.position + Vector3(0, 0, -speed * step), step)
	var active: Array[Node3D] = [_possession_player(0), _possession_player(1), _possession_player(2)]
	var channels := _support_realign_targets(moving_carrier, active)
	for teammate in channels:
		var depth: Vector3 = channels[teammate]
		if switching:
			if teammate == target:
				depth = first.position + Vector3(-second_switch_side * 2.0, 0, 2.0)
			else:
				depth = first.position + Vector3(second_switch_side * 3.0, 0, 2.0)
		_reaction_move(teammate, teammate.position.move_toward(depth, 4.5 * step), step)
	var read_target := moving_carrier
	if selling_dummy and defense_look in [DefenseLook.PRESS, DefenseLook.DRIFT] and moving_carrier.position.distance_to(target.position) <= 5.0:
		# A credible support threat can draw cover; blitz and hold stay committed.
		read_target = target
	_move_connected_second_defense(pair, moving_carrier, read_target, step)
	var outcome := ""
	if current != null:
		for opponent in pair:
			if opponent.position.distance_to(current.position) < TOUCH_DISTANCE:
				outcome = _reaction_title() + " | Carrier touched"
				break
		if outcome.is_empty() and current.position.z <= DRILL_TRY_LINE:
			outcome = _reaction_title() + " | Try"
	if outcome.is_empty() and second_kick_recovered_at < 0.0 and sequential_possession.second_action == 5 and progress >= _pass_catch_time() + 0.45 and sequential_possession.release_second_kick():
		second_release_origin = _reaction_hands(first)
		second_release_at = progress
		second_kick_landing = _directional_kick_landing(first.position, second_kick_direction)
		_capture_second_kick_eligibility(first)
		return
	var switch_crossed: bool = not switching or (target.position.x - first.position.x) * second_switch_side <= -0.5
	if outcome.is_empty() and sequential_possession.can_release_second() and switch_crossed and progress >= _pass_catch_time() + (_second_pass_delay() if not switching else 0.45) and target.position.z >= first.position.z + 0.5:
		second_release_origin = _reaction_hands(first)
		second_release_at = progress
		_advance_second_transfer(true, false)
	if sequential_possession.pending_receiver >= 0:
		var flight := clampf((progress - second_release_at) / 0.37, 0.0, 1.0)
		reaction_ball.position = second_release_origin.lerp(_reaction_hands(target), flight)
		if flight >= 1.0:
			_advance_second_transfer(false, true)
	elif sequential_possession.carrier >= 0:
		reaction_ball.position = _reaction_hands(_possession_player(sequential_possession.carrier))
	if outcome.is_empty() and progress >= deadline:
		outcome = _reaction_title() + " | Time expired"
	if not outcome.is_empty():
		playing = false
		sequential_possession.stop()
		for node in [_possession_player(0), _possession_player(1), _possession_player(2)] + pair:
			var player := node as RugbyPlayer
			player._play_animation(player._idle_name)
		status.text = outcome + " | " + _defense_label(defense_look)
		_show_reaction_feedback(outcome, _possession_player(0), pair)

func _first_kick_chasers() -> Array[Node3D]:
	var active: Array[Node3D] = [attackers[REACTION_CARRIER], _selected_support()]
	if phase == THREE_V_TWO_PHASE:
		active.append(_other_support())
	return active

func _move_first_kick_chaser(player: Node3D, kicker: Node3D, landing: Vector3, step: float) -> void:
	if player in first_kick_eligible:
		_reaction_move(player, player.position.move_toward(landing, 5.4 * step), step)
	else:
		_reaction_move(player, player.position + Vector3(0, 0, 3.2 * step), step)
		if kicker.position.z <= player.position.z:
			first_kick_eligible.append(player)

func _support_realign_targets(carrier: Node3D, active: Array[Node3D]) -> Dictionary:
	var support: Array[Node3D] = []
	for player in active:
		if player != null and player != carrier:
			support.append(player)
	var targets := {}
	if support.size() == 2:
		# Preserve lateral order, even when both players start on one side.
		if support[0].position.x > support[1].position.x:
			support.reverse()
		targets[support[0]] = carrier.position + Vector3(-3.0, 0, 2.0)
		targets[support[1]] = carrier.position + Vector3(3.0, 0, 2.0)
	elif support.size() == 1:
		var side := -1.0 if support[0].position.x < carrier.position.x else 1.0
		targets[support[0]] = carrier.position + Vector3(side * 3.0, 0, 2.0)
	return targets

func _continue_first_kick(delta: float) -> void:
	var step := minf(delta, maxf(0.0, first_kick_recovered_at + 2.0 - progress))
	progress += step
	var carrier := first_kick_recoverer
	var pair := _reaction_defenders()
	_reaction_move(carrier, carrier.position + Vector3(0, 0, -3.2 * step), step)
	var active := _first_kick_chasers()
	var channels := _support_realign_targets(carrier, active)
	for teammate in channels:
		var target: Vector3 = channels[teammate]
		_reaction_move(teammate, teammate.position.move_toward(target, 4.5 * step), step)
	for defender in pair:
		_reaction_move(defender, defender.position.move_toward(carrier.position, 5.4 * step), step)
	reaction_ball.position = _reaction_hands(carrier)
	var outcome := ""
	for defender in pair:
		if defender.position.distance_to(carrier.position) < TOUCH_DISTANCE:
			outcome = _reaction_title() + " | Carrier touched"
			break
	if outcome.is_empty() and carrier.position.z <= DRILL_TRY_LINE:
		outcome = _reaction_title() + " | Try"
	if outcome.is_empty() and progress >= first_kick_recovered_at + 2.0:
		outcome = _reaction_title() + " | Time expired"
	if not outcome.is_empty():
		playing = false
		sequential_possession.stop()
		for node in active + pair:
			var player := node as RugbyPlayer
			player._play_animation(player._idle_name)
		status.text = outcome
		_show_reaction_feedback(outcome, carrier, pair)

func _update_reaction(delta: float) -> void:
	if first_kick_recoverer != null:
		_continue_first_kick(delta)
		return
	if phase == THREE_V_TWO_PHASE and reaction_finish == 0 and sequential_possession.transfers >= 1 and (sequential_possession.can_release_second() or sequential_possession.pending_receiver >= 0 or sequential_possession.transfers == 2 or sequential_possession.second_action in [0, 4, 5]):
		_update_second_reaction(delta)
		return
	var duration := REACTION_DURATION if reaction_finish == 3 else 5.25
	var time := minf(progress + delta, duration)
	var step := time - progress
	progress = time
	var carrier := attackers[REACTION_CARRIER]
	var runner := _selected_support()
	var chasing := reaction_finish == 3 and progress >= KICK_RELEASE_TIME
	if chasing and first_kick_eligible.is_empty():
		sequential_possession.release_first_kick()
		for attacker in _first_kick_chasers():
			if attacker == carrier or attacker.position.z >= carrier.position.z:
				first_kick_eligible.append(attacker)
	if chasing:
		var landing := _kick_landing()
		landing.y = 0.03
		_reaction_move(carrier, carrier.position.move_toward(landing, 5.4 * step), step)
	else:
		_reaction_move(carrier, _reaction_carrier_at(time), step)

	var pair := _reaction_defenders()
	if reaction_finish == 0:
		if time >= _pass_catch_time() and receiver_cut == 0.0:
			feedback_catch_point = _pass_support_at(_pass_catch_time())
			feedback_catch_defense.assign(pair.map(func(opponent: Node3D): return opponent.position))
			receiver_cut = _read_receiver_exit(feedback_catch_point, pair)
		_reaction_move(runner, _pass_support_at(time), step)
	elif chasing:
		var landing := _kick_landing()
		landing.y = 0.03
		_move_first_kick_chaser(runner, carrier, landing, step)
	else:
		_reaction_move(runner, _nonpass_support_at(time, carrier.position.x), step)

	if phase == THREE_V_TWO_PHASE:
		var spare := _other_support()
		if reaction_finish == 0:
			_reaction_move(spare, _pass_lane_at(time, -reaction_lane, false), step)
		elif chasing:
			var landing := _kick_landing()
			landing.y = 0.03
			_move_first_kick_chaser(spare, carrier, landing, step)
		else:
			_reaction_move(spare, Vector3(-reaction_lane, 0.03, 11.5 - 2.75 * time), step)
	_move_reaction_defense(pair, carrier, runner, step, time >= _pass_catch_time() and reaction_finish == 0)

	var release_time := KICK_RELEASE_TIME if reaction_finish == 3 else _pass_release_time()
	if progress >= release_time and reaction_finish in [0, 3]:
		if reaction_release == Vector3.ZERO:
			reaction_release = _reaction_carrier_at(release_time) + Vector3(0.25, 1.45, -0.18)
			if phase == THREE_V_TWO_PHASE and reaction_finish == 0:
				selected_pass_space = _receiver_clearance(runner.position, pair)
				other_pass_space = _receiver_clearance(_other_support().position, pair)
		if reaction_finish == 0:
			var flight := clampf((time - _pass_release_time()) / (_pass_catch_time() - _pass_release_time()), 0.0, 1.0)
			reaction_ball.position = reaction_release.lerp(_reaction_hands(runner), flight)
		else:
			var flight := clampf((time - release_time) / KICK_FLIGHT_TIME, 0.0, 1.0)
			var landing := _kick_landing()
			var previous_ball_position := reaction_ball.position
			reaction_ball.position = reaction_release.lerp(landing, flight) + Vector3.UP * sin(PI * flight) if flight < 1.0 else _scripted_kick_roll(reaction_release, landing, time - release_time - KICK_FLIGHT_TIME)
			_rotate_reaction_ball_travel(previous_ball_position)
	else:
		reaction_ball.position = _reaction_hands(carrier)

	# Fixed field coordinates and planar distances; raw evidence, not a reachable-space score.
	if not iq_attempt.is_empty():
		var positions: Array[Vector3] = []
		for opponent in pair:
			positions.append(opponent.position)
		var sample := {"time": time, "carrier": carrier.position, "support": runner.position,
			"defenders": positions, "ball": reaction_ball.position,
			"released": reaction_release != Vector3.ZERO}
		if phase == THREE_V_TWO_PHASE:
			sample["other_support"] = _other_support().position
		iq_attempt["space_samples"].append(sample)

	var outcome := ""
	var ball_carrier: Node3D = carrier
	if reaction_finish == 0 and time >= _pass_release_time():
		var receiver_id := 2 if phase == THREE_V_TWO_PHASE and reaction_lane < 0.0 else 1
		if sequential_possession.transfers == 0 and sequential_possession.carrier == 0:
			sequential_possession.release(receiver_id)
		if time >= _pass_catch_time() and sequential_possession.pending_receiver == receiver_id:
			sequential_possession.receive(receiver_id)
		ball_carrier = runner if sequential_possession.carrier == receiver_id else null
	elif reaction_finish == 3 and time >= KICK_RELEASE_TIME:
		ball_carrier = null
	if ball_carrier:
		for opponent in pair:
			if opponent.position.distance_to(ball_carrier.position) < TOUCH_DISTANCE:
				outcome = _reaction_title() + " | Receiver touched" if ball_carrier == runner else _reaction_title() + " | Carrier touched"
				break
		if outcome.is_empty() and ball_carrier.position.z <= DRILL_TRY_LINE:
			outcome = _reaction_title() + " | Try"

	if chasing and time >= KICK_RELEASE_TIME + KICK_FLIGHT_TIME:
		var attack_gap := INF
		var recoverer: Node3D = null
		for attacker in first_kick_eligible:
			var gap := attacker.position.distance_to(reaction_ball.position)
			if gap < attack_gap:
				attack_gap = gap
				recoverer = attacker
		var defense_gap := INF
		for opponent in pair:
			defense_gap = minf(defense_gap, opponent.position.distance_to(reaction_ball.position))
		if minf(attack_gap, defense_gap) < 0.75:
			if attack_gap < defense_gap and recoverer != null:
				var identity := 0 if recoverer == carrier else (2 if phase == THREE_V_TWO_PHASE and recoverer == _possession_player(2) else 1)
				sequential_possession.recover_second_kick(identity)
				first_kick_recoverer = recoverer
				first_kick_recovered_at = progress
				reaction_ball.position = _reaction_hands(recoverer)
				status.text = _reaction_title() + " | Attack recovered kick — reconnect"
				return
			sequential_possession.concede_second_kick()
			outcome = _reaction_title() + " | Defense recovered kick"
	if outcome.is_empty() and progress >= duration:
		outcome = _reaction_title() + " | Time expired"
	if progress >= duration or not outcome.is_empty():
		playing = false
		sequential_possession.stop()
		if phase == THREE_V_TWO_PHASE:
			var spare := _other_support() as RugbyPlayer
			spare._play_animation(spare._idle_name)
		for node in [carrier, runner] + pair:
			var player := node as RugbyPlayer
			player._play_animation(player._idle_name)
		status.text = _reaction_title() + " | Replay or change your choices" if outcome.is_empty() else outcome
		status.text += " | " + _defense_label(defense_look)
		_show_reaction_feedback(outcome, carrier, pair)

func _move_reaction_defense(pair: Array[Node3D], carrier: Node3D, runner: Node3D, step: float, caught: bool, live: bool = false) -> void:
	if not live:
		var observed := _observe_defensive_carrier(runner if caught else carrier, pair)
		caught = caught and observed == runner
	var carrier_pos := carrier.position
	if phase == TWO_V_ONE_PHASE:
		_move_single_defender(pair[0], carrier, runner, step, caught, live)
		return
	var line_z := (pair[0].position.z + pair[1].position.z) * 0.5
	if reaction_lead < 0 and carrier_pos.z - line_z <= 4.57:
		reaction_lead = 0 if pair[0].position.distance_squared_to(carrier_pos) <= pair[1].position.distance_squared_to(carrier_pos) else 1
	var lead := maxi(reaction_lead, 0)
	var cover_side := -1.0 if lead == 1 else 1.0
	var targets: Array[Vector3] = []
	var speeds: Array[float] = []
	for i in range(2):
		var side := -1.0 if i == 0 else 1.0
		var target := Vector3(side * 2.5, 0.03, 2.2)
		var speed := DEFENSE_BLITZ_SPEED if defense_look == DefenseLook.BLITZ else DEFENSE_PURSUIT_SPEED
		match defense_look:
			DefenseLook.PRESS:
				if i == lead:
					target = carrier_pos
				else:
					target.x = cover_side * 4.0 if phase == THREE_V_TWO_PHASE else lerpf(carrier_pos.x, runner.position.x, 0.55)
			DefenseLook.BLITZ:
				target = carrier_pos + Vector3(side * 0.73, 0.0, 0.0)
				speed = DEFENSE_BLITZ_SPEED
			DefenseLook.DRIFT:
				target.x = side * 2.5 + maxf(0.0, carrier_pos.x) * 0.45 + 2.1
				target.z = 0.8
				if carrier_pos.z <= 2.7 and i == 0:
					target = carrier_pos
			DefenseLook.HOLD:
				if i == 0:
					target = carrier_pos
					speed = DEFENSE_PURSUIT_SPEED
				else:
					target = Vector3(4.2, 0.03, -3.0)
					speed = DEFENSE_PURSUIT_SPEED

		if not guided_mode and not interactive_play_id.is_empty() and not caught:
			match interactive_defense_picture:
				"compressed": target = Vector3(carrier_pos.x + side * 1.25, 0.03, carrier_pos.z - 1.0)
				"wide": target = Vector3(carrier_pos.x + side * 4.0, 0.03, carrier_pos.z - 1.0)
				"dogleg": target = Vector3(carrier_pos.x + side * 2.5, 0.03, carrier_pos.z - (2.5 if i == 0 else 0.5))
		if caught:
			var offset := -signf(receiver_cut) * 1.4 if i == lead else 0.0
			target = runner.position + Vector3(offset, 0, -0.75 if i != lead else 0.0)
		elif not live and not previewing_defense and reaction_finish == 2 and i == lead and progress >= RELEASE_TIME and progress < CATCH_TIME:
			target.x = lerpf(target.x, runner.position.x, 0.45)
		elif not live and not previewing_defense and reaction_finish == 3 and progress >= KICK_RELEASE_TIME:
			target = _kick_landing()
			target.y = 0.03
			speed = DEFENSE_PURSUIT_SPEED
		targets.append(target)
		speeds.append(speed)

	_space_defensive_targets(targets)
	for i in range(2):
		_bounded_defense_move(pair[i], targets[i], speeds[i], step)

func _move_single_defender(opponent: Node3D, carrier: Node3D, runner: Node3D, step: float, caught: bool, live: bool = false) -> void:
	var target := carrier.position
	var speed := DEFENSE_PURSUIT_SPEED
	if defense_look == DefenseLook.HOLD and not caught:
		target.x = lerpf(carrier.position.x, runner.position.x, 0.6)
		target.z = minf(0.1, carrier.position.z)
		speed = DEFENSE_PURSUIT_SPEED
		if carrier.position.distance_to(opponent.position) < 2.0:
			target = carrier.position
	if caught:
		target = runner.position
	elif not live and not previewing_defense and reaction_finish == 3 and progress >= KICK_RELEASE_TIME:
		target = _kick_landing()
		target.y = 0.03
		speed = DEFENSE_PURSUIT_SPEED
	_bounded_defense_move(opponent, target, speed, step)

func _show_reaction_feedback(outcome: String, carrier: Node3D, pair: Array[Node3D]) -> void:
	reaction_report_ready = true
	# Use the choices snapped at Play even if a selector changed during the rep.
	var support_text := "Outside support" if reaction_lane > 0.0 else ("Inside support" if reaction_lane < 0.0 else "Support behind")
	var draw_text := "paired scissors draw" if _switch_active() else ("inside draw" if reaction_draw < 0.0 else "outside draw")
	var finish_text := ["pass", "run", "dummy", "kick and chase"][reaction_finish] as String
	if reaction_finish == 0:
		finish_text = "Switch / Scissors" if _switch_active() else PASS_TIMING_NAMES[pass_timing]
		if reaction_release != Vector3.ZERO:
			finish_text += " · %.2f s" % _pass_release_time()
	var defense_read := "Selected defensive picture: " + _defense_label(defense_look) + ". Watch how the defenders move and where the space opens."
	var attack_read := ""
	var focus := carrier.position
	var defense_positions: Array[Vector3] = []
	defense_positions.assign(pair.map(func(opponent: Node3D): return opponent.position))
	var phase_text := "at the finish"
	var retry := ""
	var result := outcome.get_slice(" | ", 1).to_lower()
	if outcome.is_empty():
		result = "time ran out"
	if reaction_finish == 0:
		if reaction_release == Vector3.ZERO:
			attack_read = "Carrier was touched before the pass left his hands." if result == "carrier touched" else "The pass never left the carrier’s hands."
			phase_text = "when the carrier was stopped"
			retry = "Change the draw or support channel and compare when the defender commits."
		elif progress < _pass_catch_time():
			attack_read = "The pass left the carrier’s hands but had yet to reach support."
			retry = "Check how much depth the receiver has when the ball leaves."
		else:
			focus = feedback_catch_point
			defense_positions = feedback_catch_defense
			phase_text = "at the catch"
			var exit := ("inside" if reaction_lane > 0.0 else "outside") if _switch_active() else ("outside" if receiver_cut > 0.0 else "inside")
			attack_read = "Pass reached support. The receiver cut %s and %s." % [
				exit, "scored untouched" if result == "try" else ("was touched by cover" if result == "receiver touched" else "ran out of time")]
			retry = "Replay with different support to see how the catch point changes the space after the pass."
	elif reaction_finish == 3:
		attack_read = ("Carrier was touched before the kick." if result == "carrier touched" else "The kick was not released.") if reaction_release == Vector3.ZERO else "The kick was released. Result: %s." % result
		if reaction_release != Vector3.ZERO:
			focus = _kick_landing()
		retry = "Change the support channel to change where the kick lands, then compare who gets there first."
	else:
		attack_read = "The carrier kept the ball and %s." % ("scored untouched" if result == "try" else ("was touched" if result == "carrier touched" else "ran out of time"))
		retry = "Compare this carry with a pass using the same draw to see when cover commits."

	var inside_gap := _reaction_channel_gap(focus, -4.0, defense_positions)
	var outside_gap := _reaction_channel_gap(focus, 4.0, defense_positions)
	var wider := "similar clearance inside and outside"
	if absf(inside_gap - outside_gap) >= 0.3:
		wider = "more room inside" if inside_gap > outside_gap else "more room outside"
	if not _switch_active() and reaction_lane > 0.0 and reaction_draw > 0.0:
		attack_read = "The carrier drew toward the outside support channel. " + attack_read
	# Keep the replay recommendation tied to the actual execution, not just the outcome.
	if _switch_active():
		retry = "Keep the defensive picture fixed. Compare the scissors with a straight support line; watch the receiver's depth and the space at the catch."
	elif reaction_finish == 0 and reaction_release == Vector3.ZERO:
		retry = "Come on, give your support a chance. Replay with an early pass and compare whether the ball leaves before contact."
	elif reaction_finish == 0 and progress < _pass_catch_time():
		retry = "You got the ball away. Now check the receiver's depth and timing; replay with the same defense."
	elif reaction_finish == 0 and phase == THREE_V_TWO_PHASE:
		retry = "Keep that defensive picture. Compare the other support runner and watch the clearance at release and catch."
	elif reaction_finish == 0 and phase == TWO_V_ONE_PHASE and defense_look == DefenseLook.HOLD:
		retry = "Now compare a carry against the same defense. Watch whether the defender leaves the carrier a usable gap."
	var key := _reaction_comparison_key()
	if not reaction_reviews.has(key):
		reaction_reviews[key] = {}
	var results: Dictionary = reaction_reviews[key]
	results[defense_look] = result
	var comparison := PackedStringArray()
	for look in range(DEFENSE_LABELS.size()):
		if results.has(look):
			comparison.append("%s — %s" % [_defense_label(look), results[look]])
	var comparison_text := ""
	if comparison.size() > 1:
		comparison_text = "\nSame attack so far: " + "; ".join(comparison)
	var won := result in ["try", "attack recovered kick"]
	var outcome_title := "TRY SCORED" if result == "try" else ("KICK RECOVERED" if result == "attack recovered kick" else ("PASS SHUT DOWN" if reaction_finish == 0 and reaction_release == Vector3.ZERO else result.to_upper()))
	var outcome_color := "#63de9a" if won else "#ff827a"
	var best_side := "EVEN" if absf(inside_gap - outside_gap) < 0.3 else ("INSIDE" if inside_gap > outside_gap else "OUTSIDE")
	var space_sentence := wider.capitalize() + " — look for a way to use it."
	var next_action := retry
	var iq_message := attack_read + " The result alone does not tell us whether that was the best decision."
	if phase == THREE_V_TWO_PHASE and not _switch_active():
		iq_message = attack_read + " " + _three_on_two_read(result) + " The result alone does not tell us whether that was the best decision."
	if not iq_attempt.is_empty():
		iq_attempt["completed"] = true
		iq_attempt["outcome"] = result
		iq_attempt["released"] = reaction_release != Vector3.ZERO
		iq_attempt["catch_evidence"] = reaction_finish == 0 and progress >= _pass_catch_time() and not feedback_catch_defense.is_empty()
		iq_attempt["elapsed_seconds"] = progress
		iq_attempt["sampled_inside_clearance"] = inside_gap
		iq_attempt["sampled_outside_clearance"] = outside_gap
		iq_attempt["clearance_reference"] = phase_text
	var coaching := _coaching_delivery(result, reaction_finish, reaction_release != Vector3.ZERO, reaction_finish == 0 and progress >= _pass_catch_time() and not feedback_catch_defense.is_empty(), _switch_active())
	if phase != TWO_V_ONE_PHASE and phase != THREE_V_TWO_PHASE and defense_look == DefenseLook.DRIFT and not _switch_active():
		var line_advice := "Run square and make the defenders commit before changing the angle."
		match support_line:
			2:
				line_advice = "Use the inside angle when the defense drifts outward."
			3:
				line_advice = "Challenge the outside shoulder without running your support out of room."
			4:
				line_advice = "Hold your width and give the carrier room to threaten the line."
		defense_read = "The defense started with a drift. Watch how the defenders move as you attack."
		if reaction_finish == 0 and reaction_release == Vector3.ZERO and result == "carrier touched":
			iq_message = "The carrier was stopped before the pass. Change the timing so your support can attack."
			coaching = "Come on, give your teammate a chance. " + line_advice
			next_action = "Have another go with Early Pass against the same defense."
		elif reaction_finish == 0 and progress >= _pass_catch_time() and not feedback_catch_defense.is_empty():
			iq_message = attack_read
			coaching = ("Well played, you connected and scored! " if result == "try" else "You connected with your support. Now work on creating room for the receiver. ") + line_advice
			next_action = "Have another go. Compare a different running line against the same defense."
		else:
			coaching += " With equal numbers, create the opening. " + line_advice

	if phase == THREE_V_TWO_PHASE and defense_look == DefenseLook.PRESS and not _switch_active():
		defense_read = "The defense started with pressure on the carrier and cover outside. Watch how the defenders move as you attack."
		if reaction_finish == 0 and reaction_release == Vector3.ZERO and result == "carrier touched":
			iq_message = "Three against two, but the carrier was stopped before the pass. Use your extra attacker."
			coaching = "Trust your teammates! Draw the pressure, move the ball and reconnect in support."
			next_action = "Have another go with Early Pass against the same defense."
		elif reaction_finish == 0 and progress >= _pass_catch_time() and not feedback_catch_defense.is_empty():
			iq_message = attack_read + " " + _three_on_two_read(result)
			if reaction_lane != 0.0 and other_pass_space > selected_pass_space + 0.3:
				coaching = "You connected with support. Now look at the other runner, who had more room when you passed. Keep both options available."
			else:
				coaching = ("Well played, you connected and scored! " if result == "try" else "Good connection. Now work on giving the receiver room to attack. ") + "Keep your extra attacker involved."
			next_action = "Have another go. Compare the other support runner against the same defense."
		else:
			coaching += " Remember, you have an extra attacker. Keep both support options connected and make the defenders choose."

	# Guided questions select a reusable profile, not a question-specific code branch.
	var coaching_profile := ""
	if guided_mode:
		coaching_profile = str(GUIDED_LESSONS[guided_index].get("coaching_profile", ""))
	elif phase == THREE_V_TWO_PHASE and defense_look == DefenseLook.BLITZ:
		coaching_profile = "closing_pressure"
	if not _switch_active():
		var profile_report: Dictionary = preload("res://playbook/iq_coaching_engine.gd").evaluate(coaching_profile, {
			"outcome": result,
			"finish": reaction_finish,
			"released": reaction_release != Vector3.ZERO,
			"caught": reaction_finish == 0 and progress >= _pass_catch_time() and not feedback_catch_defense.is_empty()
		})
		defense_read = str(profile_report.get("read", defense_read))
		iq_message = str(profile_report.get("iq", iq_message))
		coaching = str(profile_report.get("coach", coaching))
		if profile_report.has("cue"):
			coaching += " " + str(profile_report["cue"])
		next_action = str(profile_report.get("next", next_action))

	# Report completed possession events rather than assuming the selected action happened.
	if phase == THREE_V_TWO_PHASE and reaction_finish == 0 and sequential_possession.history.size() >= 2:
		var chain := PackedStringArray()
		for identity in sequential_possession.history:
			chain.append("A%d" % (identity + 1))
		var sequence_text := "Observed possession: " + " -> ".join(chain) + "."
		if sequential_possession.everyone_possessed():
			sequence_text += " All three attackers received possession."
		if sequential_possession.kick_recovered_by_defense:
			sequence_text += " Defense recovered the kick."
		elif second_kick_recovered_at >= 0.0:
			sequence_text += " Attack recovered the kick and reconnected."
		elif sequential_possession.transfers >= 2:
			sequence_text += " The second transfer connected."
		elif second_release_at >= 0.0:
			sequence_text += " The second action was released without a completed recovery or reception."
		elif sequential_possession.second_action in [1, 2, 3, 5]:
			sequence_text += " The planned second release did not occur."
		if _switch_active():
			iq_message += " " + sequence_text
			coaching += " Scan the defenders again after each catch and reconnect after releasing the ball."
			next_action += " Then compare a different second decision."
		else:
			iq_message = sequence_text + " Final result: " + result + ". The result alone does not tell us whether that was the best decision."
			coaching = "Scan the defenders again after each catch. Offer depth, threaten space and reconnect after releasing the ball."
			next_action = "Keep the defensive picture fixed and compare a different second decision."
		if not iq_attempt.is_empty():
			iq_attempt["possession_history"] = sequential_possession.history.duplicate()
			iq_attempt["completed_transfers"] = sequential_possession.transfers
			iq_attempt["all_attackers_possessed"] = sequential_possession.everyone_possessed()
			iq_attempt["second_released"] = second_release_at >= 0.0
			iq_attempt["kick_recovered_by_defense"] = sequential_possession.kick_recovered_by_defense

	var communication := "Support line selected. Keep talking to your teammates and stay connected."
	if reaction_finish == 0 and reaction_release != Vector3.ZERO:
		communication += " Ball released at %.2f s (scheduled timing)." % _pass_release_time()
	reaction_feedback.text = "[font_size=22][color=%s]%s[/color][/font_size]  [color=#b8c7b8]%s / %s / %s[/color]\n[color=#f5d36b]READ[/color]  %s\n[color=#63de9a]SPACE[/color]  %s\n[color=#7cc8ff]IQ[/color]  %s\n[color=#f5d36b]NEXT[/color]  %s%s" % [
		outcome_color, outcome_title, support_text, draw_text, finish_text, defense_read, space_sentence, iq_message, next_action, comparison_text,
	]
	reaction_feedback.text += "\n[color=#f5d36b]COACH[/color]  " + coaching
	reaction_feedback.text += "\n[color=#7cc8ff]COMMUNICATION[/color]  " + communication
	var attackers_count := 3 if phase == THREE_V_TWO_PHASE else 2
	var support_evidence := "%s; starting depth %.1f m." % [support_text, evidence_start_depth]
	var movement := 0.0
	if evidence_start_defense.size() == defense_positions.size():
		for i in range(defense_positions.size()):
			movement = maxf(movement, evidence_start_defense[i].distance_to(defense_positions[i]))
	var movement_text := "Defender displacement unavailable."
	if not evidence_start_defense.is_empty() and evidence_start_defense.size() == defense_positions.size():
		var start_inside := _reaction_channel_gap(evidence_start_origin, -4.0, evidence_start_defense)
		var start_outside := _reaction_channel_gap(evidence_start_origin, 4.0, evidence_start_defense)
		movement_text = "Maximum defender displacement %.1f m; sampled clearance inside %.1f to %.1f m, outside %.1f to %.1f m. Watch how the space changes as you move." % [movement, start_inside, inside_gap, start_outside, outside_gap]
	var use_evidence := "Carry or kick selected; pass timing not applicable."
	if reaction_finish == 0:
		use_evidence = "Pass not released." if reaction_release == Vector3.ZERO else ("Pass reached support." if progress >= _pass_catch_time() and not feedback_catch_defense.is_empty() else "Pass away; play ended before support received it.")
	reaction_feedback.text += "\n[color=#f5d36b]FOUR Ps — OBSERVED EVIDENCE[/color]\nCOUNT  %dv%d; %s. Count the defenders before you commit.\nOFFER  %s Stay connected and give the carrier options.\nTHREATEN  %s %s; %s Watch when the defenders commit.\nUSE  %s Be ready for the next opportunity." % [attackers_count, pair.size(), _defense_label(defense_look), support_evidence, space_sentence, phase_text, movement_text, use_evidence]
	if guided_mode:
		reaction_feedback.text += "\n[color=#f5d36b]LESSON[/color]  " + str(GUIDED_LESSONS[guided_index]["review"])
		guided_next.visible = guided_index + 1 < GUIDED_LESSONS.size()
		if guided_index + 1 == GUIDED_LESSONS.size():
			reaction_feedback.text += "\nFinal lesson reached. Replay or return to Free Play."
	# In a carrier-rush overload, the immediate lesson is transfer to support,
	# not a comparison of arbitrary lateral clearance samples at the stop.
	if phase == TWO_V_ONE_PHASE and defense_look == DefenseLook.PRESS and reaction_finish == 0 and reaction_release == Vector3.ZERO and result == "carrier touched" and reaction_lane != 0.0:
		var side := "outside" if reaction_lane > 0.0 else "inside"
		reaction_feedback.text = "[font_size=22][color=#ff827a]PASS SHUT DOWN[/color][/font_size]"
		reaction_feedback.text += "\n[color=#f5d36b]READ[/color] The defender rushed the ball carrier, leaving %s support available." % side
		reaction_feedback.text += "\n[color=#63de9a]SPACE[/color] The opportunity was %s. An early pass gives your teammate room to attack." % side
		reaction_feedback.text += "\n[color=#7cc8ff]IQ[/color] You drew the defender but held the ball too long. Once the defender commits, release the ball."
		reaction_feedback.text += "\n[color=#f5d36b]COACH[/color] You've done the hard part by drawing the defender. Trust your teammate! Give them the ball in space, then get back into support."
		reaction_feedback.text += "\n[color=#f5d36b]THE FOUR Ps[/color]\nCOUNT  Two attackers against one defender. Make the extra player count.\nOFFER  Your teammate offered %s support. Use that option.\nTHREATEN  You attracted the defender. Recognize when they've committed.\nUSE  You held the ball too long. Pass into space and reconnect in support." % side
		reaction_feedback.text += "\n[color=#f5d36b]LESSON[/color] Draw, pass and support. You don't need to beat every defender yourself."
		reaction_feedback.text += "\n[color=#f5d36b]NEXT[/color] Have another go. Select Early Pass and keep the same defensive picture."
		best_side = "OUTSIDE" if reaction_lane > 0.0 else "INSIDE"
	if phase == TWO_V_ONE_PHASE and defense_look == DefenseLook.HOLD and not _switch_active():
		var hold_iq := "Threaten the space in front of you and make the defender choose."
		var hold_coach := "Keep your teammate connected. If the defender steps toward you, move the ball."
		var hold_next := "Have another go. Compare a carry with a pass after drawing the defender."
		if reaction_finish == 1 and result == "try":
			hold_iq = "Good decision to carry. You took the opening and scored."
			hold_coach = "Well played! Keep your support connected so you can move the ball if the defender closes in."
		elif reaction_finish == 0:
			if reaction_release == Vector3.ZERO and result == "carrier touched":
				hold_iq = "The defender reached you before you passed. You missed the chance to move the ball."
				hold_coach = "Trust your support. Once the defender commits to you, let the ball go."
				hold_next = "Have another go. Try Early Pass against the same defense."
			elif progress >= _pass_catch_time() and not feedback_catch_defense.is_empty():
				hold_iq = "You connected with your teammate. " + ("Good finish!" if result == "try" else "Now look at the pressure your teammate faced.")
				hold_coach = "Keep working together. Threaten the carrier's space first if the passing lane is covered."
			else:
				hold_iq = "The pass did not reach support before the play ended."
				hold_coach = "Keep your support in reach and work on the timing of the transfer."
		# Preserve the existing report structure and telemetry; replace the tactical advice.
		var hold_lines := reaction_feedback.text.split("\n")
		for i in range(hold_lines.size()):
			if hold_lines[i].begins_with("[color=#f5d36b]READ[/color]"):
				hold_lines[i] = "[color=#f5d36b]READ[/color] The defender started by protecting the passing lane."
			elif hold_lines[i].begins_with("[color=#63de9a]SPACE[/color]"):
				hold_lines[i] = "[color=#63de9a]SPACE[/color] Threaten the space in front of the carrier until the defender commits."
			elif hold_lines[i].begins_with("[color=#7cc8ff]IQ[/color]"):
				hold_lines[i] = "[color=#7cc8ff]IQ[/color] " + hold_iq
			elif hold_lines[i].begins_with("[color=#f5d36b]COACH[/color]"):
				hold_lines[i] = "[color=#f5d36b]COACH[/color] " + hold_coach
			elif hold_lines[i].begins_with("[color=#f5d36b]NEXT[/color]"):
				hold_lines[i] = "[color=#f5d36b]NEXT[/color] " + hold_next
		reaction_feedback.text = "\n".join(hold_lines)
	# Guided reports teach the decision; engineering evidence stays in iq_attempt.
	if guided_mode:
		var player_lines := reaction_feedback.text.split("\n")
		var clean_lines := PackedStringArray()
		for report_line in player_lines:
			if report_line.begins_with("[color=#7cc8ff]COMMUNICATION[/color]"):
				continue
			if report_line.begins_with("OFFER  ") and "starting depth" in report_line:
				report_line = "OFFER  " + support_text + ". Stay connected and give the carrier options."
			elif report_line.begins_with("THREATEN  ") and ("displacement" in report_line or "sampled clearance" in report_line):
				report_line = "THREATEN  Watch when the defenders commit. Change your angle or timing to create room."
			elif report_line.begins_with("[color=#f5d36b]FOUR Ps — OBSERVED EVIDENCE[/color]"):
				report_line = "[color=#f5d36b]THE FOUR Ps[/color]"
			report_line = report_line.replace(" The result alone does not tell us whether that was the best decision.", " Compare your options against the same defense.")
			report_line = report_line.replace("Come on, give your support a chance. Replay", "Have another go")
			clean_lines.append(report_line)
		reaction_feedback.text = "\n".join(clean_lines)
	var marker_origin := focus + Vector3(0, 0.02, -3.0)
	reaction_space_inside.position = marker_origin + Vector3(-4.0, 0, 0)
	reaction_space_outside.position = marker_origin + Vector3(4.0, 0, 0)
	reaction_space_inside.visible = true
	reaction_space_outside.visible = true
	reaction_space_inside.scale = Vector3.ONE * (1.0 if best_side == "EVEN" else (1.25 if best_side == "INSIDE" else 0.7))
	reaction_space_outside.scale = Vector3.ONE * (1.0 if best_side == "EVEN" else (1.25 if best_side == "OUTSIDE" else 0.7))
	if is_instance_valid(_mobile_cards):
		_mobile_review_button.show()
	else:
		(reaction_feedback.get_parent() as Control).show()

# Delivery is conditional on execution evidence, never on presumed player intent.
static func _coaching_delivery(result: String, finish: int, released: bool, caught: bool, scissors: bool) -> String:
	if finish == 0:
		if not released:
			if result == "carrier touched":
				return "Trust your support! Give your teammate time and room to attack."
			return "We didn't get the pass away this time. Reset, check your support and compare the timing."
		if not caught:
			return "You got the ball away. That's a start, but we need to finish the connection. Check the receiver's line and depth."
		if scissors:
			return "Good work, the scissors connected! Now look at the space your teammate received in. Can you build on that?"
		if result == "try":
			return "Well played! You connected with your teammate and finished the opportunity. Stay connected for the next attack."
		return "Good, you connected with your support. Now look at the pressure on the receiver and see what you can improve."
	if finish == 3:
		if not released:
			return "Reset. We didn't get the kick away. Check the pressure before choosing when to kick."
		return "The kick went away. Now review the chase and recovery before deciding whether it was the right option."
	if result == "try":
		return "Well played! You took the opening and scored. Keep your support connected so you have options when the defense closes."
	return "Stay with it. Compare your carry with a pass against the same defensive picture. Find the option that gives your team more room."

func _receiver_clearance(position: Vector3, opponents: Array[Node3D]) -> float:
	var clearance := INF
	for opponent in opponents:
		clearance = minf(clearance, position.distance_to(opponent.position))
	return clearance

func _three_on_two_read(result: String) -> String:
	if reaction_finish != 0:
		return "The attack reached the try line." if result == "try" else "Review where the defense committed before the finish."
	var timing := PASS_TIMING_NAMES[pass_timing] as String
	if reaction_release == Vector3.ZERO:
		return timing + ". The defense reached the carrier before release."
	if feedback_catch_defense.is_empty():
		return "The ball was released. The rep ended before the catch."
	var catch_space := INF
	for defender in feedback_catch_defense:
		catch_space = minf(catch_space, defender.distance_to(feedback_catch_point))
	var lane_read := "Both runners had similar room at release."
	if selected_pass_space > other_pass_space + 0.3:
		lane_read = "Your receiver had more room at release."
	elif other_pass_space > selected_pass_space + 0.3:
		lane_read = "The other runner had more room at release."
	var catch_read := "The receiver caught under pressure." if catch_space < 2.0 else "The receiver caught in space."
	return timing + ". " + lane_read + " " + catch_read

func _can_choose_pass_timing() -> bool:
	return _is_reaction_phase() and reaction_finish_choice.selected == 0 and support_line_choice.selected != 5


func _update_pass_timing_control() -> void:
	var compatible := reaction_finish_choice.selected == 0 and reaction_support_choice.selected != 2
	support_line_choice.set_item_disabled(5, not compatible)
	if not compatible and support_line_choice.selected == 5:
		support_line_choice.select(0)
	pass_timing_choice.visible = not is_instance_valid(_mobile_cards) and _can_choose_pass_timing()
	support_line_choice.visible = not is_instance_valid(_mobile_cards) and _is_reaction_phase()
	if is_instance_valid(second_action_choice):
		second_action_choice.visible = not is_instance_valid(_mobile_cards) and phase == THREE_V_TWO_PHASE and reaction_finish_choice.selected == 0 and not guided_mode
		if phase != THREE_V_TWO_PHASE or reaction_finish_choice.selected != 0:
			second_action_choice.select(0)
			_sync_second_action_choice()
	if is_instance_valid(second_timing_choice):
		var timing_compatible := phase == THREE_V_TWO_PHASE and reaction_finish_choice.selected == 0 and second_action_choice.selected in [1, 2]
		second_timing_choice.visible = timing_compatible and not is_instance_valid(_mobile_cards)
		if not timing_compatible:
			second_timing_choice.select(0)
	if is_instance_valid(kick_preview_label):
		kick_preview_label.text = _kick_preview_label()
		kick_preview_label.visible = not kick_preview_label.text.is_empty() and not guided_mode and not is_instance_valid(_mobile_cards)
	_refresh_kick_preview_mesh()

func _reaction_channel_gap(origin: Vector3, lateral: float, defenders_at_read: Array[Vector3]) -> float:
	var sample := Vector2(origin.x + lateral, origin.z - 3.0)
	var gap := INF
	for defender in defenders_at_read:
		gap = minf(gap, sample.distance_to(Vector2(defender.x, defender.z)))
	return gap

# V8C uses the canonical phase selector and reaction controls; no alternate simulation.
func _setup_mobile_playbook(panel: VBoxContainer, controls: HBoxContainer, selector: OptionButton, ribbons_button: Button, training_button: Button) -> void:
	_mobile_cards = MobileCardLayer.new()
	add_child(_mobile_cards)
	_mobile_phase_selector = selector
	selector.hide()
	ribbons_button.hide()
	training_button.hide()
	var row := HFlowContainer.new()
	panel.add_child(row)
	row.add_theme_constant_override("h_separation", 8)
	row.add_theme_constant_override("v_separation", 6)
	status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var window := get_window()
	_default_scale_size = window.content_scale_size
	_default_scale_aspect = window.content_scale_aspect
	window.size_changed.connect(_resize_mobile_playbook, CONNECT_DEFERRED)
	_resize_mobile_playbook()
	guided_pick_button = _button(row, "PICK PLAY", _open_mobile_playbook_menu)
	_button(row, "VIEW SETTINGS", _open_mobile_view_settings)
	_button(row, "TRAINING", func(): training_button.pressed.emit())
	_mobile_decision_button = _button(row, "DECISIONS", _open_mobile_decisions)
	_mobile_review_button = _button(row, "REVIEW", _open_mobile_review)
	_mobile_decision_button.hide()
	_mobile_review_button.hide()
	for container in [controls, row]:
		for child in container.get_children():
			if child is Button:
				var button := child as Button
				button.custom_minimum_size.y = 70
				button.add_theme_font_size_override("font_size", 26)
	# Keep play controls beside the question so Safari's bottom chrome cannot cover them.
	_mobile_watch_button.text = "PLAY / REPLAY"
	(reaction_support_choice.get_parent() as Control).hide()
	pass_timing_choice.hide()
	second_action_choice.hide()
	second_timing_choice.hide()
	_mobile_reaction_actions = pass_timing_choice.get_parent() as HBoxContainer
	_mobile_reaction_actions.reparent(panel, false)
	panel.move_child(_mobile_reaction_actions, row.get_index())
	_mobile_reaction_actions.move_child(_reaction_play_button, 0)
	_reaction_play_button.add_theme_stylebox_override("normal", _tactical_style(Color("#194e38"), Color("#e4cf96")))
	for child in _mobile_reaction_actions.get_children():
		if child is Button:
			var button := child as Button
			button.custom_minimum_size.y = 76
			button.add_theme_font_size_override("font_size", 26)

func _mobile_playbook_idle() -> bool:
	return not playing and not previewing_defense and not premium_pending

func _open_mobile_playbook_menu() -> void:
	if guided_mode or not _mobile_playbook_idle():
		return
	if is_instance_valid(_mobile_cards) and _mobile_cards.is_open():
		_mobile_cards.close_card()
	premium_field_open = false
	if not _is_reaction_phase():
		_select_premium_formation(THREE_V_TWO_PHASE)
	_refresh_premium_card()
	_sync_execution_hud()


func _open_mobile_phase_group(heading: String, first: int, last: int) -> void:
	var entries: Array[Dictionary] = []
	for index in range(first, last + 1):
		entries.append({"label": _mobile_phase_selector.get_item_text(index), "action": _mobile_select_phase.bind(index)})
	_mobile_cards.open_card(heading, entries)

func _mobile_select_phase(index: int) -> void:
	if guided_mode or not _mobile_playbook_idle():
		return
	_mobile_phase_selector.select(index)
	_mobile_phase_selector.item_selected.emit(index)
	if _is_reaction_phase():
		if is_instance_valid(_mobile_cards) and _mobile_cards.is_open():
			_mobile_cards.close_card()
		premium_field_open = false
		_sync_execution_hud()

func _open_mobile_view_settings() -> void:
	if not _mobile_playbook_idle():
		return
	var entries: Array[Dictionary] = [
		{"label": "Ribbons: " + ("ON" if ribbons.visible else "OFF"), "action": _mobile_toggle_ribbons}
	]
	_mobile_cards.open_card("VIEW SETTINGS", entries)

func _mobile_toggle_ribbons() -> void:
	ribbons.visible = not ribbons.visible

func _mobile_decision_entries() -> Array[Dictionary]:
	var entries: Array[Dictionary] = [
		{"label": "PLAY THIS RESPONSE", "action": _start_reaction},
		{"label": reaction_support_choice.get_item_text(reaction_support_choice.selected), "action": _open_mobile_decision_options.bind("SUPPORT / TARGET", reaction_support_choice)},
		{"label": reaction_draw_choice.get_item_text(reaction_draw_choice.selected), "action": _open_mobile_decision_options.bind("DRAW", reaction_draw_choice)},
		{"label": reaction_finish_choice.get_item_text(reaction_finish_choice.selected), "action": _open_mobile_decision_options.bind("FINISH", reaction_finish_choice)}
	]
	if _can_choose_pass_timing():
		entries.append({"label": pass_timing_choice.get_item_text(pass_timing_choice.selected), "action": _open_mobile_decision_options.bind("PASS TIMING", pass_timing_choice)})
	entries.append({"label": "Line: " + support_line_choice.get_item_text(support_line_choice.selected), "action": _open_mobile_decision_options.bind("SUPPORT RUNNING LINE", support_line_choice)})
	if phase == THREE_V_TWO_PHASE and reaction_finish_choice.selected == 0 and not guided_mode:
		entries.append({"label": second_action_choice.get_item_text(second_action_choice.selected), "action": _open_mobile_decision_options.bind("SECOND DECISION", second_action_choice)})
		if second_action_choice.selected in [1, 2]:
			entries.append({"label": second_timing_choice.get_item_text(second_timing_choice.selected), "action": _open_mobile_decision_options.bind("SECOND PASS TIMING", second_timing_choice)})
	var kick_preview := _kick_preview_label()
	if not kick_preview.is_empty():
		entries.append({"label": kick_preview, "action": Callable(), "enabled": false})
	entries.append({"label": "CONFIRM — RETURN TO FIELD", "action": Callable()})
	return entries

func _open_mobile_decisions() -> void:
	if not _mobile_playbook_idle() or not _is_reaction_phase():
		return
	_mobile_cards.open_card("PLAN YOUR RESPONSE", _mobile_decision_entries(), _mobile_decision_button)

func _open_mobile_decision_options(heading: String, selector: OptionButton) -> void:
	var entries: Array[Dictionary] = []
	for index in range(selector.item_count):
		entries.append({"label": selector.get_item_text(index), "action": _mobile_select_decision.bind(selector, index), "enabled": not selector.is_item_disabled(index)})
	_mobile_cards.open_card(heading, entries)

func _mobile_select_decision(selector: OptionButton, index: int) -> void:
	if not _mobile_playbook_idle() or not _is_reaction_phase() or selector.is_item_disabled(index):
		return
	selector.select(index)
	selector.item_selected.emit(index)
	_open_mobile_decisions()

func _open_mobile_review() -> void:
	_mobile_cards.open_feedback("COACHING REVIEW", reaction_feedback.text, _mobile_review_button)

func _setup_training_joystick(hud: CanvasLayer) -> void:
	live_joystick = TRAINING_JOYSTICK.instantiate() as Control
	live_joystick.name = "VirtualJoystick"
	hud.add_child(live_joystick)
	live_joystick.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	live_joystick.offset_left = 32.0
	live_joystick.offset_top = -210.0
	live_joystick.offset_right = 176.0
	live_joystick.offset_bottom = -66.0
	live_joystick.set("action_enabled", false)
	live_joystick.connect("direction_changed", func(value: Vector2):
		if is_instance_valid(live_controlled_player):
			live_controlled_player.touch_direction = value)
	live_joystick.hide()
	# Match the existing Training HUD PASS button layout.
	live_pass_button = Button.new()
	live_pass_button.name = "PassButton"
	live_pass_button.text = "PASS"
	live_pass_button.focus_mode = Control.FOCUS_NONE
	hud.add_child(live_pass_button)
	live_pass_button.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	live_pass_button.offset_left = -150.0
	live_pass_button.offset_top = -105.0
	live_pass_button.offset_right = -25.0
	live_pass_button.offset_bottom = -35.0
	live_pass_button.pressed.connect(_request_live_pass)
	live_pass_button.hide()
	live_kick_button = Button.new()
	live_kick_button.name = "KickButton"
	live_kick_button.text = "KICK"
	live_kick_button.focus_mode = Control.FOCUS_NONE
	live_kick_button.add_theme_font_size_override("font_size", 22)
	hud.add_child(live_kick_button)
	live_kick_button.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	live_kick_button.offset_left = -150.0
	live_kick_button.offset_right = -25.0
	live_kick_button.offset_top = -270.0
	live_kick_button.offset_bottom = -200.0
	live_kick_button.pressed.connect(_request_live_kick)
	live_kick_button.hide()

func _activate_live_player(player: RugbyPlayer, preserve_touch: bool = false) -> void:
	live_support_elapsed = 0.0
	live_switch_cut_elapsed = 0.0
	if not preserve_touch:
		live_switch_stage = 0
	elif phase == THREE_V_TWO_PHASE and _switch_active() and planned_second_action == 3:
		var first := _selected_support()
		var original := attackers[REACTION_CARRIER]
		if live_switch_stage == 0 and live_controlled_player == original and player == first:
			live_switch_stage = 1
		elif live_switch_stage == 1 and live_controlled_player == first and player != original and player != first:
			live_switch_stage = 2
		else:
			live_switch_stage = 3
	_release_live_player(preserve_touch)
	live_controlled_player = player
	live_reload_targets.erase(player)
	player.role = RugbyPlayer.Role.ATTACKER
	player.control_enabled = true
	player.collision_mask = 1
	player.set_physics_process(true)
	player.set_process_input(true)
	live_joystick.visible = DisplayServer.is_touchscreen_available() or MobileCardLayer.is_mobile()
	live_pass_button.show()
	live_kick_button.show()

func _release_live_player(preserve_touch: bool = false) -> void:
	live_kick_active = false
	live_kick_elapsed = 0.0
	live_kick_velocity = Vector3.ZERO
	if is_instance_valid(live_kick_button) and not preserve_touch:
		live_kick_button.hide()
	if not preserve_touch:
		live_pass_touch_index = -1
	if not preserve_touch:
		live_reload_targets.clear()
	live_pass_receiver = null
	live_pass_elapsed = 0.0
	if is_instance_valid(live_pass_button) and not preserve_touch:
		live_pass_button.hide()
	if is_instance_valid(live_joystick) and not preserve_touch:
		live_joystick.call("cancel_controller_touch")
		live_joystick.hide()
	if is_instance_valid(live_controlled_player):
		live_controlled_player.touch_direction = Vector2.ZERO
		live_controlled_player.velocity = Vector3.ZERO
		live_controlled_player.velocity_target = Vector3.ZERO
		live_controlled_player.control_enabled = false
		live_controlled_player.role = RugbyPlayer.Role.SUPPORT
		live_controlled_player.collision_mask = 0
		live_controlled_player.set_physics_process(false)
		live_controlled_player.set_process_input(false)
	live_controlled_player = null

# Use the same receiver eligibility and ordering as standalone Training.
func _live_passing_options() -> Array[RugbyPlayer]:
	var roster: Array[RugbyPlayer] = []
	for index in [REACTION_CARRIER, REACTION_SUPPORT, EXTRA_SUPPORT]:
		if index == EXTRA_SUPPORT and phase != THREE_V_TWO_PHASE:
			continue
		roster.append(attackers[index] as RugbyPlayer)
	return preload("res://scripts/game/shared_pass_selection.gd").legal_receivers(live_controlled_player, roster)

# Adapt the shared Training trajectory to the arena's visual ball.
func _begin_live_pass(receiver: RugbyPlayer) -> bool:
	if not live_control_enabled or not playing or guided_mode or not is_instance_valid(live_controlled_player) or is_instance_valid(live_pass_receiver):
		return false
	if live_kick_active or receiver not in _live_passing_options():
		return false
	live_pass_origin = _reaction_hands(live_controlled_player)
	var flight := preload("res://scripts/game/shared_pass_flight.gd").flight(live_pass_origin, _reaction_hands(receiver), receiver.velocity)
	live_pass_velocity = flight["velocity"]
	live_pass_duration = flight["duration"]
	live_pass_elapsed = 0.0
	live_pass_receiver = receiver
	if phase == THREE_V_TWO_PHASE and _switch_active() and planned_second_action == 3:
		var first := _selected_support()
		var original := attackers[REACTION_CARRIER]
		var side := signf(reaction_lane)
		if live_switch_stage == 0 and live_controlled_player == original and receiver == first:
			live_reload_targets[original] = original.position + Vector3(side * 4.0, 0, 4.0)
		elif live_switch_stage == 1 and live_controlled_player == first and receiver != original and receiver != first:
			live_reload_targets[first] = first.position + Vector3(-side * 4.0, 0, 4.0)
	if live_reload_targets.has(live_controlled_player):
		live_reload_pass_anchor = live_controlled_player.position
		live_controlled_player.set_physics_process(false)
	return true

func _update_live_pass(delta: float) -> void:
	if not is_instance_valid(live_pass_receiver):
		reaction_ball.position = _reaction_hands(live_controlled_player)
		return
	live_pass_elapsed += delta
	var gravity := float(ProjectSettings.get_setting("physics/3d/default_gravity", 9.8))
	reaction_ball.position = live_pass_origin + live_pass_velocity * live_pass_elapsed - Vector3.UP * gravity * live_pass_elapsed * live_pass_elapsed * 0.5
	# Match Training's catch and interception distances and loose-ball timeout.
	if reaction_ball.position.distance_to(_reaction_hands(live_pass_receiver)) < 1.05:
		var receiver := live_pass_receiver
		var held_direction := live_controlled_player.touch_direction
		_activate_live_player(receiver, true)
		live_controlled_player.touch_direction = held_direction
		return
	if live_pass_elapsed > 0.22:
		for opponent in _reaction_defenders():
			if reaction_ball.position.distance_to(opponent.position + Vector3.UP) < 0.65:
				status.text = "Intercepted — reset to try again"
				playing = false
				_release_live_player()
				return
	if live_pass_elapsed > 3.0 or reaction_ball.position.y < -1.0:
		status.text = "Loose ball — reset to try again"
		playing = false
		_release_live_player()

# Directional selection uses Training's original camera-relative input rules.
func _live_selected_receiver() -> RugbyPlayer:
	if not is_instance_valid(live_controlled_player):
		return null
	return preload("res://scripts/game/shared_pass_selection.gd").directional_receiver(live_controlled_player, _live_passing_options(), _live_action_direction())

func _live_action_direction() -> Vector3:
	var direction := live_controlled_player.velocity_target
	var movement := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	if live_controlled_player.touch_direction.length_squared() > movement.length_squared():
		movement = live_controlled_player.touch_direction
	if movement.length() > 0.1:
		var right := camera.global_basis.x
		var back := camera.global_basis.z
		right.y = 0.0
		back.y = 0.0
		direction = right.normalized() * movement.x + back.normalized() * movement.y
	direction.y = 0.0
	if direction.length() < 0.1:
		direction = live_controlled_player.visual.global_basis.z
		direction.y = 0.0
	if direction.length() < 0.1:
		direction = Vector3.FORWARD
	return direction.normalized()

func _request_live_pass() -> void:
	if live_kick_active:
		return
	var receiver := _live_selected_receiver()
	if not _begin_live_pass(receiver) and not is_instance_valid(live_pass_receiver):
		status.text = "No legal support receiver"

func _request_live_kick() -> void:
	if not live_control_enabled or not playing or guided_mode or live_kick_active or not is_instance_valid(live_controlled_player) or is_instance_valid(live_pass_receiver):
		return
	var direction := _live_action_direction()
	live_kick_active = true
	live_kick_release_z = live_controlled_player.position.z
	live_kick_elapsed = 0.0
	live_kick_velocity = direction * 12.0 + Vector3.UP * 0.8
	reaction_ball.position = live_controlled_player.position + Vector3.UP * 0.35 + direction * 0.8
	status.text = "GRUBBER! Chase the ball"

# Visual-ball adapter: bounded ground roll, with Training recovery thresholds.
func _update_live_kick_chase(delta: float) -> void:
	var target := reaction_ball.position
	target.y = 0.0
	for index in [REACTION_CARRIER, REACTION_SUPPORT, EXTRA_SUPPORT]:
		if index == EXTRA_SUPPORT and phase != THREE_V_TWO_PHASE:
			continue
		var teammate := attackers[index] as RugbyPlayer
		if teammate == live_controlled_player:
			continue
		# Only players behind the release point may chase until put onside.
		if teammate.position.z < live_kick_release_z:
			continue
		var next := teammate.position.move_toward(Vector3(target.x, teammate.position.y, target.z), teammate.movement_speed * delta)
		_reaction_move(teammate, next, delta)
	for opponent in _reaction_defenders():
		var next := opponent.position.move_toward(Vector3(target.x, opponent.position.y, target.z), 3.6 * delta)
		_reaction_move(opponent, next, delta)

# Bounded post-landing roll preserves the authored tactical landing zone.
func _scripted_kick_roll(origin: Vector3, landing: Vector3, elapsed: float) -> Vector3:
	var direction := landing - origin
	direction.y = 0.0
	var t := clampf(elapsed, 0.0, 0.8)
	var distance := 2.4 * t - 1.5 * t * t
	var result := landing + direction.normalized() * distance
	result.y = 0.22 + absf(sin(t * PI * 2.5)) * 0.12 * (1.0 - t / 0.8)
	return result

func _rotate_reaction_ball_travel(previous_position: Vector3) -> void:
	var travel := reaction_ball.position - previous_position
	travel.y = 0.0
	if travel.length() > 0.001:
		reaction_ball.rotate(Vector3.UP.cross(travel.normalized()), travel.length() / 0.22)

func _update_live_kick(delta: float) -> void:
	live_kick_elapsed += delta
	live_kick_velocity.y -= float(ProjectSettings.get_setting("physics/3d/default_gravity", 9.8)) * delta
	reaction_ball.position += live_kick_velocity * delta
	var planar := Vector3(live_kick_velocity.x, 0.0, live_kick_velocity.z)
	if planar.length() > 0.01:
		reaction_ball.rotate(Vector3.UP.cross(planar.normalized()), planar.length() * delta / 0.22)
	if reaction_ball.position.y <= 0.22:
		reaction_ball.position.y = 0.22
		var impact := -live_kick_velocity.y
		live_kick_velocity.y = impact * 0.38 if impact > 1.2 else 0.0
		var ground_velocity := Vector3(live_kick_velocity.x, 0.0, live_kick_velocity.z).move_toward(Vector3.ZERO, 4.5 * delta)
		live_kick_velocity.x = ground_velocity.x
		live_kick_velocity.z = ground_velocity.z
	if live_kick_elapsed > 0.25:
		var closest: Node3D = null
		var closest_distance := 0.95
		var roster: Array[Node3D] = _reaction_defenders()
		for index in [REACTION_CARRIER, REACTION_SUPPORT, EXTRA_SUPPORT]:
			if index != EXTRA_SUPPORT or phase == THREE_V_TWO_PHASE:
				roster.append(attackers[index])
		for candidate in roster:
			if candidate == live_controlled_player and live_kick_elapsed < 0.6:
				continue
			if candidate != live_controlled_player and candidate not in _reaction_defenders() and candidate.position.z < live_kick_release_z:
				continue
			var offset := reaction_ball.position - candidate.position
			if offset.y >= 1.5 or offset.y <= -0.2:
				continue
			offset.y = 0.0
			if offset.length() < closest_distance:
				closest = candidate
				closest_distance = offset.length()
		if is_instance_valid(closest):
			if closest in _reaction_defenders():
				playing = false
				_release_live_player()
				status.text = "Defense recovered the kick"
			else:
				var held_direction := live_controlled_player.touch_direction
				_activate_live_player(closest as RugbyPlayer, true)
				live_controlled_player.touch_direction = held_direction
				status.text = "Kick recovered! Keep attacking"
			return
	if live_kick_elapsed > 7.0:
		playing = false
		_release_live_player()
		status.text = "Loose kick — reset to try again"

func _input(event: InputEvent) -> void:
	if not live_control_enabled or not playing or guided_mode or not is_instance_valid(live_pass_button) or not live_pass_button.is_visible_in_tree():
		return
	if event is InputEventMouseButton and event.device == -1 and live_pass_button.get_global_rect().has_point(event.position):
		get_viewport().set_input_as_handled()
		return
	if event is InputEventScreenTouch:
		if event.pressed and live_pass_button.get_global_rect().has_point(event.position):
			if live_pass_touch_index == -1:
				live_pass_touch_index = event.index
			get_viewport().set_input_as_handled()
		elif not event.pressed and event.index == live_pass_touch_index:
			live_pass_touch_index = -1
			if live_pass_button.get_global_rect().has_point(event.position):
				_request_live_pass()
			get_viewport().set_input_as_handled()

func _unhandled_input(event: InputEvent) -> void:
	if live_control_enabled and playing and not guided_mode and event.is_action_pressed("pass_ball") and not event.is_echo():
		_request_live_pass()
		get_viewport().set_input_as_handled()

# Preserve the arena's bounded instructional defense; observe actual possession.
func _update_live_defense(delta: float) -> void:
	progress += delta
	var pair := _reaction_defenders()
	var observed := _observe_defensive_carrier(live_controlled_player, pair)
	var support: Node3D = observed
	for candidate in _live_passing_options():
		if candidate != observed:
			support = candidate
			break
	_move_reaction_defense(pair, observed, support, delta, false, true)

# Translate existing tactical routes relative to the actual carrier, never move the carrier.
func _update_live_support(delta: float) -> void:
	live_support_elapsed += delta
	var carrier := live_controlled_player
	var carrier_anchor := carrier.position
	if is_instance_valid(live_pass_receiver) and live_reload_targets.has(carrier):
		carrier_anchor = live_reload_pass_anchor
	var original_carrier := attackers[REACTION_CARRIER] as RugbyPlayer
	var selected := _selected_support()
	var route_time := minf(live_support_elapsed, _pass_catch_time())
	var reference := _reaction_carrier_at(route_time)
	var slot := 0
	for index in [REACTION_CARRIER, REACTION_SUPPORT, EXTRA_SUPPORT]:
		if index == EXTRA_SUPPORT and phase != THREE_V_TWO_PHASE:
			continue
		var teammate := attackers[index] as RugbyPlayer
		if live_reload_targets.has(teammate) and (teammate != carrier or is_instance_valid(live_pass_receiver)):
			var reload_target: Vector3 = live_reload_targets[teammate]
			if teammate != carrier:
				reload_target.z = maxf(reload_target.z, carrier.position.z + 0.5)
			var reload_next := teammate.position.move_toward(reload_target, teammate.movement_speed * delta)
			teammate.velocity = (reload_next - teammate.position) / delta if delta > 0.0 else Vector3.ZERO
			_reaction_move(teammate, reload_next, delta)
			continue
		if teammate == carrier:
			continue
		var offset: Vector3
		var compact_switch := phase == THREE_V_TWO_PHASE and _switch_active() and planned_second_action == 3
		var outside := -signf(reaction_lane)
		if compact_switch and live_switch_stage == 0 and teammate == selected and carrier == original_carrier:
			# Threaten the defender on the initiating side before crossing underneath.
			var pair := _reaction_defenders()
			var threat: Node3D = pair[0]
			for defender in pair:
				if defender.position.x * signf(reaction_lane) > threat.position.x * signf(reaction_lane):
					threat = defender
			var shoulder_x := threat.position.x + signf(reaction_lane) * 0.65
			var shoulder_offset := Vector3(clampf(shoulder_x - carrier_anchor.x, -4.0, 4.0), 0, maxf(0.75, threat.position.z + 1.0 - carrier_anchor.z))
			var cross_offset := _pass_lane_at(route_time, reaction_lane, true) - reference
			var cross := smoothstep(0.25, 0.75, live_support_elapsed)
			offset = shoulder_offset.lerp(cross_offset, cross)
		elif compact_switch and live_switch_stage == 0 and teammate != selected:
			# Brief outward threat while the first scissors develops; stay connected.
			offset = Vector3(outside * (3.0 + 0.8 * smoothstep(0.0, 0.35, live_support_elapsed)), 0, 2.5)
		elif compact_switch and live_switch_stage == 1 and teammate != original_carrier:
			# Cut underneath the actual first receiver, not a scripted carrier position.
			# Begin the cut when defense recognizes the new carrier; bounded fallback keeps support available.
			if defensive_observed_carrier == carrier or live_support_elapsed >= 0.65 or live_switch_cut_elapsed > 0.0:
				live_switch_cut_elapsed += delta
			var cut := smoothstep(0.0, 0.55, live_switch_cut_elapsed)
			offset = Vector3(outside * lerpf(3.0, 0.7, cut), 0, lerpf(2.5, 1.0, cut))
		elif compact_switch and live_switch_stage == 2 and teammate == selected:
			# First receiver reloads wide for the optional third manual pass.
			offset = Vector3(outside * 5.0, 0, 2.0)
		elif carrier == original_carrier:
			var receiving := teammate == selected
			var lane := reaction_lane if receiving else -reaction_lane
			offset = _pass_lane_at(route_time, lane, receiving) - reference
		else:
			# Reconnect after possession changes using the existing support width and depth.
			var side := -1.0 if slot == 0 else 1.0
			offset = Vector3(side * 4.0, 0, 4.0 + float(slot) * 0.5)
		slot += 1
		offset.z = maxf(offset.z, 0.5)
		var target := carrier_anchor + offset
		target.y = teammate.position.y
		var next := teammate.position.move_toward(target, teammate.movement_speed * delta)
		# Support is moved directly, so publish its measured velocity for shared pass prediction.
		teammate.velocity = (next - teammate.position) / delta if delta > 0.0 else Vector3.ZERO
		_reaction_move(teammate, next, delta)
