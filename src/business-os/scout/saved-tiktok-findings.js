"use strict";
// Pure projection of trusted server-side persisted evidence. Never acquires data.
const fail=()=>Object.assign(Error("scout_saved_evidence_invalid"),{status:503});
const count=v=>v===null||(Number.isSafeInteger(v)&&v>=0);
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
function projectSavedTikTok(data,scope){
 if(!scope||!["organizationId","actorRef","workId","intakeReceiptRef"].every(k=>id(scope[k]))||
 data?.workId!==scope.workId||data.executionAuthorized!==false||!Array.isArray(data.records)||data.records.length>256)throw fail();
 const receipts=new Set(), observations=new Map(),queries=new Set();
 for(const entry of data.records){
  const r=entry?.receipt,v=entry?.result;
  if(!r||!Object.keys(scope).filter(k=>["organizationId","actorRef","workId","intakeReceiptRef"].includes(k)).every(k=>r[k]===scope[k])||
   r.kind!=="TIKTOK_PROVIDER_RESEARCH"||r.provider!=="TIKTOK_SOCIAL_MCP"||r.tool!=="account_user_hashtag_suggestion_get"||
   r.executionAuthorized!==false||r.analystAdvanceAuthorized!==false||!/^tiktok:[a-f0-9]{64}$/.test(r.id)||receipts.has(r.id)||
   typeof r.collectedAt!=="string"||!Number.isFinite(Date.parse(r.collectedAt))||new Date(r.collectedAt).toISOString()!==r.collectedAt||
   typeof v?.keyword!=="string"||!v.keyword.trim()||v.keyword.length>80||!Array.isArray(v.suggestions)||v.suggestions.length>100)throw fail();
  receipts.add(r.id);queries.add(v.keyword.toLowerCase());
  for(const s of v.suggestions){
   if(typeof s?.name!=="string"||!s.name.trim()||s.name.length>100||!count(s.postCount)||!count(s.viewCount))throw fail();
   const key=s.name.toLowerCase(),candidate={name:key,postCount:s.postCount,viewCount:s.viewCount,collectedAt:r.collectedAt,receiptRef:r.id};
   const prior=observations.get(key);
   // Keep latest observation, never sum overlapping cumulative counts.
   // Conflicting same-time observations are ambiguous, not a ranking signal.
   if(!prior||candidate.collectedAt>prior.collectedAt)observations.set(key,candidate);
   else if(candidate.collectedAt===prior.collectedAt){
    const receiptRef=[prior.receiptRef,candidate.receiptRef].sort()[0];
    observations.set(key,{...prior,receiptRef,postCount:prior.postCount===candidate.postCount?prior.postCount:null,viewCount:prior.viewCount===candidate.viewCount?prior.viewCount:null});
   }
  }
 }
 return {workId:scope.workId,classification:"CUMULATIVE_HASHTAG_ATTENTION_ONLY",receiptRefs:[...receipts].sort(),queries:[...queries].sort(),
 observations:[...observations.values()].sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0),
 unknowns:["Time-bounded trend velocity","Purchase intent","Product readiness","Conversions"],
 executionAuthorized:false,analystAdvanceAuthorized:false};
}
module.exports={projectSavedTikTok};
