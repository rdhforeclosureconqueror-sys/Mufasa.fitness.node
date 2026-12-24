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


test("isolated HTTP baseline: admin sees truthful empty organization and proposed intake route is absent", async t => {
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
  const { createApp } = require("../server");
  const settings = {
    NODE_ENV: "test", AUTH_TOKEN_SECRET: "marketing-http-fixture-secret-32-characters",
    PILOT_LOGIN_PASSWORD: "marketing-fixture-password",
    LOGIN_SEED_EMAIL: "marketing-owner@example.test",
    AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS: "pilot_admin",
    DISABLE_LOGIN_FOR_PILOT: "false"
  };
  const previous = Object.fromEntries(Object.keys(settings).map(k => [k, process.env[k]]));
  Object.assign(process.env, settings);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-http-probe-"));
  let server;
  t.after(async () => {
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    fs.rmSync(dir, { recursive: true, force: true });
    for (const [k,v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });
  server = createApp({ dataDir: dir, logger: { info(){}, warn(){}, error(){} } }).listen(0, "127.0.0.1");
  await new Promise((resolve,reject) => { server.once("listening",resolve); server.once("error",reject); });
  const base = "http://127.0.0.1:" + server.address().port;
  const call = async (route, token, body) => {
    const response = await fetch(base + route, {
      method: body ? "POST" : "GET",
      headers: { ...(token ? { authorization: "Bearer " + token } : {}), ...(body ? { "content-type":"application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: response.status, payload: await response.json().catch(() => ({})) };
  };
  const route = "/api/admin/business-os/command";
  assert.equal((await call(route)).status, 401);
  const member = await call("/api/auth/register", null, {
    name: "Marketing Fixture Member", email: "marketing-member@example.test", password: "fixture-member-password"
  });
  assert.equal(member.status, 200);
  assert.ok(member.payload.token);
  assert.equal((await call(route, member.payload.token)).status, 403);
  const login = await call("/api/auth/login", null, {
    email: settings.LOGIN_SEED_EMAIL, password: settings.PILOT_LOGIN_PASSWORD
  });
  assert.equal(login.status, 200);
  assert.ok(login.payload.token);
  const summary = await call(route, login.payload.token);
  assert.equal(summary.status, 200);
  assert.equal(summary.payload.data.organization.status, "NO_ACTIVITY_OBSERVED");
  assert.deepEqual(summary.payload.data.missions, []);
  // Proposed future endpoint, not an existing API contract. Replace this
  // baseline assertion with the real authenticated intake contract when wired.
  const probe = await call(route + "/assignments", login.payload.token, {
    objective: "Synthetic preparation only", idempotencyKey: "fixture-probe"
  });
  assert.equal(probe.status, 404);
  const after = await call(route, login.payload.token);
  assert.deepEqual(after.payload.data.missions, []);
  assert.equal(after.payload.data.controlledLive.authorizationState, "NOT_AUTHORIZED");
});
