# Fitness capability and prior-plan reconciliation

Version 2, December 1, 2026. Source inspection baseline `729b5dc1700cf25cb9557782ca9ce68effc1cfcf`. This is a scoped capability inventory, not full legacy parity or production acceptance. Governing scope and F1 requirements are in [the dedicated fitness plan](community-fitness-capability-migration.md).

## Existing authorities and destinations

| Capability | Inspected source or contract | Disposition |
| --- | --- | --- |
| Independent write/history | server.js `/api/me/independent-workouts`; independentWorkoutJournalService.save/history; userDataService.appendWorkoutTracking | Reuse canonical workoutTracking and safe retry; F1 recent history |
| Independent period totals | `/api/me/independent-workouts/insights`; independentWorkoutInsights.summarizeHistory | Reuse explicit 28-day and selected-day read models; never relabel as weekly or all training |
| Legacy history | `/api/me/history`; userDataService.getHistory; dashboard.js.toLocalHistoryShape | Completed `user.sessions`, not independent workoutTracking; do not use as journal aggregate |
| General progress | `/api/progress/dashboard`; userDataService.getProgressDashboard | Contains independent totals and other context; counts are not all date-scoped and default weekly target is not user intent; reconcile before F2 |
| Current program | `/api/programs/current`; programService.view plus userDataService fallback | F1 may display actual status or explicit none; distinguish assigned/recommended/fallback semantics; never assign while reading |
| Prescribed tracking/rewards | `/api/workouts/track`, `/api/workouts/reward/latest`; dashboard-runtime.js | Retain separate semantics; aggregate only after IDs and duplicate/reward authority are mapped |
| Journal import and reuse | independent-workouts.js; workoutTextInterpreter; `/interpret`, `/interpret-file`, `/library`, `/preview` | Already implemented editable text/voice/photo/PDF drafts and own reuse; preserve confirmation, access and exclusions |
| Catalog muscle estimates | independentWorkoutInsights and independentMuscleReferences; reviewed components | Already estimates with explicit unknowns/reference assumptions; planned-versus-performed and full recap remain later |
| Exercise/anatomy viewer | `/anatomy-engine/exercise-preview.html`, canonical catalog/index | Link existing Intentional Movement; inspect origin-aware return before changing; source presence is not phone or asset-license certification |
| Hub/journal/Rugby navigation | community-hub.html/js; independent-workouts.js destination map; rugby-player.html | Add dedicated member Fitness entry; retain current Rugby baseline/library/journal routes and free-baseline access |
| Member home/profile/goals | member-home-runtime.js; `/api/me/member-home`, getting-started/preferences/transformation-profile, profile/intake/goals routes | Retain; detailed field, goal ownership and measurement-history mapping pending before migration |
| Nutrition/coaching | Existing nutrition and AI coach routes; journal selected-day nutrition context | Link verified destinations; preserve entitlement, missing-intake caveats and no energy-balance inference |
| Check-ins/XP/leaderboards | daily-check-in.js; dashboard-runtime.js; gamification.js; leaderboards.js | Distinct contracts/preferences; retain and audit before moving; do not duplicate rewards |
| Challenges | dashboard.js active/current, pushup and greatness routes | Retain surviving requirements; absent challenge shape needs defensive handling if component reused; deferred public challenges remain gated |
| Mindfulness/yoga | Existing public mindfulness, awareness and yoga routes | Separate existing experiences; no combined shell or content rewrite in F1 |
| Legacy admin/diagnostics | dashboard.html, command center, admin diagnostics | Retain authorized workflows; full static/backend hosting and alias access audit required before restriction/retirement |

## PR 1449 WI01–WI08 disposition

The actual one-file diff was inspected, not just its title. Its screenshot-derived requirements are retained below; merging a later journal release does not complete all eight milestones.

| Prior milestone | Existing coverage at baseline | Surviving work and decision |
| --- | --- | --- |
| WI01 authority inventory | Canonical journal write/read and source split traced here | Partial: prescribed/generated logs, media, analytics and all duplicate authorities remain F2/F3 mapping; no new ledger |
| WI02 planned/performed muscle aggregation | Catalog/reference-based performed set exposure, primary/secondary roles, unknowns and components exist | Partial: planned-versus-performed and versioned aggregate compatibility remain later; never infer EMG or activation percentages |
| WI03 per-set execution ledger | Journal preserves exercise matching, repeated rows/sets, reps/loadKg/time/distance and idempotent writes | Partial: explicit occurrence IDs, per-side/per-implement load basis, side, optional RPE and cross-source historical contract not established; no claim of completion |
| WI04 comparable PRs/volume | Raw recorded volume and latest/previous exercise-session totals exist | Partial: load-convention controls, best sets, comparable PRs and labeled optional 1RM remain later; no fabricated HR/calories |
| WI05 anatomy visualization | Existing viewer and catalog/reference estimates are reusable candidates | Partial: verify assets/accessibility and required anterior/posterior/planned/performed interactions before declaring parity |
| WI06 session recap/sharing | Journal has history, metrics and own reusable drafts | Partial: elapsed duration, blocks/thumbnails/completion recap and privacy-safe opt-in sharing remain later; exercise seconds are not session duration |
| WI07 Rugby linkage | Separate assessment-to-priority services and review-journal coexistence tests exist | Pending explicit workout-to-priority/progression/retest design; training volume does not prove field transfer or authorize assignment |
| WI08 release/acceptance | Existing journal/API/insights/Rugby tests are available | Partial: new dedicated dashboard HTTP/browser, deployed-version and owner phone acceptance remain future F1 work |

Disposition: replacement PR #1527 carries the reconciled #1517 documents as the governing dedicated-fitness plan with this crosswalk. Close the original #1517 only after replacement merge and readback. Keep #1449 open as historical proposed requirements until this crosswalk is merged and its remaining requirements have verified task ownership. Do not silently close it or count all milestones as delivered. Any later supersession should link this crosswalk and preserve its remaining acceptance requirements.

## Confirmed presentation problems and limits

- `dashboard.js` uses 25 completed-session records for its history projection; `getHistory` caps at 50. This is not full workout-ledger coverage or a period aggregate.
- It derives planned from weekly history length and completed from rows already labeled completed. This is not an independent goal or assigned adherence measurement.
- On failed history loading it displays zero metrics, masking unavailable data as inactivity.
- The active challenge callback can dereference nested challenge data after only a truthiness check; handle an absent/malformed challenge before reuse.
- Earlier screenshots may use a different account. The reproduced source split does not establish the cause of those screenshots or data loss.

## Inventory closure rule

The remaining program/calendar/measurement/goal/reward/media/coach and static-route mappings are deliberately pending. Complete each mapping before its increment; do not call F0 full parity certification. Preserve general fitness consumers and approved original-content/asset requirements.
