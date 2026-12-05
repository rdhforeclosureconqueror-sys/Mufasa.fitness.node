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

#### Supported mini squat review candidate

- **Motion authoring** — The supported mini squat now compiles a motion clip against the existing personalized Avaturn Coach Avatar. The active rig drives the motion. A fixed rail sits in the scene while this motion is selected. The earlier standalone mannequin asset has been withdrawn from the Lab.
- **Automated verification** — The test binds and plays the clip against the real Coach Avatar GLB. It checks the same avatar stays mounted, samples hand, foot and toe contact throughout the loop, and checks that unloading removes the rail. Authenticated Chromium also loaded and played the clip using the existing personalized avatar at phone width.
- **Owner review** — Open the authenticated Motion Lab. Choose **Initialize Runtime → Start Session → Supported Mini Squat · Coach Avatar → Play**. If the Coach Avatar is mounted, Motion Lab uses it immediately. Review the stance, hand and foot contact, descent and return.
- **Member release** — Rashad approved the Coach Avatar supported mini squat and authorized its member-facing use. Quick Workout and Journal show the approved still frame and offer playback of the three-second clip for `mini_squat`. The original motion was captured from the gated viewer. The raw personalized avatar stays in Motion Lab.

#### Publish a different exercise demo

1. As an admin, build or swap to the workout you want to review. Choose **Review workout in Motion Lab**. The handoff carries exact movement IDs only. You can also open Motion Lab from Admin Home and select any Quick Workout movement.
2. Initialize the runtime and start a session. Pick a movement under **Workout demonstrations**. Use **Load matching motion** where available, or load or author the matching motion using the existing Lab controls. Play it in the viewer to review the movement.
3. Choose **Record motion preview** to record a clip up to 15 seconds. Play the recording, confirm the movement and publication approval, then choose **Publish demo**. A new publish replaces the active video for that exact exercise ID. The next Quick Workout or Journal open loads the published media.
4. A technique review is required for each movement you publish. Motion Lab reads the available motion sources from the authenticated workout demonstration catalog. The supported mini squat has a recording preset. Glute Bridge loads as a metadata draft. Record the matched motion, review the recording, and confirm member approval before publishing it. Movements without an approved recording preset still need a published demonstration.

#### ML-01C camera and workout handoff

Motion Lab samples the loaded clip on the mounted Coach Avatar and frames the resulting motion envelope once. Playback keeps that framing. Drag to orbit, toggle **Pan** to drag the view horizontally and vertically, and use **+**, **−**, or **Reset View** next to the viewer. The same camera logic runs when a different motion or adjusted clip loads.

Phone acceptance for Rashad:

1. Load and play **Supported Mini Squat · Coach Avatar**, then select **Glute Bridge (metadata draft)** and choose **Load matching motion → Play**. Check that both motions stay in frame and the camera holds steady through the repetitions.
2. Drag to orbit, turn on **Pan** and drag diagonally, zoom in and out, then tap **Reset View**. Check that the full bridge is back in view.
3. Load the **Target** phase. Select **Torso / Spine → Rotate → Tiny**, press **+**, then save and reload the draft. Verify the edit is retained. In Workout demonstrations, Publish stays disabled until you record and approve a preview.
4. Verify that Quick Workout and Journal still offer the approved supported mini squat recording for the supported variation.

#### ML-01D Glute Bridge review and publication

Rashad reported that the camera worked on iPhone and that Glute Bridge was stuck with recording and approval disabled. A matched Glute Bridge on the Coach Avatar can now be recorded and played in the Workout demonstrations panel. Verify the recording before checking the approval box and publishing. The production demo appears by exact exercise ID in the Journal and when Glute Bridge is selected as a swap in a regular adult Quick Workout. Existing starting and supported workout choices are preserved.

Revert this release and redeploy the site and backend to roll back. Preserve the published-video data disk. The prior release will stop offering Glute Bridge playback, and the recorded file remains recoverable.

Automated acceptance covers admin workout handoff, recording and playback, review confirmation, exact-ID attachment, member readback, range support, and denied anonymous and cross-origin writes. Published videos are stored on the backend data disk. Revert the release to return to the original visual renderer. Preserve the data directory during rollback so reviewed recordings remain recoverable.

