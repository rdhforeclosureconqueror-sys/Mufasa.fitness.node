# Scope update — December 1, 2026

Camera recognition has been removed by the owner. Current scope: 14 capabilities. The original 15-item discussion below is historical; see [reviewed upgrades](independent-workout-reviewed-upgrades.md) and `config/independent-workout-scope.json` for the superseding implementation and acceptance scope.

# Independent workout journal: original mission and insights release

The original mission has 15 capability criteria. The previously completed five implementation checkpoints covered ingestion/journal entry and did not close all 15 criteria. Do not call the entire original mission complete because intake is shipped.

This release adds:

- Community Hub journal link and whitelisted return navigation. Existing active trial/membership entitlement remains in force; the Hub explains this. No billing/access policy change is implied by the link.
- Catalog-based movement-pattern and muscle-group set exposure in preview and a 28-calendar-day saved-training overview. Primary/secondary set counts are associations, not measured activation, additive total workout sets, hypertrophy, form or balanced-program scores. Custom movements and missing catalog metadata are explicitly excluded/reported. No fallback guesses or fabricated muscle percentages.
- Most recent and previous recorded session totals for each exercise in that window. Different setup, sets, effort and range of motion prevent interpreting these alone as strength improvements. Only this athlete’s independent workouts are included; assigned plans retain their authority.
- Anatomy deep links for recognized exercises and return to My Workout Journal.
- Personal exercise library derived from saved independent history, including custom exercises. At most 100 latest distinct entries; remembered doses and whole saved workouts can be reused as editable drafts. Reuse never marks work complete. Match/custom confirmation and explicit Save are required again. There is no separate editable template-management store in this version.
- Voice dictation into editable text through browser SpeechRecognition where available. Explicit user start, privacy notice, final transcripts only, no automatic interpretation or save. Results after abort/sign-out/account change are discarded. Unsupported browsers get keyboard-dictation guidance. Microphone/provider accuracy and iPhone behavior require actual owner acceptance. Browser CI injects speech fixtures; it does not validate real recognition. Official reference: https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition .
- Selected-day nutrition log totals alongside selected-day independent training. No-food-logs means intake unknown; partial or estimated food entries are not complete dietary records. No estimated exercise calories, calorie balance, causal recovery claims or medical/nutrition prescriptions are generated. This is integrated descriptive context, not the full nutrition/activity intelligence vision.

## API and time boundaries

`GET /api/me/independent-workouts/insights?date=YYYY-MM-DD&timeZone=America%2FChicago`

`GET /api/me/independent-workouts/library`

Both require canonical authentication and the existing trial/membership entitlement, return `private, no-store`, and derive ownership only from server auth. Query user IDs cannot select another athlete. Insights validates the date and IANA time zone; its 28-day window and selected training day use calendar dates in that zone (including DST). Food logs retain their original `localDate` and are matched to the selected date; changing time zone cannot reconstruct the original meal time zone. Invalid dates/time zones return 400. Preview returns an additive `analysis` field. APIs are read-only; they must not append workouts, rewards, events, coaching prescriptions or nutrition records.

Anatomy metadata is obtained from the current existing catalog and identified by its content version. This read-time analysis may change when catalog metadata changes; it is not a stored measurement of historical muscle activation. Existing ledger records and idempotency hashes are unchanged. Legacy rows lacking valid measured sets are not treated as inferred measurements.

## Verification

70 targeted local contracts pass, including catalog/custom coverage, missing metadata, time zone/DST/window boundaries, prior-session comparisons, library bounds/latest-dose reuse, no read-side persistence/rewards, owner separation, nutrition totals, API auth/trial/cache/validation and existing ingestion/retry flows. Chromium CI adds four scenarios (community return, own overview/nutrition missingness, remembered workout/custom draft reuse, speech fixture/late-result rejection) to the existing 12 scenarios. Browser/device/visual/human acceptance is separate from passing these technical checks.

Owner checklist after deploy: Community Hub -> My Workout Journal -> Community Hub; inspect muscle metadata coverage for real training, anatomy link/return, latest-vs-previous totals, selected local date food/training records; reuse a custom exercise and whole workout, correct and review before saving; test microphone start/stop/permission denial on iPhone and compare real speech transcript before interpreting. Verify existing history/stats and safe retry still work. Confirm desired community entitlement separately before changing free/paid access.

## Remaining original scope

- Complex compound-exercise decomposition needs reviewed component identity, dose allocation and anatomy evidence; natural-language draft extraction alone does not complete this criterion.
- Muscle exposure is approximate catalog metadata, not measured activation. Catalog gaps need content review.
- Nutrition/activity integration currently provides descriptive co-viewing; goal/readiness-aware development/recovery insights remain to be specified and validated.
- Camera movement recognition remains unimplemented for this independent-workout workflow. Existing pose runtime and catalog `cameraSupported` flags do not prove recognition. It needs explicit supported movements, unknown/low-confidence handling, captured-to-draft review, media lifecycle/privacy, and actual movement/device validation. Do not claim camera support from an anatomy link or a photo/PDF text reader.
- Live owner accuracy, microphone/iPhone/visual acceptance remain unverified. No automated review may self-approve those criteria.

## Rollback

Both existing Render services auto-deploy main: Mufasafitsite (`srv-d4qicd7diees739b6n7g`) and Mufasa.fitness.node (`srv-d4qdha49c44c73bb7vbg`). Revert this release's merge with `git revert -m 1 <merge-sha>` in a reviewed rollback PR, merge, verify both service deployments and HTTP health/auth guards. No migrations, independent ledger/schema changes or destructive data writes. All existing workouts, custom names, retry keys and food records must be retained. Rolling back removes the extra views/voice/reuse entry points, not records already saved through the existing journal.
