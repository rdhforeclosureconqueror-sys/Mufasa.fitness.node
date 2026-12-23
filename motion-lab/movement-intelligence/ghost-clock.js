'use strict';
const {encodeEntry,decodeEntry}=require('./motion-asset-library');
const DURATION_MS=60000;
// Read-only practice opponent. The host supplies its existing monotonic
// competition clock; this adapter never starts a timer or scores a rep.
function createGhost(entry){
 const saved=decodeEntry(encodeEntry(entry));
 if(saved.asset.scope!=='recorded-attempt'||saved.asset.durationMs!==DURATION_MS||!saved.ranges?.length)throw Error('ghost_attempt_not_qualified');
 const ranges=saved.ranges;
 let state='ready',start=null,deadline=null,last=null;
 function snapshot(elapsed){
  const range=ranges.find(r=>elapsed>=r.startMs&&elapsed<=r.endMs);
  const previous=ranges.filter(r=>r.endMs<elapsed).at(-1);
  return Object.freeze({state,elapsedMs:elapsed,remainingMs:DURATION_MS-elapsed,
   poseMs:range?elapsed:previous?.endMs??ranges[0].startMs,coverage:range?'qualified':'gap',
   officialScoring:false,animationEligible:false});
 }
 function begin(clock){
  if(state!=='ready'||!Number.isFinite(clock?.startedAt)||clock.startedAt<0||clock.deadline!==clock.startedAt+DURATION_MS)throw Error('ghost_clock_invalid');
  start=clock.startedAt;deadline=clock.deadline;last=start;state='running';return snapshot(0);
 }
 function tick(now){
  if(state!=='running')throw Error('ghost_not_running');
  if(!Number.isFinite(now)||now<last)throw Error('ghost_clock_regressed');
  last=now;
  if(now>=deadline)state='finished';
  return snapshot(Math.min(DURATION_MS,now-start));
 }
 function cancel(){
  if(state==='ready'||state==='running')state='cancelled';
  return state;
 }
 return Object.freeze({begin,tick,cancel,get state(){return state;}});
}
module.exports=Object.freeze({createGhost,DURATION_MS});
