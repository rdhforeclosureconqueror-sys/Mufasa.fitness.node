# Rugby HQ: athlete journeys and requirements, version 1

Version: 1.2, 2026-12-01. Product owner: Rashad. Status: implementation-backed planning baseline; owner priorities and post-deployment experience acceptance remain open.

Source baseline: `2d88fb773c53edcc0d87c9e4b14954e08ec813a8` on main. Repository evidence is not production acceptance. This plan refines, rather than replaces, `rugby-hq-coaching-os-handoff.md` and the existing readiness cards.

## 1. Purpose and outcomes

Help a rugby athlete understand their role, establish a useful baseline, review development needs with an authorized coach, practice suitable activities, and eventually compare a valid retest. The marketing system should help the right person discover a verified capability and measure whether they receive value.

The first delivery outcome is deliberately smaller: a visitor reaches Rugby HQ, signs in or creates an account, opens the assessment workspace, saves one appropriate protocol-based record, and can reload that same record from their own account. Assessment capture is not proof of a coaching outcome, medical clearance, or verified performance improvement.

Working first audience: adult club rugby athletes. Dallas/Harlequins is initial context, not an endorsement or exclusive audience. This planning assumption does not add a software age gate or authorize youth data collection. Youth/parent workflows require a separate scoped decision.

## 2. Users and authority

| User | Intended capability | Current authority boundary |
| --- | --- | --- |
| Visitor | Understand the offer and choose an entry route | Public landing and learning content; private records require authentication |
| Athlete | Own profile, position preferences, assessments, recovery check-ins, learning and practice | Authenticated, server-owned account identity; structured assessment service also requires verified identity |
| Coach | Review assigned athlete evidence and explain next steps | A coach job title alone grants no API permission; reviewed Rugby admin services currently require verified admin/super_admin authority |
| Owner/admin | Configure tests/combines, review evidence and development priorities | Server-side authorization; owner human acceptance remains distinct from machine checks |
| Marketing roles | Assess aggregate opportunity evidence and propose bounded experiments | Advisory/simulated paths do not authorize publishing, contacting people, spending, or dispatch |

## 3. Capability inventory: what code actually supports

`PRESENT` means implementation found, not production verified. `PARTIAL` means a user journey or authority boundary is incomplete. `FUTURE` means an intended outcome, not an advertised live capability.

| Capability | Source of implementation | State / limitation |
| --- | --- | --- |
| Public introduction and entry links | `public/rugby.html` | PRESENT; public copy now distinguishes available capture/check-in tools from future individualized assignment; production acceptance pending |
| Authenticated player dashboard | `public/rugby-player.html`, `public/auth-navigation.js` | PRESENT; player and workspace guards now preserve the full destination; production acceptance pending |
| Club and free-text position | `public/rugby-records.js`, `src/routes/rugbyProfileRoutes.js` | PRESENT; profile save has server readback |
| Quick self-reported tests | Same files; `src/rugby/assessmentValidation.js` | PRESENT; stored in rugbyAssessments; not interchangeable with structured capture |
| Primary/secondary position and structured assessments | `public/rugby-assessments.js`, `src/rugby/assessmentCapture.js`, `src/routes/rugbyAssessmentCaptureRoutes.js` | PRESENT; protocol snapshots, context, corrections and retry IDs; stored in rugbyAssessmentPositions/rugbyAssessmentRecords |
| Recovery check-in | `public/rugby-checkin.js`, `src/routes/rugbyProfileRoutes.js` | PRESENT; match schedule unverified, conservative guidance; detailed recovery input rejected |
| Position/test education | `public/rugby-learning.html`, `public/rugby-positions/`, `public/rugby-assessment-guides/` | PRESENT; do not equate educational candidates with approved protocols |
| Playbook, simulator and Rugby IQ | `public/rugby-playbook-data.js`, `public/rugby-iq-quiz.js`, `public/game/rugby-hq/index.html` | PRESENT; IQ answers stay in page memory until restart/reload, not a durable athlete result |
| Athlete evidence review | `src/rugby/athleteReviewService.js`, `public/rugby-athlete-review.js` | PRESENT; admin-gated; no assigned stage or stage-change authorization from this review |
| Evidence-backed working priorities | `src/rugby/developmentPriorityService.js`, `public/rugby-development-review.js` | PRESENT; structured evidence supports priorities; saved priority does not prescribe training |
| Exercise/program review modules | `src/rugby/assessmentExerciseIntelligence.js`, `src/rugby/priorityProgramPreviewService.js` and related review modules | PARTIAL as an end-to-end product; a preview/module is not proof of an assigned athlete programme |
| Independent training assignment and comparable retest loop | Coaching OS handoff; gaps returned by athlete review | FUTURE/UNVERIFIED as a complete journey; requires explicit authority and live evidence |
| Campaign attribution and outcome learning | `public/wellness-campaign-links.js`, `src/services/wellnessCampaignReport.js`; marketing handoff | PARTIAL for Rugby; wellness aggregates count guest check-ins, not Rugby registrations, assessment activation or revenue |

