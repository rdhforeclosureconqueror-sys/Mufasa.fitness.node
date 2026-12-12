# Free Play developer handoff — PR #1626

## Mission
Connect the owner's latest Rugby HQ work to interactive Free Play in the existing tactical arena. The athlete selects a play on the premium card, countdown runs, athlete manually controls the carrier, AI teammates execute assigned running lines relative to live possession, defenders react at the existing instructional pace, and control transfers only on a successful catch. This is a teaching simulator, not competitive gameplay. Do not replace the owner's latest work, create another arena, or invent a new control system.

## Starting point
PR https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1626
Branch fix/rugby-live-player-control; last verified runtime head 7bcca194bb9f6706cb138134cc974d62f3542b01. Godot Web build #375 and acceptance #816 passed at that head. PR is draft, unmerged and reported not mergeable. Owner reports newer repository changes; inspect current main and PR diff, reconcile carefully before implementation. Do not assume old CI covers new changes. Existing production #1625 restored correct arena/card but was scripted and failed owner manual-control acceptance.

## Source map
- docs/rugby/FREE-PLAY-LIVE-CONTROL.md: acceptance requirements and reuse audit.
- godot/rugby-hq-web/playbook/playbook_arena.gd: existing premium card, countdown, canonical plays, reaction defense, live adapter.
- godot/rugby-hq-web/scripts/characters/rugby_player.gd: existing movement, camera-relative input, speed, acceleration.
- godot/rugby-hq-web/scripts/game/training_drill.gd: authoritative existing pass gestures, multitouch dedup, receiver selection, possession transfer, turbo and ball handling.
- godot/rugby-hq-web/addons/virtual_joystick_cf/virtual_joystick_cf.tscn: existing joystick.
- godot/rugby-hq-web/scripts/game/shared_pass_selection.gd and shared_pass_flight.gd: extracted shared receiver selection and flight.
- godot/rugby-hq-web/playbook/interactive_catalog.json: original tactical geometry.
- godot/rugby-hq-web/tests/guided_iq_smoke.gd: existing live-control and sequential-pass smoke checks.
- docs/rugby/pr1400-mobile-controls.md: prior touch regression protocol.

## Implemented at last verified checkpoint
Live control gated off by default; existing RugbyPlayer physics and joystick wired to carrier; basic PASS button and keyboard action; shared legal/directional receiver selection and ballistic flight; catch-only control transfer with held joystick direction preserved; interception and loose-ball thresholds; live support route translation relative to actual carrier, bounded by existing movement speed; generic post-catch reconnection; live defensive pursuit adapter. Smoke tests exercise no-input stationarity, manual movement, ball following, two sequential catches and reset. Passing CI does not establish mobile or full live-play acceptance.

## Remaining work in priority order
1. Audit and reconcile current main/owner changes, inspect exact diff and current CI. Preserve owner's new work and the premium card/arena. Resolve merge conflicts without wholesale replacement.
2. Fix defensive recognition: _update_live_defense observes actual carrier then _move_reaction_defense observes again using already-observed carrier, potentially clearing pending recognition. Observe actual possession once; retain bounded speed/acceleration and recognition delays. Prevent scripted dummy/kick timing from driving live defense.
3. Validate and correct _update_live_support: _pass_lane_at and _reaction_carrier_at provide existing tactical offsets, including SwitchLine. Test lateral/backward carrier movement, no forced carrier motion, early pass, legal depth, switch timing, moving receiver catch and consecutive switches. Generic post-catch reconnection currently uses +/-4m width and 4–4.5m depth; preserve assigned continuation where appropriate. Ensure receiver velocity used for pass prediction reflects actual support movement. Do not add a separate speed system.
4. Reuse Training PASS gesture and multitouch semantics (tap/hold/double tap as applicable, synthetic mouse dedup, simultaneous joystick and PASS); current basic button is not full parity. Preserve control transfer and existing input mappings, responsive mobile layout. Audit kick/dummy availability and preserve existing behavior; do not silently remove options.
5. Complete live rep outcomes: tackle/try/interception/loose ball, timeout/reset, card restoration, actual decision coaching feedback. Replay must distinguish repeat configuration from recorded playback; do not claim scripted replay reproduces manual actions.
6. Enable live control for Free Play only after tests; Guided IQ stays scripted and standalone Training stays intact. Test real mobile touch and desktop controls, 2v1/2v2/3v2, auto and explicit defensive pictures, both receivers, consecutive passes, invalid/forward pass rejection, countdown, camera, reset, replay, return navigation. Keep instructional defense; no competitive mode tuning.
7. Run Godot 4.5.1 build and acceptance workflows on reconciled head; publish validated web candidate through existing workflow (inspect branch allowlist), review exact artifact and PR, fix regressions, rerun checks. Do not merge until owner authorizes. If workflow or PR approval is manual, provide direct links and stop; if self-approval impossible, request explicit in-chat authorization. Verify Render frontend deployment commit and live owner acceptance after merge.

## Definition of done
Pick a Play opens premium card in existing Free Play arena. Choose combination and defense (automatic if unspecified), execute, countdown, card hides. Athlete controls current carrier using existing Training controls; no automatic carrier route or pass. AI teammates run chosen lines and reconnect to actual possession. Early pass always available when legal; switch and second pass work. Defense responds realistically at approved slower pace. Rep ends with accurate feedback and reset/replay/card/return controls. Guided IQ and standalone Training unaffected. Record PASS / FAIL / NOT VERIFIED separately, with CI and deployment links. No claim of completion until actual live acceptance.

## Deferred
Midfield rugby-ball image logo with exact wording Milele Fit Rugby HQ; competitive mode; advanced contact and 3v3/7v7 game expansion. Do not let these block the manual-control integration.
