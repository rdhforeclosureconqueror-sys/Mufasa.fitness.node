# Academy playback and clarity repair

Owner feedback: original diagrams were small and stopped before a useful conclusion; expanded 3v2 execute did not start; an unused 2v3 placeholder was confusing; Four Ps needed academy depth.

## Result

- Eight original combinations now animate continuously from setup through reception and forward continuation to a labeled contact/sequence-complete state. Pause/resume, next stage, reset and replay use the same timeline. Closing or changing a plan cancels pending work. These remain illustrative coaching models, not calibrated match predictions.
- The original playbook has a default Three.js view, with larger numbered labels, ball-carrier rings, route arrows and a shared expanded viewer. The 2D view remains available and continues working when WebGL cannot initialize. The rendering reads the same animated SVG state and does not implement a second tactics engine.
- Explicit play/replay/edit selectors wire each expanded drill to its actual controls. Expanded 3v2 no longer depends on matching a generic Play caption, and Change scenario restores setup before accepting new choices. Keep & run cannot become a pass to an invalid recipient.
- Remove the unsupported 2v3 placeholder; keep the real three-attacker/two-defender drill. Add a visible Watch 3v2 button.
- Each Four Ps lesson has a learning goal, worked example, practice task and explanation/check question. Larger text, grouped explanations and expandable lessons improve reading without adding unsupported performance claims.

## Validation

Model tests cover continuation, terminal outcomes, legal exchanges, continuous samples, flight ownership, mirroring, counts and academy content. Browser acceptance must use real Three.js/WebGL and the actual source handlers: run all eight plays to completion; expand the original diagram and change unit/defense; execute, replay and change a 3v2 scenario; test portrait/landscape/desktop, pause/resume, cancellation and no placeholder. Local auth is a browser-test fixture only; do not claim owner visual, physical-device or UX acceptance.

## Deployment and rollback

Frontend and backend both auto-deploy main; the API imports the shared playbook catalog. No database migration, athlete-record change or Godot package change. Verify deployed hashes for the updated JS/CSS/HTML and preserve the 70-byte retired-asset stub and retired API 410 responses.

If this change fails, revert this PR's merge on a rollback branch with `git revert -m 1 <merge SHA>`, review and deploy. Keep the original-playbook replacement and retirement fixes from PRs 1495/1496. Reverting this repair must not restore team tactical content. Owner live review follows deployment.
