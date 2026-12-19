# MI-09 — Exercise recognition expansion (proposed)
Prerequisites: MI-03 validated push-up and contrasting exercise, MI-05 preview, MI-07 registry. Do not expand production before these gates.
## Onboarding unit
One canonical exercise/variant per sprint. Locate existing catalog ID, reviewed coaching profile, sequence definition, motion spec and media. Record gaps; reuse existing definitions and shared geometry. Add versioned signature, reviewed phase conditions, observable features, exclusions, supported views, rig targets, limitations and tests. No second classifier, detector, catalog or solver. A draft signature cannot publish.
## Proposed order
Standard push-up baseline; standing biceps curl contrasting class; squat; Romanian deadlift; forward lunge; shoulder press; bent-over row; jumping jack; burpee; rotational rugby pass. This is a proposed order, not measured complexity. Prioritize currently used Push-Up Mastery variants after baseline and contrasting class; wall, short-range kneeling, full-range kneeling, short-range bilateral, full-range bilateral, single-arm. Verify actual IDs and stage mapping. Variants require explicit distinguishing evidence or abstention; do not assume range alone distinguishes variants.
## Evidence package
Canonical ID and version; reviewed mechanics and phase definition; required landmarks/view; positive and contrasting negative clips; static/incomplete/gapped/occluded clips; consent and retention; synthetic fixtures; calibration set and held-out participant-disjoint evaluation; confusion matrix including unknown and ambiguous; precision, recall, coverage and abstention by class; rig preview and contact checks; regression results against all previously supported classes. No invented accuracy targets; approve release thresholds before evaluation. Keep test set independent of threshold tuning.
## Release checklist
1. Confirm canonical identity and existing assets.
2. Review mechanics and supported view with product owner.
3. Implement smallest signature/sequence change.
4. Execute targeted and full recognition regressions; report counts and exact commit.
5. Verify real clips and unknown/ambiguous handling.
6. Generate and visually validate compatible animation, camera off.
7. Approve versioned asset and publish separately via MI-07/08.
8. Review/fix/merge/deploy/report; revert signature or published pointer if regression.
## Boundaries
No bulk auto-generation of unreviewed profiles, no automatic publication, no competition scoring changes. Rotational and occluded movements may require MI-10 and remain unsupported until evidence supports them. Keep generic GIF fallback. Separate recognition approval from animation approval.