#### ML-01E work through the exercise list in Motion Lab

Rashad confirmed that he recorded and published Glute Bridge from Motion Lab. The public catalog served the approved exercise recording.

Use **Next unpublished movement** or the exercise selector to work through the Quick Workout list. Motion Lab shows the exercise cue, equipment and publication status. Choose **Load matching motion** for the supported mini squat preset or the Glute Bridge and Bodyweight Squat motion recipes. For the other entries, **Start authoring** opens editable standing phases for that exact exercise. Use the Pose Editor to shape the Start, Target, Hold and Finish poses. Press **Play Adjusted Preview** and keep refining the movement, or save and reload your draft. Record once the movement looks right, then review and confirm publication.

The generic standing base is an authoring starting point. It adds no equipment or exercise-specific contact constraints. The recorder rejects a stationary base. Owner phone acceptance covers moving to the next unpublished exercise, generating and reviewing the squat, and recording a saved manual draft before explicit approval. Revert the release and redeploy the backend to roll it back. Preserve the demonstration disk and the browser's existing draft data.

#### ML-01F admin launch and Rugby HQ workout outfit

Open Motion Lab from Admin Home. The protected launch exchanges a short-lived pass on the backend. The link also works in the current tab when the browser blocks a pop-up. If access fails, the browser shows a recovery message. The existing Yoga launcher retains its original handshake.

Load Supported Mini Squat, Glute Bridge, Bodyweight Squat, or an authoring base. Workout motions use the same outfit asset as Rugby HQ. The shorter arm reach uses a higher, closer squat rail. Recording and publishing still require motion review, and an earlier recording can be replaced by recording and approving it again. Verify the launch and confirm the outfit live on iPhone. Revert this release and redeploy the frontend and backend to roll back. Preserve the workout demonstration disk.

#### ML-01G capture a workout motion with MoveNet

Open Motion Lab, initialize the runtime, and start a session. Select the exact exercise under **Workout demonstrations → Capture my movement → Start camera**. Stand facing the camera with both arms and legs in view. Hold still for calibration, press **Start take**, perform one repetition, and choose **Use take as draft**. The take ends automatically after eight seconds. Try a movement that is clearly visible from the front first.

The camera view and avatar follow run through the existing MoveNet pose runtime and Avaturn solver. The take stores timed avatar transforms, including Hips, and opens Start, First quarter, Middle, Last quarter, and Finish for editing. Save with **Save Adjusted Motion**. Use **Load saved camera draft** under the same exercise to reopen it later. The camera track stops after use, cancellation, backgrounding, or changing exercises. Camera footage is neither saved nor uploaded. Only the reviewed avatar recording is eligible for publication through the existing approval controls.

This uses landmarks from one camera. Depth, hand details, physical contact, and movements with obscured limbs require manual checks. Verify calibration, pose follow, capture, replay, editing and camera shutdown on the owner's iPhone. Roll back by reverting this change and redeploying. Preserve the existing demonstration disk and browser draft data.

#### ML-01H smooth camera takes and handle brief tracking loss

MoveNet capture uses the existing pose stabilizer before driving the workout avatar. It dampens frame-to-frame noise and can extrapolate at most two briefly obscured limb joints for up to 180 milliseconds. Shoulders and hips must stay visible to use prediction. Calibration uses observed joints. Long tracking gaps require a retake. Estimated joints stay in the avatar presentation path and cannot become detector evidence. Motion Lab reports when a take contains estimates.

On iPhone, check that a steady pose stays steady, a deliberate rep keeps its timing, a briefly obscured wrist recovers, and a longer loss asks for a retake. Review the resulting avatar take before publishing. Rolling back this release requires reverting it and redeploying. Saved takes keep the existing format.

### Exercise presentation rollout

Rashad tested the camera feature and chose to prioritize instructional pictures while motion capture is refined. The still sequence is the first member deliverable. The sequence must show setup, the defining movement position or transition, and the return or next step. For repeated movements the starting pose can serve as the return illustration. Keep written cues visible, retain existing approved demos, and review by exact exercise variant and equipment.

