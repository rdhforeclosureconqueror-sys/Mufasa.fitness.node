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


func check_modeled_pass_direction(arena) -> void:
	var evidence = preload("res://playbook/pass_direction_evidence.gd")
	var velocity := Vector3(0, 0, -3)
	check(evidence.classify(Vector3(2, 0, -4), velocity)["modeled_direction"] == "forward", "forward relative launch counterexample")
	check(evidence.classify(Vector3(2, 0, -2), velocity)["modeled_direction"] == "backward", "forward ground travel can have backward relative launch")
	check(evidence.classify(Vector3(2, 0, -3), velocity)["modeled_direction"] == "lateral", "lateral relative launch")
	check(not evidence.classify(velocity, velocity)["available"], "zero relative launch unavailable")
	check(not evidence.classify(Vector3(INF, 0, 0), velocity)["available"], "nonfinite launch unavailable")
	for phase_index in [4, 3, 5]:
		arena._load_phase(phase_index)
		arena.reaction_finish_choice.select(0)
		arena.reaction_draw_choice.select(1)
		for lane in [0, 1]:
			arena.reaction_support_choice.select(lane)
			for line in [1, 2, 3, 4, 5]:
				arena.support_line_choice.select(line)
				for timing in ([0] if line == 5 else [0, 1, 2]):
					arena.pass_timing_choice.select(timing)
					arena._apply_reaction_choices()
					var t: float = arena._pass_release_time()
					var dt := 0.0001
					var carrier: Vector3 = arena._reaction_carrier_at(t)
					var carrier_velocity: Vector3 = (carrier - arena._reaction_carrier_at(t - dt)) / dt
					# Initial derivative of the actual interpolation, at release.
					var launch: Vector3 = (arena._pass_support_at(t) - carrier) / (arena._pass_catch_time() - t)
					var result: Dictionary = evidence.classify(launch, carrier_velocity)
					check(result.get("available", false), "modeled launch available")
					check(result.get("modeled_direction", "") == "backward", "existing route modeled backward launch")
					check(result.get("law_status", "") == "unverified", "modeled direction not legal verdict")
	arena.support_line_choice.select(0)
	arena.pass_timing_choice.select(0)
	arena._apply_reaction_choices()
	check(not arena._switch_active(), "modeled launch fixture restores ordinary pass mode")
	print("V2 modeled launch fixtures: 78 route/timing combinations")

func check_first_kick_arena(arena) -> void:
	for formation in [4, 3, 5]:
		arena._load_phase(formation)
		arena.reaction_finish_choice.select(3)
		arena._start_reaction()
		var active: Array[Node3D] = arena._first_kick_chasers()
		check(active.size() == (3 if formation == 5 else 2), "first kick includes active formation")
		var kicker: Node3D = active[0]
		var receiver: Node3D = active[1]
		arena.progress = arena.KICK_RELEASE_TIME - 0.01
		kicker.position = Vector3(0, 0.03, 8)
		receiver.position = Vector3(3, 0.03, 10)
		for defender in arena._reaction_defenders():
			defender.position = Vector3(defender.position.x, 0.03, -30)
		arena._update_reaction(0.02)
		check(arena.sequential_possession.kick_in_flight and arena.sequential_possession.carrier == -1, "arena first kick releases ownership")
		check(receiver in arena.first_kick_eligible, "onside support eligible in formation")
		arena.progress = arena.KICK_RELEASE_TIME + arena.KICK_FLIGHT_TIME
		var landing: Vector3 = arena._kick_landing()
		for attacker in active:
			attacker.position = landing + Vector3(5, -0.22, 5)
		receiver.position = landing + Vector3(0, -0.22, 0)
		arena._update_reaction(0.0)
		check(arena.first_kick_recoverer == receiver and arena.playing, "first kick recovery continues play")
		check(arena.sequential_possession.carrier >= 0 and not arena.sequential_possession.kick_in_flight, "arena recovery restores shared ownership")
		receiver.position = Vector3(0, 0.03, 5)
		arena._update_reaction(0.1)
		check(receiver.position.z < 5.0 and arena.reaction_ball.position.distance_to(arena._reaction_hands(receiver)) < 0.01, "recoverer moves with ball after kick")
		arena._start_reaction()
		check(arena.first_kick_recoverer == null and arena.first_kick_eligible.is_empty() and arena.sequential_possession.carrier == 0, "first kick replay clears recovery")
	arena.reaction_finish_choice.select(0)
	arena._load_phase(4)

func check_kick_recovery(arena) -> void:
	for defensive_win in [false, true]:
		arena._load_phase(5)
		arena.reaction_finish_choice.select(0)
		arena.reaction_support_choice.select(0)
		arena.second_action_choice.select(6)
		arena._start_reaction()
		var kicker: Node3D = arena._possession_player(1)
		var ahead: Node3D = arena._possession_player(2)
		var behind: Node3D = arena._possession_player(0)
		kicker.position = Vector3(0, 0.03, 8)
		ahead.position = Vector3(0, 0.03, 4)
		behind.position = Vector3(0, 0.03, 10)
		arena._capture_second_kick_eligibility(kicker)
		check(1 in arena.second_kick_eligible and 0 in arena.second_kick_eligible and 2 not in arena.second_kick_eligible, "kick eligibility at release")
		check(arena.sequential_possession.release(1) and arena.sequential_possession.receive(1), "kick fixture first catch")
		check(arena.sequential_possession.release_second_kick(), "second kick releases possession")
		check(arena.sequential_possession.carrier == -1, "kick flight has no carrier")
		arena.second_release_at = 2.0
		arena.progress = 4.0
		arena.second_release_origin = Vector3(0, 1.4, 8)
		arena.second_kick_landing = Vector3(0, 0.25, -7)
		kicker.position = Vector3(0, 0.03, 0)
		ahead.position = Vector3(0, 0.03, -7)
		behind.position = Vector3(0.4, 0.03, -7) if not defensive_win else Vector3(0, 0.03, 3)
		var pair: Array[Node3D] = arena._reaction_defenders()
		pair[0].position = Vector3(0, 0.03, -7) if defensive_win else Vector3(8, 0.03, 0)
		pair[1].position = Vector3(-8, 0.03, 0)
		var outcome: String = arena._advance_second_kick(0.0, pair)
		if defensive_win:
			check(outcome.contains("Defense recovered kick") and arena.sequential_possession.stopped, "defense recovery terminates possession")
		else:
			check(outcome.is_empty() and arena.playing, "attacking recovery does not terminate play")
			check(arena.sequential_possession.carrier == 0 and arena.sequential_possession.transfers == 2, "eligible attacker recovers instead of closer offside attacker")
			check(arena.second_kick_recovered_at == arena.progress, "recovery starts continuation window")
		arena._start_reaction()
		check(arena.second_kick_eligible.is_empty() and arena.second_kick_recovered_at < 0.0, "replay clears kick recovery and eligibility")
	arena.second_action_choice.select(0)
	arena._load_phase(4)

func check_sequential_comparison(arena) -> void:
	var keys := {}
	for lane in [0, 1]:
		for selection in range(9):
			for timing in ([0, 1, 2] if selection in [1, 2] else [0]):
				arena._load_phase(5)
				arena.reaction_finish_choice.select(0)
				arena.reaction_support_choice.select(lane)
				arena.second_action_choice.select(selection)
				arena._update_pass_timing_control()
				arena.second_timing_choice.select(timing)
				arena._start_reaction()
				var key: Vector4i = arena._reaction_comparison_key()
				check(not keys.has(key), "distinct sequential combination has distinct comparison key")
				keys[key] = true
				arena._start_reaction()
				check(arena._reaction_comparison_key() == key, "replay preserves comparison identity")
	for finish in [3, 4, 5]:
		arena._load_phase(5)
		arena.reaction_finish_choice.select(finish)
		arena._start_reaction()
		var key: Vector4i = arena._reaction_comparison_key()
		check(not keys.has(key), "first kick direction has distinct comparison identity")
		keys[key] = true
	arena.playing = false
	arena._load_phase(5)
	arena.reaction_finish_choice.select(0)
	arena.second_action_choice.select(2)
	arena._update_pass_timing_control()
	arena.second_timing_choice.select(1)
	arena._toggle_guided_mode()
	check(arena.guided_mode, "guided mode opens from free play")
	arena._toggle_guided_mode()
	check(not arena.guided_mode and arena.phase == 5, "guided exit restores formation")
	check(arena.second_action_choice.selected == 2 and arena.second_timing_choice.selected == 1, "guided exit restores sequential plan")
	arena._start_reaction()
	check(arena.sequential_possession.second_action == 2 and arena.second_pass_timing == 1, "restored plan executes")
	arena.playing = false
	arena._load_phase(4)

func check_mobile_decision_parity(arena) -> void:
	arena._load_phase(5)
	arena.playing = false
	arena.reaction_finish_choice.select(0)
	for selection in range(9):
		arena.second_action_choice.select(selection)
		arena._update_pass_timing_control()
		var entries: Array[Dictionary] = arena._mobile_decision_entries()
		var labels: Array[String] = []
		for entry in entries:
			labels.append(str(entry["label"]))
		check(arena.second_action_choice.get_item_text(selection) in labels, "mobile exposes selected second action")
		var timing_label: String = arena.second_timing_choice.get_item_text(arena.second_timing_choice.selected)
		check((timing_label in labels) == (selection in [1, 2]), "mobile second timing matches desktop eligibility")
		check(arena.second_timing_choice.visible == (selection in [1, 2]), "desktop second timing conditional visibility")
		var preview: String = arena._kick_preview_label()
		check((not preview.is_empty() and preview in labels) == (selection in [6, 7, 8]), "mobile exposes second kick preview")
	for finish in [1, 2, 3, 4, 5]:
		arena.reaction_finish_choice.select(finish)
		arena._update_pass_timing_control()
		var entries: Array[Dictionary] = arena._mobile_decision_entries()
		var has_second := false
		for entry in entries:
			if str(entry["label"]).begins_with("Second"):
				has_second = true
		check(not has_second and not arena.second_action_choice.visible, "incompatible first finish hides second decision on both interfaces")
	arena.reaction_finish_choice.select(0)
	arena._load_phase(4)
	var entries: Array[Dictionary] = arena._mobile_decision_entries()
	var has_second := false
	for entry in entries:
		if str(entry["label"]).begins_with("Second"):
			has_second = true
	check(not has_second and not arena.second_action_choice.visible, "2v1 excludes second decision on both interfaces")

func check_kick_preview(arena) -> void:
	var previous_ribbons: bool = arena.ribbons.visible
	arena.ribbons.visible = true
	for second in [false, true]:
		for direction in [-1, 0, 1]:
			arena._load_phase(5)
			arena.playing = false
			arena.reaction_finish_choice.select(0 if second else (4 if direction == -1 else (5 if direction == 1 else 3)))
			arena.second_action_choice.select((7 if direction == -1 else (8 if direction == 1 else 6)) if second else 0)
			arena._update_pass_timing_control()
			var points: PackedVector3Array = arena._planned_kick_preview()
			check(points.size() == 17, "planned kick samples trajectory")
			if points.size() != 17:
				continue
			var offset := points[16] - points[0]
			check(is_equal_approx(offset.z, -15.0) and is_equal_approx(offset.x, direction * 5.0), "preview matches kick direction and distance")
			check(points[8].y > points[0].y + 2.0, "preview contains airborne arc")
			check(arena.kick_preview_mesh.visible and arena.kick_preview_mesh.mesh != null, "preview renders on idle field")
			arena._start_reaction()
			arena._refresh_kick_preview_mesh()
			check(not arena.kick_preview_mesh.visible, "preview hidden during execution")
			arena.playing = false
			arena._refresh_kick_preview_mesh()
			check(arena.kick_preview_mesh.visible, "preview returns for next rep")
			arena.ribbons.visible = false
			arena._refresh_kick_preview_mesh()
			check(not arena.kick_preview_mesh.visible, "route toggle hides kick preview")
			arena.ribbons.visible = true
	arena.reaction_finish_choice.select(1)
	arena._update_pass_timing_control()
	check(arena._planned_kick_preview().is_empty() and not arena.kick_preview_mesh.visible, "nonkick clears preview")
	arena.ribbons.visible = previous_ribbons
	arena._load_phase(4)

func check_directional_kicks(arena) -> void:
	var origin := Vector3(2, 0.03, 8)
	for direction in [-1, 0, 1]:
		var landing: Vector3 = arena._directional_kick_landing(origin, direction)
		check(is_equal_approx(origin.z - landing.z, 15.0), "kick travels minimum fifteen meters forward")
		check(is_equal_approx(landing.x - origin.x, direction * 5.0), "kick follows explicit lateral direction")
		arena._load_phase(5)
		arena.reaction_finish_choice.select(4 if direction == -1 else (5 if direction == 1 else 3))
		arena._apply_reaction_choices()
		check(arena.reaction_finish == 3, "directional first action resolves to kick")
		var first_origin: Vector3 = arena._reaction_carrier_at(arena.KICK_RELEASE_TIME)
		var first_landing: Vector3 = arena._kick_landing()
		check(is_equal_approx(first_origin.z - first_landing.z, 15.0) and is_equal_approx(first_landing.x - first_origin.x, direction * 5.0), "first kick shares directional geometry")
		arena.reaction_finish_choice.select(0)
		arena.second_action_choice.select(7 if direction == -1 else (8 if direction == 1 else 6))
		arena._start_reaction()
		check(arena.sequential_possession.second_action == 5 and arena.second_kick_direction == direction, "second kick direction survives Play")
		check(arena.iq_attempt.get("second_kick_direction") == direction, "attempt records kick direction")
		arena._start_reaction()
		check(arena.second_kick_direction == direction and not arena.sequential_possession.kick_in_flight, "kick replay retains direction and resets flight")
	arena.second_action_choice.select(0)
	arena._load_phase(4)

func check_second_selection(arena) -> void:
	for lane in [0, 1]:
		for selection in [1, 2]:
			arena._load_phase(5)
			arena.reaction_finish_choice.select(0)
			arena.reaction_support_choice.select(lane)
			arena.second_action_choice.select(selection)
			arena.second_action_choice.item_selected.emit(selection)
			arena._start_reaction()
			var expected := 0 if selection == 1 else (2 if lane == 0 else 1)
			check(arena.sequential_possession.second_receiver == expected, "selected receiver survives Play")
			check(arena.sequential_possession.second_action == selection, "selected action survives Play")
			check(arena.iq_attempt.get("second_receiver") == expected, "attempt records selected receiver")
			arena._start_reaction()
			check(arena.sequential_possession.second_receiver == expected and arena.sequential_possession.transfers == 0, "replay retains plan but clears possession")
	arena.reaction_finish_choice.select(1)
	arena._update_pass_timing_control()
	check(arena.second_action_choice.selected == 0, "incompatible finish clears second decision")
	arena._load_phase(4)
	check(not arena.second_action_choice.visible, "second decision hidden outside 3v2")

