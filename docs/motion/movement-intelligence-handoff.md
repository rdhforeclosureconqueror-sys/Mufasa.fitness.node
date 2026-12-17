# Movement Intelligence Engine — developer handoff

## Mission
Single side-view camera, 3–5 second exercise recording, exercise-aware avatar tutorial generation. Reuse existing systems; do not modify competition scoring, evidence or submission. No second camera or new detector in MVP.

## Current checkpoint
PR #1662, branch feat/mi-02a-recorded-analysis. Adapter public/motion/recorded-movement-analysis.js and test/recorded-movement-analysis.test.js. Previous head 80526dc9ac8bd5ef0a54ff6d896f4af08b82fd81. Tests not executed or verified at handoff.

## Existing authorities
- public/pose-runtime.js: single inference owner.
- public/motion/movement-recorder.js: schema v1 recording, relative t in ms, named joints, confidence, provenance and quality.
- public/body-intelligence.js: shared body frame and geometry.
- public/generic-exercise-sequence-engine.js and public/exercise-sequence-definitions.js: sequence authority, draft push-up definition, squat fixture not production.
- public/motion/push-up-motion-spec.js and docs/motion-phase-m1.md: engineering animation reference, not validated biomechanics.

## MI-02A release gate
Run node --test test/recorded-movement-analysis.test.js, inspect actual failure output, fix and rerun. The synthetic positive fixture may not satisfy persistence and angle conditions; correct fixture geometry rather than weaken thresholds. Audit normalized coordinate aspect ratio, actual provenance enums, gap handling, monotonic timestamps, null/degenerate geometry, and side consistency. Add negative fixtures for incomplete rep, static pose, tracking loss and invalid geometry. Do not bridge long missing-data gaps into a claimed rep. Run relevant existing motion/sequence tests and repository CI. Record exact commands, counts, commit SHA and failures. Review diff and merge only after gates pass. Rollback: revert isolated PR. Real recording validation remains separate from synthetic tests.

## Incremental delivery
MI-02B: local developer-only recording import and analysis report; show phases, timing, quality, unknown/incomplete status. No camera required for replay analysis.
MI-03: candidate exercise definitions, orientation and movement-pattern checks; unknown/ambiguous result rather than forced label. Start with push-up; add reviewed contrasting exercise before claiming automatic classification. Never treat fixture squat as production authority.
MI-04: map recognized phases top/lowering/bottom/rising/top_complete to start/descent/bottom/ascent/finish. Preserve observed timing, distinguish measured 2D angles from authored rotations. Do not equate joint angles with local rig Euler angles.
MI-05: compile existing motion spec against canonical rig, preview one repetition, check hands/feet, torso, clipping, drift, disposal; human acceptance required.
MI-06: personalize tempo and supported range with confidence gating; no inferred 3D truth.
MI-07: versioned approved clip registry with exercise ID, rig ID, provenance, timing, review status; private source recordings by default.
MI-08: approved tutorial playback independent of camera; existing GIF fallback.
MI-09: expand reviewed exercise definitions one at a time.
MI-10: additional depth/cameras only after measurable single-camera limitations.

## Quality governance
Each sprint: define scope and acceptance, measure baseline, analyze defects, improve smallest slice, control with regression tests and rollback. Review/fix/merge/report. Separate code existence, synthetic test, physical acceptance and deployment evidence. Do not claim PMI or Six Sigma certification. No automatic public sharing of source motion data. Keep original video and competition submission independent of motion analysis.
