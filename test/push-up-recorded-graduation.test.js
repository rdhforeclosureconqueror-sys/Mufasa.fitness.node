"use strict";

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createApp } = require("../server");
const { createAuthTokenLib } = require("../src/lib/authToken");

test("open Level 1 and video graduation require staff approval, while community participation is opt-in", async t => {
  const secret = "recorded-graduation-local-fixture-secret-256";
  const env = { NODE_ENV: "test", AUTH_TOKEN_SECRET: secret, AUTHZ_ADMIN_USER_IDS: "review-admin" };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pum-recorded-"));
  fs.mkdirSync(path.join(root, "public", "exercise-db"), { recursive: true });
  fs.writeFileSync(path.join(root, "public", "exercise-db", "index.json"), "[]");
  const server = createApp({ rootDir: root, env }).listen(0);
  await new Promise(resolve => server.once("listening", resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  });
  const auth = createAuthTokenLib({ secret });
  async function req(route, user, method = "GET", body) {
    const headers = { "content-type": "application/json" };
    if (user) headers.authorization = "Bearer " + auth.issueUserToken({ userId: user, providerVerified: true }).token;
    const res = await fetch("http://127.0.0.1:" + server.address().port + route, { headers, method, body: JSON.stringify(body) });
    return { status: res.status, data: (await res.json()).data };
  }
  const course = "/api/me/push-up-mastery";
  const recorded = course + "/recorded";
  const peer = "/api/push-up-mastery/community-review";
  const admin = "/api/admin/push-up-mastery/recorded";
  const baseline = course + "/level-1/baseline";
  const attempt = { id: randomUUID(), url: "https://youtu.be/abcdefghijk", left: 8, right: 7, seconds: 60, format: "alternate", audience: "staff" };
  assert.equal((await req(course, "member")).status, 200);
  assert.equal((await req(course + "/level-1", "member")).status, 200);
  assert.equal((await req(peer, null)).status, 401);
  assert.equal((await req(admin, "peer")).status, 403);
  assert.equal((await req(recorded, "member", "POST", attempt)).status, 409);
  assert.equal((await req(baseline, "member", "PUT", { setup: "bilateral", reps: 12 })).status, 200);
  assert.equal((await req(recorded, "member", "POST", { ...attempt, seconds: 59 })).status, 400);
  assert.equal((await req(recorded, "member", "POST", { ...attempt, url: "https://youtube.com.example.test/watch?v=abcdefghijk" })).status, 400);
  const privateResult = await req(recorded, "member", "POST", attempt);
  assert.equal(privateResult.status, 200);
  assert.equal(privateResult.data.level2Eligible, false);
  assert.equal((await req(peer, "peer")).data.attempts.length, 0);
  assert.equal((await req(peer + "/" + privateResult.data.attempt.id, "peer", "POST", { verdict: "pass" })).status, 404);
  const decision = { verdict: "approved", feedback: "I verified the full recording.", verified: true };
  assert.equal((await req(admin + "/" + privateResult.data.attempt.id, "review-admin", "POST", decision)).status, 200);
  assert.equal((await req(recorded, "member")).data.level2Eligible, true);

  await req(baseline, "shared", "PUT", { setup: "bilateral", reps: 12 });
  const sharedInput = { ...attempt, audience: "community" };
  const shared = (await req(recorded, "shared", "POST", sharedInput)).data.attempt;
  assert.notEqual(shared.id, privateResult.data.attempt.id);
  assert.equal((await req(recorded, "shared", "POST", sharedInput)).data.attempt.id, shared.id);
  assert.equal((await req(peer, "shared")).data.attempts.length, 0);
  assert.equal((await req(peer + "/" + shared.id, "shared", "POST", { verdict: "pass" })).status, 404);
  assert.equal((await req(peer, "peer")).data.attempts[0].participant, undefined);
  assert.equal((await req(admin, "review-admin")).data.attempts[0].participant, "shared");
  assert.equal((await req(admin + "/" + shared.id, "review-admin", "POST", decision)).status, 409);
  await req(peer + "/" + shared.id, "peer", "POST", { verdict: "pass" });
  await req(peer + "/" + shared.id, "peer", "POST", { verdict: "pass" });
  assert.equal((await req(recorded, "shared")).data.attempt.community.passes, 1);
  assert.equal((await req(peer, "peer")).data.attempts.length, 0);
  assert.equal((await req(recorded, "shared")).data.level2Eligible, false);
  assert.equal((await req(admin + "/" + shared.id, "review-admin", "POST", { ...decision, verified: false })).status, 400);
  assert.equal((await req(admin + "/" + shared.id, "review-admin", "POST", decision)).status, 200);
  assert.equal((await req(recorded, "shared")).data.level2Eligible, true);
  assert.equal((await req(peer, "peer")).data.attempts.length, 0);

  await req(baseline, "withdraws", "PUT", { setup: "bilateral", reps: 7 });
  const last = (await req(recorded, "withdraws", "POST", sharedInput)).data.attempt;
  env.ENABLE_PUSH_UP_MASTERY_GRADUATION = "false";
  const paused = await req(recorded, "withdraws");
  assert.equal(paused.status, 200);
  assert.equal(paused.data.paused, true);
  assert.equal(paused.data.attempt.id, last.id);
  assert.equal((await req(peer, "peer")).status, 403);
  assert.equal((await req(admin, "review-admin")).status, 403);
  assert.equal((await req(recorded, "withdraws", "POST", { ...sharedInput, id: randomUUID() })).status, 403);
  assert.equal((await req(recorded + "/" + last.id, "peer", "DELETE")).status, 409);
  assert.equal((await req(recorded + "/" + last.id, "withdraws", "DELETE")).data.attempt, null);
  env.ENABLE_PUSH_UP_MASTERY_GRADUATION = "true";
  assert.equal((await req(peer, "peer")).data.attempts.length, 0);
});

test("already-reviewed attempts do not crowd unreviewed clips out of a full community queue", () => {
  const { createPushUpRecordedGraduationService } = require("../src/services/pushUpRecordedGraduationService");
  const records = Array.from({ length: 31 }, (_, i) => ({
    userId: "member-" + i,
    pushUpRecordedGraduation: [{ id: randomUUID(), audience: "community", status: "pending", submittedAt: i,
      community: i < 30 ? [{ reviewer: "peer", verdict: "pass" }] : [] }]
  }));
  const service = createPushUpRecordedGraduationService({ userStore: { listUsers: () => records } });
  assert.deepEqual(service.queue("peer").map(item => item.id), [records[30].pushUpRecordedGraduation[0].id]);
  assert.equal(service.queue("new-reviewer").length, 30);
  assert.equal(service.queue("staff", true).length, 30);
});
