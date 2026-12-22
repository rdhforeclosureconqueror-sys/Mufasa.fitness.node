'use strict';
const {buildUniversalTargets}=require('../../public/motion/universal-motion-targets');
const {frontUpperCandidate}=require('./universal-front-arm-calibration');
const {compileArmSequence}=require('./universal-arm-sequence');
// Upper-arm-only frontal experiment. Forearm and depth reconstruction are not qualified.
function compileFrontSequence(T,avatar,bindings,recording,plane,validate){
 if(typeof validate!=='function')throw new TypeError('universal_validation_required');
 const targets=buildUniversalTargets(recording);
 avatar.updateWorldMatrix(true,true);
 const frames=targets.frames.map(f=>{
  const arms={};
  for(const side of ['left','right'])arms[side]={upper:frontUpperCandidate(T,bindings[side],f.segments[side+'_upperArm'],plane),elbow:null};
  return {elapsedMs:f.elapsedMs,interruptedBefore:f.interruptedBefore,arms};
 });
 if(frames.filter(f=>f.arms.left.upper!==null&&f.arms.right.upper!==null).length<3)throw new TypeError('insufficient_bilateral_upper_arm_tracking');
 const sequence=compileArmSequence(avatar,bindings,{mode:'experimental_universal_reconstruction_candidates',durationMs:targets.durationMs,frames},validate);
 return {...sequence,scope:'frontal_upper_arms_only',trackingDiagnostics:targets.trackingDiagnostics,depth:'unobserved',officialScoring:false,animationEligible:false};
}
module.exports=Object.freeze({compileFrontSequence});
