'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {MovementRecorder}=require('../public/motion/movement-recorder');
const {importReport}=require('../public/motion/movement-analysis-report');
const {fromMoveNet}=require('../public/motion/pose-observation-v2');
const {capture,recording}=require('./fixtures/mi-side-capture');
test('recorder schema exports into offline analysis without hand-authored joint metadata',()=>{
  const recording=capture(),report=importReport(JSON.stringify(recording));
  assert.equal(recording.frames.length,17);
  assert.equal(recording.rawVideoStored,false);
  assert.equal(recording.meta.captureView,'side');
  assert.equal(recording.frames[0].joints.left_elbow.authoritative,true);
  assert.equal(report.geometry.imageAspectRatio,2);
  assert.equal(report.geometry.aspectCorrection,'recorded_dimensions');
  assert.equal(report.durationMs,4800);
  assert.equal(report.usableFrameCount,17);
  assert.equal(report.status,'matched');
  assert.deepEqual(report.phaseEvents.map(e=>e.phaseId),['top','lowering','bottom','rising','top_complete']);
  assert.equal(report.repetitions.length,1);
  assert.equal(report.animationEligibility.eligible,false);
});
test('predicted landmarks from actual observation contract cannot bridge a recorded repetition',()=>{
  const recording=capture({interrupt:true}),report=importReport(JSON.stringify(recording));
  assert.equal(recording.frames[8].joints.left_elbow.authoritative,false);
  assert.equal(recording.frames[8].joints.left_elbow.provenance,'TEMPORAL_PREDICTION');
  assert.equal(report.usableFrameCount,16);
  assert.equal(report.segmentCount,2);
  assert.notEqual(report.status,'matched');
  assert.equal(report.repetitions.length,0);
});

const reportOf = value => importReport(JSON.stringify(value));
function corruptElbows(packet, patch) {
  for (const point of packet.keypoints) if (point.name.endsWith('_elbow')) Object.assign(point,patch);
}
test('right side alone preserves genuine zero and reports five contiguous phases',()=>{
  const r=capture({sides:['right'],edit(packet){packet.keypoints.find(p=>p.name==='right_ankle').x=0;}});
  assert.equal(r.frames[0].joints.right_ankle.x,0);
  assert.equal(r.frames[0].joints.left_ankle,null);
  assert.equal(r.frames[0].landmarks.ankleCenter,null);
  const report=reportOf(r);
  assert.equal(report.selectedSide,'right');
  assert.equal(report.status,'matched');
  assert.equal(report.repetitions[0].phaseTimesMs.length,5);
  assert.equal(report.measurements.find(m=>m.id==='body_alignment').unit,'degrees');
  assert.equal(report.measurements.find(m=>m.id==='elbow_angle').validSampleCount,17);
  assert.equal(report.provenance.facingMode,'user');
  assert.equal(report.geometry.width,1600);
});
test('missing, nonnumeric and nonfinite coordinates cannot survive the detector-to-report path',()=>{
  for (const value of [undefined,null,NaN,Infinity,-Infinity,'0',false,-1,1800]) {
    for (const axis of ['x','y']) {
      const r=capture({edit(packet,i){if(i===8)corruptElbows(packet,{[axis]:value});}});
      assert.equal(r.frames[8].joints.left_elbow,null);
      assert.equal(r.frames[8].derivedAngles.leftElbow,null);
      assert.equal(reportOf(r).repetitions.length,0);
    }
  }
});
test('landmark provenance, confidence and tracking loss break continuity even between retained samples',()=>{
  for(const patch of [{cached:true},{predicted:true},{inferred:true},{presentationOnly:true},{displayOnly:true},
    {extrapolated:true},{mode:'LOST'},{trackingState:'LOST'},{authoritative:false},{provenance:'UNKNOWN'},
    {source:'cached'},{provenance:'SIDE_VIEW_SHADOW'},{provenance:'ANATOMICAL_RECONSTRUCTION'},
    {score:null},{score:NaN},{score:1.01},{score:.74}]){
    const r=capture({between(packet){corruptElbows(packet,patch);}});
    const report=reportOf(r);
    assert.equal(report.segmentCount,2,JSON.stringify(patch));
    assert.equal(report.repetitions.length,0);
  }
  const r=recording();
  Object.assign(r.frames[8].joints.left_elbow,{cached:true});
  assert.equal(reportOf(r).repetitions.length,0);
  r.frames[8].trackingState='LOST';
  assert.equal(reportOf(r).maxObservedGapMs,600);
  for(const frame of r.frames)frame.presentationOnly=true;
  assert.ok(reportOf(r).measurements.every(m=>m.min===null&&m.max===null&&m.validSampleCount===0));
});
test('provenance and timestamps must agree with the capture contract',()=>{
  for(const change of [r=>delete r.contract,r=>r.contract.model.version='unknown',r=>r.contract.engine.id='other',
    r=>r.meta.captureView='front',r=>r.meta.source='draft',r=>r.source='competition',r=>r.contract.width++,
    r=>r.contract.camera.facingMode=null,r=>r.contract.camera.previewMirrored='true',r=>r.contract.camera.flipHorizontal=false,
    r=>r.frames[8].sourceTimestamp=r.frames[7].sourceTimestamp,r=>r.frames[0].sourceTimestamp=null,
    r=>r.contract.coordinates.yAxis='up',r=>r.stopReason='camera_stopped']){
    const r=recording();change(r);
    const report=reportOf(r);
    assert.equal(report.status,'invalid_input',String(change));
    assert.equal(report.repetitions.length,0);
    assert.equal(report.animationEligibility.eligible,false);
  }
});
test('stopped camera and invalid timestamp leave a recoverable recorder',()=>{
  let now=0,live=true;
  const recorder=new MovementRecorder({eventTarget:{},now:()=>now,cameraState:()=>({live})});
  const send=()=>recorder.handlePoseFrame({detail:{poseObservation:fromMoveNet({at:now,video:{width:800,height:800},keypoints:[]})}});
  try{
    recorder.start({label:'first'});
    assert.equal(send(),true);
    assert.equal(recorder.frames[0].sourceTimestamp,0);
    live=false;now=100;assert.equal(send(),false);
    assert.equal(recorder.latest.stopReason,'camera_stopped');
    live=true;recorder.start({label:'retry'});
    assert.equal(recorder.latest,null);
    assert.equal(send(),true);
    assert.equal(send(),false);
    assert.equal(recorder.latest.stopReason,'invalid_source_clock');
    recorder.reset();assert.equal(recorder.frames.length,0);
  }finally{recorder.dispose();}
});
