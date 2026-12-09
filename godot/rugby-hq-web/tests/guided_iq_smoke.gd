extends SceneTree

var failures := 0

func _initialize() -> void:
	call_deferred("_run")

func check(condition: bool, label: String) -> void:
	if not condition:
		failures += 1
		push_error("GUIDED IQ: " + label)

func assert_camera_frame(arena) -> void:
	var rect := arena.get_viewport().get_visible_rect() as Rect2
	for point: Vector3 in arena._reaction_frame_points():
		check(not arena.camera.is_position_behind(point) and rect.has_point(arena.camera.unproject_position(point)), "camera contains every active player and the ball")


func check_reaction_pass_timing(arena) -> void:
	for phase_index in [4, 3, 5]:
		arena._load_phase(phase_index)
		arena.defense_look = 3 if phase_index == 4 else 2
		arena.reaction_finish_choice.select(0)
		arena.reaction_support_choice.select(0)
		arena.reaction_draw_choice.select(1)
		arena.pass_timing_choice.select(0)
		arena._apply_reaction_choices()
		check(is_equal_approx(arena._pass_release_time(), 1.10 if phase_index == 4 else 1.35), "Auto preserves the formation's default")
		arena.pass_timing_choice.select(1)
		arena._start_reaction()
		check(arena.pass_timing_choice.visible, "Free Play desktop exposes timing for every reaction formation")
		check(is_equal_approx(arena._pass_release_time(), 0.55), "early release is scheduled at 0.55 seconds")
		arena._update_reaction(0.54)
		check(arena.reaction_release == Vector3.ZERO, "ball stays in hand before early release")
		arena._update_reaction(0.02)
		check(arena.reaction_release != Vector3.ZERO, "ball is released at the selected early time")
		if arena.reaction_release != Vector3.ZERO:
			check(arena._pass_support_at(arena._pass_catch_time()).z > arena.reaction_release.z, "early pass target stays behind the carrier")
		var flight_time: float = arena._pass_catch_time() - arena._pass_release_time()
		arena.pass_timing_choice.select(2)
		arena._start_reaction()
		check(is_equal_approx(arena._pass_release_time(), 1.35), "after-draw timing is available in every formation")
		check(is_equal_approx(arena._pass_catch_time() - arena._pass_release_time(), flight_time), "release selection preserves pass flight duration")
		arena._update_reaction(0.56)
		check(arena.reaction_release == Vector3.ZERO, "after-draw choice holds the ball past the early release")
		arena._load_phase(phase_index)


func finish_play(arena) -> void:
	arena._sync_execution_hud()
	check(not arena.tactical_top_panel.visible and not arena.reaction_panel.visible and not arena.premium_card.visible, "clear field during execution")
	check(not arena.premium_execute_button.is_visible_in_tree(), "Play is hidden during execution")
	for step in range(600):
		if not arena.playing:
			break
		arena._update_reaction(1.0 / 60.0)
		arena._frame_reaction_camera(1.0 / 60.0)
		if step % 25 == 0:
			assert_camera_frame(arena)
	check(not arena.playing, "simulation reaches terminal outcome")
	arena._sync_execution_hud()
	check(arena.premium_card.visible and not arena.tactical_top_panel.visible and not arena.reaction_panel.visible, "controls restored after execution")
	check(arena.premium_execute_button.is_visible_in_tree(), "Play is available again for replay")
	check(arena.reaction_feedback.text.contains("LESSON"), "lesson feedback generated")
	check(arena.reaction_feedback.text.contains("IQ"), "engine feedback generated")
	check(arena.reaction_report_ready and arena.premium_report_button.visible, "coach report action restored")
	check(arena.premium_review.text.ends_with(arena.reaction_feedback.text), "coach report includes full engine text")
	check(arena.premium_next.visible == (arena.guided_index < 4), "next lesson only where available")

