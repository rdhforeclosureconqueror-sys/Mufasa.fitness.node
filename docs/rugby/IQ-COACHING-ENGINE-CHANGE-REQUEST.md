# IQ coaching engine — change request CR-IQ-01

Owner direction: finish and validate original five questions first; plan reusable coaching now, implement migration after original scope closure. No change to V2 baseline weights or mandatory gates. Existing Lesson 5 module is retained as a bounded implementation; do not migrate Lessons 1–4 during V2.

## Business objective
Enable batch authoring of approximately 100 initial questions and later hundreds, without changing coaching control flow for each question. Reuse validated tactical profiles; do not promise arbitrary unsupported question interpretation.

## Proposed requirements
- CE01: Versioned question record: stable ID, prompt, formation, defensive picture, supported choices, objective, competency tags, profile, lesson, difficulty.
- CE02: Validate profile compatibility with scenario and available actions; reject unknown profiles and duplicate IDs before publication.
- CE03: Separate question metadata, observed execution, tactical interpretation and report rendering.
- CE04: Shared READ, SPACE, IQ, COACH, Four Ps, LESSON, NEXT structure. One replay instruction; natural positive but firm language. Guided IQ and Free Play distinct.
- CE05: Preserve existing five lessons and combination-specific precedence. No unsupported claims about player intent, law, or optimal decisions. Outcome alone is not decision quality.
- CE06: Profile registry supports commit_and_pass, carry_or_pass, create_space, use_overload, closing_pressure initially. Explicit fallback for unsupported evidence; no invented conclusions.
- CE07: Add a sixth question using existing profile with data-only change; test equivalent evidence yields equivalent tactical assessment across distinct question IDs.
- CE08: Batch import validation, duplicate detection, preview, coach review, versioned publication and rollback. Proposed pilot 10 questions before scaling toward 100.
- CE09: Automated profile/outcome matrix, mirrored routes, missing evidence, scissors precedence, mobile report, regression of original five, independent coach/referee review.
- CE10: No new simulation formations, adaptive defense or V3 dependencies in this change.

## Delivery gates
A: V2 closure, including Lesson 5 dedicated fixtures, exact-head CI, export, deployment and acceptance.
B: Approve schema, profile taxonomy, evidence contract, batch workflow, estimates and capacity. No implementation migration before A.
C: Extract five profiles and shared report renderer; parity regression and data-only sixth-question test.
D: Pilot batch of 10; review accuracy, authoring effort and defects.
E: Author remaining approved question bank in batches; publication only after validation.

## Impact and risks
Benefit: reduced duplicated code and regression exposure. Cost: migration and test effort not yet estimated; no schedule commitment until source audit and capacity review. Risks: overly generic feedback, unsupported tactical inference, loss of scissors-specific advice, inconsistent question metadata. Controls: evidence-bound rules, explicit profile compatibility, golden fixtures, coach review, versioned rollback. Original sprint remains priority; no denominator change. Proposed batch size and schema are planning defaults subject to review.
