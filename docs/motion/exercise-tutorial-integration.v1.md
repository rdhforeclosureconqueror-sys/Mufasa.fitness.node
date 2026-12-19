# MI-08 — Exercise tutorial integration v1 (proposed)
Dependencies: MI-07 approved registry and MI-05 playback acceptance. Preserve current GIF locator, catalog, workout prescriptions, assessment scoring and competition.
## Discovery and authority
Inspect current exercise catalog, generated exercise index, GIF discovery manifest, Push-Up Mastery participant flow and existing media viewer. Document actual paths, IDs and consumers before wiring. Do not invent IDs or duplicate taxonomy. Existing exercise identity and progression relationships remain authoritative.
## Resolution contract
resolveExerciseTutorial({exerciseId,variantId,rigProfileId,capabilities}) returns canonical exercise identity, mediaType (animation/gif/existing_fallback), approved asset reference, version, duration if known, accessibility text and fallback reason. Only published compatible clips may resolve. Exact variation match required; never substitute standard push-up for kneeling, single-arm or elevated variation. Preserve existing GIF lookup and missing-media behavior. Do not expose private recording IDs or admin endpoints.
## Integration order
MI-08A: one standard push-up in existing exercise tutorial viewer; feature flag off by default.
MI-08B: Push-Up Mastery existing participant stages; map actual catalog IDs, preserve qualification and progression rules. Missing variants retain existing media.
MI-08C: Fitness Lab and workout cards; lazy-load only on demand.
MI-08D: assessments and Rugby HQ where canonical exercise identity matches; no scoring or simulator changes.
Each slice independent PR, review, tests, rollback and human acceptance. Do not bulk replace media.
## UX
Existing GIF remains available as fallback and optional user choice where supported. Animation play/pause/restart, loop and supported speed controls; accessible labels, reduced-motion preference, keyboard/touch controls. No camera permission for tutorial playback. Dispose viewer on navigation; avoid simultaneous renderers and eager loading in lists. Failed asset load recovers to GIF without blocking workout.
## Acceptance
Exact ID and variant mapping; unpublished/incompatible/retired clip fallback; missing asset and network failure recovery; no camera access; mobile and desktop; navigate tutorial -> workout -> tutorial three times; verify progress, prescriptions, assessment scoring and competition unchanged. Verify private metadata absent, feature flag rollback, cache invalidation and existing GIF regression. Measure startup/load and memory against baseline; agree budgets before rollout. No publication without admin approval.
## Rollback
Disable resolver flag per consumer, restore existing media path and previous registry pointer. No destructive migration.
