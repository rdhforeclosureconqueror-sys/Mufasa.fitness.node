# Rugby Intelligence V3 — scope and release rebaseline
Date: 2026-12-09. FUTURE CYCLE PROPOSAL — not the active sprint baseline. Owner directed restoration of V2 scope and deferral of material expansion. Not formal certification.
Applies only to proposed V3 scope; does not supersede the active V2 baseline; preserves W01–W10 and D01–D08 in their source contracts. No runtime changes.
## Production baseline
PR 1610 merged; frontend dep-dccmbfc9v7es73av3530 and backend dep-dccmbf49v7es73av341g verified live at 06e99c19fdab7f87729d6fdd6cd48ae528c5f624. Browser acceptance and independent tactical review outstanding. Existing 2v1/2v2/3v2, four legacy defensive looks, five guided lessons, running lines, early pass, coaching and replay. Question linkage, telemetry and fixed-target geometry deployed foundations, not a complete exposed analytics product.
## Development baseline
Draft stack 1611 -> 1612 -> 1613 -> 1614 -> 1615; no production merge. Head bbfca753bd88edc3a57cb0be11c1abe11707f070 workflows 48373690615 and 48373690666 success. 180-point grid, 50-case comparison, possession and flight screens, unit geometry, seven policy registry entries, adaptive PRESS experiment and one-to-five-defender conservative separation solver. No definitive ranking or new playable formation.
## Milestones (equal binary acceptance gates within each weighted package; no invented partial credit)
| ID | Weight | Gates accepted / total | Gates |
|---|---:|---:|---|
| R0 |10|3/4| production commit deployed; existing CI; question linkage; browser acceptance |
| R1 |20|4/6| grid/profile; connected zones; possession/flight screens; 50-case evidence; metric/feasibility review; integrated release |
| R2 |15|3/6| registry; isolated adaptive PRESS; congestion solver fixture; full-unit mirror and congestion integration; post-release constraints; independent policy acceptance |
| R3 |20|0/5| connected press; drift; connected blitz; outside-in blitz; staggered fan validated |
| R4 |15|0/4| 3 defenders; 4 defenders; 5 defenders; expanded formation regression |
| R5 |15|0/5| legal/feasible comparison rubric; evidence-linked coaching; replay alternatives; coach input/readback; independent coach/referee acceptance |
| R6 |5|0/4| consolidated exact-head CI; published artifact/rollback; both services live; browser acceptance |
Weighted accepted-gate index = 28.3333%; not effort, schedule or production completion. R0 7.5 + R1 13.3333 + R2 7.5. Gates credited only for bounded existing technical evidence, not product acceptance. R0 browser and R6 browser refer to different releases.
## Release sequence
A: spatial evidence foundation, consolidate existing stack, preserve runtime defaults, no new defensive behavior or definitive rankings. Review metric labels and release evidence, publish validated build, verify browser and rollback.
B: adaptive defensive systems for existing formations; opt-in until D01–D08 satisfied. R2 then R3; fan requires at least three defenders and is not playable until R4.
C: 3–5 defender runtime and formation-specific policy eligibility, expanded matched comparison matrix.
D: evidence-based IQ feedback and coach review, replay alternatives, legal feasibility, independent coach/referee acceptance. Coach access and athlete separation required. No claim of optimal play beyond tested legal feasible alternatives.
Deferred: loop/wraparound, multiphase continuity, contact/maul/turbo separate epic. No implied fullback.
## SDLC release controls
Requirements traceability to W/D gates and R packages; design review and explicit policy assumptions; implementation in branches; unit/integration/regression, exact-head CI and artifact evidence; technical review and corrections; independent tactical/law review where applicable; approved scope and rollback; merge and deployment verification; browser/mobile guided/free-play/replay/return checks; maintenance and defect tracking. No formal SDLC certification claimed. No merge on failed or unknown mandatory gates. Preserve original control and no physical advantage confound. Scope changes recorded before altering denominator.
## Future-cycle release preparation
Review stacked PRs and release A boundary; recover congestion telemetry, resolve any defects, consolidate dependency order and exact-head CI. Do not expose experimental policies. No further scope expansion until release A readiness decision.

## Scope-control correction — active V2
Restore original V2 milestone weights M0 10%, M1 15%, M2 25%, M3 20%, M4 15%, M5 15%. Last recorded estimate 78.75%, target 85%; reconcile actual acceptance evidence before changing progress. Preserve W01–W10 and original mandatory gates. Retain spatial evidence and coaching work only insofar as required by original goal. Freeze new defensive systems, larger formations and further experimental solver expansion. Preserve all existing commits; review dependencies and isolate experimental changes from V2 release candidate, without deleting work or changing production defaults. Next: audit original requirements and exact release candidate, identify shortest compliant path to V2 closure. For future changes document benefit, effort, schedule/capacity, risk, dependencies and acceptance impact; product owner decides material scope changes, developers and owner renegotiate sprint scope without endangering sprint goal. No unapproved denominator changes. V3 proposal remains backlog, not active commitment.
