extends RefCounted
## Pure support-route geometry. Negative Z is the attacking direction.
## Starting lane is independent of route; no possession or defender mutation.
enum Line { LEGACY, STRAIGHT, UNDERS, OVERS, HOLD_WIDTH }

static func point_at(time: float, lane: float, carrier_x: float, line: int, release_time: float, attack_side: float = 1.0) -> Vector3:
	var t := maxf(time, 0.0)
	var side := signf(lane) if not is_zero_approx(lane) else (-1.0 if attack_side < 0.0 else 1.0)
	var blend := smoothstep(0.0, maxf(release_time, 0.01), t)
	var x := lane
	match line:
		Line.LEGACY:
			var adjust := smoothstep(0.4, maxf(release_time, 0.41), t)
			x += carrier_x * (0.45 if not is_zero_approx(lane) else 1.0) + signf(lane) * 1.75 * adjust
		Line.STRAIGHT:
			pass
		Line.UNDERS:
			x -= side * 2.0 * blend
		Line.OVERS:
			x += side * 2.0 * blend
		Line.HOLD_WIDTH:
			x += side * maxf(0.0, 5.0 - absf(lane)) * blend
	return Vector3(x, 0.03, 11.0 - 2.75 * t)
