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
// Production-shaped import boundary; synthetic engineering fixtures use the lower-level builder.
function verifyFrontSource(recording) {
  const c=recording?.contract, m=recording?.meta;
  if(m?.captureView!=='front')throw new TypeError('invalid_universal_front_source: camera angle must be Front; reprocess the video with Front selected');
  const blaze=m?.source==='blazepose_prerecorded_video';
  const version=v=>typeof v==='string'&&/^\d+\.\d+\.\d+$/.test(v);
  if(!version(c?.engine?.version)||!version(c?.model?.version))throw new TypeError('invalid_universal_front_source: tracking engine or model version missing or unsupported');
  if(!c||!m||m.schemaVersion!==1||m.captureView!=='front'||
    recording.source!==(blaze?'PocketPT BlazePose / prerecorded-video':'PocketPT MoveNet / prerecorded-video')||
    (!blaze&&m.source!=='movenet_prerecorded_video')||
    recording.rawVideoStored!==false||recording.threeDimensionalBoneRotations!==false||
    recording.stopReason!=='duration_complete'||typeof recording.recordingId!=='string'||
    !/^mvr-[a-z0-9-]{1,120}$/.test(recording.recordingId)||
    c.schema?.id!==observation.SCHEMA_ID||c.schema?.version!==observation.SCHEMA_VERSION||
    c.ruleset?.id!==observation.RULESET_VERSION||c.ruleset?.version!==1||
    c.engine?.id!=='tensorflow-js'||!version(c.engine.version)||!version(c.model?.version)||
    !(blaze?c.model.detector==='BlazePose'&&c.model.id==='BlazePose.Full':
      c.model.detector==='MoveNet'&&['MoveNet.SinglePose.Lightning','MoveNet.SinglePose.Thunder'].includes(c.model.id))||
    c.coordinates?.space!=='image-normalized'||c.coordinates.origin!=='top-left'||
    c.coordinates.xAxis!=='image-right'||c.coordinates.yAxis!=='image-down'||c.coordinates.depth!=='unsupported'||
    c.camera?.facingMode!=='unknown'||c.camera.previewMirrored!==false||c.camera.flipHorizontal!==true||
    ![34,100].includes(c.media?.requestedSampleIntervalMs))
    throw new TypeError('invalid_universal_front_source: recording provenance or camera contract mismatch; export the original JSON for diagnosis');
}
function buildUniversalTargets(recording,{strictFrontSource=false}={}) {
  if(strictFrontSource)verifyFrontSource(recording);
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
  let previous = -1, priorRejected=false;
  const targets = frames.map(frame => {
    if(!Number.isSafeInteger(frame?.t) || frame.t <= previous || frame.t >= durationMs ||
      frame.sourceTimestamp !== media.startMs+frame.t ||
      frame.imageGeometry?.width !== width || frame.imageGeometry?.height !== height ||
      frame.imageGeometry?.coordinateSpace !== 'mirrored-image-normalized')
      throw new TypeError('invalid_universal_frame');
    const quality=frame.quality;
    const frameAccepted=!strictFrontSource||(observation.isObserved(frame)&&observation.isObserved(quality)&&
      quality?.usable===true&&quality.bodyDetected===true&&unit(quality.overallConfidence)&&quality.overallConfidence>=.35&&
      typeof frame.interruptedBefore==='boolean'&&frame.intervalMinimum&&typeof frame.intervalMinimum==='object'&&!Array.isArray(frame.intervalMinimum));
    const interruptedBefore = frame.interruptedBefore===true || priorRejected || (previous >= 0 && frame.t-previous > 250);
    priorRejected=!frameAccepted;
    previous = frame.t;
    const joints = {};
    for(const side of sides) for(const name of names) {
      const key = side+'_'+name, p = frame.joints?.[key];
      joints[key] = frameAccepted && observed(p) ? {x:p.x*aspect,y:1-p.y,z:null,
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
      frameAccepted,missingLandmarks:Object.keys(joints).filter(key=>joints[key]===null)};
  });
  if(targets.filter(f=>Object.values(f.segments).some(Boolean)).length < 3)
    throw new TypeError('insufficient_universal_tracking');
  return {schemaVersion:1,mode:'experimental_universal_2d_targets',durationMs,
    recordingId:recording.recordingId,frames:targets,sourceSampleCount:frames.length,
    coordinateSystem:{x:'mirrored_image_right',y:'image_up',depth:'unobserved',units:'image_height'},
    trackingDiagnostics:{rejectedCaptureFrames:targets.filter(f=>!f.frameAccepted).length,framesWithMissingLandmarks:targets.filter(f=>f.missingLandmarks.length>0).length,
      timestampGapCount:targets.filter(f=>f.interruptedBefore).length,
      observedSegmentFrames:Object.fromEntries(Object.keys(targets[0].segments).map(key=>[key,targets.filter(f=>f.segments[key]!==null).length]))},
    officialScoring:false,animationEligible:false};
}
function buildFrontImportTargets(recording){return buildUniversalTargets(recording,{strictFrontSource:true});}
module.exports = Object.freeze({buildUniversalTargets,buildFrontImportTargets});
