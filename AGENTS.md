# Repository agent instructions

## Required delivery workflow for every system

Before changing a system, read [the development delivery contract](docs/project-management/DEVELOPMENT_CONTRACT.md) and [the delivery register](docs/project-management/DELIVERY_REGISTER.md), then inspect the relevant current code, readiness evidence and open PRs. Apply this to fixes, features, audits and bot-driven work. Reconcile unfinished work before creating a duplicate plan, service or task. Follow applicable nested instructions and preserve the readiness and release rules below.

Use PMP-style scope, ownership, dependencies and change control; SDLC planning/design/development/testing/deployment/maintenance in small Agile increments; and measured Define/Measure/Analyze/Improve/Control when optimizing a demonstrated problem. Scale documentation to the change. Do not claim formal certification, statistical proof, or completed acceptance from process labels. Leave the objective, current task, evidence, blockers and next action clear for the next contributor. Follow the contract's entry checklist and handoff format; the delivery register is a planning index, not a replacement for the canonical task board or authenticated acceptance.

## Readiness / Kanban development contract

For every implementation task, before coding, determine whether it affects a readiness card. If it does, record the board ID and card ID, start the card, and select it as `CURRENT` when it is the active task. If significant tracked work has no card, create one through the canonical readiness mechanism rather than leaving it untracked.

Before completion, update every affected card with correlated changed-file evidence, implementation reference, commit/PR when available, automated results, browser/production QA performed, physical-device and human requirements, and blockers/notes. Use `npm run readiness:update -- ...`; it updates both operational state and the repository audit. Do not edit either JSON store directly. A PR number is not required when work starts.

The CLI is machine-authority only. Agents may record implementation completion, repository/file/commit/PR evidence, automated PASS/FAIL, and browser technical evidence. **Agents must never self-approve visual quality, physical-device acceptance, movement naturalness, UX acceptance, or any human-required criterion.** Only the authenticated, authorized Admin UI/API may record human verification.

Development-task definitions and machine evidence are repository-backed in `data/readiness/`; operational status, CURRENT selection, QA, history, and all human state are OPS-backed. Always use `npm run readiness:update -- ...`; never commit generated `data/ops/` state.

If significant tracked work has no applicable card, create a `canonical:false` development card with the CLI. The 20 canonical Avatar requirements, IDs, acceptance rules, and human gates are immutable and cannot be replaced by development cards.

An implementation task is not complete until applicable readiness evidence is updated. Run `npm run readiness:validate` before reporting completion.

## Production-first acceptance and rollback

Owner device acceptance happens after merge and production deployment, never as a prerequisite for merge when no preview environment exists. Merge does not equal owner approval. Each PR requires: an implementation review and a separate criteria-based technical code review (which may be performed by the AI assistant), applicable automated checks, a recorded rollback procedure, and post-deploy owner testing. The AI technical review must inspect the actual diff, verify relevant tests and safeguards, record findings and corrections in the PR, and explicitly identify itself as AI-assisted; it must not be represented as independent human approval. Where GitHub branch protection or CODEOWNERS explicitly requires a human reviewer, that requirement still applies and must not be bypassed. Owner authorization to merge is distinct from post-deployment visual, physical-device, UX, or other human acceptance; agents must never self-certify those criteria. Only authorized human acceptance can close human verification requirements. If owner testing fails, fix through another reviewed PR or revert and redeploy, then retest. Merge changes sequentially, awaiting owner verification before dependent changes. Never force-push main for rollback. For merge commits, use git revert -m 1 on the merge SHA in a rollback branch; for squash commits, revert the squash SHA. Identify affected services and data consequences before merge. Record tests not run as unverified, not passed.
