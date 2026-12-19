'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeRecording } = require('../public/motion/recorded-movement-analysis');
const {recording}=require('./fixtures/mi-side-capture');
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
  const r=recording();for(const f of r.frames.slice(8)){f.t+=1000;f.sourceTimestamp+=1000;}
  r.endedAt=new Date(Date.parse(r.endedAt)+1000).toISOString();r.meta.requestedDurationMs=6000;
  const result=analyzeRecording(r);
  assert.equal(result.segmentCount,2);
  assert.equal(result.status,'insufficient_sequence_evidence');
});

test('overlapping elbow and wrist are not usable',()=>{
 const r=recording();for(const f of r.frames) f.joints.left_elbow={...f.joints.left_wrist};
 assert.equal(analyzeRecording(r).usableFrameCount,0);
});
test('caller-supplied aspect cannot replace missing recorded geometry',()=>{
 const r=recording();for(const f of r.frames) for(const p of Object.values(f.joints)) if(p) p.x/=2;
 for(const f of r.frames)delete f.imageGeometry;
 const result=analyzeRecording(r,{imageAspectRatio:2});
 assert.equal(result.status,'insufficient_sequence_evidence');
 assert.equal(result.geometry.aspectCorrection,'caller_supplied');
 assert.equal(result.geometry.animationEligible,false);
});
test('unknown aspect is explicitly unverified and invalid aspect rejected',()=>{
 const r=recording();for(const f of r.frames)delete f.imageGeometry;
 assert.equal(analyzeRecording(r).geometry.aspectCorrection,'unknown_unverified');
 assert.throws(()=>analyzeRecording(recording(),{imageAspectRatio:0}),/invalid_aspect_ratio/);
});

test('recorded dimensions supply aspect automatically',()=>{
 const r=recording();r.contract.width=1600;for(const f of r.frames){f.imageGeometry={width:1600,height:800,coordinateSpace:'mirrored-image-normalized'};for(const p of Object.values(f.joints))if(p)p.x/=2;}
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

test('evidence qualification distinguishes capture quality and per-side landmark rejection',()=>{
 const r=recording();
 for(const f of r.frames) {
   f.joints.left_elbow.confidence=.55;
   f.joints.left_elbow.detectorConfidence=.55;
   f.joints.left_elbow.trackingConfidence=.55;
 }
 r.frames[0].quality.usable=false;
 const result=analyzeRecording(r),q=result.evidenceQualification;
 assert.equal(result.usableFrameCount,0);
 assert.equal(q.minimumLandmarkConfidence,.75);
 assert.equal(q.captureUsableFrameCount,16);
 assert.equal(q.qualifiedFrameCount,16);
 assert.deepEqual(q.bySide.left.firstFailureCounts,{capture_quality:1,required_landmark:16});
 assert.deepEqual(q.bySide.left.joints.elbow,{passed:0,rejected:16,reasons:{low_confidence:16}});
 assert.equal(q.bySide.left.joints.shoulder.passed,16);
 assert.equal(q.bySide.right.joints.elbow.reasons.missing,16);
 assert.equal(result.diagnostics.completedSequenceRepetitions,0);
});
test('diagnostics preserve provenance and geometry rejection',()=>{
 const r=recording();
 r.frames[0].joints.left_elbow.authoritative=false;
 r.frames[1].joints.left_elbow={...r.frames[1].joints.left_wrist};
 const q=analyzeRecording(r).evidenceQualification.bySide.left;
 assert.equal(q.usableFrameCount,15);
 assert.equal(q.joints.elbow.reasons.not_authoritative,1);
 assert.equal(q.firstFailureCounts.degenerate_geometry,1);
});
