# GRM-02E — Live intelligence handoff

Issue #1844; predecessor #1840 accepted. Reuse shared Brain and Analyst policy. The existing simulated bridge is not operational evidence.

## Contract
- Server resolves authenticated owner, organization, work and intake receipt; never accepts client-supplied evidence, scores or candidate identity.
- Input: exact persisted findings ID, version and fingerprint, selected work ID, current approval generation, explicit internal analysis consent. Read through saved findings repository, not provider.
- Bind candidate reference to canonical assignment/work identity; verify its organization and intake. Do not fabricate an OpportunityCandidate or claim Scout SEND_TO_ANALYST disposition.
- Preserve full source reference, receipt references, classification, unknowns and limitations. Provider observations are VERIFIED_PROVIDER, not VERIFIED_OUTCOME. No inferred problem evidence, readiness, product fit or confidence.
- Existing Analyst policy may issue REQUEST_EVIDENCE; this is internal advisory analysis, not experiment advancement. Reject any unexpected advancing disposition in this slice.
- Persist immutable handoff and assessment with deterministic idempotency key scoped to owner, organization, work, intake and exact findings fingerprint. Replays return original record. New findings require a new assessment, preserving history.
- Explicit separate internal-analysis authority must be checked under the authority lock at admission and before commit. Expired/revoked/stale generation fails closed. No reuse of Scout evaluation consent as Analyst authority.
- No provider acquisition, spending, publication, campaign execution, experiment advancement or Council dependency.
- Readback must match exact persisted record; bounded summary by default, detailed evidence on demand.

## Qualification
Foreign scope, stale version, corrupt source, expired/revoked authority, duplicate/concurrent request, restart persistence, unknown preservation, no provider calls, no advancement, authenticated runtime integration and owner acceptance. Minor UI collapse only. Subsequent sprints cover product relevance and supplemental research.
