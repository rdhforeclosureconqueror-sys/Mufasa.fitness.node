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
	check("before the ball went away" in arena._coaching_delivery("carrier touched", 0, false, false, false), "failed release coaching uses contact evidence")
	check("finish the connection" in arena._coaching_delivery("time expired", 0, true, false, false), "incomplete pass coaching does not claim catch")
	check("scissors connected" in arena._coaching_delivery("receiver touched", 0, true, true, true), "completed combination recognized despite unsuccessful outcome")
	check("Don't let the score" in arena._coaching_delivery("try", 0, true, true, false), "try does not establish best decision")
	check("review the chase" in arena._coaching_delivery("attack recovered kick", 3, true, false, false), "kick advice is action specific")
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
			check("call timing not measured" in arena.reaction_feedback.text, "report does not infer verbal communication")
			check("Ball released at 0.95 s (scheduled timing)" in arena.reaction_feedback.text, "report labels scheduled release timing")
			check("FOUR Ps" in arena.reaction_feedback.text, "four principles reported")
			check("starting depth 4.0 m" in arena.reaction_feedback.text, "starting depth captured")
			check("Maximum defender displacement" in arena.reaction_feedback.text, "defender displacement reported")
			check("Moving reference points; causation not established" in arena.reaction_feedback.text, "clearance comparison limitations disclosed")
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

func check_unit_opportunity() -> void:
	var engine = preload("res://playbook/opportunity_unit.gd")
	var grid = preload("res://playbook/opportunity_grid.gd").build_grid(Vector2(0, 0), Vector2(4, 2), 2.0)
	var sample := {"carrier": Vector3(-10, 0, 1), "support": Vector3(-10, 0, 1), "other_support": Vector3(3, 0, 1), "defenders": [Vector3(6, 0, 1)], "assigned_possession": "carrier"}
	var pair: Dictionary = engine.snapshot(grid, sample, 3, 4.0, 1.0)
	var trio: Dictionary = engine.snapshot(grid, sample, 5, 4.0, 1.0)
	check(pair["available"] and pair["union_positive_count"] == 0, "pair has no positive cells")
	check(trio["available"] and trio["extra_only_count"] == 2, "third attacker contributes two exclusive geometric cells")
	check(trio["union_positive_count"] == 2, "unit union avoids duplicate cells")
	check(trio["pass_feasibility"] == "unverified", "unit geometry not possession access")
	sample.erase("other_support")
	check(not engine.snapshot(grid, sample, 5, 4.0, 1.0)["available"], "missing third attacker unavailable")

func check_pass_screen() -> void:
	var engine = preload("res://playbook/opportunity_pass_screen.gd")
	var samples: Array = [
		{"time": 0.0, "assigned_possession": "carrier"},
		{"time": 0.1, "assigned_possession": "none", "ball": Vector3(0, 2, 0), "defenders": [Vector3(0.5, 0, 0)]},
		{"time": 0.2, "assigned_possession": "none", "ball": Vector3(0, 2, 0), "defenders": [Vector3(3, 0, 0)]},
		{"time": 0.3, "assigned_possession": "support"}]
	var result: Dictionary = engine.observed_flight(samples, 1.0)
	check(result["available"] and result["flight_sample_count"] == 2, "flight samples counted")
	check(result["close_sample_count"] == 1 and is_equal_approx(result["minimum_planar_gap"], 0.5), "flight proximity measured")
	check(result["interception_status"] == "unverified", "proximity not interception verdict")
	check(not engine.observed_flight(samples.slice(0, 3), 1.0)["available"], "incomplete flight unavailable")
	check(not engine.observed_flight(samples, -1.0)["available"], "invalid radius rejected")
	samples[1].erase("ball")
	check(not engine.observed_flight(samples, 1.0)["available"], "missing ball evidence rejected")

