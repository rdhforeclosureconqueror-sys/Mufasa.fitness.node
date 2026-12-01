"use strict";

const { createHash } = require("node:crypto");
const { ApiError } = require("../lib/apiResponse");
const { validateIndependentExercises, summarize } = require("../workouts/independentWorkout");

const { analyze, summarizeHistory, library } = require("../workouts/independentWorkoutInsights");

const { componentOptions } = require("../workouts/independentWorkoutComponents");
const { nutritionTrainingContext } = require("../workouts/independentNutritionInsights");

const SOURCE = "independent-workout";

function createIndependentWorkoutJournalService({ userStore, userDataService, nutritionService }) {
  function preview(input) {
    if (!input || !Array.isArray(input.exercises)) throw new ApiError("VALIDATION_ERROR", "Provide exercise entries to review", 400);
    // Preview identifies custom entries without approving or persisting them.
    const exercises = validateIndependentExercises(input.exercises.map(row => ({ ...row, confirmCustom: true, confirmComponents: true })));
    return { exercises, measuredTotals: summarize(exercises), analysis: analyze(exercises) };
  }
  function save(userId, input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new ApiError("VALIDATION_ERROR", "Provide a workout object", 400);
    }
    if (input.userId !== undefined && input.userId !== userId) {
      throw new ApiError("FORBIDDEN", "Workouts must belong to the signed-in athlete", 403);
    }
    if (typeof input.idempotencyKey !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{7,99}$/.test(input.idempotencyKey)) {
      throw new ApiError("VALIDATION_ERROR", "idempotencyKey must contain 8–100 letters, numbers, underscores or hyphens", 400);
    }
    const title = input.title === undefined ? "Independent workout" : input.title;
    if (typeof title !== "string" || !title.trim() || title.length > 160) {
      throw new ApiError("VALIDATION_ERROR", "Workout title must contain 1–160 characters", 400);
    }
    const exercises = validateIndependentExercises(input.exercises);
    const measuredTotals = summarize(exercises);
    const payload = { title: title.trim(), exercises };
    const payloadHash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
    // This namespace cannot collide with generated execution or assigned-program IDs.
    const workoutId = `independent:${input.idempotencyKey}`;
    return userDataService.appendWorkoutTracking({
      userId,
      source: SOURCE,
      tracking: {
        ...payload,
        workoutId,
        idempotencyKey: workoutId,
        payloadHash,
        completionStatus: "completed",
        exercisesCompleted: exercises.map(item => item.exerciseId || item.name),
        reps: measuredTotals.reps,
        sets: measuredTotals.sets,
        measuredTotals
      }
    });
  }

  function history(userId, { limit = 20 } = {}) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new ApiError("VALIDATION_ERROR", "limit must be an integer from 1 to 100", 400);
    }
    const items = (userStore.loadUser(userId).workoutTracking || []).filter(item => item.source === SOURCE);
    return { userId, items: items.slice(-limit).reverse(), total: items.length };
  }

  function insights(userId, options) {
    const user = userStore.loadUser(userId);
    const workouts = (user.workoutTracking || []).filter(item => item.source === SOURCE);
    const result = summarizeHistory(workouts, options);
    const nutrition = nutritionService?.summarize(userId, result.selectedDay.date);
    return { userId, ...result, nutritionTraining: nutritionTrainingContext({userId,user,workouts,date:result.selectedDay.date,timeZone:result.period.timeZone,nutritionService}), nutrition: nutrition ? { ...nutrition, note: "Logged intake for the selected local calendar date. Missing logs do not mean zero intake. These records do not measure energy expenditure or establish recovery or calorie balance." } : null };
  }
  function personalLibrary(userId) {
    return { userId, ...library((userStore.loadUser(userId).workoutTracking || []).filter(item => item.source === SOURCE)) };
  }
  return { save, history, preview, insights, personalLibrary, componentOptions };
}

module.exports = { createIndependentWorkoutJournalService };
