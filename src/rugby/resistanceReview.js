'use strict';

const {isDeepStrictEqual}=require('node:util');
const strengthDefinition=require('../../data/rugby/full-xv-assessments/assessment-candidates.v1.json').protocols.find(item=>item.id==='lower_strength');
const {rankRugbyExercises}=require('./exerciseRelevance');
const {getExercise}=require('../exercise-intelligence/exerciseCatalog');
const {normalizeMatchDates,normalizeWorkload}=require('./prescriptionWorkloadReview');
const {makePlan}=require('./inSeasonPlan');

function fail(message,status=400){
 const error=Error(message);
 error.status=status;
 throw error;
}

function reviewResistance(view,priorityId,input){
 const priority=view.priorities.find(item=>item.id===priorityId);
 if(!priority||priority.athleteId!==view.athlete.athleteId||priority.domain!=='strength'||priority.priorityType!=='physical_capacity')fail('Select a saved strength priority for physical capacity.',404);
 const evidence=priority.evidenceIds.map(id=>view.evidence.find(item=>item.id===id));
 const currentLocalStrength=evidence.length>0&&evidence.every(item=>item?.captureVersion===1&&item.unit==='kg'
  &&item.protocol?.candidateId==='lower_strength'&&item.protocol.candidateVersion===strengthDefinition.version
  &&item.protocol.captureOnly===true&&item.protocol.criteriaApproved===false
  &&isDeepStrictEqual(item.protocol.candidateSnapshot,strengthDefinition));
 const unmapped=priority.sourceContextReview?.state==='context_unavailable'
  &&priority.sourceContextSnapshot?.records?.length===evidence.length
  &&priority.sourceContextSnapshot.records.every(item=>item.status==='not_mapped');
 if(priority.evidenceCurrent!==true||!priority.exerciseIntelligence?.evidenceSupportsDomain||!currentLocalStrength
  ||(priority.currentReviewState!=='working_priority'&&!unmapped))fail('This review requires current evidence from the registered familiar lower-body strength assessment.',409);
 const {exerciseIntelligence:intelligence}=priority;
 const keys=['experienceLevel','equipment','limitations','sessionDate','sameDayMinutes','matchDates'];
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!keys.includes(key)))fail('Invalid resistance review inputs.');
 const {experienceLevel,equipment,limitations,sessionDate,sameDayMinutes,matchDates}=input;
 if(!['beginner','intermediate','advanced'].includes(experienceLevel))fail('Choose a training experience level.');
 const equipmentTypes=['dumbbell','barbell','band','machine','kettlebell','cable','other'];
 if(!Array.isArray(equipment)||equipment.length>equipmentTypes.length||new Set(equipment).size!==equipment.length||equipment.some(item=>!equipmentTypes.includes(item)))fail('Choose available catalog equipment.');
 if(!Array.isArray(limitations)||limitations.length>10||limitations.some(item=>typeof item!=='string'||!item.trim()||item.length>80))fail('Enter up to ten exercise or movement exclusions.');
 let calendar,proximity,workload;
 try{
  calendar=normalizeMatchDates(matchDates);
  const schedule=makePlan({today:sessionDate,matchDates:calendar||[]});
  proximity=calendar===null?null:{daysToMatch:schedule.daysToMatch,daysSinceMatch:schedule.daysSinceMatch};
  const day=new Date(sessionDate+'T00:00:00Z').getUTCDay();
  workload=sameDayMinutes===undefined?null:normalizeWorkload(sameDayMinutes===0?[]:[{day,kind:'practice',minutes:sameDayMinutes}]);
 }catch{
  fail('Enter a valid proposed date, match dates and known same-day workload in minutes.');
 }
 const saved=new Map((priority.exerciseOptions||[]).map(option=>[option.exerciseId,option]));
 const ranking=intelligence.decision==='REFER'?[]:rankRugbyExercises(priority,{experienceLevel,equipment,limitations}).candidates;
 const candidates=ranking.filter(candidate=>candidate.relevance==='menu_candidate').flatMap(candidate=>{
  const exercise=getExercise(candidate.exerciseId),pinned=saved.get(candidate.exerciseId);
  if(!exercise||(pinned&&(pinned.contentVersion!==exercise.contentVersion||pinned.schemaVersion!==exercise.schemaVersion)))return [];
  return [{
   exerciseId:exercise.exerciseId,displayName:exercise.displayName,contentVersion:exercise.contentVersion,
   schemaVersion:exercise.schemaVersion,equipment:exercise.classification.equipment,
   movementPattern:exercise.classification.movementPattern,savedOption:!!pinned
  }];
 }).sort((a,b)=>Number(b.savedOption)-Number(a.savedOption));
 return {
  state:'review_only',priorityId:priority.id,priorityVersion:priority.version,evidenceIds:[...priority.evidenceIds],
  readiness:{status:view.readiness.status,reason:view.readiness.reason},
  decision:intelligence.decision,reason:intelligence.reason,sourceReviewRequired:true,
  sessionDate,calendarKnown:calendar!==null,matchProximity:proximity,
  sameDayMinutes:workload===null?null:workload.reduce((sum,item)=>sum+item.minutes,0),
  candidates,trainingAuthorized:false,automaticDose:false
 };
}
module.exports={reviewResistance};
