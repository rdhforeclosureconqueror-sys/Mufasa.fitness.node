# MI-16E — Shared humanoid constraint corrective sprint

## Product goal

Record a human movement, recognize its movement and repetitions, reconstruct anatomically plausible avatar motion, replay without the camera, and permit owner-reviewed saving/publication. Recognition, experimental reconstruction and competition scoring remain distinct authorities. A single view does not measure hidden-side geometry, axial twist or depth.

## Evidence and reuse

Owner physical MI-16D test: existing 15-sample / 1167 ms left-side recording generated six tracks and rendered and played on iPhone. Observed-side preview showed incorrect axial body orientation; bilateral support solve rejected with motion_generated_chain_ik_failed. Owner explicitly declined exporting personal recording for tuning; do not make its geometry a development dependency. Use independent synthetic cases and shipped rigs; owner recording is a later acceptance case.

Existing authorities:
- avatar-motion-intelligence-core.js: segment geometry, contact and IK math; add shared anatomy vocabulary here.
- motion-lab-intelligence-adapter.js: rig/contact solver bridge; retain.
- motion-spec-semantic-direction-policy.js: semantic directions, palm normal and head orientation; reuse rig-relative methods.
- avaturn-live-pose-solver.js: existing engineering torso roll distribution/clamps, not universal ROM.
- motion-support-operator-policy.js: endpoint and body-surface supports.
- lower-body-spatial-policy.js: stance geometry, hip and knee constraints.
- motion-lab-pose-editor.js + motion-lab-authoring-adapter.js: existing owner adjustment UI and shared IK.
- public/motion/yoga: pose archetypes and explicit support requirements; use as independent regression cases.
- registry/skeleton-profiles.json: rig identities; Avaturn forward axis currently unknown.

## Small increments and acceptance gates

| Sprint | Scope | Required evidence |
|---|---|---|
| E.1 | Shared anatomical vocabulary and explicit profile/measurement validation, additive only | Synthetic malformed input, missing calibration, out-of-range channels, legacy core regression |
| E.2 | Resolve actual rig anatomy and calibrated anatomical coordinate frames | Shipped Avaturn and Mixamo structural tests, mirrored and degenerate axes, rest-pose preservation; inspect owner-facing frame diagnostics |
| E.3 | Joint-space limit and bend-plane enforcement | Independent elbow/knee/hip/shoulder tests, sign and twist handling, no change to unopted legacy motions |
| E.4 | Coupled torso/pelvis/spine orientation | Upright, prone, supine, inclined and rotational cases; no single-axis ambiguity silently resolved as measured |
| E.5 | Shared support constraints | Palm/toe offsets, release/plant phases, surface normals, contact residuals, no floor claim without a defined plane |
| E.6 | Coordinated iterative pose solve | Multiple reachable chains, infeasible requests, bounded convergence, preserve observation intent within explicitly reviewed tolerances |
| E.7 | Continuous validation | Check sampled and interpolated pose constraints, collision proxies, temporal discontinuities and fail-closed export |
| E.8 | Multi-movement acceptance | Squat/lunge/push-up and yoga (mountain/chair/warrior/downward dog/cobra/bridge), then locomotion and rotation; owner tests on phone; no scoring or publication approval by default |

## E.1 boundary

20 semantic joint/root definitions, explicit engineering calibration identity, right-handed orthonormal frame, per-channel finite signed degree bounds and provenance. Complete profile required; no default numeric anatomical ranges. Root world orientation is separate from hip-joint ROM. Validation consumes already decomposed semantic measurements, never raw Euler rotations or 2D observations. Does not resolve actual rig bone names, determine axes, decompose rotations, solve constraints or activate playback enforcement. Syntactically valid calibration metadata does not establish actual calibration or clinical validity. Synthetic test limits are not real human ROM values.

Each increment: review, fix, targeted CI, relevant regression, merge with expected head, verify deployment, then owner acceptance when there is an observable UI/behavior change. No claim of acceptance from code presence. Keep existing authoring/playback and official competition unchanged until specific integration is qualified.
