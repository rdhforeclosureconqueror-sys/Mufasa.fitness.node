# R2 first slice — 10 m sprint source and protocol audit

Audit: December 2, 2026, main `3302b2cf0ce6ef985bb4c06887ea9b6a8132d7b4`. Card: `launch-development-rugby-r2-sprint-source-audit`. Technical owner: implementing contributor. Product and phone acceptance: Rashad; qualified procedure/source review remains a separate responsibility, not machine approval.

## Outcome and boundary

R1 (#1531) connected the selected athlete across capture, review and working priorities; four final workflows and nine R1 browser scenarios passed before its verified deployment. The current editable checklist still has six R1 phone checks unchecked. F1 owner acceptance remains recorded. This independent R2 documentation/source audit can proceed while those checks remain open; it does not certify R1 or release a dependent runtime change.

The first R2 use case is `sprint_10m` → `acceleration_10m` → the acceleration working-priority menu. Existing capture, roster authorization, correction history, exercise catalog and eligibility services are reused. No application code, scoring, procedure registry, source-use status or production athlete records change in this slice. R2 as a whole remains unfinished.

## Recovered-source trace

The paths and indices below were resolved from the current [source registry](../../../data/rugby/master-intelligence-v1/registry-index.json), and each exact record's `rule_id` was checked. They are related source material, not a claim that those identifiers are installed runtime policies.

| Identifier | Exact repository source | Zero-based index | Relevance and limitation |
| --- | --- | --- | --- |
| ACR-059 | `data/rugby/master-intelligence-v1/sources/acr/recovered-batches/acr-048-077.json` | 11 | Short sprint split information; recovered thread wording, not independently course-verified procedure |
| ACR-716 | `data/rugby/master-intelligence-v1/sources/acr/acr-recoverable-153-780.json` | 549 | Separates acceleration and maximal-speed assessment; reconstructed retained context, not an approved local test method |
| ACR-737 | Same `acr-recoverable-153-780.json` | 570 | Measurement-method/quality context; does not approve a particular device or local timing setup |
| `archive:M1-05` | `data/rugby/master-intelligence-v1/master-qualified-registry.json` → record key | Qualified key | Archive meaning concerns acceleration/maximal-speed and split context. `thread:M1-05` has a different meaning. Do not merge the two meanings under the bare legacy ID |

All 800 utilization rows remain `runtime=unverified`; no row is upgraded here. The original 53-item roadmap and its 23 unchecked criteria are unchanged. Related wording does not establish an exact source-to-consumer implementation link.

## One primary research reference inspected

The candidate's `rugby_union_field_tests` source resolves to Green, Blake and Caulfield, *A valid field test protocol of linear speed and agility in rugby union*, 2011, [PMID 21116198](https://pubmed.ncbi.nlm.nih.gov/21116198/), DOI `10.1519/JSC.0b013e3181d8598b`. The PubMed abstract describes academy/club groups of 17/11 and tests including 10-/30-m linear speed and agility. It supports the relevance of distinct field-test constructs in that study.

Only the abstract was inspected. The complete method, timing equipment/trigger, start offset, gate height, warm-up, trial/recovery/summary rules and applicability to this athlete population were not verified. **Audit inference:** this citation does not establish equivalence between the local generic capture and the study procedure, or supply a universal benchmark, individual improvement threshold or training dose. No numerical rule is imported from it.

## Actual runtime and policy boundaries

| Layer | Existing implementation | What it establishes / gap |
| --- | --- | --- |
| Legacy result | `src/rugby/assessmentValidation.js`; `rugbyAssessments` | A separate older result model. A matching type name is not evidence of protocol equivalence with structured capture |
| Built-in structured capture | `src/rugby/assessmentCapture.js` → built-in `sprint_10m`, version 1, seconds | Generic instruction to document procedure; saves immutable protocol snapshot, notes, date/trial, assessor/source, pain and corrections. Version 1 is a local capture-definition revision, not independently approved method evidence |
| Proposed registry | `data/rugby/master-intelligence-v1/policies/assessment-protocol-registry.json` → `sprint_10m` | `protocolVersion=null`, `registryRevision=1`, `legacy_unverified`, setup/validity null, safety pending, scoring false. Its legacy source SHA is historical; this file is not installed as a live authoritative protocol registry |
| Candidate definition | `data/rugby/full-xv-assessments/assessment-candidates.v1.json` → `acceleration_10m` | Local coaching proposal with `liveBuiltinId=sprint_10m`, version 1, requirements and cited source. Not official standards or approved scoring |
| Candidate registration | `src/rugby/fullXvCapture.js` → `binding` | Pins candidate snapshot/version and local procedure-review note; explicitly `captureOnly=true`, `criteriaApproved=false`. Registering notes does not perform independent validation |
| Consumer installation | `world-bridge-server.js` → assessment capture, athlete review and development-priority route installation | These specific routes are installed. Does not activate the proposed protocol registry or all recovered rules |
| Athlete review | `src/rugby/athleteReviewService.js` | Reads current structured records with provenance/corrections and readiness; not medical clearance or stage assignment |
| Domain classification | `src/rugby/assessmentExerciseIntelligence.js` → `evidenceDomain` | Candidate path checks candidate ID/version/domain. Built-in path matches `liveBuiltinId`; it does not validate an approved method or builtin revision. Domain match means taxonomy, not procedure validity |
| Working priority | `src/rugby/developmentPriorityService.js`; `development-links.v1.json` → `acceleration` | Pins evidence and menu snapshots, canonical exercise references, rationale/alternative/retest. Domain support does not authorize exercise dose or progression |
| Retest explanation | `buildAssessmentExerciseIntelligence` → `retest` | Preserves baseline procedure details; returns `comparability=requires_review`, `improvementEstablished=false`, with method/setup/version requirements. No automatic comparison series is established |
| Future trusted evaluator | `src/rugby/beastModeTrustedEvidence.js` | Pure component groups baseline/retest by type/source and counts them; it does not establish procedure comparability. No production caller was found under `src` or startup. Preserve this as an R2/R4 prerequisite, not a claim of a live bypass |

The builtin's free-text procedure notes can distinguish hand timing from gates descriptively, but the schema does not enforce equipment, start stance/offset, trigger, surface, footwear, warm-up, recovery and trial-selection fields as a reproducible structured comparison identity. Candidate context records some conditions, position, role, pressure and readiness; that is not a complete approved timing protocol either.

## Reproducible technical observations

Read-only probes of actual exported modules on the audited commit showed:

- The catalog returns `sprint_10m` version 1 with generic setup and no independent approval metadata.
- `fullXvCapture.binding('acceleration_10m', ...)` returns candidate version 1, capture-only true and criteria-approved false.
- A built-in record classifies as acceleration. A synthetic record with that ID and version 999 also classifies as acceleration; this demonstrates classification is not a version-approval check. It is not a production record and does not establish a live authorization bypass.
- A fixture with domain support still returns retest comparability requiring review, improvement false, HOLD and training-authorized false when readiness is held.
- Source pointers ACR-059/716/737 resolve exactly; all 800 source-use rows remain runtime-unverified.

Existing regression command, 37 passed, zero failures/skips:

```sh
node --test test/rugby-assessment-capture.test.js test/rugby-assessment-exercise-intelligence.test.js test/rugby-development-priorities.test.js test/rugby-beast-mode-trusted-evidence.test.js test/rugby-review-journal-http.test.js
```

These are technical storage, correction, eligibility and auth contracts; they do not validate field reliability or clinical/selection criteria. No new tests were added merely to mirror this document. No production records were created. R1 device/UX approval is not inferred from passing tests.

## Next bounded implementation contract

Before a dependent runtime release, retain R1 phone acceptance as an explicit dependency under AGENTS.md. Prepare the following contract without retroactively promoting legacy results:

1. **Procedure identity:** reuse existing catalog/storage boundaries. Define a versioned selected procedure with exact source reference, capture-definition revision, method content identity and explicit review state. Keep unknown/legacy method identity unknown; do not treat version 1, a source URL or an admin note as approval.
2. **Capture context:** document which fields belong to the stable procedure versus session conditions, including timing method, start/trigger, surface/equipment, recovery/trial-selection and assessor/date. Preserve actual pain/readiness and current source limitations. Do not guess missing values or translate hand timing into electronic time.
3. **Comparison contract:** same athlete, current unsuperseded records, exact metric/unit, pinned method/version, relevant conditions and explicit review. Mismatches/missing fields produce `not_comparable` or `requires_review`; corrections retain the old baseline snapshot and invalidate an affected reviewed comparison. Do not call a smaller time improvement automatically or add norms/doses.
4. **Consumer boundary:** display capture/validity/comparability separately in existing review/priorities. A descriptive comparison must not grant independent verification, readiness, competency, training, assignment or progression.
5. **Acceptance:** use disposable HTTP/browser fixtures for matched/mismatched timing, unknown legacy metadata, cross-athlete selection, unsupported revisions, correction/restart and HOLD/REFER. Qualified source/procedure review is required before any method is represented as validated. Document deployed version, rollback and owner observations for its own release.

No new task database, scoring engine or automatic rule import is proposed. Map implementation onto the existing readiness mechanism and selected protocol records; do not close original composite roadmap criteria from this audit alone.

## Handoff, unresolved evidence and rollback

Existing: captured evidence, authorized R1 navigation, priorities, source accounting and review-only exercise references. Pending: R1 phone acceptance and R2 procedure/comparison implementation. Unverified: complete research procedure, method equivalence, source interpretation, field reliability, clinical/selection thresholds and qualified approval. No overlapping open protocol-audit PR was found in the current open-PR listing; #1401 positional work and #1504 restoration evidence remain separate and untouched.

This slice changes documents/readiness evidence only. Rollback is a reviewed squash revert; no application runtime, schema, stored athlete data or deployed behavior is changed by its content. Verify merged repository readback, not a new product capability. Next contributor: implement the bounded R2 procedure/comparability contract only with its dependencies carried forward; preserve R1 acceptance, F1 pass and all source limitations.
