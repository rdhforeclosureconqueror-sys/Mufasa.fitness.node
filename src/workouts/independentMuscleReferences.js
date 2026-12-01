"use strict";
const { getExercise, listExercises, CONTENT_VERSION } = require("../exercise-intelligence/exerciseCatalog");
const VERSION = "independent-muscle-references-v1";
// Proxies supply approximate group associations, not the athlete's exact setup.
const REFERENCES = Object.freeze({
  push_up: ["pushups", "Equivalent standard pushup spelling."],
  back_squat: ["barbell_squat", "Standard barbell back-squat reference; stance and depth may differ."],
  front_squat: ["front_barbell_squat", "Standard barbell front-squat reference."],
  bench_press: ["barbell_bench_press_medium_grip", "Medium-grip barbell proxy; actual grip is unknown."],
  barbell_row: ["bent_over_barbell_row", "Bent-over barbell proxy for the recorded horizontal-pull pattern."],
  one_arm_row: ["one_arm_dumbbell_row", "One-arm dumbbell-row reference."],
  glute_bridge: ["butt_lift_bridge", "Unloaded floor-bridge reference."],
  machine_chest_press: ["leverage_chest_press", "Leverage chest-press proxy; actual machine geometry is unknown."],
  dumbbell_rdl: ["romanian_deadlift", "Romanian-deadlift group proxy; reference uses a different load implement."]
});
function muscleReference(id) {
  const exercise = getExercise(id); if (!exercise) return null;
  const direct = exercise.classification.primaryMuscles.length || exercise.classification.secondaryMuscles.length;
  const mapping = REFERENCES[exercise.exerciseId], reference = direct ? exercise : mapping ? getExercise(mapping[0]) : exercise;
  return { exercise, reference, source:direct ? "direct" : mapping ? "catalog_reference_proxy" : "missing", assumption:direct ? null : mapping?.[1] || null, version:VERSION, catalogVersion:CONTENT_VERSION };
}
function coverageAudit() {
  const rows=listExercises(), missing=rows.filter(e=>muscleReference(e.exerciseId).source==="missing").map(e=>({exerciseId:e.exerciseId,name:e.displayName}));
  return { version:VERSION, catalogVersion:CONTENT_VERSION, totalExercises:rows.length, coveredExercises:rows.length-missing.length, missing };
}
module.exports={muscleReference,coverageAudit,VERSION};
