"use strict";

const { ApiError } = require("../lib/apiResponse");
const { getExercise } = require("../exercise-intelligence/exerciseCatalog");
const { resolveMedia } = require("../exercise-intelligence/exerciseMedia");

const focuses = {
  legs_balance: ["Legs and balance", ["legs", "balance", "calves"]],
  full_body: ["Full body", ["legs", "push", "pull", "balance"]],
  upper_body: ["Upper body", ["push", "pull"]],
  cardio: ["Easy cardio", ["cardio"]]
};
const equipmentOptions = ["chair", "leg_press", "cable_row", "dumbbells_and_bench", "stationary_bike", "treadmill"];
const choiceFields = {
  ageBand: ["18_64", "65_plus"],
  focus: Object.keys(focuses),
  location: ["home", "gym", "other"],
  experience: ["starting", "regular"],
  readiness: ["ready", "review", "unsure", "urgent"]
};
const fields = [...Object.keys(choiceFields), "minutes", "equipment", "variation"];
function movement(id, name, cue, equipment = [], exerciseId = null) {
  return { id, name: exerciseId ? getExercise(exerciseId)?.displayName || name : name, cue, equipment, exerciseId: exerciseId && getExercise(exerciseId) ? exerciseId : null };
}
const moves = {
  legs: [
    movement("leg_press", "Leg Press", "Use a familiar machine at a light load. Keep your back on the pad and avoid locking your knees.", ["leg_press"], "leg_press"),
    movement("chair_stand", "Chair sit-to-stand", "Use a stable, non-rolling chair against a wall. Stand with control, then sit back down slowly.", ["chair"]),
    movement("mini_squat", "Supported mini squat", "Hold a fixed counter or rail. Bend your knees a little, then stand tall again."),
    movement("bodyweight_squat", "Bodyweight Squat", "Keep your feet planted and use a depth you can control.", [], "bodyweight_squat"),
    movement("glute_bridge", "Glute Bridge", "Keep your feet planted and lift your hips with control.", [], "glute_bridge")
  ],
  balance: [
    movement("weight_shift", "Supported side-to-side weight shift", "With both hands on a fixed counter or rail, shift slowly from one foot to the other. Keep both feet down."),
    movement("side_step", "Supported side steps", "Face a fixed counter or rail. Take small steps to the side and back with support within reach.")
  ],
  calves: [
    movement("heel_raise", "Supported heel raise", "Hold a fixed counter or rail. Lift both heels slowly, then lower with control."),
    movement("seated_heel_raise", "Seated heel raise", "Sit in a stable chair. With your toes on the floor, lift and lower your heels.", ["chair"])
  ],
  push: [
    movement("wall_press", "Wall push-up", "Place your palms against a wall. Bend your elbows, then press back gently."),
    movement("wall_press_close", "Wall push-up with a closer stance", "Stand closer to the wall and use a smaller range for an easier press.")
  ],
  pull: [
    movement("cable_row", "Seated Cable Rows", "Use a familiar low-pulley row with a light load. Keep your torso steady.", ["cable_row"], "seated_cable_rows"),
    movement("bench_row", "One-Arm Dumbbell Row", "Use a fixed bench and a familiar light dumbbell. Switch sides halfway through each set.", ["dumbbells_and_bench"], "one_arm_dumbbell_row"),
    movement("shoulder_blade_squeeze", "Shoulder blade squeeze", "Sit or stand tall with arms relaxed. Draw your shoulder blades gently together and release."),
    movement("elbow_pullback", "Standing elbow pullback", "Keep your elbows bent beside your ribs. Move them gently back, then return to neutral.")
  ],
  cardio: [
    movement("stationary_bike", "Stationary bike", "Adjust the seat on a familiar bike and pedal at a comfortable, conversational pace.", ["stationary_bike"], "bicycling_stationary"),
    movement("easy_walk", "Easy walk", "Use a clear, level route at a pace where you can talk comfortably.")
  ]
};
const familiarOnly = new Set(["leg_press", "bodyweight_squat", "cable_row", "bench_row", "stationary_bike", "glute_bridge"]);

// Planner eligibility is explicit because catalog equipment categories are broad.
const catalogSlots = {
  legs: [
    [[], ["bodyweight_walking_lunge"]],
    [["dumbbells_and_bench"], ["dumbbell_squat", "dumbbell_squat_to_a_bench", "plie_dumbbell_squat"]],
    [["leg_press"], ["narrow_stance_leg_press"]]
  ],
  calves: [
    [["dumbbells_and_bench"], ["standing_dumbbell_calf_raise", "dumbbell_seated_one_leg_calf_raise"]]
  ],
  push: [
    [[], ["pushups", "push_up_wide", "push_ups_close_triceps_position"]],
    [["dumbbells_and_bench"], ["incline_push_up", "dumbbell_bench_press", "dumbbell_bench_press_with_neutral_grip",
      "dumbbell_floor_press", "close_grip_dumbbell_press", "one_arm_dumbbell_bench_press",
      "seated_dumbbell_press", "standing_dumbbell_press", "standing_palms_in_dumbbell_press"]]
  ],
  pull: [
    [["dumbbells_and_bench"], ["bent_over_two_dumbbell_row", "bent_over_two_dumbbell_row_with_palms_in", "reverse_flyes"]],
    [["cable_row"], ["seated_one_arm_cable_pulley_rows"]]
  ],
  cardio: [[["treadmill"], ["walking_treadmill"]]]
};

