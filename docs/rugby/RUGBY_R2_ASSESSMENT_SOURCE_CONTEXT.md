# R2 assessment definition and source context

December 3, 2026. Card: `launch-development-rugby-r2-assessment-source-trace` (launch board). Technical work: implementing contributor. Product/phone acceptance: Rashad.

## User outcome and dependency

Admin Home → Athlete evidence review → select the intended athlete → inspect a current saved 10 m result → expand its definition/source context. The coach can distinguish the local capture definition, a local candidate and proposed registry, and four related recovered references. This is an independent, read-only addition to the accepted R1 review journey. It does not change or depend on the R2 sprint comparison workflow; that increment's separate phone acceptance remains pending unless explicitly reported. It does not establish qualified method validation or a persisted comparable/reviewed result.

Rashad reported Admin Home good on December 3; that attributed owner report is recorded without changing formal humanVerified state. Earlier R1 and Fitness F1 acceptance are retained.

## Existing / pending / next

- Existing: source registry, qualified archive/thread variants, candidate definitions, proposed protocol registry, capture snapshots, correction history and authorized read-only athlete review.
- Reused: those sources and the existing review endpoint/screen; no replacement registry, catalogue, auth model or task database.
- Pending: qualified method/source review and explicitly authorized persisted comparison review. The existing comparison remains declared/review-required. No source is approved by adding a link.
- Separate open PRs: #1401 is educational position-intelligence content, not this source binding; #1504 is restoration evidence. Neither is merged, closed or duplicated here. Older protected tactical proposals remain outside this increment and do not replace current original Milele content.
- Next: accept the source-context view on the phone; continue R2 qualified procedure/source closure and persisted review under the original integration plan and applicable acceptance dependencies.

## Source and consumer contract

`assessmentSourceTrace` resolves ACR-059, ACR-716 and ACR-737 through the existing index and verifies their exact zero-based source records. It resolves `archive:M1-05` through the qualified registry and its archive record; it never collapses this into `thread:M1-05` or a bare legacy key. Reviewed context-map record content hashes detect changed semantics even if the identifier stays unchanged. Those hashes establish exact technical identity, not scientific approval.

The mapping accepts an exact current built-in `sprint_10m` capture-definition snapshot, or the exact registered `acceleration_10m` candidate snapshot/version/metric and capture-only flags. An unfamiliar definition/revision is displayed as unmatched; unrelated/custom names and legacy records are not silently mapped. The helper obtains the existing built-in definition through a clone-returning accessor rather than duplicating its contents.

Candidate, proposed registry and recovered-source metadata are shared once per review response, with evidence-bound entries for current records. A synthetic 100-record fixture measured roughly34KB shared versus399KB repeated source context before topic-label additions; this demonstrates payload duplication avoidance, not measured production latency. Links use the deployed repository revision when available and otherwise explicitly say revision unavailable. Artifact and canonical record SHA-256 identities remain inspectable under collapsed technical details. No full recovered-rule bodies, coaching instructions, private notes or assessor IDs are copied into the added context.

The existing authenticated admin/super_admin athlete-review endpoint returns this optional metadata with private/no-store responses. Superseded records are excluded by the canonical current-record projection. The UI binds to the returned current evidence IDs, uses text rendering and restricted repository links, and clears source context on athlete/auth changes. Token and auth-generation checks reject late results, including same-token role invalidation. Source resolution failures are contained: the saved assessment remains readable and the context explains unavailability. Old/new frontend/backend combinations tolerate the optional field.

No athlete records, request-ID fingerprints, scoring/competency/readiness decisions, programme assignments, comparison states or source-use ledger rows are changed. All approval/independent-verification/scoring/training/promotion flags in this view remain false. Four contextual links are not four verified applied rules. The original53-row checklist (23 open) and800 source-use rows retain their existing status.

## Verification

Targeted tests cover exact pointers and hashes, qualified namespace, duplicate/missing/unsafe pointers, changed source meaning, absent files, known versus unsupported definitions, candidate tampering, content/cache immutability, shared payload bounds, real admin/member/anonymous authorization, correction/current-record binding, no writes, DOM/link safety, read-aloud and stale athlete/account responses. Existing capture/retry, sprint comparison, review, priorities, journal coexistence and Fitness F1 regressions are retained. Real browser CI extends the eleven existing R1/R2 scenarios with source-context inspection/athlete switching and correction/reload source binding. Physical phone/visual acceptance is owner-required, not a machine pass.

## Owner phone checks after deployment

- [ ] Admin Home → Athlete evidence review; select an existing current 10 m result that you are authorized to review.
- [ ] Expand its source context. Confirm the correct date/test/trial, local-capture or registered-candidate identity, unverified registry version and related-context notice.
- [ ] Confirm all four qualified references and their repository links are readable. Expand technical identities if wanted; links should use a deployed revision or explicitly say it is unavailable.
- [ ] Switch athletes and reload. Confirm source context follows their current results without carrying the previous athlete's record.
- [ ] Confirm saved results and existing HOLD/REFER are unchanged, and source context has not assigned training or claimed scoring/method approval. Do not invent or alter real results just to test a failure case.

## Review and rollback

A separate AI-assisted actual-diff review checks source identity/content pins, namespace fidelity, missing/changed-source behavior, current-record/account isolation, unchanged authority flags, payload sharing, optional API compatibility and text/link rendering. Findings and checks go in the PR; this is not independent human/course/clinical approval.

Rollback: reviewed squash revert in a new PR and redeploy frontend/backend. No schema/data migration or production writes. Removing the optional metadata or UI leaves existing capture/review results and the separately released comparison usable. Owner acceptance follows deployed-version verification; do not clear human gates through the machine CLI.

## Verified release handoff

PR #1537 merged at b22def11bcea34fef65aac2ab1379960424af979. All7 applicable CI workflows passed on 23e531e980f30396c71c379d74c551c88d7e1758; real Chromium passed13 R1/R2/source scenarios, original baseline and Admin Home browser regressions. Local84 tests and static build/readiness/diff passed. Frontend/backend identities and backend health200 were verified on the release; live review JS matched committed bytes and the HTML includes the source section. No production athlete records were written or inspected through an authenticated session.

Owner phone acceptance is pending for this source-context view. A UI pass does not approve a research method or source meaning, and it does not substitute for the separate R2 comparison checks. Source-use800 rows and original23 open criteria remain unchanged. Next: owner verifies this view; qualified procedure/source closure and persisted comparison review retain their applicable dependencies.

December 3 owner update: Rashad reports all five source-context phone checks passed, supplied source-link screenshots and requested completion in the editable report. Recorded as owner-reported acceptance, without machine changes to formal human verification or method/source approval. The next bounded continuation is [saved working-priority source context](RUGBY_R2_PRIORITY_SOURCE_CONTEXT.md).
