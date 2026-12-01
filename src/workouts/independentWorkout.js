"use strict";
const { listExercises } = require("../exercise-intelligence/exerciseCatalog");
const { validateComponents } = require("./independentWorkoutComponents");
const { ApiError } = require("../lib/apiResponse");
const fail = message => { throw new ApiError("VALIDATION_ERROR", message, 400); };
const normalize = value => value.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
function identify(name, catalog = listExercises()) {
  const key = normalize(name);
  const matches = catalog.filter(e => [e.exerciseId,e.displayName,...(e.aliases || [])].some(v => typeof v === "string" && normalize(v) === key));
  return matches.length === 1 ? { exerciseId: matches[0].exerciseId, name: matches[0].displayName, classification: "canonical" } : { exerciseId: null, name, classification: "custom", candidates: matches.map(e => e.exerciseId) };
}
function validateIndependentExercises(rows, catalog = listExercises()) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 100) fail("Provide 1–100 exercise entries");
  return rows.map(row => {
    if (!row || typeof row.name !== "string" || !row.name.trim() || row.name.length > 160) fail("Exercise name required");
    const match = identify(row.name.trim(), catalog);
    if (match.classification === "custom" && row.confirmCustom !== true) fail("Confirm unfamiliar exercise before saving");
    if (!Array.isArray(row.sets) || !row.sets.length || row.sets.length > 100) fail("Provide 1–100 sets per exercise");
    const sets = row.sets.map(set => {
      if (!set || typeof set !== "object" || Array.isArray(set)) fail("Invalid set");
      const result = {};
      for (const [key,max] of Object.entries({reps:2000,loadKg:2000,durationSeconds:36000,distanceMeters:1000000})) {
        if (set[key] == null) continue;
        if (typeof set[key] !== "number" || !Number.isFinite(set[key]) || set[key] < 0 || set[key] > max || (key === "reps" && !Number.isInteger(set[key]))) fail("Invalid "+key);
        result[key] = set[key];
      }
      if (!(result.reps > 0 || result.durationSeconds > 0 || result.distanceMeters > 0)) fail("Record reps, duration or distance");
      return result;
    });
    const components = validateComponents(row, catalog);
    return {...match, sets, ...(components ? {components} : {})};
  });
}
function summarize(rows) {
  return rows.reduce((out,row) => {
    for (const set of row.sets) {
      out.sets++;
      out.reps += set.reps || 0;
      out.volumeKg += (set.reps || 0)*(set.loadKg || 0);
      out.durationSeconds += set.durationSeconds || 0;
      out.distanceMeters += set.distanceMeters || 0;
    }
    return out;
  }, {sets:0,reps:0,volumeKg:0,durationSeconds:0,distanceMeters:0});
}
module.exports = {identify,validateIndependentExercises,summarize};
