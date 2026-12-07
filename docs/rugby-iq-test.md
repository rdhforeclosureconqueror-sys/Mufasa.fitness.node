# Milele Rugby IQ Test

The attack set contains six formative coaching situations in the authenticated Rugby HQ training area. The player reads numbers, a defensive diagram with movement arrows, and a contextual cue before choosing a call. The cue supplies information beyond the simplified drawing. Calls are locked before feedback; each situation counts once. Supported alternative calls receive equal credit. No timer or pass threshold is claimed. Results are session-only and reset on reload/restart.

The bank covers 2v1 commitment, 2v2 drift/switch, 3v3 wide/unders, 3v2 compression/overs or deeper connection, 3v3 rush/retention, and 4v4 connected hold/retention. It reuses original play IDs and the same scenario engine for all replays. The quiz picture shows the decision frame from the shared unit scenario, with no route overlay or answer feedback. Replay is a teaching illustration, not an outcome predictor or proof that the scored answer wins. National-team film coding, coach calibration, field validation and durable athlete scoring are future work.

World Rugby coaching principles: [recognising and attacking space](https://passport.world.rugby/coaching/key-factor-analysis/running/running-in-attack-recognising-and-attacking-space/) and [back line attack](https://passport.world.rugby/coaching/key-factor-analysis/unit-skills/back-line-attack/). These support scanning, width, depth, communication and support; they do not validate this question bank or a numerical athlete IQ rating.

## Verification and owner gate

Node tests exercise every question/call through the shared engine, scoring alternatives and retention, rejection of unknown IDs and non-mutating shuffle. CI browser tests use actual quiz handlers, all incorrect then all supported calls, score reset, locked inputs, both replay handoffs and invalid event rejection, on desktop and portrait/landscape viewports. The existing real Three.js/WebGL and 3v2 acceptance tests still run. The browser auth fixture is technical UI coverage, not production sign-in or owner acceptance.

Owner should enter Rugby HQ, choose Rugby IQ Test, call a play, check feedback, watch the call, return to the quiz and finish six questions on the physical iPhone. Visual clarity, movement, coaching usefulness and owner UX acceptance remain human-required.

## Rollback

Revert this PR's merge commit with `git revert -m 1 MERGE_SHA` in a rollback branch, review and merge it, then await both Render services. Frontend assets and readiness definitions are affected; no schema changes, production data migration, athlete record writes or Godot package changes are involved. Verify the previous playbook still plays, retired routes remain 410 and the retired browser module remains inert.

## Defense reload and turnover

This four-question practice set uses the same answer locking and scoring as the original play calls. The defense questions stay in match order. The field pictures show the moment of choice and the quiz reveals the complete coaching replay on demand after the fourth answer. The sequence covers resetting off the wing, defending the edge without giving up the cutback, recognizing the isolated scrum-half and reloading behind the new carrier.

The approved asset has stable ID `defense_reload_and_reconnect` and lives in its [media folder](../public/exercise-demos/gifs/defense_reload_and_reconnect/README.md). The [production manifest](project-management/exercise-gif-production-manifest.json) tracks it as a tactical scenario, outside the exercise catalog count.

On a phone, complete the four decisions, verify the GIF plays only from the results, close it and retry. Recheck an original attack call and its simulator handoff. If needed, revert the integration PR to restore the original quiz without altering athlete records.
