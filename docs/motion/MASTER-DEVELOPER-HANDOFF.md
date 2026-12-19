# MILELE FIT — MOVEMENT INTELLIGENCE
## Master DevBot Implementation Assignment

### 1. Primary mission

Complete Milele Fit Movement Intelligence so that a person can:

1. Record an exercise for approximately 3–5 seconds using one camera.
2. Capture timestamped skeletal movement data through the existing MoveNet/TensorFlow infrastructure.
3. Identify the exercise and its movement phases.
4. Interpret the movement without confusing 2D observation with measured 3D biomechanics.
5. Generate the corresponding movement on the existing 3D avatar using existing motion infrastructure.
6. Turn the camera off and replay the generated movement independently.
7. Review, approve and eventually publish that movement as a reusable exercise tutorial.

The objective is not simple pose mirroring. The system must understand the exercise well enough to reconstruct a reviewed movement using existing Milele Fit animation authorities.

The first usable feature remains one standard push-up from one side-view camera.

### 2. Repository and checkpoint

- Repository: `rdhforeclosureconqueror-sys/Mufasa.fitness.node`
- Production: `https://milelefit.com`
- Development branch: `feat/mi-02a-recorded-analysis`
- Active PR: #1662
- Latest tested code checkpoint: `58d1da07a8b2176a91f1d23f045494ae0759e997`
- Current handoff/document head before this update: `57949e59fbb0ed55c227dd98f3cfee6573039df1`
- Current main at refresh: `f308a0dbe584cad3323163d5f023e1cb268ac49f`
- Current compare at refresh: development diverged, 76 commits ahead / 3 behind main
- Current development checkpoint: MI-14C complete; next implementation checkpoint: **MI-14D — Recording Evidence Integrity**

Refresh the comparison before integration because main may move again.

### 3. Verified evidence

Current verified automated evidence includes:

- Consolidated Motion Lab: 154/154 PASS at synchronized checkpoint.
- Exercise sequence engine: 28/28 PASS at synchronized checkpoint.
- World / arena infrastructure: 95/95 PASS at synchronized checkpoint.
- Latest targeted movement integration: 99/99 PASS.
- Historical Motion Lab failures resolved: 13/13.

The 99/99 targeted result includes movement/sequence, capture/competition protection, offline analysis report, import lifecycle and recorder-to-report round-trip coverage.

Do not sum overlapping suites as unique tests.

Full repository regression remains an open release gate. Physical one-camera camera-to-avatar acceptance remains NOT VERIFIED.

### 4. Existing authorities — reuse, do not replace

Reuse:

- MoveNet / TensorFlow
- Pose Observation V2
- Normalized Pose
- Movement Lego Recorder
- Body Intelligence
- Generic Exercise Sequence Engine
- Exercise Sequence Definitions
- Motion Specification Compiler
- Motion Lab Intelligence Adapter
- Existing inverse kinematics / contact solving
- Pose Editor
- Avatar Profiles
- Disposable Motion Session
- Motion Viewer Boundary
- Existing Motion Lab workout-demo recording/publishing pipeline
- Existing canonical exercise catalog and exercise IDs

Do not create a second detector, sequence engine, renderer, IK solver, exercise catalog, animation clock, GIF locator or tutorial publishing system.

### 5. Implemented Movement Intelligence components

Inspect first:

- `public/motion/recorded-movement-analysis.js`
- `public/motion/movement-analysis-report.js`
- `public/motion/motion-lab-movement-import.js`
- `public/motion/movement-recorder.js`
- `motion-lab/index.html`

MI-14A–MI-14C now provide:

- shared browser/CommonJS recorded-movement analysis;
- bounded local recorder JSON import;
- explicit standard-push-up candidate report;
- phase/measurement evidence;
- local report export;
- recorder → observation → JSON → report round-trip tests.

This is not automatic classification yet. Reports remain fail-closed for animation eligibility until required evidence is accepted.

### 6. Full-Moon product connection — critical architecture constraint

Movement Intelligence is not a separate research product. It is intended to become an **upstream producer of reviewed exercise demonstrations** for the existing Milele Fit exercise experience.

Before creating any new media-delivery path, inspect and reuse:

- `public/motion/workout-demo-publishing.js`
- `src/workouts/workoutDemonstrations.js`
- `public/workout-visuals.js`
- `src/workouts/exerciseMotionDraft.js`
- `docs/project-management/FITNESS_QUICK_WORKOUT.md`

The existing pipeline already supports:

1. Load or author an exact exercise motion on the Coach Avatar.
2. Play the compiled avatar movement.
3. Record the Motion Lab Three.js canvas with `captureStream()` / `MediaRecorder`.
4. Review the MP4/WebM preview.
5. Require explicit approval.
6. Publish the reviewed demonstration under an exact exercise ID.
7. Resolve the approved media back into workouts.
8. Retain existing GIF / still / written-instruction fallback.

Therefore the target is **approved exercise demonstration**, not “GIF at all costs.”

