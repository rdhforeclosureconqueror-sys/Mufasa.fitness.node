# Push-Up Mastery Level 0 Starter Pilot

Planning reference is [PUM-01 draft PR #1586](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1586). Rashad directed the first sprint to proceed with written instruction while media and exercise links are prepared separately.

## Scope and data

My Fitness and My Rugby HQ link to the same private course, with a matching return route. The existing auth runtime and `userStore` own identity and persistence. The course stores the current baseline and its Level 0 workout logs in `pushUpMasteryLevel0` on the existing member record. Each session retains its setup, actual amounts and baseline timestamp. The course log is separate from the independent Journal ledger and from verified coach assessments. The UI displays the latest 20 workouts and the full session count.

Starter targets vary with the member's baseline. The course includes wall, shorter-range kneeling and full-range kneeling options, written technique, three workouts and a description of future graduation. The pilot starts with conservative targets. Coaching and participant feedback should guide later progression. Phase 1 adds verified graduation into the bilateral Level 1 course. Media links, challenge scoring and prizes follow separately.

## Controlled release and rollback

The signed-in course is open when the account allowlist is empty and the course flag is unset or enabled. If configured, `PUSH_UP_MASTERY_PILOT_USER_IDS` restricts course access to those accounts. Explicit `ENABLE_PUSH_UP_MASTERY_PILOT=false` pauses the course. Course responses are private and non-cacheable. Both pilot services need version checks after deployment, followed by owner phone testing. Validate the cohort through the established configuration workflow. No account IDs belong in source.

Disable the backend flag to stop access while preserving course data. If rollback of the shell or navigation is required, revert the release commit through a reviewed PR and redeploy both affected surfaces. There is no storage migration. Keep records on the existing user store and verify that Fitness, Rugby HQ and Independent Journal still work.

## Owner phone acceptance

1. Open My Fitness, choose Push-Up Mastery and read the assisted push-up lesson.
2. Save a kneeling or wall baseline. Check that workouts A, B and C are available, each with different movements and specific targets.
3. Enter actual amounts in a test workout, save, and refresh. Check the displayed workout, exact amounts and setup. Confirm the next workout advances and the challenge stays locked.
4. Return to My Fitness. Open Push-Up Mastery from My Rugby HQ using the same account and confirm the same baseline and workout appear. Test return to My Rugby HQ.
5. Switch to a separate approved test account and confirm its progress starts empty. If a cohort is configured, an account outside it receives an unavailable message. An unsigned session should offer sign-in.

Readiness card `launch-development-push-up-mastery-level-0` tracks implementation, test evidence and owner acceptance. Physical-device and coaching acceptance belong to authorized human reviewers.

## Phase 1. Verified Level 0 graduation and Level 1 course

The member submits the valid reps from an observed 60-second kneeling test. The assigned trainer opens the participant in Trainer Workspace and verifies clean continuous performance and full-plank readiness. The trainer can approve both checks or give specific feedback for another attempt. The server retains submitted attempts and their decisions on the participant record. The optional Level 0 review remains independent of direct Level 1 entry and the separate bilateral training record. The Level 1 course includes written coaching, a baseline, scaled A/B/C workouts, history and graduation practice.

The graduation flag is enabled by default. Optional Level 0 review uses an existing active trainer-to-participant assignment. Set `ENABLE_PUSH_UP_MASTERY_GRADUATION=false` to pause reviews while preserving both training levels and their data. Revert Phase 1 if code rollback is needed. If both phases ship in a single squash, disable the Phase 1 flag for a Phase 1-only rollback, or revert the release commit for a full rollback.

### Combined phone acceptance continuation

6. With the participant signed in, expand **Level 0 graduation** and submit a designated test result. Confirm pending status.
7. Sign in as the assigned trainer, open the same participant in Trainer Workspace and select **Review Push-Up Mastery graduation**. Send one coaching note for another attempt. On the participant account, refresh graduation status and confirm the note appears.
8. Submit a second test result. Verify approval requires both checks. Approve as the assigned trainer, then refresh the participant view and open Level 1.
9. Save a distinct Level 1 baseline and workout. Reload and verify the new record, then open Level 0 and verify its original history. On a second signed-in participant account, confirm its separate Level 1 history starts empty.
10. Review release evidence for both cards. Owner phone acceptance is distinct from the trainer approval made on designated test data.

Phase 1 readiness card is `launch-development-push-up-mastery-level-1`, dependent on the Level 0 foundation. Rashad requested one phone verification session covering both phases.

## Open entry and recorded Level 1 graduation

Members choose optional Level 0 or direct Level 1. Level 2 eligibility comes from an approved recorded graduation and never from a baseline, workout history, or an optional Level 0 assessment. Practice both arms during Level 1. One continuous unedited 60-second clip must show the full body, a timer, both arms used and a valid switching format. Alternate after each valid rep or switch after five valid reps. Staff check floor depth, controlled lockout and torso, and a stance no wider than shoulder-width. No fixed rep minimum applies beyond clean reps on both arms.

The member submits a watchable YouTube or Vimeo link through the course. Staff-only is the default. Opt-in community sharing shows the video link and attempt details to signed-in reviewers, without returning the account ID in the community response. The community route requires at least one peer review before staff approval. The staff route can proceed directly. **Admin Home → Push-Up Graduation** opens the final review queue. The member can withdraw a pending entry to remove its link from the queues. Video hosting and its sharing permissions remain on the chosen provider. The platform logs only the human decision, without pose scoring. Approved displays Level 2 eligibility. Advanced training pages and challenge scoring are separate.

### Additional phone acceptance

1. Sign in and start Level 1 directly. Save a Level 1 baseline and check that Level 2 eligibility remains unavailable.
2. Submit a designated, unedited video as staff-only. Confirm it stays out of the community queue and appears in Admin Home for a second authorized account.
3. Use another designated attempt for opt-in community review. Verify one peer member can respond once, and eligibility stays locked until Milele Fit staff approval. Confirm that withdrawal removes a pending shared clip.
4. As staff, watch the matching full clip and either return it with feedback or verify the requirements. Refresh as the member and confirm the status and feedback.

Use `ENABLE_PUSH_UP_MASTERY_GRADUATION=false` to pause review queues and new review writes. Pending withdrawals remain available. Set `ENABLE_PUSH_UP_MASTERY_PILOT=false` to pause training access as well. Reverting the reviewed release requires no storage migration.
