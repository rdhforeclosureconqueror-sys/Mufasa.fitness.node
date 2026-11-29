# Original playbook release

## Change and scope

The existing authenticated Rugby HQ replaces its Four Ps with Perceive, Position, Provoke, Progress, and replaces its six-player sandbox and team-specific tactical lesson with eight original 2/3/4-player combinations. Players select the unit, intended receiver and defensive picture, then study staged diagrams, player jobs, cues, mechanisms, counters and adjustments. The existing generic 2v1/2v2/3v2 decision drills remain available.

The team tactical service, protected client lesson and old philosophy documents are removed from the current source tree. Retired API endpoints return 410 with no tactical payload, including for old clients. The new authenticated catalog endpoint is `/api/rugby/playbook`. The rebuilt Godot package substitutes original three-player unders/overs demonstrations. The optional Three.js mirror retains the two generic drills; it no longer registers the removed team lesson.

These are illustrative teaching walkthroughs, not a calibrated match prediction engine. Defense varies with the chosen picture and nearby threats; selection does not leak the future receiver to defenders. Diagram coverage is measured rather than converted into guaranteed tries. National-team film coding, field validation, and human visual/device acceptance remain pending. The fourth defender stays present in 3v4. Git history and external uploads are not erased by this release.

## Validation and review criteria

- All eight combinations, supported formats, six defensive pictures and receiver options execute in the shared model.
- Both wrap exchanges and other passes travel backward in the illustrated coordinates.
- No future-receiver influence on the pre-reception defensive picture; mirrored plays preserve coverage assessments.
- Authenticated new API and retired-route responses tested through actual HTTP requests.
- Authenticated HQ loading, player counts, replay/reset, ball reception, pause/cancellation, mobile width and touch controls checked by a local UI harness. This harness stubs auth only in its local browser; it is not production auth verification or owner acceptance.
- Godot 4.5.1 import, scene smoke, Web export and manifest/hash contracts apply to the new package.
- Broader rugby regression failures must be compared to unchanged base commit `9494cce10f24cf7c66494157ffb422bfb9f6fb0d`; do not claim the entire suite passes.

## Deployment and rollback

Affected services: Mufasafitsite static frontend and Mufasa.fitness.node backend. Both deploy main automatically. No database migrations or athlete-record changes.

Before merge, confirm the branch includes the validated game export, CI checks and an AI-assisted actual-diff technical review. The candidate-publishing workflow is limited to the named same-repository development branches, checks the expected head, validates asset names/hashes, and publishes only the game directory. It cannot push main.

After deployment verify the frontend commit and original catalog bytes, changed HQ philosophy/loader, replacement assets and retired API 410 responses. Check the rebuilt game manifest and `/health`. Owner then tests signed-in navigation, diagrams and game on a physical device. Do not record human acceptance from machine checks.

If the new module fails, make a reviewed forward fix that temporarily removes its HQ loader and returns a clear unavailable state from `/api/rugby/playbook`, while retaining all removals and retired-route tombstones. Keep generic decision drills usable. For game-only issues, restore an original-content-only known-good pack or temporarily disable the game entry. Do not revert the whole release into production without removing the old tactical payload again. No force push and no data rollback are needed.
