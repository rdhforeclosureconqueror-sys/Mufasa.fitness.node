'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const fields=['timingMethod','startProcedure','equipment','surface','footwear','warmup','recovery','trialRule','conditions','readiness'];
const textFields=fields.filter(k=>!['timingMethod','readiness'].includes(k));
// Canonical keys keep identity stable across JSON storage property ordering.
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const hash=value=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
function methodSnapshot(protocol,input){
 if(input===undefined)return undefined;
 const bad=message=>{const error=Error(message);error.status=400;throw error;};
 if(protocol.id!=='sprint_10m'||protocol.version!==1||protocol.unit!=='seconds'||protocol.category!=='physical'||protocol.candidateId)bad('Recorded sprint procedure is supported only for the builtin 10 m sprint version 1.');
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!fields.includes(k))||fields.some(k=>!Object.hasOwn(input,k)))bad('Complete all recorded sprint procedure fields.');
 if(!['hand_stopwatch','electronic_gates'].includes(input.timingMethod)||!['fresh','normal','fatigued','unknown'].includes(input.readiness))bad('Choose the actual timing method and readiness context.');
 if(textFields.some(k=>typeof input[k]!=='string'||input[k].trim().length<3||input[k].trim().length>400))bad('Each sprint procedure description must contain 3 to 400 characters.');
 const context=Object.fromEntries(fields.map(k=>[k,input[k].trim().replace(/\s+/g,' ')]));
 const definition={captureProtocol:{id:protocol.id,version:protocol.version,unit:protocol.unit,contentHash:hash(protocol)},timingMethod:context.timingMethod,startProcedure:context.startProcedure,equipment:context.equipment,recovery:context.recovery,trialRule:context.trialRule};
 return {schemaVersion:1,sourceRef:{path:'src/rugby/assessmentCapture.js',key:'sprint_10m',meaning:'local capture definition; not an approved research protocol'},definition,methodHash:hash(definition),context,status:'athlete_or_admin_declared_unverified',independentlyVerified:false,criteriaApproved:false};
}
function validSnapshot(record){
 const saved=record.methodSnapshot;
 if(!saved||saved.schemaVersion!==1)return null;
 try{const expected=methodSnapshot(record.protocol,saved.context);return isDeepStrictEqual(expected,saved)?saved:null;}catch{return null;}
}
function compareSprints(athleteId,baseline,retest){
 const reasons=[],result={schemaVersion:1,athleteId,state:'requires_review',methodMatch:null,comparable:false,scientificValidityEstablished:false,improvementEstablished:false,trainingAuthorized:false,automaticProgression:false,safetyReviewRequired:true};
 const summary=r=>({id:r.id,date:r.date,trial:r.trial,value:r.value,unit:r.unit,source:r.source,methodContext:validSnapshot(r)?.context||null});
 if(!baseline||!retest||baseline.athleteId!==athleteId||retest.athleteId!==athleteId)throw Error('Comparison requires two records for the selected athlete.');
 result.baseline=summary(baseline);result.retest=summary(retest);
 if(baseline.id===retest.id)reasons.push('choose_two_different_records');
 if(retest.date<=baseline.date)reasons.push('retest_must_be_on_a_later_date');
 for(const r of [baseline,retest])if(r.protocol?.id!=='sprint_10m'||r.protocol?.version!==1||r.protocol?.candidateId||r.protocol?.unit!=='seconds'||r.protocol?.category!=='physical'||r.unit!=='seconds')reasons.push('unsupported_protocol_version_or_metric');
 const left=validSnapshot(baseline),right=validSnapshot(retest);
 if(left&&right){
  result.methodMatch=left.methodHash===right.methodHash;
  if(!result.methodMatch)reasons.push('recorded_timing_or_procedure_differs');
  for(const k of ['surface','footwear','warmup','conditions','readiness'])if(left.context[k]!==right.context[k])reasons.push('recorded_'+k+'_differs');
  if(baseline.trial!==retest.trial)reasons.push('recorded_trial_number_differs');
 }else reasons.push('procedure_metadata_missing_or_unsupported');
 const mismatch=reasons.some(r=>r!=='procedure_metadata_missing_or_unsupported');
 if(mismatch)result.state='not_comparable';
 else reasons.push('procedure_validity_and_comparability_require_coach_review');
 result.recordedSafetyContextRequiresReview=baseline.pain!==false||retest.pain!==false||!left||!right||left.context.readiness==='unknown'||right.context.readiness==='unknown';
 if(result.recordedSafetyContextRequiresReview)reasons.push('pain_or_readiness_context_requires_review');
 result.reasons=[...new Set(reasons)];return result;
}
module.exports={methodSnapshot,compareSprints};
