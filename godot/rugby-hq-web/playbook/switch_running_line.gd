extends RefCounted
## Paired scissors geometry; negative Z is attack direction.
## The receiver crosses behind the carrier, never through the carrier.
static func carrier_at(time: float, side: float, release: float) -> Vector3:
	var t := maxf(time, 0.0)
	var direction := -1.0 if side < 0.0 else 1.0
	var blend := smoothstep(0.0, maxf(release, 0.01), t)
	return Vector3(direction * 2.0 * blend, 0.03, 7.0 - 2.75 * t)

static func receiver_at(time: float, side: float, release: float, catch_time: float) -> Vector3:
	var t := maxf(time, 0.0)
	var direction := -1.0 if side < 0.0 else 1.0
	var blend := smoothstep(0.0, maxf(catch_time, release + 0.01), t)
	var exit_time := maxf(0.0, t - catch_time)
	return Vector3(direction * (4.0 - 6.0 * blend - 1.5 * smoothstep(0.0, 1.0, exit_time)), 0.03, 11.0 - 2.75 * t - 2.8 * exit_time)
