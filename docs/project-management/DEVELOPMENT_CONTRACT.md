# Development delivery contract

Applies to every system and to human and automated contributors. The purpose is to finish useful, verifiable user journeys while preserving working behavior and making unfinished work visible. User instructions govern scope; existing authorization, readiness, security and release requirements remain in force. This is a practical workflow informed by project management, Agile and Six Sigma; it is not a claim of formal PMP or Six Sigma certification.

## Sources of truth

- Current code and observed behavior establish what exists. Open PRs establish proposed changes, not delivered capability.
- The canonical readiness mechanism owns task definitions, machine evidence and operational state under the rules in [AGENTS.md](../../AGENTS.md). Do not create another task database or edit readiness JSON directly.
- [The delivery register](DELIVERY_REGISTER.md) indexes priorities, dependencies and unresolved work. It is a dated planning view, not a live board or human-acceptance authority.
- System requirements and change logs describe intended behavior. Reconcile conflicts with the user's latest scope and actual code; do not silently discard older capabilities.

## Entry checklist before implementation

1. **Recover the objective.** Name the system, intended user, outcome and reason this is the next useful increment. Read applicable instructions, system plan and current register.
2. **Reconcile unfinished work.** Inspect relevant current code, open PR diffs, merged changes since the last handoff, task evidence and known acceptance failures. Search by capability as well as name. Start with the relevant recent PRs; expand older history when dependencies or overlap require it. Do not audit the whole repository for a small fix.
3. **Classify existing work.** Reuse delivered work; resume a suitable pending PR; amend an outdated plan; or propose superseding redundant work with explicit links and retained requirements. An open PR is not automatically missing functionality. Do not bulk-close, merge or revive old PRs based only on titles or age.
4. **Set scope and ownership.** Record objective, included/excluded behavior, acceptance criteria, dependencies, known risks, implementation responsibility and who verifies human criteria. Usually the implementing contributor owns technical work and Rashad owns product decisions and phone acceptance. Do not assign other people without their agreement.
5. **Select the task.** Use the canonical readiness CLI to create/reuse, start and select the applicable card. For a separate checkout, local CURRENT selection is not proof that the production operational board was updated. Avoid claiming otherwise.
6. **Choose one increment.** Prefer the smallest complete journey that removes the current bottleneck. Keep one implementation increment active per contributor; coordinate shared files and dependencies rather than imposing a global lock on unrelated work. Record the next item and why it follows.

For a small reversible fix, a concise task/PR description can contain this information. Do not demand a large charter, new approval meeting or new document for every edit. Continue already-authorized work; ask only when a decision or missing authority actually blocks it.

## Manage scope and unfinished work

Each significant increment needs an observable completion condition, not an arbitrary completion percentage. Separate implementation, automated verification, deployment and owner acceptance. Mark unknown or untested behavior explicitly.

When scope changes, record the request, affected requirement, impact on dependencies/tests and the revised next action. Put unrelated suggestions in the backlog rather than expanding the active PR. Do not invent deadlines or effort estimates; if an estimate is useful, label assumptions and uncertainty. Prioritize observed breakage and dependencies on the user journey before cosmetic expansion.

On entering a system with multiple unfinished processes, produce a compact reconciliation: **existing / pending / blocked / possibly superseded / next action**, with links. Investigate suspected duplicates before deciding their disposition. Reuse existing services, storage and task infrastructure.

## Apply SDLC within each Agile increment

SDLC means **Software Development Life Cycle**. Its phases may overlap and repeat during iterative development; this contract does not require a one-pass waterfall.

| Phase | Required practical output |
| --- | --- |
| Planning | User capability and flow, requirements, scope, dependencies, acceptance and relevant risks; an SRS when complexity warrants it |
| Design | Screen/route/API/data ownership and authorization mapping; explain reuse and error/empty states |
| Development | Small coherent change using existing contracts; preserve adjacent working journeys |
| Testing | Appropriate checks against acceptance, failure paths and relevant regression boundaries; record actual results |
| Deployment | Reviewed release, applicable passing checks, rollback and verified deployed version; production-first owner testing per AGENTS |
| Maintenance | Observe failures/feedback, resolve or backlog them, update evidence and refine the next increment |

Use short feedback loops. A planning artifact is not an implemented feature; passing tests do not establish owner UX acceptance. Do not rebuild working components to make a new plan look complete.

## Optimize using Define Measure Analyze Improve Control

Use this Six Sigma-informed loop for a demonstrated defect or performance problem, scaled to available evidence:

1. **Define:** describe the affected user action and expected outcome.
2. **Measure:** reproduce and record a baseline with account/role, date window, units, conditions and denominator where applicable. Missing data is unknown, not zero. Use disposable fixtures when production writes are unnecessary.
3. **Analyze:** trace UI to API to canonical storage/readback. Test likely causes; distinguish observation, hypothesis and confirmed root cause.
4. **Improve:** make the smallest supported correction and compare against the baseline under comparable conditions.
5. **Control:** retain appropriate regression coverage, diagnostics and a clear owner retest so the defect does not quietly return.

Do not claim a quantified improvement without before/after evidence. Synthetic tests do not prove real demand, measured athlete improvement or production conversion. Statistical process-control calculations are optional and require appropriate data; they are not a gate for ordinary development.

## Definition of done and release

- Acceptance criteria are traceable to changed behavior and evidence; changed files are correlated with the applicable readiness card using the CLI.
- Implementation review and a separate criteria-based AI-assisted technical review of the actual diff are recorded honestly. Follow branch protections and existing human requirements.
- Relevant automated checks pass; tests not run and known failures are explicit. For documentation-only changes, validate links, consistency, readiness and diff; do not add tests that merely mirror prose.
- No private records, secrets or generated OPS state are committed. Preserve account isolation, role/entitlement boundaries and system-specific safety restrictions.
- Record rollback, affected services and data consequences. Follow production-first merge/deploy/owner testing and dependent-release sequencing in AGENTS.
- Runtime releases require deployment evidence and an owner checklist. Documentation-only releases require repository readback and do not claim a product deployment or phone acceptance.
- Carry unresolved acceptance or follow-up work into the next task. Never mark an entire system done because one PR merged.

## Handoff at the end of each increment

Use this compact format in the PR/task and concise user report:

```text
Objective and user journey:
Current scope and readiness card:
Existing work reused / unfinished PR disposition:
Changed behavior or document:
Evidence: checks, deployment and attributed owner feedback:
Unverified criteria and blockers:
Rollback and data impact:
Next action, responsible role and dependency:
```

Update the delivery register when priorities, dependencies or next actions materially change. Preserve historical evidence and distinguish a contributor's recommendation from an approved product scope. No automatic outreach, bot scheduling, spending, production writes or new approval authority is granted by this contract.
