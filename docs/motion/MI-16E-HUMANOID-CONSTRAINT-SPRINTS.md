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

## Canonical rig translation — owner requirement

The existing `personal-avatar-compatibility.js` 20 canonical rig IDs remain the naming authority for Motion Lab, personal avatars and Gym/Godot mapping. E.1's semantic anatomical channels are not a competing native bone naming vocabulary. E.2A qualifies the mounted skeleton against the existing canonical map; E.2B will bind semantic joint roles and calibrated axes to that qualified mapping. Explicit custom maps must resolve to unique existing native nodes and the correct parent chain. Missing, ambiguous, reused, cyclic or wrongly parented mappings fail closed. Additional intermediate helper bones may exist; no arbitrary native-name guessing, no renaming the GLB, and no automatic fallback from an explicit invalid map.

Existing Gym Compatibility UI and saved profile transport are retained. A name/hierarchy pass is not proof of anatomical axes, laterality, rest pose or actual rotation semantics; a whole mirrored limb mapping can satisfy topology, and physical axis/laterality qualification must reject it in E.2B. Toe, hand-plane and other optional capabilities need explicit rig-specific mapping; they must not be fabricated from the 20 required core IDs. Current existing animation consumers are not migrated by E.2A.

Quality gates: 20/20 distinct canonical bindings, verified ancestry, zero ambiguous/reused targets; exercise-agnostic actual shipped Avaturn and Mixamo fixture tests, arbitrary explicit map tests, no mutation of original rig, Gym mapping regression. Track defect at first failing boundary (DMAIC); no runtime enforcement until downstream gates are qualified. Report completed and accepted increments separately; implementation percentages are not estimates of time or overall scientific accuracy.

## E.2B1 — body coordinate frame (independent increment)

Use the qualified canonical mapping, bilateral hip/shoulder geometry and rest-pose attestation to construct a right-handed body frame (+X anatomical left, +Y body up, +Z forward). Preserve native bone names and rest transforms. Forward must be independently supported by bilateral toe geometry; missing toe references yield an unqualified candidate, and conflicting references or mirrored transforms fail. Custom toe mappings must be explicit and descend from their corresponding qualified foot. Store world and Hips-local rotational basis, not guessed rig-global axes. Rest attestation is not visual approval. This frame is not a joint-specific axis calibration, and no runtime enforcement is enabled.

E.2B2 will resolve and qualify individual joint anatomical reference axes and optional capabilities using this frame and canonical mapping. Do not proceed with anatomical limits for unqualified frames. Regression gates include rotated/scaled synthetic rigs, swapped bilateral mappings, malformed references, and both shipped GLBs; report candidate separately from qualified results.

## E.2B2A — geometric joint reference frames

Split E.2B2 into a geometry increment and a subsequent anatomical-axis qualification increment. Reuse canonical mapping and qualified body frame to establish 12 segment bases: Spine, Spine1, Spine2, Neck, bilateral Arm, ForeArm, UpLeg and Leg. Each frame captures distal direction as local Y, a projected body-reference direction as Z, right-handed X, actual native names, rest local quaternion and world segment length. World and bone-local bases must be orthonormal and transform consistently under rigid rotation and uniform scale. Nonrigid transforms, missing body qualification and degenerate segments fail closed. A near-parallel secondary direction uses the next stable body reference. No exercise-specific offsets.

This geometric frame does not establish signed anatomical flexion, axial rotation limits, or hand/foot/toe articulation. These remain E.2B2B work; do not treat geometric reference qualification as complete anatomical calibration or enable runtime restrictions. Tests use actual Avaturn and Mixamo fixtures plus custom mappings and adversarial synthetic cases. Owner movement data is not required.

## E.2B2B — signed hinge reference axes

First enforceable target is bilateral elbow and knee reference axes. Reuse qualified body and segment reference frames, choose anterior distal motion for neutral elbow flexion and posterior distal motion for neutral knee flexion, project onto the plane normal to the distal axis, and derive a signed axis in the actual bone-local frame. Require near-extended rest geometry (engineering threshold 35 degrees) and coherent bend plane. Store signed rest offset and original rest quaternion; do not assume zero rest angle. Positive/negative local quaternion perturbations must move the distal segment in the expected directions on both shipped rigs. This is a neutral-rest engineering convention, not measured physiological axes; no anatomical limit, clinical clearance or runtime enforcement is implied. Other articulations and full-body anatomical profile remain unqualified. E.3 begins with independent hinge measurement and enforcement on opt-in test fixtures; retain legacy playback and no silent activation.

## E.3A — opt-in hinge rotation measurement and bounded projection

Extend the shared core, not a separate solver. Measure rest-relative local quaternion swing/twist around each calibrated signed hinge axis. Mathematical hinge twist is not forearm pronation or tibial axial rotation. Report signed plane estimate separately from rest-relative rotation. Reject invalid inputs, near-180-degree ambiguity and singular decomposition. Explicit per-joint engineering policies require coordinate space, provenance, min/max signed hinge rotation, off-axis swing maximum, and reject/project mode. Projection to a pure hinge requires an explicit angular correction budget and post-correction validation. No hardcoded human ROM; tests use synthetic limits only. Actual Avaturn/Mixamo reference calibrations qualify the math with independent perturbations. No live avatar mutation, joint profile approval, collision or contact revalidation, or playback integration in E.3A. Next E.3B: opt-in rig-level application and coupled revalidation; do not silently replace valid motion or claim physiological correctness.

## E.3B — opt-in rig-level hinge transaction

