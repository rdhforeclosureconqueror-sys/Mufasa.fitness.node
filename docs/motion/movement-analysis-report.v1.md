# MI-02B — Movement analysis report v1 (proposed)
Depends on MI-02A passing tests. Developer-only offline import; no competition integration.
## Input
Existing recorder schemaVersion 1 JSON; explicit candidate exerciseId push_up; optional fixed side. Relative milliseconds, finite strictly increasing timestamps. Validate size against recorder limits; reject malformed inputs. Preserve original recording privately; no upload required.
## Output
schemaVersion: 1; recordingId; candidateExerciseId; sequenceId; sequenceVersion; templateFingerprint; selectedSide; status: matched | incomplete | insufficient_evidence | invalid_input. candidateExerciseId is supplied, not inferred. Include reasonCodes array, frameCount, usableFrameCount, usableRatio, durationMs, maxObservedGapMs, phaseEvents [{phaseId,timestampMs}], repetitions [{startMs,endMs,durationMs,phaseTimesMs}], measurements [{id,unit,min,max,validSampleCount}], animationEligibility {eligible,reasonCodes}. Unknown measurements are null, not zero. Report only finite values. No official rep count or coaching score.
## Quality
Use canonical sequence diagnostics; no duplicated thresholds. Require authoritative observed landmarks, consistent side, nondegenerate geometry and verified coordinate aspect ratio. Do not join phases across unacceptable tracking gaps; define and test gap policy before enabling eligibility. Matched sequence alone does not imply correct form or animation readiness. Default animationEligibility false until MI-04/05 gates. Preserve evidence and definition fingerprint. Do not invent confidence probabilities or 3D rotations.
## Developer UI
Import local JSON, select candidate and optional side, Analyze, show status, quality, phase timeline and observed 2D measurement ranges, export report JSON, reset. No camera, network upload, public sharing, or leaderboard access. Accessible status text; malformed input recoverable. Reuse existing authorized Motion Lab if compatible; inspect actual route and authorization first.
## Acceptance
1. Valid synthetic complete sequence yields ordered phases and one candidate repetition with relative timing.
2. Static/incomplete/low-confidence/gapped/degenerate samples do not become eligible animations.
3. Malformed or oversized JSON rejected safely; no stale report after reset/error.
4. Explicit candidate not described as automatic classification.
5. Same input and definition yield deterministic analysis; report contains version and fingerprint.
6. Import/export round trip; no camera or network required; no competition changes.
7. Real five-second side-view capture tested separately; document observed failures.
## Rollback
Remove isolated developer UI and report adapter; existing recorder and competition unchanged. Do not merge before targeted tests and relevant regressions pass.
