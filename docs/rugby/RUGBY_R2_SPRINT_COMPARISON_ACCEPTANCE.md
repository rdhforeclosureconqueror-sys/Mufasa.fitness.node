# R2 recorded sprint procedure comparison

Card: `launch-development-rugby-r2-sprint-comparability`. Implements the first bounded runtime contract after the [source audit](master-intelligence-v1/R2_SPRINT_PROTOCOL_SOURCE_AUDIT.md). Contributor owns technical work; Rashad owns phone acceptance. R1's six phone checks remain unconfirmed. AGENTS.md requires sequential dependent releases to await owner verification; prepare and test this PR, retain that release dependency and do not manufacture approval.

## Included journey

An athlete or authorized admin optionally records explicit procedure details for the existing builtin `sprint_10m` version 1: actual timing method, start/trigger setup, equipment, surface, footwear, warm-up, recovery, trial rule, conditions and readiness context. Existing generic capture remains usable with those fields omitted. Candidate-registered protocols, other tests, automatic normalization/conversion, reference norms and training dose are outside this slice.

The server validates a strict context object and constructs a snapshot and content-derived method identity from the local capture definition. It does not accept client hashes, approved flags or source authority. Snapshot status remains declared/unverified, criteria approval false and independent verification false. A local source reference identifies the capture definition, not a validated research procedure. Trial numbers identify individual results; no best/average calculation is added. Existing request-ID fingerprints include a supplied method snapshot; omitting context preserves the earlier fingerprint/storage shape. Corrections remain append-only.

An authorized admin in the existing priorities page can choose two current records for that same athlete and request a read-only comparison. The route rechecks role, selected athlete, current evidence and correction status. GET requests make no athlete writes and return private/no-store responses. Cross-athlete or superseded IDs cannot stand in for the selected athlete's evidence.

Matching recorded definitions and conditions yield `requires_review`, never automatic `comparable`. Missing/unsupported legacy metadata also requires review and is shown as unknown. Known method, condition, trial, unsupported revision/metric, same-record or chronological mismatches yield `not_comparable`. This first comparison flow requires results on different dates; it does not compare same-session trials or aggregate them. Exact recorded text matching is deliberately conservative and does not establish scientific equivalence.

The page displays both raw values and recorded procedure fields. It does not calculate an improvement, infer a causal limitation or grant scientific validity, clearance, competency, programme assignment or training. Pain and unknown readiness remain review context; the existing HOLD/REFER/readiness services are unchanged. The authorized review model and 800-source utilization registry are unchanged.

## Technical acceptance and verification

- Strict metadata validation, server identity, unsupported protocols/versions, changed definition content and no client approval flags.
- Matching and mismatched method/conditions/trial/date, unknown legacy data, altered snapshots and JSON property order.
- Real registration/admin authentication, member/anonymous denial, cross-athlete/superseded rejection, idempotent retry/conflict and disk-backed restart.
- Read-only comparison leaves the stored athlete object unchanged; historical snapshots remain immutable.
- Browser: save explicit method on two dates, refresh, select those exact records in priorities, show review-required/no-improvement language, and clear comparison on athlete switch. Existing nine R1 scenarios and desktop/mobile bounds remain.
- Reuse capture, journal coexistence and Fitness F1 regressions. No production test records or device/human passes are self-created.

Automated results and PR/commit evidence are recorded through the readiness CLI and PR. New real-browser scenarios must pass in CI before release. Local browser availability must be reported honestly.

## Phone acceptance after this PR is released

On December 3, 2026, Rashad reported that all phone checks in the #1539 saved-priority handoff and the separate #1533 comparison handoff passed. This is attributed owner feedback for those handoffs. Formal readiness verification and qualified method review remain pending. The list below defines the original release checklist. The owner's report applies to the comparison handoff given in chat.

Use real results you are authorized to manage, with actual procedure details. Do not invent times or reinterpret existing results to fill the fields.

- [ ] On a real appropriate 10 m capture, check the optional procedure section. Verify omitted/unknown details can remain unrecorded by leaving it off.
- [ ] If recording known details, save and refresh; inspect the stored result's declared/unverified method. Correcting an old result must not overwrite its history.
- [ ] Open priorities for the same athlete, choose baseline and later current records on different dates, and review both procedure descriptions.
- [ ] Matching declarations still say coach review is required. Missing legacy metadata stays unknown; mismatched methods/conditions say not comparable.
- [ ] Switch athletes or correct evidence; confirm the previous comparison clears or rejects superseded selections. Verify phone readability and taps.
- [ ] Confirm no improvement, training assignment or readiness approval has been generated by the comparison.

## Review, rollback and next action

Separate AI-assisted actual-diff review must cover data ownership, fingerprint compatibility, strict schema/identity, auth/current-record readback, safety separation, DOM text rendering, stale-response invalidation, form reset and browser/runtime tests. This review is not independent human or qualified protocol approval.

Rollback: reviewed squash revert and deploy affected frontend/backend services; no schema migration. Existing data files keep extra method snapshots, which old readers ignore. Historical request IDs that included the newer metadata can conflict if retried against old code without it; verify history first and do not overwrite or silently resubmit. New comparison endpoint and UI become unavailable after rollback. Existing generic capture, R1 review and F1 journal remain.

Next: establish qualified method/source validation and a persisted, explicitly authorized comparability review before any state can mean verified/comparable. No automatic promotion is introduced here. Preserve R1 and this increment's owner acceptance and all original source/roadmap limitations.
