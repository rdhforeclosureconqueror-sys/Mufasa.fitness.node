'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {MovementRecorder}=require('../../public/motion/movement-recorder');
const {fromMoveNet}=require('../../public/motion/pose-observation-v2');
function capture({interrupt=false, sides=["left","right"], edit=()=>{}, between, width=1600}={}){
  const angles=[180,180,180,165,150,130,110,90,90,90,110,130,150,165,180,180,180];
  let now=1000;
  const recorder=new MovementRecorder({eventTarget:{addEventListener(){},removeEventListener(){}},now:()=>now,cameraState:()=>({facingMode:'user',isMirrored:true,flipHorizontal:true})});
  try{
    recorder.start({label:'synthetic side-view push-up',primitiveId:'push_up',captureView:'side',durationMs:5000});
    angles.forEach((angle,i)=>{
      now=1000+i*300;
      const a=angle*Math.PI/360,y=.8-.3*Math.sin(a);
      const geometry={shoulder:[.7,y],elbow:[.7+.15*Math.cos(a),(.8+y)/2],wrist:[.7,.8],hip:[.4,y],ankle:[.1,y]};
      const keypoints=sides.flatMap(side=>Object.entries(geometry).map(([name,[x,y]])=>({name:side+'_'+name,x:x*800,y:y*800,score:.99,...(interrupt&&i===8&&name==='elbow'?{provenance:'TEMPORAL_PREDICTION'}:{})})));
      const packet={at:now,video:{width,height:800},keypoints,pose:{score:.99,keypoints}};
      edit(packet,i);
      assert.equal(recorder.handlePoseFrame({detail:{poseObservation:fromMoveNet(packet)}}),true);
      if (between && i===7) {
        packet.at=now+=25;
        between(packet);
        assert.equal(recorder.handlePoseFrame({detail:{poseObservation:fromMoveNet(packet)}}),false);
      }
    });
    return recorder.stop('manual');
  }finally{recorder.dispose();}
}
function recording(){return structuredClone(capture({sides:['left'],width:800}));}
module.exports={capture,recording};
