# Community fitness migration — contract mapping addendum

## Evidence correction (supersedes discrepancy diagnosis in initial inventory)
Owner reports journal test likely used main administrator account, whereas zero-results screenshots likely used a different regular account. Missing workout integration is NOT a confirmed defect. Verify with same authenticated account and a separate empty-account negative control. Do not transfer or merge accounts. Existing source findings about error states, challenge null handling and consistency remain independent of this observation.

## Confirmed contracts
- GET /api/me/history: requireAuth, userDataService.getHistory(req.auth.userId,{limit}); inspect response coverage and mapping before selecting history projection.
- GET /api/progress/dashboard: requireAuth + membership entitlement; userDataService.getProgressDashboard and personalization dashboard configuration. Includes completed counts, independent count and measured totals (not date scoped), form scores, strength samples, check-ins, visual scans, goal progress, rewards, streak, weekly review, adaptation, generated progression and coaching messages. Reuse, not duplicate.
- Progress defaults weekly target to 4 without assigned program; community UI must distinguish explicit target from default. Do not present generic habit prompts as actual next workout.
- GET/PUT /api/me/profile, /api/client-intake, /api/goals-baseline and /api/me/journey-profile: existing self-scoped profile/baseline/intake contracts. Weekly review exposes optional body measurements and visual scans; check-in trend currently projects energy/soreness/motivation. Audit measurement history and units before charting; no claim of full longitudinal measurement support yet.
- /api/me/training-adaptation: existing authenticated adaptation read.
- /api/me/ai-coach, /api/me/ai-coach/messages, /api/me/ai-coach/stream: authenticated membership-entitled coaching; reuse.
- /api/me/nutrition/summary, /api/me/nutrition/daily-goals, /api/me/nutrition/entries: authenticated membership-entitled nutrition contracts; reuse.
- /api/yoga/history: authenticated membership-entitled history; preserve distinct activity semantics.
- Existing generated workout progression, current program and challenge commitment scheduling are candidates for calendar; independent personal scheduling and general personal-record coverage not yet verified.
- Anatomy Engine exercise preview and canonical catalog are existing shared library; aggregate confirmed exercise mappings, leave unknowns unclassified.
- server.js explicitly serves /dashboard.html and /pocketpt/my-program shells without inline role middleware. This is not proof of effective public access because upstream guards/static hosting may apply. Audit frontend and backend hosting, aliases, route order, auth and entitlement; keep shared self APIs available to eligible members.

## Actor acceptance matrix
Anonymous: public mindfulness remains accessible as currently intended; private fitness results require authentication; legacy UI denied.
Regular member: own journal/history/results, community navigation, library, no legacy admin UI; no other-account records.
Eligible trial/paid member: existing entitlements preserved; no new bypass.
Rugby athlete: shared library and own results; return to Rugby HQ when originated there.
Admin/super admin: authorized legacy reference and diagnostics retained; personal workout view remains self-scoped.

## Implementation sequence
First implement prominent library entry points and safe origin-aware return routes, after checking existing changes and route contracts. Then unify mindfulness/fitness shell and bind existing authenticated results. Verify same-account journal-to-progress and negative-control account before any reconciliation fix. Repair confirmed presentation defects with regression tests. Follow roadmap slices for calendar, measurements, personal records, anatomy and AI. Keep inventory open until remaining service/storage and route/test mappings are verified.