func check_dummy_defensive_response(arena) -> void:
	arena._load_phase(5)
	var pair: Array[Node3D] = arena._reaction_defenders()
	var carrier: Node3D = arena._possession_player(1)
	var threat: Node3D = arena._possession_player(2)
	for side in [-1.0, 1.0]:
		carrier.position = Vector3(0, 0.03, 8)
		threat.position = Vector3(side * 4.0, 0.03, 10)
		var cover := 1 if side > 0 else 0
		var lead := 1 - cover
		for look in range(4):
			arena.defense_look = look
			var responses: Array[Vector3] = []
			for selling in [false, true]:
				arena.defensive_velocity.clear()
				pair[lead].position = Vector3(-side, 0.03, 6)
				pair[cover].position = Vector3(side * 2.5, 0.03, 5)
				for frame in range(30):
					arena._move_connected_second_defense(pair, carrier, threat if selling else carrier, 1.0 / 60.0)
				responses.append(pair[cover].position)
				check(pair[lead].position.distance_to(carrier.position) < sqrt(5.0), "dummy does not remove primary pressure")
			if look in [0, 2]:
				check((responses[1].x - responses[0].x) * side > 0.01, "susceptible cover responds to credible dummy")
			elif look == 1:
				check(responses[1].distance_to(responses[0]) < 0.001, "blitz remains committed through dummy")
			else:
				check(responses[1].distance_to(responses[0]) < 0.001, "hold ignores dummy threat")
			if look in [0, 2]:
				var baseline: Array[Vector3] = []
				for selling in [false, true]:
					arena.defensive_velocity.clear()
					pair[lead].position = Vector3(-side, 0.03, 6)
					pair[cover].position = Vector3(side * 2.5, 0.03, 5)
					for frame in range(12):
						arena._move_connected_second_defense(pair, carrier, threat if selling else carrier, 1.0 / 60.0)
					for frame in range(300):
						arena._move_connected_second_defense(pair, carrier, carrier, 1.0 / 60.0)
					baseline.append(pair[cover].position)
					check(pair[1].position.x - pair[0].position.x >= 1.449, "recovery preserves defensive separation")
				check(baseline[0].distance_to(baseline[1]) < 0.05, "cover returns to normal assignment after dummy")
	arena.defense_look = 0
	arena._load_phase(4)

func check_second_defensive_pictures(arena) -> void:
	arena._load_phase(5)
	var pair: Array[Node3D] = arena._reaction_defenders()
	var carrier: Node3D = arena._possession_player(1)
	for side in [-1.0, 1.0]:
		carrier.position = Vector3(side * 2.0, 0.03, 8)
		var lead := 0 if side < 0 else 1
		var cover := 1 - lead
		var closing: Array[float] = []
		var widths: Array[float] = []
		var depths: Array[float] = []
		for look in range(4):
			arena.defensive_velocity.clear()
			arena.defense_look = look
			pair[0].position = Vector3(-3, 0.03, 2)
			pair[1].position = Vector3(3, 0.03, 2)
			var origin: Vector3 = pair[lead].position
			for frame in range(60):
				arena._move_connected_second_defense(pair, carrier, carrier, 1.0 / 60.0)
			closing.append(origin.distance_to(pair[lead].position))
			for frame in range(240):
				arena._move_connected_second_defense(pair, carrier, carrier, 1.0 / 60.0)
			widths.append(absf(pair[cover].position.x - carrier.position.x))
			depths.append(carrier.position.z - pair[cover].position.z)
			check(pair[1].position.x - pair[0].position.x >= 1.449, "defensive picture preserves separation")
		check(closing[1] > closing[0], "blitz closes faster than press")
		check(widths[1] < widths[0], "blitz narrows cover relative to press")
		check(widths[2] > widths[0], "drift maintains wider cover than press")
		check(depths[3] > depths[0], "hold maintains deeper cover than press")
	arena.defense_look = 0
	arena._load_phase(4)

func check_connected_defensive_assignment(arena) -> void:
	arena._load_phase(5)
	arena.defense_look = 0
	var pair: Array[Node3D] = arena._reaction_defenders()
	var first: Node3D = arena._possession_player(1)
	var second: Node3D = arena._possession_player(2)
	for side in [-1.0, 1.0]:
		arena._load_phase(5)
		arena.defense_look = 0
		pair[0].position = Vector3(-3, 0.03, 2)
		pair[1].position = Vector3(3, 0.03, 2)
		first.position = Vector3(side * 3, 0.03, 8)
		second.position = Vector3(-side * 3, 0.03, 8)
		var lead := 0 if side < 0 else 1
		var cover := 1 - lead
		var gap := pair[lead].position.distance_to(first.position)
		arena._move_connected_second_defense(pair, first, first, 0.1)
		check(pair[lead].position.distance_to(first.position) < gap, "nearest defender closes first carrier")
		gap = pair[cover].position.distance_to(second.position)
		arena._move_connected_second_defense(pair, second, second, 0.1)
		check(arena.defensive_observed_carrier == first, "cover respects recognition delay")
		check(pair[1].position.x - pair[0].position.x >= 1.449, "defenders preserve lateral separation")
		for frame in range(240):
			arena.progress += 1.0 / 60.0
			arena._move_connected_second_defense(pair, second, second, 1.0 / 60.0)
		check(pair[cover].position.distance_to(second.position) < 1.0, "new primary reaches carrier")
		check(absf(pair[lead].position.x - second.position.x) > 1.5, "other defender maintains cover channel")
	arena._load_phase(4)

func check_support_under_pressure(arena) -> void:
	for lane in [0, 1]:
		arena._load_phase(5)
		arena.reaction_finish_choice.select(0)
		arena.reaction_support_choice.select(lane)
		arena.second_action_choice.select(0)
		arena._start_reaction()
		var carrier: Node3D = arena._selected_support()
		var identity := 1 if carrier == arena._possession_player(1) else 2
		check(arena.sequential_possession.release(identity) and arena.sequential_possession.receive(identity), "pressure fixture first catch")
		arena.progress = arena._pass_catch_time()
		carrier.position = Vector3(0, 0.03, 8)
		var left: Node3D = arena._possession_player(0)
		var right: Node3D = arena._possession_player(3 - identity)
		left.position = carrier.position + Vector3(-3, 0, 2)
		right.position = carrier.position + Vector3(3, 0, 2)
		var pair: Array[Node3D] = arena._reaction_defenders()
		pair[0].position = Vector3(-2, 0.03, 2)
		pair[1].position = Vector3(2, 0.03, 2)
		var initial_gap := pair[0].position.distance_to(carrier.position)
		for frame in range(12):
			arena._update_reaction(1.0 / 60.0)
		check(arena.playing and pair[0].position.distance_to(carrier.position) < initial_gap, "active defense closes space")
		check(left.position.x < carrier.position.x - 2 and right.position.x > carrier.position.x + 2, "support retains width under pressure")
		check(left.position.z > carrier.position.z + 0.5 and right.position.z > carrier.position.z + 0.5, "support retains depth under pressure")
		pair[0].position = carrier.position + Vector3(-0.725, 0, 0)
		pair[1].position = carrier.position + Vector3(0.725, 0, 0)
		arena._update_reaction(1.0 / 60.0)
		check(not arena.playing and arena.sequential_possession.stopped, "touch terminates supported attack")
		check(arena.sequential_possession.transfers == 1, "touch does not create another transfer")
	arena._load_phase(4)

func check_support_after_kick_recovery(arena) -> void:
	for second in [false, true]:
		for direction in [-1, 1]:
			arena._load_phase(5)
			arena.reaction_finish_choice.select(0 if second else (4 if direction == -1 else 5))
			arena.reaction_support_choice.select(0)
			arena.second_action_choice.select(7 if direction == -1 else 8)
			arena._start_reaction()
			var carrier: Node3D = arena._possession_player(2)
			if second:
				check(arena.sequential_possession.release(1) and arena.sequential_possession.receive(1), "recovery fixture first catch")
				check(arena.sequential_possession.release_second_kick(), "recovery fixture second kick")
			else:
				check(arena.sequential_possession.release_first_kick(), "recovery fixture first kick")
			check(arena.sequential_possession.recover_second_kick(2), "recovery assigns new carrier")
			arena.progress = 4.0
			if second:
				arena.second_kick_recovered_at = arena.progress
			else:
				arena.first_kick_recoverer = carrier
				arena.first_kick_recovered_at = arena.progress
			carrier.position = Vector3(direction * 5.0, 0.03, 8)
			var left: Node3D = arena._possession_player(0)
			var right: Node3D = arena._possession_player(1)
			left.position = carrier.position + Vector3(-1, 0, 1)
			right.position = carrier.position + Vector3(1, 0, 1)
			for defender in arena._reaction_defenders():
				defender.position = Vector3(defender.position.x, 0.03, -30)
			for frame in range(60):
				arena._update_reaction(1.0 / 60.0)
			check(arena.playing and carrier.position.z < 6.0, "recovered carrier continues attack")
			check(left.position.x < carrier.position.x - 2.0 and right.position.x > carrier.position.x + 2.0, "kick recovery support separates")
			check(left.position.z > carrier.position.z + 0.5 and right.position.z > carrier.position.z + 0.5, "kick recovery support maintains depth")
			check(arena.sequential_possession.carrier == 2 and arena.reaction_ball.position.distance_to(arena._reaction_hands(carrier)) < 0.01, "kick recovery maintains ownership")
	arena.second_action_choice.select(0)
	arena._load_phase(4)

func check_support_after_second_catch(arena) -> void:
	for lane in [0, 1]:
		for selection in [1, 2, 3, 4]:
			arena._load_phase(5)
			arena.reaction_finish_choice.select(0)
			arena.reaction_support_choice.select(lane)
			arena.second_action_choice.select(selection)
			arena._start_reaction()
			var first: Node3D = arena._selected_support()
			var first_id := 1 if first == arena._possession_player(1) else 2
			var receiver_id := 0 if selection in [1, 3] else 3 - first_id
			check(arena.sequential_possession.release(first_id) and arena.sequential_possession.receive(first_id), "reconnect first catch")
			check(arena.sequential_possession.release_second() and arena.sequential_possession.receive(receiver_id), "reconnect second catch")
			var carrier: Node3D = arena._possession_player(receiver_id)
			carrier.position = Vector3(0, 0.03, 8)
			var support: Array[Node3D] = []
			for identity in range(3):
				if identity != receiver_id:
					support.append(arena._possession_player(identity))
			support[0].position = Vector3(-1, 0.03, 9)
			support[1].position = Vector3(1, 0.03, 9)
			arena.progress = arena._pass_catch_time() + 0.82
			for defender in arena._reaction_defenders():
				defender.position = Vector3(defender.position.x, 0.03, -30)
			for frame in range(60):
				arena._update_reaction(1.0 / 60.0)
			check(carrier.position.z < 6.0 and arena.sequential_possession.carrier == receiver_id, "new carrier advances after second catch")
			check(support[0].position.x < carrier.position.x - 2.0 and support[1].position.x > carrier.position.x + 2.0, "previous carriers reconnect in distinct channels")
			check(support[0].position.z > carrier.position.z + 0.5 and support[1].position.z > carrier.position.z + 0.5, "second catch support maintains depth")
			check(arena.reaction_ball.position.distance_to(arena._reaction_hands(carrier)) < 0.01, "second catch retains ball at new carrier")
	arena.second_action_choice.select(0)
	arena._load_phase(4)

func check_continuous_support(arena) -> void:
	for lane in [0, 1]:
		arena._load_phase(5)
		arena.reaction_finish_choice.select(0)
		arena.reaction_support_choice.select(lane)
		arena.second_action_choice.select(0)
		arena._start_reaction()
		var carrier: Node3D = arena._selected_support()
		var identity := 1 if carrier == arena._possession_player(1) else 2
		check(arena.sequential_possession.release(identity) and arena.sequential_possession.receive(identity), "continuous support first catch")
		arena.progress = arena._pass_catch_time()
		carrier.position = Vector3(0, 0.03, 8)
		var support: Array[Node3D] = [arena._possession_player(0), arena._possession_player(3 - identity)]
		var side := -1.0 if lane == 0 else 1.0
		support[0].position = Vector3(side, 0.03, 9)
		support[1].position = Vector3(side * 2.0, 0.03, 9)
		for defender in arena._reaction_defenders():
			defender.position = Vector3(defender.position.x, 0.03, -30)
		for frame in range(90):
			arena._update_reaction(1.0 / 60.0)
		var left: Node3D = support[0] if side > 0 else support[1]
		var right: Node3D = support[1] if side > 0 else support[0]
		check(left.position.x < carrier.position.x - 2.0 and right.position.x > carrier.position.x + 2.0, "moving support establishes opposite channels")
		check(left.position.z > carrier.position.z + 0.5 and right.position.z > carrier.position.z + 0.5, "moving support remains behind carrier")
		check(arena.sequential_possession.carrier == identity and arena.playing, "support movement preserves live carry")
	arena._load_phase(4)

func check_support_realignment(arena) -> void:
	arena._load_phase(5)
	var active: Array[Node3D] = [arena._possession_player(0), arena._possession_player(1), arena._possession_player(2)]
	for carrier_id in range(3):
		var carrier: Node3D = active[carrier_id]
		var support: Array[Node3D] = []
		for player in active:
			if player != carrier:
				support.append(player)
		for side in [-1.0, 1.0]:
			carrier.position = Vector3(0, 0.03, 8)
			support[0].position = Vector3(side, 0.03, 7)
			support[1].position = Vector3(side * 2.0, 0.03, 7)
			var targets: Dictionary = arena._support_realign_targets(carrier, active)
			var left: Node3D = support[0] if side > 0 else support[1]
			var right: Node3D = support[1] if side > 0 else support[0]
			check(targets.size() == 2 and not targets.has(carrier), "realignment excludes carrier")
			check(targets[left] == carrier.position + Vector3(-3, 0, 2), "left support retains lateral order and depth")
			check(targets[right] == carrier.position + Vector3(3, 0, 2), "right support occupies distinct channel")
	arena._load_phase(4)
	var pair: Array[Node3D] = arena._first_kick_chasers()
	pair[0].position = Vector3(0, 0.03, 8)
	pair[1].position = Vector3(-1, 0.03, 9)
	var single: Dictionary = arena._support_realign_targets(pair[0], pair)
	check(single.size() == 1 and single[pair[1]] == pair[0].position + Vector3(-3, 0, 2), "two attacker support preserves side")

func check_second_pass_timing(arena) -> void:
	for lane in [0, 1]:
		for selection in [1, 2]:
			var releases: Array[float] = []
			for timing in [0, 1, 2]:
				arena._load_phase(5)
				arena.reaction_finish_choice.select(0)
				arena.reaction_support_choice.select(lane)
				arena.second_action_choice.select(selection)
				arena.second_action_choice.item_selected.emit(selection)
				arena.second_timing_choice.select(timing)
				arena._start_reaction()
				check(arena.second_pass_timing == timing and arena.iq_attempt.get("second_pass_timing", -1) == timing, "second timing snapped and recorded")
				var first: Node3D = arena._selected_support()
				var identity := 1 if first == arena._possession_player(1) else 2
				var target: Node3D = arena._possession_player(0 if selection == 1 else 3 - identity)
				arena.sequential_possession.release(identity)
				arena.sequential_possession.receive(identity)
				arena.progress = arena._pass_catch_time()
				first.position = Vector3(0, 0.03, 8)
				target.position = Vector3(-3 if selection == 1 else 3, 0.03, 10)
				for defender in arena._reaction_defenders():
					defender.position = Vector3(defender.position.x, 0.03, -30)
				for frame in range(120):
					arena._update_reaction(1.0 / 60.0)
					if arena.second_release_at >= 0.0:
						break
				check(arena.second_release_at >= 0.0 and target.position.z >= first.position.z + 0.5, "second timing preserves receiver depth")
				releases.append(arena.second_release_at - arena._pass_catch_time())
				arena._start_reaction()
				check(arena.second_pass_timing == timing and arena.second_release_at < 0.0, "second timing replay resets execution")
			check(releases[1] < releases[0] and releases[0] < releases[2], "early auto and delayed second releases differ")
	arena.second_action_choice.select(0)
	arena.second_action_choice.item_selected.emit(0)
	check(arena.second_timing_choice.selected == 0 and not arena.second_timing_choice.visible, "carry clears incompatible timing")
	arena._load_phase(4)

