"use strict";
const {getExercise}=require("../exercise-intelligence/exerciseCatalog");
const descriptions=require("../../public/motion/yoga/beginner-flow-motion-descriptions.v1.json");
const plans=require("../../public/motion/yoga/beginner-flow-generation-plans.v1.json");
const generator=require("../../public/motion/motion-description-to-spec-generator");
function generateExerciseDraft(id){
 const exercise=getExercise(id);
 if(!exercise || exercise.exerciseId!==id)return {status:"failed",code:"EXERCISE_ID_UNKNOWN"};
 if(id!=="glute_bridge" || exercise.classification.movementPattern!=="hinge")return {status:"failed",code:"EXERCISE_MOTION_UNMAPPED"};
 const template=descriptions.descriptions.find(x=>x.exerciseId==="bridge");
 const plan=plans.plans.find(x=>x.exerciseId==="bridge");
 if(!template||!plan)return {status:"failed",code:"EXERCISE_TEMPLATE_MISSING"};
 const description={...template,exerciseId:id,displayName:exercise.displayName,source:{domain:"exercise-catalog",exerciseId:id,contentVersion:exercise.contentVersion},catalogMetadata:{classification:exercise.classification,jointActions:exercise.jointActions,coaching:exercise.coaching}};
 return generator.generate({requestType:"motion-description-to-draft",exerciseId:id,displayName:exercise.displayName,description},{...plan,exerciseId:id});
}
module.exports={generateExerciseDraft};