func check_observed_transfer() -> void:
	var engine = preload("res://playbook/opportunity_transfer.gd")
	var grid_engine = preload("res://playbook/opportunity_grid.gd")
	var grid: Dictionary = grid_engine.build_grid(Vector2.ZERO, Vector2(4, 2), 2.0)
	var samples: Array = [
		{"time": 0.0, "assigned_possession": "carrier", "carrier": Vector3.ZERO, "defenders": [Vector3(1, 0, 1)]},
		{"time": 0.5, "assigned_possession": "none"},
		{"time": 1.0, "assigned_possession": "support", "support": Vector3.ZERO, "defenders": [Vector3(20, 0, 0)]}]
	var result: Dictionary = engine.observed_transfer(grid, samples, 4.0, 1.0)
	check(result["available"], "observed transfer endpoints available")
	check(result["observed_area_change"] == 8.0, "observed transfer area difference")
	check(result["observed_interval_seconds"] == 1.0, "observed transfer interval")
	check(result["causal_status"] == "not_established" and result["pass_feasibility"] == "unverified", "transfer does not imply causal or feasibility verdict")
	check(not engine.observed_transfer(grid, samples.slice(0, 2), 4.0, 1.0)["available"], "incomplete transfer unavailable")
	check(not engine.observed_transfer(grid, [samples[0], samples[2]], 4.0, 1.0)["available"], "missing flight observation unavailable")

func check_access_grid() -> void:
	var engine = preload("res://playbook/opportunity_access_grid.gd")
	var grid_engine = preload("res://playbook/opportunity_grid.gd")
	var grid: Dictionary = grid_engine.build_grid(Vector2.ZERO, Vector2(4, 2), 2.0)
	var sample := {"assigned_possession": "carrier", "carrier": Vector3.ZERO, "defenders": [Vector3(20, 0, 0)]}
	var result: Dictionary = engine.snapshot(grid, sample, "carrier", 4.0, 1.0)
	check(result["available"] and result["geometric"]["positive_count"] == 2, "access grid geometric opening")
	check(result["possession_screened"]["positive_count"] == 2, "possessing runner retains opening")
	sample["assigned_possession"] = "none"
	result = engine.snapshot(grid, sample, "carrier", 4.0, 1.0)
	check(result["geometric"]["positive_count"] == 2 and result["possession_screened"]["positive_count"] == 0, "flight preserves geometry but excludes possession")
	sample["assigned_possession"] = "unknown"
	check(not engine.snapshot(grid, sample, "carrier", 4.0, 1.0)["available"], "unknown possession unavailable")

func check_opportunity_access() -> void:
	var access = preload("res://playbook/opportunity_access.gd")
	var sample := {"assigned_possession": "carrier", "carrier": Vector3.ZERO, "support": Vector3(0, 0, 2), "defenders": [Vector3(10, 0, 0)]}
	var result: Dictionary = access.screen(sample, Vector2(2, 0), "carrier", 4.0, 1.0)
	check(result["available"] and result["screen_positive"], "possessing runner has positive path margin")
	check(is_equal_approx(result["minimum_path_margin_seconds"], 1.25), "path reference margin")
	check(not access.screen(sample, Vector2(2, 0), "support", 4.0, 1.0)["screen_positive"], "nonpossessing support not screened positive")
	sample["assigned_possession"] = "none"
	check(not access.screen(sample, Vector2(2, 0), "carrier", 4.0, 1.0)["screen_positive"], "ball in flight not assigned")
	sample["assigned_possession"] = "carrier"
	sample["defenders"] = [Vector3(1, 0, 0)]
	check(not access.screen(sample, Vector2(2, 0), "carrier", 4.0, 1.0)["screen_positive"], "covered path rejected")
	sample.erase("assigned_possession")
	check(not access.screen(sample, Vector2(2, 0), "carrier", 4.0, 1.0)["available"], "missing possession evidence rejected")

func check_zone_timeline() -> void:
	var grid_engine = preload("res://playbook/opportunity_grid.gd")
	var zones = preload("res://playbook/opportunity_zones.gd")
	var grid: Dictionary = grid_engine.build_grid(Vector2.ZERO, Vector2(4, 2), 2.0)
	var profiles: Array = []
	for point in grid["points"]:
		profiles.append({"target": point, "samples": [{"time": 0.0, "margin_seconds": 1.0}, {"time": 1.0, "margin_seconds": -1.0}, {"time": 2.0, "margin_seconds": 1.0}, {"time": 3.0, "margin_seconds": 1.0}]})
	var spatial := {"available": true, "profiles": profiles, "sample_count": 4}
	var result: Dictionary = zones.timeline(grid, spatial)
	check(result["available"] and result["frames"].size() == 4, "zone timeline retains frames")
	check(result["peak_connected_sampled_area"] == 8.0, "zone timeline peak")
	check(result["sampled_area_time_integral"] == 16.0, "zone timeline trapezoidal area time")
	check(result["positive_area_endpoint_duration_seconds"] == 1.0, "interrupted opening duration")
	profiles[1]["samples"][1]["time"] = 1.5
	check(not zones.timeline(grid, spatial)["available"], "misaligned profile times rejected")

