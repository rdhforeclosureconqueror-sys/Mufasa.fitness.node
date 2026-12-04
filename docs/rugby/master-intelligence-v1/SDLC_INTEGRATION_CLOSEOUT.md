# Rugby master intelligence integration closeout

Audit date: December 1, 2026. Inspected main `15d132eee2d66553a371cbf20ea004a717da37a3`. This is the execution index for finishing the recovered Rugby integration under the [development delivery contract](../../project-management/DEVELOPMENT_CONTRACT.md). It complements the existing [53-item roadmap](ROADMAP.md); it neither resets that checklist nor declares the entire Rugby system complete.

## Purpose and completion definition

Turn the recovered coaching material into traceable, useful athlete and authorized-coach journeys. The intended chain is:

Athlete identity and consent → dated assessment with procedure and source → authorized review → explained working priority → suitable exercise/program options → explicitly authorized plan → recorded execution and response → comparable retest and coach-reviewed change.

The information library is an input to this chain. A recovered identifier, specification, passing pure evaluator or merged PR is not proof that the full chain works. Preserve existing fitness and Rugby services, independent journal records and the distinction between observed capacity, technical execution, decision quality, exposure and independently verified evidence.

The integration is finished only when each in-scope capability has approved meaning/source limitations, a real consumer and persistence/authorization contract, appropriate tests, deployed-version evidence, authorized owner/user acceptance and a maintenance owner/next action. Explicitly defer unsupported claims or capabilities rather than silently fabricating them. No universal score, automatic medical clearance, automated progression, new campaign or commercial commitment is authorized by this audit.

## Where we are now

| Layer | Evidence at the inspected baseline | What this establishes and what remains |
| --- | --- | --- |
| Recovered source coverage | registry-index has 780 ACR identifiers plus 20 master records; all 800 pointers re-resolved to the exact source rule_id in this audit | Identifier recovery is complete; independent course/protocol validation and canonical interpretation are not |
| Master semantics | mapping_audit records 19 divergent master meanings; 40 qualified statements grouped into 13 proposed principles; canonical_semantics_approved=false | Wording variants are preserved; no authority to select disputed meanings or numerical rules automatically |
| Archive transfers | Manifest records 12 knowledge documents, 16 Activate payload files, 22 Backs payload files and 13 introductory-conditioning originals/redactions | Transfers have prior audit evidence; supporting protocols/narratives, numbering and architecture reconciliation still have explicit gaps |
| Source-use ledger | utilization-registry has 800 mapped rows; every row runtime=unverified; four archived package entries also runtime-unverified | The baseline ledger accounts for sources and policy mentions; it does not prove all rules are active or that no source-derived code is used |
| Athlete capture and education | world-bridge-server installs assessment routes; assessmentCapture/fullXvCapture and learning pages exist; 15 positions/29 candidate definitions | Capture, provenance/corrections and education exist; candidate definitions and self-report do not establish scoring approval or participation clearance |
| Authorized review and priorities | Startup installs athlete review and development-priority routes; storedReadiness, competencySummary and assessmentExerciseIntelligence are called | Saved records can support review and working priorities with canonical exercise references; trainingAuthorized and automaticPrescription remain false |
| Programme preparation | priorityProgramPreviewService, coachProgramReview, exactAssignmentCandidate and assignmentTransactionPlan exist with tests | Internal reviewed pieces exist; these factories are not installed by the inspected production startup as a complete draft→approve→assign flow |
| Policy/database work | Policy preview is read-only and uses an isolated ledger; PostgreSQL policy/program stores and migration/rehearsal workflows exist | Source implementation/rehearsals are distinct from verified production commissioning; this audit did not inspect production DB configuration or backup/restore |
| Journal coexistence | Existing full-application HTTP contract checks baseline→review→priority, then journal logging, correction and restart | The tested stores coexist; workout IDs cannot substitute for assessment evidence or authorize training |
| Original checklist | 30 checked and 23 unchecked out of 53 original rows | Historical checklist status, not a current percentage of end-to-end product readiness; later checkpoints do not close every composite original criterion |

The old 614 recovered / 166 missing figures in the manifest's original acr section describe an earlier transfer. incremental_recovery and the current registry account for all 780. The old unresolved-gaps list must not be used to request already recovered identifiers again. Supporting evidence gaps remain real.

## Software Development Life Cycle view

