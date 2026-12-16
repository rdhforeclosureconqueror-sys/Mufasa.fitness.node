# FM-01B — branded participant distribution and suspension preservation

December 16, 2026. Existing PR #1663, branch `feat/pu10b-native-share`.
Implementer and technical reviewer: AI assistant. Product/device acceptance: Rashad.
Readiness: Launch / `launch-development-pushup-video-competition`, started and selected CURRENT through the CLI in this checkout (not a claim about production OPS).

## Scope and behavior

Resume the existing native-sharing PR. Participant sharing and download use only the validated branded export. Original evidence remains available to review, branding input and the unchanged administrator submission endpoint. Unsupported native file sharing directs participants to branded download. Missing branding prompts creation/retry; cancellation, failure, changed inputs, retake, new recording and reset cannot expose stale branded output.

Background suspension passes an explicit temporary cleanup reason through the phone flow. It disposes the live camera/tracking and cancels unfinished recording, while retaining completed review, submission fields, submission identity/retry payload, branding input and validated export. The paused panel remains accessible with the camera off. Preservation does not depend on native-share promise timing. Return to gym, reset, close/session termination and a new attempt retain destructive cleanup.

No leaderboard, scoring, branded email, database migration, infrastructure or unrelated gameplay changes. Existing branding renderer, 60-second recorder and human administrator verification are reused.

## Verification and review

- Implementation review: traced visibilitychange → phone suspension → flow → camera cleanup; separated temporary cleanup from reset. Fixed original native/share download fallbacks, stale share visibility on start-time changes, and reset of submission fields even when no review blob remains.
- Separate criteria-based AI-assisted technical review: inspected the actual diff for distribution source, export validation ownership, cancellation and late-result guards, native-promise ordering, camera disposal, visible preserved panel, retry identity, cleanup and administrator boundaries. No unresolved technical finding in this review; this is not independent human approval.
- Local Push-up Competition workflow suite: **144 tests PASS**, including behavioral distribution/lifecycle regressions; no skipped tests.
- Additional Phone Voice, Pre-READY and Community unit regressions: **77 tests PASS**; no skipped tests.
- Changed JavaScript syntax checks and `git diff --check`: PASS.
- Local mobile Chromium acceptance: NOT RUN successfully. Browser executable absent; installed system launcher has no binary and Playwright browser download returned HTTP 403. GitHub Community mobile workflow remains a required merge check; do not describe this local environment failure as a product test failure or a pass.
- Native device sharing, actual branded encode/download playback, administrator receipt and owner UX acceptance: NOT VERIFIED by this increment. Earlier owner results are historical only.
- Readiness evidence is generated with the supported CLI. Generated `data/ops` is excluded from commits. No human criterion is approved through the machine CLI.

## Release and rollback

Before merge, recheck current PR head, main and applicable final-head workflows; honor branch protection. Premerge baseline at takeover: `29f3b274195248a8d207289ff64c1e196063d77c`. Record the actual premerge baseline and resulting squash SHA in the PR release record. Verify production version and the exact changed served assets after merge. Merge/deployment does not close owner acceptance.

Affected service: existing web/arena JavaScript and page asset cache versions. No persisted submission/storage change. For a regression, create a rollback branch from current main, `git revert <squash SHA>`, review/merge and redeploy; for a merge commit use `git revert -m 1 <merge SHA>`. Never force-push main. Preserve participant submissions and administrator evidence.

## Owner production acceptance

Every item is NOT VERIFIED for this corrective release until the owner tests it. Record PASS/FAIL with device and observed failure where applicable; only the authorized owner/admin can approve human criteria.

- [ ] Sign into Milele Fit.
- [ ] Enter Rugby Digital Headquarters.
- [ ] Enter the Push-Up Arena.
- [ ] Existing avatar loads.
- [ ] Navigate to the push-up mat.
- [ ] Enable camera.
- [ ] Skeletal tracking displays.
- [ ] Manually start the challenge.
- [ ] Instructions and countdown operate correctly.
- [ ] Recording completes after 60 seconds.
- [ ] Replay the recording.
- [ ] Retake when necessary.
- [ ] Confirm recording and enter repetitions.
- [ ] Submit original evidence.
- [ ] Administrator receives original video.
- [ ] Generate branded video.
- [ ] Branding and timer are correct.
- [ ] Branded preview plays correctly.
- [ ] Download branded video.
- [ ] Downloaded video plays correctly.
- [ ] Share branded video on a supported device.
- [ ] Return from sharing without losing the attempt (also cancel sharing).
- [ ] Original video is not offered for participant sharing or download.
- [ ] Failed/cancelled branding does not falsely report success.
- [ ] Reset and begin another attempt.
- [ ] Return to RDH and navigate back to the arena.

Next: final-head CI and technical release verification, then Rashad's production device acceptance (FM-01D). Release closure FM-01E requires that human result.
