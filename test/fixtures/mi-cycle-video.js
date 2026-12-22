'use strict';
function stampedTake(angles){
  const {capture}=require('./mi-side-capture');
  return structuredClone(capture({sides:['left'],width:800,edit(packet,i){
    const a=angles[i]*Math.PI/360,y=.8-.3*Math.sin(a);
    const geometry={shoulder:[.7,y],elbow:[.7+.15*Math.cos(a),(.8+y)/2],wrist:[.7,.8],hip:[.4,y],ankle:[.1,y]};
    for(const p of packet.keypoints){const pair=geometry[p.name.replace('left_','')];p.x=pair[0]*800;p.y=pair[1]*800;}
  }}));
}
function referenceVideo(angles){
 const take=stampedTake(angles);
 take.source="PocketPT MoveNet / prerecorded-video";take.meta.source="movenet_prerecorded_video";
 take.contract.camera={facingMode:"unknown",previewMirrored:false,flipHorizontal:true};
 take.contract.media={timebase:"decoded_media_ms",startMs:2000,endMs:7000,durationMs:9000};
 take.frames.forEach(f=>f.sourceTimestamp=2000+f.t);
 delete take.startedAt;delete take.endedAt;
 return take;
}
function cycleVideo(angles){
  const unique=[...new Set(angles)];
  const take=referenceVideo([...unique,...Array(17).fill(100)].slice(0,17));
  take.meta.requestedDurationMs=15000;
  Object.assign(take.contract.media,{endMs:17000,durationMs:18000});
  take.frames=angles.map((angle,i)=>({...structuredClone(take.frames[unique.indexOf(angle)]),t:i*100,sourceTimestamp:2000+i*100}));
  return take;
}
const cycles=n=>[65,65,...Array(n).fill([110,163,163,110,65,65]).flat()];
function sideViewSquatVideo(){
  const take=referenceVideo(Array(17).fill(155));
  const depth=[0,0,.10,.25,.50,.75,.94,1,1,.95,.72,.48,.22,.08,0,0,0];
  for(const [i,f] of take.frames.entries()){
    const d=depth[i];
    const landmarks={shoulder:[.48-.06*d,.22+.25*d],hip:[.48-.20*d,.43+.24*d],
      knee:[.48+.08*d,.65+.01*d],ankle:[.48,.86]};
    const confidence={...f.joints.left_ankle};
    f.joints=Object.fromEntries(Object.entries(landmarks).map(([key,[x,y]])=>['left_'+key,{...confidence,x,y}]));
    f.intervalMinimum.left_knee=.99;
  }
  return take;
}
module.exports={stampedTake,referenceVideo,cycleVideo,cycles,sideViewSquatVideo};

// Prerecorded evidence with actual timestamps, varying rep cadence and rests.
function fullMinuteVideo({lostTracking=true,durationMs=60000,fullAttempt=true}={}){
  const {create}=require('../../motion-lab/movement-intelligence/video-evidence');
  const startMs=2400;
  const builder=create({startMs,endMs:startMs+durationMs,durationMs:startMs+durationMs+1000,captureView:'side',
    recordingId:'mvr-video-practice-minute',engineVersion:'4.14.0',fullAttempt});
  const reps=[[0,2400],[2600,4700],[4800,7200],[8000,10900],[11200,13800],
    [20000,22600],[23100,25500],[26500,29000],[29600,32800],[35000,37900],
    [40300,42900],[45100,48000],[51200,54400],[56500,59700]];
  for(let t=0;t<durationMs;t+=100){
    const range=reps.find(([begin,end])=>t>=begin&&t<end);
    const phase=range?(t-range[0])/(range[1]-range[0]):0;
    const angle=160-70*(1-Math.cos(phase*2*Math.PI))/2;
    const a=angle*Math.PI/360,y=.8-.3*Math.sin(a);
    const geometry={shoulder:[.7,y],elbow:[.7+.15*Math.cos(a),(.8+y)/2],wrist:[.7,.8],
      hip:[.4,y],knee:[.24,y],ankle:[.1,y]};
    const keypoints=Object.entries(geometry).map(([name,[x,y]])=>({name:'left_'+name,x:x*800,y:y*800,score:.99}));
    builder.add({pose:lostTracking&&t>=30000&&t<30900?null:{score:.99,keypoints},
      width:800,height:800,mediaTimestampMs:startMs+t});
  }
  return builder.finish();
}
module.exports.fullMinuteVideo=fullMinuteVideo;