**Software Development Life Cycle** is the full name of SDLC: planning, design, development, testing, deployment and maintenance. The phases repeat for each bounded increment.

| Phase | Existing work | Remaining closure work |
| --- | --- | --- |
| Planning | Recovered source registry, original requirements, 53-item roadmap and athlete journey plan | Link each remaining criterion to a capability, owner/role, dependency, evidence and explicit scope decision; resolve disputed semantics without guessing |
| Design | Policy specs, candidate protocols, evidence/persistence contracts and existing engines | Pin trusted source/protocol/policy versions through review, assignment, execution and retest; map actual runtime boundaries and reuse |
| Development | Capture, educational guides, review, priorities, stored readiness and internal program/persistence pieces | Complete the missing connected journeys; reconcile domain interfaces rather than create replacement engines |
| Testing | 328 selected tests passed in this audit, including recovered prototypes and current service/HTTP boundaries | Each remaining journey still needs its own acceptance, failure/concurrency/privacy checks and appropriate CI; pure tests are not field validation |
| Deployment | Prior component releases and deploy evidence are recorded in earlier PRs | Verify actual runtime flags, data roles, backups, rollback and versions for each new integration; no all-rules activation switch |
| Maintenance | Source-use ledger, append-only/corrected records and readiness evidence mechanisms | Record source/rule→consumer→test→release trace, evidence freshness, stale-review/retest behavior and owner feedback after every release |

## Ordered completion packages

These are planning packages, not a new task database. Use the canonical readiness CLI to map/reuse/start each actual implementation card. Scope technical work to one bounded increment; Rashad owns product decisions and phone acceptance, and qualified protocol/domain review must not be impersonated by machine approval.

| Package | Scope and dependency | Exit evidence |
| --- | --- | --- |
| R0 reconciliation — this change | Join the current code, original roadmap and source-use evidence; retain original criteria | Pointer audit, actual component trace, current tests, complete mapping of 23 unchecked original rows, reviewed merged documents; no runtime activation |
| R1 same-athlete review journey — next Rugby runtime increment | Assessment capture → selected authorized athlete review → working priority → same athlete capture; reuse existing routes/stores | Real-auth HTTP and browser round trip, invalid/unavailable/cross-athlete selection denied without silent fallback, correction/reload behavior, deployed phone acceptance; preserve M1 tests already reported by owner |
| R2 trusted evidence and protocol closure | Depends on R1 for connected UX; validate selected domain procedures, versions, source limits, independent review, readiness/privacy and baseline/retest comparability | Trace record→procedure→qualified review→working finding; stale/corrected/cross-athlete data fail closed; no independent verification or field transfer inferred from a save |
| R3 bounded prescription/domain integration | After relevant R2 evidence: reconcile conditioning, resistance, gamespeed and nutrition with existing engines; prioritize one domain/use case | Pinned reviewed options/dose and alternatives; workload/calendar constraints, known versus missing exposure and explicit domain acceptance; no guessed benchmarks or automatic progression |
| R4 authorized plan lifecycle and commissioning | Reuse existing canonical programme/policy/transaction stores; relevant R2/R3 evidence and existing production migration/authorization prerequisites | Draft→coach review→explicit authorization→atomic idempotent assignment→execution→comparable retest; preserve previous plan, stale version rejection, restart/concurrency, verified production role/TLS/backup/rollback evidence where applicable |
| R5 integrated release and maintenance | Per-domain acceptance through R1–R4, with unresolved source questions explicitly excluded or resolved | Actual source/consumer/test/release trace, security/privacy review, deployed versions, authorized owner acceptance, regression monitoring and reproducible rollback; update original checklist only when entire stated criteria hold |

Source/semantics and archive reconciliation can proceed alongside descriptive R1 work. Do not require approval of all 800 sources before fixing a navigation journey that does not score or prescribe. Conversely, R1 is not evidence that R2–R5 are complete. Existing source-based restrictions remain intact.

R1 is the next Rugby implementation, not an instruction to abandon the dedicated-fitness F1 already planned in the shared delivery register. Those increments share journal/auth boundaries and must preserve each other's contracts. This user-requested R0 audit organizes the Rugby backlog; it does not silently reprioritize all other systems.

## Every unchecked original milestone has a closure destination

R01–R53 below refer to stable ordinal positions in the original 53-row checklist, excluding later checkpoint appendices. Their original wording and check states remain authoritative. All 23 unchecked rows are covered here; none are checked merely by mapping them.

