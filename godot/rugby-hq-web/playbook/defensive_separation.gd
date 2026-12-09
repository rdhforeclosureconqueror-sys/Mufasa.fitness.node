extends RefCounted

# Experimental conservative solver: scale the entire proposed step until
# ordered lateral separation is preserved. Never repair invalid starts by teleporting.
static func solve(current: Array[Vector3], desired: Array[Vector3], budget: float, gap: float) -> Dictionary:
	if current.size() < 1 or current.size() > 5 or current.size() != desired.size():
		return {"available": false}
	if not is_finite(budget) or not is_finite(gap) or budget < 0.0 or gap < 0.0:
		return {"available": false}
	var bounded: Array[Vector3] = []
	for i in range(current.size()):
		if not current[i].is_finite() or not desired[i].is_finite():
			return {"available": false}
		bounded.append(current[i].move_toward(desired[i], budget))
	var fraction := 1.0
	for i in range(current.size() - 1):
		var initial_gap := current[i + 1].x - current[i].x
		if initial_gap < gap:
			return {"available": false, "reason": "invalid_initial_separation"}
		var final_gap := bounded[i + 1].x - bounded[i].x
		if final_gap < gap:
			fraction = minf(fraction, (initial_gap - gap) / (initial_gap - final_gap))
	var positions: Array[Vector3] = []
	for i in range(current.size()):
		positions.append(current[i].lerp(bounded[i], fraction))
	return {"available": true, "positions": positions, "step_fraction": fraction}
