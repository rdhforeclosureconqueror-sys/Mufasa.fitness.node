"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createConstitutionalKernel } = require("../src/business-os/kernel/kernel");
const { createRoleConfigurationRegistry } = require("../src/business-os/organization/roles");
const { createOrganizationalCoordinator } = require("../src/business-os/organization/coordinator");
const { createCommandCenterService } = require("../src/business-os/command/service");
const { createControlledLiveService } = require("../src/business-os/real-world/controlled-live");

const clock = () => new Date("2026-12-23T12:00:00Z");
function fixture() {
  let n = 0;
  const id = () => "mkt-fixture-" + (++n);
  const kernel = createConstitutionalKernel({ id });
  kernel.registerActor({ id: "SYSTEM", type: "SYSTEM", status: "ACTIVE" });
  kernel.registerActor({ id: "fixture-actor", type: "AI_AGENT", status: "ACTIVE" });
  kernel.issueGrant({ id: "fixture-grant", issuerActorId: "SYSTEM",
    subjectActorId: "fixture-actor", actionScopes: ["organization.assign"],
    resourceScopes: ["organization:fixture-org"], constraints: {} });
  const roles = createRoleConfigurationRegistry({ organizationId: "fixture-org" });
  roles.registerDefaults();
  const coordinator = createOrganizationalCoordinator({
    organizationId: "fixture-org", roleRegistry: roles, kernel, id, clock,
    runtimeInvoker: async () => { throw Error("execution_not_permitted_in_intake_probe"); }
  });
  return { coordinator, roles };
}
function seed({coordinator}) {
  coordinator.objective({ id: "mkt-fixture-objective", organizationId: "fixture-org",
    objective: "Prepare a Push-Up Challenge campaign (synthetic probe)",
    successCriteria: ["reviewable draft"], priority: "HIGH",
    scope: ["synthetic preparation only"], budget: { currency: "USD", maxCost: 0 },
    riskBoundary: "LOW", authorityRefs: ["fixture-grant"],
    evidenceRefs: ["fixture:intent"], status: "ACTIVE" });
  return coordinator.createWork({ id: "mkt-fixture-work", organizationId: "fixture-org",
    objectiveRef: "mkt-fixture-objective", missionType: "DISCOVER_CANDIDATE",
    eligibleRoleIds: ["SMART_SCOUT"], inputArtifactRefs: [],
    dependencyWorkRefs: [], authorityRefs: ["fixture-grant"], policyRefs: ["fixture-policy"],
    budget: { currency: "USD", maxCost: 0 }, riskBoundary: "LOW",
    correlationId: "fixture-corr", causationId: "mkt-fixture-objective",
    idempotencyKey: "fixture:mkt-intake" });
}
function command(extra = {}) {
  return createCommandCenterService({ controlledLiveService: createControlledLiveService({clock}), ...extra });
}
test("canonical marketing preparation work is visible through the existing read-model injection seam", () => {
  const f = fixture();
  const work = seed(f);
  const c = command({ organizationReader: () => ({
    status: "ACTIVE", objectives: [...f.coordinator.data.objectives.values()],
    work: f.coordinator.listWork(), artifacts: f.coordinator.listArtifacts(),
    events: f.coordinator.events(), roles: f.roles.list()
  }) });
  const summary = c.summary();
  assert.equal(work.state, "ELIGIBLE");
  assert.equal(summary.missions.length, 1);
  assert.equal(summary.missions[0].id, "mkt-fixture-objective");
  assert.equal(summary.work[0].id, work.id);
  assert.equal(summary.work[0].role, "SMART_SCOUT");
  assert.equal(summary.controlledLive.authorizationState, "NOT_AUTHORIZED");
  assert.deepEqual(f.coordinator.listArtifacts(), []);
});
test("without a scoped organization reader the read model does not invent campaign activity", () => {
  const f = fixture();
  seed(f);
  const summary = command().summary();
  assert.equal(summary.organization.status, "NO_ACTIVITY_OBSERVED");
  assert.deepEqual(summary.missions, []);
  assert.deepEqual(summary.work, []);
  assert.deepEqual(f.coordinator.listArtifacts(), []);
});
test("diagnostic baseline: independent in-memory coordinator instances do not share work", () => {
  const first = fixture();
  const second = fixture();
  seed(first);
  assert.equal(first.coordinator.listWork().length, 1);
  assert.deepEqual(second.coordinator.listWork(), []);
  assert.deepEqual(first.coordinator.listArtifacts(), []);
});
