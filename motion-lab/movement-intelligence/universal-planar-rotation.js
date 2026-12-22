'use strict';
// Projected rotation candidates, not anatomical or animation approval.
// Calibration angles and quaternions must be expressed in the same parent frame.
function multiply(a,b){
 const [x,y,z,w]=a,[X,Y,Z,W]=b;
 return [w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z];
}
function rotationCandidate(angle,referenceAngle,referenceQuaternion){
 if(angle===null)return null;
 if(!Number.isFinite(angle)||!Number.isFinite(referenceAngle)||!Array.isArray(referenceQuaternion)||referenceQuaternion.length!==4||!referenceQuaternion.every(Number.isFinite)||Math.abs(Math.hypot(...referenceQuaternion)-1)>1e-5)
   throw new TypeError('invalid_planar_calibration');
 const delta=Math.atan2(Math.sin(angle-referenceAngle),Math.cos(angle-referenceAngle));
 return multiply([0,0,Math.sin(delta/2),Math.cos(delta/2)],referenceQuaternion);
}
function buildRotationCandidates(plan,calibration){
 if(plan?.mode!=='experimental_bilateral_arm_directions'||!Array.isArray(plan.frames))throw new TypeError('invalid_arm_plan');
 const frames=plan.frames.map(frame=>{
  const arms={};
  for(const side of ['left','right']){
   const arm=frame.arms[side],ref=calibration[side];
   // Elbow is relative to upper arm; never apply absolute forearm direction twice.
   arms[side]={upper:rotationCandidate(arm.upperImageRadians,ref.upperAngle,ref.upperQuaternion),
     elbow:rotationCandidate(arm.projectedElbowBendRadians,ref.elbowAngle,ref.elbowQuaternion)};
  }
  return {elapsedMs:frame.elapsedMs,interruptedBefore:frame.interruptedBefore,arms};
 });
 return {mode:'experimental_planar_rotation_candidates',durationMs:plan.durationMs,frames,animationEligible:false,officialScoring:false};
}
module.exports=Object.freeze({rotationCandidate,buildRotationCandidates});
