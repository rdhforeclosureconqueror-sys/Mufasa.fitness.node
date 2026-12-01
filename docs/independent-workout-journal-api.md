# Independent Workout Journal: ledger integration

This slice accepts structured, completed workouts and stores them in the existing
user `workoutTracking` ledger. It does not parse text, photos or files, and does
not add a user interface. All routes require the current athlete's authenticated
session and the same paid-membership or accepted, unexpired-trial entitlement as
`/api/workouts/track` (including the existing operator bypass).

## Save and retry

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
and device acceptance remains separate and pending; no new screen is provided in
this slice. Before merge, record the AI-assisted implementation and technical
reviews, test results and any baseline failures in the PR.

Rollback through a reviewed PR with `git revert -m 1 <merge SHA>` (or revert the
squash SHA), merge and verify both automatic deployments. This disables the new
API but retains workouts already saved on the backend persistent disk. No schema
migration or data deletion is required. The prior version can still count those
ordinary completed ledger entries. Do not delete user data as part of rollback.
