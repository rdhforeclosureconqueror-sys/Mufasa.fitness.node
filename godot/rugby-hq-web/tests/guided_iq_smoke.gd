extends SceneTree

var failures := 0

func _initialize() -> void:
	call_deferred("_run")

func check(condition: bool, label: String) -> void:
	if not condition:
		failures += 1
		push_error("GUIDED IQ: " + label)

func finish_play(arena) -> void:
	arena._sync_execution_hud()
	check(not arena.tactical_top_panel.visible and not arena.reaction_panel.visible and not arena.premium_card.visible, "clear field during execution")
	check(not arena.premium_execute_button.is_visible_in_tree(), "Play is hidden during execution")
	for step in range(600):
		if not arena.playing:
			break
		arena._update_reaction(1.0 / 60.0)
	check(not arena.playing, "simulation reaches terminal outcome")
	arena._sync_execution_hud()
	check(arena.premium_card.visible and not arena.tactical_top_panel.visible and not arena.reaction_panel.visible, "controls restored after execution")
	check(arena.premium_execute_button.is_visible_in_tree(), "Play is available again for replay")
	check(arena.reaction_feedback.text.contains("LESSON"), "lesson feedback generated")
	check(arena.reaction_feedback.text.contains("IQ"), "engine feedback generated")

func _run() -> void:
	var arena = load("res://playbook/playbook_arena.tscn").instantiate()
	root.add_child(arena)
	await process_frame
	check(not arena.guided_mode, "Free Play default")
	arena._load_phase(5)
	arena.reaction_support_choice.select(1)
	arena.reaction_finish_choice.select(0)
	arena.pass_timing_choice.select(2)
	arena.defense_look = 2
	arena.guided_mode_button.pressed.emit()
	check(arena.guided_mode, "guided entry")
	for i in range(5):
		check(arena.guided_index == i, "lesson index")
		var lesson = arena.GUIDED_LESSONS[i]
		check(arena.phase == lesson["phase"], "formation")
		check(arena.defense_look == lesson["look"], "defense")
		arena._preview_new_defense()
		check(arena.defense_look == lesson["look"], "fixed preview")
		arena._sync_execution_hud()
		check(not arena.tactical_top_panel.visible and not arena.reaction_panel.visible, "clear field during preview")
		arena._update_defense_preview(1.15)
		arena._sync_execution_hud()
		arena._premium_select(0)
		check(arena.premium_execute_button.is_visible_in_tree(), "Play is available after selecting a response")
		arena.premium_execute_button.pressed.emit()
		check(arena.premium_pending and not arena.playing, "countdown locks execution before start")
		await create_timer(3.5).timeout
		check(arena.playing and arena.reaction_finish == 0, "pass execution")
		finish_play(arena)
		arena.reaction_finish_choice.select(1)
		arena._start_reaction()
		check(arena.playing and arena.reaction_finish == 1, "alternate execution")
		check(arena.defense_look == lesson["look"], "fixed replay")
		finish_play(arena)
		if i < 4:
			arena._advance_guided_lesson()
	arena.guided_mode_button.pressed.emit()
	check(not arena.guided_mode and arena.phase == 5, "return Free Play")
	check(arena.defense_look == 2, "restore defense")
	check(arena.reaction_support_choice.selected == 1, "restore support")
	check(arena.pass_timing_choice.selected == 2 and arena.pass_timing == 2, "restore timing")
	check(not arena.free_phase_selector.disabled, "restore selection")
	print("GUIDED IQ regression failures: ", failures)
	quit(1 if failures else 0)
