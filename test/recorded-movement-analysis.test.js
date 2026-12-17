'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeRecording } = require('../public/motion/recorded-movement-analysis');
function recording() {
  const angles = [180,180,180,165,150,130,110,90,90,90,110,130,150,165,180,180,180];
  return {schemaVersion:1,frames:angles.map((angle,i)=>{
    const a=angle*Math.PI/360;
    const p=(x,y)=>({x,y,confidence:.99,authoritative:true,provenance:'OBSERVED_MODEL'});
    const y=.8-.3*Math.sin(a);
    return {t:i*300,quality:{usable:true},joints:{left_shoulder:p(.7,y),left_elbow:p(.7+.15*Math.cos(a),(.8+y)/2),left_wrist:p(.7,.8),left_hip:p(.4,y),left_ankle:p(.1,y)}};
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

test('static top position cannot complete a sequence',()=>{
  const r=recording();const joints=r.frames[0].joints;
  for(const f of r.frames) f.joints=structuredClone(joints);
  assert.equal(analyzeRecording(r).diagnostics.completedSequenceRepetitions,0);
});
test('incomplete descent cannot complete a sequence',()=>{
  const r=recording();r.frames=r.frames.slice(0,10);
  assert.equal(analyzeRecording(r).diagnostics.completedSequenceRepetitions,0);
});

test('tracking loss splits sequence evidence',()=>{
  const r=recording();r.frames[8].quality.usable=false;
  const result=analyzeRecording(r);
  assert.equal(result.segmentCount,2);
  assert.equal(result.status,'insufficient_sequence_evidence');
});
test('long timestamp gap splits sequence evidence',()=>{
  const r=recording();for(const f of r.frames.slice(8)) f.t+=1000;
  const result=analyzeRecording(r);
  assert.equal(result.segmentCount,2);
  assert.equal(result.status,'insufficient_sequence_evidence');
});

test('overlapping elbow and wrist are not usable',()=>{
 const r=recording();for(const f of r.frames) f.joints.left_elbow={...f.joints.left_wrist};
 assert.equal(analyzeRecording(r).usableFrameCount,0);
});
test('aspect correction preserves synthetic phase evidence across coordinate scales',()=>{
 const r=recording();for(const f of r.frames) for(const p of Object.values(f.joints)) p.x/=2;
 const result=analyzeRecording(r,{imageAspectRatio:2});
 assert.equal(result.status,'sequence_matched');
 assert.equal(result.geometry.aspectCorrection,'caller_supplied');
 assert.equal(result.geometry.animationEligible,false);
});
test('unknown aspect is explicitly unverified and invalid aspect rejected',()=>{
 assert.equal(analyzeRecording(recording()).geometry.aspectCorrection,'unknown_unverified');
 assert.throws(()=>analyzeRecording(recording(),{imageAspectRatio:0}),/invalid_aspect_ratio/);
});

test('recorded dimensions supply aspect automatically',()=>{
 const r=recording();for(const f of r.frames){f.imageGeometry={width:1600,height:800,coordinateSpace:'mirrored-image-normalized'};for(const p of Object.values(f.joints))p.x/=2;}
 const result=analyzeRecording(r);assert.equal(result.status,'sequence_matched');assert.equal(result.geometry.aspectCorrection,'recorded_dimensions');
 assert.throws(()=>analyzeRecording(r,{imageAspectRatio:1}),/conflicting_aspect_ratio/);
 r.frames[1].imageGeometry.width=800;assert.throws(()=>analyzeRecording(r),/inconsistent_image_geometry/);
});
test('recorder retains original dimensions without changing joint coordinates',()=>{
 const {compactFrame}=require('../public/motion/movement-recorder');
 const f=compactFrame({videoWidth:1920,videoHeight:1080,joints:{left_wrist:{x:.25,y:.5,confidence:.99}}},0);
 assert.deepEqual(f.imageGeometry,{width:1920,height:1080,coordinateSpace:'mirrored-image-normalized'});
 assert.equal(f.joints.left_wrist.x,.25);assert.equal(f.joints.left_wrist.y,.5);
 assert.equal(compactFrame({},0).imageGeometry,null);
});
