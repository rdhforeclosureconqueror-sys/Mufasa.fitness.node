"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { buildQuickWorkout } = require("../src/workouts/quickWorkout");

const preview = "/api/me/quick-workout/preview";
const starter = { ageBand: "65_plus", minutes: 20, focus: "legs_balance", location: "gym", experience: "starting", readiness: "ready", equipment: ["chair", "leg_press"] };

test("75-year-old beginner, home fallback, and familiar gym with confirmed equipment", () => {
  const { plan } = buildQuickWorkout(starter);
  assert.deepEqual(plan.exercises.map(move => move.focus), ["legs", "balance", "calves"]);
  assert.equal(plan.exercises[0].id, "chair_stand");
  assert.ok(plan.exercises.every(move => move.sets === 1));
  assert.ok(plan.exercises.flatMap(move => [move, ...move.alternatives]).every(move => move.id !== "leg_press"));
  const home = buildQuickWorkout({ ...starter, location: "home", equipment: [] }).plan;
  assert.equal(home.exercises[0].id, "mini_squat");
  assert.ok(home.exercises.flatMap(move => [move, ...move.alternatives]).every(move => move.equipment.length === 0));
  const regular = buildQuickWorkout({ ...starter, ageBand: "18_64", experience: "regular" }).plan;
  assert.equal(regular.exercises[0].exerciseId, "leg_press");
  assert.equal(regular.exercises[0].sets, 2);
  assert.ok(regular.exercises[0].alternatives.some(move => move.id === "mini_squat"));
  assert.ok(regular.exercises[0].alternatives.some(move => move.id === "glute_bridge" && move.exerciseId === "glute_bridge"));
  assert.ok(home.exercises[0].alternatives.every(move => move.id !== "glute_bridge"));
  assert.equal(buildQuickWorkout({ ...starter, ageBand: "18_64", experience: "regular", equipment: [] }).plan.exercises[0].exerciseId, null);
});

test("rotation uses compatible illustrated catalog candidates and preserves supported eligibility", () => {
  const regular = { ...starter, ageBand: "18_64", experience: "regular", focus: "full_body", equipment: [] };
  const build = (input, variation) => buildQuickWorkout({ ...input, variation }).plan.exercises;
  const ids = rows => rows.map(row => row.id);
  assert.notDeepEqual(ids(build(regular, 0)), ids(build(regular, 1)));
  const home = build(regular, 2);
  assert.ok(home.some(move => move.id === "pushups" && move.illustrations.length === 2));
  assert.ok(home.flatMap(move => [move, ...move.alternatives]).every(move => move.equipment.length === 0));
  const gym = build({ ...regular, equipment: ["dumbbells_and_bench", "cable_row"] }, 3);
  assert.ok(gym.flatMap(move => [move, ...move.alternatives]).some(move => move.id === "dumbbell_bench_press"));
  assert.ok(gym.flatMap(move => [move, ...move.alternatives]).every(move => !move.equipment.includes("leg_press")));
  for (const profile of [{ ...regular, experience: "starting" }, { ...regular, ageBand: "65_plus" }]) {
    assert.ok(build(profile, 2).flatMap(move => [move, ...move.alternatives]).every(move => !move.illustrations));
  }
  const cardio = { ...regular, focus: "cardio", equipment: ["treadmill"] };
  assert.equal(build(cardio, 1)[0].id, "walking_treadmill");
  assert.equal(build(cardio, 2)[0].id, "easy_walk");
  assert.throws(() => build(regular, -1), /workout variation/);
  assert.throws(() => build(regular, 1.1), /workout variation/);
});

test("all displayed focus, time, age and experience combinations respect the selected budget", () => {
  for (const minutes of [10, 15, 20, 25, 30]) {
    for (const focus of ["legs_balance", "full_body", "upper_body", "cardio"]) {
      for (const ageBand of ["18_64", "65_plus"]) {
        for (const experience of ["starting", "regular"]) {
          const { plan } = buildQuickWorkout({ ...starter, focus, minutes, ageBand, experience });
          const estimate = plan.warmup.durationSeconds + plan.cooldown.durationSeconds +
            plan.transitionSeconds * (plan.exercises.length + 1) +
            plan.exercises.reduce((sum, item) => sum + item.sets * item.setSeconds + (item.sets - 1) * item.restSeconds, 0);
          assert.equal(plan.estimatedSeconds, estimate);
          assert.ok(estimate <= minutes * 60);
        }
      }
    }
  }
});

test("real signup and trial, private no-write preview, and review states are isolated", async t => {
  Object.assign(process.env, { NODE_ENV: "test", MEMBERSHIP_GATE_TEST_ENFORCED: "true", AUTH_TOKEN_SECRET: "local-quick-workout-scenario-secret", RESEND_API_KEY: "" });
  const { createWorldBridgeApp } = require("../world-bridge-server");
  const { createUserStore } = require("../src/repositories/userStore");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quick-workout-http-"));
  const server = createWorldBridgeApp({ dataDir: dir }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const localFetch = global.fetch;
  global.fetch = (url, options) => {
    if (new URL(url).origin !== base) throw Error("Only local traffic in simulated member tests");
    return localFetch(url, options);
  };
  const store = createUserStore({ userDir: path.join(dir, "users") });
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    global.fetch = localFetch;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  async function request(route, token, body, method = body ? "POST" : "GET") {
    const response = await fetch(base + route, {
      method,
      headers: { ...(token ? { Authorization: "Bearer " + token } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: response.status, payload: await response.json(), cache: response.headers.get("cache-control") };
  }
  async function signUp(name) {
    const response = await request("/api/auth/register", null, { name, email: crypto.randomUUID() + "@example.invalid", password: crypto.randomBytes(16).toString("hex") });
    assert.equal(response.status, 200);
    return response.payload;
  }
  const mae = await signUp("Mae Scenario"), jordan = await signUp("Jordan Scenario");
  assert.equal((await request(preview, null, starter)).status, 401);
  assert.equal((await request(preview, mae.token, starter)).status, 402);
  for (const member of [mae, jordan]) {
    assert.equal((await request("/api/me/trial-access/accept", member.token, { accepted: true })).status, 200);
  }
  const before = store.loadUser(mae.user.id);
  const first = await request(preview, mae.token, starter);
  assert.equal(first.payload.data.status, "ready");
  assert.match(first.cache, /private.*no-store/);
  assert.deepEqual(store.loadUser(mae.user.id), before);
  assert.equal((await request("/api/me/independent-workouts", mae.token)).payload.data.total, 0);
  for (const readiness of ["review", "unsure", "urgent"]) {
    const answer = await request(preview, mae.token, { ...starter, readiness });
    assert.equal(answer.payload.data.status, readiness === "urgent" ? "urgent" : "review_required");
    assert.equal(answer.payload.data.plan, null);
  }
  assert.equal((await request("/api/me/retention/intake", mae.token, { healthSafety: { currentPainOrInjury: "Current knee pain" } }, "PATCH")).status, 200);
  assert.equal((await request(preview, mae.token, starter)).payload.data.status, "review_required");
  assert.equal((await request(preview, jordan.token, starter)).payload.data.status, "ready");
  for (const change of [{ readiness: null }, { minutes: 9 }, { equipment: ["unknown"] }, { userId: mae.user.id }]) {
    assert.equal((await request(preview, jordan.token, { ...starter, ...change })).status, 400);
  }
});
