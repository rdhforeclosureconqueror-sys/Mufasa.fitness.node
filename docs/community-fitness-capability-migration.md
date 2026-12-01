# Community-first fitness capability migration

## Objective
Migrate, not replace, Ma’at 2.0 and Pocket PT fitness capabilities into Community Wellness. Community Hub is the member entry point; Daily Wellness has Mindfulness and Fitness views. Preserve existing mindfulness content and public snapshot route. Legacy UI must be restricted to authorized admins/super admins; current enforcement remains unverified. Do not restrict shared member APIs merely because legacy UI is restricted.

## Governing rules
Inventory existing UI, services, APIs, storage, auth, entitlement, tests and consumers before each slice. Reuse canonical workoutTracking, exercise catalog, anatomy engine, progress, measurements, goals, planning and XP services wherever verified. No parallel ledger, fabricated data, double counting or forced prescribed program. Distinguish independent activity from assigned-program adherence. Follow repository readiness CLI and review gates; owner performs live acceptance after deployment. Each slice has rollback via revert, no destructive migration without separate approval.

## Fitness view: four questions
1. What have I done? History, last week, sets/reps/load/time/distance, calendar.
2. Am I progressing? Personal goals versus actual activity, consistency, measurements, personal bests, trends and rewards.
3. What areas have I trained? Existing anatomy engine, anterior/posterior muscle targeting for last session and weekly exposure, linked exercises.
4. What should I do next? Today's plan, next scheduled workout, upcoming muscle targets, readiness and nutrition context. No invented plan or measured recovery claims.

## Ordered slices
- S0 Inventory and parity matrix: trace legacy dashboard.html and runtime scripts, member home, program, train, progress/rewards, AI coach, profile, assessments, journeys, nutrition, check-in, XP/leaderboard and command center. Record source, API, data authority, access, destination, tests, migration status. Classify each retain/rework/admin-only/defer; no silent feature removal.
- S1 Navigation/access: prominent Move With Intention cards in Community Hub and Rugby HQ; library and journal return to originating community fitness or rugby view. Audit legacy route guards, including static aliases; test anonymous/member/admin/super admin. Preserve existing authorized admin workflows.
- S2 Results reconciliation: owner live journal test saved and refreshed; zero-results screenshots likely came from a different account. Verify same-account readback and an empty-account negative control before diagnosing missing results. Separately investigate history loading and undefined active.challenge.name. Trace authenticated write/read and date filters; fix actual causes, distinguish loading/error/empty. Sample acceptance: one independent session, 12 sets, 90 reps, 2280 lb external load volume (1034.19 kg), 60 seconds recorded timed exercise, 1000 m. Do not count as assigned completion or duplicate XP. No target means consistency unavailable, not 0/0.
- S3 Unified Daily Wellness shell: Mindfulness/Fitness switch, preserve existing mindfulness content and automation route. Modern responsive emerald/gold results-first presentation; extract verified legacy components and services rather than embed entire legacy page. Fitness links to journal, library, nutrition, profile and calendar.
- S4 Results parity: actual weekly activity, history, goals, measurement trends, comparable personal records, check-in/streaks, approved rewards, existing assessment and adaptation services. Reconcile independent and prescribed data without duplicates. Keep push-up challenge and other deferred public features gated.
- S5 Planning: existing program and calendar services, personal upcoming workouts, next workout and target comparison. Independent/guided/hybrid modes; no active program is valid.
- S6 Anatomy: reuse canonical muscle mapping for last/weekly/next workouts; label estimates, unknown exercises unclassified until confirmed; no inference of actual fatigue or recovery.
- S7 Intelligence: Pocket PT assistance, AI clarification of unfamiliar movements, nutrition/recovery context, private reusable custom movements; preserve safety and entitlement rules.
- S8 Release parity: regression, mobile accessibility, account isolation, role/entitlement, data reconciliation, round-trip navigation, owner live acceptance. Retire legacy member routes only after parity and rollback verification.

## Release gates
For each slice: inventory evidence, implementation and automated tests, readiness registration, AI technical review, merge/deploy verification, owner live acceptance. Track parity by capability, not arbitrary completion percentage. Existing screenshot observations are evidence of UI behavior, not confirmed root causes. This roadmap alone does not certify implementation or change production.