func check_opportunity_zones() -> void:
	var grid_engine = preload("res://playbook/opportunity_grid.gd")
	var zones = preload("res://playbook/opportunity_zones.gd")
	var grid: Dictionary = grid_engine.build_grid(Vector2.ZERO, Vector2(6, 6), 2.0)
	var margins: Array[float] = [1.0, 0.5, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0, 2.0]
	var result: Dictionary = zones.snapshot(grid, margins)
	check(result["available"] and result["zones"].size() == 2, "separated positive zones")
	check(result["positive_count"] == 3 and result["sampled_area"] == 12.0, "total sampled cell area")
	check(result["largest_sampled_area"] == 8.0, "largest connected zone area")
	margins = [1.0, -1.0, -1.0, -1.0, 1.0, -1.0, -1.0, -1.0, 1.0]
	check(zones.snapshot(grid, margins)["zones"].size() == 3, "diagonal cells remain separate")
	margins.fill(0.0)
	check(zones.snapshot(grid, margins)["zones"].is_empty(), "zero margins not open")
	margins[0] = NAN
	check(not zones.snapshot(grid, margins)["available"], "nonfinite margin rejected")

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
# Baseline counterfactual: change only spare support, before any pass.
func check_press_cover_candidate() -> void:
	var engine = preload("res://playbook/press_cover_candidate.gd")
	var carrier := Vector2(0, 7)
	var cover := Vector2(3, 0)
	var baseline := Vector2(4, 2)
	var remote: Array[Vector2] = [Vector2(12, 9), Vector2(4, 20)]
	var result: Dictionary = engine.target(carrier, cover, baseline, remote, 5.0, 1.0, 3.0)
	check(result["available"] and result["target"] == baseline and not result["credible_candidate"], "remote and deep support preserve press baseline")
	var credible: Array[Vector2] = [Vector2(6, 9)]
	result = engine.target(carrier, cover, baseline, credible, 5.0, 1.0, 3.0)
	check(result["target"] == Vector2(5, 2), "credible support shifts cover within bound")
	check(result["law_status"] == "unverified", "cover heuristic is not legal verdict")
	var mirrored: Array[Vector2] = [Vector2(-6, 9)]
	var mirror: Dictionary = engine.target(carrier, Vector2(-3, 0), Vector2(-4, 2), mirrored, 5.0, 1.0, 3.0)
	check(mirror["target"] == Vector2(-5, 2), "cover target mirrors lateral threat")
	check(not engine.target(carrier, cover, baseline, credible, -1.0, 1.0, 3.0)["available"], "invalid policy parameters rejected")
	var ahead: Array[Vector2] = [Vector2(5, 6)]
	check(engine.target(carrier, cover, baseline, ahead, 5.0, 1.0, 3.0)["target"] == baseline, "ahead support excluded from candidate screen")

func check_defensive_adapter() -> void:
	var adapter = preload("res://playbook/defensive_policy_adapter.gd")
	var expected := {"carrier_press": [1, 0], "connected_blitz": [2, 1], "up_and_out": [2, 2], "channel_hold": [1, 3], "connected_press": [2, -1], "outside_in_blitz": [2, -1], "staggered_fan": [3, -1]}
	for count in range(1, 6):
		var playable: Array[String] = adapter.eligible_policies(count)
		var planned: Array[String] = adapter.eligible_policies(count, false)
		for id in expected:
			var policy: Dictionary = adapter.describe(id, count)
			var eligible: bool = count >= expected[id][0]
			var implemented: bool = eligible and count <= 2 and expected[id][1] >= 0
			check(policy["available"] and policy["eligible"] == eligible and policy["implemented"] == implemented, "adapter formation eligibility and runtime status")
			check(policy["legacy"] == expected[id][1], "adapter legacy enum stable")
			check((id in playable) == implemented and (id in planned) == eligible, "adapter filters unavailable runtime policies")
	check(not adapter.describe("unknown", 2)["available"], "unknown policy rejected")
	check(not adapter.describe("carrier_press", 0)["available"], "zero defenders rejected")
	check(not adapter.describe("carrier_press", 6)["available"], "unsupported defender count rejected")
	var copy: Dictionary = adapter.describe("carrier_press", 2)
	copy["legacy"] = 99
	check(adapter.describe("carrier_press", 2)["legacy"] == 0, "registry isolated from caller mutation")

