# Rugby HQ club coaching access

Launch card `launch-development-rugby-club-coaching`. Implementing contributor owns technical verification. Rashad owns production phone acceptance and distribution of the coaching credentials.

## Scope and boundaries

| Actor | Access |
| --- | --- |
| Verified platform administrator | Admin Home → Rugby club account setup. Create a club and shared staff username or replace its password. |
| Quinns coaching staff | Club sign-in → Rugby HQ → Coaching Admin. Add players, find their individual Rugby workspace, capture assessments, review evidence and save development priorities for that roster. Set the player team code and replace a player's private ID. Open Fitness and Nutrition with normal self-scoped data. |
| Club player | Club player sign-in using a private player ID and the coach's team code. Open and update that player's own Rugby HQ records and explore existing Rugby material. |
| Other club | Its own roster, assessment configuration and credentials. The server checks club membership on each targeted coaching request. |

The coach identity has the ordinary platform user role. The club routes grant narrowly scoped access to existing Rugby assessment and development services. Platform member CRM, community and marketing administration, operations, diagnostics, exercise management, Beast Mode policy preview and the Rugby acceptance checklist remain platform-admin tools. Fitness and nutrition access is scoped to the staff account's own workout and nutrition experience. Coaches share a staff identity, so the audit trail identifies the coaching account. Manual playbook curation stays with Rashad. This increment creates player records through the canonical user store. Connecting existing members to a roster and importing their historical assessments require a separate verified linking flow.

The [Rugby Coaching OS integration plan](../architecture/RUGBY_COACHING_OS_INTEGRATION_PLAN.md) calls for canonical identities and club membership. The existing Rugby team access workflow covers the original playbook and retired routes. This increment adds the roster authority to the existing backend and reuses the established capture, evidence review and priorities. PR #1591 concerns upper-body pull assessment planning and proceeds independently.

## Release and owner checks

1. As platform admin, use **Rugby club account setup** to create Dallas Harlequins (`quinns`) with the shared username `quinns-coaches` and a private password. Verify the displayed coaching sign-in link.
2. In a separate browser session, sign in on that link and open **Coaching Admin** from Rugby HQ. Confirm that the only staff tools shown are roster and player details, assessment capture, evidence review, development priorities, Fitness and Nutrition.
3. Set the player code. Add a test player and privately use that player's generated sign-in ID plus the team code in another session. Confirm the player arrives at their own Rugby HQ and the coach can see that athlete's saved evidence and capture results under the same name.
4. Open Fitness and Nutrition, then return to Coaching Admin. Refresh and confirm the roster is still there. Verify the coach's account is denied direct platform-admin access.
5. Replace the team code. Confirm the old player session is denied on the next server request and the same player can sign back in with the new code. Replace a private player ID if it needs to be reissued.

Coaching passwords and team codes are salted and hashed. Private player IDs are shown once and stored by hash. Changing a team code invalidates current player sessions on the next request, and changing the coaching password does the same for staff. The two credentials are set in their respective workspaces. No credentials or player data belong in Git or in a shareable link.

## Deployment and rollback

Deploy the static frontend and Node backend from the same reviewed merge. Verify both service commit identities, open the published club sign-in shell, and confirm the unauthenticated roster API denies access. Production credentials are provisioned separately in the authenticated administrator workspace. Record owner acceptance on the launch card after phone verification.

If rollback is needed, revert the merge via a rollback PR and redeploy both services. Preserve the club records in the backend's persistent OPS directory and athlete records in the canonical user store. Rollback removes club sign-in and coaching routes until re-release. Existing member login and Rugby behavior use their established paths. The club file store targets one backend writer on the mounted disk.

## Quinns activation and coach entry update

Rugby HQ and My Rugby HQ now offer **Coach sign-in** alongside regular member entry. For Dallas Harlequins, the club name is `DallasHarlequins` and its capitalization may vary. Existing club links still open the new form, and player links still use the player ID and team code. The owner can open Dallas Harlequins directly from Club account setup and continue creating future clubs there.

Production startup may apply a one-time salted password verifier from `RUGBY_QUINNS_COACH_VERIFIER`. It creates the canonical Quinns club when needed and otherwise retains its identifier, roster and player codes. It rotates existing coach sessions once. Later owner password changes survive restarts. Clear the deployment input after verified activation. Never include the verifier or password in the repository. For rollback, clear the deployment input and revert the release. The canonical club store retains the activated credential and all records for deliberate owner management.

Owner follow-up is to open Rugby HQ as a regular member, choose **Coach sign-in**, use the club name and private password, and verify **Coaching Admin** and the Quinns roster on the phone.
