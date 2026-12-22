'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {compileUniversalCandidates}=require('../motion-lab/movement-intelligence/universal-reconstruction');
const p=(x,y)=>({x,y,confidence:.95,detectorConfidence:.95,trackingConfidence:.95,authoritative:true,provenance:'OBSERVED_MODEL'});
function recording(){
 const frames=Array.from({length:50},(_,i)=>{
 const joints={};
 for(const [side,x] of [['left',.4],['right',.6]])for(const [name,y] of [['shoulder',.2],['elbow',.35],['wrist',.45],['hip',.5],['knee',.7],['ankle',.9]])joints[side+'_'+name]=p(x,y);
 joints.left_elbow=p(.4-i*.003,.35-i*.003);joints.left_wrist=p(.4-i*.005,.45-i*.006);
 return {t:i*100,sourceTimestamp:i*100,imageGeometry:{width:640,height:480,coordinateSpace:'mirrored-image-normalized'},joints};
 });
 return {schemaVersion:1,recordingId:'mvr-universal-compiler',meta:{requestedDurationMs:5000},contract:{width:640,height:480,media:{timebase:'decoded_media_ms',startMs:0,endMs:5000,durationMs:5000}},frames};
}
const ref={upperAngle:-Math.PI/2,upperQuaternion:[0,0,0,1],elbowAngle:0,elbowQuaternion:[0,0,0,1]};
const calibration={left:ref,right:ref};
test('standing arm movement compiles without exercise classification',()=>{
 const r=compileUniversalCandidates(recording(),calibration);
 assert.equal(r.durationMs,5000);assert.equal(r.completeBilateralFrames,50);
 assert.notDeepEqual(r.frames[0].arms.left.upper,r.frames[49].arms.left.upper);
 assert.deepEqual(r.frames[0].arms.right,r.frames[49].arms.right);
 assert.equal(r.animationEligible,false);assert.equal(r.officialScoring,false);
});
test('missing evidence remains missing through compiler',()=>{
 const input=recording();input.frames[2].joints.left_wrist.predicted=true;
 const r=compileUniversalCandidates(input,calibration);
 assert.equal(r.frames[2].arms.left.elbow,null);assert.equal(r.completeBilateralFrames,49);
});