# Isolated cover trajectory experiment; does not replace live defense.
func check_adaptive_cover_trajectory() -> void:
	var engine = preload("res://playbook/press_cover_candidate.gd")
	for side in [-1, 1]:
		var baseline := Vector2(4 * side, 2)
		var control := Vector2(3 * side, 0)
		var adaptive := control
		var remote := control
		var peak := 0.0
		for tick in range(30):
			var carrier := Vector2(0, 7.0 - tick * 2.75 / 60.0)
			var credible: Array[Vector2] = [Vector2(6 * side, carrier.y + 2)]
			var deep: Array[Vector2] = [Vector2(6 * side, carrier.y + 8)]
			var candidate: Dictionary = engine.target(carrier, adaptive, baseline, credible, 5.0, 1.0, 3.0)
			var ignored: Dictionary = engine.target(carrier, remote, baseline, deep, 5.0, 1.0, 3.0)
			var next: Vector2 = adaptive.move_toward(candidate["target"], 5.4 / 60.0)
			check(adaptive.distance_to(next) <= 5.4 / 60.0 + 0.00001, "adaptive cover respects movement budget")
			adaptive = next
			control = control.move_toward(baseline, 5.4 / 60.0)
			remote = remote.move_toward(ignored["target"], 5.4 / 60.0)
			peak = maxf(peak, adaptive.distance_to(control))
		check(remote.is_equal_approx(control), "deep support trajectory preserves control")
		check(peak > 0.0 and adaptive.x * side > control.x * side, "credible threat changes cover trajectory")
		print("RUGBY_ADAPTIVE_COVER " + JSON.stringify({"side": side, "steps": 30, "peak_displacement": peak, "control_x": control.x, "adaptive_x": adaptive.x, "law_status": "unverified"}))

func check_defensive_separation() -> void:
	var solver = preload("res://playbook/defensive_separation.gd")
	for count in range(1, 6):
		var current: Array[Vector3] = []
		var desired: Array[Vector3] = []
		for i in range(count):
			current.append(Vector3(i * 1.5, 0, 0))
			desired.append(Vector3((count - 1) * 0.75, 0, 1))
		var result: Dictionary = solver.solve(current, desired, 0.09, 1.45)
		check(result["available"], "congested solver available")
		var positions: Array[Vector3] = result["positions"]
		for i in range(count):
			check(current[i].distance_to(positions[i]) <= 0.09001, "congested movement bounded")
			if i > 0:
				check(positions[i].x - positions[i-1].x >= 1.44999, "congested separation preserved")
		if count > 1:
			check(result["step_fraction"] < 1.0, "converging unit step constrained")
		var mirrored_current: Array[Vector3] = []
		var mirrored_desired: Array[Vector3] = []
		for i in range(count - 1, -1, -1):
			mirrored_current.append(Vector3(-current[i].x, 0, current[i].z))
			mirrored_desired.append(Vector3(-desired[i].x, 0, desired[i].z))
		var mirrored: Dictionary = solver.solve(mirrored_current, mirrored_desired, 0.09, 1.45)
		for i in range(count):
			var p: Vector3 = positions[count - 1 - i]
			check(mirrored["positions"][i].is_equal_approx(Vector3(-p.x, p.y, p.z)), "congested solver mirrored")
		print("RUGBY_SEPARATION " + JSON.stringify({"count": count, "step_fraction": result["step_fraction"]}))
	var invalid: Array[Vector3] = [Vector3.ZERO, Vector3(1, 0, 0)]
	check(not solver.solve(invalid, invalid, 0.09, 1.45)["available"], "invalid initial gap rejected")
	check(not solver.solve(invalid, invalid, -1.0, 1.45)["available"], "negative movement budget rejected")

