# Assessment-to-exercise integration

Reuses the 21 full-XV development menus, canonical exerciseCatalog, assessment capture, development priorities and existing exercise-eligibility evaluator. No second exercise or eligibility authority is introduced.

A saved priority now reads back a current exerciseIntelligence trace: finding, domain, rationale, alternative, exact current supporting record IDs, versioned canonical exercise references, safety decision and comparable baseline/retest requirements. An exercise reference is educational and is never an individualized prescription. Intentional Movement opens at the selected canonical ID. Catalog default dose is excluded.

Saving exercise options requires every selected record to resolve to the selected development domain. Canonical builtin mapping and pinned candidate ID/version/domain are used; names and unrelated tests cannot justify an option. Investigation questions without exercise options remain available. Historical priorities remain immutable; corrected evidence, mismatched domains and catalog version drift remain visible and block justification.

Readiness is evaluated on each read. Pain and referral take precedence; HOLD is never upgraded. Clinical safety, adult applicability, exercise/variant approval and independent competency are not established by this review workflow. Unknown values stay unknown in the existing eligibility evaluator; this slice cannot return training clearance. Contact supervision, prerequisites, equipment, limitations and coaching suitability remain explicit review requirements. No approval endpoint, assignment, dose or progression is added.

Retests preserve original protocol snapshots, units, setup, context, trial and combine/session provenance. Same protocol/version, units/method, side/role/pressure and trial/recovery conditions require coaching comparison. Improvement is not inferred from a repeat test or a selected exercise.

## Validation and acceptance

52 focused tests cover domain mapping, invalid provenance, mixed/unrelated/superseded evidence, catalog version drift, pain/referral precedence, HOLD, authorization, immutable save/readback, canonical links and UI rendering. CI runs this suite in Rugby HQ acceptance. No browser, production or physical-device acceptance is claimed.

Dependency: PR #1506 is merged at d9d65a8d1c4eec505cf6157d5f8ee91da554cc08; its owner functional acceptance is still unverified. Owner clarified that code review and automated checks precede merge; visual/device acceptance follows production deployment. Its missing repository readiness registration is repaired through the canonical CLI and committed stores; CI now verifies persistence rather than manufacturing a transient card.

Owner checks for #1506 after production deployment:

- Sign in as owner, open Rugby HQ > Admin > Athlete Review and select an athlete.
- Confirm assessment evidence and position competency questions load for that athlete.
- Confirm HOLD or pain/referral remains visible and no stage/training clearance is granted.
- Record acceptance through the authenticated readiness Admin UI.

After this change deploys:

- Open Development Priorities; save a matched assessment/domain/exercise reference with rationale, alternative and retest plan; reload and confirm the trace.
- Attempt an unrelated assessment/domain pairing with an exercise option; confirm rejection.
- Confirm HOLD/REFER is visible on each exercise reference; inspect the linked canonical exercise in Intentional Movement.
- Correct a supporting record; confirm the priority needs review and loses current evidence justification.
- Verify iPhone layout, links and signed-in round-trip navigation.

## Rollback

Affected surfaces: backend development-priority read/save and static development/Intentional Movement pages. No migration or automatic workout assignment. Revert the eventual squash commit in a rollback branch, review/merge, and redeploy backend and static frontend. Saved priority history is append-only and remains compatible. Keep #1506 acceptance and this change's acceptance separate. Master roadmap remains 30/53 until an official milestone is accepted.
