# Free Play live control — corrective acceptance

Owner acceptance of #1625 failed: planning card opens but player movement and pass target are not controllable. Source audit confirms playbook arena uses scripted reaction trajectories and has no Input or joystick handling. Do not equate scripted execution with Free Play.

## Required implementation
- Keep existing tactical card and arena; use card choices as AI support assignments, not compulsory carrier movement or automatic pass timing.
- Add mobile directional control and desktop keyboard control during live Free Play; no movement during countdown.
- User controls current carrier; explicit eligible receiver selection and pass trigger; transfer control only on completed catch. No automatic pass in live Free Play. Reject forward passes and invalid targets with feedback.
- AI support follows assigned lines relative to live carrier position, maintains depth and spacing, and adapts after possession transfer. Defenders pursue actual possession with bounded reaction and speed.
- Preserve Guided IQ scripted lessons and standalone Training. Keep countdown, camera, reset, feedback and card return. Replay semantics must distinguish interactive repetition from recorded playback.
- Test movement in multiple directions, no input/no forced motion, both receivers, transfer after catch, invalid pass, support reaction, defense, mobile touch and round-trip. Verify actual production gameplay with owner before closure.

## Deferred
Midfield logo: replace current text treatment with user-supplied image of rugby ball containing exact wording Milele Fit Rugby HQ. Do not modify logo until live control is addressed.

Implementation pending. No merge before CI and owner authorization.

## Owner clarification — learning simulator
Owner accepts current switch movement and slower defensive pace for instructional use. Preserve these; do not increase difficulty in this sprint. Defenders must respond to live carrier and possession, with readable opportunities rather than competitive optimization. Competitive match gameplay is a separate future scope. Prioritize manual movement and explicit passing before logo or difficulty changes.

## Owner correction — reuse existing controls
Supersedes proposed new directional controls and independent speed defaults. Audit standalone Training's existing joystick, input, movement, passing, target selection and possession transfer. Reuse existing components and behavior via an arena adapter or shared extraction where necessary; do not introduce a new control UI or duplicate control engine. Preserve Training and Guided IQ. Verify control parity and actual reactive support in Free Play. The experimental LC-02 directional implementation was removed before merge.

## Verified reuse inventory
- `addons/virtual_joystick_cf/virtual_joystick_cf.tscn`: existing joystick scene; input action synchronization in companion script.
- `scripts/characters/rugby_player.gd`: `_physics_process`, `_ensure_input_actions`, `control_enabled`, `touch_direction`; camera-relative input, acceleration, movement and animation already implemented.
- `scripts/game/training_drill.gd`: `_input`, `_begin_pass_gesture`, `_release_pass_gesture`, `_pass_ball`, `_selected_receiver`, `_setup_possession_control`, `_transfer_control`, `_setup_controller_profiles`; existing multitouch deduplication, pass flight and receiver selection. Training uses rigid-body ball while playbook uses MeshInstance3D; direct reuse requires an explicit ball/possession adapter or shared extraction, not copying entire scene.
- `docs/rugby/pr1400-mobile-controls.md`: existing browser multitouch regression history; preserve joystick + PASS simultaneous behavior.
Next: inspect Training scene HUD wiring and playbook player physics lifecycle, then integrate shared joystick and RugbyPlayer control before adapting pass behavior. No runtime integration claimed by this audit.


## LC-05G — Owner-approved compact double scissors

Middle carrier A2 initiates toward the left; A1 begins by threatening D2's outside shoulder, using the same running-line principle as A2. A1 cuts underneath for the first quick manual pass. A3 prepares during the first switch with one outward angled jab step (optionally two), then cuts sharply underneath the new carrier as defense begins adjusting. Avoid wide looping overs routes. Mirror the combination for right initiation. Preserve legal depth, existing movement attributes and natural defensive recognition; never force defensive failure or automatic passes. Second cut depends on actual first catch and relative carrier positioning. Exact angles, distances and timing thresholds require calibration; validate both directions and consecutive catches before enabling. Owner approved the compact concept; runtime implementation pending.

### Post-second-pass width reload

After A1 (first receiver) releases the second switch pass to A3, A1 immediately reloads toward the outside on the side threatened by A1's carry, maintaining legal passing depth and connected support. A3 can exploit the inside opening or manually pass back to A1 in outside space if the defense turns inward. Mirror for opposite initiation. Do not force a third pass, defender commitment, or a try. Validate A1 width recovery, legal third-pass availability, and catch-only control transfer. This is an owner-requested continuation of LC-05G; implementation pending.

### LC-05U — Release-time reload acceptance contract

On a legal second-switch release, capture A1 as the outgoing runner and A3 as the intended receiver. Begin A1's wide reload during ball flight using existing movement limits; do not transfer input ownership before catch. Keep the receiver trajectory and ballistic pass independent of outgoing-runner movement. On catch, continue the same wide support assignment relative to A3; on interception, loose ball, reset or replay, clear the pending reload state. Invalid or rejected passes must not initiate reload. Verify both mirrored directions, measurable outward movement before catch, unchanged catch-only ownership, legal third-pass depth and no automatic third pass. Existing recognition and isolated three-pass regressions passed; combined active-defense chain remains under validation at commit 3d32ff0. This contract is not a claim of runtime completion.
