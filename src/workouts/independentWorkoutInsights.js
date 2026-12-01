"use strict";
const { getExercise, CONTENT_VERSION } = require("../exercise-intelligence/exerciseCatalog");
const { summarize } = require("./independentWorkout");
const { ApiError } = require("../lib/apiResponse");
function calendar(date, timeZone = "UTC", now = Date.now()) {
  let formatter;
  try { formatter = new Intl.DateTimeFormat("en-US", { timeZone, year:"numeric", month:"2-digit", day:"2-digit" }); }
  catch (_) { throw new ApiError("VALIDATION_ERROR", "Choose a valid time zone.", 400); }
  const key = timestamp => { const p = Object.fromEntries(formatter.formatToParts(new Date(timestamp)).map(x => [x.type,x.value])); return `${p.year}-${p.month}-${p.day}`; };
  date = date || key(now);
  if (typeof date !== "string" || !/^20\d\d-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) throw new ApiError("VALIDATION_ERROR", "Choose a valid date (YYYY-MM-DD).", 400);
  return { date, timeZone, key, startDate: new Date(Date.parse(date)-27*86400000).toISOString().slice(0,10) };
}
function validRows(workout) {
  return (Array.isArray(workout.exercises) ? workout.exercises : []).filter(row => row && typeof row.name === "string" && Array.isArray(row.sets) && row.sets.length > 0 && row.sets.every(set => set && typeof set === "object" && Object.entries(set).every(([key,value]) => ["reps","loadKg","durationSeconds","distanceMeters"].includes(key) && typeof value === "number" && Number.isFinite(value) && value >= 0)));
}
function analyze(rows) {
  const patterns = new Map(), muscles = new Map(), unknown = [], missingMuscleMetadata = []; let catalogExercises = 0, muscleMappedExercises = 0;
  for (const row of rows) {
    // A saved/custom name never becomes a catalog match just because a client supplies an ID.
    const reference = row.classification === "canonical" ? getExercise(row.exerciseId) : null;
    if (!reference) { unknown.push(row.name); continue; }
    catalogExercises++;
    const c = reference.classification, count = row.sets.length;
    if (c.movementPattern !== "other") patterns.set(c.movementPattern,(patterns.get(c.movementPattern)||0)+count);
    const primary = [...new Set(c.primaryMuscles)], secondary = [...new Set(c.secondaryMuscles)].filter(m=>!primary.includes(m));
    if (primary.length || secondary.length) muscleMappedExercises++; else missingMuscleMetadata.push(row.name);
    for (const [role,groups] of [["primary",primary],["secondary",secondary]]) for (const group of groups) {
      if (!muscles.has(group)) muscles.set(group,{ muscle:group, primarySets:0, secondarySets:0 });
      muscles.get(group)[role+"Sets"] += count;
    }
  }
  return { catalogVersion:CONTENT_VERSION, measuredTotals:summarize(rows), coverage:{ totalExercises:rows.length, catalogExercises, muscleMappedExercises, unknownExercises:unknown, missingMuscleMetadata }, movementPatterns:[...patterns].map(([pattern,sets])=>({pattern,sets})), muscleExposure:[...muscles.values()].sort((a,b)=>b.primarySets-a.primarySets||a.muscle.localeCompare(b.muscle)), limitation:"Catalog-based set exposure estimates, not measured activation, muscle growth, calories burned, form scores or a balanced-program assessment. A set may involve several muscle groups; group totals must not be added as workout sets. Unmapped/custom exercises are excluded from anatomy estimates." };
}
function summarizeHistory(workouts, options = {}) {
  const c = calendar(options.date, options.timeZone, options.now), dated = workouts.filter(w=>Number.isFinite(w.ts)).map(w=>({workout:w,date:c.key(w.ts)})).filter(w=>w.date>=c.startDate&&w.date<=c.date).sort((a,b)=>a.workout.ts-b.workout.ts);
  const rows=dated.flatMap(w=>validRows(w.workout)), comparisons=new Map();
  for (const {workout,date} of dated) {
    const session = new Map();
    for (const row of validRows(workout)) {
      const key=row.classification==="canonical"?`canonical:${row.exerciseId}`:`custom:${row.name.trim().toLowerCase()}`;
      if(!session.has(key))session.set(key,{name:row.name,exerciseId:row.classification==="canonical"?row.exerciseId:null,rows:[]});
      session.get(key).rows.push(row);
    }
    for(const [key,item] of session){if(!comparisons.has(key))comparisons.set(key,[]);comparisons.get(key).push({name:item.name,exerciseId:item.exerciseId,date,ts:workout.ts,totals:summarize(item.rows)});}
  }
  return { period:{startDate:c.startDate,endDate:c.date,timeZone:c.timeZone,days:28}, workouts:dated.length, ...analyze(rows), selectedDay:{date:c.date,workouts:dated.filter(w=>w.date===c.date).length,measuredTotals:summarize(dated.filter(w=>w.date===c.date).flatMap(w=>validRows(w.workout)))}, comparisons:[...comparisons.values()].map(items=>({latest:items.at(-1),previous:items.at(-2)||null})), comparisonNote:"Recorded session totals, not strength or fitness scores. Exercise setup, number of sets, range of motion and effort may differ. Compare like-for-like sessions." };
}
function library(workouts) {
  const exercises=new Map();
  for(const workout of [...workouts].reverse())for(const row of validRows(workout)){
    const key=row.classification==="canonical"?`canonical:${row.exerciseId}`:`custom:${row.name.trim().toLowerCase()}`;
    if(!exercises.has(key)&&exercises.size<100)exercises.set(key,{name:row.name,classification:row.classification,exerciseId:row.exerciseId||null,sets:row.sets});
  }
  return { exercises:[...exercises.values()], limit:100, source:"Your saved independent workout history. Reuse creates an editable draft, never another completed workout." };
}
module.exports={calendar,analyze,summarizeHistory,library,validRows};