func check_sequential_coaching(arena) -> void:
	for scenario in range(5):
		arena._load_phase(5)
		arena.reaction_finish_choice.select(0)
		arena.reaction_support_choice.select(0)
		arena.second_action_choice.select(2 if scenario < 3 else 6)
		arena._start_reaction()
		var state = arena.sequential_possession
		var first: Node3D = arena._selected_support()
		var identity := 1 if first == arena._possession_player(1) else 2
		var third := 3 - identity
		state.reset(0, 2 if scenario < 3 else 5, third)
		state.release(identity)
		state.receive(identity)
		arena.progress = arena._pass_catch_time() + 1.0
		arena.reaction_release = Vector3(0, 1, 8)
		if scenario == 0:
			state.release_second()
			state.receive(third)
			arena.second_release_at = arena.progress - 0.5
		elif scenario == 1:
			state.release_second()
			arena.second_release_at = arena.progress - 0.1
		elif scenario >= 3:
			state.release_second_kick()
			arena.second_release_at = arena.progress - 0.5
			if scenario == 3:
				state.concede_second_kick()
			else:
				state.recover_second_kick(third)
				arena.second_kick_recovered_at = arena.progress
		state.stop()
		arena._show_reaction_feedback("Result | time ran out", arena._possession_player(0), arena._reaction_defenders())
		var report: String = arena.reaction_feedback.text
		var expected: Array[String] = ["The second transfer connected.", "without a completed recovery or reception", "planned second release did not occur", "Defense recovered the kick.", "Attack recovered the kick and reconnected."]
		check(report.contains(expected[scenario]), "coaching distinguishes actual second action")
		check(report.contains("Observed possession: A1"), "coaching reports observed chain")
		check(arena.iq_attempt.get("completed_transfers", -1) == state.transfers, "IQ stores actual transfers")
		check(arena.iq_attempt.get("all_attackers_possessed", false) == (scenario in [0, 4]), "IQ stores actual all-player involvement")
	arena.second_action_choice.select(0)
	arena._load_phase(4)

func check_second_carry_and_pass(arena) -> void:
	for lane in [0, 1]:
		for selection in [0, 1, 2]:
			arena._load_phase(5)
			arena.reaction_finish_choice.select(0)
			arena.reaction_support_choice.select(lane)
			arena.second_action_choice.select(selection)
			arena._start_reaction()
			var first: Node3D = arena._selected_support()
			var identity := 1 if first == arena._possession_player(1) else 2
			check(arena.sequential_possession.release(identity) and arena.sequential_possession.receive(identity), "carry/pass fixture first catch")
			arena.progress = arena._pass_catch_time()
			first.position = Vector3(0, 0.03, 8)
			var receiver_id := 0 if selection == 1 else 3 - identity
			var target: Node3D = arena._possession_player(receiver_id)
			target.position = Vector3(-3 if selection == 1 else 3, 0.03, 10)
			for defender in arena._reaction_defenders():
				defender.position = Vector3(defender.position.x, 0.03, -30)
			for frame in range(90):
				arena._update_reaction(1.0 / 60.0)
				if arena.sequential_possession.transfers == 2:
					break
			if selection == 0:
				check(arena.playing and first.position.z < 5.0, "second carry continues dynamically")
				check(arena.sequential_possession.carrier == identity and arena.sequential_possession.transfers == 1 and arena.second_release_at < 0, "carry retains possession without receiver")
			else:
				check(arena.sequential_possession.carrier == receiver_id and arena.sequential_possession.transfers == 2, "selected second pass reaches intended receiver")
				check(arena.reaction_ball.position.distance_to(arena._reaction_hands(target)) < 0.01, "second pass ball reaches hands")
	arena.second_action_choice.select(0)
	arena._load_phase(4)

func check_second_dummy(arena) -> void:
	for lane in [0, 1]:
		arena._load_phase(5)
		arena.reaction_finish_choice.select(0)
		arena.reaction_support_choice.select(lane)
		arena.second_action_choice.select(5)
		arena._start_reaction()
		var first: Node3D = arena._selected_support()
		var identity := 1 if first == arena._possession_player(1) else 2
		check(arena.sequential_possession.second_action == 4, "dummy selected before play")
		check(arena.sequential_possession.release(identity) and arena.sequential_possession.receive(identity), "dummy fixture first catch")
		arena.progress = arena._pass_catch_time()
		first.position = Vector3(0, 0.03, 8)
		for defender in arena._reaction_defenders():
			defender.position = Vector3(defender.position.x, 0.03, -30)
		for frame in range(60):
			arena._update_reaction(1.0 / 60.0)
		check(arena.playing and first.position.z < 5.5, "dummy carrier accelerates into space")
		check(arena.sequential_possession.carrier == identity and arena.sequential_possession.transfers == 1, "dummy retains actual carrier")
		check(arena.sequential_possession.pending_receiver == -1 and arena.second_release_at < 0, "dummy never releases ball")
		check(arena.reaction_ball.position.distance_to(arena._reaction_hands(first)) < 0.01, "dummy ball stays in carrier hands")
		arena._start_reaction()
		check(arena.sequential_possession.second_action == 4 and arena.sequential_possession.transfers == 0, "dummy replay retains choice and resets possession")
	arena.second_action_choice.select(0)
	arena._load_phase(4)

func check_second_arena_transfer(arena) -> void:
	# Full double-switch from normal starting geometry, with live defense.
	for lane in [0, 1]:
		arena._load_phase(5)
		arena.defense_look = 3
		arena.reaction_finish_choice.select(0)
		arena.reaction_support_choice.select(lane)
		arena.support_line_choice.select(5)
		arena.second_action_choice.select(3)
		arena.second_action_choice.item_selected.emit(3)
		arena._start_reaction()
		var trace: Array[int] = []
		for frame in range(420):
			if not arena.playing:
				break
			arena._update_reaction(1.0 / 60.0)
			trace.append(arena.sequential_possession.transfers)
		check(not arena.playing, "live double switch terminates")
		check(arena.sequential_possession.transfers >= 1, "live double switch completes first connection")
		print("DOUBLE_SWITCH lane=", lane, " transfers=", arena.sequential_possession.transfers, " history=", arena.sequential_possession.history, " stopped=", arena.sequential_possession.stopped)
		check(arena.sequential_possession.transfers == 2, "live double switch completes both transfers against hold defense")
		if arena.sequential_possession.transfers == 2:
			check(arena.sequential_possession.history.back() == 0, "double switch returns to original carrier")
		arena._load_phase(5)

	for receiver in [0, 2]:
		for side in [-1.0, 1.0]:
			arena._load_phase(5)
			arena.reaction_finish_choice.select(0)
			arena.reaction_support_choice.select(0)
			arena._start_reaction()
			var first: Node3D = arena._selected_support()
			var first_id := 1 if first == arena._possession_player(1) else 2
			var target_id: int = receiver if receiver != first_id else 1
			arena.sequential_possession.reset(0, 3, target_id)
			check(arena.sequential_possession.release(first_id) and arena.sequential_possession.receive(first_id), "arena fixture first reception")
			arena.progress = arena._pass_catch_time()
			first.position = Vector3(0, 0.03, 8)
			var target: Node3D = arena._possession_player(target_id)
			target.position = Vector3(side * 3.0, 0.03, 10)
			for defender in arena._reaction_defenders():
				defender.position = Vector3(defender.position.x, 0.03, -30)
			for frame in range(150):
				arena._update_reaction(1.0 / 60.0)
				if arena.second_release_at >= 0 and arena.sequential_possession.pending_receiver >= 0:
					check((target.position.x - first.position.x) * side <= -0.5, "switch crosses behind before release")
				if arena.sequential_possession.transfers == 2:
					break
			check(arena.sequential_possession.carrier == target_id and arena.sequential_possession.transfers == 2, "arena second receiver gains possession")
			check(arena.reaction_ball.position.distance_to(arena._reaction_hands(target)) < 0.01, "ball reaches actual second receiver")
			arena._start_reaction()
			check(arena.sequential_possession.transfers == 0 and arena.second_release_at < 0, "arena replay clears second transfer")
	arena._load_phase(5)
	arena.reaction_finish_choice.select(0)
	arena.reaction_support_choice.select(0)
	arena._start_reaction()
	arena.sequential_possession.reset(0, 3, 2)
	check(arena.sequential_possession.release(1) and arena.sequential_possession.receive(1), "touch fixture first reception")
	arena.progress = arena._pass_catch_time()
	var carrier: Node3D = arena._possession_player(1)
	# Keep both defenders within touch range after the defensive separation constraint.
	arena._reaction_defenders()[0].position = carrier.position + Vector3(-0.725, 0, 0)
	arena._reaction_defenders()[1].position = carrier.position + Vector3(0.725, 0, 0)
	arena._update_reaction(1.0 / 60.0)
	check(arena.sequential_possession.stopped and arena.sequential_possession.transfers == 1 and arena.second_release_at < 0, "touch prevents second switch")
	arena._load_phase(4)

func check_reaction_pass_timing(arena) -> void:
	check("Trust your support" in arena._coaching_delivery("carrier touched", 0, false, false, false), "failed release coaching reinforces support")
	check("finish the connection" in arena._coaching_delivery("time expired", 0, true, false, false), "incomplete pass coaching does not claim catch")
	check("scissors connected" in arena._coaching_delivery("receiver touched", 0, true, true, true), "completed combination recognized despite unsuccessful outcome")
	var scoring_feedback: String = arena._coaching_delivery("try", 0, true, true, false)
	check("finished the opportunity" in scoring_feedback and "best" not in scoring_feedback, "successful transfer praised without claiming optimality")
	var carry_feedback: String = arena._coaching_delivery("try", 1, false, false, false)
	check("took the opening" in carry_feedback and "best" not in carry_feedback, "successful carry praised without claiming optimality")
	check("review the chase" in arena._coaching_delivery("attack recovered kick", 3, true, false, false), "kick advice is action specific")
	for phase_index in [4, 3, 5]:
		arena._load_phase(phase_index)
		arena.defense_look = 3 if phase_index == 4 else 2
		arena.support_line_choice.select(0)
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

	# Compare release timing under identical initial pressure, without changing defender speed.
	for lane in [0, 1]:
		for timing in [1, 2]:
			arena._load_phase(4)
			arena.defense_look = 0
			arena.support_line_choice.select(0)
			arena.reaction_support_choice.select(lane)
			arena.reaction_draw_choice.select(0)
			arena.reaction_finish_choice.select(0)
			arena.pass_timing_choice.select(timing)
			arena._start_reaction()
			for step in range(34):
				if not arena.playing:
					break
				arena._update_reaction(1.0 / 60.0)
			check((arena.reaction_release != Vector3.ZERO) == (timing == 1), "matched initial setup distinguishes early and delayed release")
			arena._load_phase(4)

	# Reproduce the owner-reported late transfer against carrier rush, both sides.
	for lane in [0, 1]:
		arena._load_phase(4)
		arena.defense_look = 0
		arena.support_line_choice.select(0)
		arena.reaction_support_choice.select(lane)
		arena.reaction_draw_choice.select(0)
		arena.reaction_finish_choice.select(0)
		arena.pass_timing_choice.select(2)
		arena._start_reaction()
		var carrier: Node3D = arena._possession_player(0)
		var pair: Array[Node3D] = arena._reaction_defenders()
		pair[0].position = carrier.position + Vector3(0, 0, -0.4)
		for step in range(600):
			if not arena.playing:
				break
			arena._update_reaction(1.0 / 60.0)
		check(not arena.playing, "carrier rush fixture terminates")
		# Explicitly position a committed defender in tackling range for the failed-release coaching fixture.
		check(arena.reaction_release == Vector3.ZERO, "late transfer stopped before release")
		var side := "outside" if lane == 0 else "inside"
		check("The opportunity was " + side in arena.reaction_feedback.text, "support side prioritized over clearance")
		check("Have another go" in arena.reaction_feedback.text, "specific replay instruction")
		check("held the ball too long" in arena.reaction_feedback.text, "decisive overload correction")
		check("COMMUNICATION" not in arena.reaction_feedback.text, "no redundant communication assessment")
		check("sampled clearance" not in arena.reaction_feedback.text, "no technical clearance jargon in overload report")
	arena._load_phase(4)

func check_running_lines(arena) -> void:
	var geometry = preload("res://playbook/support_running_line.gd")
	for lane in [-4.0, 4.0]:
		for release in [0.55, 1.35]:
			for line in range(1, 5):
				var start: Vector3 = geometry.point_at(0.0, lane, 0.0, line, release)
				var end: Vector3 = geometry.point_at(release, lane, 0.0, line, release)
				var mirror: Vector3 = geometry.point_at(release, -lane, 0.0, line, release)
				check(is_equal_approx(start.x, lane), "route preserves starting lane")
				check(is_equal_approx(end.x, -mirror.x), "route mirrors across pitch")
				check(is_equal_approx(end.z, 11.0 - 2.75 * release), "route preserves longitudinal depth")
				if line == 1:
					check(is_equal_approx(end.x, lane), "straight holds channel")
				elif line == 2:
					check(absf(end.x) < absf(lane), "unders cuts inward")
				else:
					check(absf(end.x) > absf(lane), "outside route increases width")
	for phase_index in [4, 3, 5]:
		arena._load_phase(phase_index)
		arena.reaction_finish_choice.select(0)
		for lane_index in range(3):
			arena.reaction_support_choice.select(lane_index)
			for timing in [1, 2]:
				arena.pass_timing_choice.select(timing)
				for line in range(1, 5):
					arena.support_line_choice.select(line)
					arena._apply_reaction_choices()
					arena._sample_premium_routes()
					var horizon: float = minf(arena._pass_release_time(), 1.1)
					var expected: Vector3 = arena._pass_support_at(horizon)
					check(arena.premium_routes[1][16].is_equal_approx(expected), "preview matches receiver geometry")
					var release_point: Vector3 = arena._reaction_carrier_at(arena._pass_release_time())
					var catch_point: Vector3 = arena._pass_support_at(arena._pass_catch_time())
					check(catch_point.z >= release_point.z, "receiver catch remains behind release position")
	arena.support_line_choice.select(0)
	arena._apply_reaction_choices()
	arena._load_guided_lesson()


