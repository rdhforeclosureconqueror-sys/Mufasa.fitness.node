"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {generateExerciseDraft}=require("../src/workouts/exerciseMotionDraft");
test("catalog bridge produces a Coach-targeted draft with exact exercise identity",()=>{
 const result=generateExerciseDraft("glute_bridge");
 assert.equal(result.status,"ready",JSON.stringify(result.diagnostics));
 assert.equal(result.spec.exerciseId,"glute_bridge");
 assert.equal(result.spec.skeleton.targetSkeletonProfile,"avaturn-native-v1");
 assert.equal(result.diagnostics.archetype,"supine-hip-extension");
 assert.equal(result.spec.generationMetadata.humanVisualAcceptanceRequired,true);
});
test("unmapped and unknown exercises fail closed",()=>{
 assert.equal(generateExerciseDraft("bodyweight_squat").code,"EXERCISE_MOTION_UNMAPPED");
 assert.equal(generateExerciseDraft("not_an_exercise").code,"EXERCISE_ID_UNKNOWN");
});
