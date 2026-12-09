extends RefCounted

# Observed planar proximity only; ignores height, reach and between-frame events.
static func observed_flight(samples: Array, radius: float) -> Dictionary:
	if not is_finite(radius) or radius < 0.0:
		return {"available": false}
	var previous := -INF
	var carrier_seen := false
	var count := 0
	var close_count := 0
	var minimum := INF
	for sample in samples:
		if not sample is Dictionary or not sample.has("time") or not sample.has("assigned_possession"):
			return {"available": false}
		if not (sample["time"] is float or sample["time"] is int):
			return {"available": false}
		var time := float(sample["time"])
		if not is_finite(time) or time < 0.0 or time <= previous:
			return {"available": false}
		previous = time
		match sample["assigned_possession"]:
			"carrier":
				carrier_seen = true
				count = 0
				close_count = 0
				minimum = INF
			"none":
				if not carrier_seen:
					continue
				if not sample.has("ball") or not sample.has("defenders") or not sample["ball"] is Vector3 or not sample["ball"].is_finite():
					return {"available": false}
				if not sample["defenders"] is Array or sample["defenders"].is_empty():
					return {"available": false}
				var ball: Vector3 = sample["ball"]
				var gap := INF
				for defender in sample["defenders"]:
					if not defender is Vector3 or not defender.is_finite():
						return {"available": false}
					gap = minf(gap, Vector2(ball.x - defender.x, ball.z - defender.z).length())
				minimum = minf(minimum, gap)
				count += 1
				if gap <= radius:
					close_count += 1
			"support":
				if not carrier_seen or count == 0:
					return {"available": false}
				return {"available": true, "flight_sample_count": count, "close_sample_count": close_count, "minimum_planar_gap": minimum, "reference_radius": radius, "interception_status": "unverified", "law_status": "unverified"}
			_:
				return {"available": false}
	return {"available": false}