Do not build a second animation-video publisher. Extend the existing exact-ID demonstration architecture when MI-07/MI-08 are reached.

Current publication support is bounded to existing workout demonstration identities. Push-Up Mastery variants must obtain exact canonical variant identities/mappings before integration. Never substitute a standard floor push-up for wall, kneeling, short-range, single-arm or elevated variants.

### 7. Strategic exercise order

The Full-Moon product plan currently prioritizes three movement families:

1. Push-up / Push-Up Mastery.
2. Squat / lower-body movement.
3. SAQ.

Movement Intelligence should accelerate this work, not block it.

#### Push-up
The first MI proof remains standard push-up. After acceptance, add Push-Up Mastery variants one reviewed variant at a time.

#### Squat
The repository already contains `public/motion/squat-motion-spec.js` and synthesized squat preview coverage. Reuse it as the likely second animation proof after the push-up pipeline is accepted. Do not mistake the engineering reference for final biomechanical approval.

#### SAQ
Do not claim that current MI solves SAQ automatically. SAQ may require root translation through space, foot sequencing and known ladder/cone geometry in addition to body articulation. Reuse MI for avatar motion, but treat environment/prop geometry and directional travel as separate explicit requirements.

### 8. MI-14D — Recording Evidence Integrity

Implement this next.

Requirements:

- Prevent missing or invalid coordinates from becoming authoritative zero values.
- Preserve legitimate numeric zero coordinates.
- Reject inferred, predicted, cached, extrapolated, display-only and otherwise non-authoritative landmarks from measurement evidence.
- Audit `pose-observation-v2.js`, `normalized-pose.js`, `movement-recorder.js` and the analyzer’s compact-frame conversion.
- Review side-view bilateral requirements conservatively. One obscured side must not automatically invalidate usable near-side evidence, but no missing side may be fabricated.
- Verify image dimensions / coordinate geometry, monotonic timestamps, confidence, model/provenance metadata, camera facing/mirroring and recording source.
- Break continuity across unusable tracking gaps. Never combine incomplete segments into a false repetition.
- Test null, undefined, NaN/non-finite coordinates, LOST frames, non-authoritative provenance, predicted/cached landmarks, valid zero coordinates and interrupted sequences.
- Run realistic detector → actual observation → actual recorder → JSON → report fixtures, not only hand-authored report objects.
- Complete `movement-analysis-report.v1.md` contract compliance.
- Keep animation eligibility fail-closed.

Do not globally weaken confidence thresholds to make fixtures pass.

### 9. MI-14E — Physical Recording Acceptance

After MI-14D automated gates pass, use the existing Movement Lego Recorder to capture one complete standard push-up in an authorized development environment.

Do not use a Motion Lab camera animation draft as substitute evidence; the required source is authoritative recorder JSON.

Verify:

- top position;
- descent;
- bottom;
- ascent;
- completed top;
- 3–5 second approximate recording duration;
- frame count and usable-frame ratio;
- observed side;
- elbow-angle evidence;
- body-line/alignment evidence;
- ordered phase events;
- sequence fingerprint;
- tracking continuity;
- capture dimensions and provenance.

If product-owner movement is required, stop at a ready-to-test checkpoint and provide the exact navigation path and acceptance checklist. Never fabricate physical PASS.

Also verify authenticated browser asset delivery, import/reset/malformed recovery, local report download, camera shutdown and relevant stopped-session recovery.

### 10. MI-03 — Automatic Exercise Recognition

Only after accepted genuine capture evidence.

Create a versioned exercise-signature registry.

Start with:

- standard push-up;
- one reviewed contrasting exercise.

Support:

- recognized;
- unknown;
- ambiguous;
- insufficient evidence.

Abstain when evidence is inadequate. Do not force classification.

Calibrate thresholds with reviewed examples and held-out participant-disjoint evaluation. Keep recognition separate from official Push-Up Challenge scoring.

### 11. MI-04 — Biomechanical Interpretation

Convert recognized phases into a rig-independent animation plan.

Every target must distinguish:

- directly observed movement;
- derived measurement;
- authored mechanics;
- inference;
- unsupported information.

Single-camera 2D observations are not measured 3D joint rotations.

Do not map observed elbow/knee angles directly to local bone Euler rotations.

Use observed timing/range only where supported and combine it with reviewed authored mechanics and existing contact rules.

### 12. MI-05 — Avatar Animation Execution

Reuse:

- existing motion-spec compiler;
- avatar rig/profile;
- Motion Lab intelligence adapter;
- existing contact/IK solving;
- Disposable Motion Session;
- Motion Viewer Boundary.

For standard push-up:

- preserve wrist/hand and foot/toe support as applicable to the shipped rig;
- maintain coherent torso mechanics;
- preserve phase order and validated timing;
- fail explicitly on unsupported rig/bone/contact conditions;
- stop camera/inference before offline replay;
- play independently from camera input.

Acceptance:

