# Push-Up Mastery Level 0 Starter Pilot

Planning reference is [PUM-01 draft PR #1586](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1586). Rashad directed the first sprint to proceed with written instruction while media and exercise links are prepared separately.

## Scope and data

My Fitness and My Rugby HQ link to the same private course, with a matching return route. The existing auth runtime and `userStore` own identity and persistence. The course stores the current baseline and its Level 0 workout logs in `pushUpMasteryLevel0` on the existing member record. Each session retains its setup, actual amounts and baseline timestamp. The course log is separate from the independent Journal ledger and from verified coach assessments. The UI displays the latest 20 workouts and the full session count.

Starter targets vary with the member's baseline. The course includes wall, shorter-range kneeling and full-range kneeling options, written technique, three workouts and a description of future graduation. The pilot starts with conservative targets. Coaching and participant feedback should guide later progression. Media links, formal graduation, leaderboards and prizes are subsequent work.

## Controlled release and rollback

The backend flag `ENABLE_PUSH_UP_MASTERY_PILOT=true` and a comma-separated `PUSH_UP_MASTERY_PILOT_USER_IDS` limit access to approved existing accounts. The frontend shell and navigation links can be published with the feature off. The course API rejects non-cohort accounts, regardless of route. Course responses are private and non-cacheable. Both pilot services need version checks after deployment, followed by owner phone testing. Validate the cohort through the established configuration workflow. No account IDs belong in source.

Disable the backend flag to stop access while preserving course data. If rollback of the shell or navigation is required, revert the release commit through a reviewed PR and redeploy both affected surfaces. There is no storage migration. Keep records on the existing user store and verify that Fitness, Rugby HQ and Independent Journal still work.

## Owner phone acceptance

1. Open My Fitness, choose Push-Up Mastery and read the assisted push-up lesson.
2. Save a kneeling or wall baseline. Check that workouts A, B and C are available, each with different movements and specific targets.
3. Enter actual amounts in a test workout, save, and refresh. Check the displayed workout, exact amounts and setup. Confirm the next workout advances and the challenge stays locked.
4. Return to My Fitness. Open Push-Up Mastery from My Rugby HQ using the same account and confirm the same baseline and workout appear. Test return to My Rugby HQ.
5. Switch to a separate approved test account and confirm its progress starts empty. A signed-in account outside the cohort must receive an unavailable message. An unsigned session should offer sign-in.

Readiness card `launch-development-push-up-mastery-level-0` tracks implementation, test evidence and owner acceptance. Physical-device and coaching acceptance belong to authorized human reviewers.
