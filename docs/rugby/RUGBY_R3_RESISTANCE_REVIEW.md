# R3 resistance exercise review

Readiness card `launch-development-rugby-r3-resistance-review`. Implements the first resistance slice for R41/R47 in the [integration plan](master-intelligence-v1/SDLC_INTEGRATION_CLOSEOUT.md).

**Player-to-coach journey.** Use the existing registered familiar lower-body strength capture and save a Strength / Physical capacity priority against the same athlete's actual result. In Saved working priorities, open **Review resistance options**. Enter a session date, training experience and available equipment. Add known same-day training minutes and match dates if available. The existing catalog and Rugby relevance rules return saved references and alternatives from the strength menu.

The response identifies the current priority and evidence, catalog versions, readiness decision, and calendar proximity. A reported zero is distinct from unknown workload. The review requires a current captured record matching the registered local strength definition. For the known unmapped strength source, the read-only catalog comparison says source and procedure review are required. Corrected records, changed mapped sources and other domains are ineligible. A referral suppresses the options. No review is stored. There is no dose, plan, assignment or new readiness decision.

## Phone acceptance

1. Open a saved strength priority for an athlete who already has the matching familiar lower-body strength assessment.
2. Set a proposed date, choose experience and equipment, and review the results. Confirm the displayed options reflect those inputs and the catalog links open.
3. Run the review with workload blank, then with a known number. Confirm the screen distinguishes unknown from reported minutes and shows match proximity when dates are entered.
4. Switch athletes. Confirm the first athlete's preview clears.

This test uses existing genuine records. If a matching strength assessment has not been recorded, the missing prerequisite stays visible in the workflow. The release requires qualified review before any dose can be proposed and does not close all of R41 or R47.

Rollback is a reviewed squash revert of the feature and redeploy of both services. No migration or stored athlete data changes.
