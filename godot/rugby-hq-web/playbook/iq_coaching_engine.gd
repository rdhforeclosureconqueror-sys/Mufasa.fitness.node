extends RefCounted
# Pure coaching rules: question identity is not a decision criterion.
# Profiles describe tactical objectives; evidence describes the executed rep.
static func evaluate(profile: String, evidence: Dictionary) -> Dictionary:
	if profile != "closing_pressure":
		return _additional_profile(profile, evidence)
	var result := str(evidence.get("outcome", ""))
	var finish := int(evidence.get("finish", -1))
	var released := bool(evidence.get("released", false))
	var caught := bool(evidence.get("caught", false))
	var report := {
		"read": "The defense started with closing pressure. Watch how the defenders move as you attack.",
		"coach": "Recognize the pressure early. Keep your support connected and use the opening before it closes.",
		"next": "Have another go. Compare your timing against the same defense."
	}
	if finish == 0 and not released and result == "carrier touched":
		report["iq"] = "The carrier was stopped before the pass. Move the ball before the pressure reaches you."
		report["coach"] = "Trust your support! Give your teammate time to attack the space."
		report["next"] = "Have another go with Early Pass against the same defense."
	elif finish == 0 and caught:
		report["coach"] = ("Well played, you connected and scored! " if result == "try" else "Good connection. ") + "Watch how quickly the defense closes on your receiver. Keep your next support option available."
	elif finish == 0 and released:
		report["iq"] = "The ball was released but the play ended before support received it."
		report["coach"] = "Keep your support in reach and compare the timing of your pass."
	elif result == "try":
		report["coach"] = "Well played, you took the opening! Stay connected so you have another option when the defense closes."
	return report

# Supplement existing detailed feedback without replacing observed outcomes.
static func _additional_profile(profile: String, evidence: Dictionary) -> Dictionary:
	var finish := int(evidence.get("finish", -1))
	var released := bool(evidence.get("released", false))
	var caught := bool(evidence.get("caught", false))
	var outcome := str(evidence.get("outcome", ""))
	if finish < 0 or outcome.is_empty() or (caught and not released):
		return {}
	var cue := ""
	match profile:
		"commit_and_pass":
			cue = "Make the spare attacker count. Compare early release with drawing the defender first."
		"carry_or_pass":
			cue = "If the defender protects the passing lane, threaten the carrier channel; release support if the defender commits."
		"create_space":
			cue = "With equal numbers, compare a change of running angle with a straight line while keeping support connected."
		"use_overload":
			cue = "Keep both support options available. Compare which runner has room when the defenders commit."
		_:
			return {}
	if finish == 0 and not released:
		cue += " First, check whether earlier release gives support a chance."
	elif finish == 0 and not caught:
		cue += " Check receiver depth and timing before judging the transfer."
	return {"cue": cue}
