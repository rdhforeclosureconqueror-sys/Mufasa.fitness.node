'use strict';
const {frontUpperCandidate}=require('./universal-front-arm-calibration');
// Projected limb alignment only. Does not qualify anatomical hinge or axial twist.
function frontLimbCandidate(T,avatar,binding,upper,forearm,plane){
 const initialUpper=binding.upper.quaternion.clone(),initialElbow=binding.elbow.quaternion.clone();
 try{
 const q=frontUpperCandidate(T,binding,upper,plane);
 if(q===null)return {upper:null,elbow:null};
 binding.upper.quaternion.fromArray(q);
 avatar.updateWorldMatrix(true,true);
 const elbow=frontUpperCandidate(T,{upper:binding.elbow,elbow:binding.hand},forearm,plane);
 return {upper:q,elbow};
 }finally{
 binding.upper.quaternion.copy(initialUpper);
 binding.elbow.quaternion.copy(initialElbow);
 avatar.updateWorldMatrix(true,true);
 }
}
module.exports=Object.freeze({frontLimbCandidate});
