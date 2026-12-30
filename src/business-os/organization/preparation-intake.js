"use strict";
// Preparation-only durable intake for canonical organizational objectives/work.
// Not an executor, grant issuer, campaign publisher, or general runtime store.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { createConstitutionalKernel } = require("../kernel/kernel");
const { createRoleConfigurationRegistry } = require("./roles");
const { createOrganizationalCoordinator } = require("./coordinator");
const C = require("./contracts");
const KC = require("../kernel/contracts");
const { isDeepStrictEqual: equal } = require("node:util");
const { assessOpportunity } = require("../scout/assessment");
const digest = value => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
const boundedId = value => typeof value === "string" && /^[A-Za-z0-9_.:-]{1,128}$/.test(value);
const problem = (code, status = 400) => Object.assign(new Error(code), { code, status });
function normalize(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some(k => !["productRef", "objective", "idempotencyKey"].includes(k)) ||
      !["push_up", "nutrition", "rugby", "fitness"].includes(input.productRef) || !boundedId(input.idempotencyKey) ||
      typeof input.objective !== "string" || !input.objective.trim() ||
      input.objective.length > 300 || /[\u0000-\u001f\u007f]/.test(input.objective))
    throw problem("invalid_preparation_assignment");
  return { productRef: input.productRef, objective: input.objective.trim(), idempotencyKey: input.idempotencyKey };
}
function normalizeScout(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some(k => !["workId", "grantId", "policyVersionId", "idempotencyKey"].includes(k)) ||
      !["workId", "grantId", "policyVersionId", "idempotencyKey"].every(k => boundedId(input[k])))
    throw problem("invalid_scout_preparation_request");
  return { workId: input.workId, grantId: input.grantId, policyVersionId: input.policyVersionId, idempotencyKey: input.idempotencyKey };
}
function decisionMatches(d, { actorRef, intent, intentId }) {
  return d?.kind === "PolicyDecision" && d.contractVersion === KC.CONTRACT_VERSION && boundedId(d.id) &&
    d.actorId === actorRef && d.grantId === intent.grantId && d.policyVersionId === intent.policyVersionId &&
    d.intentId === intentId && d.outcome === "ALLOW" && Array.isArray(d.reasonCodes) &&
    Number.isFinite(Date.parse(d.evaluatedAt)) && KC.assertEnums(KC.PolicyDecision(d));
}
function createPreparationIntake({ filePath, organizationId, scoutKernel, clock = () => new Date(), id = () => crypto.randomUUID() } = {}) {
  if (!path.isAbsolute(filePath || "") || !boundedId(organizationId))
    throw problem("intake_configuration_invalid", 500);
  const roles = createRoleConfigurationRegistry({ organizationId });
  roles.registerDefaults();
  const empty = () => ({ version: 1, organizationId, records: [] });
  const lockPath = filePath + ".lock";
  function read() {
    let raw;
    try { raw = fs.readFileSync(filePath, "utf8"); }
    catch (error) { if (error.code === "ENOENT") return empty(); throw error; }
    let state;
    try { state = JSON.parse(raw); } catch { throw problem("intake_repository_corrupt", 503); }
    return validate(state);
  }
  function validate(state) {
    try {
      if (![1, 2].includes(state.version) || state.organizationId !== organizationId || !Array.isArray(state.records) ||
          (state.version === 1 ? Object.hasOwn(state, "preparations") : !Array.isArray(state.preparations) || !state.preparations.length)) throw Error();
      const keys = new Set(), ids = new Set();
      for (const entry of state.records) {
        const { checksum, ...value } = entry;
        const { intent, receipt, objective, work, events } = value;
        if (checksum !== digest(value) || JSON.stringify(normalize(intent)) !== JSON.stringify(intent) ||
            !boundedId(receipt.actorRef) || receipt.organizationId !== organizationId ||
            receipt.kind !== "PREPARATION_INTAKE_ONLY" || receipt.executionAuthorized !== false ||
            receipt.idempotencyKey !== intent.idempotencyKey || receipt.payloadDigest !== digest(intent) ||
            objective.kind !== "OrganizationalObjective" || work.kind !== "OrganizationalWorkItem" ||
            objective.contractVersion !== C.CONTRACT_VERSION || work.contractVersion !== C.CONTRACT_VERSION ||
            objective.organizationId !== organizationId || work.organizationId !== organizationId ||
            work.objectiveRef !== objective.id || work.state !== "ELIGIBLE" ||
            work.missionType !== "DISCOVER_CANDIDATE" || work.eligibleRoleIds?.length !== 1 ||
            work.eligibleRoleIds[0] !== "SMART_SCOUT" || objective.budget?.maxCost !== 0 || work.budget?.maxCost !== 0 ||
            objective.authorityRefs?.length !== 1 || objective.authorityRefs[0] !== receipt.id ||
            work.authorityRefs?.length !== 1 || work.authorityRefs[0] !== receipt.id ||
            !Array.isArray(events) || events.length !== 3 ||
            events.some(e => e.organizationId !== organizationId) ||
            keys.has(intent.idempotencyKey) || [receipt.id, objective.id, work.id].some(x => !boundedId(x) || ids.has(x)) ||
            new Set([receipt.id, objective.id, work.id]).size !== 3) throw Error();
        C.OrganizationalObjective(objective); C.OrganizationalWorkItem(work);
        keys.add(intent.idempotencyKey);
        for (const x of [receipt.id, objective.id, work.id]) ids.add(x);
      }
      const preparedWorks = new Set(), preparationKeys = new Set();
      for (const entry of state.preparations || []) {
        const { checksum, ...value } = entry;
        const { intent, actorRef, receiptRef, assignmentIntentId, scoutIntentId, assignmentDecision, work, assignment, artifact, events } = value;
        const original = state.records.find(r => r.work.id === intent.workId);
        if (checksum !== digest(value) || !equal(normalizeScout(intent), intent) || !boundedId(actorRef) ||
            !original || receiptRef !== original.receipt.id || intent.grantId === receiptRef ||
            preparedWorks.has(intent.workId) || preparationKeys.has(intent.idempotencyKey) ||
            !boundedId(assignmentIntentId) || !boundedId(scoutIntentId) || assignmentIntentId === scoutIntentId ||
            !decisionMatches(assignmentDecision, { actorRef, intent, intentId: assignmentIntentId }) ||
            !equal(work, { ...original.work, authorityRefs: [intent.grantId], state: "ASSIGNED", version: original.work.version + 1,
              intakeReceiptRef: receiptRef, assignmentPolicyDecisionRef: assignmentDecision.id }) ||
            assignment.kind !== "RoleAssignment" || assignment.contractVersion !== C.CONTRACT_VERSION ||
            assignment.organizationId !== organizationId || assignment.workId !== work.id || assignment.roleId !== "SMART_SCOUT" ||
            assignment.roleVersion !== 1 || assignment.actorRef !== actorRef || assignment.status !== "ACTIVE" ||
            !Number.isFinite(Date.parse(assignment.assignedAt)) || artifact.kind !== "WorkArtifact" ||
            artifact.contractVersion !== C.CONTRACT_VERSION || artifact.artifactType !== "ScoutAssessment" ||
            artifact.organizationId !== organizationId || artifact.workId !== work.id || artifact.missionRunRef !== scoutIntentId ||
            artifact.producingRoleId !== assignment.roleId || artifact.producingRoleVersion !== 1 || artifact.producingActorRef !== actorRef ||
            artifact.status !== "REVIEW_REQUIRED" || artifact.version !== 1 || artifact.correlationId !== work.correlationId ||
            artifact.causationId !== work.id || !equal(artifact.applicableScope, ["PREPARATION_ONLY"]) ||
            !Number.isFinite(Date.parse(artifact.createdAt))) throw Error();
        const assessment = artifact.assessment;
        if (assessment.kind !== "ScoutPreparationAssessment" || assessment.workId !== work.id ||
            assessment.assignmentId !== assignment.id || assessment.authorityRef !== intent.grantId ||
            assessment.classification !== "INTERNAL_EVIDENCE_GAP_ONLY" || assessment.externalExecutionAuthorized !== false ||
            assessment.analystAdvanceAuthorized !== false || !decisionMatches(assessment.policyDecision, { actorRef, intent, intentId: scoutIntentId }) ||
            assessment.policyDecisionRef !== assessment.policyDecision.id ||
            !equal(assessment.assessment, assessOpportunity({ observations: [], unknowns: ["No verified market observations supplied"], productReadiness: "UNKNOWN" })) ||
            !equal(artifact.limitations, assessment.assessment.limitations) ||
            !equal(artifact.sourceEvidenceRefs, [receiptRef, assignmentDecision.id, assessment.policyDecisionRef]) ||
            !equal(artifact.provenance, { inputRefs: [receiptRef], assignmentRef: assignment.id, authorityRef: intent.grantId,
              policyDecisionRefs: [assignmentDecision.id, assessment.policyDecisionRef] }) ||
            !Array.isArray(events) || events.length !== 2 ||
            events[0].type !== "ROLE_ASSIGNED" || events[0].subject !== work.id ||
            !equal(events[0].payload, { actorRef, roleId: "SMART_SCOUT", correlationId: work.correlationId,
              policyDecisionRef: assignmentDecision.id, intakeReceiptRef: receiptRef }) ||
            events[1].type !== "SCOUT_PREPARATION_RECORDED" || events[1].subject !== artifact.id ||
            !equal(events[1].payload, { actorRef, workId: work.id, correlationId: work.correlationId, policyDecisionRef: assessment.policyDecisionRef }) ||
            events.some(e => e.organizationId !== organizationId || !Number.isFinite(Date.parse(e.at)) || typeof e.idempotencyKey !== "string") ||
            [assignment.id, artifact.id, assignmentDecision.id, assessment.policyDecisionRef, assignmentIntentId, scoutIntentId].some(v => !boundedId(v) || ids.has(v)) ||
            new Set([assignment.id, artifact.id, assignmentDecision.id, assessment.policyDecisionRef, assignmentIntentId, scoutIntentId]).size !== 6) throw Error();
        C.OrganizationalWorkItem(work); C.RoleAssignment(assignment); C.WorkArtifact(artifact);
        preparedWorks.add(intent.workId); preparationKeys.add(intent.idempotencyKey);
        for (const v of [assignment.id, artifact.id, assignmentDecision.id, assessment.policyDecisionRef, assignmentIntentId, scoutIntentId]) ids.add(v);
      }
    } catch { throw problem("intake_repository_corrupt", 503); }
    return state;
  }
  function save(state) {
    const serialized = JSON.stringify(state);
    validate(JSON.parse(serialized));
    const temp = filePath + "." + crypto.randomUUID() + ".tmp";
    try {
      const fd = fs.openSync(temp, "wx", 0o600);
      try { fs.writeFileSync(fd, serialized); fs.fsyncSync(fd); }
      finally { fs.closeSync(fd); }
      fs.renameSync(temp, filePath);
      const dir = fs.openSync(path.dirname(filePath), "r");
      try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
    } finally { fs.rmSync(temp, { force: true }); }
  }
  function submit(input, { actorRef, actorOrganizationId } = {}) {
    // Caller must supply server-authenticated, permission-checked identity.
    // Intake receipts are attribution, never kernel execution grants.
    if (!boundedId(actorRef) || actorOrganizationId !== organizationId) throw problem("intake_actor_scope_invalid", 403);
    const intent = normalize(input);
    return withLock(() => {
      const state = read();
      const prior = state.records.find(x => x.intent.idempotencyKey === intent.idempotencyKey);
      if (prior) {
        if (prior.receipt.actorRef !== actorRef || prior.receipt.payloadDigest !== digest(intent))
          throw problem("intake_idempotency_conflict", 409);
        return { replayed: true, receipt: prior.receipt, objective: prior.objective, work: prior.work };
      }
      const at = clock().toISOString();
      const receipt = { id: "intake:" + id(), kind: "PREPARATION_INTAKE_ONLY", organizationId,
        actorRef, idempotencyKey: intent.idempotencyKey, payloadDigest: digest(intent), at, executionAuthorized: false };
      const objectiveId = "objective:" + id(), workId = "work:" + id();
      const kernel = createConstitutionalKernel({ clock: () => new Date(at) });
      kernel.registerActor({ id: "SYSTEM", type: "SYSTEM", status: "ACTIVE" });
      const coordinator = createOrganizationalCoordinator({ organizationId, roleRegistry: roles, kernel,
        clock: () => new Date(at), runtimeInvoker: async () => { throw problem("intake_execution_forbidden", 403); } });
      const objective = coordinator.objective({ id: objectiveId, organizationId, objective: intent.objective,
        successCriteria: ["Reviewable campaign preparation draft"], priority: "HIGH",
        scope: ["PREPARATION_ONLY", intent.productRef], budget: { currency: "USD", maxCost: 0 },
        riskBoundary: "LOW", authorityRefs: [receipt.id], evidenceRefs: [receipt.id], status: "ACTIVE" });
      const work = coordinator.createWork({ id: workId, organizationId, objectiveRef: objectiveId,
        missionType: "DISCOVER_CANDIDATE", eligibleRoleIds: ["SMART_SCOUT"], inputArtifactRefs: [],
        dependencyWorkRefs: [], authorityRefs: [receipt.id], policyRefs: ["SCOUT_REASONING_POLICY_V1", "PREPARATION_ONLY"],
        budget: { currency: "USD", maxCost: 0 }, riskBoundary: "LOW",
        correlationId: receipt.id, causationId: objectiveId, idempotencyKey: intent.idempotencyKey });
      if ([receipt.id, objectiveId, workId].some(x => !boundedId(x)) ||
          new Set([receipt.id, objectiveId, workId]).size !== 3 ||
          state.records.some(x => [x.receipt.id, x.objective.id, x.work.id].some(v => [receipt.id, objectiveId, workId].includes(v))))
        throw problem("intake_identity_conflict", 500);
      const value = { intent, receipt, objective, work, events: coordinator.events() };
      state.records.push({ ...value, checksum: digest(value) });
      save(state);
      return { replayed: false, receipt, objective, work };
    });
  }
  function withLock(fn) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
    let lock;
    try { lock = fs.openSync(lockPath, "wx", 0o600); }
    catch (error) { if (error.code === "EEXIST") throw problem("intake_repository_busy", 503); throw error; }
    try {
      return fn();
    } finally { fs.closeSync(lock); fs.unlinkSync(lockPath); }
  }
  // Internal trusted service only. The kernel must come from an existing authority
  // provider; this store never issues grants or restores their validity from disk.
  function prepareScout(input, { actorRef, actorOrganizationId } = {}) {
    if (!boundedId(actorRef) || actorOrganizationId !== organizationId) throw problem("scout_actor_scope_invalid", 403);
    if (!scoutKernel || typeof scoutKernel.authorize !== "function") throw problem("scout_authority_provider_unavailable", 503);
    const intent = normalizeScout(input);
    return withLock(() => {
      const state = read(), prior = (state.preparations || []).find(p => p.intent.idempotencyKey === intent.idempotencyKey || p.intent.workId === intent.workId);
      if (prior) {
        if (prior.actorRef !== actorRef || !equal(prior.intent, intent)) throw problem("scout_preparation_conflict", 409);
        // Historical decisions do not establish present authority; deny revoked,
        // expired or switched-off grants before disclosing the replay.
        const resourceScope = "organization:" + organizationId + ":work:" + intent.workId;
        for (const [actionType, payload] of [
          ["organization.assign", { workId: intent.workId, intakeReceiptRef: prior.receiptRef, roleId: "SMART_SCOUT", mode: "INTERNAL_EVIDENCE_GAP_ONLY" }],
          ["scout.prepare", { workId: intent.workId, assignmentId: prior.assignment.id, mode: "INTERNAL_EVIDENCE_GAP_ONLY" }]
        ]) {
          const auth = scoutKernel.authorize({ actorId: actorRef, intentId: "replay:" + crypto.randomUUID(), grantId: intent.grantId,
            policyVersionId: intent.policyVersionId, actionType, resourceScope, payload });
          if (!auth.ok || !auth.grant.resourceScopes.includes(resourceScope)) throw problem("scout_preparation_authority_denied", 403);
        }
        return { replayed: true, work: prior.work, assignment: prior.assignment, artifact: prior.artifact };
      }
      const original = state.records.find(r => r.work.id === intent.workId);
      if (!original) throw problem("scout_work_not_found", 404);
      if (intent.grantId === original.receipt.id) throw problem("scout_preparation_authority_denied", 403);
      const assignmentIntentId = "assign:" + crypto.randomUUID(), scoutIntentId = "prepare:" + crypto.randomUUID();
      // Stage coordinator lifecycle events in a private canonical kernel. Live
      // authority is still checked by the trusted provider for both actions.
      // This prevents shared outbox publication before the atomic durable commit.
      const stagedKernel = createConstitutionalKernel({ clock });
      const coordinatorKernel = Object.freeze({
        authorize: request => scoutKernel.authorize(request),
        recordLifecycleEvent: event => stagedKernel.recordLifecycleEvent(event)
      });
      const coordinator = createOrganizationalCoordinator({ organizationId, roleRegistry: roles, kernel: coordinatorKernel, clock,
        runtimeInvoker: async () => { throw problem("intake_execution_forbidden", 403); } });
      // Recreate only the validated intake records through canonical methods.
      // No coordinator Map hydration or grant issuance is performed.
      coordinator.objective(original.objective);
      coordinator.createWork({ ...original.work, idempotencyKey: original.intent.idempotencyKey });
      const { assignment, decision: assignmentDecision } = coordinator.assignPreparation(intent.workId, {
        actorRef, grantId: intent.grantId, policyVersionId: intent.policyVersionId, intentId: assignmentIntentId, intakeReceiptRef: original.receipt.id });
      const artifact = coordinator.recordScoutPreparation(assignment.id, {
        grantId: intent.grantId, policyVersionId: intent.policyVersionId, intentId: scoutIntentId });
      const work = coordinator.getWork(intent.workId);
      const value = { intent, actorRef, receiptRef: original.receipt.id, assignmentIntentId, scoutIntentId,
        assignmentDecision, work, assignment, artifact, events: coordinator.events().slice(3) };
      const ids = [assignment.id, artifact.id, assignmentDecision.id, artifact.assessment.policyDecisionRef, assignmentIntentId, scoutIntentId];
      const existing = new Set(state.records.flatMap(r => [r.receipt.id, r.objective.id, r.work.id]));
      for (const p of state.preparations || []) for (const v of [p.assignment.id, p.artifact.id, p.assignmentDecision.id,
        p.artifact.assessment.policyDecisionRef, p.assignmentIntentId, p.scoutIntentId]) existing.add(v);
      if (ids.some(v => !boundedId(v) || existing.has(v)) || new Set(ids).size !== ids.length) throw problem("scout_identity_conflict", 500);
      state.version = 2;
      state.preparations = [...(state.preparations || []), { ...value, checksum: digest(value) }];
      save(state);
      return { replayed: false, work, assignment, artifact };
    });
  }
  // Trusted server-only attribution lookup; never interprets the receipt as authority.
  function getIntakeSource(workId) {
    const state = read();
    const original = state.records.find(r => r.work.id === workId);
    if (!original) return null;
    return { receipt: original.receipt, work: original.work, productRef: original.intent.productRef,
      prepared: (state.preparations || []).some(p => p.work.id === workId) };
  }
  function listOwnerIntakes(actorRef) {
    if (!boundedId(actorRef)) throw problem("intake_actor_scope_invalid", 403);
    const { records, preparations = [] } = read();
    const byWork = new Map(preparations.map(p => [p.work.id, p]));
    return records.filter(r => r.receipt.actorRef === actorRef).map(r => {
      const prepared = byWork.get(r.work.id);
      return { workId: r.work.id, receiptRef: r.receipt.id, productRef: r.intent.productRef, objective: r.objective.objective,
        state: prepared?.work.state || r.work.state, artifact: prepared?.artifact || null };
    });
  }
  function snapshot() {
    const { records, preparations = [] } = read();
    const byWork = new Map(preparations.map(p => [p.work.id, p]));
    return { scope: "MARKETING_PREPARATION_ONLY", status: records.length ? "PREPARATION_INTAKE_ONLY" : "NO_ACTIVITY_OBSERVED",
      objectives: records.map(x => x.objective), work: records.map(x => byWork.get(x.work.id)?.work || x.work),
      events: [...records.flatMap(x => x.events), ...preparations.flatMap(p => p.events)],
      artifacts: preparations.map(p => p.artifact), assignments: preparations.map(p => p.assignment), roles: roles.list() };
  }
  return Object.freeze({ submit, prepareScout, getIntakeSource, listOwnerIntakes, snapshot });
}
module.exports = { createPreparationIntake };