### Two assessment paths: keep the meanings clear

1. Preserve quick self-report entry for compatibility. It writes `rugbyAssessments` and linked self-report events.
2. Use the protocol-based workspace as the proposed primary baseline path for development review. It writes `rugbyAssessmentRecords` with protocol/context snapshots.
3. Do not silently migrate, merge, duplicate, or relabel old records. `athleteReviewService` can expose both kinds; development priorities use current captured records. A quick self-report is not automatically usable as a structured development-priority reference.
4. Keep recorded-by-admin, self-reported, independently reviewed, and medically cleared meanings separate. An admin entry does not establish independent verification.

## 4. Journey register and acceptance requirements

Every row needs technical evidence AND the applicable owner/mobile experience check before it can be called complete. Unverified areas stay visible.

| ID | Journey / entry | User outcome and acceptance criteria | Remaining gap or next action |
| --- | --- | --- | --- |
| RQ-01 | Discover: campaign or direct visit -> `/rugby.html` | Understand current offer, audience and next action; all advertised claims map to verified capabilities | Baseline is now the primary action; updated copy and optional learning/game routes await production/owner acceptance |
| RQ-02 | Sign in/join -> exact Rugby destination | Existing session reused; signed-out visitor returns to the same allowed path/query/hash; temporary auth errors show retry; malicious external destinations rejected | Narrow Rugby registration return and full player return context implemented; local HTTP/behavior checks passed, browser/production acceptance tracked below |
| RQ-03 | Dashboard -> profile/position | Athlete can save and reload own club/position; structured primary/secondary preferences retain separate meaning | Explain distinction between general profile position and assessment position preferences; no forced duplicate onboarding |
| RQ-04 | Dashboard -> `/rugby-assessments.html` -> one baseline | Athlete selects an appropriate procedure, reads setup/stop guidance, records actual result/context, saves, reloads same record | Save/readback and explicit reload are implemented; malformed input, retry, account isolation and restart persistence verified locally; production/phone acceptance pending |
| RQ-05 | Baseline -> authorized coach/admin review | Own athlete identity and evidence retained; authorized reviewer sees source, procedure, uncertainty and gaps; other athletes cannot access records | Check both self and admin capture and distinguish recorded from independently reviewed |
| RQ-06 | Evidence review -> working priority -> exercise review | Priority references current same-athlete evidence and a reason; pain/HOLD/missing context remain visible; corrected evidence requires re-review | Establish a reachable role-appropriate next action; do not promise athlete self-service access to admin-only pages |
| RQ-07 | Player -> daily recovery check-in -> guidance | Save and reload account-scoped check-in; pain/injury concerns receive conservative guidance; unknown schedule remains unknown | Verify empty/returning states and readback after reload; do not enable detailed recovery collection as part of this work |
| RQ-08 | Player -> learning/playbook/IQ/game -> player | Read position guidance, attempt decision practice, understand feedback and return; practice score labeled temporary | Verify phone controls and round-trip navigation; no promise of saved IQ progress or match-validated score |
| RQ-09 | Coach-reviewed priority -> authorized programme -> athlete completion | Versioned programme, approved assignment, restrictions, prescribed-vs-completed evidence and audit trail | Later milestone; review existing programme/assignment modules before choosing a writer; never activate from a preview |
| RQ-10 | Baseline -> comparable retest -> review | Compare compatible protocol/unit/conditions; preserve source/date; explain incomparable results rather than invent improvement | Later milestone; require coach interpretation; no automatic stage progression from time elapsed |
| RQ-11 | Athlete -> optional private session request | Make an informed optional request; receive confirmed server record/readback and a clear next step | Trace shared private-session flow; request is not booked, paid or attended unless separately verified |
| RQ-12 | Campaign -> attributable activation -> aggregate learning | Approved context survives chosen entry/auth path; activation derived from successful durable assessment readback; no synthetic evidence counted as demand | New Rugby-specific integration required; unknown sources retained; consent policy and deduplication defined before persistent attribution |