const catalogMoves = Object.fromEntries(Object.entries(catalogSlots).map(([focus, groups]) => [
  focus, groups.flatMap(([equipment, ids]) => ids.flatMap(id => {
    const exercise = getExercise(id);
    const illustrations = resolveMedia(id).illustrations;
    const cue = id === "walking_treadmill" ? "Walk at a comfortable pace on a treadmill whose controls you know."
      : exercise?.coaching.execution[0];
    if (!exercise || exercise.deprecation.deprecated || illustrations.length < 2 || !cue) return [];
    const { primaryMuscles, secondaryMuscles } = exercise.classification;
    return [{ id, exerciseId: id, name: exercise.displayName, cue, equipment, illustrations, primaryMuscles, secondaryMuscles }];
  }))
]));

function validate(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !fields.includes(key))) {
    throw new ApiError("VALIDATION_ERROR", "Use the workout form to enter today's answers.", 400);
  }
  for (const [field, choices] of Object.entries(choiceFields)) {
    if (!choices.includes(input[field])) throw new ApiError("VALIDATION_ERROR", "Choose a valid answer for " + field + ".", 400, { field });
  }
  if (!Number.isInteger(input.minutes) || input.minutes < 10 || input.minutes > 30) {
    throw new ApiError("VALIDATION_ERROR", "Choose a whole number from 10 to 30 minutes.", 400, { field: "minutes" });
  }
  const equipment = input.equipment ?? [];
  if (!Array.isArray(equipment) || equipment.length > equipmentOptions.length || equipment.some(item => !equipmentOptions.includes(item))) {
    throw new ApiError("VALIDATION_ERROR", "Choose equipment from the available options.", 400, { field: "equipment" });
  }
  const variation = input.variation ?? 0;
  if (!Number.isSafeInteger(variation) || variation < 0 || variation > 1000000 || input.variation === null) {
    throw new ApiError("VALIDATION_ERROR", "Choose a valid workout variation.", 400, { field: "variation" });
  }
  return { ...input, variation, equipment: new Set(equipment) };
}

function buildQuickWorkout(raw, member = {}) {
  const input = validate(raw);
  if (input.readiness === "urgent") {
    return { status: "urgent", message: "Stop exercising and contact local emergency services now.", plan: null };
  }
  const intake = member.memberJourneyProfile;
  if (input.readiness !== "ready" || member.journeyProfile?.healthReviewRequired === true ||
      member.retention?.journeyProfile?.healthReviewRequired === true || intake?.status === "needs_review" || intake?.healthSafety?.healthFlags?.length) {
    return { status: "review_required", message: "Pause this workout and discuss the concern with a qualified healthcare professional before using the planner.", plan: null };
  }

  const [focusTitle, slots] = focuses[input.focus];
  const starting = input.experience === "starting";
  const supported = starting || input.ageBand === "65_plus";
  const warmupSeconds = 120;
  const cooldownSeconds = 60;
  const transitionSeconds = 30;
  const budget = input.minutes * 60;
  const exercises = slots.map(focus => {
    const candidates = moves[focus].filter(move => (!supported || !familiarOnly.has(move.id)) &&
      move.equipment.every(item => input.equipment.has(item)));
    if (focus === "balance" && !supported) candidates.reverse();
    if (!supported) candidates.push(...(catalogMoves[focus] || []).filter(move =>
      move.equipment.every(item => input.equipment.has(item))));
    const offset = input.variation % candidates.length;
    const [selected, ...alternatives] = [...candidates.slice(offset), ...candidates.slice(0, offset)];
    const cardio = focus === "cardio";
    const cardioBudget = budget - warmupSeconds - cooldownSeconds - transitionSeconds * 2;
    const setSeconds = cardio ? Math.min(cardioBudget, starting ? 600 : cardioBudget) : focus === "balance" ? 20 : 45;
    return { ...selected, focus, alternatives, sets: 1, reps: cardio || focus === "balance" ? null : starting ? 5 : 8,
      durationSeconds: cardio || focus === "balance" ? setSeconds : null, setSeconds, restSeconds: supported ? 75 : 60 };
  });
  const overhead = warmupSeconds + cooldownSeconds + transitionSeconds * (exercises.length + 1);
  const firstRound = exercises.reduce((sum, item) => sum + item.setSeconds, overhead);
  const twoRounds = exercises.reduce((sum, item) => sum + item.setSeconds + item.restSeconds, firstRound);
  const addSet = input.focus !== "cardio" && !starting && twoRounds <= budget;
  if (addSet) for (const item of exercises) item.sets = 2;
  return {
    status: "ready",
    plan: {
      title: focusTitle + " quick workout", location: input.location, requestedMinutes: input.minutes,
      estimatedSeconds: addSet ? twoRounds : firstRound, transitionSeconds,
      warmup: { durationSeconds: warmupSeconds, cue: "Start with easy movement in a clear space." },
      cooldown: { durationSeconds: cooldownSeconds, cue: "Slow down gradually and let your breathing settle." },
      guidance: "Keep the effort comfortable. Skip any movement if you lack the support shown. Stop if symptoms occur.",
      exercises
    }
  };
}
const quickWorkoutMovements = Object.freeze(Object.values(moves).flat().map(({ id, name, cue, equipment, exerciseId }) => Object.freeze({ id, name, cue, equipment, exerciseId })));
module.exports = { buildQuickWorkout, quickWorkoutMovements };