func _run() -> void:
	var arena = load("res://playbook/playbook_arena.tscn").instantiate()
	root.add_child(arena)
	await process_frame
	check(not arena.guided_mode, "Free Play default")
	check(arena.get_node("PitchBrand").text.replace("\n", " ") == "MILELE FIT RUGBY HQ", "Playbook turf branding")
	check_reaction_pass_timing(arena)
	arena._load_phase(5)
	arena.reaction_support_choice.select(1)
	arena.reaction_finish_choice.select(0)
	arena.pass_timing_choice.select(2)
	arena.defense_look = 2
	arena.guided_mode_button.pressed.emit()
	check(arena.guided_mode, "guided entry")
	check(arena.premium_camera.item_count == 4, "all camera angles available")
	for mode in range(4):
		arena.premium_camera.item_selected.emit(mode)
		check(arena.camera_mode == mode and arena.premium_field_camera.selected == mode, "camera selection shared with field view")
		assert_camera_frame(arena)
	arena._set_premium_field(true)
	check(arena.premium_field_controls.visible and not arena.premium_card.visible, "camera framing can be inspected in the field")
	arena._set_premium_field(false)
	check(arena.premium_card.visible and not arena.premium_field_controls.visible, "return to decision card")
	arena.premium_routes_button.pressed.emit()
	check(not arena.ribbons.visible, "route switch turns off tactical arrows")
	arena.premium_routes_button.pressed.emit()
	check(arena.ribbons.visible, "route switch turns tactical arrows back on")
	for i in range(5):
		check(arena.guided_index == i, "lesson index")
		var lesson = arena.GUIDED_LESSONS[i]
		var scenario_titles := ["Scrum breakout", "Kick return", "Midfield attack", "Turnover attack", "Broken-field attack"]
		check(lesson["question"].contains(scenario_titles[i]), "match scenario title")
		check(arena.guided_question.text.contains(lesson["question"]), "match scenario displayed in guided question")
		check(lesson["question"].ends_with("?") or lesson["question"].ends_with("."), "complete scenario prompt")
		check(arena.phase == lesson["phase"], "formation")
		check(arena.defense_look == lesson["look"], "defense")
		arena._preview_new_defense()
		check(arena.defense_look == lesson["look"], "fixed preview")
		arena._sync_execution_hud()
		check(not arena.tactical_top_panel.visible and not arena.reaction_panel.visible, "clear field during preview")
		arena._update_defense_preview(1.15)
		arena._sync_execution_hud()
		arena.premium_choices[0].pressed.emit()
		var expected_lane := 4.0 if i % 2 == 0 else -4.0
		arena.premium_selectors[0].item_selected.emit(i % 2)
		arena.premium_selectors[1].item_selected.emit(1)
		check(not arena.premium_selectors[2].disabled, "pass timing available in every guided lesson")
		var timings := [1, 1, 1, 1, 2]
		arena.premium_selectors[2].item_selected.emit(timings[i])
		var route_count := 3 if i >= 3 else 2
		check(arena.premium_routes.size() == route_count, "pre-release arrow for each attacking player")
		check(is_equal_approx(arena.premium_routes[1][0].x, expected_lane), "pass target moves arrow to the selected lane")
		check(arena.premium_execute_button.is_visible_in_tree(), "Play is available after selecting a response")
		arena.premium_execute_button.pressed.emit()
		check(arena.premium_pending and not arena.playing, "countdown locks execution before start")
		arena.premium_choices[2].pressed.emit()
		arena.premium_defense.item_selected.emit(1)
		arena.premium_execute_button.pressed.emit()
		await create_timer(0.4).timeout
		check(arena.premium_countdown.visible and arena.premium_countdown.text == "3", "countdown starts at three")
		check(not arena.premium_card.visible and not arena.premium_field_controls.visible, "countdown keeps the field clear")
		await create_timer(3.1).timeout
		check(arena.playing and arena.reaction_finish == 0, "pass execution")
		check(arena.defense_look == lesson["look"] and arena.reaction_draw == 1.0 and arena.reaction_lane == expected_lane and arena.pass_timing == timings[i], "actual engine executes current selections without countdown changes")
		finish_play(arena)
		var alternate_finish := [1, 2, 3, 1, 2][i] as int
		arena.premium_choices[alternate_finish].pressed.emit()
		check(arena.premium_selectors[2].disabled, "manual pass timing disabled for other finishes")
		arena._start_reaction()
		check(arena.playing and arena.reaction_finish == alternate_finish, "run, dummy and kick execute")
		check(arena.defense_look == lesson["look"], "fixed replay")
		finish_play(arena)
		if i < 4:
			arena.premium_next.pressed.emit()
		else:
			var backup_index: int = arena.premium_defense.get_item_index(0)
			arena.premium_defense.item_selected.emit(backup_index)
			arena._preview_new_defense()
			check(arena.defense_look == 0, "preview uses explicit practice defense")
			arena._update_defense_preview(1.15)
			arena._start_reaction()
			check(arena.defense_look == 0, "replay preserves explicit practice defense")
			finish_play(arena)
			arena._reset_premium_rep()
			check(not arena.reaction_report_ready and not arena.premium_report_button.visible, "reset clears prior report")
	arena.guided_mode_button.pressed.emit()
	check(not arena.guided_mode and arena.phase == 5, "return Free Play")
	check(arena.defense_look == 2, "restore defense")
	check(arena.reaction_support_choice.selected == 1, "restore support")
	check(arena.pass_timing_choice.selected == 2 and arena.pass_timing == 2, "restore timing")
	check(not arena.free_phase_selector.disabled, "restore selection")
	# Deferred resize work can arrive after scene navigation removes the arena.
	root.remove_child(arena)
	arena._resize_mobile_playbook()
	arena._layout_premium_card()
	arena._frame_reaction_camera()
	arena.free()
	print("GUIDED IQ regression failures: ", failures)
	quit(1 if failures else 0)
