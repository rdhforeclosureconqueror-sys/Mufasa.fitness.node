# Rugby HQ post-combine workout templates

The coach selects a position job and ranks the reviewed combine findings that matter for that job. Rugby HQ uses those findings to select prebuilt workout templates for the player’s unit, starting level and season. The first increment is a tested internal selector and template library. It belongs to R3 in the [Rugby integration plan](master-intelligence-v1/SDLC_INTEGRATION_CLOSEOUT.md).

## Decision rules

1. Select one job from the [XV position map](RUGBY_POSITION_JOB_ASSESSMENT_MAP.md). The position supplies the eligible assessment menu and the backs or forwards variation. The coach can select and order the assessments for the job without removing other tests from the combine.
2. Use a current, qualified finding from the named protocol and version. Record whether the assessment is the job’s existing guide or additional evidence the coach linked to the job. Store the reason for the connection alongside the reviewed priority when wiring the coach flow. A time or weight alone does not identify which part of the job needs work.
3. Select the lane from the finding. Speed, acceleration, braking and power can have a field block with an optional gym block for supporting physical capacity. A reactive finding uses a field mini-game and tracks the decision separately from the movement. Role skills such as scrum, lineout and tackle go through the appropriate supervised coach review. The starter templates use only non-contact activities.
4. Set the starting level for each priority. Beginner emphasizes control and simple cues. Intermediate starts with balance or stability and adds familiar resistance or a decision when appropriate. Advanced can propose a more challenging task or lift after the coach verifies competency. The selector checks equipment, catalog difficulty and exclusions before proposing exercise blocks.
5. In-season, take the first two compatible priorities in the coach’s order and show a two-working-set target for gym exercises. The coach can lower or defer the work for match timing, readiness and team load. Off-season, use the coach’s selected findings and leave volume for coach review. A field session combining speed and repeat-effort work puts the faster work ahead of the fatiguing block. Match-week placement and actual dose are separate coach decisions.
6. Retest the same assessment under comparable conditions and observe the position job again. Preserve HOLD and REFER and defer stale, unreviewed or unrelated evidence. Keep progression, assignment and changes in load under coach control.

| Finding | Example of what the draft contains |
| --- | --- |
| Wing chases in the correct lane but loses ground in straight-line running | A chase-run block for the field and an optional posterior-chain gym block. An eligible intermediate gym draft can include single-leg glute bridge preparation and dumbbell Romanian deadlift. |
| Wing changes direction adequately in a planned task but reacts late to the runner | **Cover two gates**. The runner chooses an exit and the defender mirrors the route without contact. Score the choice and movement separately. A planned 505 result by itself cannot open this lane. |
| Forward needs better braking before reloading | A planned stop-and-reload lane on the field, with a squat-pattern gym block if it fits the qualified finding and equipment. |
| Forward has a documented lower-strength gap related to an assigned job | A beginner draft can use bodyweight squat and trunk control. An intermediate draft can propose a dumbbell squat to a bench. An advanced draft can propose a barbell deadlift with compatible equipment and a reviewed starting level. The same field job still needs observation. |

The first template library covers acceleration, top speed, braking and planned change of direction, reactive agility, power, lower strength, upper push and pull, repeat effort, conditioning, and movement control. Jobs requiring other field skills return the relevant development menu for coach review. The bands reflect coach-selected task competency. The library can propose alternatives and exercise order, with no assigned load or field volume. The two-set target is the owner’s starting policy for the in-season template.

