# Milele Fit performance competitions v1

This contract describes two existing models and a proposed interface. Only Push-Up has a video competition implementation. A training log cannot earn an official competition result.

## Ownership and entry

| Responsibility | Owner and boundary |
| --- | --- |
| Progression | [Challenge engine](../../src/services/challengeEngineService.js), [migration 004](../../migrations/004-reusable-challenge-engine-v1.json) and [challenge routes](../../public/challenge-route-contract.js) own enrollment, days, workouts, adherence, streaks, XP and training records. The [kettlebell audit](../kettlebell-challenge-architecture-audit.md) describes reuse here. |
| Participant identity | [Signup](../../public/push-up-release.js) uses canonical authentication and avatar selection. The [participant service](../../src/services/challengeParticipantService.js) saves owner-scoped fitness level for push_up. Existing accounts can enter without repeating signup. Metadata is neither a credential nor proof of paid access. |
| Arena | [World bridge](../../src/world/worldBridge.js) and [arena shell](../../public/arena-push-up.js) exchange a one-use ticket for an HTTP-only session. The [bridge guide](../POCKETPT_GODOT_WORLD_BRIDGE.md) gives background. See [route inventory](../../config/route-authorization-contract.js) and [world inventory](../../config/world-route-authorization-contract.js). These inventories do not enumerate every video route. [Server handlers](../../server.js) enforce the actual boundary. |
| Performance | [Recorder](../../public/pushup-video-competition.js) owns timing and review. [Arena controls](../../public/arena-video-competition.js) coordinate confirmation, submission and sharing. [Email service](../../src/services/pushupCompetitionEmailService.js) delivers private originals. [Attempt store](../../src/services/pushupCompetitionAttemptStore.js) owns accepted claims and attributed verification. |
| Media | [Brand renderer](../../public/challenge-video-branding.js) and [exporter](../../public/challenge-video-export.js) operate locally. Their current labels, timing and validation are specific to Push-Up. |

## Definition schema v1

Key definitions by immutable (challengeId, rulesVersion). Pin rules at attempt creation. A change to measurement, validity or timing requires a new version. Version labels below are proposals for future records. Never backfill unknown historical rules by assumption.

| Field | Push-Up Challenge | Proposed 5-10-5 Shuttle |
| --- | --- | --- |
| challengeId / rulesVersion | push_up / proposed v1 | agility_5_10_5 / unapproved draft |
| movement reference | Push-up repetition standard | Separate shuttle protocol, distinct from left/right 505 assessments |
| eligibility | Registered participants including trials and free accounts | Same proposed participation policy |
| instructions | Start manually, follow cues, perform valid repetitions until time expires | Complete the approved shuttle course and both turns |
| equipment and framing | Stable camera, side view with hands, head and feet visible | Marked course and camera covering start, turns and finish. Exact setup pending approval |
| preparation | Spoken or displayed instructions then 3, 2, 1, Go | Countdown and timing trigger pending |
| recording policy | Fixed 60 seconds from Go | Bounded variable capture with pre/post margins and cap pending |
| performance completion | Count within the 60-second window | Approved start event to protocol finish |
| metric / unit / precision | Count / repetitions / whole integer | Elapsed time / seconds / precision and rounding pending |
| scoring | Maximum verified count | Minimum verified time |
| evidence and review | Private continuous original, consent, human administrator | Private continuous original showing all events, human administrator |
| branding | Milele Fit, milelefit.com, Push-Up Challenge, countdown, progress bar, captured overlay when available | Milele Fit, shuttle title and protocol clock. Design pending |
| export validation | Nonempty video, decoded dimensions and duration 59–62 seconds | Decode and validate against approved recording bounds, independent of score |
| ranking | Eligible member after verification only | Same proposed restriction |

Recording length and measured performance are separate. A clip containing setup and finish footage cannot supply a shuttle time from its duration. Timing method, precision, camera position, valid turns and recording boundaries require separate approval before any shuttle implementation.

## Attempt schema v1

