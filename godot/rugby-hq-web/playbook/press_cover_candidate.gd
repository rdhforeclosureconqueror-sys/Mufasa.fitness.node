extends RefCounted

# Experimental geometric heuristic, not calibrated threat or law assessment.
static func target(carrier: Vector2, cover: Vector2, baseline: Vector2, supports: Array[Vector2], max_depth: float, max_shift: float, channel_width: float) -> Dictionary:
	if not carrier.is_finite() or not cover.is_finite() or not baseline.is_finite():
		return {"available": false}
	if not is_finite(max_depth) or not is_finite(max_shift) or not is_finite(channel_width) or minf(max_depth, minf(max_shift, channel_width)) < 0.0:
		return {"available": false}
	var best := INF
	var chosen := baseline.x
	var tied := false
	for support in supports:
		if not support.is_finite():
			return {"available": false}
		var depth := support.y - carrier.y
		if depth < 0.0 or depth > max_depth or absf(support.x - baseline.x) > channel_width:
			continue
		var distance := cover.distance_squared_to(support)
		if is_equal_approx(distance, best):
			if not is_equal_approx(chosen, support.x):
				tied = true
		elif distance < best:
			best = distance
			chosen = support.x
			tied = false
	var selected := baseline
	if not tied and is_finite(best):
		selected.x += clampf(chosen - baseline.x, -max_shift, max_shift)
	return {"available": true, "target": selected, "credible_candidate": is_finite(best), "ambiguous": tied, "law_status": "unverified"}
