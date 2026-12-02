# R1 — same-athlete review journey

## Objective, scope and reconciliation

Connect assessment capture → authorized athlete evidence review → working development priorities → same-athlete capture. Card: `launch-development-rugby-same-athlete-r1`. Implementing contributor owns technical work; Rashad owns phone acceptance. The user resumed this increment after reporting F1 passed. Background #1530 is a separate visual follow-up, not a prerequisite for these navigation controls.

Existing capture/review/priority APIs, authenticated roster, record/correction stores, source labels, 21 domain options and exercise eligibility are reused. #1525 already verifies real-auth storage coexistence, retry and restart. No replacement backend, scoring, policy, programme activation, membership change, workout conversion or source-wide activation is included. Open #1401 positional intelligence and #1449 workout roadmap are different scopes; retained, not silently superseded. Current R1 UI work has no matching pending implementation in the inspected open-PR inventory.

Real-browser CI also found an existing missing closing script tag in the priorities HTML, which prevented that screen from initializing. This release repairs that shell. Browser CI then confirmed member access was denied but its message was generic: the shared API client exposes HTTP status under response.status, while these pages checked only top-level status. The workspace adapters now read the real client shape, retaining compatibility with direct status wrappers. The observed navigation gap was selection loss on assessment navigation and review initialization, plus first-roster fallback on an invalid priority URL. Linked IDs are selection requests only. Each page validates against its authorized server roster. Invalid, empty or duplicate requested IDs must stop without loading another athlete or the signed-in account. Generic review/priority entry requires an explicit choice; generic assessment entry remains self-report. Selection changes update the local URL, preserving other context and refresh behavior. Authorized-admin recording and self-report remain distinct.

## Technical acceptance

- Capture links carry the selected authorized athlete to review and priorities; member self-service does not expose those links.
- Review honors a roster-validated URL athlete, loads saved evidence and keeps priority/capture destinations scoped to it.
- Priorities preserve the athlete on refresh and return to evidence review/capture. Explicit switches clear prior reasoning and invalidate pending evidence rendering.
- Invalid/unavailable/duplicate selections never fall back. Non-admin access remains denied by the server; selected-athlete capture does not silently show the member's own results.
- Actual auth/sign-in return, self-report/procedure/pain/source, corrections, working-priority readback/idempotency and HOLD/REFER safeguards are preserved. Saving a priority does not authorize training or assign a stage.
- The isolated browser runner uses real disposable admin/athlete accounts, local API/storage and blocks external providers. It covers selection, save/reload/return, corrected evidence, switching, bad URLs, member denial, sign-in return and layout bounds. Existing HTTP regression covers retry/restart and cross-athlete evidence rejection.

## Owner phone checklist after deployment

Use an existing athlete and real evidence you are authorized to review. Do not invent test results or alter clinical/safety restrictions to complete a check.

- [ ] Sign in as the authorized reviewer; open assessments and explicitly select the intended athlete. Confirm name/result/date/procedure.
- [ ] Tap Admin athlete review. Confirm the same athlete and the same saved evidence; inspect stage requirements without assigning a stage.
- [ ] Open development priorities. Confirm the same athlete, source limitations and current readiness restrictions.
- [ ] If an actual working priority is needed, record the supporting evidence, reasoning, alternative explanation and comparable retest. Save and reload; confirm it remains a working priority, without training authorization.
- [ ] Return to capture and review. Confirm the same athlete remains selected after refresh and that switching athletes clears the earlier athlete's evidence/reasoning.
- [ ] Confirm phone readability, taps, navigation and any absent-evidence/error messages. Report the first failed step. This checklist is not authenticated Admin human approval.

## Evidence, rollback and next action

Technical results, actual PR/commit and deployed identities belong in the PR and canonical CLI evidence. Local browser execution may be unavailable in this workspace; do not report it passed unless run successfully. CI must pass its real-browser runner before merge. No physical iPhone or human acceptance is self-approved.

Rollback: reviewed revert of the squash merge and redeploy affected static frontend and backend-served assets. No API/schema change or data migration. Reverting navigation does not delete assessments/priorities saved through unchanged services. Both services' release identities and backend health must be checked after deployment.

After owner R1 acceptance, continue R2 in the master closeout index: select and trace one assessment procedure/source through interpretation and qualified review. All 800 source-use records and the 23 original open requirements retain their existing status unless separately evidenced.
