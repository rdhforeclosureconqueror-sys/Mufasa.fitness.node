'use strict';
const {buildUniversalTargets,buildFrontImportTargets}=require('../../public/motion/universal-motion-targets');
const {frontUpperCandidate}=require('./universal-front-arm-calibration');
const {frontLimbCandidate}=require('./universal-front-limb-candidate');
const {qualifyElbows}=require('./universal-elbow-qualification');
const {compileArmSequence}=require('./universal-arm-sequence');
const sides=['left','right'];

// Opt-in, reject-only forearm candidates. A planar observation does not prove
// anatomical flexion, axial twist or depth; rejected/unobserved joints are held.
function checkElbowContext(T,bindings,options){
 const {hingeSession,elbowPolicies}=options;
 const restArms={};
 for(const side of sides){
  const id=side+'_elbow',ref=hingeSession?.calibration?.axes?.[id],binding=bindings[side];
  if(!ref||ref.nativeName!==binding.elbow.name||!Array.isArray(ref.restLocalQuaternion)||
    ref.restLocalQuaternion.length!==4||!ref.restLocalQuaternion.every(Number.isFinite)||
    Math.abs(Math.hypot(...ref.restLocalQuaternion)-1)>1e-5||
    binding.elbowRest.angleTo(new T.Quaternion().fromArray(ref.restLocalQuaternion))>1e-5||
    binding.elbowRest.angleTo(binding.elbow.quaternion)>1e-5||
    binding.upperRest.angleTo(binding.upper.quaternion)>1e-5)
   throw new TypeError('universal_hinge_binding_mismatch:'+id);
  restArms[side]={elbow:binding.elbowRest.toArray()};
 }
 const qualification=qualifyElbows(hingeSession,restArms,elbowPolicies);
 for(const side of sides){
  if(['HINGE_POLICY_INVALID','HINGE_REFERENCE_OR_ROTATION_INVALID'].includes(qualification.arms[side].report?.code))
   throw new TypeError('invalid_universal_hinge_context:'+side);
 }
}
function compileFrontSequence(T,avatar,bindings,recording,plane,validate,options,strictFrontSource=false){
 if(typeof validate!=='function')throw new TypeError('universal_validation_required');
 const targets=strictFrontSource?buildFrontImportTargets(recording):buildUniversalTargets(recording);
 const useElbows=options!==undefined;
 if(useElbows){
  if(!options||typeof options!=='object')throw new TypeError('invalid_universal_hinge_context');
  checkElbowContext(T,bindings,options);
 }
 const diagnostics=Object.fromEntries(sides.map(side=>[side,{accepted:0,rejected:0,unobserved:0,rejectionCodes:{}}]));
 avatar.updateWorldMatrix(true,true);
 const frames=targets.frames.map(f=>{
  const arms={};
  for(const side of sides)arms[side]=useElbows
   ?frontLimbCandidate(T,avatar,bindings[side],f.segments[side+'_upperArm'],f.segments[side+'_forearm'],plane)
   :{upper:frontUpperCandidate(T,bindings[side],f.segments[side+'_upperArm'],plane),elbow:null};
  const elbowStatus={};
  if(useElbows){
   const qualified=qualifyElbows(options.hingeSession,arms,options.elbowPolicies);
   for(const side of sides){
    const outcome=qualified.arms[side],stats=diagnostics[side];
    arms[side].elbow=outcome.quaternion;
    stats[outcome.status]++;
    const code=outcome.report?.code;
    if(outcome.status==='rejected'&&code)stats.rejectionCodes[code]=(stats.rejectionCodes[code]||0)+1;
    elbowStatus[side]={status:outcome.status,code:code||null};
   }
  }
  return {elapsedMs:f.elapsedMs,interruptedBefore:f.interruptedBefore,arms,elbowStatus};
 });
 if(frames.filter(f=>f.arms.left.upper!==null&&f.arms.right.upper!==null).length<3)throw new TypeError('insufficient_bilateral_upper_arm_tracking');
 const sequence=compileArmSequence(avatar,bindings,{mode:'experimental_universal_reconstruction_candidates',durationMs:targets.durationMs,frames},validate);
 return {...sequence,frames:sequence.frames.map((f,i)=>useElbows?{...f,elbowStatus:frames[i].elbowStatus}:f),
  scope:useElbows?'frontal_upper_arms_with_reject_only_elbow_candidates':'frontal_upper_arms_only',
  ...(useElbows?{elbowDiagnostics:diagnostics}:{}),trackingDiagnostics:targets.trackingDiagnostics,
  depth:'unobserved',officialScoring:false,animationEligible:false};
}
// Browser integration must use this boundary, not the synthetic fixture entry.
function compileFrontImportSequence(T,avatar,bindings,recording,plane,validate,options){
 return compileFrontSequence(T,avatar,bindings,recording,plane,validate,options,true);
}
module.exports=Object.freeze({compileFrontSequence,compileFrontImportSequence});
