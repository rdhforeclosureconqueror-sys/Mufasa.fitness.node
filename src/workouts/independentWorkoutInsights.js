"use strict";
const { getExercise, CONTENT_VERSION } = require("../exercise-intelligence/exerciseCatalog");
const { summarize } = require("./independentWorkout");
const { muscleReference, coverageAudit } = require("./independentMuscleReferences");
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
  const patterns = new Map(), muscles = new Map(), unknown = [], missingMuscleMetadata = [], referenceEvidence = [], componentBreakdowns = [];
  let catalogExercises = 0, muscleMappedExercises = 0, componentMappedExercises = 0;
  rows.forEach((row,index) => {
    const parent = row.classification === "canonical" ? getExercise(row.exerciseId) : null;
    if(parent)catalogExercises++;
    const components = Array.isArray(row.components) ? row.components.filter(c => getExercise(c?.exerciseId)) : [];
    const references = components.length ? components.map(c=>getExercise(c.exerciseId)) : parent ? [parent] : [];
    if(!references.length){unknown.push(row.name);return;}
    if(components.length){
      componentMappedExercises++;
      componentBreakdowns.push({exerciseIndex:index,name:row.name,sets:row.sets.length,components:components.map(c=>({exerciseId:c.exerciseId,name:getExercise(c.exerciseId).displayName,repsPerCycle:c.repsPerCycle??null,describedReps:Number.isInteger(c.repsPerCycle)&&c.repsPerCycle>=1&&c.repsPerCycle<=20&&row.sets.every(set=>set.reps>0)?row.sets.reduce((n,set)=>n+set.reps*c.repsPerCycle,0):null})),note:"Athlete-confirmed component descriptions. Parent sets/reps/load/time/distance count once. Component repetitions are descriptive and are not added to workout totals; parent load is not allocated to components."});
    }
    const roles=new Map(), rowPatterns=new Set();let hasMuscles=false;
    for(const ref of references){
      if(ref.classification.movementPattern!=="other")rowPatterns.add(ref.classification.movementPattern);
      const mapping=muscleReference(ref.exerciseId),c=mapping.reference.classification;
      referenceEvidence.push({exerciseIndex:index,componentExerciseId:components.length?ref.exerciseId:null,exerciseId:ref.exerciseId,referenceExerciseId:mapping.reference.exerciseId,source:mapping.source,assumption:mapping.assumption,version:mapping.version});
      for(const m of c.secondaryMuscles)if(!roles.has(m))roles.set(m,"secondary");
      for(const m of c.primaryMuscles)roles.set(m,"primary");
      hasMuscles ||= Boolean(c.primaryMuscles.length||c.secondaryMuscles.length);
      if(!c.primaryMuscles.length&&!c.secondaryMuscles.length)missingMuscleMetadata.push(ref.displayName);
    }
    if(hasMuscles)muscleMappedExercises++;
    for(const pattern of rowPatterns)patterns.set(pattern,(patterns.get(pattern)||0)+row.sets.length);
    for(const [group,role]of roles){if(!muscles.has(group))muscles.set(group,{muscle:group,primarySets:0,secondarySets:0});muscles.get(group)[role+"Sets"]+=row.sets.length;}
  });
  return {catalogVersion:CONTENT_VERSION,measuredTotals:summarize(rows),coverage:{totalExercises:rows.length,catalogExercises,muscleMappedExercises,componentMappedExercises,unknownExercises:unknown,missingMuscleMetadata:[...new Set(missingMuscleMetadata)]},catalogCoverage:coverageAudit(),referenceEvidence,componentBreakdowns,movementPatterns:[...patterns].map(([pattern,sets])=>({pattern,sets})),muscleExposure:[...muscles.values()].sort((a,b)=>b.primarySets-a.primarySets||a.muscle.localeCompare(b.muscle)),limitation:"Catalog-based set exposure estimates, not measured activation, muscle growth, calories burned, form scores or a balanced-program assessment. Each parent set counts once per muscle/pattern even across components; group totals are not additive workout sets. Unmapped exercises remain unknown. Reference variants and assumptions are listed."};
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
    if(!exercises.has(key)&&exercises.size<100)exercises.set(key,{name:row.name,classification:row.classification,exerciseId:row.exerciseId||null,sets:row.sets,...(row.components?.length?{components:row.components}:{})});
  }
  return { exercises:[...exercises.values()], limit:100, source:"Your saved independent workout history. Reuse creates an editable draft, never another completed workout." };
}
module.exports={calendar,analyze,summarizeHistory,library,validRows};
