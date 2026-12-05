# R3 resistance exercise review

Readiness card `launch-development-rugby-r3-resistance-review`. Implements the first resistance slice for R41/R47 in the [integration plan](master-intelligence-v1/SDLC_INTEGRATION_CLOSEOUT.md).

**Player-to-coach journey.** Use the existing registered familiar lower-body strength capture and save a Strength / Physical capacity priority against the same athlete's actual result. In Saved working priorities, open **Review resistance options**. Enter a session date, training experience and available equipment. Add known same-day training minutes and match dates if available. The existing catalog and Rugby relevance rules return saved references and alternatives from the strength menu.

The response identifies the current priority and evidence, catalog versions, readiness decision, and calendar proximity. A reported zero is distinct from unknown workload. The review requires a current captured record matching the registered local strength definition. For the known unmapped strength source, the read-only catalog comparison says source and procedure review are required. Corrected records, changed mapped sources and other domains are ineligible. A referral suppresses the options. No review is stored. There is no dose, plan, assignment or new readiness decision.

## Phone acceptance

1. Open a saved strength priority for an athlete who already has the matching familiar lower-body strength assessment.
2. Set a proposed date, choose experience and equipment, and review the results. Confirm the displayed options reflect those inputs and the catalog links open.
3. Run the review with workload blank, then with a known number. Confirm the screen distinguishes unknown from reported minutes and shows match proximity when dates are entered.
4. Switch athletes. Confirm the first athlete's preview clears.

Use genuine results for real athletes. The following fixture is for a designated test athlete. If a matching strength assessment has not been recorded, the missing prerequisite stays visible in the workflow. The release requires qualified review before any dose can be proposed and does not close all of R41 or R47.

## Mock strength assessment for testing

Use a designated test athlete and label the assessment and priority **TEST ONLY**. Keep synthetic results out of real athletes' records. The [automated browser scenario](../../scripts/acceptance-browser-rugby-same-athlete.js) uses disposable local storage.

1. In **Assessments and combines**, choose **Familiar lower-body strength test** under **Relevant framework assessment**. Reuse a registered procedure for this test if available. If setting up an isolated test environment, register **TEST ONLY — Lower-body strength** with the procedure note “Synthetic R3 fixture. Simulated barbell squat with a fixed movement range. No lift was performed.” Use the registered framework procedure rather than a generic physical test.
2. Save the assessment with these values.

   | Field | Test value |
   | --- | --- |
   | Date | Date of the test run |
   | Trial and result | Trial 1, 40 kg |
   | Pain | No (simulated) |
   | Position and role | 14, Wing |
   | Side, environment and pressure | Bilateral, Gym, Controlled |
   | Readiness | Normal (simulated) |
   | Conditions and procedure notes | TEST ONLY. Simulated gym setup and fixed squat range. No lift was performed. |

3. In **Development Priorities**, select the same test athlete, attach the saved strength assessment, and select **Strength → Physical capacity**. Use these working priority fields.

   | Field | Test value |
   | --- | --- |
   | Finding | TEST ONLY — review lower-body strength |
   | Reasoning | Check that the saved strength record opens resistance review. |
   | Alternative explanation | Technique could affect a real result. |
   | Retest plan | Use the same setup and movement range for a comparable retest. |
   | Exercise selection | Optional; leave blank for this manual test. |

4. Save the priority. In **Saved working priorities**, open **Review resistance options**. Choose a proposed date, **Intermediate** experience and **Barbell**. Leave workload and match dates blank and tap **Review options**.
5. **Pass:** Barbell Deadlift appears as a catalog reference and workload and match dates show as unknown. Uncheck Barbell and review again. Barbell Deadlift should no longer appear. If testing account separation, switch athletes and verify the previous preview clears.

Rollback is a reviewed squash revert of the feature and redeploy of both services. No migration or stored athlete data changes.

## Lower-body strength procedure and source review

**Decision for the available evidence:** The simulated 40 kg entry passed the owner’s phone preview checks. Its notes state that no lift was performed. It establishes software behavior only. A real local procedure, observed baseline, and qualified reviewer decision are still open. The preview presents exercise references and requires separate dose approval before R4 assignment. See the [phone acceptance evidence](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1549).

### Source findings

| Source | Applicability to the local test |
| --- | --- |
| [World Rugby Rugby Ready physical conditioning](https://passport.world.rugby/injury-prevention-and-risk-management/rugby-ready/physical-conditioning/) | Supports standardized physical assessment, context such as training and injury history, and individualized programme design. It provides general guidance. The exact local lift, repetition target, technique criteria, and interpretation still need a decision. |
| [Grgic et al., test–retest reliability of 1RM strength assessment](https://doi.org/10.1186/s40798-020-00260-z) | Provides context about repeatability for 1RM tests. A fixed-repetition, technique-limited local test has a different outcome and needs its own method review. |

### Proposed scope for the first qualified review

Use one familiar lower-body lift with a fixed repetition target and a repeatable setup under qualified supervision. Keep the result as external load in kilograms for the declared lift and completed repetitions. Record any actual or estimated 1RM distinctly. Interpret the result as a local baseline for that procedure. Eligibility, individual change thresholds, rugby performance transfer, and training dose require their own evidence.

| Decision area | Reviewer records |
| --- | --- |
| Actual method | Exact lift and variant, target and completed reps, accepted range and technique, equipment and load convention, warm-up, rest, valid-trial and stop rules, and supervision. A different lift or repetition target needs a distinct procedure definition. |
| Athlete and conditions | Intended population and training experience, test date, readiness and pain response, actual conditions, and the assessor's observations. Use a current readiness check-in for the authorization review. |
| Retest | What setup and execution must match, how to report trials, and what differences or missing evidence prevent comparison. |
| Decision | Reviewer, role and relevant qualification, decision date, local definition and version, sources, rationale, and decision `accept for descriptive use`, `revise`, or `insufficient evidence`. |
| Subsequent coaching decision | If the real assessment supports a strength priority, review current readiness, available equipment, workload and match schedule. Record the chosen exercise and variant, sets, reps, load or effort target, and coach approval against that same athlete and current evidence before using an R4 assignment flow. |

The current preview always requires procedure and source review. This worksheet records the evidence and decision still needed for one real procedure. It adds no approval record, runtime dose calculation, or assignment.

### First local procedure draft in Assessments

Open [Assessments and combines](https://milelefit.com/rugby-assessments.html?candidateId=lower_strength) as a verified admin. In the position assessment menu, choose **Familiar lower-body strength test**, then **Load 5-rep goblet box squat draft**. The button fills the existing registration form with **Goblet box squat · 5 controlled reps · v1**. For the actual local procedure, confirm the lift is familiar to the adult athlete and have the qualified reviewer specify the box height, equipment, warm-up, rest, and trial rules. After **Register procedure for capture**, choose the named procedure under **Test** and enter an observed result with the actual setup and valid repetitions in the notes.

The draft uses the existing `lower_strength` candidate and kilogram metric. Loading it changes only the form. Registration pins the local definition for descriptive capture and is separate from qualified procedure approval, a real baseline, an approved training dose, and R4 assignment.
