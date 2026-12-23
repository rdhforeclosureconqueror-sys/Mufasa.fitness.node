'use strict';
// Candidate evidence only: no inference from avatar poses, no official score.
function validateTimeline(timeline,durationMs){
 if(!Number.isSafeInteger(durationMs)||durationMs!==60000||
 timeline?.schemaVersion!==1||timeline.protocol!=='bottom-first'||timeline.officialScoring!==false||
 !['left','right'].includes(timeline.side)||!Array.isArray(timeline.events)||timeline.events.length>12001)
  throw Error('invalid_rep_timeline');
 let previous=-1;
 const events=timeline.events.map(e=>{
  if(![e?.bottomMs,e?.topMs,e?.endMs].every(Number.isSafeInteger)||
   e.bottomMs<0||e.bottomMs<previous||e.topMs<=e.bottomMs||e.endMs<=e.topMs||e.endMs>durationMs)
   throw Error('invalid_rep_event');
  previous=e.endMs;
  return {bottomMs:e.bottomMs,topMs:e.topMs,endMs:e.endMs};
 });
 return {schemaVersion:1,protocol:'bottom-first',side:timeline.side,officialScoring:false,events};
}
function fromReport(report,durationMs){
 if(report?.protocol!=='bottom-first'||!Array.isArray(report.repetitions))throw Error('bottom_first_report_required');
 return validateTimeline({schemaVersion:1,protocol:'bottom-first',side:report.selectedSide,officialScoring:false,
 events:report.repetitions.map(rep=>{
  const p=rep.positions;
  if(!Array.isArray(p)||p.length!==3||p[0].position!=='bottom'||p[1].position!=='top'||p[2].position!=='bottom'||
    p.some(x=>x.segmentIndex!==rep.segmentIndex)||p[2].timestampMs!==rep.endMs)
   throw Error('invalid_rep_evidence');
  return {bottomMs:p[0].timestampMs,topMs:p[1].timestampMs,endMs:p[2].timestampMs};
 })},durationMs);
}
function countAt(timeline,elapsedMs){
 const t=validateTimeline(timeline,60000);
 if(!Number.isFinite(elapsedMs)||elapsedMs<0||elapsedMs>60000)throw Error('invalid_rep_clock');
 return t.events.filter(e=>e.endMs<=elapsedMs).length;
}
module.exports=Object.freeze({validateTimeline,fromReport,countAt});
