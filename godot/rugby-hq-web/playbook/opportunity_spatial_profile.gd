extends RefCounted

const Geometry = preload("res://playbook/opportunity_geometry.gd")
const MAX_MEASUREMENTS := 200000

# Offline equal-speed geometry only. No possession, interception or law verdict.
static func profile(samples: Array, points: Array[Vector2], runner_key: String, speed: float, radius: float) -> Dictionary:
	if samples.is_empty() or points.is_empty() or samples.size() * points.size() > MAX_MEASUREMENTS:
		return {"available": false}
	if not is_finite(speed) or speed <= 0.0 or not is_finite(radius) or radius < 0.0:
		return {"available": false}
	var seen: Dictionary = {}
	for point in points:
		if not point.is_finite() or seen.has(point):
			return {"available": false}
		seen[point] = true
	var previous := -INF
	for sample in samples:
		if not sample is Dictionary or not sample.has("time") or not sample.has(runner_key) or not sample.has("defenders"):
			return {"available": false}
		if not (sample["time"] is float or sample["time"] is int):
			return {"available": false}
		var time := float(sample["time"])
		if not is_finite(time) or time < 0.0 or time <= previous:
			return {"available": false}
		previous = time
		if not sample[runner_key] is Vector3 or not sample[runner_key].is_finite():
			return {"available": false}
		if not sample["defenders"] is Array or sample["defenders"].is_empty():
			return {"available": false}
		for defender in sample["defenders"]:
			if not defender is Vector3 or not defender.is_finite():
				return {"available": false}
	var profiles: Array[Dictionary] = []
	for point in points:
		var result := Geometry.profile_target(samples, point, runner_key, speed, radius)
		if not result.get("available", false):
			return {"available": false}
		profiles.append(result)
	return {"available": true, "profiles": profiles, "sample_count": samples.size(), "point_count": points.size(), "runner": runner_key, "reference_speed": speed, "contact_radius": radius}
