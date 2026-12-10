extends RefCounted
# Player identities are stable; inside/outside is resolved by arena geometry.
enum Action { CARRY, PASS_INSIDE, PASS_OUTSIDE, SWITCH, DUMMY, KICK }
var carrier: int = -1
var pending_receiver: int = -1
var history: Array[int] = []
var second_action: int = Action.CARRY
var second_receiver: int = -1
var transfers: int = 0
var stopped: bool = false

func reset(initial: int, action: int = Action.CARRY, receiver: int = -1) -> void:
	carrier = initial if initial >= 0 and initial <= 2 else -1
	pending_receiver = -1
	history.clear()
	if carrier >= 0:
		history.append(carrier)
	second_action = action
	second_receiver = receiver
	transfers = 0
	stopped = carrier < 0

func release(receiver: int) -> bool:
	if stopped or carrier < 0 or receiver < 0 or receiver > 2 or receiver == carrier or transfers >= 2:
		return false
	pending_receiver = receiver
	carrier = -1
	return true

func receive(receiver: int) -> bool:
	if stopped or pending_receiver < 0 or receiver != pending_receiver:
		return false
	carrier = receiver
	pending_receiver = -1
	transfers += 1
	history.append(receiver)
	return true

func stop() -> void:
	stopped = true
	pending_receiver = -1

func everyone_possessed() -> bool:
	return history.has(0) and history.has(1) and history.has(2)

# A second transfer is a planned decision, not an automatic continuation.
func can_release_second() -> bool:
	return not stopped and transfers == 1 and carrier >= 0 and pending_receiver == -1 and second_action in [Action.PASS_INSIDE, Action.PASS_OUTSIDE, Action.SWITCH] and second_receiver >= 0 and second_receiver <= 2 and second_receiver != carrier

func release_second() -> bool:
	if not can_release_second():
		return false
	return release(second_receiver)
