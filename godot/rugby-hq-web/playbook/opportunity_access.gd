extends RefCounted

# Equal-speed, straight-line screening against optimistic defender reach.
# Not a prediction of actual interception, pass legality or future possession.
static func screen(sample: Dictionary, target: Vector2, runner_key: String, speed: float, radius: float) -> Dictionary:
	if not sample.has("assigned_possession") or not sample.has(runner_key) or not sample.has("defenders"):
		return {"available": false}
	if not target.is_finite() or not is_finite(speed) or speed <= 0.0 or not is_finite(radius) or radius < 0.0:
		return {"available": false}
	if not sample[runner_key] is Vector3 or not sample[runner_key].is_finite() or not sample["defenders"] is Array or sample["defenders"].is_empty():
		return {"available": false}
	var runner: Vector3 = sample[runner_key]
	var origin := Vector2(runner.x, runner.z)
	var distance := origin.distance_to(target)
	var minimum := INF
	# For equal speeds the defender arrival margin along a straight path is
	# non-increasing by the triangle inequality; its minimum is at the target.
	for defender in sample["defenders"]:
		if not defender is Vector3 or not defender.is_finite():
			return {"available": false}
		var position := Vector2(defender.x, defender.z)
		minimum = minf(minimum, (maxf(0.0, position.distance_to(target) - radius) - distance) / speed)
	var assigned: bool = sample["assigned_possession"] == runner_key
	return {"available": true, "assigned_possession": assigned, "minimum_path_margin_seconds": minimum, "screen_positive": assigned and minimum > 0.0, "law_status": "unverified"}
