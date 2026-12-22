'use strict';
const Core=require('../../public/motion/avatar-motion-intelligence-core');
// Reject rather than silently project a candidate away from its observed direction.
function qualifyElbows(session,arms,policies){
 if(session?.status!=='ready'||!session.calibration?.axes)throw new TypeError('unqualified_hinge_session');
 const result={};
 for(const side of ['left','right']){
 const id=side+'_elbow',q=arms?.[side]?.elbow,policy=policies?.[id];
 if(q===null){result[side]={status:'unobserved',quaternion:null};continue;}
 if(!policy||policy.mode!=='reject')throw new TypeError('explicit_reject_policy_required:'+id);
 const report=Core.enforceHingeRotation(session.calibration.axes[id],q,policy);
 result[side]={status:report.status==='PASS'?'accepted':'rejected',quaternion:report.status==='PASS'?report.quaternion:null,report};
 }
 return {arms:result,animationEligible:false,officialScoring:false};
}
module.exports=Object.freeze({qualifyElbows});