## 5. First delivery slice: requirements before implementation

Scope: RQ-01, RQ-02, RQ-04 and the navigation portion of RQ-12. Athlete can go directly to learning or practice; baseline is the primary development route, not a compulsory medical/fitness test.

- Entry: public Rugby overview or an approved campaign link.
- Primary action: open the structured assessment workspace via canonical authentication.
- First value: save one appropriate baseline record and see it again after reload.
- Definition of success: verified save/readback of a structured assessment, not a page view, click, or client-side success label.
- No data case: explain how to choose a procedure; preserve access to learning and do not invent a result.
- Error case: actionable retry, preserved form input where feasible, no duplicates, no success claim after failed persistence.
- Privacy case: athlete cannot select another athlete to bypass admin authority. Campaign reporting never exports measurements, readiness, symptoms, names, emails or private notes.
- Phone case: Rashad checks signed-out and signed-in entry, reading the procedure, input, save, reload, and return on iPhone after deployment.
- Excluded: new scoring system, new bot architecture, auto-assigned programmes, multiplayer changes, payment changes, automatic outreach, detailed recovery, or record migrations.

## 6. Marketing contract

Proposed message: "Understand your rugby development: learn your role, record a baseline, and review your next step." Treat this as draft copy until the relevant user route is accepted. Avoid claims of guaranteed speed gains, medical clearance, national-team equivalence, durable IQ tracking, or club endorsement.

Marketing roles use the existing governed Scout -> Analyst -> Experiment/Economics/QA/Learning architecture. Existing wellness attribution can inform the implementation, but its selectors and event definitions are not generic Rugby analytics.

Define these stages separately: reached (provider evidence), visited (authorized measurement), registered (server account creation), baseline saved (server-owned structured record), reviewed (authorized reviewer action), returned (separate session under a defined window), coaching requested (saved request). Never report them all as conversions or infer revenue from a request.

Proposed pilot primary metric: unique eligible athletes with a first durable structured baseline saved within a defined campaign window. Deduplicate by server-owned athlete identity within the pilot, not by clicks or request IDs alone. Secondary metrics: signup-to-baseline completion, repeat use, and authorized review completion. Rates require a defined denominator and observation window; if those are unavailable, report counts and limitations only.

Before persisting attribution, resolve consent, retention, campaign/athlete linkage and the reporting access policy. Navigation-only allowlisted context can be implemented independently. Unknown/direct sources stay unknown/direct; missing or declined attribution does not block the athlete's core action. Model scores and synthetic tests cannot establish live demand. Any public post, outbound message or spending still requires explicit authorization.

## 7. Milestones and scope control

