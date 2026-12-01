# Independent Workout Journal: revised scope and reviewed upgrades

The owner removed camera/athlete observation on December 1, 2026. The current mission has **14 capabilities**, with camera excluded, not completed. `config/independent-workout-scope.json` is the current scope list. Earlier 15-capability counts are historical. The camera development card remains historical evidence with an owner-scope-removal note; it is not a blocker for this workflow. No camera, pose, media-permission, image-movement or video-recognition feature is added here. Existing photo/PDF workout-text intake remains available.

## Reviewed combinations

Each exercise can have 1–5 athlete-selected canonical components. The AI text/file draft can supply exact source-quoted movement fragments for catalog searches and existing catalog name suggestions. Suggestions never become performed components automatically. A fragment with no match remains unresolved. The athlete can search the catalog, choose the references actually performed, and optionally declare 1–20 repetitions per completed parent cycle. This is bounded AI-assisted review, not autonomous interpretation of every arbitrary movement or form recognition.

Preview validates reference identity and dose bounds without saving. Explicit component confirmation is required on the separate Save request, in addition to custom-exercise confirmation when applicable. A combined movement remains one parent exercise. Parent sets/reps/load/duration/distance, rewards and progress count once. Component repetitions are descriptive, not additional workout reps. Parent load is never distributed across components. Anatomy unions muscle roles per parent set, giving primary role precedence over secondary, so the same muscle/pattern is not counted twice across components.

Mappings survive history and remembered-exercise/workout reuse. Reuse requires review again. Changing a mapping under an already-saved idempotency key conflicts. Existing unmapped payloads retain the same normalized shape and hash; old pending retries remain compatible. No record migration or backfill occurs.

`GET /api/me/independent-workouts/component-options?q=...` searches 2–100 characters, returns up to 20 canonical choices, and uses the same authentication, trial/member entitlement and no-store cache policy. Query user IDs cannot select another athlete. No AI call or ledger write occurs during catalog search.

## Traceable muscle groups

Nine explicit reference mappings connect supplemental catalog labels to existing muscle-group records. Analysis exposes each reference ID, direct/proxy/missing status, assumptions and mapping version. Proxy setup differences are explicit, including generic bench grip, machine geometry and the RDL load implement. These are estimates of group exposure, not measurements of activation, hypertrophy, effort or readiness.

Coverage is **882/884** existing records. Band Row and Prone Snow Angel remain unknown rather than being assigned unsupported anatomy. Custom exercises without reviewed components remain unknown. Counts and gaps are visible in the overview/preview. The shared canonical catalog and anatomy renderer are unchanged; journal reference proxies are not silently applied to unrelated product features.

## Nutrition/activity evidence

The journal combines selected-day food logs with current saved daily targets and a trailing 7-calendar-day food/training evidence window in the selected IANA time zone. Evidence messages cite dates with training but no food entries, dates with estimated entries, and days with any food logs. A logged day may still be incomplete. Missing intake remains null/unknown, not zero. Current targets are labeled current; historical target changes are not reconstructed. Logged-minus-target arithmetic is not dietary deficit advice or a recommendation to eat the difference.

Adjacent 7-day training totals are shown without inferring fitness gains or energy expenditure. Existing health-review flags and coach-assigned-program authority are disclosed. No plan, target, progression, nutrition record, reward or medical recommendation is changed. There is no inferred calorie balance or recovery adequacy.

## Verification and live acceptance

Tests cover component validation, source-quoted AI queries, no automatic component acceptance, explicit confirmation, parent-only statistics/rewards, overlap deduplication, persistence/reuse/retry conflicts, legacy payload compatibility, source-backed proxy coverage, owner isolation, current targets, missing/estimated logs and health/coach restrictions. Browser scenarios exercise component search -> review -> separate confirmations -> save -> history -> reuse, plus nutrition missingness and coverage display. Model and speech fixtures do not certify real-provider or iPhone behavior.

Owner live checklist: enter a real combined workout, inspect AI source fragments, choose actual components, check optional cycle counts and parent totals, confirm/save once, inspect history, reuse/review, and verify dashboard totals. Inspect muscle source assumptions/gaps, selected-date nutrition targets and evidence dates. Test actual inputs and iPhone navigation/readability. Human/device/accuracy acceptance is separate and is never self-approved by automated checks.

## Rollback

Both existing Render services auto-deploy main: frontend `srv-d4qicd7diees739b6n7g` and backend `srv-d4qdha49c44c73bb7vbg`. Revert the eventual merge with `git revert -m 1 <merge-sha>` in a reviewed rollback PR, merge, verify deployments and HTTP health/auth guards. Retain all workouts, food logs, component metadata and idempotency keys. Prior versions preserve stored records but do not understand component-aware re-saving; old mapped pending retries should be resumed on the component-aware release, not reinterpreted as new workouts. No destructive rollback or data migrations.
