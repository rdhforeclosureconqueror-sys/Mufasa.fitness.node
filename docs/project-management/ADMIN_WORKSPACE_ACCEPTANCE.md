# Admin Home and customer view separation

Owner-requested increment, December 2, 2026. Readiness: `launch-development-admin-workspace-separation` (launch board). Rashad owns phone and UX acceptance; contributor owns implementation and technical evidence.

## Outcome and boundaries

One searchable Admin Home at `/admin-home.html` links existing Rugby review/priorities, member/client selection, coaching, community/marketing, delivery and diagnostic entry points. A same-account Admin Home / Customer view switch appears on the principal dashboards and admin tools. Opening a directory does not activate training, send campaigns, grant membership or impersonate a member. Underlying destination permissions, flags and human gates remain authoritative. Record-specific client detail is reached through member selection, rather than an empty detail URL.

Reuse canonical auth restoration and server authorization. `/api/admin/workspace` is a private no-store read-only catalog for verified admin/super_admin roles; pilot-bypass and members are denied. Catalog contains navigation descriptions only, no member records. Client clears directory on auth changes, stale requests, denial and errors; retry is explicit. Query flags affect legacy layout only after server verification and never grant access. Existing destinations retain their own errors and permissions.

Community Hub no longer probes the event administration API on startup. Customer presentation hides the Community Debug panel, legacy launch/CRM/development panels and the floating Mirror Debug center. Rugby player navigation retains self-assessments, learning, journal and game, with administrator review/policy links moved to the directory. Legacy tools remain at `/dashboard.html?workspace=admin`; member controls remain at the default dashboard. Existing source IDs and handlers are retained. Main Fitness F1 APIs, journal source and stats logic are unchanged.

## Reconciliation and remaining scope

- #301 is trainer-to-client assignment directory work, not an admin landing page; preserved.
- #1227's customer debug hiding goal is incorporated here; its open PR is not merged or closed automatically.
- #1228 contains broader customer cleanup; preserved for separate inspection.
- Command Center remains available from Operations; no replacement orchestration or new task database.
- R1 owner reports all applicable live checks passed. R2 #1533 is merged and live at `763bdb9a26ac59617186289eefcdde0affaff535` with frontend/backend identity and health verified; its new phone checks remain pending.
- Large raw athlete-ID headings observed in screenshots are a separate identity presentation follow-up. No athlete record or note is changed. HOLD missing history remains intact. Original 23 Rugby criteria and 800 source-use rows remain open/unmodified.

## Verification and known limits

Local real-auth HTTP, member denial, catalog coverage and repeat read checks passed. Fitness and Rugby UI regressions passed. Nine selected global navigation auth/role tests passed. The older full global-navigation suite has four repository-wide static installation/version assertions failing; the same four failures were reproduced on unchanged base 763bdb9 in a separate worktree. Do not replace those assertions with claimed passes. Local browser execution is unavailable (installed Chromium launcher points to a missing binary); the pinned real Chromium workflow is the technical browser authority for this release. Static frontend build passed with an isolated placeholder Maps key (no real provider call); initial no-key build correctly refused to build. Physical iPhone and owner visual acceptance remain unverified until owner performs them.

## Owner phone checklist after deployment

- [ ] Open Admin Home while signed in as admin; find Athlete evidence review by search and Rugby area filter.
- [ ] Open athlete review and return using Admin Home. Check selected-athlete navigation still works within Rugby.
- [ ] Switch to Customer view: Community Hub shows community tools without admin cards or a Debug overlay.
- [ ] Open My Fitness and My Rugby HQ. Confirm journal, results, assessments and learning remain reachable; use Admin Home to switch back.
- [ ] Open Legacy administration console from Admin Home; confirm launch health and CRM are reachable separately from member cards.
- [ ] Sign out and sign in as a regular member: Admin Home must not reveal tools or private evidence. Test phone readability and browser back/refresh.

## Rollback and handoff

Review actual diff separately against authorization, account changes, stale responses, hidden-control behavior, existing route access and responsive layout. Record findings and corrections as AI-assisted technical review, never human approval. Applicable CI must pass before merge. Revert the reviewed squash commit in a new PR, then redeploy frontend and backend. No schema migration, athlete/member write or data deletion; existing URLs/records remain. Owner testing occurs after deployment. Continue Rugby R2 qualified procedure/source closure after acceptance, with the original integration plan preserved.

## Technical browser acceptance

On runtime head `b7d6c1386991a5ebe2522d842beab7020f26403c`, Admin workspace workflow 47040148475/job 144026156074 passed nine isolated real Chromium scenarios: anonymous denial; real sign-in and search/category filtering; review return; customer admin/Debug hiding; preserved Fitness/Rugby links; separated legacy controls; unavailable catalog and explicit retry; member/forged-mode denial with account-change clearing; 390/1280 layout bounds. This is technical browser evidence, not iPhone or owner acceptance. Initial run failed because the test inserted a duplicate Debug ID; fixture was corrected to reuse the actual launcher. Older navigation contracts were updated to assert admin destinations in the catalog while preserving self-assessments and nutrition/retention links. Local full Rugby suite: 70 passed, zero skips/failures.

Further regression review removed newly inserted runtime-config tags from 11 existing pages that did not originally load it, preserving their API origin/loading contract and avoiding extra debug/voice producers. The independent journal browser workflow subsequently passed. The admin customer-switch fixture now explicitly enrolls its disposable account in Community Wellness: the unchanged real onboarding redirect must remain in effect for accounts that have not joined. No production consent or onboarding gate is bypassed.

The final browser fixture explicitly binds its local API origin before every navigation, including pages that have never loaded runtime-config. External requests remain aborted. This is fixture configuration, not a production origin override.

Deployment-boundary review: on five existing pages with synchronous auth restoration, the newly required API client now loads synchronously first. This prevents a first restore from falling back to the static frontend origin before the canonical cross-origin API client exists. Existing runtime-config loading remains intact. The isolated fixture also rewrites the legacy dashboard inline backend origin to its local backend; production configuration is unchanged.

The wider registration/attendance browser acceptance now awaits the real check-in POST response and final native alert before asserting saved attendance. It retains the member readback and prompt/confirm/alert assertions; no attendance API or customer data is changed. This addresses a modal sequencing race observed in broader CI rather than relaxing the release gate.

## Verified release handoff

PR #1534 merged at 94da1280bda4e3f6357810022bfb287cf21d573d. All30 applicable CI workflows passed on 0058c5d00155d3b9342151a6694f29d1c9a29538, including nine real Chromium Admin Home scenarios and the retained Fitness F1, workout, registration/attendance and Rugby journeys. Public probes verified both deployed identities, health, exact new JS/CSS, public shell and unsigned catalog denial. Render lists both services live on release. No production records were written.

Owner phone/visual acceptance remains pending for the new Admin Home and R2 comparison. Reuse the six phone checks above. Raw athlete-ID headings, qualified Rugby procedure/source closure and original23 criteria/800 source-use obligations remain follow-ups. This documentation/readiness handoff changes no runtime behavior.
