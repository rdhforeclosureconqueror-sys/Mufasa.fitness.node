extends RefCounted

# Selector-compatible candidates, not a declaration of rugby-law legality.
# Switch has fixed timing and paired draw; canonicalize unused selectors.
static func enumerate(formation: int) -> Array[Dictionary]:
	var candidates: Array[Dictionary] = []
	if formation not in [3, 4, 5]:
		return candidates
	for finish in range(4):
		for lane in range(3):
			for line in range(6):
				if line == 5:
					if finish == 0 and lane != 2:
						candidates.append({"finish": finish, "lane": lane, "line": line, "draw": 1, "timing": 0})
					continue
				for draw in range(2):
					for timing in range(3 if finish == 0 else 1):
						candidates.append({"finish": finish, "lane": lane, "line": line, "draw": draw, "timing": timing})
	return candidates