func check_switch_geometry(arena) -> void:
	var geometry = preload("res://playbook/switch_running_line.gd")
	for side in [-4.0, 4.0]:
		var release := 0.95
		var catch_time: float = release + arena.CATCH_TIME - arena.RELEASE_TIME
		var origin: Vector3 = geometry.receiver_at(0.0, side, release, catch_time)
		var target: Vector3 = geometry.receiver_at(catch_time, side, release, catch_time)
		var carrier: Vector3 = geometry.carrier_at(release, side, release)
		check(is_equal_approx(origin.x, side), "switch starts in selected lane")
		check(target.x * side < 0.0, "switch crosses to opposite channel")
		check(target.z >= carrier.z, "switch catch behind release")
		for step in range(61):
			var t: float = catch_time * step / 60.0
			var a: Vector3 = geometry.carrier_at(t, side, release)
			var b: Vector3 = geometry.receiver_at(t, side, release, catch_time)
			check(a.distance_to(b) >= 1.0, "switch attackers maintain separation")
	for formation in [4, 3, 5]:
		for lane in [0, 1]:
			arena._load_phase(formation)
			arena.defense_look = 3
			arena.reaction_finish_choice.select(0)
			arena.reaction_support_choice.select(lane)
			arena.support_line_choice.select(5)
			arena._update_pass_timing_control()
			arena._apply_reaction_choices()
			check(arena._switch_active(), "switch available in lateral pass formation")
			check(not arena._can_choose_pass_timing(), "switch uses fixed timing")
			arena._sample_premium_routes()
			check(arena.premium_routes[1][16].is_equal_approx(arena._pass_support_at(arena._pass_catch_time())), "switch preview matches catch")
			if formation == 5:
				for sample in range(61):
					var t: float = arena._pass_catch_time() * sample / 60.0
					var spare: Vector3 = arena._pass_lane_at(t, -arena.reaction_lane, false)
					check(spare.distance_to(arena._pass_support_at(t)) >= 1.0, "third attacker stays clear of switch receiver")
			arena._start_reaction()
			var released := false
			var caught := false
			var defenders_moved := false
			var initial_defender: Vector3 = arena._reaction_defenders()[0].position
			for step in range(360):
				if not arena.playing:
					break
				arena._update_reaction(1.0 / 60.0)
				released = released or arena.reaction_release != Vector3.ZERO
				defenders_moved = defenders_moved or initial_defender.distance_to(arena._reaction_defenders()[0].position) > 0.05
				if arena.progress >= arena._pass_catch_time():
					caught = caught or arena.reaction_ball.position.is_equal_approx(arena._reaction_hands(arena._selected_support()))
			check(released, "switch releases ball")
			check(caught, "switch ball reaches receiver hands")
			check(defenders_moved, "defense moves during switch")
			check(not arena.playing, "switch execution terminates")
			check("Switch / Scissors" in arena.reaction_feedback.text, "report identifies scissors")
			check("paired scissors draw" in arena.reaction_feedback.text, "report identifies actual draw")
			check(("receiver cut inside" if lane == 0 else "receiver cut outside") in arena.reaction_feedback.text, "report reflects mirrored receiver exit")
			check("Keep talking to your teammates" in arena.reaction_feedback.text, "report does not infer verbal communication")
			check("Ball released at 0.95 s (scheduled timing)" in arena.reaction_feedback.text, "report labels scheduled release timing")
			check("FOUR Ps" in arena.reaction_feedback.text, "four principles reported")
			check("starting depth 4.0 m" in arena.reaction_feedback.text, "starting depth captured")
			check("Maximum defender displacement" in arena.reaction_feedback.text, "defender displacement reported")
			check("Watch how the space changes as you move" in arena.reaction_feedback.text, "clearance comparison translated into coaching")
			check("Pass reached support." in arena.reaction_feedback.text, "completed pass evidence reported")
			check("the scissors connected" in arena.reaction_feedback.text, "coaching recognizes completed scissors")
			check("Compare the scissors with a straight support line" in arena.reaction_feedback.text, "scissors replay advice is combination specific")
			check("The result alone does not tell us" in arena.reaction_feedback.text, "outcome is not decision quality")
			arena._load_phase(formation)
	arena.reaction_finish_choice.select(1)
	arena._update_pass_timing_control()
	check(arena.support_line_choice.is_item_disabled(5), "switch disabled for carry")
	arena.support_line_choice.select(0)
	arena.reaction_finish_choice.select(0)
	arena._update_pass_timing_control()
	arena._apply_reaction_choices()

# Matched-condition repeatability baseline; not an opportunity ranking.
func check_spatial_profile() -> void:
	var engine = preload("res://playbook/opportunity_spatial_profile.gd")
	var points: Array[Vector2] = [Vector2(2, 0), Vector2(-2, 0)]
	var samples: Array = [{"time": 0.0, "support": Vector3.ZERO, "defenders": [Vector3(10, 0, 0)]}, {"time": 1.0, "support": Vector3(2, 0, 0), "defenders": [Vector3(3, 0, 0)]}]
	var result: Dictionary = engine.profile(samples, points, "support", 4.0, 1.0)
	check(result["available"] and result["point_count"] == 2 and result["sample_count"] == 2, "multi-point profile preserves dimensions")
	check(is_equal_approx(result["profiles"][0]["peak_margin_seconds"], 1.25), "multi-point profile retains reference margin")
	check(result["profiles"][0]["positive_endpoint_duration_seconds"] == 0.0, "closed window not counted as positive duration")
	check(not engine.profile(samples, points, "missing", 4.0, 1.0)["available"], "missing runner rejected")
	check(not engine.profile(samples, points, "support", NAN, 1.0)["available"], "nonfinite speed rejected")
	samples.append(samples[1])
	check(not engine.profile(samples, points, "support", 4.0, 1.0)["available"], "duplicate telemetry time rejected")

func check_spatial_grid() -> void:
	var grid = preload("res://playbook/opportunity_grid.gd")
	var result: Dictionary = grid.build_grid(Vector2(-12, -15), Vector2(12, 15), 2.0)
	check(result["available"], "spatial grid available")
	check(result["points"].size() == 180, "two metre cell centers")
	var seen: Dictionary = {}
	for point in result["points"]:
		seen[point] = true
	check(seen.size() == 180, "spatial grid unique points")
	for point in result["points"]:
		check(seen.has(-point), "spatial grid mirror symmetry")
	var uneven: Dictionary = grid.build_grid(Vector2(-5, -5), Vector2(5, 5), 3.0)
	check(uneven["points"].size() == 9 and uneven["points"].has(Vector2.ZERO), "nondivisible centered grid")
	check(not grid.build_grid(Vector2(-35, -15), Vector2(12, 15), 2.0)["available"], "outside pitch rejected")
	check(not grid.build_grid(Vector2.ZERO, Vector2.ONE, 0.0)["available"], "zero spacing rejected")
	check(not grid.build_grid(Vector2.ZERO, Vector2.ONE, 2.0)["available"], "empty grid rejected")
	check(not grid.build_grid(Vector2(-34, -50), Vector2(34, 50), 0.01)["available"], "grid budget enforced")

func check_opportunity_geometry() -> void:
	var geometry = preload("res://playbook/opportunity_geometry.gd")
	var defenders: Array[Vector2] = [Vector2(10, 0)]
	var result: Dictionary = geometry.arrival_margin(Vector2(2, 0), Vector2.ZERO, defenders, 4.0, 4.0, 1.0)
	check(is_equal_approx(result["attack_seconds"], 0.5), "arrival model attacker time")
	check(is_equal_approx(result["defense_seconds"], 1.75), "arrival model defender contact time")
	check(is_equal_approx(result["margin_seconds"], 1.25), "arrival model positive margin")
	defenders = [Vector2(-10, 0)]
	var mirror: Dictionary = geometry.arrival_margin(Vector2(-2, 0), Vector2.ZERO, defenders, 4.0, 4.0, 1.0)
	check(is_equal_approx(mirror["margin_seconds"], result["margin_seconds"]), "arrival model mirror symmetry")
	defenders = [Vector2(2, 0), Vector2(10, 0)]
	result = geometry.arrival_margin(Vector2(2, 0), Vector2.ZERO, defenders, 4.0, 4.0, 1.0)
	check(is_equal_approx(result["margin_seconds"], -0.5), "nearest defender closes window")
	check(not geometry.arrival_margin(Vector2.ZERO, Vector2.ZERO, defenders, 0.0, 4.0, 1.0)["available"], "invalid speed rejected")
	defenders.clear()
	check(not geometry.arrival_margin(Vector2.ZERO, Vector2.ZERO, defenders, 4.0, 4.0, 1.0)["available"], "missing defenders not scored")

func check_opportunity_windows() -> void:
	var geometry = preload("res://playbook/opportunity_geometry.gd")
	var points: Array[Vector2] = [Vector2(0, 1), Vector2(0, -1), Vector2(0, 1)]
	var defenders: Array[Vector2] = [Vector2(10, 0)]
	var zone: Dictionary = geometry.sample_zone(points, Vector2.ZERO, defenders, 4.0, 4.0, 1.0)
	check(zone["available"] and zone["samples"].size() == 2, "zone deduplicates field points")
	check(zone["positive_count"] == 2 and zone["best_points"].size() == 2, "zone retains tied positive points")
	var samples: Array[Dictionary] = [{"time": 0.0, "margin_seconds": -1.0}, {"time": 1.0, "margin_seconds": 0.5}, {"time": 2.0, "margin_seconds": 1.0}, {"time": 3.0, "margin_seconds": -0.5}, {"time": 4.0, "margin_seconds": 0.2}]
	var window: Dictionary = geometry.summarize_window(samples)
	check(window["available"], "window evidence available")
	check(is_equal_approx(window["positive_endpoint_duration_seconds"], 1.0), "separated openings not counted as continuous")
	check(window["first_positive_seconds"] == 1.0 and window["last_positive_seconds"] == 4.0, "window positive sample bounds")
	check(window["peak_margin_seconds"] == 1.0, "window peak margin")
	samples.append({"time": 4.0, "margin_seconds": 1.0})
	check(not geometry.summarize_window(samples)["available"], "duplicate timestamps rejected")

func check_tactical_candidates() -> void:
	var registry = preload("res://playbook/tactical_candidates.gd")
	check(registry.enumerate(0).is_empty(), "unsupported formation has no candidates")
	for formation in [3, 4, 5]:
		var candidates: Array[Dictionary] = registry.enumerate(formation)
		check(candidates.size() == 182, "canonical selector candidate count")
		var seen: Dictionary = {}
		var switches := 0
		for candidate in candidates:
			var key := str(candidate)
			check(not seen.has(key), "candidate selector tuple is unique")
			seen[key] = true
			if candidate["line"] == 5:
				switches += 1
				check(candidate["finish"] == 0 and candidate["lane"] != 2 and candidate["timing"] == 0, "switch compatibility")
			if candidate["finish"] != 0:
				check(candidate["timing"] == 0, "nonpass timing canonicalized")
		check(switches == 2, "both mirrored switches included")

# Offline comparison only: no player score, law verdict or production UI mutation.
func check_comparative_execution(arena) -> void:
	var geometry = preload("res://playbook/opportunity_geometry.gd")
	var registry = preload("res://playbook/tactical_candidates.gd")
	for formation in [4, 3, 5]:
		var initial_defenders: Array[Vector3] = []
		var completed := 0
		for candidate in registry.enumerate(formation):
			# Bounded first matrix: straight, unders, overs, hold width and scissors.
			if candidate["finish"] != 0 or candidate["lane"] != 0 or candidate["draw"] != 1 or candidate["line"] == 0:
				continue
			if candidate["line"] != 5 and candidate["timing"] != 1:
				continue
			arena._load_phase(formation)
			arena.defense_look = 3
			arena.reaction_finish_choice.select(candidate["finish"])
			arena.reaction_support_choice.select(candidate["lane"])
			arena.reaction_draw_choice.select(candidate["draw"])
			arena.support_line_choice.select(candidate["line"])
			arena.pass_timing_choice.select(candidate["timing"])
			arena._start_reaction()
			var positions: Array[Vector3] = []
			for defender in arena._reaction_defenders():
				positions.append(defender.position)
			if completed == 0:
				initial_defenders = positions.duplicate()
			check(positions == initial_defenders, "comparison uses matched defender start")
			check(arena.support_line == candidate["line"] and arena.pass_timing == candidate["timing"], "comparison executes requested route and timing")
			for step in range(600):
				if not arena.playing:
					break
				arena._update_reaction(1.0 / 60.0)
			check(not arena.playing and arena.iq_attempt.get("completed", false), "comparison reaches terminal outcome")
			var profile: Dictionary = geometry.profile_target(arena.iq_attempt["space_samples"], Vector2(0, -3), "support", 4.0, 1.0)
			check(profile.get("available", false), "comparison produces reference profile")
			if profile.get("available", false):
				var evidence := {"schema_version": 1, "formation": formation, "defense": arena.defense_look,
					"candidate": candidate, "target_x": 0.0, "target_z": -3.0,
					"reference_speed": 4.0, "contact_radius": 1.0, "timestep": 1.0 / 60.0,
					"outcome": arena.iq_attempt.get("outcome", ""),
					"released": arena.iq_attempt.get("released", false),
					"catch_evidence": arena.iq_attempt.get("catch_evidence", false),
					"sample_count": profile["samples"].size(),
					"peak_margin_seconds": profile["peak_margin_seconds"],
					"first_positive_seconds": profile["first_positive_seconds"],
					"last_positive_seconds": profile["last_positive_seconds"],
					"positive_endpoint_duration_seconds": profile["positive_endpoint_duration_seconds"],
					"law_status": "unverified", "ranking_status": "not_ranked"}
				print("RUGBY_COMPARISON_EVIDENCE " + JSON.stringify(evidence))
			completed += 1
		check(completed == 5, "five compatible route candidates executed")

func check_controlled_baseline(arena) -> void:
	for formation in [4, 3, 5]:
		var baseline: Dictionary = {}
		for repetition in range(2):
			arena._load_phase(formation)
			arena.defense_look = 3
			arena.reaction_finish_choice.select(0)
			arena.reaction_support_choice.select(0)
			arena.reaction_draw_choice.select(1)
			arena.support_line_choice.select(1)
			arena.pass_timing_choice.select(1)
			arena._start_reaction()
			var initial_positions: Array[Vector3] = []
			for defender in arena._reaction_defenders():
				initial_positions.append(defender.position)
			for step in range(600):
				if not arena.playing:
					break
				arena._update_reaction(1.0 / 60.0)
			check(not arena.playing and arena.iq_attempt.get("completed", false), "controlled rep completes")
			if repetition == 0:
				baseline = arena.iq_attempt.duplicate(true)
				baseline["initial_defenders"] = initial_positions
			else:
				check(initial_positions == baseline["initial_defenders"], "matched initial defender positions")
				for field in ["phase", "defense", "support_lane", "draw", "finish", "timing", "running_line", "outcome", "released", "catch_evidence"]:
					check(arena.iq_attempt.get(field) == baseline.get(field), "repeatable controlled field: " + field)
				for field in ["elapsed_seconds", "sampled_inside_clearance", "sampled_outside_clearance"]:
					check(is_equal_approx(float(arena.iq_attempt[field]), float(baseline[field])), "repeatable controlled measurement: " + field)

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
	check("Watch how the defenders move" in arena.reaction_feedback.text or "The defender started by protecting the passing lane." in arena.reaction_feedback.text, "report recognizes the defensive picture")
	check("SPACE[/color]" in arena.reaction_feedback.text and "guaranteed access" not in arena.reaction_feedback.text, "report identifies space without promising access")
	check("sampled clearance" not in arena.reaction_feedback.text, "space coaching does not expose sampled measurements")
	check("Be ready for the next opportunity" in arena.reaction_feedback.text, "no unsupported continuity assessment")
	check("call timing not measured" not in arena.reaction_feedback.text, "no irrelevant communication disclaimer")
	check("COMMUNICATION" not in arena.reaction_feedback.text, "guided report omits redundant communication")
	check("Maximum defender displacement" not in arena.reaction_feedback.text and "sampled clearance" not in arena.reaction_feedback.text, "guided report hides engineering measurements")
	check("The result alone does not tell us" not in arena.reaction_feedback.text, "guided report uses actionable comparison")
	check("FOUR Ps" in arena.reaction_feedback.text, "guided report retains four principles")
	check(arena.iq_attempt.has("sampled_inside_clearance") and arena.iq_attempt.has("sampled_outside_clearance"), "internal clearance evidence retained")
	if arena.iq_attempt.get("catch_evidence", false):
		check("Pass reached support." in arena.reaction_feedback.text, "scheduled transfer evidence qualified")
	check("not independent catch verification" not in arena.reaction_feedback.text and "causation not established" not in arena.reaction_feedback.text, "player report excludes engineering disclaimers")
	check(arena.reaction_report_ready and arena.premium_report_button.visible, "coach report action restored")
	check(arena.premium_review.text.ends_with(arena.reaction_feedback.text), "coach report includes full engine text")
	check(arena.premium_next.visible == (arena.guided_index < 4), "next lesson only where available")

