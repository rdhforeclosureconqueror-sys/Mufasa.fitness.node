extends RefCounted

# Four-neighbor connectivity on the canonical column-major grid.
# Cell area is a sampling proxy, not verified reachable space.
static func snapshot(grid: Dictionary, margins: Array[float]) -> Dictionary:
	if not grid.get("available", false):
		return {"available": false}
	var nx: int = grid["columns"]
	var nz: int = grid["rows"]
	var spacing: float = grid["spacing"]
	if nx <= 0 or nz <= 0 or nx * nz != margins.size() or grid["points"].size() != margins.size() or not is_finite(spacing) or spacing <= 0.0:
		return {"available": false}
	var visited: Dictionary = {}
	var zones: Array[Dictionary] = []
	var positive := 0
	var largest := 0
	for index in range(margins.size()):
		if not is_finite(margins[index]):
			return {"available": false}
		if margins[index] <= 0.0:
			continue
		positive += 1
		if visited.has(index):
			continue
		var queue: Array[int] = [index]
		visited[index] = true
		var cursor := 0
		var peak := margins[index]
		while cursor < queue.size():
			var current := queue[cursor]
			cursor += 1
			peak = maxf(peak, margins[current])
			var x := floori(float(current) / nz)
			var z := current % nz
			var neighbors: Array[int] = []
			if x > 0:
				neighbors.append(current - nz)
			if x < nx - 1:
				neighbors.append(current + nz)
			if z > 0:
				neighbors.append(current - 1)
			if z < nz - 1:
				neighbors.append(current + 1)
			for neighbor in neighbors:
				if margins[neighbor] > 0.0 and not visited.has(neighbor):
					visited[neighbor] = true
					queue.append(neighbor)
		largest = maxi(largest, queue.size())
		zones.append({"indices": queue, "cell_count": queue.size(), "sampled_area": queue.size() * spacing * spacing, "peak_margin_seconds": peak})
	return {"available": true, "zones": zones, "positive_count": positive, "sampled_area": positive * spacing * spacing, "largest_sampled_area": largest * spacing * spacing}


# Integrate observed area with trapezoidal interpolation; not continuous access proof.
static func timeline(grid: Dictionary, spatial: Dictionary) -> Dictionary:
	if not grid.get("available", false) or not spatial.get("available", false):
		return {"available": false}
	var profiles: Array = spatial["profiles"]
	var count: int = spatial["sample_count"]
	if count <= 0 or profiles.is_empty() or profiles.size() != grid["points"].size():
		return {"available": false}
	for index in range(profiles.size()):
		if profiles[index]["target"] != grid["points"][index] or profiles[index]["samples"].size() != count:
			return {"available": false}
	var frames: Array[Dictionary] = []
	var previous_time := -INF
	var previous_area := 0.0
	var integral := 0.0
	var peak := 0.0
	var positive_duration := 0.0
	for frame in range(count):
		var time: float = profiles[0]["samples"][frame]["time"]
		if not is_finite(time) or time < 0.0 or time <= previous_time:
			return {"available": false}
		var margins: Array[float] = []
		for profile in profiles:
			var sample: Dictionary = profile["samples"][frame]
			if sample["time"] != time:
				return {"available": false}
			margins.append(sample["margin_seconds"])
		var result := snapshot(grid, margins)
		if not result.get("available", false):
			return {"available": false}
		var area: float = result["sampled_area"]
		if frame > 0:
			integral += (previous_area + area) * 0.5 * (time - previous_time)
			if previous_area > 0.0 and area > 0.0:
				positive_duration += time - previous_time
		peak = maxf(peak, float(result["largest_sampled_area"]))
		frames.append({"time": time, "sampled_area": area, "largest_sampled_area": result["largest_sampled_area"], "zone_count": result["zones"].size()})
		previous_time = time
		previous_area = area
	return {"available": true, "frames": frames, "peak_connected_sampled_area": peak, "sampled_area_time_integral": integral, "positive_area_endpoint_duration_seconds": positive_duration}
