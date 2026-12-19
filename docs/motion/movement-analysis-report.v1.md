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

## Recording evidence and physical acceptance

MI-14D requires a fresh Movement Lego Recorder export with image dimensions, the Pose Observation V2 and MoveNet contract, declared side view, detector flip and actual preview mirror flag. A camera with no facing value exposed by the browser is reported as `unknown`; inspect orientation during physical acceptance. The JSON is private local evidence. Metadata checks establish consistency and do not authenticate the person or prove the recording is genuine.

One observed side must supply the shoulder, elbow, wrist, hip and ankle throughout a repetition. The report applies the canonical landmark threshold and keeps the existing recorder confidence floor. Missing or derived landmarks are excluded. Tracking loss, an interruption between retained frames, or a gap above 500 ms splits the sequence. The 500 ms limit carries over from MI-14C and needs physical calibration. The report lists the maximum gap between usable samples across both clocks. Numeric ranges use degrees, image heights or torso lengths. Unavailable ranges are null. The phase timeline and measurement ranges come from the strongest contiguous segment. Frame quality totals describe the entire recording.

Legacy schema-1 exports without the expanded contract can be kept as local evidence. They produce an `invalid_input` report and cannot match the candidate. Malformed JSON, timestamps or contradictory frame dimensions reject the import. Animation eligibility stays disabled.

### MI-14E owner test

1. On an authorized build of PR #1662, sign in as a trainer or admin. Open `/workout.html` → **Create Exercise Template Draft** → **Movement Lego Recorder**. Select a relevant target block such as **Ground Support** and label the take **Standard push-up**. In **Paired View + Pose Checkpoint Studio**, set **Capture view** to **Side**.
2. Select **Connect Camera**. Frame wrist, elbow, shoulder, hip and ankle on the near side. Choose **5 seconds**, select **Record Movement**, hold the top briefly, lower once, pause briefly at the bottom, press back up and hold the completed top. Select **Export JSON**. Close the workout tab and verify the browser camera indicator goes off.
3. Open the authorized **Motion Lab** from **Admin Home** on the same build and go to **Movement Intelligence — offline analysis**. Select the recorder JSON and **Analyze recording**. Verify a roughly 3–5 second duration, frame count and usable-frame ratio, observed side, dimensions and provenance. Check elbow angle and body alignment ranges, the sequence fingerprint and one contiguous `top → lowering → bottom → rising → top_complete` repetition. Export the report JSON, reset, and confirm the same file imports again with the camera off.
4. Repeat after an intentionally interrupted take to confirm the report does not join phases across the tracking loss. Verify a fresh recording can start after stopping the first attempt.

Physical evidence is pending. Keep source recordings private. To roll back the code, revert the MI-14D implementation commit on a review branch; existing saved recordings remain in place.
