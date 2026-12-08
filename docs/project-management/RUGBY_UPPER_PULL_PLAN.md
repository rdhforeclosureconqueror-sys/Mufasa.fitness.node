# Familiar upper-body pull — approved scope

Owner approved 2026-12-07. Planning only; readiness CLI not executed. Extend existing upper_pull guide, following upper-press pattern; no duplicate assessment area.

| ID | Exercise | Proposed protocol |
|---|---|---|
| UP-01 | Strict pull-up | Maximum valid consecutive reps; record body mass, grip and assistance separately |
| UP-02 | Barbell bent-over row | 5RM for prepared athletes; fixed torso angle and no momentum |
| UP-03 | Single-arm dumbbell row | Supported 5RM per side; same setup and range |
| UP-04 | Single-arm inverted row | Valid reps per side; fixed body angle, foot position, anchor height and handle setup; rated anchor |

Stop on pain or technique failure; familiarization and appropriate supervision before maximal testing. No normative rugby claims. Compare only like protocols; asymmetry = 100 × absolute difference / larger side, undefined if both zero. Record raw sides and units. Do not treat rep asymmetry as direct force asymmetry.

## Delivery gates
- Establish canonical readiness card and run required CLI before implementation.
- Audit existing media and exercise IDs; create individual media directories using established convention. Four infographics and four verified GIF mappings; labeled placeholders allowed, never incorrect demonstrations.
- Four expandable cards, enlarge/save media, instructions, valid-rep criteria, independent athlete/exercise records and history. Remove legacy stick figure and unrelated examples.
- Test deterministic generation, links, persistence, refresh, athlete isolation, unilateral calculations, mobile and navigation. Preserve upper press and overhead squat.
- Separate diff review, CI, readiness validation, rollback by reverting release commit, deployment verification, owner acceptance. No release claimed by this plan.

## Integration follow-up to #1591

PR #1591 merged the scope and eight uploaded assets. This increment connects those assets in the existing generated guide, adds the four exercise IDs to the existing assessment catalog, and stores the raw result and required pull details per athlete and exercise. Unilateral results are separate per arm. The guide's comparison uses manually selected same-protocol inputs and never changes a saved result.

The single-arm dumbbell-row PNG still depicts the lowered position in step three. The original asset is preserved with a visible correction next to the card and the GIF shows the peak contraction. Owner visual and physical-device acceptance remain pending.

Readiness is tracked on `launch-development-rugby-upper-pull`. Verify the guide, GIF and infographic paths, matching capture selections, saved result readback and the upper press and overhead-squat paths after deployment. Rollback is a revert of the follow-up merge and redeployment of the frontend and backend. Preserve the original media and assessment ledger, including records created during the release.