| Milestone | Deliverable | Exit evidence |
| --- | --- | --- |
| M0: reliable planning foundation | This requirements baseline; Scout evidence concern preserved; handoff CI watches its dependencies | Regression tests, workflow configuration inspection, readiness evidence, reviewed PR; plan owner review remains open |
| M1: first athlete value | RQ-01/02/04 plus navigation context; entry -> verified baseline readback | Automated journey and negative checks, production deployment evidence, owner iPhone checklist |
| M2: coach feedback | RQ-03/05/06 with explicit source and permissions | Athlete/admin separation, evidence correction/re-review, owner coach workflow acceptance |
| M3: sustained athlete use | RQ-07/08/11 round trips and truthful explanations | Save/reload/error checks, phone acceptance, request readback |
| M4: measured pilot | RQ-12 durable, authorized aggregate activation reporting | Approved measurement contract, source provenance, deduplication, aggregate readback; outreach separately authorized |
| M5: progression loop | RQ-09/10 programme assignment and comparable retest | Explicit coach authority, readiness restrictions, completion/retest evidence and separate acceptance |

Keep one active implementation slice. Before coding, attach requirement IDs, readiness board/card, affected files, checks and rollback. A new idea enters the backlog unless it fixes an active acceptance failure. It must not silently extend the current milestone.

Change process: record the request, why it helps the user, affected requirement IDs, dependencies, data/permissions impact, acceptance checks, and what moves out or later. Increment the plan version and update the change log. Routine implementation choices stay within existing authorization; new outbound campaigns, spending, sensitive collection, migrations and changed product promises require the corresponding explicit decision. A merged plan is not a fabricated human-acceptance record.

## 8. Verification map and current evidence

Local checks on 2026-11-30: 31 Scout/Analyst/handoff tests passed after two new failure cases reproduced the original handoff defect. A separate 53-test baseline passed for auth navigation, Rugby workspace return, structured capture/full-XV capture, development priorities, recovery privacy and IQ logic. These checks are not a full real-browser journey or a production test.

| Requirement | Existing technical checks to reuse | Additional evidence needed |
| --- | --- | --- |
| RQ-02 | `test/auth-navigation.test.js`, `test/rugby-workspace-navigation.test.js` | Complete registration return and campaign context through actual entry path |
| RQ-04/05 | `test/rugby-assessment-capture.test.js`, `test/rugby-assessment-capture-full-xv.test.js`, `test/rugby-assessment-capture-ui.test.js`, `test/rugby-athlete-review.test.js` | Browser entry/save/reload; deployed persistence and iPhone input |
| RQ-06 | `test/rugby-development-priorities.test.js`, `test/rugby-assessment-exercise-intelligence.test.js` | Reachable authorized coach review and athlete-facing next step |
| RQ-07 | `test/rugby-recovery-privacy.test.js`, `test/rugby-checkin-validation.test.js` | Returning athlete/readback journey on production |
| RQ-08 | `test/rugby-iq.test.js`, `test/rugby-original-playbook.test.js` | Phone gameplay/feedback/return and clear temporary-score expectations |
| RQ-12 | `test/marketing-bot-scout-analyst-handoff.test.js`; wellness attribution tests as prior examples | Rugby-specific navigation, consent/durable linkage, activation counting and reporting tests |

Record each flow as NOT_RUN, FAIL, or TECHNICAL_PASS with dated evidence; keep owner/device acceptance separate. Never convert all rows to PASS because a unit-test suite passes. Failed flow evidence includes last successful step, first failing boundary, expected/actual result, and next action. Automated checks must not send messages, spend money, or write real athlete records.

## 9. Decisions still open, with working defaults

- Primary development entry: structured baseline workspace; keep quick self-report available and clearly labeled.
- First audience: adult club players; all positions supported by existing menus, no new compulsory battery.
- Coaching authority: current verified admin boundaries; expansion to delegated coach roles is a separate authorization task.
- Campaign measurement window and retention: not selected; no persistent Rugby attribution until defined.
- Public claims: only accepted reachable capabilities; source presence alone cannot authorize claims.
- Programme/retest: later milestones; existing module inventory does not establish a live assignment loop.

These defaults let technical work proceed without inventing missing product decisions. Rashad can revise them using the scope-change process.

## 10. Rollout, rollback and learning

