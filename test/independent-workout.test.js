"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {identify,validateIndependentExercises,summarize} = require("../src/workouts/independentWorkout");
const catalog = [{exerciseId:"push_up",displayName:"Push Up",aliases:["pushup"]}];
test("exact aliases resolve to canonical identity",()=>assert.equal(identify("Pushup",catalog).exerciseId,"push_up"));
test("unknown variations are not silently mapped",()=>assert.throws(()=>validateIndependentExercises([{name:"Burpee with twist",sets:[{reps:15}]}],catalog)));
test("confirmed custom exercises retain measured dose",()=>{
 const rows=validateIndependentExercises([{name:"Burpee with twist",confirmCustom:true,sets:[{reps:15},{reps:15},{reps:15}]},{name:"Pushup",sets:[{reps:10,loadKg:5}]}],catalog);
 assert.equal(rows[0].exerciseId,null);
 assert.deepEqual(summarize(rows),{sets:4,reps:55,volumeKg:50,durationSeconds:0,distanceMeters:0});
});
test("invalid and empty measurements are rejected",()=>{
 for(const set of [{reps:1.5},{reps:-1},{loadKg:5},{reps:"10"},{durationSeconds:Infinity}]) assert.throws(()=>validateIndependentExercises([{name:"Pushup",sets:[set]}],catalog));
});
test("ambiguous aliases require confirmation",()=>assert.equal(identify("pushup",[...catalog,{exerciseId:"other",displayName:"Other",aliases:["pushup"]}]).classification,"custom"));
