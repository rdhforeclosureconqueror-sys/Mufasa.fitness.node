extends RefCounted

const GridAccess = preload("res://playbook/opportunity_access_grid.gd")

# Compare observed endpoints, not a causal estimate of passing benefit.
static func observed_transfer(grid: Dictionary, samples: Array, speed: float, radius: float) -> Dictionary:
	var before: Dictionary = {}
	var in_flight := false
	var previous := -INF
	for sample in samples:
		if not sample is Dictionary or not sample.has("time") or not sample.has("assigned_possession"):
			return {"available": false}
		var time := float(sample["time"])
		if not is_finite(time) or time < 0.0 or time <= previous:
			return {"available": false}
		previous = time
		match sample["assigned_possession"]:
			"carrier":
				before = sample
				in_flight = false
			"none":
				if not before.is_empty():
					in_flight = true
			"support":
				if before.is_empty() or not in_flight:
					return {"available": false}
				var start := GridAccess.snapshot(grid, before, "carrier", speed, radius)
				var finish := GridAccess.snapshot(grid, sample, "support", speed, radius)
				if not start.get("available", false) or not finish.get("available", false):
					return {"available": false}
				var a: float = start["possession_screened"]["sampled_area"]
				var b: float = finish["possession_screened"]["sampled_area"]
				return {"available": true, "before_time": before["time"], "after_time": time, "observed_interval_seconds": time - float(before["time"]), "before_sampled_area": a, "after_sampled_area": b, "observed_area_change": b - a, "causal_status": "not_established", "pass_feasibility": "unverified", "law_status": "unverified"}
			_:
				return {"available": false}
	return {"available": false}
