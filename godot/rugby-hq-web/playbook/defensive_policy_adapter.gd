extends RefCounted

# Stable identifiers independent of legacy UI enum and formation IDs.
const POLICIES := {
	"carrier_press": {"minimum": 1, "maximum": 5, "legacy": 0, "status": "baseline"},
	"connected_blitz": {"minimum": 2, "maximum": 5, "legacy": 1, "status": "baseline"},
	"up_and_out": {"minimum": 2, "maximum": 5, "legacy": 2, "status": "baseline"},
	"channel_hold": {"minimum": 1, "maximum": 5, "legacy": 3, "status": "baseline"},
	"connected_press": {"minimum": 2, "maximum": 5, "legacy": -1, "status": "planned"},
	"outside_in_blitz": {"minimum": 2, "maximum": 5, "legacy": -1, "status": "planned"},
	"staggered_fan": {"minimum": 3, "maximum": 5, "legacy": -1, "status": "planned"}
}

static func describe(policy_id: String, defender_count: int) -> Dictionary:
	if not POLICIES.has(policy_id) or defender_count < 1 or defender_count > 5:
		return {"available": false}
	var policy: Dictionary = POLICIES[policy_id].duplicate(true)
	var eligible: bool = defender_count >= policy["minimum"] and defender_count <= policy["maximum"]
	# Existing runtime only supports one or two defenders.
	var implemented: bool = eligible and defender_count <= 2 and policy["status"] == "baseline"
	policy["available"] = true
	policy["eligible"] = eligible
	policy["implemented"] = implemented
	policy["policy_id"] = policy_id
	policy["defender_count"] = defender_count
	return policy

static func eligible_policies(defender_count: int, implemented_only: bool = true) -> Array[String]:
	var result: Array[String] = []
	for policy_id in POLICIES:
		var policy := describe(policy_id, defender_count)
		if policy.get("eligible", false) and (not implemented_only or policy.get("implemented", false)):
			result.append(policy_id)
	return result
