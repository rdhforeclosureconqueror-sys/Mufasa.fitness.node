# Independent Workout Journal: ledger integration

The journal accepts completed workouts and stores them in the existing user
`workoutTracking` ledger. The screen at `/independent-workouts.html` supports
manual per-set entry and deterministic paste/.txt import, followed by backend
review and explicit custom-exercise confirmation. Ordinary text also has an optional AI draft step. It does not parse photos or
PDFs. All journal API routes require the current athlete's authenticated
session and the same paid-membership or accepted, unexpired-trial entitlement as
`/api/workouts/track` (including the existing operator bypass).

## AI text interpretation

`POST /api/me/independent-workouts/interpret` accepts `{ "text": "..." }`
with 1–8,000 characters. The screen's **Interpret with AI** button uses it to
prepare an editable draft, not to save a workout. It shares the existing
membership/trial entitlement and member AI quota (3 daily/10 weekly for
non-exempt members, UTC periods) and adds a four-request/minute limit. Invalid
input or absent provider configuration does not consume AI quota. Dispatched
provider attempts use the existing quota accounting even when the provider fails.
Paid/operator exemptions follow existing policy.

The adapter reuses the existing Responses API structured-output pattern,
`OPENAI_API_KEY`, and `OPENAI_MODEL`; `OPENAI_WORKOUT_IMPORT_MODEL` is an optional
model override. There is no new secret or required configuration. Requests send
only submitted workout text, set `store:false`, cap output and time, and have no
tools or authority to write the athlete ledger. Only a separate normal Save
request can log a completed workout.

The structured response must quote exercise source statements, names, set-count
evidence and raw measurements from the submitted text. The server checks quote
boundaries, explicit units, numeric ranges, integer counts, and set consistency,
and converts lb/min/km/mile measurements into the ledger's kg/seconds/meters.
Unknown measurements remain blank for editing. Unmatched source fragments and
unresolved details are shown as questions. An AI source quote is evidence of
extraction, not proof that the interpretation is semantically correct or that
a planned workout was completed.

The browser shows the original text, extracted sources and questions. The athlete
must acknowledge reviewing/correcting/excluding unclear details before the normal
canonical/custom exercise review is enabled; editing the draft clears that
acknowledgement. Normal validation still rejects incomplete positive dose and
requires custom confirmation. Provider/parse/time-out failures do not replace an
existing draft or the original text. There is no fabricated fallback workout,
automatic save, or retry loop. Sign-out/account changes clear AI source data and
ignore late results. Pending-save retries retain the existing stable key.

Provider request/response and errors are exercised with isolated test fixtures;
tests do not spend provider credits or claim real-model semantic acceptance.
Authenticated production AI accuracy and owner device/UX acceptance need a real
member check after deployment. Photos/PDFs remain the next intake milestone.

Mission checkpoints: (1) canonical foundation, (2) ledger/statistics/history,
(3) review/save UI, (4) AI text, (5) photo/PDF intake. Checkpoints 1–3 are merged;
checkpoint 4 is this change. Milestone gates are audit, implementation,
tests/CI, technical review/merge, and live verification. These are completion
checkpoints rather than estimates of effort or model accuracy.

## Save and retry

The screen is linked from Dashboard, Rugby HQ and Pocket PT with a matching
return link. Paste one exercise per line, such as `Pushup | 3 x 12` or
`Bench press: 3x8 @ 95 lb`. Timed/distance doses use `Plank | 2 x 30 s`
or `Run | 1 x 1000 m`. The importer requires explicit units for load and rejects
the whole import if any nonempty line cannot be read. Kilograms are the editor's
load unit; pounds are converted. Every set remains editable before review.

`POST /api/me/independent-workouts/preview` validates measurements and identifies
canonical/custom entries without persisting or approving them. Its response
includes `exercises` and `measuredTotals`. Save still requires explicit custom
confirmation. Preview has the same authentication and entitlement guards as save.

