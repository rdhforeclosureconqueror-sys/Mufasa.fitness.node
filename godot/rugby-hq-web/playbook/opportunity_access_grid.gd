extends RefCounted

const Access = preload("res://playbook/opportunity_access.gd")
const Zones = preload("res://playbook/opportunity_zones.gd")

# Same fixed grid and reference parameters for both views.
static func snapshot(grid: Dictionary, sample: Dictionary, runner_key: String, speed: float, radius: float) -> Dictionary:
	if not grid.get("available", false) or grid["points"].is_empty():
		return {"available": false}
	if sample.get("assigned_possession", "") not in ["carrier", "support", "none"]:
		return {"available": false}
	var geometric: Array[float] = []
	var accessible: Array[float] = []
	for point in grid["points"]:
		var result := Access.screen(sample, point, runner_key, speed, radius)
		if not result.get("available", false):
			return {"available": false}
		var margin: float = result["minimum_path_margin_seconds"]
		geometric.append(margin)
		accessible.append(margin if result["screen_positive"] else minf(0.0, margin))
	var raw := Zones.snapshot(grid, geometric)
	var screened := Zones.snapshot(grid, accessible)
	if not raw.get("available", false) or not screened.get("available", false):
		return {"available": false}
	return {"available": true, "geometric": raw, "possession_screened": screened, "runner": runner_key, "law_status": "unverified"}
