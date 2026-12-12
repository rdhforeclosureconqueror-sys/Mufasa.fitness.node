extends RefCounted

# Existing Training pass-flight calculation, shared without retuning.
static func flight(launch: Vector3, receiver: Vector3, receiver_velocity: Vector3) -> Dictionary:
	var duration := clampf(launch.distance_to(receiver) / 13.0, 0.25, 0.65)
	var planar_velocity := Vector3(receiver_velocity.x, 0, receiver_velocity.z)
	var destination := receiver + planar_velocity * duration
	var gravity := float(ProjectSettings.get_setting("physics/3d/default_gravity", 9.8))
	return {"duration": duration, "receiver_velocity": planar_velocity, "velocity": (destination - launch) / duration + Vector3.UP * gravity * duration * 0.5}
