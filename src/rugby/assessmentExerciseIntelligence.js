'use strict';
const definitions=require('../../data/rugby/full-xv-assessments/assessment-candidates.v1.json');
const {getExercise}=require('../exercise-intelligence/exerciseCatalog');
const {evaluate}=require('../../docs/rugby/master-intelligence-v1/prototypes/exercise-eligibility.cjs');
function evidenceDomain(record){
 const p=record.protocol;
 // A captured candidate must match its pinned version and domain. Never fall back
 // to a similarly named builtin when candidate provenance is present but invalid.
 const candidate=p?.candidateId
  ? definitions.protocols.find(a=>a.id===p.candidateId&&a.version===p.candidateVersion&&a.domain===p.candidateSnapshot?.domain)
  : definitions.protocols.find(a=>a.liveBuiltinId!=null&&a.liveBuiltinId===p?.id);
 return candidate?.domain||null;
}
function buildAssessmentExerciseIntelligence(priority,evidence,readiness,menu){
 const selected=(priority.evidenceIds||[]).map(id=>evidence.find(e=>e.id===id));
 const trace=(priority.evidenceIds||[]).map((id,i)=>({evidenceId:id,current:!!selected[i],domain:selected[i]?evidenceDomain(selected[i]):null,domainMatch:!!selected[i]&&evidenceDomain(selected[i])===priority.domain}));
 const justified=trace.length>0&&trace.every(e=>e.current&&e.domainMatch);
 const records=selected.filter(Boolean);
 const pain=evidence.some(e=>e.pain===true||e.context?.readiness==='pain')?true:records.length&&records.every(e=>e.pain===false)?false:null;
 // Authorization to inspect this review is not authorization to train. Approval,
 // age, independent competency and clinical evidence are unknown in this workflow.
 const base=evaluate({pain,clinicalConcern:readiness.status==='REFER'?true:undefined});
 let decision=base.decision,reason=base.reason;
 if(decision!=='REFER'){
  if(readiness.status==='HOLD'){decision='HOLD';reason='readiness_'+readiness.reason;}
  else if(!justified){decision='HOLD';reason='domain_evidence_required';}
 }
 const candidates=(priority.exerciseOptions||[]).map(option=>{
  const e=getExercise(option.exerciseId);
  const canonical=!!e&&e.exerciseId===option.exerciseId&&!e.deprecation.deprecated&&menu?.canonicalExerciseExamples.includes(e.exerciseId)&&e.contentVersion===option.contentVersion&&e.schemaVersion===option.schemaVersion;
  return {exerciseId:option.exerciseId,displayName:e?.displayName||option.displayName,
   decision:decision==='REFER'?'REFER':canonical?decision:'HOLD',reason:decision==='REFER'?reason:canonical?reason:'catalog_or_menu_review_required',catalogReviewRequired:!canonical,
   canonical:canonical?{exerciseId:e.exerciseId,schemaVersion:e.schemaVersion,contentVersion:e.contentVersion,classification:e.classification,requirements:e.requirements,contraindications:e.contraindications,coaching:e.coaching,relationships:e.relationships}:null,
   referenceUrl:canonical?'/anatomy-engine/exercise-preview.html?exercise='+encodeURIComponent(e.exerciseId):null,
   trainingAuthorized:false,automaticDose:false};
 });
 return {schemaVersion:1,menuVersion:1,domain:priority.domain,finding:priority.finding,rationale:priority.rationale,alternative:priority.alternative,
  evidenceTrace:trace,evidenceSupportsDomain:justified,readiness,decision,reason,candidates,
  exerciseFamilies:menu?.exerciseFamilies||[],fieldDrillReviewRequired:!menu?.canonicalExerciseExamples.length,
  reviewRequirements:['Clinical safety and adult applicability','Exercise and variant approval','Current readiness review','Independent competency and quality evidence','Contact supervision and prerequisites where applicable','Coaching suitability, equipment, limitations and alternatives'],
  retest:{plan:priority.retestPlan,domainProcedure:menu?.retest||null,baselines:(priority.evidenceSnapshots||[]).filter(e=>evidenceDomain(e)===priority.domain).map(e=>({evidenceId:e.id,protocol:structuredClone(e.protocol),date:e.date,trial:e.trial,value:e.value??null,observations:e.observations||null,unit:e.unit||null,setupNotes:e.setupNotes,context:e.context||null,combine:e.combine||null})),comparability:'requires_review',requirements:['Same protocol and version','Same units, setup and timing or observation method','Same side, role and pressure','Same trial selection and recovery conditions'],improvementEstablished:false},
  coachApprovalRequired:true,trainingAuthorized:false,automaticPrescription:false,automaticProgressionAllowed:false};
}
module.exports={evidenceDomain,buildAssessmentExerciseIntelligence};
