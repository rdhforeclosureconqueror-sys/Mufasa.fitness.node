# FM-03 · Push-Up Championship release control

Baseline main and healthy frontend/backend on December 16 were `18f8394bc598ca2c866abe2c45771d0cb28097f7`. This document describes a candidate. Deployment and owner acceptance are pending.

## Authority and access

The existing arena session supplies identity. The server snapshots membership before awaiting delivery. Only accepted evidence enters the private attempt store. In My Competition Results, administrators follow Administrator verification, match **both** Member ID and submission ID against the email and attachment, review the recording and confirm an integer from 0 to 10,000. The first verified count and attribution persist. A repeat with another count must conflict. Review order never decides ties.

The full accepted population is evaluated before pagination. Only verified, consenting, currently paid competitors with a compatible qualifying attempt are ranked. For each account keep the highest official count, then earliest submission, then stable internal attempt ID. Apply the same ordering across accounts. Return only rank, participant-approved random alias, official count and UTC submission date. No private account fragments, email or evidence. Withdrawal takes effect on the next read. The legacy weighted and XP boards remain separate.

A rank allows **consideration** only. Immediately before any award the administrator must recheck current paid access, qualifying performance, verification, consent, ranking and applicable rules. No payment is initiated. The private video agreement grants no publication rights. Only validated branded exports can be distributed.

## Billing evidence and limits

The earlier service treats trialing as access and records invoice status without successful payment time. The no-card trial and the main community trial also use different fields. Existing checkout refused payment during a trial while embedded Stripe sessions actually requested zero additional trial days. The candidate offers explicit immediate payment in existing checkout, preserves the no-card trial if checkout is abandoned and uses the existing frontend publishable-key setting. Confirm owner agreement and test in approved Stripe test mode before release.

Use server trial start and expiration instants. The candidate compares invoice paid time through the exact expiration instant, inclusive. Confirm whether a later payment on that local calendar day is allowed. Keep holds on uncertain reinstatements until the owner resolves lapsed membership. Never infer eligibility from current membership for historical attempts.

Private `pushup-payment-proof.json` in the persistent data directory stores qualifying signed invoice evidence by invoice ID. An authenticated server lookup of the current subscription can recover its latest invoice for preexisting subscribers. Arrival time never replaces paid time. Evaluate immutable trial windows against that ledger on each read. Missing proof stays private. The implementation inherits single-writer file storage. Do not enable concurrent writers without coordinated persistence.

## Release controls

1. Verify the exact reviewed head and CI, recheck main and record the squash SHA. Verify both deployment identities, health, changed assets, unauthorized denial and private cache headers. Compare protected record counts and known test results before and after without copying private data to the PR.
2. In a regression, stop new competition writes and preserve the current data directory and backups. Branch from current main with `git switch -c rollback/fm03 origin/main`. Run `git revert <FM03-squash-SHA>`, review the diff, run the competition and billing suites, push the rollback branch and merge the reviewed PR. For a merge commit use `git revert -m 1 <merge-SHA>`. Never force-push or restore a stale data snapshot over newer records.
3. Redeploy both services. Verify health and service identities, prior arena and original delivery, and retained verification, consent history and billing proof. Reconcile invoices during the rollback interval before re-enabling standings. A code revert does not cancel subscriptions or undo charges.

## Owner checklist

Each item in every row is **NOT VERIFIED** for FM-03. Only the authorized owner records PASS or FAIL after deployment. Use controlled test billing for conversions.

| Account or flow | Checks |
| --- | --- |
| Paid | Sign in, arena, 60 seconds, review, submit, pending result, sign out and back, persistent pending count, administrator count, private by default, opt in, check name/count/date/rank, withdraw, check removal, restore, share branded video. |
| Trial | Sign in, record and submit, recover verified result, check deadline, deny standings/rank/rewards, brand and share, return with recording intact. |
| Timely | Start authorized trial, submit, verify, pay by cutoff, opt in, check the same performance enters standings. |
| Late | Submit and verify on trial, expire, pay late, check original remains private, record again, verify and consent, check new run qualifies. |
| Free | Enter, record, submit, receive verified result, deny standings/rank/rewards, distribute branded copy. |
| Administrator | Receive email, match identifiers, review evidence, verify count, check result and standings, retry identical count, reject conflict, exclude unpaid users. |
| Navigation | RDH round trip, arena round trip, submission to results, standings and back, locked view to membership or challenge, branded share and return, participant verification denial. |
