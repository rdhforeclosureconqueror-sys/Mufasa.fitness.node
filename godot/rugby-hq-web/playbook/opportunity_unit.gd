extends RefCounted

const Access = preload("res://playbook/opportunity_access.gd")

# Union of individual geometric screens, not simultaneous possession or pass feasibility.
static func snapshot(grid: Dictionary, sample: Dictionary, formation: int, speed: float, radius: float) -> Dictionary:
	if not grid.get("available", false) or formation not in [3, 4, 5]:
		return {"available": false}
	var runners: Array[String] = ["carrier", "support"]
	if formation == 5:
		runners.append("other_support")
	var counts := {}
	var union_count := 0
	var extra_only := 0
	for runner in runners:
		counts[runner] = 0
	for point in grid["points"]:
		var primary := false
		var extra := false
		for runner in runners:
			var result := Access.screen(sample, point, runner, speed, radius)
			if not result.get("available", false):
				return {"available": false}
			if result["minimum_path_margin_seconds"] > 0.0:
				counts[runner] += 1
				if runner == "other_support":
					extra = true
				else:
					primary = true
		if primary or extra:
			union_count += 1
		if extra and not primary:
			extra_only += 1
	return {"available": true, "runner_positive_counts": counts, "union_positive_count": union_count, "extra_only_count": extra_only, "pass_feasibility": "unverified", "law_status": "unverified"}