func check_channel_hold_coaching(arena) -> void:
	for lane in [0, 1]:
		for finish in [0, 1]:
			arena._load_phase(4)
			arena.defense_look = 3
			arena.support_line_choice.select(0)
			arena.reaction_support_choice.select(lane)
			arena.reaction_draw_choice.select(1)
			arena.reaction_finish_choice.select(finish)
			arena.pass_timing_choice.select(1 if finish == 0 else 0)
			arena._start_reaction()
			for step in range(600):
				if not arena.playing:
					break
				arena._update_reaction(1.0 / 60.0)
			check(not arena.playing, "channel hold fixture terminates")
			var report: String = arena.reaction_feedback.text
			check("The defender started by protecting the passing lane." in report, "channel hold read matches policy")
			check("Threaten the space in front of the carrier" in report, "channel hold teaches carrier threat")
			if finish == 1 and arena.iq_attempt.get("outcome", "") == "try":
				check("Good decision to carry" in report, "successful carry receives positive coaching")
			elif finish == 0 and arena.iq_attempt.get("catch_evidence", false):
				check("You connected with your teammate" in report, "completed transfer recognized")
			check("Have another go" in report, "channel hold replay action")
	arena._load_phase(4)
	arena.support_line_choice.select(0)
	arena.pass_timing_choice.select(0)
	arena.reaction_finish_choice.select(0)
	arena._apply_reaction_choices()

func check_closing_pressure_coaching() -> void:
	var profiles = preload("res://playbook/iq_coaching_engine.gd")
	for profile in ["commit_and_pass", "carry_or_pass", "create_space", "use_overload"]:
		var stopped: Dictionary = profiles.evaluate(profile, {"outcome": "carrier touched", "finish": 0, "released": false, "caught": false})
		check("earlier release" in str(stopped.get("cue", "")), "profile handles stopped pass: " + profile)
		var connected: Dictionary = profiles.evaluate(profile, {"outcome": "try", "finish": 0, "released": true, "caught": true})
		check(not str(connected.get("cue", "")).is_empty() and not connected.has("iq"), "profile preserves observed outcome: " + profile)
		check(profiles.evaluate(profile, {}).is_empty(), "profile rejects missing evidence: " + profile)
	check(profiles.evaluate("unknown", {"outcome": "try", "finish": 1}).is_empty(), "unknown profile falls back")
	var engine = preload("res://playbook/iq_coaching_engine.gd")
	var stopped: Dictionary = engine.evaluate("closing_pressure", {"outcome": "carrier touched", "finish": 0, "released": false, "caught": false})
	check("stopped before the pass" in stopped["iq"], "closing pressure identifies stopped carrier")
	check("Early Pass" in stopped["next"], "closing pressure offers timing correction")
	var scored: Dictionary = engine.evaluate("closing_pressure", {"outcome": "try", "finish": 0, "released": true, "caught": true})
	check("connected and scored" in scored["coach"], "closing pressure praises completed scoring transfer")
	var covered: Dictionary = engine.evaluate("closing_pressure", {"outcome": "receiver touched", "finish": 0, "released": true, "caught": true})
	check("Good connection" in covered["coach"] and "scored" not in covered["coach"], "closing pressure distinguishes covered receiver")
	var incomplete: Dictionary = engine.evaluate("closing_pressure", {"outcome": "time ran out", "finish": 0, "released": true, "caught": false})
	check("before support received" in incomplete["iq"], "closing pressure recognizes incomplete transfer")
	var carry: Dictionary = engine.evaluate("closing_pressure", {"outcome": "try", "finish": 1, "released": false, "caught": false})
	check("took the opening" in carry["coach"], "closing pressure recognizes successful carry")
	check(engine.evaluate("unknown", {}).is_empty(), "unsupported profile preserves existing fallback")

func check_sequential_possession() -> void:
	var state = preload("res://playbook/sequential_possession.gd").new()
	state.reset(0, 3, 2)
	check(state.carrier == 0 and state.second_action == 3 and state.second_receiver == 2, "initial carrier and planned switch")
	check(not state.release(0) and not state.release(3), "invalid receiver rejected")
	check(state.release(1) and state.carrier == -1, "first release clears carrier")
	check(not state.release(2) and not state.receive(2), "in-flight ownership protected")
	check(state.receive(1) and state.carrier == 1, "first catch")
	check(state.release(2) and state.receive(2), "second transfer")
	check(state.everyone_possessed() and state.transfers == 2, "all three possessed")
	check(not state.release(0), "third transfer rejected")
	state.reset(0, 3, 0)
	check(state.history.size() == 1 and state.transfers == 0, "replay resets history")
	check(state.release(1) and state.receive(1) and state.release(0) and state.receive(0), "return to original passer")
	check(not state.everyone_possessed(), "repeat receiver is not third player")
	state.stop()
	check(not state.release(2), "stopped play rejects release")
	state.reset(0)
	check(state.release(1), "release before interruption")
	state.stop()
	check(not state.receive(1), "stopped flight rejects catch")
	state.reset(3)
	check(state.stopped and state.history.is_empty() and not state.release(1), "invalid initial carrier rejected")
	for action in [1, 2, 3]:
		for receiver in [0, 2]:
			state.reset(0, action, receiver)
			check(not state.release_second(), "second transfer cannot precede first catch")
			check(state.release(1) and state.receive(1), "planned sequence first catch")
			check(state.can_release_second() and state.release_second(), "planned second transfer releases")
			check(state.receive(receiver) and state.carrier == receiver, "planned receiver takes possession")
			check(not state.release_second(), "planned action cannot repeat")
	for action in [0, 4, 5]:
		state.reset(0, action, 2)
		check(state.release(1) and state.receive(1) and not state.release_second(), "non-pass action does not transfer possession")
	state.reset(0, 3, 1)
	check(state.release(1) and state.receive(1) and not state.release_second(), "second self-pass rejected")
	state.reset(0, 3, 2)
	check(state.release(1) and state.receive(1), "interrupted sequence first catch")
	state.stop()
	check(not state.release_second(), "touch prevents planned second release")

func check_first_kick_possession() -> void:
	var state = preload("res://playbook/sequential_possession.gd").new()
	for receiver in range(3):
		state.reset(0)
		check(state.release_first_kick(), "first kick release")
		check(state.carrier == -1 and state.kick_in_flight and state.history == [0], "loose ball preserves prior history")
		check(not state.release_first_kick() and not state.release(1) and not state.receive(1), "kick flight excludes competing transfer")
		check(not state.recover_second_kick(-1) and not state.recover_second_kick(3), "invalid kick recovery rejected")
		check(state.recover_second_kick(receiver), "eligible identity recovers first kick")
		check(state.carrier == receiver and state.history == [0, receiver] and state.transfers == 1, "first recovery records actual identity")
		check(not state.kick_in_flight and not state.release_first_kick() and not state.recover_second_kick(receiver), "first kick cannot repeat")
		state.reset(0)
		check(state.history == [0] and state.carrier == 0 and state.transfers == 0 and not state.kick_in_flight, "first kick replay resets state")
	state.reset(0)
	check(state.release_first_kick() and state.concede_second_kick(), "first kick defensive recovery")
	check(state.stopped and state.kick_recovered_by_defense and state.carrier == -1, "defensive recovery clears attacking possession")
	check(not state.recover_second_kick(1), "defensive recovery cannot be reversed")
	state.reset(0)
	check(not state.kick_recovered_by_defense and state.release_first_kick(), "replay clears defensive recovery")
	state.stop()
	check(not state.kick_in_flight and not state.recover_second_kick(0), "interruption cancels kick recovery")

func check_shared_tactical_card(arena) -> void:
	arena._load_phase(5)
	arena._sync_execution_hud()
	arena._refresh_premium_card()
	check(arena.premium_card.is_visible_in_tree(), "free play shared card visible")
	check(arena.premium_formation.visible and not arena.premium_question.visible and not arena.premium_progress.visible, "free play mode-specific controls")
	arena.premium_choices[0].pressed.emit()
	arena.premium_selectors[0].item_selected.emit(0)
	arena.premium_selectors[3].item_selected.emit(5)
	check(arena.premium_selectors[3].is_visible_in_tree(), "free play running line accessible")
	check(arena.premium_selectors[4].is_visible_in_tree() and arena.premium_selectors[4].item_count == 9, "second action visible after switch")
	for action in range(9):
		arena.premium_selectors[4].item_selected.emit(action)
		check(arena.second_action_choice.selected == action, "shared second selector drives engine")
		check(arena.premium_selectors[5].visible == (action in [1, 2]), "second timing conditional")
	arena.premium_selectors[4].item_selected.emit(4)
	check(arena.premium_plan.text.contains("A2 receives") and arena.premium_plan.text.contains("(A3)"), "plan identifies third receiver")
	arena._start_reaction()
	check(arena.sequential_possession.second_action == 3 and arena.sequential_possession.second_receiver == 2, "double switch reaches execution")
	arena._load_phase(5)
	arena._sync_execution_hud()
	arena._toggle_guided_mode()
	arena.guided_index = 3
	arena._load_guided_lesson()
	arena.premium_choices[0].pressed.emit()
	arena.premium_selectors[3].item_selected.emit(5)
	check(arena.premium_question.visible and not arena.premium_formation.visible, "guided card retains question")
	check(arena.premium_selectors[4].is_visible_in_tree(), "guided 3v2 exposes second decision")
	arena.premium_selectors[4].item_selected.emit(3)
	arena._start_reaction()
	check(arena.sequential_possession.second_action == 3 and arena.sequential_possession.second_receiver == 0, "guided return switch reaches engine")
	arena._load_phase(5)
	arena._toggle_guided_mode()
	arena.premium_choices[1].pressed.emit()
	check(not arena.premium_selectors[4].visible, "carry hides incompatible second action")
	arena.premium_choices[0].pressed.emit()
	arena.premium_formation.item_selected.emit(4)
	check(arena.phase == 4 and not arena.premium_selectors[4].visible, "formation selection hides incompatible sequence")
	arena.support_line_choice.select(0)
	arena._load_phase(4)


func check_interactive_possession() -> void:
	set_meta("interactive_free_play_launch", {"phase": 5, "scenario": 2, "play_id": "m04", "defense_look": 0})
	var drill = load("res://scenes/training_drill.tscn").instantiate()
	root.add_child(drill)
	drill.set_physics_process(false)
	drill.follow_ball = true
	drill.waiting_to_start = false
	var roster: Array = drill._attack_roster()
	var original: RugbyPlayer = roster[0]
	check(drill.possession == original and drill.controlled_player == original, "interactive initial carrier controlled")
	for receiver in [roster[1], roster[2], original]:
		drill._pass_cooldown = 0.0
		drill.pending_receiver = receiver
		drill._pass_ball()
		check(drill.possession == null and drill.pass_target == receiver, "interactive user pass selects intended receiver")
		var launch: Vector3 = drill.ball.global_position
		var launch_velocity: Vector3 = drill.ball.linear_velocity
		var gravity := float(ProjectSettings.get_setting("physics/3d/default_gravity", 9.8))
		check(launch_velocity.length() > 0.1, "interactive pass launches with velocity")
		for frame in range(1, 121):
			var elapsed := float(frame) / 120.0
			drill.ball.global_position = launch + launch_velocity * elapsed + Vector3.DOWN * gravity * elapsed * elapsed * 0.5
			drill._update_ball(1.0 / 120.0)
			if drill.possession != null:
				break
		print("INTERACTIVE_FLIGHT receiver=", receiver.name, " possession=", drill.possession, " launch_speed=", launch_velocity.length(), " distance=", launch.distance_to(drill._ball_hold_position(receiver)))
		check(drill.possession == receiver and drill.controlled_player == receiver, "interactive catch transfers control to actual receiver")
		var carrier: RugbyPlayer = receiver
		for shift in [Vector3.ZERO, Vector3(-1, 0, -2)]:
			carrier.global_position += shift
			var reconnect_targets: Array[Vector3] = []
			for runner in roster:
				if runner == carrier:
					continue
				var target: Vector3 = drill._interactive_reconnect_target(runner, carrier)
				check(is_equal_approx(target.z - carrier.global_position.z, 2.0), "interactive support reconnects behind current carrier")
				reconnect_targets.append(target)
				drill._run_support(runner, 0.0)
				check(runner.velocity_target.dot(target - runner.global_position) >= -0.001, "interactive support drives toward reconnect target")
			check(reconnect_targets.size() == 2 and absf(reconnect_targets[0].x - reconnect_targets[1].x) >= 5.9, "interactive support maintains separate channels")
	drill._reset_drill()
	check(drill.possession == original and drill.controlled_player == original, "interactive reset restores initial carrier")
	drill.free()

func check_interactive_connected_attack() -> void:
	set_meta("interactive_free_play_launch", {"phase": 5, "scenario": 2, "play_id": "m04", "defense_look": 0})
	var drill = load("res://scenes/training_drill.tscn").instantiate()
	root.add_child(drill)
	drill.set_physics_process(false)
	drill.waiting_to_start = false
	drill.follow_ball = true
	var roster: Array = drill._attack_roster()
	var defenders: Array = drill._defense_roster()
	for opponent in defenders:
		opponent.control_enabled = true
		opponent.velocity = Vector3.ZERO
	for receiver in [roster[1], roster[2]]:
		drill._pass_cooldown = 0.0
		drill.pending_receiver = receiver
		drill._pass_ball()
		var launch: Vector3 = drill.ball.global_position
		var velocity: Vector3 = drill.ball.linear_velocity
		var gravity := float(ProjectSettings.get_setting("physics/3d/default_gravity", 9.8))
		for frame in range(1, 121):
			var elapsed := float(frame) / 120.0
			drill._update_ai(1.0 / 120.0)
			drill._update_extra_players()
			for opponent in defenders:
				opponent._physics_process(1.0 / 120.0)
			drill.ball.global_position = launch + velocity * elapsed + Vector3.DOWN * gravity * elapsed * elapsed * 0.5
			drill._update_ball(1.0 / 120.0)
			if drill.possession != null:
				break
		check(drill.possession == receiver and drill.controlled_player == receiver, "interactive connected attack completes pass against pursuing defenders")
		if drill.possession != receiver:
			break
		for runner in roster:
			if runner != receiver:
				drill._run_support(runner, 0.0)
				var target: Vector3 = drill._interactive_reconnect_target(runner, receiver)
				check(runner.velocity_target.dot(target - runner.global_position) >= -0.001, "interactive connected attack restores support after reception")
	drill.free()

func check_interactive_route_freedom() -> void:
	set_meta("interactive_free_play_launch", {"phase": 5, "scenario": 2, "play_id": "m04", "defense_look": 0})
	var drill = load("res://scenes/training_drill.tscn").instantiate()
	root.add_child(drill)
	drill.set_physics_process(false)
	drill.waiting_to_start = false
	var carrier: RugbyPlayer = drill.controlled_player
	var origin: Vector3 = carrier.global_position
	carrier.set_ai_velocity(Vector3.LEFT)
	var commanded: Vector3 = carrier.velocity_target
	drill._run_support(carrier, 0.0)
	check(commanded.x < -0.1 and carrier.velocity_target == commanded, "interactive controlled carrier is not overridden by support route")
	carrier.global_position = origin + Vector3(-2, 0, 0)
	drill._update_ai(1.0 / 60.0)
	check(carrier.global_position.distance_to(origin) >= 1.99, "interactive route does not snap controlled carrier to scripted position")
	check(carrier.velocity_target == commanded, "interactive AI preserves controlled carrier direction")
	drill._reset_drill()
	check(carrier.global_position.distance_to(origin) < 0.01, "interactive reset restores playbook origin after deviation")
	drill.free()

