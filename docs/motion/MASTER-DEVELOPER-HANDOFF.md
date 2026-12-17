# Milele Fit Movement Intelligence — master developer handoff
## Mission and first deliverable
Record one complete standard push-up in 3–5 seconds with one side-view camera, analyze it, generate exercise-aware avatar playback, turn camera off and replay. Start with explicit candidate analysis, then automatic recognition against a reviewed contrasting class. No competition changes, new detector, renderer, IK solver or multi-camera MVP.
## Repository checkpoint
Repo rdhforeclosureconqueror-sys/Mufasa.fitness.node; PR #1662; branch feat/mi-02a-recorded-analysis. Pre-handoff head b2e11a9d9720086502a79b33401a652cc239c840. Compared main 62b00cebece81e245fa6202cc237c813868bd336; merge base 29f3b274195248a8d207289ff64c1e196063d77c; 13 ahead, 7 behind; 12 added files, no existing files changed. No review threads or combined statuses returned. Refresh all refs before work. Reconcile main without discarding unrelated changes; do not force push without approval.
## Start here: MI-02A only
Read movement-intelligence-handoff.md. Inspect public/motion/recorded-movement-analysis.js and test/recorded-movement-analysis.test.js, current recorder, normalized-pose, sequence engine and definitions. Run node --test test/recorded-movement-analysis.test.js; inspect failures, fix fixture geometry and evidence assertions against actual diagnostics, never weaken thresholds to pass. Check provenance enums, aspect ratio, timestamps, gaps, side consistency, finite/nondegenerate geometry, static/incomplete recordings and tracking loss. Review latent const reassignment in sequence condition branches; isolate unrelated fixes. Run relevant motion/sequence regressions and npm test per current repo instructions. Record commands, counts, failures, SHA and CI. No merge on unverified tests. Do not claim automatic recognition or physical validation from synthetic tests.
## Dependency-ordered specification index
- MI-01 inventory and MI-02A release gates: movement-intelligence-handoff.md
- MI-02B offline import/report: movement-analysis-report.v1.md
- MI-03 recognition: exercise-recognition.v1.md
- MI-04 interpretation: biomechanical-interpretation.v1.md
- MI-05 existing Motion Lab execution: avatar-animation-execution.v1.md
- MI-06 timing then range: personalized-movement.v1.md
- MI-07 versioned approved assets: animation-library.v1.md
- MI-08 one tutorial then consumers: exercise-tutorial-integration.v1.md
- MI-09 one reviewed exercise per sprint: exercise-recognition-expansion.v1.md
- MI-10 evidence-gated extra cameras: advanced-camera-capture.v1.md
All documents in docs/motion. Specifications are proposals, not implemented features. Later specs clarify earlier ones: existing solvePhaseContacts may be reusable; inspect actual applicability. Use existing pose-runtime, movement-recorder, body-intelligence, sequence engine, motion-spec-clip, Motion Lab adapters and authorized viewer lifecycle. Do not overwrite approved source specs.
## Risk and defect register
D01 landmark contract mismatch: adapter proposed, verify. D02 draft thresholds: calibrate, no competition use. D03 authored rotations: label provenance. D04 contact enforcement: existing solver identified, applicability unverified. D05 automatic classification: not implemented. D06 no verified CI/test execution: blocking. D07 branch divergence: blocking until reconciled. Physical acceptance and deployment not verified. Preserve privacy and authorization; no public source evidence.
## Governance and release
One usable increment per sprint. Define scope/acceptance, measure baseline, analyze defects, improve smallest slice, control with tests and rollback (DMAIC; PMP-aligned, not certification). Review/fix/retest/merge/verify deployment/report. Resolve blockers before expansion. Each later runtime slice separate PR after prerequisite acceptance. Human acceptance required for actual movement, rig contact, ten-loop playback and tutorial navigation. Approve numerical thresholds before evaluation. Report PASS/FAIL/NOT VERIFIED separately for code, tests, physical acceptance and production. Rollback isolated PR or feature flag; retain GIF fallback and existing competition.
## Stop point
First developer assignment is MI-02A only. Report actual test results and remaining blockers before MI-02B. Do not implement all ten stages in one PR. Product owner accepts physical milestones. No merge until gates satisfied.
