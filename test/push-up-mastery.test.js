"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createApp } = require("../server");

test("Level 0 pilot validates access, scales workouts, and saves private progress exactly once", async t => {
  const env = {
    NODE_ENV: "test", PILOT_LOGIN_PASSWORD: "level-zero-test-password", AUTH_TEST_LOGIN_FIXTURE_ENABLED: "true",
    ENABLE_PUSH_UP_MASTERY_PILOT: "true", PUSH_UP_MASTERY_PILOT_USER_IDS: "level_zero,second_member"
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "push-up-mastery-"));
  fs.mkdirSync(path.join(root, "public", "exercise-db"), { recursive: true });
  fs.writeFileSync(path.join(root, "public", "exercise-db", "index.json"), "[]");
  const server = createApp({ rootDir: root, env }).listen(0);
  await new Promise(resolve => server.once("listening", resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const endpoint = "/api/me/push-up-mastery";
  async function request(route, token, method = "GET", body) {
    const response = await fetch(base + route, { method, headers: {
      "content-type": "application/json", ...(token && { authorization: "Bearer " + token })
    }, body: JSON.stringify(body) });
    const json = await response.json();
    return { status: response.status, headers: response.headers, json, data: json.data };
  }
  async function login(id) {
    const result = await request("/api/auth/login", null, "POST", { email: id + "@example.test", password: env.PILOT_LOGIN_PASSWORD, testUserId: id });
    assert.equal(result.status, 200, JSON.stringify(result.json));
    return result.json.token;
  }

  assert.equal((await request(endpoint)).status, 401);
  const outsider = await login("outsider");
  assert.equal((await request(endpoint, outsider)).status, 403);
  assert.equal((await request(endpoint + "/baseline", outsider, "PUT", { setup: "wall", reps: 7 })).status, 403);
  const token = await login("level_zero");
  const empty = await request(endpoint, token);
  assert.equal(empty.status, 200);
  assert.match(empty.headers.get("cache-control"), /private, no-store/);
  assert.equal(empty.data.baseline, null);
  assert.equal(empty.data.sessionCount, 0);
  assert.equal((await request(endpoint + "/baseline", token, "PUT", { setup: ["wall"], reps: 7 })).status, 400);
  assert.equal((await request(endpoint + "/baseline", token, "PUT", { setup: "wall", reps: 7, graduated: true })).status, 400);

  const baseline = await request(endpoint + "/baseline", token, "PUT", { setup: "wall", reps: 12 });
  assert.equal(baseline.status, 200);
  assert.equal(baseline.data.workouts.length, 3);
  assert.notEqual(baseline.data.workouts[0].movements[0].target, empty.data.workouts[0].movements[0].target);
  const draft = { workoutId: "A", baselineAt: baseline.data.baseline.savedAt, idempotencyKey: "workout-retry-0001", results: [24, 12, 0, 30] };
  assert.equal((await request(endpoint + "/sessions", token, "POST", { ...draft, results: [0, 0, 0, 0] })).status, 400);
  const saves = await Promise.all(Array.from({ length: 3 }, () => request(endpoint + "/sessions", token, "POST", draft)));
  assert.ok(saves.every(result => result.status === 200 && result.data.sessionCount === 1));
  assert.equal((await request(endpoint + "/sessions", token, "POST", { ...draft, results: [12, 12, 0, 30] })).status, 409);
  const reopened = await request(endpoint, token);
  assert.deepEqual(reopened.data.sessions[0].results.map(item => item.amount), draft.results);
  assert.equal(reopened.data.nextWorkout, "B");
  assert.equal(reopened.data.userId, "level_zero");
  assert.equal("graduated" in reopened.data, false);
  const newBaseline = await request(endpoint + "/baseline", token, "PUT", { setup: "kneeling-short", reps: 5 });
  assert.equal(newBaseline.data.sessionCount, 1);
  assert.ok(newBaseline.data.baseline.savedAt > draft.baselineAt);
  assert.equal((await request(endpoint + "/sessions", token, "POST", { ...draft, idempotencyKey: "workout-retry-0002" })).status, 409);
  assert.equal((await request(endpoint + "/sessions", token, "POST", draft)).data.sessionCount, 1);
  const secondToken = await login("second_member");
  const second = await request(endpoint + "?userId=level_zero", secondToken);
  assert.equal(second.data.userId, "second_member");
  assert.equal(second.data.baseline, null);
  assert.equal(second.data.sessionCount, 0);
  env.ENABLE_PUSH_UP_MASTERY_PILOT = "false";
  assert.equal((await request(endpoint, token)).status, 403);
});
