# Explained original-playbook GIFs

Each of the eight original plays has a 720×1040 portrait GIF and a still PNG. Every GIF loops through read, threat, release, connected continuation and adjustment in approximately 13 seconds. Numbered tags may move aside with leader lines to keep converging players legible; small dots retain the exact model positions. Ball flight, wrap exchanges and all player trajectories come from `rugby-playbook-data.js` via `scenario` and `sample`. No team diagrams are inputs.

The selected play's explained GIF appears in the original playbook under “Learn this play with an explained GIF.” It stays still until Play GIF is pressed; Stop GIF, closing its section, resetting or changing the live scenario restores the poster. This also applies to reduced-motion users. A transcript remains readable without animation, and the GIF has a download link. Its labelled example is fixed; changing live format/defense/receiver does not regenerate it. GIF buttons are excluded from the expanded Three.js scenario-control panel.

Regenerate with `python3 scripts/generate-rugby-playbook-gifs.py` using Node.js, Pillow 13.x and DejaVu Sans. Custom compatible font paths may be set with RUGBY_GIF_FONT and RUGBY_GIF_FONT_BOLD. Caption overflow and unplaceable number tags fail the build rather than silently clipping. The manifest records actual decoded frame counts, durations, sizes and SHA-256 hashes. Re-run focused tests and inspect examples after regeneration. These are teaching examples, not predictions of match success; field validation remains pending.

## Verification

`node --test test/rugby-playbook-gifs.test.js test/rugby-original-playbook.test.js test/rugby-tactical-board.test.js test/quins-threejs-existing-drills.test.js test/rugby-iq.test.js`

The GIF generator decodes every saved animation with Pillow. Node tests parse the actual GIF blocks/durations and verify all GIF/PNG hashes, catalog compatibility and legal wrap ownership. CI browser coverage loads and decodes all eight GIFs, switches play/stop/poster, closes animation, verifies fixed examples do not change live choices, and reruns existing real WebGL and quiz tests at desktop and portrait/landscape viewport sizes. Technical inspection does not approve physical-device readability, movement naturalness or coaching usefulness; those remain owner checks after deployment.

## Rollback

Revert this PR's merge commit with `git revert -m 1 MERGE_SHA` on a rollback branch, review and merge, then verify both Render services. This changes static assets, catalog display metadata and frontend controls only; no production athlete data, schema, Godot package or retired tactical routes are changed. The existing live simulator and quiz remain available if the GIF fails to load; the transcript and download link remain alongside the image.
