# Exercise GIF upload standard

Owner decision: every new exercise animation has a dedicated folder keyed by its canonical exercise ID, and a matching delivery filename `<exercise_id>.gif`. Provide the owner with the named GIF and direct GitHub upload URL for the existing destination folder before upload. Original device-renamed filenames remain accepted; the folder is the proposed identity, not proof of technique or approval.

New canonical destination: `public/exercise-demos/gifs/<exercise_id>/<exercise_id>.gif`. Preserve legacy uploaded assets and their review references; do not move or rename them without reconciliation. Create each destination folder with a README before delivery. Validate IDs against the exercise catalog before customer publication. Multiple candidate files in one folder remain review-only; never silently replace an approved asset. Each successful frontend deployment discovers new uploads. Owner technique approval remains mandatory before customer distribution. Track duplicate content, rejected files and rollback history.

Acceptance: named delivery and matching upload link; device-renamed upload discovered under correct proposed ID; unknown IDs held for review; existing 12 candidates preserved; no automatic customer publication.
