# FM-03 · Push-Up Championship release control

Baseline main and healthy frontend/backend on December 16 were `18f8394bc598ca2c866abe2c45771d0cb28097f7`. The original candidate controls and checklist are retained below as historical scope; the December 17 closure checkpoint records the subsequent release and owner acceptance.

## December 17 closure checkpoint

The product owner explicitly accepted the final seven physical checks on deployed release `32c04780b87ca683361d09869d2fc58f7ea1b13c` and directed closure of FM-03 and transition to FM-04. See [PR #1674](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1674). Both production services reported the release live. The earlier elevator and dependency changes are retained.

| Final timing correction check | Owner-reported result |
| --- | --- |
| Record and submit a 60-second attempt | PASS |
| Administrator evidence email | PASS |
| Create and play branded video | PASS |
| Approximately 60-second branded duration | PASS |
| Download branded video | PASS |
| Social sharing | PASS |
| Return to RDH | PASS |

Automated evidence: [run 50180112710](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/actions/runs/50180112710), 163/163 tests, real Chromium interrupted export 59.990833 seconds, zero production dependency audit findings; all four associated workflows passed. [CLI-generated readiness evidence artifact](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/actions/runs/50180112710/artifacts/17173833908) records technical validation before the final phone test. This document records attributed owner feedback, not an authenticated readiness UI mutation. The broader original owner checklist below is retained; live billing and all ranking/consent/rejoin variants are not individually certified by these seven checks. Security inventory #1677 and rendering PR #1676 remain separate. No billing or data changes in this documentation increment.

Rollback for a demonstrated regression: reviewed revert of the applicable squash commit, redeploy both services and preserve attempts, evidence and billing proof. FM-04 is now the active delivery priority.

## Authority and access

The existing arena session supplies identity. The server snapshots membership before awaiting delivery. Only accepted evidence enters the private attempt store. In My Competition Results, administrators follow Administrator verification, match **both** Member ID and submission ID against the email and attachment, review the recording and confirm an integer from 0 to 10,000. The first verified count and attribution persist. A repeat with another count must conflict. Review order never decides ties.

The full accepted population is evaluated before pagination. Only verified, consenting, currently paid competitors with a compatible qualifying attempt are ranked. For each account keep the highest official count, then earliest submission, then stable internal attempt ID. Apply the same ordering across accounts. Return only rank, participant-approved random alias, official count and UTC submission date. No private account fragments, email or evidence. Withdrawal takes effect on the next read. The legacy weighted and XP boards remain separate.

A rank allows **consideration** only. Immediately before any award the administrator must recheck current paid access, qualifying performance, verification, consent, ranking and applicable rules. No payment is initiated. The private video agreement grants no publication rights. Only validated branded exports can be distributed.

## Billing evidence and limits

Rashad approved voluntary early payment, the Dallas calendar cutoff and restoration on paid reactivation. Checkout requires explicit monthly authorization. Cancellation, failure and abandonment leave the original no-card trial available through its existing expiration. A successful checkout screen alone does not qualify a performance.

Policy `push_up/60s/v2` snapshots server trial start, exclusive trial access end and the first midnight after the final day with trial access in America/Chicago. Only attempts submitted during trial access can convert. For a trial ending at 2 pm Dallas time December 9, a successful payment at 11:59:59 pm December 9 qualifies. Midnight December 10 is late. A later webhook can establish an earlier payment using the provider timestamp. Expired trial runs and free runs remain private even after reactivation.

On a lapse, hide eligible performances and suspend reward consideration. On resumption under the same account, restore previously qualifying performances even with a different subscription ID. Recheck current payment, verification and per-attempt consent. Never infer past eligibility from present membership. Preserve withdrawn consent.

Stripe sandbox checks on December 16 covered creation of an embedded checkout session and a separate test-card subscription. Stripe rejected the prior embedded UI name and accepted `embedded_page`. Retry the older name only on an explicit parameter rejection. Both paths request automatic tax and billing location. A $19.99 monthly software fixture returned $0 tax with `not_collecting` and no active registration. The subscription was canceled after testing. A local replay of the paid invoice verified payment proof, conversion, deduplication, persistence and rejection of test evidence in production mode. The hosted customer journey and deployed webhook still require verification.

Before enabling live checkout confirm the intended standalone merchant, product tax classification, tax settings and any applicable registrations. Test results do not determine tax obligations. Never use an unrelated entity or create a live registration from a business address.

Private `pushup-payment-proof.json` in the persistent data directory stores qualifying signed invoice evidence by invoice ID. An authenticated server lookup of the current subscription can recover its latest invoice for preexisting subscribers. Arrival time never replaces paid time. Evaluate immutable trial windows against that ledger on each read. Missing proof stays private. The implementation inherits single-writer file storage. Do not enable concurrent writers without coordinated persistence.

## Release controls

1. Verify the exact reviewed head and CI, recheck main and record the squash SHA. Verify both deployment identities, health, changed assets, unauthorized denial and private cache headers. Compare protected record counts and known test results before and after without copying private data to the PR.
2. In a regression, stop new competition writes and preserve the current data directory and backups. Branch from current main with `git switch -c rollback/fm03 origin/main`. Run `git revert <FM03-squash-SHA>`, review the diff, run the competition and billing suites, push the rollback branch and merge the reviewed PR. For a merge commit use `git revert -m 1 <merge-SHA>`. Never force-push or restore a stale data snapshot over newer records.
3. Redeploy both services. Verify health and service identities, prior arena and original delivery, and retained verification, consent history and billing proof. Reconcile invoices during the rollback interval before re-enabling standings. A code revert does not cancel subscriptions or undo charges.

## Owner checklist

The original account-specific checklist is retained for follow-up. Do not infer all these checks from the final seven accepted timing-correction checks above. Only the authorized owner records human PASS or FAIL in the readiness UI. Use controlled test billing for conversions.

| Account or flow | Checks |
| --- | --- |
| Paid | Sign in, arena, 60 seconds, review, submit, pending result, sign out and back, persistent pending count, administrator count, private by default, opt in, check name/count/date/rank, withdraw, check removal, restore, share branded video. |
| Trial | Sign in, record and submit, recover verified result, check deadline, deny standings/rank/rewards, brand and share, return with recording intact. |
| Timely | Start authorized trial, submit, verify, pay before Dallas midnight, opt in, check the same performance enters standings. |
| Late | Submit and verify on trial, pass Dallas midnight, pay late, check original remains private, record again, verify and consent, check new run qualifies. |
| Free | Enter, record, submit, receive verified result, deny standings/rank/rewards, distribute branded copy. |
| Administrator | Receive email, match identifiers, review evidence, verify count, check result and standings, retry identical count, reject conflict, exclude unpaid users. |
| Rejoin | Lapse, confirm removal, resume payment, check eligible runs return while expired trial and withdrawn results stay private. |
| Navigation | RDH round trip, arena round trip, submission to results, standings and back, locked view to membership or challenge, branded share and return, participant verification denial. |
