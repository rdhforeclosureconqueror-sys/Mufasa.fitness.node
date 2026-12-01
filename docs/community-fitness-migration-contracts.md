# Fitness first-journey contracts and measurement evidence

Version 2, December 1, 2026. Baseline main `729b5dc1700cf25cb9557782ca9ce68effc1cfcf`. Supports the [dedicated fitness plan](community-fitness-capability-migration.md) and [prior-plan inventory](community-fitness-capability-inventory.md). Routes below were traced in server.js and relevant services. Proposed F1 behavior is distinguished from existing contracts.

## Existing API contracts for F1

| Route | Authority and access | Payload/meaning and F1 use |
| --- | --- | --- |
| GET `/api/me/independent-workouts?limit=20` | Authenticated self plus existing trial/membership entitlement | `{userId,items,total}`; independent-source workoutTracking only, newest first, limit 1–100; recent list, not period aggregate |
| POST `/api/me/independent-workouts` | Same self/entitlement; rejects another userId | Reviewed title/exercises/idempotencyKey; 201 new, 200 duplicate, 409 conflicting retry; canonical ledger write; keep journal UI as the authoring surface |
| GET `/api/me/independent-workouts/insights?date=YYYY-MM-DD&timeZone=America/Chicago` | Same self/entitlement | `{userId,period,workouts,measuredTotals,selectedDay,...}`; 28 inclusive local dates ending selected date, all matching independent ledger rows rather than bounded recent list; use exact returned period |
| GET `/api/programs/current` | Authenticated self; preserve existing route policy | Authoritative program view when available, otherwise existing fallback/recommendation; parse actual status and support no assigned plan; F1 must not perform assignment writes |
| GET `/api/me/history` | Authenticated self | Completed `user.sessions`, events and OHSA history; not the independent journal list; exclude as F1 journal authority |
| GET `/api/progress/dashboard` | Authenticated self plus existing entitlement | Independent all-history totals plus general progress; default weekly target can be 4; not F1's 28-day authority or proof of a personal target |

Journal responses set private/no-store. F1 must use canonical auth readiness and bearer requests, clear private DOM on account changes, reject stale responses and show errors without cached personal results from a prior account. No userId URL/query parameter may grant access. F1 reads must not write workouts, award rewards or enroll trials. Existing APIs retain their access policies.

The journal save contract accepts measured sets and uses its save timestamp; no historical workout-date field is currently persisted by that contract. Do not promise backdated workout entry or treat the insights date selector as changing when the workout occurred. `durationSeconds` aggregates recorded exercise durations, not elapsed workout/session time. External load volume is sum(reps × entered loadKg), not measured energy, total body mass moved or validated per-side load.

## Measurement and causal boundary

Define: the new member home must display the workout the same account saved. Hypotheses about earlier screenshots/account differences remain unresolved.

Measure/Analyze: a disposable local store used the real userDataService and independentWorkoutJournalService. No production users, external AI calls or production writes were used. Fixture: six Bench Press sets of 10 reps at 38 lb converted to 17.23651006 kg; three push-up sets of 10 reps; three confirmed custom timed sets of 20 seconds, with 1000 m recorded once. Repeating the identical idempotency key was also tested.

| Read or check | Observed result |
| --- | --- |
| Own journal history | 1 saved independent workout |
| Own insights | 1 workout; 28-day period 2026-11-04 through 2026-12-01, America/Chicago; selected day 1 |
| Recorded metrics | 12 sets, 90 reps, 1034.1906036 kg-reps (2280 lb-reps), 60 exercise seconds, 1000 m |
| General progress | workoutsCompleted = 1 |
| Legacy getHistory completedSessions | 0 |
| Separate empty account | 0 own journal/insights workouts |
| Retry | Duplicate response, still one record |
| Assigned program | None created |
| Reads versus owner store snapshot | No owner-store mutation |

This directly demonstrates separate projections of the same account: journal records are not lost merely because the legacy completed-session list is empty. It does not prove the cause of a particular production screenshot. Improvement remains future F1 work: reuse the period-scoped journal authority and present its scope honestly. Control is the future F1 HTTP/browser acceptance and existing journal/Rugby regressions.

## Design and source reuse

- Community Hub: add member Fitness destination, retain separate mindfulness and Rugby. Current ownerFitnessLinks is role-hidden by community-hub.js; it is not a general member fitness home and is not proof of server-side legacy restriction.
- New proposed `/fitness.html`: show own independent 28-day overview, selected date, recent history, actual program status and clear next actions. No default adherence/strength score or broad all-training claim.
- Existing journal: link with explicit allowlisted `from=fitness-home`; return to Fitness. Existing `from=rugby`, `community`, `fitness` and `pocketpt` behavior must be preserved unless an audited migration explicitly changes a caller.
- Intentional Movement: add corresponding allowlisted home origin and verify round trip; existing library exercise selection and anatomy behavior stay authoritative. Avoid origin loss on nested journal-to-library navigation.
- Existing program, nutrition, profile and coaching links: verify current actual destinations and guards before including; a failed optional read must not hide otherwise loaded independent results. Never copy admin diagnostic controls into the member flow.
- Legacy shells/aliases: effective frontend/static/backend access enforcement remains to be audited before any retirement/restriction. Do not narrow shared self APIs to enforce admin-only legacy UI.

## Verification and remaining work

Existing service/API checks run during reconciliation: independent-workout-journal, independent-workout-insights, independent-workout-reviewed-upgrades, independent-workout-api and rugby-review-journal-http: 16 tests passed. They cover actual backend boundaries, not the nonexistent F1 screen. Existing insight tests cover local-date boundaries, DST/invalid dates and time zones; existing HTTP tests cover 401/402, trial acceptance, own records and conflicting retry. The disposable 12-set measurement above also passed.

F1 must add the real-auth full-application and browser journey in F1-01–12, preserve source authority/reward/readiness safeguards, and record post-deploy owner phone acceptance. Page rendering, phone UX, deployed dashboard versions and complete legacy parity are unverified by this planning PR.
