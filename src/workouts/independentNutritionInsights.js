"use strict";
const { calendar, validRows } = require("./independentWorkoutInsights");
const { summarize } = require("./independentWorkout");
function nutritionTrainingContext({userId,user,workouts,date,timeZone,nutritionService}) {
  if(!nutritionService)return null;
  const c=calendar(date,timeZone), dates=Array.from({length:7},(_,i)=>new Date(Date.parse(date)-(6-i)*86400000).toISOString().slice(0,10));
  const training=new Map();
  for(const workout of workouts){if(!Number.isFinite(workout.ts)||!Number.isFinite(new Date(workout.ts).getTime()))continue;const key=c.key(workout.ts);if(!training.has(key))training.set(key,[]);training.get(key).push(workout);}
  const days=dates.map(key=>{const n=nutritionService.summarize(userId,key).fullDay,sessions=training.get(key)||[];return {date:key,workouts:sessions.length,training:summarize(sessions.flatMap(validRows)),foodEntries:n.mealsLogged,estimatedEntries:n.estimatedEntryCount,loggedCalories:n.calories,loggedProteinGrams:n.proteinGrams};});
  const goals=nutritionService.getDailyGoals(userId).goals, selected=nutritionService.summarize(userId,date).fullDay;
  const goalProgress=Object.entries(goals).map(([metric,target])=>({metric,target,logged:selected.mealsLogged?selected[metric]:null,differenceFromTarget:selected.mealsLogged?Math.round((selected[metric]-target)*10)/10:null}));
  const missing=days.filter(d=>d.workouts&&!d.foodEntries).map(d=>d.date),estimated=days.reduce((n,d)=>n+d.estimatedEntries,0);
  const healthReviewRequired=user.journeyProfile?.healthReviewRequired===true||user.memberJourneyProfile?.status==="needs_review"||user.generatedWorkoutPlan?.plan?.status==="health_review_restricted";
  const messages=[{code:"LOG_COVERAGE",text:`Food entries are recorded on ${days.filter(d=>d.foodEntries).length} of these 7 days. A logged day may still be incomplete.`,dates:days.filter(d=>d.foodEntries).map(d=>d.date)}];
  if(missing.length)messages.push({code:"TRAINING_WITHOUT_FOOD_LOGS",text:`${missing.length} recorded training day(s) have no food entries. Intake on those days is unknown.`,dates:missing});
  if(estimated)messages.push({code:"ESTIMATED_INTAKE",text:`${estimated} food entries in this window are estimates. Treat nutrient comparisons as approximate.`,dates:days.filter(d=>d.estimatedEntries).map(d=>d.date)});
  if(!goalProgress.length)messages.push({code:"NO_SAVED_TARGETS",text:"No daily nutrition targets are saved. Manage optional targets in Nutrition Journal; this overview does not invent them.",dates:[]});
  if(healthReviewRequired)messages.push({code:"HEALTH_REVIEW_REQUIRED",text:"Health review is still required. These records do not authorize changes to your training or nutrition plan.",dates:[]});
  if(user.program)messages.push({code:"ASSIGNED_PLAN",text:"Your coach-assigned program remains authoritative. This overview does not change it.",dates:[]});
  const previousDates=dates.map(d=>new Date(Date.parse(d)-7*86400000).toISOString().slice(0,10));
  const period=keys=>{const sessions=keys.flatMap(d=>training.get(d)||[]);return {startDate:keys[0],endDate:keys.at(-1),workouts:sessions.length,measuredTotals:summarize(sessions.flatMap(validRows))};};
  return {startDate:dates[0],endDate:date,timeZone,days,goalProgress,goalsBasis:"Current saved daily targets; historical target changes are not reconstructed. Logged-minus-target differences are not dietary deficits or recommendations.",healthReviewRequired,assignedProgram:Boolean(user.program),messages,trainingComparison:{current:period(dates),previous:period(previousDates),note:"Recorded totals for adjacent 7-day windows; different exercises, sets and effort prevent interpreting these as fitness gains."},limitation:"No exercise energy expenditure, calorie balance, recovery adequacy or medical advice is inferred. Missing logs stay unknown. Original food localDate is preserved."};
}
module.exports={nutritionTrainingContext};