| Original row | Remaining criterion | Package and required evidence |
| --- | --- | --- |
| R08 | Canonical master semantics, triggers/actions/exceptions/tests | R2/R3: qualified interpretation of divergent variants; versioned accepted semantics and tests; retain unresolved clauses |
| R10 | Supporting narratives, protocols and references | R2: source inventory with fidelity/provenance and explicit unresolved items; no re-request of already recovered identifiers |
| R13 | Activate/Beast Mode and Backs architecture reconciliation | R2–R4: source→existing consumer map, acceptance and archive manifests; preserve safety precedence |
| R16 | Resource 04 identity and conditioning reconciliation | R2/R3: establish numbering if needed, retain known course identity, source overlap and consumer trace |
| R17 | Independent evidence/course protocol verification | R2/R3: qualified source/method/cohort review before numerical rules become operative |
| R20 | Repository/CI safety tests and malformed/conflicting input audit | R2/R5: local prototype tests now rerun; retain full audit/CI and relevant runtime failure-path evidence before closure |
| R23 | Profile plus trusted safety | R2: profile consumer must read server-owned safety/evidence; evaluator tests alone do not close integration |
| R26 | Immutable plans, calendar and trusted safety | R4: existing stores/guards plus integrated actual-date, concurrency, retry and trusted-evidence tests |
| R30 | Movement protocol/reasoning/safety before scoring | R2/R3: capture already exists; interpretation, remaining reasoning and validated scoring criteria still required |
| R32 | Injury definitions, exposure/cohort completeness, privacy/medical workflow | R2/R5: authorized descriptive-data contract and missing-data treatment; no diagnosis or invented cohort denominator |
| R34 | Recovery privacy/safety/trends/feedback/programme review | R2/R4: reuse storedReadiness; prove dated comparable records and authorized feedback loop |
| R36 | Nutrition Lab/trusted safety/fueling/feedback reconciliation | R3: actual nutrition interface and data/permission trace; logged intake is not expenditure, recovery or clearance |
| R39 | RHIE/contact/limiting-factor/progression reconciliation | R3: existing conditioning engine plus verified definitions, inputs and measured-domain acceptance |
| R41 | Resistance/library/competency/force-velocity/microcycle/progression | R2/R3: reuse catalog and 21 development domains; explicit eligibility and dose, no competency from volume |
| R43 | Gamespeed/SAQ/exposure/phase/simulator interface | R3: separate decision quality, execution and exposure; simulator outcome alone is not physical capability |
| R46 | Advanced programme/authorization/longitudinal monitoring | R2/R4: trusted dated evidence, policy pinning, explicit writer authority and plan lifecycle acceptance |
| R47 | Existing production-engine reconciliation | R3/R4: map each chosen requirement to a canonical consumer and avoid duplicate scoring/prescription |
| R48 | Runtime architecture/contracts/controlled integration | R1–R4: startup route and write-boundary trace, actual controls and role access; partial enabled capture is not blanket activation |
| R49 | Privacy/referral/anti-doping/authorization safeguards | R2/R5: appropriate policy/source review and role/privacy tests; this audit does not approve policy claims |
| R50 | CI/integration/regression/review | R5 and each package: applicable current-head checks with recorded limitations; 328 local passes cover only the inspected subset |
| R51 | Rollback/deployment configuration | R4/R5: actual affected services, state/schema consequences, production preflight and recoverable rollback |
| R52 | Approved merge/source/deployment verification | R5 and each runtime package: verify both code and actual deployed service versions; docs merge is not full integration |
| R53 | Authorized live Rugby acceptance | R5: real role/athlete journey, phone acceptance, observed limits and rollback readiness; no machine human sign-off |

## Source use and evidence maintenance

The existing utilization-registry remains the source accounting authority. Its current runtime-unverified rows are deliberately unchanged. Before upgrading any source's use claim, record the exact qualified identifier/version, interpreting policy, runtime consumer and entry route, affected user capability, relevant test, release/version, owner/domain acceptance when needed and limitations. A broad import or policy mention is not rule-level evidence. Do not mark 800 rows integrated because a package imports one evaluator.

Manifest top-level runtime_activation=false remains a prohibition on blanket recovered-rule activation. Component enabled_in_startup fields and actual startup imports establish specific connected functions. These two levels must not be flattened into either all active or all unused. Do not treat historical flags or ci_pending fields as a current live operational status feed.

