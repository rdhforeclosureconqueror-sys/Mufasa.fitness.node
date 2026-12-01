"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { createUserStore } = require("../src/repositories/userStore");
const { createUserDataService } = require("../src/services/userDataService");
const { createIndependentWorkoutJournalService } = require("../src/services/independentWorkoutJournalService");
const { adaptTraining } = require("../src/services/trainingAdaptationService");

function setup(t) {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "independent-journal-"));
  t.after(() => fs.rmSync(userDir, { recursive: true, force: true }));
  const store = createUserStore({ userDir });
  const data = createUserDataService({ userStore: store });
  const service = createIndependentWorkoutJournalService({ userStore: store, userDataService: data });
  return { userDir, store, data, service };
}
const workout = () => ({
  idempotencyKey: "gym-session-001", title: "My gym workout",
  exercises: [{ name: "pushup", sets: [{ reps: 12 }, { reps: 8, loadKg: 5 }] },
    { name: "Conditioning with twist", confirmCustom: true, sets: [{ durationSeconds: 60, distanceMeters: 100 }] }]
});

test("canonical ledger survives reload with measured stats, rewards, streak and no invented form or plan progression", t => {
  const { userDir, store, data, service } = setup(t);
  const before = adaptTraining(store.loadUser("athlete"));
  const saved = service.save("athlete", { ...workout(), formScore: 100, programId: "pretend", userId: "athlete" });
  assert.equal(saved.duplicate, false);
  assert.equal(saved.workout.exercises[0].exerciseId, "push_up");
  assert.equal(saved.workout.exercises[1].classification, "custom");
  assert.deepEqual(saved.workout.measuredTotals, { sets: 3, reps: 20, volumeKg: 40, durationSeconds: 60, distanceMeters: 100 });
  assert.equal(saved.workout.formScore, undefined);
  assert.equal(saved.workout.programId, undefined);
  const reloaded = createUserStore({ userDir });
  assert.equal(reloaded.loadUser("athlete").workoutTracking.length, 1);
  assert.equal(reloaded.loadUser("athlete").events.filter(e => e.command === "fitness.workoutTracked").length, 1);
  const restarted = createIndependentWorkoutJournalService({ userStore: reloaded, userDataService: createUserDataService({ userStore: reloaded }) });
  assert.deepEqual(restarted.history("athlete").items[0], saved.workout);
  const dashboard = data.getProgressDashboard("athlete");
  assert.equal(dashboard.workoutsCompleted, 1);
  assert.equal(dashboard.streak.currentStreak, 1);
  assert.equal(dashboard.rewardSummary.totalReps, 20);
  assert.equal(dashboard.rewardSummary.formScoreSummary, null);
  assert.match(dashboard.rewardSummary.bestFormCueImproved, /not measured/);
  assert.deepEqual(dashboard.formScoreTrend, []);
  assert.equal(dashboard.independentWorkouts.count, 1);
  assert.deepEqual(dashboard.independentWorkouts.measuredTotals, saved.workout.measuredTotals);
  assert.match(dashboard.coachMessaging.messages.find(m => m.type === "correction").text, /not measured/);
  assert.deepEqual(adaptTraining(reloaded.loadUser("athlete")), before);
});

test("retries do not duplicate ledger, events, rewards or displace a newer reward, and changed payloads conflict", t => {
  const { store, data, service } = setup(t);
  const first = service.save("athlete", workout());
  service.save("athlete", { ...workout(), idempotencyKey: "gym-session-002", exercises: [{ name: "pushup", sets: [{ reps: 30 }] }] });
  const before = store.loadUser("athlete");
  const retry = service.save("athlete", workout());
  assert.equal(retry.duplicate, true);
  assert.equal(retry.workout.ts, first.workout.ts);
  assert.deepEqual(retry.rewardSummary, first.rewardSummary);
  assert.equal(store.loadUser("athlete").workoutTracking.length, 2);
  assert.deepEqual(store.loadUser("athlete").events, before.events);
  assert.equal(data.getProgressDashboard("athlete").rewardSummary.totalReps, 30);
  assert.equal(service.history("athlete", { limit: 1 }).total, 2);
  assert.equal(service.history("athlete", { limit: 1 }).items[0].idempotencyKey, "independent:gym-session-002");
  assert.throws(() => service.save("athlete", { ...workout(), title: "Different workout" }), e => e.status === 409);
  assert.deepEqual(store.loadUser("athlete").workoutTracking, before.workoutTracking);
});

test("ownership, bounded history, validation and assigned program authority are preserved", t => {
  const { store, service } = setup(t);
  store.updateUser("athlete", user => { user.program = { programId: "coach-plan", daysPerWeek: 3 }; return user; });
  const plan = store.loadUser("athlete").program;
  service.save("athlete", workout());
  service.save("other", workout());
  assert.equal(service.history("other").total, 1);
  assert.equal(service.history("missing").total, 0);
  assert.throws(() => service.save("athlete", { ...workout(), userId: "other" }), e => e.status === 403);
  for (const invalid of [null, [], { ...workout(), idempotencyKey: "bad" }, { ...workout(), title: " " }, { ...workout(), exercises: [{ name: "unknown", sets: [{ reps: 10 }] }] }]) {
    assert.throws(() => service.save("athlete", invalid), e => e.status === 400);
  }
  for (const limit of [0, 101, 1.5, NaN]) assert.throws(() => service.history("athlete", { limit }), e => e.status === 400);
  assert.equal(service.history("athlete", { limit: 1 }).items.length, 1);
  assert.deepEqual(store.loadUser("athlete").program, plan);
  assert.equal(adaptTraining(store.loadUser("athlete")).recommendation.action, "FOLLOW_ASSIGNED_PROGRAM");
  store.updateUser("restricted", user => { user.journeyProfile = { healthReviewRequired: true }; return user; });
  service.save("restricted", workout());
  assert.equal(adaptTraining(store.loadUser("restricted")).recommendation.action, "COMPLETE_HEALTH_REVIEW");
});

test("failed atomic persistence leaves no workout or reward, allowing a clean retry", t => {
  const { store, service } = setup(t);
  const original = fs.renameSync;
  fs.renameSync = () => { throw new Error("disk write failed"); };
  try { assert.throws(() => service.save("athlete", workout()), /disk write failed/); }
  finally { fs.renameSync = original; }
  assert.equal(store.loadUser("athlete").workoutTracking, undefined);
  assert.equal(service.save("athlete", workout()).duplicate, false);
  assert.equal(store.loadUser("athlete").workoutTracking.length, 1);
});
