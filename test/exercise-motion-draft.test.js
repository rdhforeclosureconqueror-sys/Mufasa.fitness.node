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
 assert.equal(generateExerciseDraft("leg_press").code,"EXERCISE_MOTION_UNMAPPED");
 assert.equal(generateExerciseDraft("not_an_exercise").code,"EXERCISE_ID_UNKNOWN");
});

test("every workout item has an exact self-service entry and the squat consumes its movement family", () => {
  const { draftSource } = require("../src/workouts/exerciseMotionDraft");
  const { quickWorkoutMovements } = require("../src/workouts/quickWorkout");
  for (const move of quickWorkoutMovements) {
    const authoring = draftSource(move) === "authoring";
    const result = generateExerciseDraft(move.id, authoring ? "authoring" : undefined);
    assert.equal(result.status, "ready", move.id);
    assert.equal(result.spec.exerciseId, move.id);
    assert.equal(result.contract.validate(result.spec).valid, true);
    if (authoring) {
      assert.equal(result.spec.generationMetadata.authoringBase, true, move.id);
      const start = result.spec.phases[0];
      for (const phase of result.spec.phases) {
        assert.deepEqual(phase.boneTargets, start.boneTargets);
        assert.deepEqual(phase.root, start.root);
      }
    }
  }
  const squat = generateExerciseDraft("bodyweight_squat");
  assert.equal(squat.spec.generationMetadata.movementClassification.movementFamily, "bodyweight-squat");
  assert.deepEqual(squat.spec.groundingPolicy.contacts, ["left_foot", "right_foot"]);
  assert.equal(generateExerciseDraft("unknown", "authoring").code, "EXERCISE_ID_UNKNOWN");
  assert.equal(generateExerciseDraft("glute_bridge", "unknown").code, "EXERCISE_DRAFT_MODE_INVALID");
});
