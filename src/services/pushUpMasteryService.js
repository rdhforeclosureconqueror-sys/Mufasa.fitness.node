"use strict";

const { ApiError } = require("../lib/apiResponse");

const setups = {
  wall: "Wall push-up",
  "kneeling-short": "Kneeling push-up · shorter range",
  kneeling: "Kneeling push-up · full controlled range"
};

const workouts = [
  { id: "A", name: "Strength and endurance", movements: [
    ["pyramid", "Assisted pressing pyramid", "reps", "Press in the same position used for your baseline. Rest between each set."],
    ["tempo", "Tempo press", "reps", "Lower for four counts, pause for one and press for four."],
    ["grip", "Grip practice", "reps", "Try a small change in hand spacing, keeping wrists and shoulders comfortable."],
    ["hold", "Supported plank hold", "seconds", "Brace gently and breathe with ribs over hips."]
  ] },
  { id: "B", name: "Stability and control", movements: [
    ["taps", "Shoulder taps", "reps", "Shift into one hand and tap the opposite shoulder. Alternate sides with your hips steady."],
    ["walkouts", "Hand walkouts", "reps", "Walk your hands forward a short distance and back while your knees stay planted. At the wall, move the hands up and back instead."],
    ["shifts", "Lateral weight shifts", "reps", "Lower a short distance toward one hand, return through center and alternate. Use both hands."],
    ["rotation", "Supported rotation", "reps", "From the top position, turn gently to one side and return to square. Alternate sides."]
  ] },
  { id: "C", name: "Integrated practice", movements: [
    ["press", "Assisted push-ups", "reps", "Use the recorded setup and repeat the same controlled range."],
    ["quick", "Fast controlled press", "reps", "Lower smoothly and press a little faster. Keep both hands planted."],
    ["taps", "Shoulder taps", "reps", "Transfer weight slowly and alternate sides."],
    ["tempo", "Tempo press", "reps", "Lower for four counts, pause for one and press for four."],
    ["continuous", "Continuous practice", "seconds", "Repeat at an even pace while your form stays consistent."]
  ] }
];

const bilateralWorkouts = [
  { id: "A", name: "Strength and endurance", movements: [
    ["pyramid", "Two-hand pressing pyramid", "reps", "Keep both feet planted and repeat the range from your baseline."],
    ["tempo", "Tempo push-up", "reps", "Lower for four counts, pause for one, and press for four."],
    ["grip", "Grip practice", "reps", "Make small changes to hand spacing and keep your shoulders steady."],
    ["hold", "Full-plank hold", "seconds", "Keep your hips in line with your shoulders and ankles."]
  ] },
  { id: "B", name: "Stability and control", movements: [
    ["taps", "Full-plank shoulder taps", "reps", "Shift weight before lifting a hand. Alternate while keeping your hips square."],
    ["walkouts", "Full-plank hand walkouts", "reps", "Keep your feet planted and shorten the hand travel before your back arches."],
    ["shifts", "Lateral pressing", "reps", "Lower toward one hand and return through center with both palms down."],
    ["rotation", "Controlled plank rotation", "reps", "Turn toward one side from the top, then come back to a square plank."]
  ] },
  { id: "C", name: "Integrated practice", movements: [
    ["press", "Two-hand push-up", "reps", "Use your baseline range and keep your trunk moving as one unit."],
    ["quick", "Fast controlled push-up", "reps", "Press quickly after a controlled descent. Keep your hands planted."],
    ["taps", "Full-plank shoulder taps", "reps", "Pause briefly at each tap and alternate sides."],
    ["tempo", "Tempo push-up", "reps", "Lower for four counts, pause for one, and press for four."],
    ["continuous", "Continuous practice", "seconds", "Repeat clean reps at an even pace while you can maintain your alignment."]
  ] }
];
const courses = {
  0: { setups, workouts, field: "pushUpMasteryLevel0" },
  1: { setups: { "bilateral-short": "Two-hand push-up · shorter range", bilateral: "Two-hand push-up · full controlled range" },
    workouts: bilateralWorkouts, field: "pushUpMasteryLevel1" }
};

