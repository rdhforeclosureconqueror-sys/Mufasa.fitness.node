"use strict";
// Preparation-only durable intake for canonical organizational objectives/work.
// Not an executor, grant issuer, campaign publisher, or general runtime store.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { createConstitutionalKernel } = require("../kernel/kernel");
const { createRoleConfigurationRegistry } = require("./roles");
const { createOrganizationalCoordinator } = require("./coordinator");
const C = require("./contracts");
const digest = value => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
const boundedId = value => typeof value === "string" && /^[A-Za-z0-9_.:-]{1,128}$/.test(value);
const problem = (code, status = 400) => Object.assign(new Error(code), { code, status });
function normalize(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some(k => !["productRef", "objective", "idempotencyKey"].includes(k)) ||
      input.productRef !== "push_up" || !boundedId(input.idempotencyKey) ||
      typeof input.objective !== "string" || !input.objective.trim() ||
      input.objective.length > 300 || /[\u0000-\u001f\u007f]/.test(input.objective))
    throw problem("invalid_preparation_assignment");
  return { productRef: input.productRef, objective: input.objective.trim(), idempotencyKey: input.idempotencyKey };
}
function createPreparationIntake({ filePath, organizationId, clock = () => new Date(), id = () => crypto.randomUUID() } = {}) {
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
    try {
      state = JSON.parse(raw);
      if (state.version !== 1 || state.organizationId !== organizationId || !Array.isArray(state.records)) throw Error();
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
    } catch { throw problem("intake_repository_corrupt", 503); }
    return state;
  }
  function save(state) {
    const temp = filePath + "." + crypto.randomUUID() + ".tmp";
    try {
      const fd = fs.openSync(temp, "wx", 0o600);
      try { fs.writeFileSync(fd, JSON.stringify(state)); fs.fsyncSync(fd); }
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
    fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
    let lock;
    try { lock = fs.openSync(lockPath, "wx", 0o600); }
    catch (error) { if (error.code === "EEXIST") throw problem("intake_repository_busy", 503); throw error; }
    try {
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
    } finally { fs.closeSync(lock); fs.unlinkSync(lockPath); }
  }
  function snapshot() {
    const { records } = read();
    return { status: records.length ? "PREPARATION_INTAKE_ONLY" : "NO_ACTIVITY_OBSERVED",
      objectives: records.map(x => x.objective), work: records.map(x => x.work),
      events: records.flatMap(x => x.events), artifacts: [], roles: roles.list() };
  }
  return Object.freeze({ submit, snapshot });
}
module.exports = { createPreparationIntake };
