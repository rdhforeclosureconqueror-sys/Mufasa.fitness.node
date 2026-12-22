'use strict';
// Experimental 2D bilateral targets. No exercise classification or scoring.
const observation = require('./pose-observation-v2');
const names = ['shoulder','elbow','wrist','hip','knee','ankle'];
const sides = ['left','right'];
const unit = n => Number.isFinite(n) && n >= 0 && n <= 1;
function observed(p) {
  return p?.authoritative === true && p.provenance === 'OBSERVED_MODEL' &&
    observation.isObserved(p) && unit(p.x) && unit(p.y) &&
    unit(p.confidence) && p.confidence === p.detectorConfidence &&
    unit(p.trackingConfidence) && Math.min(p.confidence,p.trackingConfidence) >= .75;
}
function buildUniversalTargets(recording) {
  const durationMs = recording?.meta?.requestedDurationMs;
  const frames = recording?.frames;
  const media = recording?.contract?.media;
  const {width,height} = recording?.contract || {};
  if(recording?.schemaVersion !== 1 || !Number.isSafeInteger(durationMs) ||
    durationMs < 5000 || durationMs > 10000 || !Array.isArray(frames) ||
    frames.length < 3 || frames.length > 1000 ||
    !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0 ||
    media?.timebase !== 'decoded_media_ms' || media.attemptKind !== undefined ||
    !Number.isSafeInteger(media.startMs) || media.startMs < 0 ||
    !Number.isSafeInteger(media.endMs) || media.endMs-media.startMs !== durationMs ||
    !Number.isSafeInteger(media.durationMs) || media.endMs > media.durationMs)
    throw new TypeError('invalid_universal_recording');
  const aspect = width/height;
  if(aspect < .01 || aspect > 100) throw new TypeError('invalid_universal_geometry');
  let previous = -1;
  const targets = frames.map(frame => {
    if(!Number.isSafeInteger(frame?.t) || frame.t <= previous || frame.t >= durationMs ||
      frame.sourceTimestamp !== media.startMs+frame.t ||
      frame.imageGeometry?.width !== width || frame.imageGeometry?.height !== height ||
      frame.imageGeometry?.coordinateSpace !== 'mirrored-image-normalized')
      throw new TypeError('invalid_universal_frame');
    const interruptedBefore = previous >= 0 && frame.t-previous > 250;
    previous = frame.t;
    const joints = {};
    for(const side of sides) for(const name of names) {
      const key = side+'_'+name, p = frame.joints?.[key];
      joints[key] = observed(p) ? {x:p.x*aspect,y:1-p.y,z:null,
        confidence:p.confidence,trackingConfidence:p.trackingConfidence} : null;
    }
    const segments = {};
    for(const side of sides) for(const [name,a,b] of [
      ['upperArm','shoulder','elbow'],['forearm','elbow','wrist'],
      ['torso','hip','shoulder'],['thigh','hip','knee'],['lowerLeg','knee','ankle']]) {
      const from = joints[side+'_'+a], to = joints[side+'_'+b];
      const dx = from && to ? to.x-from.x : 0, dy = from && to ? to.y-from.y : 0;
      const length = Math.hypot(dx,dy);
      segments[side+'_'+name] = length > 1e-6 ? {x:dx/length,y:dy/length,z:null} : null;
    }
    return {elapsedMs:frame.t,sourceTimestamp:frame.sourceTimestamp,joints,segments,interruptedBefore,
      missingLandmarks:Object.keys(joints).filter(key=>joints[key]===null)};
  });
  if(targets.filter(f=>Object.values(f.segments).some(Boolean)).length < 3)
    throw new TypeError('insufficient_universal_tracking');
  return {schemaVersion:1,mode:'experimental_universal_2d_targets',durationMs,
    recordingId:recording.recordingId,frames:targets,sourceSampleCount:frames.length,
    coordinateSystem:{x:'mirrored_image_right',y:'image_up',depth:'unobserved',units:'image_height'},
    trackingDiagnostics:{framesWithMissingLandmarks:targets.filter(f=>f.missingLandmarks.length>0).length,
      timestampGapCount:targets.filter(f=>f.interruptedBefore).length,
      observedSegmentFrames:Object.fromEntries(Object.keys(targets[0].segments).map(key=>[key,targets.filter(f=>f.segments[key]!==null).length]))},
    officialScoring:false,animationEligible:false};
}
module.exports = Object.freeze({buildUniversalTargets});
