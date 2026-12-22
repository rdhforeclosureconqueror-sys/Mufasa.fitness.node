'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {buildUniversalTargets} = require('../public/motion/universal-motion-targets');
const point = (x,y) => ({x,y,confidence:.95,detectorConfidence:.95,trackingConfidence:.95,authoritative:true,provenance:'OBSERVED_MODEL'});
function recording(){
  const frames=Array.from({length:50},(_,i)=>{
    const joints={};
    for(const [side,x] of [['left',.4],['right',.6]]){
      for(const [name,y] of [['shoulder',.2],['elbow',.35],['wrist',.45],['hip',.5],['knee',.7],['ankle',.9]]) joints[side+'_'+name]=point(x,y);
    }
    joints.left_wrist=point(.4-i*.004,.45-i*.005);
    return {t:i*100,sourceTimestamp:1000+i*100,imageGeometry:{width:640,height:480,coordinateSpace:'mirrored-image-normalized'},joints};
  });
  return {schemaVersion:1,recordingId:'mvr-universal-test',meta:{requestedDurationMs:5000},contract:{width:640,height:480,media:{timebase:'decoded_media_ms',startMs:1000,endMs:6000,durationMs:6000}},frames};
}
test('standing movement preserves bilateral targets and timing',()=>{
  const r=buildUniversalTargets(recording());
  assert.equal(r.durationMs,5000);assert.equal(r.frames.length,50);
  assert.equal(Object.keys(r.frames[0].joints).length,12);
  assert.equal(Object.keys(r.frames[0].segments).length,10);
  assert.notDeepEqual(r.frames[0].segments.left_forearm,r.frames[49].segments.left_forearm);
  assert.deepEqual(r.frames[0].segments.right_forearm,r.frames[49].segments.right_forearm);
  assert.equal(r.frames[49].elapsedMs,4900);assert.equal(r.officialScoring,false);
  assert.equal(r.frames[0].joints.left_wrist.z,null);
});
test('unobserved landmarks do not become targets',()=>{
  const input=recording();input.frames[1].joints.left_wrist.predicted=true;
  const r=buildUniversalTargets(input);
  assert.equal(r.frames[1].joints.left_wrist,null);
  assert.equal(r.frames[1].segments.left_forearm,null);
  assert.ok(r.frames[1].segments.right_forearm);
});
test('zero coordinates are preserved',()=>{
  const input=recording();input.frames[0].joints.left_wrist=point(0,0);
  assert.equal(buildUniversalTargets(input).frames[0].joints.left_wrist.x,0);
});
test('invalid duration and timestamps rejected',()=>{
  const input=recording();input.meta.requestedDurationMs=4000;
  assert.throws(()=>buildUniversalTargets(input),/invalid_universal_recording/);
  const bad=recording();bad.frames[1].sourceTimestamp++;
  assert.throws(()=>buildUniversalTargets(bad),/invalid_universal_frame/);
});
test('insufficient observed tracking rejected',()=>{
  const input=recording();for(const f of input.frames)f.joints={};
  assert.throws(()=>buildUniversalTargets(input),/insufficient_universal_tracking/);
});

test('tracking diagnostics preserve gaps and independent segment availability',()=>{
  const input=recording();input.frames.splice(1,3);input.frames[1].joints.left_wrist.predicted=true;
  const r=buildUniversalTargets(input);
  assert.equal(r.frames[1].interruptedBefore,true);
  assert.deepEqual(r.frames[1].missingLandmarks,['left_wrist']);
  assert.equal(r.trackingDiagnostics.timestampGapCount,1);
  assert.equal(r.trackingDiagnostics.framesWithMissingLandmarks,1);
  assert.equal(r.trackingDiagnostics.observedSegmentFrames.left_forearm,46);
  assert.equal(r.trackingDiagnostics.observedSegmentFrames.right_forearm,47);
});