| Phase | Scope and order | Release check |
| --- | --- | --- |
| 1. Quick Workout still sequences | All 17 options get original three-panel guides in Quick Workout and the Journal, including the supported and closer-stance variants. | Check all 17 assets and captions, swap and Journal readback, and mobile fit. Owner reviews form and equipment position before marking visual acceptance. |
| 2. Full catalog still coverage | Show 867 distinct-file photo pairs in Intentional Movement and Exercise Hub with position labels. The new Glute Bridge strip fills one of 11 gaps. Six entries with duplicate photos show one position reference. Author the 10 missing sets and close the six incomplete sequences below. | Count only IDs with images on disk. Check exact equipment and view, that each pair shows distinct positions, written instruction alignment, and readable setup and return. Add a third reference frame only where the paired positions and cues leave the return or transition unclear. |
| 3. Animated previews | After still review, make short loops, starting with the 17 Quick Workout variants and then the most-used movements by workout usage. Use an approved motion as the source of each loop. | Verify the full cycle, pace, equipment, playback on mobile, and accessible still fallback. Keep videos opt-in and avoid autoplay for motion-sensitive members. |
| 4. Avatar demonstrations | Use Motion Lab and reviewed camera or authored drafts for exercises that benefit from adjustable angles or cues. Prioritize exercises where a real demo would clarify a difficult phase. | Review exact exercise ID, contacts, body alignment, camera framing, and start-to-finish playback before publishing. Preserve the same still reference. |

The 10 missing still sets are ordered by family so matching views and equipment can be reviewed together.

| Batch | Exact exercise IDs |
| --- | --- |
| Barbell lower body | `back_squat`, `front_squat` |
| Push | `push_up`, `bench_press`, `machine_chest_press` |
| Pull | `band_row`, `barbell_row`, `one_arm_row`, `prone_snow_angel` |
| Hinge | `dumbbell_rdl` |

Six entries need a distinct second position: `brachialis_smr`, `one_arm_against_wall`, `reverse_grip_bent_over_rows`, `seated_floor_hamstring_stretch`, `standing_hamstring_and_calf_stretch`, and `the_straddle`. A held stretch may need a setup photo alongside its held position.

This baseline covers 868 of 884 canonical exercises with multi-position visual assets once deployed. Six more have single-position references. Catalog pairs still require individual technique review. Present coverage separately from approved GIF and avatar coverage. Roll back by reverting this visual release and rebuilding the site. Keep saved workouts and the existing demonstration disk.


### Catalog access and Quick Workout rotation

The Exercise Hub exposes all 884 catalog entries through search and pagination. My Fitness, Quick Workout, and the Journal link to it. Quick Workout, saved workouts, the personal exercise library, and the active workout technique panel reuse the available movement pictures. Canonical records are matched by exercise ID. Existing supported variants keep their exact workout strips.

| Batch | Selection and delivery | Acceptance |
| --- | --- | --- |
| First planner expansion | Add 24 illustrated exercises for adults who report exercising regularly and are ready today. The pool is 41 movement options across all supported focuses and equipment choices. Each preview rotates through the compatible subset. | Try another workout with the same answers. Confirm the exercises change, devices are only selected when checked, and no workout is recorded until saved in the Journal. |
| Additional planner batches | Prioritize frequently used exercises by focus and equipment. Add exact equipment requirements, usable reference positions, and cues for each variant before making it eligible. Advance starting and older-adult choices in their own review batch. | Verify each focus and duration, the supported and readiness paths, and mobile legibility. |
| Remaining stills and optional motion | Close the missing/incomplete images above. Review existing still pairs, then produce short animated demos in small groups starting with frequently used exercises. | Review the complete movement path and its equipment. Keep the stills available alongside approved animation. |

Rotation is stored per account in the current browser. It advances on a successful preview and persists across visits with the same selection criteria. Users can also swap one exercise. Existing readiness and eligibility rules still apply. Revert the release to remove the new selection and presentation paths without changing saved workouts or approved demo assets.