Reuse the existing Motion Lab intelligence adapter and canonical translator. Explicit session creation calibrates signed hinge references once at the attested rest pose, binds actual bone objects, and snapshots the four supplied engineering policies. Each application requires all four semantic joint rotations, preflights all before any mutation, applies only validated quaternions, and revalidates each applied joint in reject mode. Failure after mutation restores all four original local quaternions. Reject stale bone inventory, names, parent relations or local segment geometry; root translation is permitted. Disposal disables further application. Tests exercise shipped Avaturn and Mixamo, custom names, rejected requests and injected post-apply failure. This is local joint enforcement only, not coordinated contact or collision enforcement; non-bone ancestor transformations and world-space constraints need independent revalidation in E.3C. No runtime consumer, member feature, clinical limits or official scoring is enabled by this increment. Test policies are synthetic.

## E.3C — coordinated constraint revalidation

Extend the existing opt-in hinge session with an explicit coordinated policy, reference segment tolerance and existing support-operator endpoint authority. Capture all 19 canonical nearest-parent segment distances at attested rest. Reject nonrigid or reflected world transforms, altered reference distances, invalid or duplicate contact IDs, nonfinite anchors, and negative drift tolerances. Each coordinated application declares the active world-space point contacts explicitly; an empty array means no contacts are constrained, not proof of support. After local hinge validation and application, reuse the shared kinematic validator to check segment distances and hand/foot anchor drift. If any check fails, roll back all four local rotations. Report first failing constraint and residual in world units. Preserve legacy opt-in session behavior without silently ignoring a contact declaration. No new support vocabulary or solver. Tests cover both reference rigs, contact preservation and rejection, free movement, malformed input and ancestor transforms. Endpoint proxies are bone centers, not physical palm/sole contacts; no floor, collision, full-body anatomical, animation approval or clinical claim is made. E.4 coordinates torso/pelvis/root orientation; E.5 extends support offsets and surface constraints; E.6 jointly solves rather than only rejects incompatible configurations. Runtime integration and real human limits remain separate gated work.

## E.4A — calibrated torso orientation authority

Use existing qualified body basis and the Motion Lab intelligence adapter to derive root world and parent-local quaternions from a signed longitudinal target and an explicit independent forward prior. A single projected torso direction leaves axial orientation unresolved: reject absent, contradictory, malformed or falsely observed forward claims. Orthogonalize forward only within a bounded reference-consistency tolerance, retain projection residual and provenance. Prone and supine can share the same projected torso line but require opposite anterior facing. Test upright, prone, supine, inclined and inverted targets against actual Avaturn/Mixamo rest calibration and transformed parents. Targets are declared engineering posture references, not automatically recognized exercise states or observed 3D measurements. Solver is pure, no clip compiler migration or runtime enforcement. E.4B must bind orientation to the actual canonical pelvis and distributed spine with coordinated rollback and residuals; E.4C must qualify the observed-plan orientation evidence policy and continuity before opt-in preview integration. Preserve existing playback and scoring.

## E.4B — distributed central-chain coordination

Extend the opt-in coordinated hinge transaction, not a separate skeleton or runtime. Bind Hips, Spine, Spine1, Spine2 and Neck by canonical authority at attested rest. Require explicit engineering distribution weights summing to one and per-bone rotation magnitude bounds. Use a declared rest-relative trunk rotation vector in body axes, not independent Euler or observed vertebral angles; distribute the same rotation axis by weight over the three spine bones. Neck receives a separate declared rotation vector in the resulting trunk frame. Derive the pelvis target through E.4A. Independently revalidate achieved world orientations, skeletal dimensions and declared support anchors; on failure restore all nine affected local rotations. Reject unsupported chain hierarchy and malformed or absent policy/request. Tests use synthetic policy values on both actual rigs. No automatic inference of twist, clinical spinal ROM, gaze solve, physically valid contact claim or production playback migration. E.4C qualifies orientation evidence and temporal continuity for observed plans.

## E.4C — timestamped orientation evidence and continuity

Qualify an entire explicit sequence using the existing calibrated torso solver and a fixed, declared parent frame. Each frame requires timestamped longitudinal direction and signed forward reference with a consistent evidence identifier and provenance. Reject absent evidence, unreviewed provenance switching, tracking gaps, nonmonotonic times, and angular step or speed above explicit engineering policy. Preserve target orientations, canonicalize quaternion hemisphere signs, record per-frame angular residuals and sequence maxima; no smoothing, gap bridging or invented orientation. Tests cover a 180-degree unsupported prone/supine flip, quaternion wrap continuity and both shipped rigs. This is discrete sample qualification only; evidence IDs identify caller declarations, not independently authenticated observations. No automatic posture recognition, interpolation validation, anatomical speed defaults, moving-parent solve, clip generation or production integration. E.5 establishes physical support offsets and surfaces, E.6 couples orientation and contact targets in IK, E.7 validates interpolated movement, and E.8 qualifies complete movement fixtures and physical acceptance.

## E.5A — anatomical support reference geometry

Extend the existing canonical rig translator with bilateral palm-center and toe-base reference geometry, retaining the four support IDs from the existing support operator. Use exact native finger aliases or explicit mappings, validate unique descendants of the correct hand and reuse the signed mirrored index/pinky cross-product convention from the existing semantic palm solver. Store palm-center proxy relative to its hand bone and toe-base center relative to the toe bone. Toe-facing normal is a declared rest-body-down reference, not a measured plantar surface. Preserve world and local point/normal provenance and reject missing, ambiguous, reused or degenerate geometry. Test actual Avaturn and Mixamo, transform invariance, articulation and custom names. No estimated skin thickness, mesh surface or floor contact verification is claimed. E.5B introduces explicit reviewed surface offsets, plane constraints and penetration checks; E.5C handles dynamic contact state. The runtime remains unchanged until coupled solving and acceptance.
