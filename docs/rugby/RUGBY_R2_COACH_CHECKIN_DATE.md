# Rugby R2 dated coach check-in review

Readiness card `launch-development-rugby-r2-coach-checkin-date`. This is a bounded readback step under R34 in the [integration plan](master-intelligence-v1/SDLC_INTEGRATION_CLOSEOUT.md). The existing verified-admin Athlete Review displays the date that accompanies the server's readiness status, explains the reason in plain language and includes both in read-aloud. With no usable check-in date, the view explains the status without substituting today's date. Changing athletes clears the previous result while the coach selects or loads another record. The existing review payload, evaluator and recording path supply the evidence.

## Owner report and remaining check

Rashad confirmed that his saved check-in appeared on his player (pilot) page and did not appear on the other page he checked. The athlete selected on the other page is unconfirmed. Same-athlete coach readback remains pending phone verification.

The full-application HTTP contract now compares the player status, reason and date to the authorized coach’s result for the exact same athlete. It separately checks that a second signed-in athlete cannot read the first athlete’s check-in through either flow and verifies the date survives restart. This is isolated technical evidence.

## Phone acceptance

1. From the coach view, open Athlete Review and select the athlete whose check-in is already visible on My Rugby HQ.
2. Open the review and compare the displayed check-in date and status with the player profile.
3. Switch athletes and verify the prior date disappears. Return to the original athlete and verify its date reappears.

This covers dated readback. Comparable trends, coach feedback records and programme review remain open under R34.

Rollback is a reviewed squash revert and frontend redeploy. There is no API or data change.
