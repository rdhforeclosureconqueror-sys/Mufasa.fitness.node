'use strict';
// Descriptive evidence triage only; never a competency score or clearance.
const profiles=require('../../data/rugby/full-xv-assessments/position-profiles.v1.json').profiles;
function summarizeCompetency({assessments=[],developmentAssessments=[],readiness,positions={}}){
 const priorities=[];
 const hold=readiness?.status==='REFER'||developmentAssessments.some(r=>r.pain===true||r.context?.readiness==='pain');
 if(hold) priorities.push({kind:'safety_review',reason:'Reported pain or injury requires appropriate review.',evidenceIds:developmentAssessments.filter(r=>r.pain===true||r.context?.readiness==='pain').map(r=>r.id)});
 for(const category of ['movement','physical','rugby_skill']){
  const records=developmentAssessments.filter(r=>r.protocol?.category===category);
  if(!records.length&&!(category==='physical'&&assessments.some(r=>r.measurement))) priorities.push({kind:'missing_evidence',category,evidenceIds:[]});
  for(const r of records){
   priorities.push({kind:'independent_review_required',category,evidenceIds:[r.id],protocolId:r.protocol.id});
   if(category==='movement'&& (r.protocol.id==='overhead_squat'||r.protocol.candidateId==='overhead_squat')){
    const observed=['arms_fall_forward','heels_lift','knees_collapse','torso_lean','hip_shift'].filter(k=>r.observations?.[k]==='observed');
    if(observed.length)priorities.push({kind:'movement_observation_review',category,evidenceIds:[r.id],observed});
   }
  }
 }
 const confirmed=assessments.filter(r=>r.measurement&&r.review==='confirmed').map(r=>r.eventId);
 const positionReviews=[...new Set([positions?.primary,positions?.secondary])].filter(n=>Number.isInteger(n)&&n>=1&&n<=15).map(n=>{
  const profile=profiles.find(p=>p.number===n);
  return {position:n,name:profile.name,demands:profile.demands,roleAssignmentNote:profile.roleAssignmentNote,requirements:profile.assessmentIds.map(id=>{
   const alternatives=profile.alternatives?.[id]||[];
   const records=developmentAssessments.filter(r=>r.context?.position===n&&[id,...alternatives].includes(r.protocol?.candidateId));
   return {candidateId:id,alternatives,evidenceIds:records.map(r=>r.id),status:records.length?'captured_review_required':'position_linked_evidence_missing'};
  })};
 });
 return {version:1,priorities,positionReviews,confirmedMeasurementEvidenceIds:confirmed,safetyReviewRequired:hold,competencyVerified:false,automaticPrescriptionAllowed:false,automaticProgressionAllowed:false};
}
module.exports={summarizeCompetency};