func check_interactive_pursuit_motion() -> void:
	set_meta("interactive_free_play_launch", {"phase": 5, "scenario": 2, "play_id": "m04", "defense_look": 0})
	var drill = load("res://scenes/training_drill.tscn").instantiate()
	root.add_child(drill)
	drill.set_physics_process(false)
	drill.waiting_to_start = false
	var carrier: RugbyPlayer = drill._attack_roster()[0]
	var opponent: RugbyPlayer = drill._defense_roster()[0]
	var origin: Vector3 = opponent.global_position
	opponent.control_enabled = true
	opponent.velocity = Vector3.ZERO
	for frame in range(30):
		carrier.global_position += Vector3(0.025, 0, -0.025)
		drill._update_ai(1.0 / 60.0)
		drill._update_extra_players()
		opponent._physics_process(1.0 / 60.0)
		check(Vector2(opponent.velocity.x, opponent.velocity.z).length() <= 3.601, "interactive pursuit respects speed cap during movement")
	check(opponent.global_position.distance_to(origin) > 0.1, "interactive defender moves during continuous pursuit")
	drill.free()

func check_interactive_defensive_outcomes() -> void:
	for covered in [false, true]:
		set_meta("interactive_free_play_launch", {"phase": 4, "scenario": 0, "play_id": "m01", "defense_look": 0})
		var drill = load("res://scenes/training_drill.tscn").instantiate()
		root.add_child(drill)
		drill.set_physics_process(false)
		drill.waiting_to_start = false
		var carrier: RugbyPlayer = drill._attack_roster()[0]
		var receiver: RugbyPlayer = drill._attack_roster()[1]
		var opponent: RugbyPlayer = drill._defense_roster()[0]
		drill._tackle_cooldown = 0.0
		if covered:
			opponent.global_position = carrier.global_position + Vector3(0, 0, -0.4)
			drill._update_ai(1.0 / 60.0)
			check(drill.possession == opponent and drill._game_over, "interactive close defender can stop carrier")
			drill.pending_receiver = receiver
			drill._pass_ball()
			check(drill.possession == opponent, "interactive stopped carrier cannot release pass")
		else:
			opponent.global_position = carrier.global_position + Vector3(0, 0, -4)
			drill._update_ai(1.0 / 60.0)
			check(drill.possession == carrier and not drill._game_over, "interactive open carrier retains early pass opportunity")
			drill.pending_receiver = receiver
			drill._pass_ball()
			check(drill.pass_target == receiver and drill.possession == null, "interactive early pass releases before contact")
		drill.free()

func check_interactive_moving_receiver() -> void:
	for lane in [1, 2]:
		set_meta("interactive_free_play_launch", {"phase": 5, "scenario": 2, "play_id": "m04", "defense_look": 0})
		var drill = load("res://scenes/training_drill.tscn").instantiate()
		root.add_child(drill)
		drill.set_physics_process(false)
		drill.follow_ball = true
		drill.waiting_to_start = false
		var receiver: RugbyPlayer = drill._attack_roster()[lane]
		var origin: Vector3 = receiver.global_position
		var running_velocity := Vector3(0, 0, -2.5)
		receiver.velocity = running_velocity
		drill.pending_receiver = receiver
		drill._pass_ball()
		var launch: Vector3 = drill.ball.global_position
		var launch_velocity: Vector3 = drill.ball.linear_velocity
		var gravity := float(ProjectSettings.get_setting("physics/3d/default_gravity", 9.8))
		for frame in range(1, 121):
			var elapsed := float(frame) / 120.0
			receiver.global_position = origin + running_velocity * elapsed
			drill.ball.global_position = launch + launch_velocity * elapsed + Vector3.DOWN * gravity * elapsed * elapsed * 0.5
			drill._update_ball(1.0 / 120.0)
			if drill.possession != null:
				break
		check(receiver.global_position.distance_to(origin) > 0.25, "interactive receiver moves during pass flight")
		check(drill.possession == receiver and drill.controlled_player == receiver, "interactive moving receiver catches and gains control")
		drill.free()

func check_interactive_geometry() -> void:
	for play_id in ["m01", "m02", "m03", "m04", "m05", "m06"]:
		var phase_index := 3 if play_id in ["m01", "m02"] else 5
		var scenario := 1 if phase_index == 3 else 2
		set_meta("interactive_free_play_launch", {"phase": phase_index, "scenario": scenario, "play_id": play_id, "defense_look": 0})
		var drill = load("res://scenes/training_drill.tscn").instantiate()
		root.add_child(drill)
		drill.set_physics_process(false)
		var pictures: Array = []
		var pursuit_pictures: Array = []
		for look in range(4):
			drill.interactive_defense_look = look
			drill._reset_drill()
			var positions: Array[Vector3] = []
			for opponent in drill._defense_roster():
				positions.append(opponent.global_position)
			check(not pictures.has(positions), "interactive defensive picture has distinct geometry")
			pictures.append(positions)
			var observed_position := Vector3(0, 0.03, 5)
			var targets: Array[Vector3] = []
			for opponent in drill._defense_roster():
				targets.append(drill._interactive_defense_target(opponent, observed_position))
			check(not pursuit_pictures.has(targets), "interactive defensive picture has distinct pursuit targets")
			pursuit_pictures.append(targets)
			if look == 3:
				check(targets[1].z < targets[0].z - 2.9, "deep cover maintains depth relative to pressing defender")
			if look == 1:
				check(targets[0].distance_to(targets[1]) <= 1.51, "blitz converges through narrow channels")
			var attack_positions: Array[Vector3] = []
			for runner in drill._attack_roster():
				attack_positions.append(runner.global_position)
				var points: Array = drill.tactical_routes.get(runner, [])
				check(points.size() >= 4 and points[0].is_equal_approx(runner.global_position), "original route starts at selected play position")
				runner.global_position += Vector3(1, 0, 1)
			drill._defense_roster()[0].global_position += Vector3(1, 0, 1)
			drill._reset_drill()
			for i in range(positions.size()):
				check(drill._defense_roster()[i].global_position.is_equal_approx(positions[i]), "reset restores defensive picture")
			for i in range(attack_positions.size()):
				check(drill._attack_roster()[i].global_position.is_equal_approx(attack_positions[i]), "reset restores original attack geometry")
		drill.free()

func check_canonical_defensive_pictures() -> void:
	var catalog: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://playbook/interactive_catalog.json"))
	for play_id in ["m01", "m02", "m03", "m04", "m05", "m06"]:
		var formats := ["2v1", "2v2"] if play_id in ["m01", "m02"] else ["3v2"]
		for format in formats:
			var phase_index := 4 if format == "2v1" else (3 if format == "2v2" else 5)
			var scenario := 0 if phase_index == 4 else (1 if phase_index == 3 else 2)
			set_meta("interactive_free_play_launch", {"phase": phase_index, "scenario": scenario, "play_id": play_id, "defense_picture": "hold", "defense_look": 0})
			var drill = load("res://scenes/training_drill.tscn").instantiate()
			root.add_child(drill)
			drill.set_physics_process(false)
			check(drill.interactive_defense_picture == "hold", "canonical launch retains picture")
			for picture in ["drift", "hold", "rush", "compressed", "wide", "dogleg"]:
				drill.interactive_defense_picture = picture
				drill._reset_drill()
				var frames: Array = catalog["geometry"][play_id][format][picture]
				check(not frames.is_empty(), "canonical picture exists")
				for side in ["attack", "defense"]:
					var roster: Array = drill._attack_roster() if side == "attack" else drill._defense_roster()
					var positions: Array = frames[0][side]
					check(roster.size() == positions.size(), "canonical roster matches")
					for i in range(mini(roster.size(), positions.size())):
						var point: Dictionary = positions[i]
						var expected := Vector3(float(point["y"]) - 7.0, 0.03, 12.0 - float(point["x"]))
						check(roster[i].global_position.is_equal_approx(expected), "canonical starting coordinate matches")
						roster[i].global_position += Vector3(1, 0, 1)
				drill._reset_drill()
				var opponent: RugbyPlayer = drill._defense_roster()[0]
				var point: Dictionary = frames[0]["defense"][0]
				check(opponent.global_position.is_equal_approx(Vector3(float(point["y"]) - 7.0, 0.03, 12.0 - float(point["x"]))), "canonical reset restores defender")
				var cap := 4.2 if picture == "rush" else 3.6
				check(drill._free_defense_speed_scale(opponent) * opponent.movement_speed <= cap + 0.001, "canonical pursuit respects cap")
			drill.free()

