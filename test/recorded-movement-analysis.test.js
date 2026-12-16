'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeRecording } = require('../public/motion/recorded-movement-analysis');
function recording() {
  const angles = [180,180,180,165,150,130,110,90,90,90,110,130,150,165,180,180,180];
  return {schemaVersion:1,frames:angles.map((angle,i)=>{
    const a=(180-angle)*Math.PI/360;
    const p=(x,y)=>({x,y,confidence:.99,authoritative:true,provenance:'OBSERVED_MODEL'});
    const y=1-Math.cos(a);
    return {t:i*300,quality:{usable:true},joints:{left_shoulder:p(1,y),left_elbow:p(1+Math.sin(a)/2,(1+y)/2),left_wrist:p(1,1),left_hip:p(0,y),left_ankle:p(-1,y)}};
  })};
}
test('selects a consistent observed side and preserves duration',()=>{
  const result=analyzeRecording(recording());
  assert.equal(result.selectedSide,'left');
  assert.equal(result.usableFrameCount,17);
  assert.equal(result.durationMs,4800);
});
test('rejects inferred joints and does not claim a repetition',()=>{
  const r=recording();
  for(const f of r.frames) f.joints.left_elbow.authoritative=false;
  const result=analyzeRecording(r);
  assert.equal(result.usableFrameCount,0);
  assert.equal(result.status,'insufficient_sequence_evidence');
});
test('rejects nonmonotonic timestamps',()=>{
  const r=recording();r.frames[1].t=0;
  assert.throws(()=>analyzeRecording(r),/invalid_timestamp/);
});
test('explicit side cannot silently switch',()=>{
  const result=analyzeRecording(recording(),{side:'right'});
  assert.equal(result.selectedSide,'right');
  assert.equal(result.usableFrameCount,0);
});

test('complete synthetic push-up traverses all five phases',()=>{
  const result=analyzeRecording(recording());
  assert.equal(result.status,'sequence_matched');
  assert.equal(result.diagnostics.completedSequenceRepetitions,1);
  assert.deepEqual(result.diagnostics.repetitionExplanations[0].evidence,['top','lowering','bottom','rising','top_complete']);
});
