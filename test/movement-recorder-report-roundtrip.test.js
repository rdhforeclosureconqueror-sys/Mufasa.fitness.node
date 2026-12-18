'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {MovementRecorder}=require('../public/motion/movement-recorder');
const {importReport}=require('../public/motion/movement-analysis-report');
const {fromMoveNet}=require('../public/motion/pose-observation-v2');
function capture({interrupt=false}={}){
  const angles=[180,180,180,165,150,130,110,90,90,90,110,130,150,165,180,180,180];
  let now=1000;
  const recorder=new MovementRecorder({eventTarget:{addEventListener(){},removeEventListener(){}},now:()=>now});
  try{
    recorder.start({label:'synthetic side-view push-up',primitiveId:'push_up',captureView:'side',durationMs:5000});
    angles.forEach((angle,i)=>{
      now=1000+i*300;
      const a=angle*Math.PI/360,y=.8-.3*Math.sin(a);
      const geometry={shoulder:[.7,y],elbow:[.7+.15*Math.cos(a),(.8+y)/2],wrist:[.7,.8],hip:[.4,y],ankle:[.1,y]};
      const keypoints=['left','right'].flatMap(side=>Object.entries(geometry).map(([name,[x,y]])=>({name:side+'_'+name,x:x*800,y:y*800,score:.99,...(interrupt&&i===8&&name==='elbow'?{provenance:'TEMPORAL_PREDICTION'}:{})})));
      const packet={at:now,video:{width:1600,height:800},keypoints,pose:{score:.99,keypoints}};
      assert.equal(recorder.handlePoseFrame({detail:{poseObservation:fromMoveNet(packet)}}),true);
    });
    return recorder.stop('manual');
  }finally{recorder.dispose();}
}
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
