# My Fitness workout delivery

Launch readiness card for the active increment: `launch-development-fitness-quick-workout-p1`. The delivery register links to this roadmap. Readiness keeps the evidence, review status, and owner acceptance. Rashad owns phone acceptance.

| Release | Member outcome | Evidence required before dependent work |
| --- | --- | --- |
| 1. Build a quick workout | Five short questions, a structured session, substitutions, a start screen, then the existing Journal for actual work. | Simulated member API and mobile browser checks, CI, live verification, and owner phone test. |
| 2. Pick a workout or build your own | Filter reusable workouts or assemble an ordered routine from Intentional Movement. Save and reopen it before completing it. | Catalog filtering, edit/save/reopen, account isolation, and reuse of the runner and Journal. |
| 3. Ask AI Coach | Ask conversationally and get the same editable workout card. | Fix streaming completion and history first. Prove the same planner and readiness decisions through synthetic and approved live provider checks. |
| 4. Confirm gym equipment | Choose a specific gym and confirm the suggested equipment available that day. | Verify source and staleness handling, user corrections, and fallback to manual entry or no gym equipment. |

## Release 1 SDLC

| Stage | Deliverable |
| --- | --- |
| Planning | Under-five-minute target for adults. F1 remains the member entry and completed training record. The scope of PR #1449 remains with workout analytics. |
| Design | Trial/member access. Preview is deterministic and reads only the signed-in member's stored review state. Use catalog links only for equivalent exercises; provide written guidance for supported variants. |
| Development | My Fitness entry, quick form, bounded exercise menu, matched substitutions, structured start screen and editable handoff into the Journal. |
| Testing | Synthetic signup/trial and regression tests, mobile-sized browser, equipment and duration checks, review routing, account isolation, and save/readback. |
| Deployment | Reviewed PR, passing CI, version checks and production smoke checks. Owner phone testing follows release. |
| Maintenance | Review usability, exercise coverage, and phone feedback before expanding releases. |

## Acceptance and rollback

1. From Community Hub, open My Fitness and choose Get a workout. Start with an account on a trial or membership.
2. Pick 65+, 20 minutes, legs and balance, gym, the stable-chair option if available, and Starting or returning. The result gives both legs and balance and an estimate within the selected time. The starting route deliberately starts with a short session. Check that instructions and equipment needs are readable.
3. Swap the chair exercise, start the session, enter one simulated set with four reps, and review and save it in the Journal. The log has one set and four reps. Return to My Fitness, refresh, and confirm the result. Starting creates no completion.
4. Repeat at home with no gym equipment. Change the readiness answer to pain, recent falls, or an exercise restriction. Verify the review message and absence of a session. Repeat with a second account to confirm Journal isolation.
5. Time the phone run from opening the form to seeing the first preview. Record phone findings through the authenticated readiness workflow.

Written starting movement examples are based on [NHS strength exercises](https://www.nhs.uk/live-well/exercise/strength-exercises/) and [NHS balance exercises](https://www.nhs.uk/live-well/exercise/balance-exercises/). Review the workout wording and accessibility as part of owner verification.

Rollback by reverting the release merge and redeploying frontend and backend. No migration is needed. Existing independent workout entries remain valid and can be read and maintained through the existing Journal.
