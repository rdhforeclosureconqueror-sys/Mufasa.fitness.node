# Applied Movement Intelligence activation

Execution baseline: December 28, 2026. Strategy supplied by Rashad from the December 23 midcycle review. Source audited: main `f7de183aa634d9c70362c4ab63e9f3cc045173a1`. Release gates determine delivery; the earlier calendar windows are not renewed deadlines.

## Objective and ownership

Make the existing Push-Up Challenge operational with optional, explicitly unofficial movement feedback, then deliver bounded overhead squat and knee-to-wall assessment increments. Each product must work without avatar reconstruction. Reuse existing services, protocols, storage and readiness cards. The implementing contributor owns engineering evidence; Rashad owns scope and real-device/product acceptance. Qualified assessment protocol review remains distinct from software testing.

This is a delivery-register supplement, not another task database. Keep one implementation increment active per contributor. Existing marketing operations continue independently of Council deliberation.

## Reconciliation

| Capability | Existing evidence | Pending / blocked | Disposition |
| --- | --- | --- | --- |
| Challenge recording, submission, branded sharing | [FM-03 release](FM03_PUSHUP_RELEASE.md), owner-reported seven checks on #1674 | Fresh production baseline; broader paid/trial/free, ranking, consent and billing variants are not certified by those seven checks | Preserve; test before changing |
| Live unofficial counter | Merged #1786, #1788, #1789; `live-measurements.js`, `live-attempt.js`, shared `createLiveCandidateCounter` | Private Me vs Me camera UI currently requires saved opponent/avatar flow; actual-device accuracy and member challenge integration unverified | Reuse counter; remove avatar dependency in a separate bounded integration |
| Me vs Me | Merged #1791; existing comparison and host clock | Owner rejected animation quality; physical acceptance pending | Keep private; do not block counter or assessments |
| Overhead squat | `src/rugby/assessmentCapture.js` builtin `overhead_squat`, descriptive observation capture; existing guide and demonstration assets | Camera-assisted measurements/report not established by this audit; no diagnostic or automatic-score qualification | Extend existing assessment journey |
| Knee-to-wall | Same service builtin `ankle_knee_to_wall`, cm capture and existing validation | Calibrated camera distance, support contact and usable camera report unqualified | Preserve manual measurement; add a bounded supported observation increment |
| Exercise media | Existing catalog, locator and discovery; #1680 wall-press staging; #1579 production queue | Both PRs have conflicts; technique, exact variant identity and participant playback remain separate | Reconcile actual diffs before reuse; no blind merge |
| Marketing | Assignment/Scout infrastructure and approved research intake merged in [#1811](https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/pull/1811) | Owner intake/import readback and operational campaign acceptance remain pending in that stream | Preserve the merged intake and its evidence; marketing operations and Council remain separate |
| Reconstruction research | Private owner lab and open #1762 diagnostic | Naturalness/contact acceptance remains open; #1762 conflicts | Retain bounded research; no prerequisite for these products |

## Ordered release plan

| Order | Deliverable and completion evidence | Reuse / dependency |
| --- | --- | --- |
| 1 | **Challenge baseline:** current deployed versions and health, reachable entry/sign-in/mat, record/review/retake/submit, original evidence receipt, pending and official result readback, branded share/return. Exercise paid/trial/free authorization, consent withdrawal and repeat submission using controlled fixtures. Attribute real phone checks to Rashad. | FM-03, existing competition tests and `launch-development-pushup-video-competition`; do not reset prior acceptance |
| 2 | **Counter qualification and integration:** expose standalone owner-only counter testing in the existing challenge camera journey, fixed visible side, same recording GO/deadline, clear unavailable state, tracking interruption, cancellation/reset and optional failure isolation. Then enable member feedback only after applicable qualification. | Shared counter, authoritative observed packets, recorder host clock; no new inference loop or avatar requirement. MI-ACT-01 first fixes a demonstrated clock defect |
| 3 | **Overhead squat:** one bounded front/side camera-assisted report through existing athlete capture/review. State camera view, evidence quality, supported 2D measurements and unavailable observations. Preserve human review and same-athlete reload/isolation. | Existing `overhead_squat` identity, assessment capture and measurement infrastructure; define supported view/metric contract before coding |
| 4 | **Knee-to-wall:** usable left/right protocol and manual measured-distance capture with explicit units/setup, then camera support observations only where qualified. Label uncalibrated distance unavailable. | Existing `ankle_knee_to_wall`; physical reference required for camera cm; no inferred medical diagnosis |
| 5 | **Marketing pilot:** accepted destination, approved assignment, attribution/readback and reviewable campaign material; measure visitors → registrations → attempts → paid memberships using real denominators. | Existing marketing stream/#1811; publish/send/spend only under explicit authorization, independent of Council |
| 6 | **Priority demonstration coverage:** six active Push-Up Mastery variants first, followed by reviewed assessment and SAQ assets in actual product-use order. Count playable, technique-approved variants against the selected catalog set. | Reconcile #1680/#1579, existing GIF locator; staged files do not equal published coverage |
| 7 | **Reference library:** first reviewed movement reference with exercise/primitive ID, camera view, timestamps, observed/inferred provenance, consent and quality; reopen through existing evidence/asset storage. | Existing recorder and private asset library; saving references is not model training |
| 8 | **Animation investigation:** bounded comparison of existing animation and MI replay on the same reference with explicit jitter/contact/timing observations and owner review. | Existing private lab; no engine rebuild or public animation claim |
| 9 | **Cycle closure:** report each release, owner acceptance, actual activity, counter errors/coverage, assessment limitations, campaign conversions and unresolved work. | Canonical readiness evidence and product telemetry; missing data remains unknown |

The nine rows retain the strategy's commitments, but do not promise nine releases in two weeks. Product delivery, applied intelligence, content, marketing and private research use the proposed 30/25/15/20/10 capacity split as a planning budget, not measured effort. Critical defects take priority. Counter integration can proceed independently of failed avatar animation; dependent releases retain their own owner-acceptance requirements.

## Counter qualification contract

Official results remain administrator-reviewed `officialCount`. Candidate count must never populate claimed count, official count, leaderboard, prize decision or submission payload automatically. Keep raw competition video and evidence receipt unchanged. Preserve paid/trial/free access and publication consent.

For each consented owner test, compare manual video review, recorded candidate count where supported, and live candidate count for the same attempt. Record device/browser, visible side, camera view, complete body visibility, duration, tracking gaps and whether each count is available. Missing evidence is not a zero. Report signed error `live - reviewed`, absolute error, and qualified-attempt coverage with explicit denominators; synthetic counts do not establish accuracy. Do not invent an accuracy threshold: record observed errors and obtain an explicit product qualification decision before public counting claims.

Owner test matrix: clear side-view full attempt; opposite selected side; partial repetitions; pause; tracking loss/reacquisition; camera disconnection; background/cancel; retake; inference unavailable. Confirm recording/submission still works when optional counting fails. Privacy: no new upload or retained camera data for analytics without an approved storage/consent contract.

## Active increment MI-ACT-01

Readiness: board `avatar`, existing card `avatar-development-mi-owner-lab`; local CURRENT does not update production OPS.

**Observed defect:** `createLiveAttempt` accepted a matching host `finish` event at 1 second as `finished`, despite its fixed 60-second deadline. Reproduced on the audited main; existing tests passed this path without checking early finish. This is a module lifecycle defect, not evidence that a real participant or official result was affected.

**Change:** reject premature finish before mutating host clock/state. Preserve legitimate cancellation, stale-generation isolation, delayed deadline ticks, existing candidate events and unofficial status. No threshold, detector, UI, competition, account or stored-data change.

**Acceptance gates (six):** reconciliation; implementation and regression reproduction; passing relevant automated checks; recorded technical diff review and PR; verified merge/deployed version; real-device owner acceptance. Report each separately. No gate implies all nine deliverables are operational.

**Deployment and rollback:** the backend builds and caches the private owner-lab browser bundle in `src/motion-intelligence/universal-browser-bundle.js`, served by the authenticated MI routes. Deploy/redeploy the backend to refresh this counter code; verify both service versions when the existing main-branch pipeline deploys both. Roll back with a reviewed revert of the squash commit and backend redeploy. No migration or competition-record change. Preserve recordings and attempts. Documentation rollback removes the new planning supplement/register entry only.

**Next action:** after review/release of this correction, run the current production baseline and implement standalone owner-only challenge counter qualification, preserving the existing recorder and authoritative pose stream. Do not wait for avatar naturalness. Rashad performs physical tests after deployment; the implementing contributor resolves observed failures before broader counter release.

## MI-ACT-02 — Owner-only challenge counter qualification

Source baseline: merged #1812 at `2047771ee09701c8f5eff858f4d46c87bfc94c8e`. Both public service versions and technical health were verified; MI-ACT-01 device acceptance remains open. No owner acceptance is inferred from “Next.” Prepare this dependent implementation as a draft PR; do not merge until applicable prior acceptance is recorded.

Scope: an optional owner test on the existing challenge recording screen. The existing MI owner policy, both flags, a verified configured-owner identity, live non-revoked arena session, Lion’s Den room and recording capability jointly gate the bootstrap capability and private minimal counter bundle. Other accounts receive no capability and direct bundle requests return 404 with private/no-store. No new authority, avatar requirement, camera request, detector or inference loop is introduced.

Reuse the recorder's exact Go/deadline/cancel events, the existing fixed-side counter, observed pose provenance and original monotonic inference-start/completion timestamps. The side is selected before recording and locked during preparation/recording. Unavailable tracking remains unavailable; low confidence and gaps cannot complete partial cycles. Reset/retake discards the candidate evidence. Optional library/counting errors must leave recording/review/submission usable.

Counts remain local, experimental and separate from the manual claimed-count field, original video, official scoring, standings, awards and submission payload. No new analytics upload or persistent count store. The shared pose runtime only adds timing to its visual-only callback; existing default inference and display behavior stay intact. Record the actual browser test limitations: synthetic camera/model/recorder/clock do not establish physical accuracy or real encoding.

Acceptance: owner-only HTTP denial/expiry/revocation; positive fixed-side counting with observed evidence; timing across Go/cancel/retake and tracking loss; recording fallback on counter failure; browser exercise of the actual challenge DOM and shared recorder; release review/CI; deployed identities/assets; Rashad’s physical test matrix above. Track machine evidence on `avatar-development-mi-owner-lab` and `launch-development-pushup-video-competition`; only the first is local CURRENT.

Rollback: reviewed revert and redeploy backend plus frontend. No data migration; preserve existing attempts, billing proof and consent history. An older frontend ignores the new bootstrap capability; an older backend supplies no capability so the new frontend does not mount the owner counter. Refresh the page after mixed-version rollout. Counter loading is optional and failures never become a successful count.
