# Rugby R2 — saved working-priority source context

December 3, 2026. Card: `launch-development-rugby-r2-priority-source-context`. Implements one bounded step in the existing R2 package: preserve the source context available when a working finding is saved, then distinguish that historical snapshot from the current mapping.

## Reconciliation and scope

Rashad reports all five #1537 source-context phone checks passed and requests they be marked complete; the editable report records that attributed owner acceptance. The machine CLI records his report, without setting formal human verification. F1, R1 and Admin Home acceptance remain preserved. R2 sprint comparison #1533 has a separate owner-reported phone pass; this increment reuses accepted assessment capture/source display and existing working-priority storage, without changing comparison behavior or asserting it passed. Open #1401 position intelligence and #1504 restoration remain separate; no overlapping source-priority PR was found in the current inventory.

Existing: authorized priority save/readback, evidence snapshots, reasoning, alternative explanation, retest plan and exercise references. Gap: a saved priority did not preserve the recovered-source context visible during assessment review. New: server-generated `sourceContextSnapshot` on new saves, plus read-only `sourceContextReview` on retrieval and collapsed details in saved working priorities. No client-supplied source snapshot or approval is accepted. Legacy priorities are not backfilled; source absence is explicit. Reusing an idempotency key returns the same original record and snapshot.

## Review states

| State | Meaning |
| --- | --- |
| `context_unchanged` | Stored definition/source content identities match the current contextual mapping; no qualified verification is implied |
| `not_recorded` | Older priority lacks a saved source snapshot; historical evidence and state are preserved |
| `evidence_changed` | Referenced assessment is corrected or unavailable; preserve old snapshot and flag re-review |
| `context_unavailable` | Complete mapped context is missing, unmapped or unsupported; do not invent references |
| `source_changed` | Saved context content differs from current source/definition content; preserve history and flag re-review |

Repository URL/commit/revision-pinning flags are excluded from freshness comparison so an unrelated deployment does not invalidate identical content. Artifact and record SHA identities remain compared. An unrelated edit to a shared source artifact can conservatively trigger re-review; no automatic acceptance of changed source wording occurs. New source-unavailable questions remain savable with explicit limitations. Legacy priorities retain their existing working-priority state with a separate `not_recorded` warning, rather than silently adding contemporary provenance.

This is contextual traceability, not qualified method/source approval, independent verification, improvement, field transfer, competency, clearance, training dose, assignment or progression. HOLD/REFER and all false authorization flags remain. All800 utilization rows and the original30/53 roadmap (23 open) are unchanged. A contextual source snapshot does not close a composite R2 requirement.

## Acceptance and ownership

Technical implementation/review: implementing contributor. Phone acceptance: Rashad after deployment. Qualified source/procedure interpretation remains separately unverified.

Use genuine existing evidence and your own findings; do not fabricate results to clear readiness.

- Open Admin Home → development priorities, select the intended athlete and existing current 10 m assessment.
- Save a working question with finding, reasoning, alternative explanation and retest plan. Exercise selection is optional; no dose is assigned.
- In Saved working priorities, expand “Saved assessment source context.” Confirm four related references including qualified `archive:M1-05`, with no approval claim.
- Refresh and reopen: the finding and source context remain. Open a saved source link and return.
- Clear/switch athlete: old priority/source context disappears. Return to the intended athlete: only their history appears. Existing older priorities may correctly say `not recorded`.
- Confirm HOLD/REFER and stage/training remain unchanged. Correction invalidation is covered with disposable fixtures; do not alter a real result solely for this test.

Rollback: reviewed revert of the eventual squash merge and redeploy both Render services (frontend `srv-d4qicd7diees739b6n7g`, backend `srv-d4qdha49c44c73bb7vbg`). No database migration. Added optional metadata on new priority records remains stored; the old runtime ignores it. Preserve athlete records and idempotency history; do not delete stored snapshots. Production probes are read-only, without creating member data.

Next: use the [10 m review packet](RUGBY_R2_10M_PROCEDURE_REVIEW.md) to advance qualified procedure review and recorded baseline/retest review. This release does not publish a validated method or activate R3/R4 programmes.

## Release evidence

PR #1539 merged at `3dfd4493f1b0990dc1248f9e908dc094807e309f`, final implementation head `5d372e17a87e4d2025c4fb1a463516d6793905cc`.48 local regression tests passed, zero failures/skips. All six final-head CI workflows passed: baseline47143146429 (job144383836608), HQ47143146167, recovery47143146368, coexistence47143146121, PostgreSQL47143146096 and policy dashboard47143146113. The existing baseline browser script and14 same-athlete/source-context browser scenarios passed with firstFailure=null. Isolated Maps-placeholder static build/readiness validation passed.

Initial-head browser CI detected session restoration being confused with a later account change. The fix establishes the first canonical session before enabling invalidation; the focused restore test and real browser round trip passed. The automated review finding was answered with the correction and test evidence and its thread resolved. Reviews are AI-assisted technical review, not independent human/source approval.

Production verified December3: frontend version JSON and backend identity both returned merge3dfd449 with HTTP200; live development-review JS matched repository bytes; health200/ok=true; unsigned priority GET401. Both Render deployments reported live. Brief backend502 during rollout cleared before acceptance handoff. No authenticated production records were created/read/written. On December 3, 2026, Rashad reported that all phone checks in the #1539 saved-priority handoff and the separate #1533 comparison handoff passed. This is attributed owner feedback for those handoffs. Formal readiness verification and qualified method review remain pending. The earlier #1537 owner report is retained.
