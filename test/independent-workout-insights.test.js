"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {calendar,analyze,summarizeHistory,library}=require("../src/workouts/independentWorkoutInsights");
const {validateIndependentExercises}=require("../src/workouts/independentWorkout");
const {createIndependentWorkoutJournalService}=require("../src/services/independentWorkoutJournalService");
const {createUserStore}=require("../src/repositories/userStore");
const {createUserDataService}=require("../src/services/userDataService");
const {createNutritionService}=require("../src/services/nutritionService");
const rows=()=>validateIndependentExercises([{name:"Barbell Full Squat",sets:[{reps:8,loadKg:40},{reps:6,loadKg:50}]},{name:"My twist",confirmCustom:true,sets:[{reps:10}]},{name:"Bench Press",sets:[{reps:8,loadKg:40}]}]);
test("catalog-only estimates expose secondary groups, metadata gaps and custom coverage without fabricated activation",()=>{
 const result=analyze(rows());assert.equal(result.measuredTotals.volumeKg,940);assert.equal(result.coverage.totalExercises,3);assert.equal(result.coverage.catalogExercises,2);assert.equal(result.coverage.muscleMappedExercises,1);assert.deepEqual(result.coverage.unknownExercises,["My twist"]);assert.deepEqual(result.coverage.missingMuscleMetadata,["Bench Press"]);assert.deepEqual(result.muscleExposure.find(m=>m.muscle==="quadriceps"),{muscle:"quadriceps",primarySets:2,secondarySets:0});assert.equal(result.muscleExposure.find(m=>m.muscle==="glutes").secondarySets,2);assert.match(result.limitation,/not measured activation/);assert.deepEqual(analyze([{name:"invented",classification:"custom",exerciseId:"barbell_full_squat",sets:[{reps:20}]}]).muscleExposure,[]);
});
test("calendar windows include boundary days, exclude other periods, use IANA/DST dates, and compare aggregated sessions",()=>{
 const base=Date.parse("2026-12-01T02:00:00Z"),ws=[{ts:base,exercises:rows()},{ts:base-86400000,exercises:rows()},{ts:base-28*86400000,exercises:rows()},{ts:base+86400000,exercises:rows()}];
 const r=summarizeHistory(ws,{date:"2026-11-30",timeZone:"America/Chicago"});assert.equal(r.workouts,2);assert.equal(r.selectedDay.workouts,1);assert.equal(r.period.startDate,"2026-11-03");assert.equal(r.comparisons[0].latest.date,"2026-11-30");assert.equal(r.comparisons[0].previous.date,"2026-11-29");assert.equal(r.measuredTotals.volumeKg,1880);assert.match(r.comparisonNote,/may differ/);
 assert.equal(calendar("2026-11-01","America/Chicago").key(Date.parse("2026-11-02T05:30:00Z")),"2026-11-01");
 for(const date of ["2026-02-30","tomorrow",["2026-12-01"],"1999-01-01"])assert.throws(()=>calendar(date),e=>e.status===400);
 assert.throws(()=>calendar("2026-12-01","bad/timezone"),e=>e.status===400);assert.equal(summarizeHistory([],{date:"2026-12-01"}).workouts,0);
});
test("library derives remembered canonical/custom exercises, uses latest dose, is bounded and never mutates source",()=>{
 const ws=[{exercises:rows()},{exercises:validateIndependentExercises([{name:"My twist",confirmCustom:true,sets:[{reps:12}]}])}],before=structuredClone(ws),r=library(ws);assert.equal(r.exercises.length,3);assert.equal(r.exercises[0].sets[0].reps,12);assert.equal(r.exercises[0].classification,"custom");assert.deepEqual(ws,before);assert.equal(library([{exercises:Array.from({length:150},(_,i)=>({name:"My "+i,sets:[{reps:5}],classification:"custom"}))}]).exercises.length,100);
});
test("insights/library combine only the current owner’s independent training and local-date food logs, without writes or rewards",t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"independent-insights-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const userStore=createUserStore({userDir:dir}),userDataService=createUserDataService({userStore}),nutritionService=createNutritionService({userStore}),service=createIndependentWorkoutJournalService({userStore,userDataService,nutritionService});
 service.save("owner",{idempotencyKey:"insight-owner-001",exercises:[{name:"Plank",sets:[{durationSeconds:30}]}]});service.save("other",{idempotencyKey:"insight-other-001",exercises:[{name:"My other",confirmCustom:true,sets:[{reps:10}]}]});
 const date=new Date().toISOString().slice(0,10);nutritionService.createEntry("owner",{foodName:"My lunch",mealType:"lunch",localDate:date,quantity:1,unit:"serving",source:"custom",calories:500,proteinGrams:20});
 const before=userStore.loadUser("owner"),r=service.insights("owner",{date,timeZone:"UTC"});assert.equal(r.workouts,1);assert.equal(r.measuredTotals.durationSeconds,30);assert.equal(r.nutrition.fullDay.calories,500);assert.match(r.nutrition.note,/Missing logs/);assert.equal(service.personalLibrary("owner").exercises[0].name,"Plank");assert.equal(service.personalLibrary("other").exercises[0].name,"My other");assert.deepEqual(userStore.loadUser("owner"),before);assert.equal(service.preview({exercises:[{name:"Plank",sets:[{durationSeconds:30}]}]}).analysis.coverage.muscleMappedExercises,1);
});
