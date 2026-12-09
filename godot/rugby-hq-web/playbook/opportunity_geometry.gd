extends RefCounted

# Optimistic straight-line arrival model, not a validated interception prediction.
# Speeds and contact radius are explicit inputs; no hidden physical advantage.
static func arrival_margin(point: Vector2, attacker: Vector2, defenders: Array[Vector2], attack_speed: float, defense_speed: float, contact_radius: float) -> Dictionary:
	if defenders.is_empty() or attack_speed <= 0.0 or defense_speed <= 0.0 or contact_radius < 0.0:
		return {"available": false}
	var attack_time := attacker.distance_to(point) / attack_speed
	var defense_time := INF
	for defender in defenders:
		defense_time = minf(defense_time, maxf(0.0, defender.distance_to(point) - contact_radius) / defense_speed)
	return {"available": true, "attack_seconds": attack_time, "defense_seconds": defense_time, "margin_seconds": defense_time - attack_time}


# Evaluate caller-supplied unique field points. Counts are not physical area.
# No ball access, path interception or legal feasibility is inferred.
static func sample_zone(points: Array[Vector2], attacker: Vector2, defenders: Array[Vector2], attack_speed: float, defense_speed: float, contact_radius: float) -> Dictionary:
	var samples: Array[Dictionary] = []
	var best_points: Array[Vector2] = []
	var best_margin := -INF
	var positive_count := 0
	var seen: Dictionary = {}
	for point in points:
		if seen.has(point):
			continue
		seen[point] = true
		var measurement := arrival_margin(point, attacker, defenders, attack_speed, defense_speed, contact_radius)
		if not measurement["available"]:
			return {"available": false}
		var margin: float = measurement["margin_seconds"]
		measurement["point"] = point
		samples.append(measurement)
		if margin > 0.0:
			positive_count += 1
		if best_points.is_empty() or (margin > best_margin and not is_equal_approx(margin, best_margin)):
			best_margin = margin
			best_points.clear()
			best_points.append(point)
		elif is_equal_approx(margin, best_margin):
			best_points.append(point)
	if samples.is_empty():
		return {"available": false}
	return {"available": true, "samples": samples, "positive_count": positive_count, "best_margin_seconds": best_margin, "best_points": best_points}


# Count only intervals whose two observed endpoints have positive margins.
# This is sampled duration, not proof of uninterrupted access between samples.
static func summarize_window(samples: Array[Dictionary]) -> Dictionary:
	if samples.is_empty():
		return {"available": false}
	var previous_time := -INF
	var previous_margin := 0.0
	var duration := 0.0
	var peak := -INF
	var onset := -1.0
	var last_positive := -1.0
	for sample in samples:
		if not sample.has("time") or not sample.has("margin_seconds"):
			return {"available": false}
		var time := float(sample["time"])
		var margin := float(sample["margin_seconds"])
		if not is_finite(time) or not is_finite(margin) or time < 0.0 or time <= previous_time:
			return {"available": false}
		if margin > 0.0:
			if onset < 0.0:
				onset = time
			last_positive = time
			if previous_margin > 0.0:
				duration += time - previous_time
		peak = maxf(peak, margin)
		previous_time = time
		previous_margin = margin
	return {"available": true, "first_positive_seconds": onset, "last_positive_seconds": last_positive, "positive_endpoint_duration_seconds": duration, "peak_margin_seconds": peak}


# Offline profile for a fixed target and a named runner, using equal reference speeds.
# The caller supplies the target and speed; no possession or legal access is inferred.
static func profile_target(samples: Array, point: Vector2, runner_key: String, reference_speed: float, contact_radius: float) -> Dictionary:
	var margins: Array[Dictionary] = []
	for sample in samples:
		if not sample.has(runner_key) or not sample.has("defenders") or not sample.has("time"):
			return {"available": false}
		var runner: Vector3 = sample[runner_key]
		var defenders: Array[Vector2] = []
		for position in sample["defenders"]:
			defenders.append(Vector2(position.x, position.z))
		var measurement := arrival_margin(point, Vector2(runner.x, runner.z), defenders, reference_speed, reference_speed, contact_radius)
		if not measurement["available"]:
			return {"available": false}
		margins.append({"time": sample["time"], "margin_seconds": measurement["margin_seconds"]})
	var summary := summarize_window(margins)
	if summary["available"]:
		summary["target"] = point
		summary["runner"] = runner_key
		summary["reference_speed"] = reference_speed
		summary["samples"] = margins
	return summary
