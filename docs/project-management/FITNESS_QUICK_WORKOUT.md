# My Fitness workout delivery

Launch readiness card for the active increment: `launch-development-fitness-quick-workout-p1`. The delivery register links to this roadmap. Readiness keeps the evidence, review status, and owner acceptance. Rashad owns phone acceptance.

| Release | Member outcome | Evidence required before dependent work |
| --- | --- | --- |
| 1. Build a quick workout | Five short questions, a structured session, substitutions, a start screen, then the existing Journal for actual work. | Simulated member API and mobile browser checks, CI, live verification, and owner phone test. |
| 2. Pick a workout or build your own | Filter reusable workouts or assemble an ordered routine from Intentional Movement. Save and reopen it before completing it. | Catalog filtering, edit/save/reopen, account isolation, and reuse of the runner and Journal. |
| 3. Ask AI Coach | Ask conversationally and get the same editable workout card. | Fix streaming completion and history first. Prove the same planner and readiness decisions through synthetic and approved live provider checks. |
| 4. Confirm gym equipment | Choose a specific gym and confirm the suggested equipment available that day. | Verify source and staleness handling, user corrections, and fallback to manual entry or no gym equipment. |

## Release 1 SDLC

| Stage | Deliverable |
| --- | --- |
| Planning | Under-five-minute target for adults. F1 remains the member entry and completed training record. The scope of PR #1449 remains with workout analytics. |
| Design | Trial/member access. Preview is deterministic and reads only the signed-in member's stored review state. Use catalog links only for equivalent exercises; provide written guidance for supported variants. |
| Development | My Fitness entry, quick form, bounded exercise menu, matched substitutions, structured start screen and editable handoff into the Journal. |
| Testing | Synthetic signup/trial and regression tests, mobile-sized browser, equipment and duration checks, review routing, account isolation, and save/readback. |
| Deployment | Reviewed PR, passing CI, version checks and production smoke checks. Owner phone testing follows release. |
| Maintenance | Review usability, exercise coverage, and phone feedback before expanding releases. |

## Acceptance and rollback

1. From Community Hub, open My Fitness and choose Get a workout. Start with an account on a trial or membership.
2. Pick 65+, 20 minutes, legs and balance, gym, the stable-chair option if available, and Starting or returning. The result gives both legs and balance and an estimate within the selected time. The starting route deliberately starts with a short session. Check that instructions and equipment needs are readable.
3. Swap the chair exercise, start the session, enter one simulated set with four reps, and review and save it in the Journal. The log has one set and four reps. Return to My Fitness, refresh, and confirm the result. Starting creates no completion.
4. Repeat at home with no gym equipment. Change the readiness answer to pain, recent falls, or an exercise restriction. Verify the review message and absence of a session. Repeat with a second account to confirm Journal isolation.
5. Time the phone run from opening the form to seeing the first preview. Record phone findings through the authenticated readiness workflow.

Written starting movement examples are based on [NHS strength exercises](https://www.nhs.uk/live-well/exercise/strength-exercises/) and [NHS balance exercises](https://www.nhs.uk/live-well/exercise/balance-exercises/). Review the workout wording and accessibility as part of owner verification.

Rollback by reverting the release merge and redeploying frontend and backend. No migration is needed. Existing independent workout entries remain valid and can be read and maintained through the existing Journal.

### Phone feedback on exercise visuals

Phase 1 phone evidence shows the workout opened, started and carried performed quick-workout movements into the Journal editor. The selected-day refresh screenshot showed no quick workout for that date, so the new completion's save and readback, review routing and timed phone run remain open.

This follow-up adds age- and race-neutral exercise illustrations and the existing neutral male and female front/back anatomy models within the workout and Journal. The Journal summary shows muscle-group exposure derived from recorded sets. Highlighted exercise groups are approximate references. The pictures show positions alongside the original written cues.

On iPhone, build a legs-and-balance session, check all three pictures, open View muscles, switch model and view, then swap one exercise and check its picture changes. Start and review the actual sets in the Journal. Open the muscle groups section for saved training and verify its model uses the recorded groups. Review all illustrated positions before recording phone acceptance. The visual change has no storage migration. Revert the visual follow-up to roll back.

### Workout muscle overview and Motion Lab demo

Owner phone evidence confirms the December 4 workout saved and matched in Journal and My Fitness (one workout, three sets, 12 reps, six seconds). The muscle overview now opens with the workout preview. It uses the existing neutral anatomy models and recomputes the reference groups from the planned exercises after a swap.

The animated demonstration pilot is Supported mini squat. Use the neutral muscle-model appearance and a modest graphite/emerald Milele Fit kit, with a visible fixed support. Keep selected muscle highlights attached to anatomical regions through each phase and label them as target groups. The shipped 2D anatomy views and the legacy full-body muscle GLB do not supply a skinned animation rig. The Motion Lab preview, safe movement/rig review and exact-ID clip publishing must pass before any demonstration replaces member-facing images. A separately rendered storyboard is illustrative draft evidence only.

#### Supported mini squat review candidate

- **Development** — A reproducible Blender source exports an original articulated GLB with a faceless graphite figure, Milele Fit kit, a fixed rail, and skinned quadriceps and glute highlights. It uses the existing Motion Lab renderer and playback controls. The static anatomical front/back overview is still available in Quick Workout.
- **Automated verification** — The asset test loads the actual GLB, checks muscle materials and clip bindings, samples the hand and foot positions throughout the loop, and checks the shallow descent and clip cleanup. The server test checks the asset is accessible through the authorized Lab session. A phone-width Chromium smoke test exercised loading, playback and renderer cleanup.
- **Review** — Open the authenticated Motion Lab with the existing feature flag enabled. Choose **Initialize Runtime → Start Session → Load Muscle Model · Supported Mini Squat → Play**. Review the stance, hand and foot contact, descent, return, target-highlight placement, brand legibility, and phone framing through the full cycle.
- **Member release** — After movement, anatomy and visual review, map the approved export to the exact `mini_squat` variant. Quick Workout should start with a poster, offer tap-to-play with a static reduced-motion path, and retain the written cue if media fails. Test a swap, workout start and Journal save before publishing. Revert the Lab change to remove the review candidate. No data migration is required.