func check_adaptive_unit_response(arena) -> void:
	var grid_engine = preload("res://playbook/opportunity_grid.gd")
	var unit_engine = preload("res://playbook/opportunity_unit.gd")
	var grid: Dictionary = grid_engine.build_grid(Vector2(-12, -15), Vector2(12, 15), 2.0)
	var records: Array = []
	for enabled in [false, true]:
		arena._load_phase(5)
		arena.defense_look = 0
		arena.reaction_finish_choice.select(0)
		arena.reaction_support_choice.select(0)
		arena.reaction_draw_choice.select(1)
		arena.support_line_choice.select(1)
		arena.pass_timing_choice.select(1)
		arena._start_reaction()
		var pair: Array[Node3D] = arena._reaction_defenders()
		var carrier: Node3D = arena.attackers[arena.REACTION_CARRIER]
		var runner: Node3D = arena.attackers[arena.REACTION_SUPPORT]
		var spare: Node3D = arena._other_support()
		var trace: Array = []
		var peak_step := 0.0
		var minimum_gap := INF
		for tick in range(30):
			carrier.position = Vector3(0, 0.03, 7.0 - tick * 2.75 / 60.0)
			runner.position = Vector3(6, 0.03, carrier.position.z + 2.0)
			spare.position = Vector3(-4, 0.03, carrier.position.z + 4.0)
			var before: Array[Vector3] = [pair[0].position, pair[1].position]
			arena._move_reaction_defense(pair, carrier, runner, 1.0 / 60.0, false, enabled)
			for i in range(2):
				peak_step = maxf(peak_step, before[i].distance_to(pair[i].position))
			minimum_gap = minf(minimum_gap, pair[1].position.x - pair[0].position.x)
			trace.append([pair[0].position, pair[1].position])
		var sample := {"carrier": carrier.position, "support": runner.position, "other_support": spare.position, "defenders": [pair[0].position, pair[1].position], "assigned_possession": "carrier"}
		var unit: Dictionary = unit_engine.snapshot(grid, sample, 5, 4.0, 1.0)
		check(unit.get("available", false), "adaptive unit opportunity snapshot available")
		check(minimum_gap >= 1.45 - 0.00001, "adaptive unit separation maintained")
		check(peak_step <= 5.4 / 60.0 + 0.00001, "full unit movement budget after separation correction")
		records.append({"trace": trace, "unit": unit, "peak_step": peak_step, "minimum_gap": minimum_gap})
	var displacement: Array[float] = [0.0, 0.0]
	for tick in range(30):
		for i in range(2):
			displacement[i] = maxf(displacement[i], records[0]["trace"][tick][i].distance_to(records[1]["trace"][tick][i]))
	check(maxf(displacement[0], displacement[1]) > 0.0, "adaptive full unit differs from control")
	print("RUGBY_ADAPTIVE_UNIT " + JSON.stringify({"steps": 30, "peak_displacement": displacement, "control_unit": records[0]["unit"], "adaptive_unit": records[1]["unit"], "control_peak_step": records[0]["peak_step"], "adaptive_peak_step": records[1]["peak_step"], "control_minimum_gap": records[0]["minimum_gap"], "adaptive_minimum_gap": records[1]["minimum_gap"], "law_status": "unverified"}))

func check_spare_defense_response(arena) -> void:
	for look in range(4):
		var traces: Array = []
		for spare_x in [-8.0, -2.0]:
			arena._load_phase(5)
			arena.defense_look = look
			arena.reaction_finish_choice.select(0)
			arena.reaction_support_choice.select(0)
			arena.reaction_draw_choice.select(1)
			arena.support_line_choice.select(1)
			arena.pass_timing_choice.select(1)
			arena._start_reaction()
			var pair: Array[Node3D] = arena._reaction_defenders()
			var carrier: Node3D = arena.attackers[arena.REACTION_CARRIER]
			var runner: Node3D = arena.attackers[arena.REACTION_SUPPORT]
			var spare: Node3D = arena._other_support()
			var trace: Array = []
			for tick in range(30):
				carrier.position = Vector3(0, 0.03, 7.0 - tick * 2.75 / 60.0)
				runner.position = Vector3(4, 0.03, 11.0 - tick * 2.75 / 60.0)
				spare.position = Vector3(spare_x, 0.03, runner.position.z)
				arena._move_reaction_defense(pair, carrier, runner, 1.0 / 60.0, false)
				trace.append([pair[0].position, pair[1].position])
			traces.append(trace)
		var peak := 0.0
		for tick in range(30):
			for defender in range(2):
				peak = maxf(peak, traces[0][tick][defender].distance_to(traces[1][tick][defender]))
		check(is_zero_approx(peak), "baseline spare positioning does not alter defender trajectories")
		print("RUGBY_SPARE_RESPONSE " + JSON.stringify({"defense": look, "spare_x": [-8,-2], "steps": 30, "timestep": 1.0 / 60.0, "peak_defender_displacement": peak, "law_status": "unverified"}))

