# Demand-led exercise GIF production

## Paused pending Rugby post-combine workouts

The [Rugby field drill GIF catalog](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/843efdf1b196fb94f0878704e8a3593eb13b1d7d/data/rugby/full-xv-assessments/field-drills.v1.json) in [PR #1580](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1580) reserves exact filenames for 22 drills, including grass and sand ladder work, cone changes of direction, levee drills, and bodyweight progressions. The canonical movement ID is also the production folder ID. Reconcile existing exercise assets where the catalog links an exact ID. Use the coach-reviewed drill choices to integrate these candidates into the demand queue after the pause.

Rashad paused GIF production and upload-discovery rollout on December 6, 2026. Preserve the existing candidates, staging folders, ranked queue, and all review evidence. Resume when Rugby HQ has coach-reviewed workout templates that connect position jobs and combine findings to training priorities, suitable starting levels, and season variants. Re-rank from actual template exercise IDs and field-drill needs before opening the next production batch.

**Objective.** Give Rugby HQ coaches video references for development options tied to combine evidence. Give Quick Workout members complete visual coverage for common sessions. Then extend the same approved demonstrations to assessment follow-up, independent training, and the entire Exercise Hub library.

**Ownership.** The implementing contributor owns identity matching, rankings, automation and technical QA. Rashad owns technique and device acceptance. Rugby HQ coaches verify the job connection and whether a candidate is appropriate. [PR #1579](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1579) contains the upload discovery work and this production plan. Readiness is tracked on Launch under `exercise-gif-demand-coverage`.

## Production order

1. **Rugby HQ combine and position jobs.** First priority goes to confirmed job → assessment or combine protocol → observed gap → eligible exercise links. Rank the existing combine development menu exercises in the same priority tier, with direct job links ahead when documented. Retain the job, assessment, training rationale, coach review and retest in the evidence record. Recommendation availability and measured recommendation frequency are different data fields.
2. **Quick Workout.** Close the gaps in the first three ordered scenarios, then the first 20. Finish the movements for a session together where possible. Include supported adults, home and gym equipment, strength and balance, and easy cardio. Continue through the planner's observed rotations and verified alternatives. Track eligibility, default selections and simulated selections as distinct signals.
3. **Assessment follow-up and independent training.** Use rate of appearance in verified assessment follow-ups and frequency of exercise references in saved or completed independent workouts. Require a named movement, real surface and use case, and an equipment or technique variant match. Count a completed workout once per exercise and keep recommendation and completion counts separate. General assessment links require their own approved protocol and prescribed-use evidence.
4. **Google Trends.** Use external search as a supporting signal within a priority tier. Compare the same region, time window and anchor. The US snapshot in the [scenario inputs](exercise-gif-scenario-inputs.json) uses lunge as 1.0. It provides relative family signals, including squat at 6.1, bench press at 2.4 and deadlift at 2.3. Use exercise-specific queries when choosing between variants. Retain the source, scope and unknown values. [Google Trends methodology](https://support.google.com/trends/answer/4365533) · [PasteLift dataset](https://get.pastelift.com/exercise-trends)

The former weighted shortlist is superseded by this order. Within a Rugby tier use breadth of verified job and combine links. Within Quick Workout use scenario order and movement order to complete whole sessions, then default and simulated selections. Use external evidence to break remaining ties, then canonical ID for a reproducible order. Broader reach can raise a movement within its tier as field evidence arrives.

## What the sources support now

The [production queue](exercise-gif-demand-queue.json) is the actionable ranking and records why each exercise is there. Regenerate it from the current code with `node scripts/plan-exercise-gif-production.js`. Use `--check` to verify the committed snapshot. The previous [manifest](exercise-gif-production-manifest.json) preserves legacy positions, filenames and generation history. The new queue reconciles its IDs against 884 current catalog records and 11 Quick Workout-specific movements. Exact exercise IDs share assets across surfaces. Near matches remain separate pending technique and alias review. In particular, check the existing catalog variants for flat bench press, floor push-up and dumbbell hinge before reusing any candidate.

There are 48 evidence-backed priorities so far. The Quick Workout run covered 1,024 synthetic age × experience × focus × equipment profiles and 20 rotations per profile, or 20,480 outputs. It identified 41 distinct movements, with 38 appearing in the first 20 scenarios below. The run gives every equipment combination equal weight and uses ready inputs with a 30-minute budget. Actual user selection shares and completed-workout frequency remain unknown. The inventory holds 12 repository GIF candidates, nine with provisional identities and three rail assets under review.

### Rugby HQ first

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

## First production batch and handoff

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
