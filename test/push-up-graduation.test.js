"use strict";

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createApp } = require("../server");
const { createAuthTokenLib } = require("../src/lib/authToken");
const { createTrainerWorkspaceStore } = require("../src/repositories/trainerWorkspaceStore");

test("assigned trainer feedback, approval and retries govern a private, persistent Level 1 unlock", async t => {
  const secret = "push-up-readiness-test-secret-with-sufficient-length";
  const env = {
    NODE_ENV: "test", AUTH_TOKEN_SECRET: secret, AUTHZ_TRAINER_USER_IDS: "trainer,unassigned",
    ENABLE_PUSH_UP_MASTERY_PILOT: "true", ENABLE_PUSH_UP_MASTERY_GRADUATION: "true", PUSH_UP_MASTERY_PILOT_USER_IDS: "athlete,other-athlete"
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pum-graduation-"));
  fs.mkdirSync(path.join(root, "public", "exercise-db"), { recursive: true });
  fs.writeFileSync(path.join(root, "public", "exercise-db", "index.json"), "[]");
  const assignments = createTrainerWorkspaceStore({ filePath: path.join(root, "data", "trainer-workspace.json") });
  const { assignment } = assignments.createAssignment({ trainerUserId: "trainer", clientUserId: "athlete", assignedByUserId: "admin" });
  const server = createApp({ rootDir: root, env }).listen(0);
  await new Promise(resolve => server.once("listening", resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  });

  const auth = createAuthTokenLib({ secret });
  async function request(url, user, method = "GET", body) {
    const token = user ? auth.issueUserToken({ userId: user, providerVerified: true }).token : null;
    const res = await fetch("http://127.0.0.1:" + server.address().port + url, {
      method, headers: { "content-type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
      body: JSON.stringify(body)
    });
    return { status: res.status, headers: res.headers, data: (await res.json()).data };
  }

  const course = "/api/me/push-up-mastery";
  const graduate = course + "/graduation";
  const level1 = course + "/level-1";
  const review = "/api/trainer/clients/athlete/push-up-mastery";
  const attempt = { id: randomUUID(), seconds: 60, reps: 12 };
  assert.equal((await request(graduate, null)).status, 401);
  assert.equal((await request(review, "athlete")).status, 403);
  assert.equal((await request(review, "unassigned")).status, 403);
  assert.equal((await request(level1, "athlete")).status, 403);
  assert.equal((await request(level1 + "/baseline", "athlete", "PUT", { setup: "bilateral", reps: 7 })).status, 403);
  assert.equal((await request(graduate, "athlete", "POST", attempt)).status, 409);
  assert.equal((await request(course + "/baseline", "athlete", "PUT", { setup: "kneeling", reps: 10 })).status, 200);
  assert.equal((await request(graduate, "athlete", "POST", { ...attempt, seconds: 59 })).status, 400);
  assert.equal((await request(graduate, "athlete", "POST", { ...attempt, status: "approved" })).status, 400);
  const submitted = await request(graduate, "athlete", "POST", attempt);
  assert.equal(submitted.data.attempt.status, "pending");
  assert.equal((await request(graduate, "athlete", "POST", attempt)).data.attempt.id, attempt.id);
  assert.equal((await request(graduate, "athlete", "POST", { ...attempt, id: randomUUID() })).status, 409);
  assert.equal((await request(level1, "athlete")).status, 403);
  assert.equal((await request(graduate, "other-athlete")).data.attempt, null);

  const pending = await request(review, "trainer");
  assert.match(pending.headers.get("cache-control"), /no-store/);
  assert.equal(pending.data.attempt.id, attempt.id);
  const decision = { id: attempt.id, decision: "approved", formVerified: true, plankVerified: true, feedback: "Both checks observed." };
  assert.equal((await request(review, "unassigned", "POST", decision)).status, 403);
  assert.equal((await request(review, "trainer", "POST", { ...decision, plankVerified: false })).status, 400);
  const outcome = await request(review, "trainer", "POST", { ...decision, decision: "revise", feedback: "Practice holding the full plank." });
  assert.equal(outcome.data.level1Unlocked, false);
  assert.equal((await request(graduate, "athlete")).data.attempt.feedback, "Practice holding the full plank.");
  const fresh = { ...attempt, id: randomUUID(), reps: 14 };
  assert.equal((await request(graduate, "athlete", "POST", fresh)).data.attempt.status, "pending");
  assert.equal((await request(review, "trainer", "POST", decision)).status, 409);
  const approval = { ...decision, id: fresh.id };
  const approved = await request(review, "trainer", "POST", approval);
  assert.equal(approved.data.level1Unlocked, true);
  assert.equal((await request(review, "trainer", "POST", approval)).data.attempt.reviewedAt, approved.data.attempt.reviewedAt);
  assert.equal((await request(graduate, "athlete")).data.level1Unlocked, true);
  assert.equal((await request(level1, "other-athlete")).status, 403);

  const baseline = await request(level1 + "/baseline", "athlete", "PUT", { setup: "bilateral", reps: 8 });
  assert.equal(baseline.data.workouts.length, 3);
  assert.equal(baseline.data.workouts[0].movements[0].name, "Two-hand pressing pyramid");
  const workout = { workoutId: "A", baselineAt: baseline.data.baseline.savedAt, idempotencyKey: randomUUID(), results: [16, 4, 0, 20] };
  assert.equal((await request(level1 + "/sessions", "athlete", "POST", workout)).data.sessionCount, 1);
  assert.equal((await request(level1, "athlete")).data.sessions[0].results[0].amount, 16);
  const original = await request(course, "athlete");
  assert.equal(original.data.baseline.reps, 10);
  assert.equal(original.data.sessionCount, 0);
  assignments.deactivateAssignment(assignment.id, "admin");
  assert.equal((await request(review, "trainer")).status, 403);
  env.ENABLE_PUSH_UP_MASTERY_GRADUATION = "false";
  assert.equal((await request(level1, "athlete")).status, 403);
  assert.equal((await request(course, "athlete")).status, 200);
});
