extends RefCounted

# Extracted from Training's existing legal receiver selection.
static func legal_receivers(possession: RugbyPlayer, teammates: Array[RugbyPlayer]) -> Array[RugbyPlayer]:
	var candidates: Array[RugbyPlayer] = []

	if possession == null:
		return candidates

	for teammate in teammates:
		if teammate == possession:
			continue

		# Attack direction is negative Z.
		# Require a level or deeper receiving position.
		if teammate.global_position.z < possession.global_position.z:
			continue

		candidates.append(teammate)

	candidates.sort_custom(
		func(a: RugbyPlayer, b: RugbyPlayer) -> bool:
			return (
				a.global_position.distance_squared_to(possession.global_position)
				< b.global_position.distance_squared_to(possession.global_position)
			)
	)

	return candidates

static func directional_receiver(possession: RugbyPlayer, candidates: Array[RugbyPlayer], direction: Vector3) -> RugbyPlayer:
	if possession == null:
		return null

	if candidates.size() == 1:
		return candidates[0]

	var side := 0

	if direction.x < -0.25:
		side = -1
	elif direction.x > 0.25:
		side = 1

	var preferred: RugbyPlayer = null
	var nearest: RugbyPlayer = null
	var preferred_distance := INF
	var nearest_distance := INF

	for teammate in candidates:
		var offset := teammate.global_position - possession.global_position
		var distance := offset.length()

		if distance < nearest_distance:
			nearest_distance = distance
			nearest = teammate

		var matches_side := side == 0 or (side < 0 and offset.x < -0.15) or (side > 0 and offset.x > 0.15)

		if matches_side and distance < preferred_distance:
			preferred_distance = distance
			preferred = teammate

	return preferred if preferred else nearest

