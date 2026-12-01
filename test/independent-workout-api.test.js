"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { createApp } = require("../server");

test("independent journal enforces auth and trial entitlement, persists once and reads only the current athlete", async t => {
  const env = { NODE_ENV: "test", MEMBERSHIP_GATE_TEST_ENFORCED: "true", PILOT_LOGIN_PASSWORD: "journal-test-password", AUTH_TEST_LOGIN_FIXTURE_ENABLED: "true" };
  const previous = {};
  for (const [key, value] of Object.entries(env)) { previous[key] = process.env[key]; process.env[key] = value; }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "independent-api-"));
  fs.mkdirSync(path.join(root, "public", "exercise-db"), { recursive: true });
  fs.writeFileSync(path.join(root, "public", "exercise-db", "index.json"), "[]");
  const server = createApp({ rootDir: root }).listen(0);
  await new Promise(resolve => server.once("listening", resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (route, token, method = "GET", body) => {
    const response = await fetch(base + route, { method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, json: await response.json(), headers: response.headers };
  };
  const login = async id => {
    const result = await request("/api/auth/login", null, "POST", { email: `${id}@example.test`, password: "journal-test-password", testUserId: id });
    assert.equal(result.status, 200, JSON.stringify(result.json));
    return result.json.token;
  };
  const endpoint = "/api/me/independent-workouts";
  const body = { idempotencyKey: "gym-session-001", title: "Gym day", exercises: [{ name: "pushup", sets: [{ reps: 12 }] }] };
  assert.equal((await request(endpoint)).status, 401);
  assert.equal((await request(endpoint, null, "POST", body)).status, 401);
  assert.equal((await request(endpoint + "/preview", null, "POST", body)).status, 401);
  const token = await login("journal_athlete");
  assert.equal((await request(endpoint, token)).status, 402);
  assert.equal((await request(endpoint, token, "POST", body)).status, 402);
  assert.equal((await request(endpoint + "/preview", token, "POST", body)).status, 402);
  assert.equal((await request("/api/me/trial-access/accept", token, "POST", { accepted: true })).status, 200);
  const preview = await request(endpoint + "/preview", token, "POST", { exercises: [{ name: "pushup", sets: [{ reps: 12 }] }, { name: "Custom row", sets: [{ reps: 8 }] }] });
  assert.equal(preview.status, 200);
  assert.equal(preview.json.data.exercises[0].classification, "canonical");
  assert.equal(preview.json.data.exercises[1].classification, "custom");
  assert.equal((await request(endpoint, token)).json.data.total, 0, "preview must not save");
  assert.equal((await request(endpoint + "/preview", token, "POST", { exercises: [{ name: "pushup", sets: [{ reps: -1 }] }] })).status, 400);
  const saved = await request(endpoint, token, "POST", body);
  assert.equal(saved.status, 201, JSON.stringify(saved.json));
  assert.equal(saved.json.data.duplicate, false);
  assert.match(saved.headers.get("cache-control"), /no-store/);
  const results = await Promise.all(Array.from({ length: 4 }, () => request(endpoint, token, "POST", body)));
  assert.deepEqual(results.map(item => item.status), [200, 200, 200, 200]);
  assert.ok(results.every(item => item.json.data.duplicate));
  assert.equal((await request(endpoint, token, "POST", { ...body, title: "Different" })).status, 409);
  assert.equal((await request(endpoint, token, "POST", { ...body, userId: "another_athlete" })).status, 403);
  assert.equal((await request(endpoint, token, "POST", { ...body, exercises: [{ name: "pushup", sets: [{ reps: -1 }] }] })).status, 400);
  const history = await request(endpoint + "?limit=1", token);
  assert.equal(history.json.data.total, 1);
  assert.equal(history.json.data.items[0].reps, 12);
  assert.equal(history.json.data.items[0].exercises[0].exerciseId, "push_up");
  assert.equal((await request(endpoint + "?limit=invalid", token)).status, 400);
  const dashboard = await request("/api/progress/dashboard", token);
  assert.equal(dashboard.json.data.workoutsCompleted, 1);
  assert.equal(dashboard.json.data.independentWorkouts.measuredTotals.reps, 12);
  const other = await login("journal_other");
  await request("/api/me/trial-access/accept", other, "POST", { accepted: true });
  assert.equal((await request(endpoint + "?userId=journal_athlete", other)).json.data.total, 0);
  const userPath = path.join(root, "data", "users", "journal_athlete.json");
  const record = JSON.parse(fs.readFileSync(userPath, "utf8"));
  assert.equal(record.workoutTracking.length, 1);
  record.trialAccess.expiresAt = "2000-01-01T00:00:00.000Z";
  fs.writeFileSync(userPath, JSON.stringify(record));
  assert.equal((await request(endpoint, token)).status, 402);
  assert.equal((await request(endpoint, token, "POST", body)).status, 402);
  record.membership = { status: "active", plan: "basic" };
  fs.writeFileSync(userPath, JSON.stringify(record));
  assert.equal((await request(endpoint, token)).status, 200);
  assert.equal((await request(endpoint, token, "POST", body)).status, 200);
});
