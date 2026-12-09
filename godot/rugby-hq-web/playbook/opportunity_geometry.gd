extends RefCounted

# Optimistic straight-line arrival model, not a validated interception prediction.
# Speeds and contact radius are explicit inputs; no hidden physical advantage.
static func arrival_margin(point: Vector2, attacker: Vector2, defenders: Array[Vector2], attack_speed: float, defense_speed: float, contact_radius: float) -> Dictionary:
	if defenders.is_empty() or attack_speed <= 0.0 or defense_speed <= 0.0 or contact_radius < 0.0:
		return {"available": false}
	var attack_time := attacker.distance_to(point) / attack_speed
	var defense_time := INF
	for defender in defenders:
		defense_time = minf(defense_time, maxf(0.0, defender.distance_to(point) - contact_radius) / defense_speed)
	return {"available": true, "attack_seconds": attack_time, "defense_seconds": defense_time, "margin_seconds": defense_time - attack_time}
