# Scout lock recovery — GRM-02C.8

New acquisitions use kernel advisory locks on stable `.flock` inodes. Never unlink these inodes. Process exit releases the descriptor. CI verifies local forced termination and concurrent exclusion; production filesystem behavior remains an acceptance gate.

## Production preflight
On the actual backend runtime, verify `command -v flock` and run the batch lifecycle regression against a temporary directory on the persistent mount, not the live evidence directory. Confirm concurrent exclusion and release after process termination. Do not initiate provider calls for this check. If unavailable, hold release or roll back; do not bypass locking.

## Legacy locks
An old `evidence.json.lock` (or batch `.json.lock`) has no trustworthy owner identity. Do not delete based on age. If encountered, report the storage blocker. An authorized operator must first stop all writers and verify exclusive disk access, back up the evidence and state directories, then move only the identified legacy lock to a quarantine filename. Never move `.flock` files, evidence JSON, or receipts. Restart, inspect persisted evidence and require fresh exact consent for missing queries. No automatic provider retry or publication is authorized by this procedure.

Production downtime requires separate approval. This procedure is not evidence that a legacy lock currently exists.
