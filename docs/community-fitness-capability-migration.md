# Dedicated fitness dashboard delivery plan

Version 2, December 1, 2026. Reconciles the three documents in PR #1517 and the actual WI01–WI08 roadmap diff in PR #1449 against main `729b5dc1700cf25cb9557782ca9ce68effc1cfcf`. This is requirements and design evidence, not an implemented dashboard. Follow [the delivery contract](project-management/DEVELOPMENT_CONTRACT.md).

## Outcome and scope

A member can open one fitness home from Community Hub, understand recorded activity, log training, explore Intentional Movement and return to their results. Mindfulness remains a separate destination. This replaces the earlier combined Mindfulness/Fitness shell proposal. Community Hub remains the community entry; Rugby HQ retains its specialist assessment, learning and review workflows.

Reuse the canonical workoutTracking ledger, existing journal, insights, exercise catalog, anatomy viewer and verified program/progress services. Preserve existing membership/trial rules and authorized administrator workflows. Do not infer a prescribed program or personal target from independent activity. Existing yoga/mindfulness behavior, camera recognition, new prescribing, marketing sends and legacy-route retirement are outside the first increment.

## First runtime increment F1

Proposed new member route: `/fitness.html` (not present at the inspected baseline). It will be a dedicated fitness home, not an embedding of legacy dashboard.html. Its first complete journey is:

Community Hub → Fitness → Workout Journal → review/save → Fitness results → refresh.

F1 includes a clear Community Hub Fitness entry, signed-in member home, independent-workout overview and recent history from existing APIs, current-program status if available, and useful links to journal and Intentional Movement. Existing nutrition/coaching/program destinations may be linked after route/access checks; their functionality is not rebuilt or declared migrated merely by adding a link. Retain Rugby-origin journal returns. Add a distinct allowlisted `from=fitness-home` value rather than changing every existing `from=fitness` caller to a new destination without auditing them. Fitness-home library returns must use the same explicit context. Do not pass account identity in navigation as authority.

The first overview must say **independent workouts** and display the server-returned 28-day range and time zone. Selected-day totals are a separate labeled view. Recent history is a bounded list, not the source for period totals. Prescribed workouts remain separate until a verified reconciliation/deduplication design exists. A generic habit prompt, default target or generated recommendation is not an assigned workout.

## F1 acceptance requirements

| ID | Observable condition | Required evidence |
| --- | --- | --- |
| F1-01 | Community member can find Fitness; mindfulness remains separate | DOM/navigation checks and post-deploy owner phone test |
| F1-02 | Signed-out entry preserves the safe return destination; no personal data renders before auth | Browser auth lifecycle, unauthorized API checks; no external return URL |
| F1-03 | Ineligible journal access offers the existing trial/membership flow without automatic enrollment; eligible trial/paid members keep existing access | 401/402/eligible route checks; no new entitlement bypass |
| F1-04 | Same account saves one workout, returns to Fitness and sees correct result after fresh server reads and refresh | Disposable real-auth HTTP and browser scenario; owner deployed phone checklist |
| F1-05 | Fixture has 12 recorded sets, 90 reps, 2280 lb-reps = 1034.1906036 kg-reps, 60 recorded exercise seconds and 1000 m | Assert raw totals; UI may round load to 1034.19 kg-reps; never label recorded seconds as elapsed session duration |
| F1-06 | Retrying save yields one workout; loading/refresh never writes or awards again | Idempotent HTTP retry and read-only store/reward checks |
| F1-07 | Second empty account sees zero own independent activity; account switch/sign-out clears stale first-account results | HTTP owner isolation plus browser request-race/account-switch checks |
| F1-08 | Overview uses explicit 28-day/date/time-zone server fields; zero, unavailable and loading are distinct | Boundary tests, invalid date/time zone and failed-read/retry scenario; no invented weekly totals |
| F1-09 | No assigned program is supported; no target/adherence percentage is invented | Empty-program state and source mapping; do not reuse legacy planned=history.length |
| F1-10 | Journal/library return to Fitness when entered there; Rugby entry still returns to Rugby | Allowlists, nested return context if necessary, browser round trips |
| F1-11 | Existing Rugby baseline, HOLD/REFER and authorized review remain intact | Existing M1/review-journal contracts; no assessment conversion or automatic training assignment |
| F1-12 | Buttons, focus/status/error states and mobile layout remain usable | Automated layout/accessibility checks and owner phone acceptance after verified deployment |

## Ordered increments and dependencies

1. **F0 scope reconciliation (replacement PR #1527):** source/API map, old-roadmap disposition, deterministic measurement and F1 acceptance. Merge only as a plan, not a product release.
2. **F1 first complete journey:** implement the route, precise existing independent read models, navigation and honest empty/access/error states. Include only the metrics necessary for accurate F1 readback; no decorative empty feature panels.
3. **F2 accurate combined progress:** map prescribed/generated and independent authorities, canonical IDs and duplicate/reward semantics before adding combined history, weekly targets or adherence. Repair confirmed legacy presentation defects if those components are retained.
4. **Rugby continuation:** preserve same-athlete capture → authorized review → priority → capture as the next Rugby increment; release sequencing follows remaining M1 owner acceptance. Fitness does not replace this milestone.
5. **F3 capability parity:** program/planning/calendar, goals/measurements, comparable performance, anatomy recap and coaching/nutrition context in separately verified slices. Preserve every surviving WI01–WI08 requirement in the inventory.
6. **Later:** retire legacy member routes only after verified parity, hosting/access review and rollback; activate attributable marketing only under its existing evidence and authorization gates.

## SDLC, optimization and release

Planning: this scoped requirement set and inventory. Design: [contract mapping](community-fitness-migration-contracts.md). Development: implement F1 using existing services. Testing: the F1 matrix plus relevant regressions. Deployment: reviewed narrow PR, applicable checks, readiness evidence, deployed-version verification and rollback. Maintenance: failed-navigation/read diagnostics and owner feedback, with the next task kept current.

Define/Measure/Analyze results are recorded in the contract mapping. Improvement is the future F1 implementation; no runtime improvement is claimed by this planning PR. Control will be its HTTP/browser regressions and owner acceptance. Each increment uses the canonical readiness CLI; no new task database. No arbitrary overall completion percentage.

Owner acceptance is after merge/deployment where no preview exists. Preserve AGENTS dependent-release sequencing. Rollback for this planning change: reviewed revert of its squash SHA; documentation/readiness only, no data migration. Runtime F1 needs its own affected-service and rollback record.
