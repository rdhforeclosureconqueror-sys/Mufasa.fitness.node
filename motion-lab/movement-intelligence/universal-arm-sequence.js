'use strict';
const {executeArmFrame}=require('./universal-arm-execution');
// Requires a real caller-provided anatomical validator and parent-local candidates.
function compileArmSequence(avatar,bindings,plan,validate){
 if(plan?.mode!=='experimental_universal_reconstruction_candidates'||!Array.isArray(plan.frames)||plan.frames.length<3||!Number.isSafeInteger(plan.durationMs)||plan.durationMs<5000||plan.durationMs>10000||typeof validate!=='function')throw new TypeError('invalid_universal_sequence');
 const nodes=['left','right'].flatMap(s=>['upper','elbow'].map(k=>({side:s,key:k,bone:bindings[s][k]})));
 const rest=nodes.map(n=>n.bone.quaternion.clone());
 let previous=-1;
 try{
 const frames=plan.frames.map(frame=>{
  if(!Number.isSafeInteger(frame.elapsedMs)||frame.elapsedMs<=previous||frame.elapsedMs>=plan.durationMs)throw new TypeError('invalid_sequence_timestamp');
  previous=frame.elapsedMs;
  const result=executeArmFrame(avatar,bindings,frame,validate);
  return {elapsedMs:frame.elapsedMs,interruptedBefore:frame.interruptedBefore===true,drivenBones:result.drivenBones,rotations:nodes.map(n=>({side:n.side,key:n.key,quaternion:n.bone.quaternion.toArray()}))};
 });
 return {mode:'experimental_arm_pose_sequence',durationMs:plan.durationMs,frames,animationEligible:false,officialScoring:false};
 }finally{
 nodes.forEach((n,i)=>n.bone.quaternion.copy(rest[i]));
 avatar.updateWorldMatrix(true,true);
 }
}
module.exports=Object.freeze({compileArmSequence});