The browser keeps an unresolved save request in owner-scoped session storage
before sending it. A failed/lost response locks editing until the same request is
retried; reload can restore that retry with its original key. History is always
read from the backend. A changed or signed-out account clears the displayed
workout/history and the previous account's pending browser request. A successful
save and a failed history refresh have separate messages. Session storage is a
retry buffer, never evidence of a saved workout.

`POST /api/me/independent-workouts`

```json
{
  "idempotencyKey": "gym-session-20261201-001",
  "title": "My gym workout",
  "exercises": [
    { "name": "pushup", "sets": [{ "reps": 12 }, { "reps": 10 }] },
    { "name": "My conditioning circuit", "confirmCustom": true,
      "sets": [{ "durationSeconds": 60, "distanceMeters": 100 }] }
  ]
}
```

Generate one new key per completed workout and reuse it for retries. Keys contain
8–100 ASCII letters, digits, underscores or hyphens and start with a letter or
digit. Exact canonical exercise names, IDs and aliases resolve to catalog IDs;
unrecognized or ambiguous names require `confirmCustom: true`. Sets use numeric
`reps`, `loadKg`, `durationSeconds`, and `distanceMeters`, in those units. At least
one of repetitions, duration or distance must be positive. The foundation's
existing bounds apply: 1–100 exercises, 1–100 sets per exercise, integer reps up
to 2,000, load up to 2,000 kg, duration up to 36,000 seconds, distance up to
1,000,000 meters. Total load volume is the sum of reps × loadKg; no bodyweight
load or calories are inferred. Title defaults to "Independent workout".

The first save returns `201` with `data.workout`, `data.rewardSummary`,
`data.totalLogged`, and `data.duplicate: false`. An identical normalized retry
returns `200`, the original workout and reward, and `duplicate: true`. Reusing
the key with a changed normalized title/exercise payload returns `409
IDEMPOTENCY_CONFLICT`. Keys are scoped to the authenticated athlete. A conflicting
body `userId` returns `403`; the request cannot write another athlete's ledger.
Validation failures return `400`, missing authentication `401`, and missing
entitlement `402`. Client-supplied form scores, assigned program IDs, completion
dates, completion status or rewards are not authoritative and are not persisted.

The server supplies the save timestamp. Backdated imports and draft sessions are
not supported by this slice. Validation and conflict detection precede the
existing atomic user-file replacement. The deployed backend uses one instance;
the file store does not provide cross-process transactional locking. Moving to
multiple writer processes requires a transactional store or shared locking.

## Readback and statistics

`GET /api/me/independent-workouts?limit=20` returns the current athlete's entries,
newest saved first, and `data.total` before limiting. Limit is an integer from 1
to 100. This is bounded recent history, not a paginated archive. Responses use
`Cache-Control: private, no-store`.

Independent entries contribute to existing completed-workout counts, weekly
consistency, daily streaks, rep/set summaries and the existing workout reward
summary. `/api/progress/dashboard` also includes `independentWorkouts.count` and
`independentWorkouts.measuredTotals`. Retrying creates no second ledger entry or
`fitness.workoutTracked` event and does not replace a newer reward summary.
The reward summary is the existing motivational response, not a new XP award or
challenge credit. Measured form and technique improvement are not fabricated.
Independent entries do not complete prescribed sessions, modify assigned plans,
clear health restrictions, or trigger progression. AI context can already read
the shared ledger's bounded recent workout projection.

## Verification and rollback

Run the independent contract workflow tests, retention API and generated-workout
regressions, training-adaptation tests, readiness tests, and
`npm run readiness:validate -- --base origin/main`.

Both the Render backend and static frontend auto-deploy from main. Owner visual
and device acceptance remains separate and pending. Before merge, record the AI-assisted implementation and technical
reviews, test results and any baseline failures in the PR.

Rollback through a reviewed PR with `git revert -m 1 <merge SHA>` (or revert the
squash SHA), merge and verify both automatic deployments. Reverting only the
screen slice removes its UI links and preview API while retaining the previously
merged save/history API and workouts on the backend persistent disk. No schema
migration or data deletion is required. The prior version can still count those
ordinary completed ledger entries. Do not delete user data as part of rollback.
