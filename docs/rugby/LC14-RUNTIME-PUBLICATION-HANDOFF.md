# LC-14C — Rugby HQ runtime publication handoff

## Mission
Preserve the existing premium Free Play card and expose Auto Play / Player Control above Execute Play. Athlete plans combination, countdown completes, manually controls carrier, AI support runs assigned lines, control transfers only on successful catch. Do not create another arena or controller.

## Verified state
- PR #1626 merged manual controller; PR #1633 merged selector at 8c0a37b499c97a59fac52098664328de1827edf4.
- Candidate source 402b958c518e1e549a7010c9e171757026f62b6f.
- Godot Web Build #407 run 48939298314 and acceptance #853 run 48939298307 passed.
- Candidate artifact 16602370055, rugby-hq-web-candidate, 40012837 bytes, SHA256 2f8b4280e7f85487ab08b583b6396b0616eb75be9c89d752f56e176f31b4e23f, expires 2026-12-19T06:03:19Z.
- Build publication jobs verify-published and publish-v8c-candidate skipped.
- Render backend service srv-d4qdha49c44c73bb7vbg deploy dep-dcee8q5g1s2s738mnu2g live at merge commit.
- Owner mobile screenshots show no selector between Choose original play and Execute Play. Production acceptance FAIL. Source merge did not include compiled runtime.
- Main manifest public/game/rugby-hq/build-manifest.json currently lists index.pck SHA256 1e421b248b1362187af02fbbb4f1bebf9406fc12df335c4610989c4fc83c08b2, 42768296 bytes. Compare candidate and served hashes; do not assume cache is sole cause.

## Manual control flag — verified on main
godot/rugby-hq-web/playbook/playbook_arena.gd:
- live_control_enabled := false (intentional Auto Play default; PR #1626 previously set true).
- premium_control_mode OptionButton items Control: Auto Play and Control: Player Control.
- item_selected connects _select_free_play_control_mode; callback sets live_control_enabled = index == 1, guarded by idle and not guided.
- _refresh_premium_card hides selector in guided mode and synchronizes selection.
- replay snapshot stores manual_control; restore reads it.
- execution, pass, input branches check live_control_enabled and not guided_mode.
Do not globally force true. Verify actual published selector and signal, joystick, PASS, and catch-only transfer. Tests in godot/rugby-hq-web/tests/guided_iq_smoke.gd.

## Next actions
1. Locate exact Rugby HQ workflow filename via Actions UI/API or repository checkout; inspect publication conditions and existing V8C staging conventions. Previous guessed filenames returned 404. PR #1632 stages Push-Up Arena, NOT Rugby HQ.
2. Retrieve pinned artifact from https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/actions/runs/48939298314/artifacts/16602370055; validate digest, manifest, source provenance. If main has changed relevant source, build fresh candidate from reconciled head.
3. Use existing authorized publication pipeline or reviewed staging PR to publish complete matching export and manifest to public/game/rugby-hq/. Do not overwrite unrelated games or branded loading assets; preserve approved loading presentation and regenerate manifest if modified. Verify all package hashes and package contracts.
4. Review, resolve conflicts, run mandatory checks, merge, verify Render backend deployment and actual HTTP-served manifest/PCK/WASM/HTML hashes; check versioned URLs and caching. A successful Render build alone is not acceptance.
5. Mobile and desktop acceptance: selector visible above Execute Play; Auto Play default and scripted behavior; select Player Control, countdown, joystick movement, manual legal passes, receiver ownership on catch, double switch and support reload, reset/replay, return navigation; Guided IQ remains scripted; standalone Training unaffected. Mark physical device checks NOT VERIFIED until tested.
6. Report exact PR, commit, workflow, artifact, deploy and PASS/FAIL evidence. No scope creep.

## References
https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1626
https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1633
https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/actions/runs/48939298314
https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/actions/runs/48939298307