function buildWorkouts(baseline, workouts) {
  const reps = baseline?.reps ?? 1;
  const working = Math.max(1, Math.min(12, Math.floor(reps / 2)));
  const short = Math.min(working, 6);
  const sets = reps < 6 ? 1 : 2;
  const seconds = reps < 6 ? 10 : 20;
  const prescriptions = [
    [`${working} / ${short} / ${short} / ${working} reps`, `${sets} × ${short} reps`, `${sets} × ${short} reps`, `${sets} × ${seconds} sec`],
    [`${sets} × ${short} per side`, `${sets} × ${short} reps`, `${sets} × ${short} per side`, `${sets} × ${short} per side`],
    [`${sets} × ${working} reps`, `${sets} × ${short} reps`, `${sets} × ${short} per side`, `${sets} × ${short} reps`, `Up to ${seconds} sec`]
  ];
  return workouts.map(({ id, name, movements }, block) => ({
    id, name, movements: movements.map(([id, name, unit, cue], index) => ({
      id, name, unit, cue, target: prescriptions[block][index]
    }))
  }));
}

function check(condition, message, status = 400) {
  if (!condition) throw new ApiError(status === 409 ? "CONFLICT" : "VALIDATION_ERROR", message, status);
}

function checkFields(input, keys) {
  check(input && typeof input === "object" && !Array.isArray(input) &&
    Object.keys(input).length === keys.length && keys.every(key => Object.hasOwn(input, key)), "Check the submitted fields.");
}

function within(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function progress(user, course) {
  return user[course.field] || { baseline: null, sessions: [] };
}

function snapshot(user, course) {
  const { baseline, sessions } = progress(user, course);
  return { userId: user.userId, baseline, sessionCount: sessions.length, sessions: sessions.slice(-20).reverse(),
    workouts: buildWorkouts(baseline, course.workouts), nextWorkout: course.workouts[sessions.length % course.workouts.length].id };
}

function createPushUpMasteryService({ userStore, level = 0 }) {
  const course = courses[level];
  function ensureCourseAccess(user) {
    if (level === 1 && user.pushUpMasteryGraduation?.at(-1)?.status !== "approved") {
      throw new ApiError("COURSE_LOCKED", "Level 1 opens after a trainer approves your Level 0 assessment.", 403);
    }
    return user;
  }
  function saveBaseline(userId, input) {
    checkFields(input, ["setup", "reps"]);
    check(typeof input.setup === "string" && Object.hasOwn(course.setups, input.setup) && within(input.reps, 0, 100), "Choose a setup and enter 0 to 100 controlled reps.");
    return snapshot(userStore.updateUser(userId, user => {
      const current = progress(ensureCourseAccess(user), course);
      if (current.baseline?.setup === input.setup && current.baseline.reps === input.reps) return user;
      user[course.field] = { ...current, baseline: { setup: input.setup, label: course.setups[input.setup], reps: input.reps, savedAt: Math.max(Date.now(), (current.baseline?.savedAt ?? 0) + 1) } };
      return user;
    }), course);
  }

  function saveSession(userId, input) {
    checkFields(input, ["idempotencyKey", "workoutId", "baselineAt", "results"]);
    const { idempotencyKey, workoutId, baselineAt, results } = input;
    check(typeof idempotencyKey === "string" && /^[a-zA-Z0-9-]{16,64}$/.test(idempotencyKey), "Invalid workout request ID.");
    const workout = course.workouts.find(item => item.id === workoutId);
    check(workout && Number.isSafeInteger(baselineAt) && Array.isArray(results) && results.length === workout.movements.length, "Choose a workout and enter your actual results.");
    const performed = workout.movements.map(([id, name, unit], index) => {
      const amount = results[index];
      check(within(amount, 0, 600), "Enter each amount as a whole number from 0 to 600.");
      return { id, name, unit, amount };
    });
    check(performed.some(item => item.amount > 0), "Enter at least one completed exercise.");
    return snapshot(userStore.updateUser(userId, user => {
      const current = progress(ensureCourseAccess(user), course);
      const previous = current.sessions.find(item => item.id === idempotencyKey);
      if (previous) {
        check(previous.workoutId === workoutId && previous.baselineAt === baselineAt &&
          previous.results.every((item, index) => item.amount === results[index]), "This workout was already saved with different results. Reload to review it.", 409);
        return user;
      }
      check(current.baseline?.reps > 0 && current.baseline.savedAt === baselineAt, "Your baseline changed. Reload before logging this workout.", 409);
      const session = { id: idempotencyKey, workoutId, baselineAt, setup: current.baseline.label,
        results: performed, savedAt: Date.now() };
      user[course.field] = { ...current, sessions: [...current.sessions, session] };
      return user;
    }), course);
  }

  return { read: userId => snapshot(ensureCourseAccess(userStore.loadUser(userId)), course), saveBaseline, saveSession };
}

module.exports = { createPushUpMasteryService };
