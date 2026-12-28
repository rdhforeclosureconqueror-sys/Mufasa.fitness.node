'use strict';
const {measure}=require('./live-measurements');
const {createLiveCandidateCounter}=require('../../public/motion/recorded-movement-analysis');
function createLiveAttempt({side}={}){
 const counter=createLiveCandidateCounter({side});
 let host=null,state='ready',last=-1,latestClock=-1;
 const snapshot=()=>Object.freeze({...counter.snapshot(),state,available:counter.snapshot().usableSamples>0});
 function onClock(event){
  if(event?.phase==='start'){
   if(state!=='ready'||!Number.isSafeInteger(event.generation)||!Number.isFinite(event.startedAt)||event.deadline!==event.startedAt+60000||event.now!==event.startedAt)throw Error('invalid_live_start');
   host={generation:event.generation,startedAt:event.startedAt,deadline:event.deadline};latestClock=event.now;state='running';
  }else if(state==='running'&&event?.generation===host.generation){
   if(event.startedAt!==host.startedAt||event.deadline!==host.deadline||!Number.isFinite(event.now)||event.now<latestClock)throw Error('invalid_live_clock');
   if(event.phase==='finish'&&event.now<host.deadline)throw Error('invalid_live_finish');
   latestClock=event.now;
   if(event.phase==='cancel'||event.phase==='finish'||event.now>=host.deadline){
    state=event.phase==='cancel'?'cancelled':'finished';counter.finish();
   }
  }
  return snapshot();
 }
 function observe(packet,{generation,observedAt,receivedAt}={}){
  if(state!=='running'||generation!==host.generation||!Number.isFinite(observedAt)||!Number.isFinite(receivedAt)||
   observedAt<host.startedAt||receivedAt<observedAt||receivedAt>=host.deadline||receivedAt<latestClock)return snapshot();
  const timestampMs=Math.floor(observedAt-host.startedAt);
  if(timestampMs<=last)return snapshot();
  last=timestampMs;
  const sample=measure(packet,{side,timestampMs});
  counter.observe(receivedAt-observedAt>500?{...sample,qualified:false}:sample);
  return snapshot();
 }
 return Object.freeze({onClock,observe,snapshot});
}
module.exports=Object.freeze({createLiveAttempt});