References for the design are [World Rugby positional and conditioning demands](https://passport.world.rugby/conditioning-for-rugby/introduction-to-conditioning-adult/game-demands/game-demands/implications-for-conditioning-training/), [open and closed agility tasks](https://passport.world.rugby/conditioning-for-rugby/advanced-conditioning-for-rugby-pre-level-2/gamespeed/agility-sample-training-session/) and [speed programming and recovery](https://passport.world.rugby/conditioning-for-rugby/advanced-conditioning-for-rugby-pre-level-2/gamespeed/periodisation-and-programming-of-speed/).

## Field drill catalog and coach review

The [field drill catalog](../../data/rugby/full-xv-assessments/field-drills.v1.json) defines 22 references and matching GIF filenames. The selector reuses the registered sand ladder, cone and acceleration identities. Provide confirmed session resources separately from gym equipment. For Rashad’s Vitruvian Park setup, the coach can select a grass field session, bring cones and a flat ladder, and add inspected sand or a gentle slope when available. The venue is a coaching scenario, with current access and conditions checked on site.

| Reviewed finding | Suggested field or capacity work | Retest |
| --- | --- | --- |
| Late tracking before a tackle | Attacker-led tracking without contact. Add in-in, out-out or lateral ladder footwork as preparation. The sand ladder requires both sand and a ladder. | Same tracking cues and space. Record the first decision and movement execution separately. |
| Unstable approach or foot placement | Controlled approach, stop and reload. Use a single-leg squat, single-leg hop to balance or two-foot lateral jump as capacity work where the level fits. Progress to single-leg lateral bounding or a pistol squat only after the coach reviews the preceding movement. | Repeat the same approach and stop task, then observe the same tackle stage under the approved progression. |
| Confirmed force-production or body-control gap | Standing broad jump, single-leg broad jump after hop-and-hold control, or an unloaded bear crawl. A mild levee crawl needs a checked slope. A weighted-vest crawl requires the advanced level and explicit vest availability on level ground. | Compare the same capacity test and separately review the tackle stage. |
| Slow ground-to-feet reload | Bodyweight burpee with a controlled ground-to-feet transition. Burpee to tuck jump is an advanced option after the base movement and landing control. | Repeat the same reload task and observe readiness for the next play. |
| Planned cut, reactive agility, or first-step speed | Use cone brake-cut-exit for planned movement, a moving cue such as Cover Two Gates for reaction, and straight field mechanics for sprint speed. Sand cone and sand acceleration are optional practice settings. | Retest the original field surface and protocol. Record ladder rhythm and errors alongside the field result. |

Coach-reviewed tackle stages narrow the drill menu. Connection and wrap stay in qualified tackle coaching. These drills are non-contact supporting work. The selector checks starting level, resources and exclusions. It offers progression references for coach review. It selects no loads, jump volumes, field doses or progression on its own.

GIF IDs follow the catalog filenames. Existing exercise IDs are linked when the movement matches. The controlled single-leg lateral bound has its own identity because its pause and balance requirement differ from the existing continuous bound. Production and publication follow the pause in [PR #1579](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1579).

See [World Rugby’s tackle tracking guidance](https://passport.world.rugby/injury-prevention-and-risk-management/tackle-ready/the-five-stages-of-tackle-ready/1-tracking/) and [reactive agility session examples](https://passport.world.rugby/conditioning-for-rugby/advanced-conditioning-for-rugby-pre-level-2/gamespeed/agility-sample-training-session/).

## 21-day SAQ challenge

The [SAQ section](../../public/rugby-saq.html) is accessible from Rugby HQ and the signed-in player dashboard. It gives each day one ladder pattern and one cone drill, grouped into foot control and braking, acceleration and planned cuts, and application and retest. Technique and easy days fit around match and practice loads. Partner-cue days have a planned solo alternative. Day 1 and Day 21 use the same check for clean ladder rungs and controlled cone exits on both sides. The challenge is educational and uses references in the existing field drill catalog.

Each day starts with dynamic lower-body preparation or a moving Warrior I and Warrior II flow. Both start with easy movement and finish by rehearsing the first ladder pattern and cone route. Practice days offer low pogo hops for athletes already comfortable with them. Easy, technique, and check-in days use low-impact mobility. Repeat the same warm-up option on Days 1 and 21. The sequencing follows [World Rugby’s warm-up guidance](https://passport.world.rugby/conditioning-for-rugby/conditioning-for-female-rugby-players/movement-skills-warm-ups-and-screening-tools/warm-ups/).

Each session runs warm-up, ladder, ground-based single-leg balance, then cones. Progress from stands, reaches and step-and-stick toward hop-and-hold and lateral bounding when appropriate. Split-lunge switch jumps are an optional coach-checked progression from stepping lunges. Easy days remain grounded. Day 1 and Day 21 reuse the same single-leg check as well as the same warm-up and field setup.

For a Tuesday start, the coached pre-practice sessions are Days 1 and 3, 8 and 10, and 15 and 17. The suggested 15-minute split is 5 warm-up, 3 ladder, 3 balance and 4 cones, with up to 5 extra minutes for feedback or rest. Other days can be done independently. Bring both check-ins and a completion record for coach confirmation. The coach will announce the reward.

Verify both entry links, all 21 daily cards, keyboard and mobile layout, and the comparison instructions before release. Readiness card `launch-development-rugby-saq-challenge`. Revert the SAQ increment to remove the section and its entry links. The page has no athlete records or assignment writes.

## Coach suggestion and one-step review

After recording an assessment, open the existing Development Priorities link for that athlete. The page proposes next steps from the latest current result for each assessment and recorded context. Observed movement issues can suggest a control review. A raw time or weight suggests checking the baseline and its connection to the job. Reported pain or a referral directs review to the concern first. Numeric development tiers, workout dose and athlete assignment require the later qualified review flow.

Choose **Use suggestion and save** to save the shown working priority in one step. Choose **Edit suggestion** to put the same draft and supporting record into the existing form, or fill out the form independently. The server still checks that the evidence belongs to the current athlete and has not been corrected. A saved suggestion leaves the suggestion list and appears in the priority history.

Phone acceptance uses one athlete with a saved result and another athlete for isolation. Verify the suggestion appears without a save, the direct action saves and reads back, editing preserves the linked assessment, and switching athletes clears the previous suggestions. Revert the PR to roll back the suggestions. Saved working priorities use the existing record format and remain readable. Readiness card `launch-development-rugby-coach-suggestions`.

## Prioritization and the shared session draft

The suggestion list puts safety concerns first. For comparable observations, the direct assessment named by the recorded position job leads supporting assessments. The page shows why it suggested the item. The latest capture resolves repeated tests on the same date and trial. A record ID does not break ties between distinct assessment types. Coach-confirmed order continues to control the workout draft, including the two-priority in-season limit.

The selector builds one shared session across reviewed priorities. Repeated exercises and drill options keep their assessment links and appear once. A bodyweight movement explicitly shared with preparation stays in preparation when the draft also includes a loaded main movement of the same pattern. Technique-only stages show a coach action when no suitable drill is registered.

The complete canonical exercise library is searched for gym variants that match the template movement pattern and equipment, experience level, exclusions, and usable coaching cues. Reviewed starters come first. Matching catalog options are available for review and as fallbacks when starters are excluded. Field work uses the registered drill catalog, with environment and resource rules. A rated draft uses the approved reference rules below. Assignment remains a separate coach action.

## Validate the 1–2–3 development ratings

An approved reference must match the position job and assessment protocol version. The review supplies the same current, comparable evidence and matching test method. Numeric references define the unit, direction, two tier boundaries and a documented uncertainty margin. A result whose uncertainty reaches a boundary stays unrated. Observation references can map reviewed coaching states to tiers for that specific job. Missing or conflicting references leave the rating open. HOLD and REFER still stop the draft.

The selector places **1 · Main focus** before **2 · Build**. For equal tiers it keeps the coach’s chosen order. **3 · Maintain** appears separately as an optional maintenance review and consumes no improvement slot. Ratings change the order and purpose of the work. The existing profile level still selects exercise difficulty and the coach still decides training dose and assignment.

Executable scenarios are in [the post-combine rating tests](../../test/rugby-post-combine-development-rating.test.js). The fictional flanker times of 2.21, 2.02 and 1.88 seconds produce 1, 2 and 3 under the test reference. A result of 2.09 seconds stays unrated. The scenarios also test a high-is-better strength result, broad-jump power, a separate balance observation, a wing’s two improvement slots plus maintenance, missing or unapproved references, changed methods, wrong evidence and readiness holds.

The numeric thresholds are synthetic fixtures. To rate a real measurement, the production rule needs a benchmark for the job, population and registered test method. Until then, the coach review shows the physical result as a baseline. See [World Rugby’s conditioning needs analysis](https://passport.world.rugby/injury-prevention-and-risk-management/rugby-ready/physical-conditioning/).

## Cover multiple position jobs with two priorities

The coach’s Development Priorities page shows the attack and defence jobs for each recorded position. The position map has 150 job rows. Of those, 142 have an existing position-compatible assessment guide, while eight retain their job-specific observation cues for a coach to record on the field. One guide can support several jobs. An assessment captured against one job appears as a possible connection for the others until the coach confirms a separate link.

The internal across-jobs selector combines compatible work from current, reviewed job findings for one position. It checks every pair of candidate blocks, favoring coverage of the most Tier 1 jobs, then the most Tier 1 needs, then the most distinct jobs overall. It uses direct assessment links as a tie-breaker. Each suggestion lists the jobs, assessments and evidence it uses. Maintenance, other eligible choices and findings that need review remain visible in the result.

In the wing scenario, a shared reaction block supports closing the edge and tracking a wide runner. A speed block adds kick-chase coverage. First-step maintenance remains optional. Different tackle stages keep their own work. See [the across-jobs scenarios](../../test/rugby-post-combine-across-jobs.test.js).

The authorized Development Priorities page now builds the draft from current coach-recorded field observations. The default connections are the position job’s own assessment guide and the specific supporting links in `post-combine-observation-reference.v1.json`. For example, both wings can use attacker-led tracking for edge defence and the approach to a tackle if the coach recorded each job separately. The [World Rugby tracking guide](https://passport.world.rugby/injury-prevention-and-risk-management/tackle-ready/the-five-stages-of-tackle-ready/1-tracking/) supports this pre-contact connection.

The versioned Milele Fit rubric maps assisted execution to Main focus, independent execution under controlled practice to Build, and independent execution under live pressure to Maintain. The registered local method, observed conditions, and exact job are shown alongside the tier. Published guidance supports the job and assessment choices. The tiers describe the local coaching rubric. Unsupported methods, athlete self-reports and immature observations remain review items. Contact observations require reported qualified supervision, demonstrated prerequisites and a compatible contact level.

The initial preview uses an in-season, introductory template without assuming gym or field kit. The coach can use a proposed block or adjust its working-priority draft before saving. Saving uses the existing evidence checks. It records the coach’s priority and has no training assignment or readiness writes.

## Delivery and acceptance

For the supervised field pilot, record the athlete’s actual job and practice conditions in Assessments and combines. For attacker-led tracking, record the late or incorrect first read separately from a loss of control after a correct read. Leave it unclear when the evidence cannot separate them. The draft keeps the urgency tier and adapts the drill and retest to that observation. World Rugby’s [tracking guidance](https://passport.world.rugby/injury-prevention-and-risk-management/tackle-ready/the-five-stages-of-tackle-ready/1-tracking/) discusses decision-making, approach and movement as distinct contributors to tracking.

In Development Priorities, select a match-critical job only when the team has one for this review. A supported Main focus for that job wins ahead of broader coverage. Lower-tier work on that job still ranks behind confirmed Main focus needs. The optional choice applies only to the open review and position. Baselines that could change the order are visible above the draft. A linked 40 m sprint baseline for a wing’s chase shows straight-line speed and leaves the chase decision and an unsubstantiated numeric tier open.

For each pilot athlete, save a working priority with the coach’s observation and chosen practice block. After the block, record athlete feedback on what was clear or difficult in the existing coach note or working-priority review. Repeat the same assessment setup when feasible and record the new result separately. Compare the original and later **job observation, urgency, and chosen work** so disagreements identify the rubric, ranking, or template that needs revision. Relevant practice measures include correct first choice and stable exit for tracking, and arrival in the assigned lane for a support-role drill. A drill result and the later job observation answer different questions.

- Implementation is `src/rugby/postCombineTemplateReview.js` and the versioned library is `data/rugby/full-xv-assessments/post-combine-templates.v1.json`. The selector shares the existing job map, combine definitions, catalog and retest references.
- The existing authorized coach flow uses current same-athlete evidence and stored readiness. The coach reviews actual match context, workload and dose before using the work. R4 governs assignment and its transactional controls. The qualified local resistance procedure and benchmark are still pending. See [R3 resistance review](RUGBY_R3_RESISTANCE_REVIEW.md).
- Accept the first release when a coach can select a real wing job and a forward job, review why the correct field and gym blocks were chosen, change season or starting level, and recover a comparable retest. Repeat hold, referral, changed evidence, athlete-switch isolation and approval checks in the connected flow.
- GIF production and upload discovery are paused in [PR #1579](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1579). Resume after coach-reviewed post-combine workouts are available, using the approved exercise IDs and drill examples to advance the queue.
- Rollback is a reviewed revert of this increment across frontend and backend. Saved working priorities retain the existing record format.

Readiness card `launch-development-rugby-post-combine-templates`. Coach template quality and connected-flow acceptance require human review.
