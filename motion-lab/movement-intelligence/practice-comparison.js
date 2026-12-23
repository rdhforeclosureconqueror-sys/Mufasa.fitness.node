'use strict';
const {validateTimeline,countAt}=require('./rep-timeline');
// A descriptive comparison only. Neither missing evidence nor cancellation is a score.
function compare({live,previous,elapsedMs}={}){
 if(!Number.isFinite(elapsedMs)||elapsedMs<0||elapsedMs>60000)throw Error('invalid_comparison_clock');
 const state=live?.state??'ready';
 if(!['ready','running','finished','cancelled'].includes(state))throw Error('invalid_comparison_state');
 if(state==='finished'&&elapsedMs!==60000)throw Error('incomplete_comparison_clock');
 const prior=previous==null?null:countAt(validateTimeline(previous,60000),elapsedMs);
 let current=null;
 if(live?.available===true){
  if(!Number.isSafeInteger(live.usableSamples)||live.usableSamples<1||live.officialScoring!==false||!Number.isSafeInteger(live.candidateCount)||live.candidateCount<0||!Array.isArray(live.events)||live.events.length!==live.candidateCount)throw Error('invalid_live_evidence');
  const timeline=validateTimeline({schemaVersion:1,protocol:'bottom-first',side:live.side,officialScoring:false,events:live.events},60000);
  current=countAt(timeline,elapsedMs);
 }
 const comparable=state!=='ready'&&state!=='cancelled'&&current!==null&&prior!==null;
 return Object.freeze({state,elapsedMs,current,previous:prior,difference:comparable?current-prior:null,
  status:state==='cancelled'?'cancelled':state==='ready'?'ready':!comparable?'insufficient_evidence':state==='finished'?'completed_candidate_comparison':'running_candidate_comparison',
  officialScoring:false});
}
module.exports=Object.freeze({compare});
