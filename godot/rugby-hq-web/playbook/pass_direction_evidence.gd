extends RefCounted

# Pitch attack direction is negative Z. This is a modeled launch vector,
# not measured hand motion or a referee decision.
static func classify(launch: Vector3, carrier_velocity: Vector3) -> Dictionary:
	if not launch.is_finite() or not carrier_velocity.is_finite():
		return {"available": false, "law_status": "unverified"}
	var relative := launch - carrier_velocity
	if Vector2(relative.x, relative.z).length() <= 0.00001:
		return {"available": false, "law_status": "unverified"}
	var direction := "lateral"
	if relative.z < -0.00001:
		direction = "forward"
	elif relative.z > 0.00001:
		direction = "backward"
	return {"available": true, "modeled_direction": direction, "relative_z": relative.z, "law_status": "unverified"}
