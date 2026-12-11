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
