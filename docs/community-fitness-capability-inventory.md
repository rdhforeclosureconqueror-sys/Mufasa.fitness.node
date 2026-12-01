# Slice 00 — initial source-backed capability inventory

Source inspection: main, 2026-12-01. This is an initial inventory, not full parity certification.

| Capability | Existing source / API | Migration disposition |
|---|---|---|
| History | public/dashboard-runtime.js, public/dashboard.js; GET /api/me/history | Reuse after reconcile response shape and independent ledger coverage |
| Progress | public/dashboard-runtime.js; /api/progress/dashboard | Reuse authenticated results |
| Independent workouts | public/independent-workouts.js; /api/me/independent-workouts; src/services/userDataService.js | Retain canonical workoutTracking, idempotency and measured totals |
| Program | dashboard-runtime.js; /api/programs/current | Reuse; independent mode does not require program |
| Tracking | dashboard-runtime.js; /api/workouts/track | Preserve prescribed semantics |
| Rewards | dashboard-runtime.js; /api/workouts/reward/latest | Preserve eligibility, avoid duplicates |
| Member home | public/member-home-runtime.js; /api/me/member-home, /api/me/getting-started, /api/me/getting-started/preferences, /api/me/transformation-profile | Extract relevant onboarding and goals; audit routes and entitlements |
| Private coaching | member-home-runtime.js; /api/me/private-coaching/quote | Preserve authorized flow |
| Check-ins | dashboard-runtime.js /api/check-ins; public/daily-check-in.js /api/me/daily-check-in | Reconcile distinct contracts before reuse |
| Gamification | public/gamification.js; /api/me/gamification | Preserve approved rewards |
| Leaderboards | public/leaderboards.js; /api/me/leaderboards, /api/me/leaderboard-preferences | Preserve consent/preferences |
| Challenges | public/dashboard.js; /api/me/challenges/active/current, /api/me/challenges/pushup, /api/me/greatness/journey | Repair missing challenge shape; keep deferred public challenges gated |
| Diagnostics | dashboard.js /api/admin/diagnostics/*, /api/admin/launch-health | Admin only |
| Mindfulness | public/mindfulness.html and mindfulness snapshot, guided daily, accordion, affirmation and awareness scripts | Preserve current behavior |
| Community shell | public/community-hub.html, community-hub.js | Primary member entry |

## Confirmed code findings
- dashboard.js loadData uses /api/me/history (limit 25) and toLocalHistoryShape. Weekly totals derive from that limited history, not the independent-workout totals. It treats weekly history length as planned count; this is not a valid independent training target. Verify actual endpoint coverage and pagination before changing calculations.
- dashboard.js render catch sets planned/completed to zero and consistency to 0%, masking retrieval failure as inactivity. Distinguish unavailable from zero.
- dashboard.js active challenge callback checks only truthiness of active before dereferencing active.challenge.name and participation. Validate response contract and handle absent challenge.
- userDataService.js filters workoutTracking by source independent-workout and returns independentWorkouts.count and measuredTotals using summarizeIndependentExercises. Verify date scoping and API response before presenting weekly totals.
- Journal uses its own authenticated history endpoint and reports successful save. Owner confirmed persistence; legacy screenshot shows zero and waiting for backend. Root cause not yet established; do not claim data loss.

## Next acceptance
Trace server route handlers and history shape, auth lifecycle and date windows. Add fixture for one independent workout (12 sets, 90 reps, 1034.19 kg external load volume, 60 seconds, 1000 m), no assigned program, no target. Assert one completed independent workout, no false assigned adherence, no duplicate rewards, correct unavailable/loading/empty states and cross-account isolation. Inventory remaining measurements, calendar, AI coach, anatomy, nutrition, assessment and route guards before declaring Slice 00 complete.
