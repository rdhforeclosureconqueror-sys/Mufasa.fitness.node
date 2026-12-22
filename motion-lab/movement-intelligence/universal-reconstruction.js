'use strict';
const {buildUniversalTargets}=require('../../public/motion/universal-motion-targets');
const {buildArmDirections}=require('./universal-arm-directions');
const {buildRotationCandidates}=require('./universal-planar-rotation');
// Experimental data compiler only. No rig mutation, anatomical approval or scoring.
function compileUniversalCandidates(recording,calibration){
 const targets=buildUniversalTargets(recording);
 const directions=buildArmDirections(targets);
 const rotations=buildRotationCandidates(directions,calibration);
 const complete=rotations.frames.filter(f=>['left','right'].every(s=>f.arms[s].upper!==null&&f.arms[s].elbow!==null)).length;
 return {mode:'experimental_universal_reconstruction_candidates',durationMs:targets.durationMs,
 recordingId:targets.recordingId,frames:rotations.frames,trackingDiagnostics:targets.trackingDiagnostics,
 completeBilateralFrames:complete,sourceSampleCount:targets.sourceSampleCount,
 depth:'unobserved',rotationSpace:'caller_calibrated_planar_candidates',
 animationEligible:false,officialScoring:false};
}
module.exports=Object.freeze({compileUniversalCandidates});