## Current verification and limits

- Re-resolved all 800 registry source pointers and confirmed exact rule_id; no missing/duplicate identifier found.
- Original checklist recounted: 53 rows, 30 checked, 23 unchecked. No original checkbox changed by this audit.
- 328 selected local tests passed with zero failures/skips: all recovered prototype test files plus source-use coverage, assessment capture/Full XV, review, priorities/competency/exercise linkage, stored readiness, coach/trusted evidence, program preview/draft/candidate and full-application review/journal coexistence.
- No production DB connection/migration, remote deployed-version audit, new browser/device test, course-source approval or global rule activation was performed. Prior owner baseline persistence/session reports remain attributed evidence with remaining checklist criteria carried forward.
- Documentation/readiness changes only. Rollback is a reviewed revert of the squash SHA; no athlete data, schema, access policy or customer screen changes.

Next contributor update, December 2: R1 merged #1531 with verified deployment and nine passing browser scenarios; owner phone acceptance remains open. The independent [R2 10 m sprint source/protocol audit](R2_SPRINT_PROTOCOL_SOURCE_AUDIT.md) now maps the first source-to-consumer path and identifies procedure/comparability gaps. Its documentation does not complete R2 or approve protocols. Continue the bounded R2 contract in that audit, retain R1 acceptance as a dependent-release prerequisite, and preserve Fitness F1, the original roadmap and runtime-unverified source accounting.

December 3 current increment: R1 owner-reported acceptance and Fitness F1 are preserved; Admin Home #1534 is live and owner reports it good. R2 procedure capture/read-only comparison #1533 is live but its separate phone acceptance is not inferred. The next independent R2 slice is [assessment definition/source context](../RUGBY_R2_ASSESSMENT_SOURCE_CONTEXT.md) in existing authorized athlete review. It binds current 10 m capture definitions to exact qualified related references without promoting any source-use row or approving a method. Qualified procedure/source review and persisted comparison review remain future R2 closure, with appropriate owner dependencies. Original53 criteria and23 unchecked rows are unchanged.

December3 continuation: owner reports all five #1537 source-context checks passed; editable report marked PASS. #1539 now preserves server-generated source context on new working priorities, flags corrected evidence/changed or unavailable mappings and leaves legacy priorities unbackfilled. Merge3dfd449,48 local tests, six CI workflows,14 browser scenarios and both production version/health/assets/auth-denial checks passed. New priority-context phone acceptance remains pending. This is partial R2 traceability only; #1533 comparison phone acceptance, qualified procedure/source interpretation, all23 original remaining criteria and800 runtime-unverified source rows are preserved.

December 3 owner follow-up. On December 3, 2026, Rashad reported that all phone checks in the #1539 saved-priority handoff and the separate #1533 comparison handoff passed. This is attributed owner feedback for those handoffs. Formal readiness verification and qualified method review remain pending. The [review packet](../RUGBY_R2_10M_PROCEDURE_REVIEW.md) defines the evidence needed to advance both remaining review decisions. The earlier pending entries describe the release handoff before the owner replied.

### Current R2 checkpoint after #1542

R2 remains the active stage for the 10 m assessment. The owner-reported #1541 phone pass covers saving a working note, reopening it and clearing it when switching athletes. The [10 m reviewer worksheet](../RUGBY_R2_10M_PROCEDURE_REVIEW.md#reviewer-worksheet) is ready for a decision on one actual timing setup. The next planned milestone is to document that setup and obtain the qualified procedure/source decision, then record a comparability review for a same-athlete pair against the reviewed procedure. This work contributes evidence to R17 and the R2 stage. R17 and the relevant R3 dependency remain open.

### December 4 R2 phone acceptance and R3 handoff

On December 4, 2026, Rashad reported that all R2 phone tests passed. This closes the owner acceptance of #1547’s released check-in feedback flow: coach share and readback, athlete readback after refresh, and separation when switching athletes. R3 planning can start with one domain and an inventory of the current consumer, reviewed inputs and unresolved dependencies. An R3 release still requires the relevant R2 evidence and domain acceptance in the ordered packages table. The [10 m procedure decision](../RUGBY_R2_10M_PROCEDURE_REVIEW.md) and comparable recovery trends are separate open evidence items.