| Fields | Meaning and existing mapping |
| --- | --- |
| attemptId, challengeId, rulesVersion | Server ID maps to id. Push-Up is implicit today. Persist definition identity for future formats. |
| userId, submissionId | Server-bound owner and client retry key. Reuse the pair for retries. A changed count conflicts. Never trust a submitted owner. |
| claimedResult, verifiedResult, measurementUnit | Map claimedCount and nullable officialCount to repetitions. Preserve zero. Keep the original claim after review. |
| verificationStatus | Accepted evidence starts unverified. An administrator can mark verified. Future rejected attempts require a reason and no official score. |
| submittedAt, verifiedAt, verifiedBy | Server timestamps and administrator identity. Verification fields stay empty pending review. Preserve the original reviewer on identical retries. |
| evidenceReference, consent | Future private evidence locator and scoped, versioned consent record. Today email carries the original, providerId is a delivery receipt, submission requires consent and publicConsent defaults false. |

Preserve existing JSON and endpoints. The proposed fields do not trigger migration. Public results, if approved later, may expose only an approved display identity, compatible competition, verified value and unit. Exclude private IDs, retry keys, receipts, consent detail and evidence links.

## Lifecycle and controls

1. Register or sign in. Use the existing release path, avatar and Lion’s Den session. The feature switch ENABLE_PUSHUP_VIDEO_EMAIL, authenticated provider identity, token ID and expiry govern capture. The legacy internalPushupVideo bootstrap flag is a recording capability only.
2. Prepare and record. Manual start controls preparation. TensorFlow/MoveNet supplies visual cues only. Loss of pose cannot control the clock or score. Discard an interrupted live recording.
3. Review and confirm. Validate playback, allow replay or retake, collect the participant’s count and explicit private review consent. Retake and reset invalidate stale evidence, retry state and exports. Temporary suspension releases live resources and preserves completed review, fields, pending retry identity and validated media.
4. Submit the original through POST /api/game/pushup-video-submissions. Require the bound cookie, matching session header, room, capability and unexpired, unrevoked source token. Reject conflicting identities. Keep the internal /api/challenges/pushup/video-submissions path restricted. Limit uploads to three per user per minute and two concurrent requests per process. Current original cap is 12 MiB, MP4 or WebM, with integer claimedCount from 0 through 10000. File signature checks do not establish movement validity.
5. Verify after private email acceptance. Match submissionId in the administrator queue to the evidence. Only admin or super_admin may inspect the queue and verify. Identical verification is idempotent. A conflicting count returns 409. Future corrections require a separate attributed audit event with old and new values, reason and timestamp.
6. Rank only in a future approved release. Compare verified, compatible challenge IDs, rules, units and protocols. Higher counts win and lower elapsed times win. The progression engine’s greater-than personal record comparison is unsuitable for timed results.

| Account | Participate and submit | Verify | Future official ranking |
| --- | --- | --- | --- |
| Eligible registered member | Yes | No | After verification |
| Seven-day trial | Yes | No | No |
| Registered non-member | Yes | No | No |
| Authorized administrator | Same participant rules | Yes | Same membership rules |
| Visitor | No | No | No |

### Independent media path

After valid recording, branding may run before or after submission. Keep processing locks while encoding. Failure or cancellation must release those locks so original submission remains possible. Retry branding without resubmitting. The current exporter targets a fixed 60-second interval. Only validated branded media can be previewed for distribution, downloaded or passed to native sharing. Unsupported sharing uses branded download. Missing or invalid output requires creation or retry. Never substitute the original. Private review consent grants no public posting permission.

## Acceptance and change control

Run the following from the repository root using isolated fixtures.

```sh
node --test test/pushup-video*.test.js test/world-bridge.test.js test/arena-phone-ui.test.js test/push-up-light-signup.test.js test/push-up-release-round-trip.test.js test/challenge-engine.test.js
npm run readiness:validate -- --base origin/main
```

Require role and ownership isolation, session expiry and logout denial, consent and limits, unchanged administrator rights, retry deduplication, timer independence, invalid export rejection, suspension recovery and deliberate reset. Keep training records separate. On a phone use an ordinary member for signup or login, avatar, mat, camera, full recording, replay, count, consent, submission and branded-only share. Confirm return and cancellation preserve the attempt. Check reset and navigation. Separately match administrator receipt and verification. Repeat with trial and free accounts. Record results by role. Automated provider fixtures cannot establish delivery or physical acceptance.

Future work must explicitly approve any changes to registration metadata, timing, integer validation, email formatting, evidence limits, scoring, rejection or rankings. This document activates no competition or ranking.