func check_comparative_execution(arena) -> void:
	var grid_engine = preload("res://playbook/opportunity_grid.gd")
	var transfer_engine = preload("res://playbook/opportunity_transfer.gd")
	var flight_engine = preload("res://playbook/opportunity_pass_screen.gd")
	var unit_engine = preload("res://playbook/opportunity_unit.gd")
	var grid: Dictionary = grid_engine.build_grid(Vector2(-12, -15), Vector2(12, 15), 2.0)
	var geometry = preload("res://playbook/opportunity_geometry.gd")
	var registry = preload("res://playbook/tactical_candidates.gd")
	for formation in [4, 3, 5]:
		var looks: Array = [0, 3] if formation == 4 else [0, 1, 2, 3]
		for look in looks:
			var initial_defenders: Array[Vector3] = []
			var completed := 0
			for candidate in registry.enumerate(formation):
				# Bounded first matrix: straight, unders, overs, hold width and scissors.
				if candidate["finish"] != 0 or candidate["lane"] != 0 or candidate["draw"] != 1 or candidate["line"] == 0:
					continue
				if candidate["line"] != 5 and candidate["timing"] != 1:
					continue
				arena._load_phase(formation)
				arena.defense_look = look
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
				var samples: Array = arena.iq_attempt["space_samples"]
				var transfer: Dictionary = transfer_engine.observed_transfer(grid, samples, 4.0, 1.0)
				var flight: Dictionary = flight_engine.observed_flight(samples, 1.0)
				var unit: Dictionary = {"available": false}
				var unit_time := -1.0
				for sample in samples:
					if float(sample["time"]) >= 0.5:
						unit = unit_engine.snapshot(grid, sample, formation, 4.0, 1.0)
						unit_time = float(sample["time"])
						break
				check(unit.get("available", false), "unit opportunity at common observation time")
				if unit.get("available", false):
					check(unit["union_positive_count"] <= grid["points"].size(), "unit union bounded by grid")
					check(unit["runner_positive_counts"].size() == (3 if formation == 5 else 2), "unit includes every attacker")
					check(unit["extra_only_count"] <= unit["union_positive_count"], "exclusive cells bounded by union")

				check(transfer.get("available", false) == flight.get("available", false), "matched transfer and flight evidence availability")
				print("RUGBY_SPATIAL_COMPARISON " + JSON.stringify({"schema_version": 1, "formation": formation, "defense": arena.defense_look, "candidate": candidate, "grid_spacing": 2.0, "grid_bounds": [-12, -15, 12, 15], "reference_speed": 4.0, "reference_radius": 1.0, "timestep": 1.0 / 60.0, "transfer": transfer, "flight": flight, "unit": unit, "unit_time": unit_time, "ranking_status": "not_ranked"}))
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
	check_switch_geometry(arena)
	check_controlled_baseline(arena)
	check_press_cover_candidate()
	check_defensive_adapter()
	check_adaptive_cover_trajectory()
	check_defensive_separation()
	check_adaptive_unit_response(arena)
	check_spare_defense_response(arena)
	check_comparative_execution(arena)
	check_tactical_candidates()
	check_spatial_grid()
	check_opportunity_zones()
	check_zone_timeline()
	check_opportunity_access()
	check_access_grid()
	check_observed_transfer()
	check_pass_screen()
	check_unit_opportunity()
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
		var zones = preload("res://playbook/opportunity_zones.gd")
		var timeline: Dictionary = zones.timeline(region, spatial_result)
		check(timeline.get("available", false), "guided rep yields zone timeline")
		check(timeline.get("frames", []).size() == telemetry.size(), "zone timeline preserves telemetry frames")
		var access = preload("res://playbook/opportunity_access.gd")
		var possession_valid := true
		for sample in telemetry:
			if sample.get("assigned_possession", "") not in ["carrier", "support", "none"]:
				possession_valid = false
		check(possession_valid, "guided telemetry records assigned possession")
		var screening: Dictionary = access.screen(telemetry[0], Vector2(0, -3), "carrier", 4.0, 1.0)
		check(screening.get("available", false), "guided telemetry supports path screening")
		var access_grid = preload("res://playbook/opportunity_access_grid.gd")
		var screened: Dictionary = access_grid.snapshot(region, telemetry[0], "carrier", 4.0, 1.0)
		check(screened.get("available", false), "guided spatial access snapshot")
		check(screened["possession_screened"]["positive_count"] <= screened["geometric"]["positive_count"], "screened space never exceeds geometry")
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
