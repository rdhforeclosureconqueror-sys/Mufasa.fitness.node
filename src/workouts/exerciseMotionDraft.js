"use strict";
const {getExercise}=require("../exercise-intelligence/exerciseCatalog");
const descriptions=require("../../public/motion/yoga/beginner-flow-motion-descriptions.v1.json");
const plans=require("../../public/motion/yoga/beginner-flow-generation-plans.v1.json");
const generator=require("../../public/motion/motion-description-to-spec-generator");
const { quickWorkoutMovements } = require("./quickWorkout");
const workoutMoves = new Map(quickWorkoutMovements.map(move => [move.id, move]));
const metadataRecipes = new Map([
  ["glute_bridge", "hinge"],
  ["bodyweight_squat", "squat"]
]);

function draftSource(move) {
  const exercise = getExercise(move.exerciseId || move.id);
  return exercise?.classification?.movementPattern === metadataRecipes.get(move.id) && metadataRecipes.has(move.id)
    ? "metadata" : "authoring";
}

function generateWorkoutDraft(move, exercise, mode) {
  const id = move.id;
  const authoring = mode === "authoring";
  const description = {
    exerciseId: id,
    displayName: move.name,
    source: { domain: "quick-workout", exerciseId: exercise?.exerciseId || id, contentVersion: exercise?.contentVersion || null },
    trajectory: [move.cue],
    catalogMetadata: { classification: exercise?.classification, jointActions: exercise?.jointActions, coaching: exercise?.coaching }
  };
  if (!authoring) description.movementClassification = { movementFamily: "bodyweight-squat" };
  const plan = {
    exerciseId: id,
    archetype: authoring ? "standing-authoring-base" : "bodyweight-squat",
    supports: authoring ? [] : ["left_foot", "right_foot"],
    parameters: { entrySeconds: 1.5, holdSeconds: .4, exitSeconds: 1.5 }
  };
  const result = generator.generate({ requestType: "motion-description-to-draft", exerciseId: id, displayName: move.name, description }, plan);
  if (result.status !== "ready") return result;
  const spec = {
    ...result.spec,
    ...(authoring ? { motionId: "authored/workout/" + id + "/v1", displayName: move.name + " — Authoring base" } : {}),
    generationMetadata: { ...result.spec.generationMetadata, authoringBase: authoring }
  };
  return { ...result, spec, contract: { ...result.contract, spec } };
}
function generateExerciseDraft(id, mode) {
 const move = workoutMoves.get(id);
 if (mode !== undefined && mode !== "authoring") return {status:"failed",code:"EXERCISE_DRAFT_MODE_INVALID"};
 if (mode === "authoring") {
   if (!move) return {status:"failed",code:"EXERCISE_ID_UNKNOWN"};
   return generateWorkoutDraft(move, getExercise(move.exerciseId || id), mode);
 }
 const exercise=getExercise(id);
 if(!exercise || exercise.exerciseId!==id)return {status:"failed",code:"EXERCISE_ID_UNKNOWN"};
 if(id==="bodyweight_squat" && move && draftSource(move)==="metadata") return generateWorkoutDraft(move, exercise);
 if(id!=="glute_bridge" || exercise.classification.movementPattern!=="hinge")return {status:"failed",code:"EXERCISE_MOTION_UNMAPPED"};
 const template=descriptions.descriptions.find(x=>x.exerciseId==="bridge");
 const plan=plans.plans.find(x=>x.exerciseId==="bridge");
 if(!template||!plan)return {status:"failed",code:"EXERCISE_TEMPLATE_MISSING"};
 const description={...template,exerciseId:id,displayName:exercise.displayName,source:{domain:"exercise-catalog",exerciseId:id,contentVersion:exercise.contentVersion},catalogMetadata:{classification:exercise.classification,jointActions:exercise.jointActions,coaching:exercise.coaching}};
 const generated = generator.generate({requestType:"motion-description-to-draft",exerciseId:id,displayName:exercise.displayName,description},{...plan,exerciseId:id});
 if(generated.status!=="ready")return generated;
 // Fourth bounded geometry correction: incline the torso toward the anchored shoulders.
 // Keep the original contact and surface validation unchanged.
 const phases=generated.spec.phases.map(phase=>{
   if(!["target","hold"].includes(phase.id))return phase;
   return {...phase,root:{...phase.root,rotationOffsetEulerDegrees:[-128,0,0]},boneTargets:phase.boneTargets.map(target=>target.bone==="Spine"||target.bone==="Spine1"?{...target,rotationOffsetEulerDegrees:[0,0,0]}:target.bone==="Spine2"?{...target,rotationOffsetEulerDegrees:[25,0,0]}:target)};
 });
 const spec={...generated.spec,phases};
 return {...generated,spec,contract:{...generated.contract,spec}};
}
module.exports={generateExerciseDraft,draftSource};
