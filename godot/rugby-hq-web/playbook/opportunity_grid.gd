extends RefCounted

# Pitch markings in playbook_arena.gd: x +/-34, z +/-50.
# Sample centers only; not a measure of legal or reachable area.
const FIELD_MIN := Vector2(-34, -50)
const FIELD_MAX := Vector2(34, 50)
const MAX_POINTS := 10000

static func build_grid(lower: Vector2, upper: Vector2, spacing: float) -> Dictionary:
	if not lower.is_finite() or not upper.is_finite() or not is_finite(spacing) or spacing <= 0.0:
		return {"available": false}
	if lower.x < FIELD_MIN.x or lower.y < FIELD_MIN.y or upper.x > FIELD_MAX.x or upper.y > FIELD_MAX.y:
		return {"available": false}
	var extent := upper - lower
	if extent.x <= 0.0 or extent.y <= 0.0:
		return {"available": false}
	var counts := extent / spacing
	if not counts.is_finite() or counts.x > MAX_POINTS or counts.y > MAX_POINTS:
		return {"available": false}
	var nx := floori(counts.x)
	var nz := floori(counts.y)
	if nx < 1 or nz < 1 or nx * nz > MAX_POINTS:
		return {"available": false}
	# Center the complete cells so non-divisible extents preserve mirror symmetry.
	var origin := (lower + upper) * 0.5 - Vector2(nx - 1, nz - 1) * spacing * 0.5
	var points: Array[Vector2] = []
	for ix in range(nx):
		for iz in range(nz):
			points.append(origin + Vector2(ix, iz) * spacing)
	return {"available": true, "points": points, "spacing": spacing, "lower": lower, "upper": upper, "columns": nx, "rows": nz}
