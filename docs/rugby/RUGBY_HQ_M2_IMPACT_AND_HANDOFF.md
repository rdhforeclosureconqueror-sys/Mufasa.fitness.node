# Rugby HQ: current-main impact and M2 handoff

Date: 2026-12-01. Compared M1 release `bb1b748ce008af5b9129b1f4d4a38b4ee0826c91` with main `bb5c29fc026284d6b241a949a82776e4ad5c26a5` (30 commits). This is a code/contract audit, not owner UX or physical-device acceptance.

## Objective remains unchanged

Entry -> canonical sign-in -> structured baseline -> authorized evidence review -> evidence-backed working priority -> suitable coach-reviewed options -> later authorized programme and comparable retest. Marketing must point people toward a reachable, verified action and eventually measure attributable activation without turning synthetic tests into market evidence.

M1 entry/save/reload is already implemented. This update verifies what existing M2 services do and how the new journal affects them. It changes tests, CI and planning only. It adds no user-facing runtime behavior and requires no data migration.

## What changed since our release

| Change | Actual impact on Rugby HQ | Decision for this work |
| --- | --- | --- |
| Independent workout identification, review and ledger save (#1514-1516) | Player navigation now includes `/independent-workouts.html?from=rugby`; same canonical user store, separate `workoutTracking` records | Preserve Rugby entry and its stores; prove writes coexist rather than create another ledger |
| Text, photo and PDF interpretation (#1518-1520) | Drafting capability for workout entry; a reviewed workout is not a timed assessment or independently verified result | No import-to-assessment mapping or automatic coaching claims |
| Journal insights, personal reuse, voice drafts and nutrition context (#1521-1522) | Useful athlete-owned descriptive context; not yet wired into Rugby evidence review | Possible later context with explicit permissions/provenance; not a replacement for this milestone |
| Reviewed components, muscle references and nutrition evidence (#1523-1524) | Catalog/estimate-based information, not measured activation or clearance | Preserve limitations; do not advertise measured muscle response, form quality or progression |
| Owner narrowed independent-workout scope | `config/independent-workout-scope.json` has 14 capabilities and excludes camera movement recognition | Do not add camera work to Rugby M2 or reopen that other mission |
| Shared `server.js` and `userDataService.js` changed | New journal routes, a narrowly scoped file parser and workout summaries; potential shared-store/entitlement regression surface | Add a real HTTP cross-system regression using the full world-bridge application |

The comparison shows no changes to M1 login, campaign navigation, structured assessment UI/script or baseline HTTP/browser runners. `public/rugby-player.html` gained the journal link; its baseline action and auth guard remain intact. This audit is limited to the compared changes and relevant flows; it is not a complete repository security audit.

## Important access distinction

Rugby structured assessment access remains authenticated/verified and does not require journal membership. Independent workout APIs require the existing accepted trial or membership. The new link does not make the journal free or grant an entitlement. Marketing must not describe the entire linked stack as free. The journal already returns to Rugby HQ through an allowlisted destination.

## What the new integration contract proves

`test/rugby-review-journal-http.test.js` runs the real application, real registration/admin authentication and real API routes against disposable storage. It blocks external provider traffic and uses no production accounts.

1. An ordinary free athlete can save and reload a structured baseline while the unentitled workout journal returns 402.
2. A verified authorized admin can find that athlete, read the same structured record and save a working development priority pinned to it.
3. Athlete access to admin review/priority routes is denied; another athlete's baseline cannot support the selected athlete's priority.
4. Saving/retrying a priority preserves one record. The record does not authorize training, assign a stage, or independently verify the assessment.
5. After explicit local-fixture trial acceptance, saving/retrying a journal workout preserves all `rugby*` records and leaves readiness HOLD in place. A workout ID is rejected as assessment evidence.
6. Correcting the baseline makes the earlier priority `needs_re_review`, retaining the original pinned value; another priority cannot reference the superseded record.
7. Restarting the server against the same disposable storage preserves the corrected baseline, priority and separate workout history.

These outcomes establish technical integration, not a completed coach user experience, measured improvement, real market demand or a successful production coaching session.

## Next missing boundary: same-athlete coach navigation

The backend read/review/save capability already exists. Do not rebuild it.

- `public/rugby-assessments.js` can load a selected athlete from an authorized roster using `athleteId`, but the generic review navigation does not pass the current selection.
- `public/rugby-athlete-review.js` loads its authorized roster but does not select the `athleteId` requested in its URL. It requires manual athlete/stage selection.
- Its priority link already retains the athlete after review. `public/rugby-development-review.js` already accepts a requested athlete only when it exists in the server-returned roster.

Proposed next runtime slice: an authorized reviewer can move from the captured assessment to that same athlete's evidence review, then to working priorities and back. Use existing pages/services/stores; keep athlete self-service separate from admin tools.

Acceptance requirements for that slice:

- Keep the selected athlete through capture -> review -> priority -> capture, using IDs from the authenticated server roster.
- Treat URL context as a selection request, never authority. Invalid/unavailable athlete IDs must not silently select a different person or disclose a private record.
- Explain absent evidence and access denial without losing the original destination through sign-in.
- Preserve source, procedure, self-reported status, pain/unknown readiness, correction history and HOLD/REFER decisions.
- Save priority with explicit rationale, alternatives and retest plan; verify reload and idempotent retry.
- A saved working priority is not an assigned programme, confirmed competency or medical clearance.
- Run a browser scenario with real disposable athlete/admin accounts and perform owner iPhone acceptance after deployment.

## Scope and release sequencing

This tests/docs update is independent of the M1 visual outcome and may be reviewed/merged without deploying a dependent user-facing flow. Repository `AGENTS.md` requires: "Merge changes sequentially, awaiting owner verification before dependent changes." No owner visual/device acceptance of M1 was found in the reviewed repository evidence; this audit cannot determine private operational acceptance state. Do not manufacture acceptance or treat continued development authorization as proof that a phone test passed.

Prepare the next runtime slice when appropriate, but release it only after the required M1 owner acceptance is established. All automatic programme assignment, medical/clearance changes, workout-to-assessment conversion, nutrition prescriptions, paid-access changes, outreach, spending and camera recognition are outside this slice.

## Verification and rollback

Current-main verification is recorded in the PR and canonical readiness evidence, with first-failure results kept explicit. Existing M1 and journal contracts are rerun to check the shared-store changes. CI includes the cross-system regression and dependent service changes.

Rollback for this update: revert its squash SHA through a reviewed PR. Only tests, CI, readiness definitions/evidence and documentation are affected; no runtime or schema rollback is needed. Future same-athlete navigation changes need their own scoped readiness card, technical review, rollback and post-deployment owner test.
