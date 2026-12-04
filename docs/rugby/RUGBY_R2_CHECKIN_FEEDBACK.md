# Rugby R2 coach feedback on a saved check-in

Readiness card `launch-development-rugby-r2-coach-checkin-feedback`. This is the feedback part of R34 in the [integration plan](master-intelligence-v1/SDLC_INTEGRATION_CLOSEOUT.md), following Rashad's owner-reported #1545 pass.

A verified admin opens Athlete Review, selects an athlete with a saved basic check-in, and can explicitly share feedback with that athlete. The server pins each feedback entry to the exact stored check-in version. The athlete can read the note under My profile, below the current check-in status. A replaced check-in preserves old feedback in storage and displays only feedback for the current version. The save does not authorize training, alter the readiness evaluator or collect detailed recovery metrics.

## Phone acceptance

On December 4, 2026, Rashad reported that all R2 phone tests passed. This closes the owner acceptance of #1547’s released check-in feedback flow: coach share and readback, athlete readback after refresh, and separation when switching athletes.

1. In Athlete Review, choose the correct athlete and find Feedback for this check-in.
2. Share a real follow-up and confirm it appears after reopening the review.
3. Open My Rugby HQ as that athlete, refresh, and look for the same note under Coach feedback on your check-in.
4. Use a second account or switch athletes in Athlete Review to check that the first athlete's feedback stays scoped to them.

Rollback is a reviewed squash revert and redeploy of frontend and backend. There is no schema migration. Existing feedback entries stay stored and are ignored by the previous runtime.