The M0 foundation PR (#1512) changed an advisory script, its tests, CI triggers, readiness definitions/evidence, and planning documentation. That foundation did not change athlete pages, schemas or production data. The M1 changes and rollback are described in section 11. Technical verification is local/CI; deployment and human acceptance must be recorded separately. For a squash merge, revert the squash SHA in a rollback branch and open a reviewed PR. For a merge commit use `git revert -m 1 <merge-SHA>`. Re-run the relevant checks; redeploy if the deployed revision changed. No database rollback is required for this slice.

For each future milestone record the exact released revision and service, migrations/data consequences if any, rollback procedure, and post-deployment checks before merging. Do not merge dependent UI/runtime changes ahead of required owner acceptance of the preceding slice.

Study connection: Planning = requirements above. Design = routes, identities, stores and boundaries. Development = smallest missing connection. Testing = requirement-specific evidence. Deployment = recorded release. Maintenance = actual feedback updates the next version of the plan.

## 11. M1 execution record

Implementation slice: landing primary baseline action and Join/Sign in links; safe navigation-only campaign context on marked Rugby links; narrow registration return to the two public Rugby application entry pages; full player return path/query/hash; structured-baseline instructions and read-only history reload with explicit empty/error states. Existing quick self-report data and coach authority remain separate. No persistent attribution or training assignment was added.

Local evidence: 50 behavior/service tests passed, plus a real HTTP integration test covering account creation, idempotent save, isolation and readback after restarting the application against the same disposable storage. Chromium could not launch locally (missing executable payload; download denied by the environment). The new Rugby first baseline journey workflow runs the committed real Chromium script against a disposable backend in CI; its first run (46562993928 on commit 6c9c4f494d7af61beb19400475a96088ca6191df) passed all nine browser steps, including actual registration, reload persistence, member isolation, readback failure/recovery, round trips and mobile/desktop layout bounds. Final-head CI remains recorded in the PR. An unrelated auth form inventory test also fails on unmodified main because push-up-release.html and visitor-dashboard.html contain additional password forms; this remains a separate backlog concern.

Owner acceptance after deployment:

- Open `/rugby.html` and find Start my baseline, Sign in and Join free.
- Create an account or sign in and return to the assessment workspace rather than the general trial page.
- Read the selected procedure, then record an appropriate real result.
- Save and confirm the success message; reload the page and confirm the same result.
- Use Reload saved results, return to Rugby HQ, and reopen assessments without signing in again.
- Check the process on iPhone; report the first failing step and any confusing wording.

Release rollback: revert this slice's squash SHA in a reviewed PR and redeploy frontend/backend to the resulting revision. No schemas or existing records are migrated. Saved structured records remain compatible with the previous implementation. The changed login return is limited to Rugby paths; other registration destinations retain their existing behavior. Human visual/device/UX acceptance stays open.

## 12. Current-main impact and M2 integration evidence

See [the M2 impact and handoff](RUGBY_HQ_M2_IMPACT_AND_HANDOFF.md) for the 30-commit comparison after M1. The new journal uses the same canonical user store with separate workout records and existing trial/membership entitlement. A full-application HTTP contract now traces baseline -> authorized review -> saved working priority, then verifies journal coexistence, isolation, evidence correction/re-review and restart persistence. No new runtime behavior or coach-facing flow is shipped by that contract.

M1 remains technically implemented with owner/device acceptance separate. M2 backend integration is supported by executable evidence; the next runtime gap is preserving an authorized reviewer's selected athlete between capture, evidence review and priority screens. Keep the original milestones: do not replace structured assessment evidence with workout totals or add journal/camera/marketing work to this slice.

## Change log

- 1.2 (2026-12-01): audited current workout-journal additions, established cross-system HTTP evidence for existing M2 services, and specified the next same-athlete navigation slice. No dependent user-facing release or human acceptance claimed.
- 1.1 (2026-11-30): implemented the M1 entry/registration/navigation/reload slice; added isolated HTTP and browser verification plus the owner checklist. End-to-end production acceptance remains open.
- 1.0 (2026-11-30): established capability inventory, twelve journeys, five delivery milestones after the foundation, acceptance mapping, marketing measurement boundaries, and scope-change process. Preserved existing implementations and unverified states.
