# Fitness F1 implementation and owner acceptance

Purpose: one dedicated member Fitness Home at `/fitness.html`, separate from mindfulness, using existing canonical journal/history/insights and program-status APIs. Read [F1-01–12 requirements](community-fitness-capability-migration.md) and the [data authority mapping](community-fitness-migration-contracts.md). No new ledger, program assignment API or entitlement bypass is introduced.

## Implemented scope

Community Hub → My Fitness → Workout Journal → review/save → My Fitness results → refresh. Independent totals display the server-returned 28-day range/time zone; selected-day totals and bounded recent history are explicitly separate. A missing program is supported. Program lookup failure is unavailable, not an invented empty program. An assigned program is shown separately from independent activity.

Canonical auth readiness precedes private reads. Account/token changes invalidate in-flight results and clear private DOM; signed-out/401 states hide private sections. Each section has loading/empty/error behavior, and optional program failure does not hide successfully loaded journal results. Requests have bounded timeout/abort handling. The new home never submits a workout, awards rewards or accepts a trial.

New registrations returning to the exact `/fitness.html` path keep that safe destination rather than being diverted away; existing membership/trial rules still protect journal APIs. Existing caller returns remain unchanged. New `from=fitness-home` is allowlisted; journal→anatomy→journal carries an allowlisted journalFrom so the round trip reaches the same home. Rugby remains a distinct origin.

`public/fitness.js` remains the original legacy workout runtime. The new screen uses `fitness-home.js` and `fitness-home.css`. No legacy route is retired.

## Technical verification map

| Requirements | Evidence |
| --- | --- |
| F1-01–03 | New browser runner: Community link/separate mindfulness, real sign-in and registration return, explicit unentitled access with no trial enrollment |
| F1-04–06 | Real full-application HTTP test plus browser journal entry, deliberate lost response, same-key retry, correct result and fresh readback |
| F1-07 | Actual second account isolation, account-switch race with delayed first-owner response, synchronous sign-out clearing |
| F1-08 | Existing insight date/DST/boundary tests; browser selected earlier date, separate recent history, failed read versus zero, optional program failure and retry |
| F1-09 | Real no-program response; local-fixture legacy assignment shown distinctly; no assignment write performed by the home |
| F1-10 | Browser home/journal/library/nested return; existing rugby/community/fitness/pocketpt origins and unknown origin fallback |
| F1-11 | Existing Rugby first-baseline and review/journal regression contracts plus unchanged production safety/evidence services |
| F1-12 | Browser widths 320/390/1280, keyboard focus/status/labels; physical phone UX remains owner acceptance |

Local targeted suite: 25 tests passed. Local Chromium launch failed because the environment denied its process-singleton socket; no local browser pass is claimed. The Fitness F1 CI workflow runs the real browser against the full local application and disposable registered accounts, blocks external provider traffic, and records the first failure. The initial CI browser run passed all 12 scenarios (run 46791707787); final-head outcome and review corrections are recorded in the PR. No real production workout or account is created by the assistant.

The program fallback API can initialize its existing draft journey profile. Tests therefore verify that workoutTracking, workout events/rewards, program assignment and trial acceptance remain unchanged by F1 reads, rather than incorrectly claiming no existing metadata bootstrap can occur.

## Owner report

Rashad reported that all F1 tests passed in this conversation. A separate follow-up covers missing transitional backgrounds on shared Rugby-origin pages. This attributed report does not impersonate an authenticated Admin human-verification update.

## Owner checklist after verified deployment

Use the same signed-in account throughout. Record whether it is trial/paid or ineligible. Existing Rugby baseline checks already reported by Rashad remain evidence; this is the new Fitness F1 cycle.

- [ ] From Community Hub, open My Fitness; mindfulness remains a separate destination.
- [ ] If signed out, sign in and return to My Fitness. A new account can also return here.
- [ ] If access is needed, the page explains it and offers the existing trial/membership flow; do not expect results before choosing access.
- [ ] Open Workout Journal. Confirm its return link says Back to My Fitness.
- [ ] Enter an actual workout, review names/units/custom movements, save and see success.
- [ ] Return to My Fitness. Find the saved title and correct independent totals.
- [ ] Refresh the page and results; the workout appears once.
- [ ] Choose an earlier date. Period totals update; recent history stays clearly separate.
- [ ] Open Intentional Movement and return. Also try journal → exercise anatomy → journal → My Fitness.
- [ ] Confirm no-program or assigned-program status matches your account.
- [ ] Check phone readability, taps, scrolling and focus. Report the first failing step and exact message.
- [ ] Verify a different account sees only its own activity; sign out and confirm private results disappear.
- [ ] Rugby-origin journal still returns to Rugby HQ.

Optional disposable manual fixture (not a real athlete's training prescription):

```text
Bench press | 6 x 10 | 38 lb
pushup | 3 x 10
F1 timed movement | 3 x 20 s
```

In the editor add 1000 meters to the first timed set only, and confirm the custom movement after review. Expected: 12 recorded sets, 90 reps, 1034.19 kg-reps (2280 lb-reps), 60 recorded exercise seconds and 1000 meters. Exercise seconds are not total elapsed workout duration. Do not enter this synthetic fixture as actual assessment evidence.

## Deployment and rollback

Affected services: static frontend assets and backend-served public shells only; existing APIs are reused. Verify frontend `/__frontend-version.json` and backend `/api/deployment/identity` against the merged commit, then verify served page/scripts and navigation links. No schema migration, production configuration change or stored-data transformation is required.

Rollback: reviewed revert of the squash SHA, redeploy both hosts, verify previous versions. Saved journal records remain in the canonical ledger. Machine tests and deployment evidence do not self-approve the phone checklist. Record authorized human acceptance through the existing administrator mechanism; keep dependent runtime releases subject to AGENTS sequencing.
