'use strict';
// Requires caller-supplied parent-local calibration and anatomical validator.
// Missing candidates retain the current pose; no animation approval is implied.
function executeArmFrame(avatar,bindings,frame,validate){
 if(typeof validate!=='function'||typeof avatar?.updateWorldMatrix!=='function')throw new TypeError('universal_validation_required');
 const entries=[];
 for(const side of ['left','right'])for(const key of ['upper','elbow']){
  const bone=bindings[side][key],q=frame.arms[side][key];
  if(q===null)continue;
  if(!Array.isArray(q)||q.length!==4||!q.every(Number.isFinite)||Math.abs(Math.hypot(...q)-1)>1e-5)throw new TypeError('invalid_universal_rotation');
  entries.push({bone,q,prior:bone.quaternion.clone()});
 }
 try{
  for(const e of entries)e.bone.quaternion.fromArray(e.q);
  avatar.updateWorldMatrix(true,true);
  if(validate({avatar,bindings,frame})!==true)throw new Error('universal_pose_rejected');
  return {status:'applied',drivenBones:entries.length,animationEligible:false};
 }catch(error){
  for(const e of entries)e.bone.quaternion.copy(e.prior);
  avatar.updateWorldMatrix(true,true);
  throw error;
 }
}
module.exports=Object.freeze({executeArmFrame});
