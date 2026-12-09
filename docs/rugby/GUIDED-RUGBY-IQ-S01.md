# RIQ-S01 — Guided Rugby IQ foundation
2026-12-08. Status: planning; no runtime acceptance.
Extends DIGITAL-ACADEMY-ROADMAP.md P02/P03/P07; does not supersede security gates.
Mission: See it. Understand it. Create it. Execute it. Reconnect.
Use SDLC, PMP scope/risk/acceptance, Agile incremental releases, Six Sigma DMAIC. Existing simulator is the engine; Rugby IQ is the curriculum. Preserve production until validated. No new engine, GIFs, athlete persistence or ruck mechanics in S01.
## Work packages
1A baseline and protected build publication; 1B mode and question panel; 1C lesson controller; 1D five lessons; 1E regression and tactical review; 1F release and owner acceptance.
## Initial lessons
2v1 press: recognize spare attacker; 2v1 hold: threaten carrier space; 2v2 drift: exploit inside space; 3v2 press: create overlap; 3v2 blitz: adapt timing. Verify exact phase/look compatibility before implementation. Offer Auto, Early and After draw for passes in 2v1, 2v2 and 3v2. Auto follows the existing defensive read. Use existing support, draw, finish, timing, preview and replay controls. Freeze lesson defense on replay; do not force outcomes. Separate tactical quality from outcome. No unsupported mechanic silently simulated.
## Acceptance gates
R01 existing simulator loads; R02 Free Play works; R03 training accessible; R04 existing IQ accessible; R05 guided mode opens; R06 five lessons selectable; R07 correct formation; R08 correct defense; R09 question before execution; R10 controls work; R11 selections execute; R12 reactive defense; R13 actual feedback; R14 lesson guidance; R15 same situation replay; R16 alternative decisions; R17 next lesson; R18 return to Free Play; R19 desktop regression; R20 mobile regression; R21 compile; R22 export integrity; R23 technical review; R24 defects corrected; R25 rollback documented; R26 merge; R27 production verified; R28 owner acceptance. All pending runtime evidence.
## Baseline and release
Source: godot/rugby-hq-web/playbook/playbook_arena.gd, scripts/game/web_status.gd, public/rugby-iq-quiz.js, test/rugby-godot-web.test.js, .github/workflows/rugby-godot-web-build.yml. Existing workflow builds candidate in read-only job; publishing restricted to named same-repo branches. Extend exact allowlist only, preserve SHA lease, manifest verification and separate write job. Verify CI on unchanged baseline before runtime changes; record run IDs, outcomes and package hashes. No claims of executed tests without evidence. Rollback via reviewed revert of release merge, restore previous package and verify both Render services and existing gameplay.
## Subsequent sprints
S02 ten validated lessons; S03 existing GIF/playbook connections; S04 player records and scoped coach access; S05 25 lessons; S06 50; S07 100; S08 advanced mechanics and field validation. No match-readiness claims from simulator scores.

## S01A automated baseline evidence — 2026-12-08
PASS: Actions run 48110462761 on 7daaa14e7d7341e164c7e02f1fd06c3a42812576; classify, compile-export and publish-v8c-candidate succeeded. Godot import, Training/Playbook smoke tests, web export, package contracts and branch-only publication passed. Artifact 16189267946, SHA256 44bf3c37fec72780e83ef4c9000ee99178738b6547da32067fd86d8a2031621a. verify-published job skipped on this run by design. Browser gameplay, mobile, tactical validity and production acceptance remain unverified. No merge. Proceed to S01B on development branch; rerun gates on final candidate.
