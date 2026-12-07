# Demand-led exercise GIF production

## Current checkpoint — Rugby-first production review

**December 6, 2026 · Planning and design.** This is the proposed order for the first 30 Rugby HQ demos in the 100-movement pilot. The rankings below supersede the old Rugby menu and next-ten order for planning. The generated demand queue remains the historical baseline until the updated ranking is wired into its generator. Preserve every existing GIF, upload, candidate ID and review decision. The existing production and upload-discovery pause remains in effect pending coach review. This checkpoint records the ranking for that review.

**Resume here.** Use [PR #1579](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1579) and its Launch cards `exercise-gif-demand-coverage` and `exercise-gif-auto-discovery`. Begin with the late-read versus lost-cut scenarios in [the post-combine acceptance plan](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/2250b4a0bfc384319fa503bd92c7606792e7e9d0/docs/rugby/RUGBY_POST_COMBINE_WORKOUT_TEMPLATES.md). Then confirm the support-line, breakdown and chase briefs with the coach and review the existing squat and row clips. After the review, update the existing generator and demand queue on the PR and prepare the first five eligible new field demos. Retain this checkpoint if work is interrupted and update it with the last validated rank, clip status and next unresolved action. Readiness and approvals stay on the existing cards.

### Tactical production checkpoint

- Ranks 1 and 3, attacker-led tracking and cone brake, cut and exit, have GIF files in the main-branch folders. Their top-down field diagrams are the visual reference for tactical decisions.
- Rank 2, [field sprint mechanics](../../public/exercise-demos/gifs/field_sprint_mechanics/README.md), remains **video required**. Rank 6, [standing broad jump](../../public/exercise-demos/gifs/standing_long_jump/README.md), retains its review candidate.
- Rank 4, [time the support line](../../public/exercise-demos/gifs/support_line_timing/README.md), has a top-down GIF candidate showing the support runner waiting for the carrier to reach the cue gate.
- Rank 5, [support the breakdown or reload](../../public/exercise-demos/gifs/breakdown_support_or_reload/README.md), has a no-contact top-down GIF candidate showing the two coach cues and both paths.
- Rank 7, [straight-line chase or cover](../../public/exercise-demos/gifs/straight_line_chase_or_cover/README.md), has a tactical GIF and matching route PNG staged under a proposed media ID. The clip shows lanes and spacing. Rank 2 still calls for real footage of sprint mechanics.
- Rank 8, [controlled approach, stop and reload](../../public/exercise-demos/gifs/approach_brake_reload/README.md), has a corrective GIF and route PNG. The player brakes, stops, scans and reconnects in a new defensive gap. The previously rejected main-branch candidate remains in the review history.

The rank 4 and 5 files decoded and looped locally. The branch discovery script matched both staging IDs, and their tags were verified in the GIF comments. The two media IDs are proposed for the existing coach tasks, with owner upload, technique review and customer-facing mapping pending. Ranks 7 and 8 decoded locally and paired with their exact route filenames in the current main gallery check. Owner upload and review are pending.

Ranks 16 and 17, ladder footwork, are deferred at Rashad's direction. Preserve the existing candidates as references. The active batch focuses on rugby decisions players make in a match.

[Reload after the tackle](../../public/exercise-demos/gifs/reload_to_open_lane/README.md) supersedes the earlier coach-call animation in that folder. The player closes in, a teammate makes the tackle first, and the player fans into an open gap and reconnects facing the opposition. The revised GIF and route PNG paired in the local gallery check. Owner upload and review are pending.

Rank 9, [lateral step and stick](../../public/exercise-demos/gifs/lateral_step_and_stick/README.md), has a staged defensive-line application. The player reads the carrier's sideways movement, closes the gap with one step and finishes balanced with the line. Both directions are shown. The current main gallery paired the GIF and route PNG locally. Owner upload and review are pending.

### Coaching notes for tactical demos

Every match-tactical demo includes a short coaching brief in its media folder. Give the player the game situation, the action or decision, the reason, and the observation to score. Describe any match lead-in that the GIF starts after.

- [Attacker-led tracking](../../public/exercise-demos/gifs/attacker_led_tracking/README.md#coaching-notes)
- [Cone brake, cut and exit](../../public/exercise-demos/gifs/cone_brake_cut_exit/README.md#coaching-notes)
- [Time the support line](../../public/exercise-demos/gifs/support_line_timing/README.md#coaching-notes)
- [Support the breakdown or reload](../../public/exercise-demos/gifs/breakdown_support_or_reload/README.md#coaching-notes)
- [Straight-line chase or cover](../../public/exercise-demos/gifs/straight_line_chase_or_cover/README.md#coaching-notes)
- [Approach, stop and reload](../../public/exercise-demos/gifs/approach_brake_reload/README.md#coaching-notes)
- [Reload after the tackle](../../public/exercise-demos/gifs/reload_to_open_lane/README.md#coaching-notes)
- [Lateral step and stick](../../public/exercise-demos/gifs/lateral_step_and_stick/README.md#coaching-notes)

### Rugby IQ quiz follow-up

Queue two new formative situations for the existing [Rugby IQ Test](../rugby-iq-test.md). This is a content handoff for a later quiz increment. The current quiz already locks the player's call before showing feedback and replay. Reuse that flow. For these situations, render a labeled decision-frame still with no answer route, collect a call and a short reason, lock the response, then show the coach's explanation and offer the GIF reveal. Start playback only after the response is locked. Preserve the existing score, replay and restart behavior for the six current questions. The new cases should use the same supported-call scoring rules and teach decisions without adding a permanent athlete rating.

#### Attack · who takes first receiver?

- **Freeze** just after the tackle, with the team retaining possession. Nine is approaching the ball. Give one explicit picture per rep. In the first, the original first receiver is already set and Nine is ready to pass. In the second, Gold can arrive at usable depth and call first early enough for the other attacker to shift wider.
- **Ask** which receiving role Gold should take and what cue tells them. With a first receiver already set, Gold reloads behind them as the inside switch runner. With time, depth and an early call, Gold can take the first pass and the other attacker can run the switch. Grade against the stated picture.
- **Reveal** `attack_reload_after_tackle.gif` for support from depth or `attack_reload_first_receiver.gif` for Gold calling first. After the reveal, point out the carrier attacking the gap, both defenders committing wide, and the support runner timing the inside switch.

#### Defense · what is P's next job?

- **Freeze** as the pass heads wide. X made the first tackle and stays there. W set the reset line, D and P matched its depth, and the opposing support runner is still short.
- **Ask** what P should do as W closes on the carrier. Supported call: protect the inside cut, let W complete the tackle, then contest with D if the ball and numbers permit. A player who chases the wide tackle early leaves the inside open.
- **Reveal** `defense_reload_and_reconnect.gif`. Show the late attacking support leaving Nine alone against P and D, D collecting after the ball emerges and carrying diagonally toward midfield, P protecting the next breakdown, and D recycling behind it as acting Nine.

When implementation starts, add media-backed questions in the existing bank at `public/rugby-iq-data.js` and support the reveal in `public/rugby-iq-quiz.js`. Preserve the scenario-engine replay path for current questions. Verify that pre-answer stills contain no answer cues, keyboard and phone players can submit and replay, each call scores once, and restart clears feedback and media. Keep the files tied to the known media IDs. No quiz runtime, launch setting, or public media mapping changes in this planning increment.

### What sets the order

1. Demonstrate the rugby movement and decision first. Give priority to a direct match task with a distinct observed issue and a repeatable checkpoint. Separate a late or incorrect read from a correct read with a loss of braking or exit control. Use ladder clips for footwork preparation.
2. Follow with gym exercises for a documented capacity or movement-control gap. Count an exercise once per domain × unit × starting-level template across preparation, main and support. There are 48 gym scenarios across eight domains, two units and three levels. The `Gym` counts below are authored template coverage. Runtime options depend on job evidence, readiness, competency, restrictions, equipment and season. The combined draft may deduplicate exercises and add eligible catalog alternatives.
3. Use repeat SAQ appearances, reusable Quick Workout coverage and the prior Google Trends family snapshot to inform ordering within comparable roles. No athlete prescription or completion counts were measured. Quick Workout numbers below identify synthetic fixture coverage from the existing queue. Direct role fit can outrank raw appearances. For example, dead bug appears in 24 scenarios and is the first main entry in two. Dumbbell RDL appears in 12 and is first main in seven.
4. When two surfaces use the same motion, reuse one reviewed asset after confirming identity. Retain distinct technique and equipment variants. The coach assigns the appropriate exercise and retest for the individual.

Source baseline `2250b4a0bfc384319fa503bd92c7606792e7e9d0`. [Post-combine templates](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/2250b4a0bfc384319fa503bd92c7606792e7e9d0/data/rugby/full-xv-assessments/post-combine-templates.v1.json) · [Field drill registry](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/2250b4a0bfc384319fa503bd92c7606792e7e9d0/data/rugby/full-xv-assessments/field-drills.v1.json) · [Field selector](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/2250b4a0bfc384319fa503bd92c7606792e7e9d0/src/rugby/postCombineFieldDrills.js) · [Session assembly](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/2250b4a0bfc384319fa503bd92c7606792e7e9d0/src/rugby/postCombineSessionDraft.js) · [SAQ schedule](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/2250b4a0bfc384319fa503bd92c7606792e7e9d0/public/rugby-saq.js) · [Development links](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/2250b4a0bfc384319fa503bd92c7606792e7e9d0/data/rugby/full-xv-assessments/development-links.v1.json) · [Quick Workout planner](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/2250b4a0bfc384319fa503bd92c7606792e7e9d0/src/workouts/quickWorkout.js) · [PR #1580](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1580) · [PR #1581](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1581) · [PR #1582](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1582)

### First 30 by training goal

Each number is the overall queue rank. Field ranks 1–17 lead the production order, followed by gym ranks 18–30. The first two gym rows marked **Review existing** can be reviewed alongside field planning. For a verified ID, use `public/exercise-demos/gifs/<id>/<id>.gif`. Stage new folders individually with the existing upload standard. A brief marked **Map** needs an identity decision before naming or staging. Its rank indicates where the brief belongs, while eligible rows can proceed around it once production resumes.

#### Increased speed

| Rank | Lane | Demo and ID | Rugby transfer or assessment |
| --- | --- | --- | --- |
| 2 | Field | First three accelerating steps · `field_sprint_mechanics` · **Video required** | First steps into a support lane or out to cover. Recheck the same 10 m or 20 m timing protocol and observe the launch in the assigned lane. SAQ 2/21. |
| 4 | Field | Read and time a support line · proposed media ID `support_line_timing` | Coach varies ball-carrier timing. Observe cue recognition, lane and usable depth. This is a live support decision and uses its own field observation. |
| 7 | Field | Straight-line chase or cover run · **Map** | Show the upright chase phase and hold the chase lane. For a genuine speed gap, repeat the same longer sprint protocol under comparable conditions and review the chase separately. |
| 19 | Gym | Dumbbell Romanian deadlift · `dumbbell_rdl` | Hinge capacity for acceleration and chase. Review sprint and strength evidence before selecting it. Gym 12. |
| 22 | Gym | Single-leg glute bridge · `single_leg_glute_bridge` | Hip extension and pelvic control for speed preparation. Reuse for movement control when indicated. Gym 9. |

#### Increased agility

| Rank | Lane | Demo and ID | Rugby transfer or assessment |
| --- | --- | --- | --- |
| 1 | Field | Attacker-led tracking without contact · `attacker_led_tracking` | Late or incorrect first read. Open with the backs' two-gate setup and verify the forwards' cued reload setup separately. Score first choice and exit control separately on the same setup. |
| 3 | Field | Cone brake, cut and exit · `cone_brake_cut_exit` | Correct read followed by loss of control. Show the known route, plant and exit on both sides before adding a live cue. Repeat the matching braking or attacker-led test. SAQ 19/21, including partner cues on Days 17 and 19. |
| 5 | Field | Read whether to support the breakdown or reload · proposed media ID `breakdown_support_or_reload` | A forward reads a changing picture and reaches the correct lane under control. Use markers and no contact. Score choice and arrival separately. |
| 8 | Field | Controlled approach, stop and reload · `approach_brake_reload` | Rehearse braking and resetting into the assigned lane. Observe control before increasing task complexity. |
| 9 | Field | Lateral step and stick · proposed media ID `lateral_step_and_stick` | Grounded progression for side-to-side braking. Quiet landing and stable finish on both sides. SAQ 3/21. |
| 10 | Field | Controlled single-leg squat · `single_leg_squat` | Foot placement and lowering control. Verify that the shallow SAQ variant shares the approved clip or needs separate treatment. SAQ shallow variant 2/21. |
| 16 | Field | In-in, out-out ladder · `ladder_in_in_out_out` | Footwork rhythm and clean contacts. Same six-rung check on Days 1 and 21. SAQ 13/21. |
| 17 | Field | Lateral two-in ladder · `ladder_lateral_two_in` | Side-on coordination in both directions as preparation for field movement. SAQ 8/21. |
| 20 | Gym | Dumbbell squat to a bench · `dumbbell_squat_to_a_bench` | Controlled lowering for a braking or squat-capacity gap. Recheck plant and exit on the original field task. Gym 12. Quick Workout fixture 3. |

#### Increased strength

| Rank | Lane | Demo and ID | Rugby transfer or assessment |
| --- | --- | --- | --- |
| 14 | Field | Bodyweight bear crawl · `bear_crawl` | Supporting drill for coordinated trunk control and reload patterns. Review the intended stage and the same field observation. |
| 15 | Field | Bodyweight burpee · `rugby_burpee` | Supporting ground-to-feet reset for reload. Show the step-back and step-in option. |
| 18 | Gym | Bodyweight squat · `bodyweight_squat` · **Review existing** | Foundational lowering control and lower-body preparation across five domains. Gym 30. Quick Workout fixtures 15 and 17. |
| 21 | Gym | Dead bug · `dead_bug` | Trunk control across lower strength, pressing, pulling and movement review. Gym 24. |
| 24 | Gym | Barbell deadlift · `barbell_deadlift` | Forwards' lower-body force capacity when the evidence supports it. Recheck the same strength protocol and separately observe the first-step task. Gym 6. |
| 26 | Gym | Floor push-up · `pushups` | Upper-push capacity with trunk control. Keep the existing wall push-up candidate distinct. Gym 6. Quick Workout fixture 2. |
| 27 | Gym | Resistance-band row · `band_row` | Upper-pull capacity and a lower-equipment option when suitable. First main entry in all six upper-pull scenarios. Gym 6. |
| 28 | Gym | Dumbbell bench press · `dumbbell_bench_press` | Loaded upper-push option. Recheck the same upper-push assessment. Gym 6. Quick Workout fixture 3. |
| 29 | Gym | Seated cable row · `seated_cable_rows` · **Review existing** | Gym upper-pull alternative. Verify the existing candidate against the plural canonical ID. Gym 6. Quick Workout fixtures 5 and 12. |
| 30 | Gym | Barbell bench press · `bench_press` | Forwards' upper-push template option. Keep separate from the dumbbell press. Gym 3. |

#### Increased power

| Rank | Lane | Demo and ID | Rugby transfer or assessment |
| --- | --- | --- | --- |
| 6 | Field | Standing broad jump · `standing_long_jump` | Horizontal takeoff and controlled landing for the field power block. Compare broad-jump results under the same protocol and review transfer in the support run separately. |
| 11 | Field | Single-leg hop to balance · `single_leg_hop_to_balance` | Introductory unilateral landing control. Show the grounded step-and-stick option. SAQ 2/21. |
| 12 | Field | Two-foot lateral jump and stick · `side_standing_long_jump` | Coach progression for lateral force and landing before unilateral bounds. |
| 13 | Field | Single-leg lateral bound to balance · `single_leg_lateral_bound_to_balance` | Advanced lateral push-off and stable landing. Verify the same approved setup before sharing with the SAQ station. SAQ 2/21. |
| 23 | Gym | Front squat · `front_squat` | Force-capacity support in forwards' power and acceleration templates. Gym 6. |
| 25 | Gym | Dumbbell squat · `dumbbell_squat` | Lower-body capacity in backs' power and forwards' braking templates. Gym 6. Quick Workout fixture 8. |

### SAQ inventory and items beyond this checkpoint

The 21 daily sessions contain 21 ladder slots and 21 cone/sprint slots. All four registered main-station IDs appear above. Eight named balance stations account for 21 more slots. Single-leg stand appears five days and single-leg reach four days. Put those two next among SAQ support candidates once their exact identities and any existing clips are reconciled. Reverse lunge to balance appears twice, and split-lunge switch once. Preserve the step-based variants and its coach-checked landing prerequisite. All 21 days offer dynamic warm-up or Warrior flow and a pattern walkthrough. Audit walk/march, ankle rocks, reverse lunge with optional twist, calf raises, optional pogo hops on eight practice days, and the Warrior flow as warm-up assets. Preserve the existing calf-raise and related candidate evidence.

The field registry contains 22 stable IDs. Carry the remainder into the 31–100 assessment, including sand and incline variants, pistol squat, single-leg broad jump and advanced crawl/burpee progressions. Check the forwards' vertical jump and controlled landing as a separate brief. Repeat-effort and conditioning templates have field descriptions and need their own demand and identity review. Review Quick Workout gaps with the existing first-20 fixture order once the first Rugby blocks are covered. Keep the pilot cap at 100 unique movements. The completed top-100 cross-surface ranking remains a later increment.

### SDLC and release checkpoints

| Phase | Completion evidence |
| --- | --- |
| Plan · recorded | Pin main and the paused PR. Retain the old manifest, existing files and approvals. Define the goal as coverage of coached rugby needs across speed, agility, strength and power. |
| Design · recorded for review | Use the 30 ranked rows above. Check field tasks against backs and forwards examples, exact assessment findings, setup, equipment, readiness and retest. Observe a wing who reads late versus a wing who reads correctly and loses the cut. Rehearse the forward breakdown/reload decision. For the gym lane verify beginner, intermediate and advanced options and main versus supporting roles. |
| Develop · pending | After coach review, update the existing generator and generated demand queue and keep prior ordering as history. Resolve the four briefs marked Map and evaluate the three unidentified rail files. Create one named folder per confirmed target. Deliver approved-for-review candidates in batches of five eligible new movements, following rank and recording skipped rows and reasons. |
| Test · planning checks recorded | Five existing SAQ tests passed at the pinned revision. The audit checked contiguous ranks, exact IDs, candidate reuse and template/SAQ counts. For production check identity, exact filename, image decode, clean loop, movement framing, both sides where applicable, drill setup and the recorded technique decision. Leave visual and phone approval to Rashad and coach review to the authorized reviewer. |
| Deploy · pending | Use the existing discovery and media resolver path through reviewed PRs. Verify exact clip identity, playback, fallback and return navigation on mobile from Rugby HQ development review and SAQ, plus Quick Workout, Exercise Hub and saved or logged workout views where the movement is shared. Revert the affected asset mapping or release commit and redeploy if verification fails. The plan itself has no athlete data or runtime changes. |
| Maintain · pending | Record candidate, upload, technique approval, integration and live verification separately. Track covered approved Rugby links and complete Quick Workout fixtures. Use aggregate presentation, adoption and completion counts with date windows and denominators when available. Keep ranking version, source revision, acceptance evidence and next rank on the existing cards. |

## Previous pause record and broader program

The [Rugby field drill GIF catalog](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/843efdf1b196fb94f0878704e8a3593eb13b1d7d/data/rugby/full-xv-assessments/field-drills.v1.json) in [PR #1580](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1580) reserves exact filenames for 22 drills, including grass and sand ladder work, cone changes of direction, levee drills, and bodyweight progressions. The canonical movement ID is also the production folder ID. Reconcile existing exercise assets where the catalog links an exact ID. Use the coach-reviewed drill choices to integrate these candidates into the demand queue after the pause.

Rashad paused GIF production and upload-discovery rollout on December 6, 2026. Preserve the existing candidates, staging folders, ranked queue, and all review evidence. Resume when Rugby HQ has coach-reviewed workout templates that connect position jobs and combine findings to training priorities, suitable starting levels, and season variants. Re-rank from actual template exercise IDs and field-drill needs before opening the next production batch.

**Objective.** Give Rugby HQ coaches video references for development options tied to combine evidence. Give Quick Workout members complete visual coverage for common sessions. Then extend the same approved demonstrations to assessment follow-up, independent training, and the entire Exercise Hub library.

**Ownership.** The implementing contributor owns identity matching, rankings, automation and technical QA. Rashad owns technique and device acceptance. Rugby HQ coaches verify the job connection and whether a candidate is appropriate. [PR #1579](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1579) contains the upload discovery work and this production plan. Readiness is tracked on Launch under `exercise-gif-demand-coverage`.

## Prior cross-surface production method

1. **Rugby HQ combine and position jobs.** First priority goes to confirmed job → assessment or combine protocol → observed gap → eligible exercise links. Rank the existing combine development menu exercises in the same priority tier, with direct job links ahead when documented. Retain the job, assessment, training rationale, coach review and retest in the evidence record. Recommendation availability and measured recommendation frequency are different data fields.
2. **Quick Workout.** Close the gaps in the first three ordered scenarios, then the first 20. Finish the movements for a session together where possible. Include supported adults, home and gym equipment, strength and balance, and easy cardio. Continue through the planner's observed rotations and verified alternatives. Track eligibility, default selections and simulated selections as distinct signals.
3. **Assessment follow-up and independent training.** Use rate of appearance in verified assessment follow-ups and frequency of exercise references in saved or completed independent workouts. Require a named movement, real surface and use case, and an equipment or technique variant match. Count a completed workout once per exercise and keep recommendation and completion counts separate. General assessment links require their own approved protocol and prescribed-use evidence.
4. **Google Trends.** Use external search as a supporting signal within a priority tier. Compare the same region, time window and anchor. The US snapshot in the [scenario inputs](exercise-gif-scenario-inputs.json) uses lunge as 1.0. It provides relative family signals, including squat at 6.1, bench press at 2.4 and deadlift at 2.3. Use exercise-specific queries when choosing between variants. Retain the source, scope and unknown values. [Google Trends methodology](https://support.google.com/trends/answer/4365533) · [PasteLift dataset](https://get.pastelift.com/exercise-trends)

The former weighted shortlist is superseded by this order. Within a Rugby tier use breadth of verified job and combine links. Within Quick Workout use scenario order and movement order to complete whole sessions, then default and simulated selections. Use external evidence to break remaining ties, then canonical ID for a reproducible order. Broader reach can raise a movement within its tier as field evidence arrives.

## What the sources support now

The [production queue](exercise-gif-demand-queue.json) is the actionable ranking and records why each exercise is there. Regenerate it from the current code with `node scripts/plan-exercise-gif-production.js`. Use `--check` to verify the committed snapshot. The previous [manifest](exercise-gif-production-manifest.json) preserves legacy positions, filenames and generation history. The new queue reconciles its IDs against 884 current catalog records and 11 Quick Workout-specific movements. Exact exercise IDs share assets across surfaces. Near matches remain separate pending technique and alias review. In particular, check the existing catalog variants for flat bench press, floor push-up and dumbbell hinge before reusing any candidate.

There are 48 evidence-backed priorities so far. The Quick Workout run covered 1,024 synthetic age × experience × focus × equipment profiles and 20 rotations per profile, or 20,480 outputs. It identified 41 distinct movements, with 38 appearing in the first 20 scenarios below. The run gives every equipment combination equal weight and uses ready inputs with a 30-minute budget. Actual user selection shares and completed-workout frequency remain unknown. The inventory holds 12 repository GIF candidates, nine with provisional identities and three rail assets under review.

### Previous Rugby HQ menu ranking

| Queue | Exercise | Verified development menu | Assessment starting point |
| --- | --- | --- | --- |
| 1 | Bodyweight squat | Braking and change of direction, movement | 505 or braking control plus movement screen when indicated |
| 2 | Barbell deadlift | Acceleration, strength | 10 m or 20 m timing plus relevant lower-strength evidence |
| 3 | Dead bug | Strength, movement | Movement screen and follow-up for trunk control |
| 4 | Bench press | Strength | Upper-push protocol and documented gap |
| 5 | Dumbbell Romanian deadlift | Speed | Longer sprint timing and posterior-chain capacity review |
| 6 | Goblet squat | Strength | Lower-strength protocol and squat competency evidence |
| 7 | Front squat | Acceleration | 10 m or 20 m timing and lower-body force review |
| 8 | Resistance-band row | Strength | Upper-pull protocol and documented gap |

The audit traversed all 150 position-job rows. Eight lack a linked assessment and 142 have a linked protocol whose domain currently lists no canonical exercise IDs. Those 150 gaps are logged in the queue. The eight exercises above are real combine-domain menu candidates. Their specific job-level transfer links still need coach review.

| Job and observed shortfall | Evidence to compare | Candidate for coach review | Retest |
| --- | --- | --- | --- |
| Wing chases a kick; gains ground too slowly after the first steps | Comparable longer sprint and observed chase line | Dumbbell Romanian deadlift if posterior-chain capacity is identified as a contributor | Same timing protocol and field chase task |
| Flanker tracks well but arrives out of control before connection | Attacker-led approach observation, braking control and movement screen | Bodyweight squat if controlled lowering is the limitation. Keep contact practice in the supervised progression. | Same braking protocol and supervised job observation |
| Prop loses assigned shape under force | Role observation and supporting strength or movement assessment | Front-row coach reviews the skill first. Goblet squat or dead bug are capacity options if the matching gap is documented. | Same capacity protocol and qualified observation of the assigned role |

These job examples are proposed crosswalks. For power, reactive tracking, repeat efforts and rugby skills, explicitly choose and catalog the applicable drill before placing it into production. Record the specific role, setup and supervision for field drills. Videos are educational references and the existing coach authorization, HOLD and REFER controls apply.

## First three 30-minute session designs

Each row reserves 30 minutes including setup, planned rest, and cooldown. Early finish is permitted. These are design targets for scenario and media testing. The current planner produces the core movement order shown in the next table and reports its own shorter estimates for these three.

| Scenario | 30-minute design | Why the movements are together |
| --- | --- | --- |
| 1. Supported legs and balance at home | 5 min warm-up and stable support setup → 6 min supported weight shifts while fresh → 9 min chair sit-to-stand and supported heel raises with rests → 6 min optional easy movement or recovery → 4 min cooldown | Balance practice while fresh, then standing from a chair and controlled ankle work using nearby stable support. |
| 2. Regular full body at home | 5 min warm-up → 6 min glute bridge → 7 min floor push-up → 4 min shoulder blade squeeze → 4 min supported side steps → 4 min cooldown. Work blocks include recovery. | Leg and hip drive first, then a press, shoulder-blade control and lateral movement. |
| 3. Regular dumbbell gym full body | 5 min warm-up → 7 min dumbbell squat to a bench → 7 min dumbbell bench press → 5 min reverse flyes → 3 min supported side steps → 3 min cooldown. Work blocks include setup and recovery. | Larger squat and press patterns first, followed by upper-back work and a short lateral block. |

For the next workout-template increment, test each phase against the selected budget, confirm realistic rest and transitions, and verify that regressions meet the same training intent and equipment restrictions. A 30-minute request must never cause forced added volume or automatically clear a readiness hold.

## First 20 Quick Workout fixtures

The listed estimates and ordered movements are from real planner outputs against synthetic profiles. All requested 30 minutes. Use them to test end-to-end media coverage, warm-up and cooldown, exercise rotation and fallbacks. The queue includes the exact profile, rotation, set, rep and duration fields.

| # | Profile | Planner exercise sequence | Estimate |
| --- | --- | --- | --- |
| 1 | Supported legs/balance at home | Chair sit-to-stand → Supported side-to-side weight shift → Supported heel raise | 6:50 |
| 2 | Regular full body at home | Glute Bridge → Pushups → Shoulder blade squeeze → Supported side steps | 14:40 |
| 3 | Regular full body at gym | Dumbbell Squat To A Bench → Dumbbell Bench Press → Reverse Flyes → Supported side steps | 14:40 |
| 4 | Supported legs/balance at home | Supported mini squat → Supported side steps → Seated heel raise | 6:50 |
| 5 | Regular full body at gym | Leg Press → Wall push-up → Seated Cable Rows → Supported side steps | 14:40 |
| 6 | Regular full body at gym | Supported mini squat → Wall push-up with a closer stance → One-Arm Dumbbell Row → Supported side-to-side weight shift | 14:40 |
| 7 | Regular full body at gym | Bodyweight Walking Lunge → Push-Ups - Close Triceps Position → Bent Over Two-Dumbbell Row → Supported side steps | 14:40 |
| 8 | Regular full body at gym | Dumbbell Squat → Incline Push-Up → Bent Over Two-Dumbbell Row With Palms In → Supported side-to-side weight shift | 14:40 |
| 9 | Supported full body at home | Supported mini squat → Wall push-up with a closer stance → Standing elbow pullback → Supported side steps | 15:40 |
| 10 | Beginner upper body at home | Wall push-up → Shoulder blade squeeze | 6:00 |
| 11 | Regular full body at gym | Plie Dumbbell Squat → Dumbbell Bench Press with Neutral Grip → Seated One-arm Cable Pulley Rows → Supported side-to-side weight shift | 14:40 |
| 12 | Regular full body at gym | Narrow Stance Leg Press → Dumbbell Floor Press → Seated Cable Rows → Supported side steps | 14:40 |
| 13 | Regular full body at gym | Leg Press → Close-Grip Dumbbell Press → One-Arm Dumbbell Row → Supported side-to-side weight shift | 14:40 |
| 14 | Regular full body at gym | Supported mini squat → One Arm Dumbbell Bench Press → Shoulder blade squeeze → Supported side steps | 14:40 |
| 15 | Regular full body at gym | Bodyweight Squat → Seated Dumbbell Press → Standing elbow pullback → Supported side-to-side weight shift | 14:40 |
| 16 | Regular full body at gym | Glute Bridge → Standing Dumbbell Press → Bent Over Two-Dumbbell Row → Supported side steps | 14:40 |
| 17 | Regular legs/balance at gym | Bodyweight Squat → Supported side steps → Dumbbell Seated One-Leg Calf Raise | 11:40 |
| 18 | Beginner cardio at home | Easy walk | 14:00 |
| 19 | Regular cardio at gym | Bicycling, Stationary | 30:00 |
| 20 | Regular cardio at gym | Walking, Treadmill | 30:00 |

## SDLC and production gates

| Increment | Deliverable and completion check |
| --- | --- |
| 1. Define and measure | Lock source references, canonical identities, inventory and today's reproducible ranking. Review the incomplete Rugby job links, the 20 scenarios, and the discrepancy between time budget and estimated duration. |
| 2. Design | Trace job → combine evidence → confirmed gap → exact exercise → retest. Evaluate role-specific gaps and coach drill requirements. Agree which time blocks are work, rest or optional activity. Record order and replacement rules for each scenario. |
| 3. Produce and test the pilot | Finish verified Rugby and the first three Quick Workout bundles, then the other 17. Review existing candidates before producing replacements. Deliver individual named GIFs via the [upload standard](exercise-gif-upload-standard.md). Decode animations, compare hash/identity, inspect technique, and record candidate, approval, integration and live verification separately. Stop at the 100-unique-movement pilot. |
| 4. Release and verify | Publish approved assets in small batches through the shared media resolver. Check exact identity, playback and fallbacks in Quick Workout, Rugby HQ assessment references, Exercise Hub, saved workouts, Independent Workout Journal and active technique panels where applicable. Verify mobile layout and round trips. Roll back the affected asset mapping or revert the release commit and redeploy if a verification fails. |
| 5. Expand through 300 | Attach a documented high-use reason to every promotion: an approved job/assessment chain, a priority Quick Workout slot with strong eligibility or repeat usage evidence, or a recurring assessment follow-up or independent log. Recompute on aggregate evidence and resolve duplicate or near-match IDs. If fewer than 300 meet the gate, keep filling the evidence gaps before promoting remaining ranks. |
| 6. Finish the catalog and maintain | Resume the remainder in named incremental batches. Keep all exercises available with existing media or instructions during rollout. Track remaining inventory, retirement/alias decisions, refreshed demand, and technique-review debt until every active identity has an approved demo or a documented shared asset. |

Measure coverage as exercise occurrences with approved, live GIFs divided by all eligible exercise occurrences in each surface, using the same measurement window. Also report complete scenarios covered out of 20 and verified job-development links covered out of all approved links. Count simulations, candidate uploads, recommendations presented, and completed workouts separately. Recover aggregate data first and retain sample sizes and dates. GIF count is a throughput measure.

### Sources for observed demand

| Surface | Where to measure | Count |
| --- | --- | --- |
| Quick Workout | The member preview endpoint builds a private, no-store plan. Verify whether authorized aggregate selection events already exist before adding instrumentation. | Initial displayed slots, deliberate swaps, and saved completions as separate counts. Exclude screen loads and alternatives from completion. |
| Rugby HQ | Authorized development-priority records and assessment evidence. Join the selected exercise IDs to the same athlete's supporting protocol within the existing access controls. | Approved links and saved recommendation occurrences separately. Exclude hypothetical relevance results from recorded selections. |
| Independent training | Existing saved independent workout records and their canonical exercise IDs. | Count distinct workout/exercise pairs. Keep custom entries and component-only references in separate totals until validated. |

Use a shared measurement window and retain only aggregate results in production-planning evidence. The first measurement should report availability, denominator and sample size for each surface.

## Previous staging batch and historical handoff

Bodyweight squat is first for review because a candidate already exists. Resolve the three unidentified rail candidates before duplicating a supported movement. Check any owner-held export for an exact match before ordering new production. The first ten open production slots have dedicated staging folders. Reverse flyes follows these ten to close the gym bundle's remaining non-rail gap.

- Barbell Deadlift — [barbell_deadlift.gif](../../public/exercise-demos/gifs/barbell_deadlift/README.md)
- Dead Bug — [dead_bug.gif](../../public/exercise-demos/gifs/dead_bug/README.md)
- Bench Press — [bench_press.gif](../../public/exercise-demos/gifs/bench_press/README.md)
- Dumbbell Romanian deadlift — [dumbbell_rdl.gif](../../public/exercise-demos/gifs/dumbbell_rdl/README.md)
- Goblet Squat — [goblet_squat.gif](../../public/exercise-demos/gifs/goblet_squat/README.md)
- Front Squat — [front_squat.gif](../../public/exercise-demos/gifs/front_squat/README.md)
- Resistance-band row — [band_row.gif](../../public/exercise-demos/gifs/band_row/README.md)
- Floor push-up — [pushups.gif](../../public/exercise-demos/gifs/pushups/README.md)
- Dumbbell Squat To A Bench — [dumbbell_squat_to_a_bench.gif](../../public/exercise-demos/gifs/dumbbell_squat_to_a_bench/README.md)
- Dumbbell Bench Press — [dumbbell_bench_press.gif](../../public/exercise-demos/gifs/dumbbell_bench_press/README.md)

The committed plan ranks 48 movements with structural or simulated use. Ranks 49–100 and 101–300 are still open while the coach crosswalk and aggregate usage evidence are collected. The remaining library IDs are retained in the queue for discovery and full-catalog completion. Local checks, approval status and open dependencies are recorded on the readiness card. Revert the planning commit to restore the preceding order. This increment changes production planning and staging metadata.
