'use strict';
// Experimental clip only; caller must separately qualify anatomy and rig calibration.
function buildArmClip(THREE,bindings,sequence){
 if(sequence?.mode!=='experimental_arm_pose_sequence'||!Array.isArray(sequence.frames)||sequence.frames.length<3||!Number.isSafeInteger(sequence.durationMs)||sequence.durationMs<5000||sequence.durationMs>10000)throw new TypeError('invalid_arm_clip_sequence');
 let previous=-1;
 for(const f of sequence.frames){
  if(!Number.isSafeInteger(f.elapsedMs)||f.elapsedMs<=previous||f.elapsedMs>=sequence.durationMs)throw new TypeError('invalid_arm_clip_time');
  previous=f.elapsedMs;
 }
 const tracks=[],seen=new Set();
 for(const side of ['left','right'])for(const key of ['upper','elbow']){
  const id=bindings[side][key].uuid;
  if(typeof id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(id)||seen.has(id))throw new TypeError('invalid_arm_clip_binding');
  seen.add(id);
  const times=[],values=[];
  let last=null;
  for(const frame of sequence.frames){
   const matches=frame.rotations.filter(r=>r.side===side&&r.key===key);
   const q=matches[0]?.quaternion;
   if(matches.length!==1||!Array.isArray(q)||q.length!==4||!q.every(Number.isFinite)||Math.abs(Math.hypot(...q)-1)>1e-5)throw new TypeError('invalid_arm_clip_rotation');
   const next=last&&last.reduce((sum,v,i)=>sum+v*q[i],0)<0?q.map(v=>-v):q;
   if(last&&frame.interruptedBefore&&frame.elapsedMs-previousTime(times)>1){times.push((frame.elapsedMs-1)/1000);values.push(...last);}
   times.push(frame.elapsedMs/1000);values.push(...next);last=next;
  }
  times.push(sequence.durationMs/1000);values.push(...last);
  tracks.push(new THREE.QuaternionKeyframeTrack(id+'.quaternion',times,values));
 }
 return {clip:new THREE.AnimationClip('experimental-universal-arms',sequence.durationMs/1000,tracks),animationEligible:false,officialScoring:false};
}
function previousTime(times){return Math.round(times[times.length-1]*1000);}
module.exports=Object.freeze({buildArmClip});
