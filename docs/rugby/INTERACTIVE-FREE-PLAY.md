# Interactive Free Play — V2.1 corrective extension

Owner-approved objective: direct movement, interactive passing and player switching inside Playbook Free Play, with access to the Milele Fit playbook. Training and Guided Rugby IQ remain available and unchanged in purpose.

## Architecture decision
Reuse TrainingDrill as the interactive runtime behind the Playbook setup, rather than porting its physics into the scripted PlaybookArena. Keep the premium setup and guided execution. Use an explicit one-shot launch context, validated on consumption, with stable play/formation identifiers and return state. Do not silently map unsupported formations to a different player count. TrainingDrill currently exposes 2v1, 2v2, 2v3, THREE DEEP, WEDGE and DOUBLE WEDGE; verify actual rosters before mapping 3v2. Existing _transfer_control and possession controls should be reused. Preserve standalone Training defaults.

## Roadmap
- FP-01 (25%): inspect runtime, establish launch/return contract, implement interactive entry and test standalone isolation.
- FP-02 (25%): authoritative playbook selection, stable IDs, supported-play validation; no duplicate catalog.
- FP-03 (20%): exact formation, starting positions, support assignments and defensive picture; reset reproduces selected setup.
- FP-04 (20%): live movement, user-triggered passing, receiver control, reactive defense, freedom to deviate, mobile parity.
- FP-05 (10%): source tests, exported package verification, merge, exact production deployment, owner acceptance.

## Acceptance
FP-A01 Free Play opens interactive runtime from Playbook without entering guided quiz.
FP-A02 Select an original play and see correct roster and starting geometry.
FP-A03 Move ball carrier using desktop and mobile controls; no automatic scripted execution.
FP-A04 Pass at user-selected time and transfer control on actual catch.
FP-A05 In 3v2, pass to either eligible support and reconnect previous carrier.
FP-A06 Defenders respond to live movement; tackle/reset works.
FP-A07 Deviate from planned play without forced action.
FP-A08 Reset preserves selected play; return restores Playbook selection.
FP-A09 Standalone Training and Guided Rugby IQ retain prior behavior.
FP-A10 CI and exported package pass; both Render services match merge; physical-device acceptance recorded.

## Status
Source inspection complete: training_drill.gd and playbook_arena.gd expose separate scene runtimes. No gameplay implementation or tests completed in this planning commit. Do not merge as completed functionality.

## Owner clarification — shared tactical card and reactive opposition

All eight canonical plays must be discoverable in the existing premium tactical card, not a separate viewer. Select play, compatible formation and defensive picture before launch. Preserve the card's existing support, route, camera and reset controls. Interactive execution must use Training movement, user-timed passes, actual receiver control and reactive opposition; scripted straight-line playback is not an acceptable substitute. Defensive pictures must affect actual initial geometry and behavior, not merely labels. Allow deviation from the intended play. Unsupported formations or defensive behaviors must be explicitly unavailable, never silently substituted. Return and reset preserve the selected play and defensive picture. Validate each supported play against at least two distinct defensive pictures; preserve Guided IQ and standalone Training. Four-player formations remain future scope unless separately approved.