func check_canonical_preview_return() -> void:
	var live_arena = preload("res://playbook/playbook_arena.tscn").instantiate()
	root.add_child(live_arena)
	check(live_arena.live_control_enabled, "ordinary Free Play defaults to manual control")
	check(live_arena.premium_control_mode.visible and live_arena.premium_control_mode.selected == 0, "Free Play selector defaults to Player Control")
	live_arena.premium_control_mode.item_selected.emit(1)
	check(not live_arena.live_control_enabled and live_arena.premium_control_mode.selected == 1, "Activate Simulation selects automated mode")
	live_arena.premium_control_mode.item_selected.emit(0)
	check(live_arena.live_control_enabled and live_arena.premium_control_mode.selected == 0, "return to Player Control restores manual mode")
	live_arena._start_reaction()
	var carrier: RugbyPlayer = live_arena.live_controlled_player
	check(is_instance_valid(carrier) and carrier.control_enabled and carrier.is_physics_processing(), "live path activates existing player physics")
	var live_origin: Vector3 = carrier.position
	for tick in range(12):
		carrier._physics_process(0.016)
	check(Vector2(carrier.position.x - live_origin.x, carrier.position.z - live_origin.z).length() < 0.01, "live carrier has no scripted planar movement without input")
	carrier.touch_direction = Vector2(1, 0)
	for tick in range(30):
		carrier._physics_process(0.016)
	check(Vector2(carrier.position.x - live_origin.x, carrier.position.z - live_origin.z).length() > 0.1, "existing touch direction moves live carrier")
	live_arena._process(0.016)
	check(live_arena.reaction_ball.position.distance_to(live_arena._reaction_hands(carrier)) < 0.01, "ball follows live carrier")
	carrier.touch_direction = Vector2.ZERO
	var live_receivers: Array[RugbyPlayer] = live_arena._live_passing_options()
	check(live_receivers.size() == 2, "live 3v2 has two eligible receivers")
	if live_receivers.size() == 2:
		var first_receiver: RugbyPlayer = live_receivers[0]
		var second_receiver: RugbyPlayer = live_receivers[1]
		first_receiver.position = carrier.position + Vector3(3, 0, 2)
		second_receiver.position = carrier.position + Vector3(-3, 0, 4)
		# This fixture advances only ball flight; explicitly make both receivers stationary.
		first_receiver.velocity = Vector3.ZERO
		second_receiver.velocity = Vector3.ZERO
		check(live_arena._begin_live_pass(first_receiver), "first live pass releases")
		check(live_arena.live_controlled_player == carrier, "control remains with sender before catch")
		for live_tick in range(100):
			if live_arena.live_controlled_player != carrier or not live_arena.playing:
				break
			live_arena._update_live_pass(0.016)
		check(live_arena.live_controlled_player == first_receiver, "first catch transfers control")
		check(live_arena._begin_live_pass(second_receiver), "second live pass releases")
		for live_tick in range(100):
			if live_arena.live_controlled_player != first_receiver or not live_arena.playing:
				break
			live_arena._update_live_pass(0.016)
		check(live_arena.live_controlled_player == second_receiver, "second catch transfers control to third attacker")
		if live_arena.live_controlled_player == second_receiver:
			check(second_receiver.control_enabled and second_receiver.is_physics_processing(), "receiving avatar accepts manual input")
			check(not first_receiver.control_enabled and not carrier.control_enabled, "previous carriers relinquish manual input")
			var received_origin: Vector3 = second_receiver.position
			second_receiver.touch_direction = Vector2(1, 0)
			for tick in range(30):
				second_receiver._physics_process(0.016)
			check(Vector2(second_receiver.position.x - received_origin.x, second_receiver.position.z - received_origin.z).length() > 0.1, "receiving avatar moves under manual input after catch")
			second_receiver.touch_direction = Vector2.ZERO
		# Independently verify the shared flight predicts a genuinely moving receiver.
		var moving_origin := Vector3(0, 1, 0)
		var moving_target := Vector3(4, 1, 3)
		var moving_velocity := Vector3(2, 0, -1)
		var moving_flight := preload("res://scripts/game/shared_pass_flight.gd").flight(moving_origin, moving_target, moving_velocity)
		var duration: float = moving_flight["duration"]
		var gravity := float(ProjectSettings.get_setting("physics/3d/default_gravity", 9.8))
		var arrival: Vector3 = moving_origin + moving_flight["velocity"] * duration - Vector3.UP * gravity * duration * duration * 0.5
		check(arrival.distance_to(moving_target + moving_velocity * duration) < 0.01, "shared pass flight leads a moving receiver")
	live_arena._load_phase(5)
	check(not carrier.is_physics_processing() and not carrier.control_enabled and carrier.touch_direction == Vector2.ZERO and not live_arena.live_joystick.visible, "reset releases existing controller and joystick")
	live_arena.free()
	# Isolated manual kick lifecycle, without scripted tactical movement.
	var kick_arena = preload("res://playbook/playbook_arena.tscn").instantiate()
	root.add_child(kick_arena)
	kick_arena._start_reaction()
	var kicker: RugbyPlayer = kick_arena.live_controlled_player
	check(kick_arena.live_kick_button.visible, "manual rep exposes KICK")
	var direction: Vector3 = kick_arena._live_action_direction()
	kick_arena.live_kick_button.pressed.emit()
	check(kick_arena.live_kick_active, "KICK releases loose ball")
	check(kick_arena.live_kick_velocity.normalized().dot(direction) > 0.99, "kick follows action direction")
	var initial_ball_basis: Basis = kick_arena.reaction_ball.basis
	var kick_origin: Vector3 = kick_arena.reaction_ball.position
	kick_arena._update_live_kick(0.016)
	check(kick_arena.reaction_ball.position.distance_to(kick_origin) > 0.1, "kick advances ball")
	check(not kick_arena.reaction_ball.basis.is_equal_approx(initial_ball_basis), "kick rotates ball visual")
	var roll_start := Vector3(0, 0.22, 0)
	var roll_end: Vector3 = kick_arena._scripted_kick_roll(Vector3(0, 1, 5), roll_start, 0.8)
	check(roll_end.z < -0.5, "scripted kick rolls beyond landing")
	for receiver in kick_arena._live_passing_options():
		check(not kick_arena._begin_live_pass(receiver), "loose kick blocks passing")
	check(kick_arena.live_controlled_player == kicker, "kicker retains chase control")
	var kick_recovery_player: RugbyPlayer = kick_arena.attackers[kick_arena.REACTION_SUPPORT]
	for opponent in kick_arena._reaction_defenders():
		opponent.position = Vector3(40, 0, 40)
	kicker.position = Vector3(-40, 0, 40)
	kick_arena.live_kick_elapsed = 0.3
	kick_arena.live_kick_velocity = Vector3.ZERO
	kick_arena.reaction_ball.position = kick_recovery_player.position + Vector3.UP * 0.22
	kick_arena._update_live_kick(0.016)
	check(not kick_arena.live_kick_active and kick_arena.live_controlled_player == kick_recovery_player, "attacking recovery transfers control")
	kick_arena._request_live_kick()
	kick_arena._load_phase(5)
	check(not kick_arena.live_kick_active and not kick_arena.live_kick_button.visible, "reset clears kick and hides HUD")
	kick_arena.free()
	# Isolate possession-gated tactical stages in both mirrored directions.
	for lane in [-1.0, 1.0]:
		var switch_arena = preload("res://playbook/playbook_arena.tscn").instantiate()
		root.add_child(switch_arena)
		switch_arena.live_control_enabled = true
		switch_arena._start_reaction()
		switch_arena.support_line = 5
		switch_arena.reaction_finish = 0
		switch_arena.reaction_lane = lane
		switch_arena.planned_second_action = 3
		var initial: RugbyPlayer = switch_arena.live_controlled_player
		var first: RugbyPlayer = switch_arena._selected_support()
		var third: RugbyPlayer
		for candidate in switch_arena._live_passing_options():
			if candidate != first:
				third = candidate
		check(is_instance_valid(third), "double switch has third receiver")
		if is_instance_valid(third):
			check(switch_arena.live_switch_stage == 0, "double switch starts in preparation")
			switch_arena._activate_live_player(first, true)
			check(switch_arena.live_switch_stage == 1, "first catch activates underneath stage")
			switch_arena._activate_live_player(third, true)
			check(switch_arena.live_switch_stage == 2, "second catch activates width reload")
			first.position = third.position + Vector3(0, 0, 2)
			var before: Vector3 = first.position
			switch_arena._update_live_support(0.1)
			check((first.position.x - before.x) * -signf(lane) > 0.0, "first receiver reloads toward mirrored outside")
			check(first.position.distance_to(before) <= first.movement_speed * 0.1 + 0.001, "width reload respects movement speed")
			switch_arena._activate_live_player(first, true)
			check(switch_arena.live_switch_stage == 3, "third catch completes tactical chain")
			switch_arena._activate_live_player(initial)
			check(switch_arena.live_switch_stage == 0, "new rep resets tactical chain")
		switch_arena.free()
	# Exercise actual pass flight and moving tactical support, without direct catch activation.
	for lane in [-1.0, 1.0]:
		var moving_arena = preload("res://playbook/playbook_arena.tscn").instantiate()
		root.add_child(moving_arena)
		moving_arena.live_control_enabled = true
		moving_arena._start_reaction()
		moving_arena.support_line = 5
		moving_arena.reaction_finish = 0
		moving_arena.reaction_lane = lane
		moving_arena.planned_second_action = 3
		var first: RugbyPlayer = moving_arena._selected_support()
		var third: RugbyPlayer
		for candidate in moving_arena._live_passing_options():
			if candidate != first:
				third = candidate
		check(is_instance_valid(third), "moving chain has third attacker")
		if is_instance_valid(third):
			var pass_index := 0
			for receiver in [first, third, first]:
				pass_index += 1
				# Allow a bounded natural reload after a catch; do not teleport receivers or waive depth.
				for tick in range(90):
					moving_arena._update_live_support(0.016)
					if tick >= 29 and receiver in moving_arena._live_passing_options():
						break
				var sender: RugbyPlayer = moving_arena.live_controlled_player
				var context := " lane=%s pass=%s depth=%s" % [lane, pass_index, receiver.position.z - sender.position.z]
				check(receiver in moving_arena._live_passing_options(), "moving chain receiver has legal depth" + context)
				var release_position: Vector3 = sender.position
				var released: bool = moving_arena._begin_live_pass(receiver)
				check(released, "moving chain manual pass releases" + context)
				if not released:
					break
				if pass_index <= 2:
					check(moving_arena.live_reload_targets.has(sender), "reload assigned at release" + context)
					if moving_arena.live_reload_targets.has(sender):
						var target: Vector3 = moving_arena.live_reload_targets[sender]
						var side: float = float(lane) if pass_index == 1 else -float(lane)
						check(target.is_equal_approx(release_position + Vector3(side * 4.0, 0, 4.0)), "reload exact mirrored four-by-four target" + context)
						check(not sender.is_physics_processing(), "reload suspends competing carrier physics" + context)
						moving_arena._update_live_support(0.016)
						moving_arena._update_live_pass(0.016)
						var displacement: Vector3 = sender.position - release_position
						check(displacement.x * side > 0.0 and displacement.z > 0.0, "reload moves diagonally before catch" + context)
						check(moving_arena.live_controlled_player == sender, "reload preserves ownership before catch" + context)
				for tick in range(190):
					if not moving_arena.playing or moving_arena.live_controlled_player != sender:
						break
					moving_arena._update_live_support(0.016)
					moving_arena._update_live_pass(0.016)
				var caught: bool = moving_arena.live_controlled_player == receiver
				check(caught, "moving chain catch transfers possession" + context)
				if not caught:
					break
				check(receiver.is_physics_processing(), "catch restores receiver physics" + context)
				check(not moving_arena.live_reload_targets.has(receiver), "catch clears receiver reload assignment" + context)
			check(moving_arena.live_switch_stage == 3, "moving three-pass chain completes")
		moving_arena.free()
	# Active defense must recognize the actual new carrier without instantly teleporting.
	for lane in [-1.0, 1.0]:
		var defense_arena = preload("res://playbook/playbook_arena.tscn").instantiate()
		root.add_child(defense_arena)
		defense_arena.live_control_enabled = true
		defense_arena._start_reaction()
		defense_arena.support_line = 5
		defense_arena.reaction_finish = 0
		defense_arena.reaction_lane = lane
		defense_arena.planned_second_action = 3
		var initial: RugbyPlayer = defense_arena.live_controlled_player
		var first: RugbyPlayer = defense_arena._selected_support()
		defense_arena._update_live_defense(0.016)
		check(defense_arena.defensive_observed_carrier == initial, "active defense observes initial carrier")
		defense_arena._activate_live_player(first, true)
		defense_arena._update_live_defense(0.016)
		check(defense_arena.defensive_observed_carrier == initial, "active defense retains recognition delay after switch")
		defense_arena._update_live_support(0.016)
		check(is_zero_approx(defense_arena.live_switch_cut_elapsed), "second cut waits for defensive recognition")
		for tick in range(45):
			defense_arena._update_live_defense(0.016)
			defense_arena._update_live_support(0.016)
		check(defense_arena.defensive_observed_carrier == first, "active defense recognizes first receiver")
		check(defense_arena.live_switch_cut_elapsed > 0.0, "second cut begins after recognition window")
		defense_arena.free()
	# Combined live movement, support, defense and actual first-pass flight.
	for lane in [-1.0, 1.0]:
		var combined = preload("res://playbook/playbook_arena.tscn").instantiate()
		root.add_child(combined)
		combined.live_control_enabled = true
		combined._start_reaction()
		combined.support_line = 5
		combined.reaction_finish = 0
		combined.reaction_lane = lane
		combined.planned_second_action = 3
		var sender: RugbyPlayer = combined.live_controlled_player
		var receiver: RugbyPlayer = combined._selected_support()
		var origin: Vector3 = sender.position
		sender.touch_direction = Vector2(lane, 0)
		for tick in range(30):
			sender._physics_process(0.016)
			combined._update_live_support(0.016)
			combined._update_live_defense(0.016)
			combined._update_live_pass(0.016)
		check(sender.position.distance_to(origin) > 0.1, "combined rep manual carrier moves")
		sender.touch_direction = Vector2.ZERO
		for tick in range(90):
			if receiver in combined._live_passing_options():
				break
			combined._update_live_support(0.016)
			combined._update_live_defense(0.016)
		var released: bool = combined._begin_live_pass(receiver)
		check(released, "combined rep legal first pass releases lane=%s" % lane)
		if released:
			for tick in range(190):
				if not combined.playing or combined.live_controlled_player != sender:
					break
				combined._update_live_support(0.016)
				combined._update_live_defense(0.016)
				combined._update_live_pass(0.016)
			check(combined.live_controlled_player == receiver, "combined rep first catch transfers control lane=%s" % lane)
			check(combined.live_switch_stage == 1, "combined rep catch activates second switch")
			if combined.live_controlled_player == receiver:
				var third: RugbyPlayer
				# Identify the assigned attacker independently of transient legal passing depth.
				for index in [combined.REACTION_SUPPORT, combined.EXTRA_SUPPORT]:
					var candidate: RugbyPlayer = combined.attackers[index]
					if candidate != receiver:
						third = candidate
						break
				check(is_instance_valid(third), "combined rep third attacker assigned")
				if is_instance_valid(third):
					var pass_number := 1
					for outlet in [third, receiver]:
						pass_number += 1
						var current: RugbyPlayer = combined.live_controlled_player
						for tick in range(90):
							combined._update_live_support(0.016)
							combined._update_live_defense(0.016)
							if tick >= 29 and outlet in combined._live_passing_options():
								break
						var context := " lane=%s pass=%s depth=%s" % [lane, pass_number, outlet.position.z - current.position.z]
						var launched: bool = combined._begin_live_pass(outlet)
						check(launched, "combined chain legal release" + context)
						if not launched:
							break
						for tick in range(190):
							if not combined.playing or combined.live_controlled_player != current:
								break
							combined._update_live_support(0.016)
							combined._update_live_defense(0.016)
							combined._update_live_pass(0.016)
						var caught: bool = combined.live_controlled_player == outlet
						check(caught, "combined chain actual catch" + context)
						if not caught:
							break
					check(combined.live_switch_stage == 3, "combined chain completes both switches and width outlet")
		combined.free()
	var fresh_arena = preload("res://playbook/playbook_arena.tscn").instantiate()
	root.add_child(fresh_arena)
	check(fresh_arena.phase == 5, "fresh free play defaults to 3v2")
	check(fresh_arena.premium_card.is_visible_in_tree(), "fresh free play immediately displays planning card")
	check(not fresh_arena.tactical_top_panel.visible and not fresh_arena.reaction_panel.visible, "fresh entry has no overlapping legacy panels")
	fresh_arena._toggle_guided_mode()
	check(fresh_arena.guided_mode and not fresh_arena.premium_intensity.visible, "guided entry hides free play intensity")
	fresh_arena._toggle_guided_mode()
	check(not fresh_arena.guided_mode and fresh_arena.premium_card.visible, "guided exit returns to free play card")
	fresh_arena.free()
	var fairness_arena = preload("res://playbook/playbook_arena.tscn").instantiate()
	root.add_child(fairness_arena)
	fairness_arena._select_premium_formation(5)
	fairness_arena.interactive_play_id = "m04"
	fairness_arena.interactive_defense_auto = false
	fairness_arena.interactive_defense_picture = "rush"
	var closure: Array[float] = []
	for intensity in [0, 1]:
		fairness_arena._select_free_play_intensity(intensity)
		fairness_arena._start_reaction()
		var pair: Array[Node3D] = fairness_arena._reaction_defenders()
		var origin: Vector3 = pair[0].position
		for tick in range(20):
			fairness_arena._update_reaction(0.02)
		closure.append(origin.distance_to(pair[0].position))
		for tick in range(600):
			if not fairness_arena.playing:
				break
			fairness_arena._update_reaction(0.02)
		check(not fairness_arena.playing and fairness_arena.reaction_report_ready, "free play intensity rep completes with report")
	check(closure[1] > closure[0], "match intensity increases actual arena defender displacement")
	var caught_count := 0
	for play_id in ["m03", "m04", "m05", "m06"]:
		for intensity in [0, 1]:
			for timing in [1, 2]:
				fairness_arena.interactive_play_id = play_id
				fairness_arena.interactive_defense_picture = "hold"
				fairness_arena._select_free_play_intensity(intensity)
				fairness_arena.support_line_choice.select(0)
				fairness_arena.reaction_finish_choice.select(0)
				fairness_arena.pass_timing_choice.select(timing)
				fairness_arena._start_reaction()
				for tick in range(600):
					if not fairness_arena.playing:
						break
					fairness_arena._update_reaction(0.02)
				check(not fairness_arena.playing and fairness_arena.reaction_report_ready, "catalog fairness repetition completes")
				var caught: bool = not fairness_arena.feedback_catch_defense.is_empty()
				if caught:
					caught_count += 1
					check(is_finite(fairness_arena.selected_pass_space) and fairness_arena.selected_pass_space >= 0.0, "catalog catch records valid receiver clearance")
				print("FREE_PLAY_FAIRNESS ", play_id, " intensity=", intensity, " timing=", timing, " caught=", caught, " clearance=", fairness_arena.selected_pass_space, " alternative=", fairness_arena.other_pass_space)
	check(caught_count > 0, "catalog passing matrix produces at least one completed catch")
	fairness_arena.free()
	var session_arena = load("res://playbook/playbook_arena.tscn").instantiate()
	root.add_child(session_arena)
	session_arena._open_mobile_playbook_menu()
	check(session_arena.phase == 5 and session_arena.premium_card.visible, "pick play opens tactical card directly")
	check(not session_arena.has_meta("interactive_free_play_launch") and not has_meta("interactive_free_play_launch"), "pick play does not launch training")
	session_arena.interactive_play_id = "m04"
	session_arena.interactive_defense_picture = "wide"
	session_arena.interactive_defense_auto = true
	session_arena.premium_replay_requested = true
	session_arena._start_reaction()
	session_arena._sync_execution_hud()
	check(session_arena.playing and not session_arena.premium_card.visible, "active arena hides tactical card")
	check(session_arena.interactive_defense_picture == "wide", "replay retains automatic picture")
	check(not session_arena.premium_replay_requested, "replay flag consumed")
	for tick in range(600):
		if not session_arena.playing:
			break
		session_arena._update_reaction(0.02)
	check(not session_arena.playing, "arena repetition naturally terminates")
	check(session_arena.reaction_report_ready, "completed repetition generates coaching report")
	session_arena._sync_execution_hud()
	check(session_arena.premium_card.visible, "completed repetition restores tactical card")
	session_arena._reset_premium_rep()
	check(session_arena.premium_card.visible and session_arena.interactive_play_id == "m04", "reset restores card and selected play")
	var saved: Dictionary = session_arena.free_play_replay_snapshot.duplicate(true)
	session_arena.interactive_play_id = "m01"
	session_arena._select_premium_formation(4)
	session_arena.interactive_defense_picture = "rush"
	session_arena.free_play_match_intensity = not bool(saved["match"])
	session_arena.reaction_finish_choice.select(1)
	session_arena._restore_free_play_replay()
	check(session_arena.phase == int(saved["phase"]) and session_arena.interactive_play_id == saved["play"], "replay restores formation and original play")
	check(session_arena.interactive_defense_picture == saved["picture"] and session_arena.free_play_match_intensity == saved["match"], "replay restores picture and intensity")
	check(session_arena.reaction_finish_choice.selected == int(saved["choices"][2]), "replay restores attacking decision")
	session_arena.premium_replay_requested = true
	session_arena._start_reaction()
	check(session_arena.free_play_replay_snapshot == saved, "replayed tactical snapshot matches original")
	for tick in range(600):
		if not session_arena.playing:
			break
		session_arena._update_reaction(0.02)
	session_arena._sync_execution_hud()
	check(not session_arena.playing and session_arena.premium_card.visible, "replay completes and restores card")
	session_arena.free()
	var route_arena = preload("res://playbook/playbook_arena.tscn").instantiate()
	root.add_child(route_arena)
	route_arena._select_premium_formation(5)
	route_arena.interactive_defense_picture = "hold"
	route_arena.support_line = 0
	route_arena.reaction_finish = 0
	route_arena.interactive_play_id = "m03"
	var seam: Vector3 = route_arena._original_support_offset(route_arena._pass_catch_time(), 4.0, true)
	route_arena.interactive_play_id = "m04"
	var arc: Vector3 = route_arena._original_support_offset(route_arena._pass_catch_time(), 4.0, true)
	check(seam.x < 0.0 and arc.x > 0.0, "original seam and arc routes produce opposite lateral movement")
	check(route_arena._original_support_offset(0.0, 4.0, true).is_zero_approx(), "original route starts without displacement jump")
	route_arena.support_line = 1
	check(route_arena._original_support_offset(route_arena._pass_catch_time(), 4.0, true).is_zero_approx(), "explicit running line overrides original offset")
	route_arena.support_line = 0
	route_arena.interactive_play_id = "m05"
	route_arena.reaction_finish = 0
	route_arena._load_reaction()
	var short_start: Vector3 = route_arena._selected_support().position
	var deep_start: Vector3 = route_arena._other_support().position
	check(deep_start.z > short_start.z + 2.0, "short or deep catalog creates staggered support depth")
	check(is_equal_approx(route_arena._pass_lane_at(0.0, route_arena.reaction_lane, true).z, short_start.z), "receiver route begins at catalog spawn depth")
	check(is_equal_approx(route_arena._pass_lane_at(0.0, -route_arena.reaction_lane, false).z, deep_start.z), "spare route begins at catalog spawn depth")
	route_arena.support_line = 1
	check(is_zero_approx(route_arena._original_support_depth(true)), "explicit running line overrides catalog depth")
	route_arena.support_line = 0
	route_arena.interactive_play_id = "m06"
	route_arena.reaction_draw = 1.0
	var catalog_draw: float = route_arena._original_carrier_draw(route_arena._pass_release_time())
	check(catalog_draw > 0.0 and catalog_draw <= 1.5, "catalog carrier draw is positive and bounded")
	check(is_zero_approx(route_arena._original_carrier_draw(0.0)), "carrier route starts without displacement jump")
	route_arena.reaction_draw = -1.0
	check(is_equal_approx(route_arena._original_carrier_draw(route_arena._pass_release_time()), -catalog_draw), "manual draw direction mirrors catalog contribution")
	route_arena.support_line = 1
	check(is_zero_approx(route_arena._original_carrier_draw(route_arena._pass_release_time())), "explicit running line overrides catalog carrier contribution")
	route_arena.free()
	for picture in ["drift", "hold", "rush", "compressed", "wide", "dogleg"]:
		set_meta("interactive_free_play_return", 5)
		set_meta("interactive_free_play_selection", {"play_id": "m04", "defense_look": 0, "defense_picture": picture})
		var arena = load("res://playbook/playbook_arena.tscn").instantiate()
		root.add_child(arena)
		check(arena.interactive_defense_picture == picture, "canonical return restores picture")
		check(arena.premium_defense.item_count == 7, "canonical selector exposes automatic and six pictures")
		check(arena.premium_defense.get_item_text(0) == "Automatic", "automatic defense is first option")
		check(not arena.interactive_defense_auto, "explicit restored picture disables automatic selection")
		check(arena.premium_defense.get_item_text(arena.premium_defense.selected).to_lower() == picture, "canonical selector restores label")
		var frames: Array = arena._canonical_preview_frames()
		check(not frames.is_empty(), "canonical preview resolves frames")
		if not frames.is_empty():
			check(arena.premium_routes.size() == frames[0]["attack"].size(), "canonical preview route count")
			for i in range(arena.premium_routes.size()):
				check(arena.premium_routes[i][0].is_equal_approx(arena._canonical_preview_position(frames[0]["attack"][i])), "canonical preview starts at authoritative coordinate")
		arena.free()