- play one reconstructed repetition;
- pause/resume;
- restart;
- reset;
- dispose;
- recover from failure;
- loop 10 times without accumulating drift;
- visually inspect contact and body mechanics.

Do not overwrite canonical approved motion automatically.

### 13. MI-06 — Personalized Movement

Only after generic reconstruction is accepted.

Order:

1. timing-only personalization;
2. supported range adaptation.

Preserve observed phase timing where evidence is reliable.

Do not reproduce tracking artifacts or sacrifice biomechanical validity merely to match a recording.

### 14. MI-07 — Animation Library

Create immutable/versioned approved animation records by canonical exercise identity.

Include:

- exercise/variant identity;
- rig profile/version;
- motion spec/version;
- duration;
- provenance summary;
- compatibility;
- review state;
- content hash / immutable asset reference;
- rollback/supersession pointer.

Lifecycle should remain explicit: draft → validated → approved → published → retired.

Source recordings remain private. Publishing derived media requires the applicable approval/consent boundary.

Prefer extending the existing reviewed workout-demonstration storage/resolution architecture rather than creating parallel media stores unless a measured incompatibility requires otherwise.

### 15. MI-08 — Milele Fit Integration

Integration order:

1. Standard push-up tutorial proof.
2. Push-Up Mastery exact variants.
3. Fitness Lab / Quick Workout / workout cards.
4. Exercise assessments where the canonical identity matches.
5. Rugby HQ exercise/tutorial consumers.
6. SAQ only after movement plus spatial/prop requirements are explicitly supported.

Use approved MI animation/demo first where appropriate.

Preserve existing GIF, still and written-instruction fallback. A failed animation must never block a workout.

No camera permission is required merely to watch an approved tutorial.

### 16. MI-09 — Exercise Expansion

Add one reviewed exercise or variant at a time.

For every addition:

1. confirm canonical ID;
2. confirm exercise/variant mechanics;
3. define supported view and observable evidence;
4. add positive/negative/ambiguous fixtures;
5. run recognition regressions;
6. generate avatar preview;
7. perform human visual/contact review;
8. approve/publish separately;
9. verify exact consumer mapping and fallback.

Do not bulk auto-publish generated exercise media.

### 17. MI-10 — Advanced Camera Capture

Remain one-camera-first.

Only add additional cameras after physical evidence identifies a specific limitation that cannot be handled safely by one-camera capture plus authored mechanics.

Do not introduce multi-camera complexity into the first usable deliverable.

### 18. Protected systems

Do not disrupt:

- Push-Up Challenge recording;
- competition evidence/email;
- branded challenge export/share;
- official leaderboard eligibility;
- membership/payment processing;
- digital-world elevator;
- Rugby Den;
- Community Lounge;
- avatar uploads;
- existing workout/journal behavior;
- assessments;
- current GIF/still/video fallbacks.

Movement Intelligence must remain independent of official competition scoring.

### 19. Development methodology

Use bounded increments.

For each increment:

Define → Measure → Analyze → Improve → Control.

Then:

Implement → Test → PR/review → Correct → Retest → Required owner acceptance → Merge when authorized → Verify deployment when applicable → Report.

Prioritize defects before expansion.

Keep rollback available at every checkpoint.

Do not merge #1662 into production merely because targeted tests pass. Full applicable release gates and owner approval still apply.

### 20. Meaning of “Next”

When the product owner says **Next**:

- choose the most effective bounded dependency toward the primary mission;
- implement it;
- test it;
- review/fix it;
- report actual PASS/FAIL/NOT VERIFIED;
- identify the next dependency.

Do not repeatedly ask permission for ordinary development work.

Stop only when a human/owner action is genuinely required, a release gate blocks progress, or a safety/authorization boundary requires approval.

### 21. Immediate first action

1. Refresh `main...feat/mi-02a-recorded-analysis`.
2. Review the three commits currently on main but not development.
3. Synchronize development safely if appropriate; preserve all current world, championship, membership and security changes.
4. Rerun applicable movement/sequence/world/capture/report groups against the synchronized head.
5. Begin **MI-14D Recording Evidence Integrity**.
6. Do not expand to recognition until MI-14D passes and MI-14E genuine physical evidence is accepted.

### 22. First usable feature — final acceptance

The first usable Movement Intelligence feature is complete only when the product owner can demonstrate:

**real 3–5 second one-camera standard push-up recording → inspectable authoritative evidence → reviewed automatic recognition → biomechanically constrained avatar reconstruction → camera off → independent avatar replay.**

The animation must be reproducible, visually acceptable, supported by automated tests and physically accepted.

After that proof, the animation may enter the reviewed exercise-demonstration pipeline under the correct canonical exercise identity. Publication is a separate approval step.

Report separately:

- source/code;
- targeted CI;
- full/regression CI;
- browser;
- physical movement;
- animation/contact;
- publication/integration;
- production.

Do not call Movement Intelligence complete until the end-to-end physical proof exists.
