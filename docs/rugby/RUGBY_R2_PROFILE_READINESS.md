# Rugby R2 player profile readiness

Readiness card `launch-development-rugby-r2-profile-readiness`. This increment addresses the player-facing portion of R23 in the [Rugby integration plan](master-intelligence-v1/SDLC_INTEGRATION_CLOSEOUT.md). It is independent of the deferred stopwatch procedure review.

My Rugby HQ displays the result of the existing stored check-in evaluation below My profile. The read route uses the authenticated athlete's saved check-ins and returns only the status, reason and relevant date. It uses the same server day and evaluator as coach review. Missing or stale check-ins show Hold, a reported pain or injury flag calls for review, and an ordinary saved check-in still requires review. The status loads separately from the profile form and refreshes after a verified check-in save.

Owner phone acceptance recorded December 3, 2026. Rashad reported saving a check-in, refreshing My Rugby HQ and seeing the dated Coach review needed status. The screenshot shows the saved date and status. This pass covers the player save and refresh flow for #1544.

Phone acceptance: Open My Rugby HQ and check the status under My profile. Confirm it still appears after reload. If you have a genuine daily check-in to log, save it and confirm the status reflects the stored check-in. A second account should see only its own status. Do not enter a fabricated check-in or change a real result to test another status.

Rollback is a reviewed squash revert and redeploy of both services. The status route is read-only and introduces no migration or data to roll back.