func check_interactive_launch() -> void:
	for phase_index in [4, 3, 5]:
		var scenario := 0 if phase_index == 4 else (2 if phase_index == 5 else 1)
		var play_id := "m04" if phase_index == 5 else "m01"
		set_meta("interactive_free_play_launch", {"phase": phase_index, "scenario": scenario, "play_id": play_id, "defense_look": 0})
		var drill = load("res://scenes/training_drill.tscn").instantiate()
		root.add_child(drill)
		drill.set_physics_process(false)
		check(not has_meta("interactive_free_play_launch"), "launch context consumed once")
		check(drill.interactive_free_play_phase == phase_index, "interactive phase retained")
		check(drill.interactive_play_id == play_id and drill.interactive_defense_look == 0, "interactive tactical selection retained")
		check(drill._attack_roster().size() == (3 if phase_index == 5 else 2), "interactive attacking roster")
		check(drill._defense_roster().size() == (1 if phase_index == 4 else 2), "interactive defending roster")
		check(drill.waiting_to_start, "interactive setup waits for user")
		var opponent: RugbyPlayer = drill._defense_roster()[0]
		var initial: RugbyPlayer = drill._attack_roster()[0]
		var receiver: RugbyPlayer = drill._attack_roster()[1]
		check(drill._free_defense_speed_scale(opponent) * opponent.movement_speed <= 3.601, "interactive pursuit cap")
		check(is_equal_approx(opponent.planar_acceleration_limit, 7.0), "interactive acceleration configured")
		check(is_zero_approx(initial.planar_acceleration_limit), "attacker acceleration unchanged")
		opponent.control_enabled = true
		opponent.velocity = Vector3.ZERO
		opponent.set_ai_velocity(Vector3(1, 0, 1), drill._free_defense_speed_scale(opponent))
		opponent._physics_process(0.1)
		var first_velocity := Vector2(opponent.velocity.x, opponent.velocity.z)
		check(first_velocity.length() <= 0.701 and first_velocity.length() > 0.01, "interactive diagonal acceleration bounded")
		opponent.velocity = Vector3(3.0, 0, 0)
		opponent.set_ai_velocity(Vector3.LEFT, drill._free_defense_speed_scale(opponent))
		opponent._physics_process(0.1)
		check(opponent.velocity.x > 0.0 and opponent.velocity.x >= 2.299, "interactive defender cannot instantly reverse")
		drill.interactive_defense_look = 1
		check(drill._free_defense_speed_scale(opponent) * opponent.movement_speed <= 4.201, "interactive blitz cap")
		drill.possession = initial
		drill._update_free_defense_read(0.01)
		opponent.global_position = initial.global_position + Vector3(1, 0, 0)
		drill.possession = receiver
		drill._update_free_defense_read(0.01)
		drill._update_free_defense_read(0.44)
		check(drill.free_defense_observed == initial, "interactive committed recognition delayed")
		drill._update_free_defense_read(0.02)
		check(drill.free_defense_observed == receiver, "interactive recognition recovers")
		drill._reset_drill()
		check(drill.free_defense_observed == null and drill.free_defense_pending == null, "interactive recognition resets")
		drill.free()
	var standalone = load("res://scenes/training_drill.tscn").instantiate()
	root.add_child(standalone)
	standalone.set_physics_process(false)
	check(standalone.interactive_free_play_phase == -1, "standalone training isolated")
	check(is_equal_approx(standalone._free_defense_speed_scale(standalone._defense_roster()[0]), standalone.defense_scale), "standalone difficulty unchanged")
	check(is_zero_approx(standalone._defense_roster()[0].planar_acceleration_limit), "standalone acceleration unchanged")
	standalone._update_free_defense_read(1.0)
	check(standalone.free_defense_observed == null, "standalone recognition unchanged")
	standalone.free()
	for phase_index in [3, 4, 5]:
		set_meta("interactive_free_play_return", phase_index)
		var play_id := "m04" if phase_index == 5 else "m01"
		set_meta("interactive_free_play_selection", {"play_id": play_id, "defense_look": 0})
		var returned = load("res://playbook/playbook_arena.tscn").instantiate()
		root.add_child(returned)
		check(returned.phase == phase_index and returned.free_phase_selector.selected == phase_index, "return restores selected formation")
		check(not returned.guided_mode and not has_meta("interactive_free_play_return"), "return context consumed in Free Play")
		check(returned.interactive_play_id == play_id and returned.defense_look == 0, "return restores tactical selection")
		check(not has_meta("interactive_free_play_selection"), "selection consumed once")
		check(returned.premium_play.item_count == 9, "all eight original plays discoverable")
		check(returned._interactive_formation_allowed(phase_index), "compatible formation enabled")
		check(not returned._interactive_formation_allowed(4 if phase_index == 5 else 5), "incompatible formation rejected")
		returned.free()

func check_defensive_physical_limits(arena) -> void:
	arena._load_phase(5)
	var pair: Array[Node3D] = arena._reaction_defenders()
	var opponent: Node3D = pair[0]
	var carrier: Node3D = arena._possession_player(0)
	var receiver: Node3D = arena._possession_player(1)
	var origin := opponent.position
	arena._bounded_defense_move(opponent, origin + Vector3(10, 0, 0), 3.6, 0.1)
	check(opponent.position.distance_to(origin) <= 0.071, "defensive acceleration bounded from rest")
	var before := opponent.position
	arena._bounded_defense_move(opponent, before + Vector3(-10, 0, 0), 3.6, 0.05)
	check(opponent.position.x >= before.x, "defender cannot instantly reverse momentum")
	arena._load_phase(5)
	opponent.position = carrier.position + Vector3(1, 0, 0)
	arena.progress = 1.0
	check(arena._observe_defensive_carrier(carrier, pair) == carrier, "initial carrier observed")
	check(arena._observe_defensive_carrier(receiver, pair) == carrier, "committed defender does not instantly retarget")
	arena.progress = 1.44
	check(arena._observe_defensive_carrier(receiver, pair) == carrier, "commitment delay retained")
	arena.progress = 1.46
	check(arena._observe_defensive_carrier(receiver, pair) == carrier, "training extends commitment recovery")
	arena.progress = 1.61
	check(arena._observe_defensive_carrier(receiver, pair) == receiver, "training receiver recognized after recovery")
	arena._select_free_play_intensity(1)
	arena._load_phase(5)
	opponent.position = carrier.position + Vector3(1, 0, 0)
	arena.progress = 1.0
	arena._observe_defensive_carrier(carrier, pair)
	arena._observe_defensive_carrier(receiver, pair)
	arena.progress = 1.46
	check(arena._observe_defensive_carrier(receiver, pair) == receiver, "match receiver recognized after recovery")
	arena._load_phase(5)
	origin = opponent.position
	arena._bounded_defense_move(opponent, origin + Vector3(10, 0, 0), 3.6, 0.1)
	check(opponent.position.distance_to(origin) > 0.071 and opponent.position.distance_to(origin) <= 0.086, "match acceleration higher but bounded")
	arena._select_free_play_intensity(0)
	arena._load_phase(5)
	check(arena.defensive_velocity.is_empty() and arena.defensive_observed_carrier == null, "defensive state resets for replay")


func _run() -> void:
	check_interactive_launch()
	check_interactive_geometry()
	check_canonical_defensive_pictures()
	check_canonical_preview_return()
	check_interactive_possession()
	check_interactive_moving_receiver()
	check_interactive_defensive_outcomes()
	check_interactive_pursuit_motion()
	check_interactive_route_freedom()
	check_interactive_connected_attack()
	check_sequential_possession()
	check_first_kick_possession()
	var arena = load("res://playbook/playbook_arena.tscn").instantiate()
	root.add_child(arena)
	await process_frame
	check(not arena.guided_mode, "Free Play default")
	check_shared_tactical_card(arena)
	check_defensive_physical_limits(arena)
	check(arena.get_node("PitchBrand").text.replace("\n", " ") == "MILELE FIT RUGBY HQ", "Playbook turf branding")
	check_modeled_pass_direction(arena)
	check_first_kick_arena(arena)
	check_kick_recovery(arena)
	check_directional_kicks(arena)
	check_kick_preview(arena)
	check_mobile_decision_parity(arena)
	check_sequential_comparison(arena)
	check_second_selection(arena)
	check_support_realignment(arena)
	check_continuous_support(arena)
	check_support_after_second_catch(arena)
	check_support_after_kick_recovery(arena)
	check_support_under_pressure(arena)
	check_connected_defensive_assignment(arena)
	check_second_defensive_pictures(arena)
	check_dummy_defensive_response(arena)
	check_second_carry_and_pass(arena)
	check_sequential_coaching(arena)
	check_second_pass_timing(arena)
	check_second_dummy(arena)
	check_second_arena_transfer(arena)
	check_reaction_pass_timing(arena)
	check_switch_geometry(arena)
	check_channel_hold_coaching(arena)
	check_closing_pressure_coaching()
	check_controlled_baseline(arena)
	check_comparative_execution(arena)
	check_tactical_candidates()
	check_spatial_grid()
	check_spatial_profile()
	check_opportunity_geometry()
	check_opportunity_windows()
	arena._load_phase(5)
	arena.reaction_support_choice.select(1)
	arena.reaction_finish_choice.select(0)
	arena.pass_timing_choice.select(2)
	arena.support_line_choice.select(3)
	arena._apply_reaction_choices()
	check(arena.support_line == 3, "Free Play applies selected running line")
	arena.defense_look = 2
	arena.guided_mode_button.pressed.emit()
	check(arena.guided_mode, "guided entry")
	arena.support_line_choice.select(0)
	check_running_lines(arena)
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
		check(arena.iq_attempt["question_id"] == lesson["id"], "attempt linked to exact question")
		check(arena.iq_attempt["question_version"] == lesson["version"], "attempt records question version")
		check(arena.iq_attempt["question"] == lesson["question"], "attempt preserves original prompt")
		check(arena.iq_attempt["defense"] == lesson["look"], "attempt records fixed defense")
		check(arena.iq_attempt["support_lane"] == expected_lane and arena.iq_attempt["timing"] == timings[i], "attempt records executed answer")
		check(arena.iq_attempt["finish"] == 0 and arena.iq_attempt["completed"], "attempt records completed pass selection")
		check(arena.iq_attempt.has("outcome") and arena.iq_attempt.has("catch_evidence"), "attempt records execution evidence")
		var geometry = preload("res://playbook/opportunity_geometry.gd")
		var telemetry: Array = arena.iq_attempt["space_samples"]
		check(not telemetry.is_empty(), "executed rep records movement telemetry")
		var profile: Dictionary = geometry.profile_target(telemetry, Vector2(0, -3), "support", 4.0, 1.0)
		check(profile.get("available", false), "actual rep yields fixed-target profile")
		check(profile.get("samples", []).size() == telemetry.size(), "profile preserves all observed sample times")
		var spatial = preload("res://playbook/opportunity_spatial_profile.gd")
		var grid = preload("res://playbook/opportunity_grid.gd")
		var region: Dictionary = grid.build_grid(Vector2(-12, -15), Vector2(12, 15), 2.0)
		var spatial_result: Dictionary = spatial.profile(telemetry, region["points"], "support", 4.0, 1.0)
		check(spatial_result.get("available", false), "guided rep yields multi-location profile")
		check(spatial_result.get("point_count", 0) == 180, "guided profile covers fixed grid")
		check(not geometry.profile_target(telemetry, Vector2.ZERO, "unknown_runner", 4.0, 1.0)["available"], "missing runner evidence rejected")
		var alternate_finish := [1, 2, 3, 1, 2][i] as int
		arena.premium_choices[alternate_finish].pressed.emit()
		check(arena.premium_selectors[2].disabled, "manual pass timing disabled for other finishes")
		check(not arena.premium_selectors[3].disabled, "running line available for non-pass finish")
		arena.premium_selectors[3].item_selected.emit(2)
		arena._apply_reaction_choices()
		arena._sample_premium_routes()
		var horizon: float = minf(arena._pass_release_time(), 1.1)
		var expected: Vector3 = arena._nonpass_support_at(horizon, arena._reaction_carrier_at(horizon).x)
		check(arena.premium_routes[1][16].is_equal_approx(expected), "non-pass preview matches route")
		arena._start_reaction()
		check(arena.playing and arena.reaction_finish == alternate_finish, "run, dummy and kick execute")
		check(arena.defense_look == lesson["look"], "fixed replay")
		finish_play(arena)
		arena.premium_selectors[3].item_selected.emit(0)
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
	check(arena.support_line_choice.selected == 3 and arena.support_line == 3, "restore Free Play running line")
	check(not arena.free_phase_selector.disabled, "restore selection")
	# Deferred resize work can arrive after scene navigation removes the arena.
	root.remove_child(arena)
	arena._resize_mobile_playbook()
	arena._layout_premium_card()
	arena._frame_reaction_camera()
	arena.free()
	print("GUIDED IQ regression failures: ", failures)
	quit(1 if failures else 0)
