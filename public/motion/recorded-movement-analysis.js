(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../generic-exercise-sequence-engine'),require('../exercise-sequence-definitions'),require('./pose-observation-v2'));
  else if(root.GenericExerciseSequenceEngine&&root.ExerciseSequenceDefinitions&&root.PocketPTPoseObservationV2)root.PocketPTRecordedMovementAnalysis=factory(root.GenericExerciseSequenceEngine,root.ExerciseSequenceDefinitions,root.PocketPTPoseObservationV2);
})(typeof window!=='undefined'?window:globalThis,function(engineApi,definitions,observation){
'use strict';
const {ExerciseSequenceEngine}=engineApi;
const {pushUp,squatFixture}=definitions;
const sideViewSquat={
  ...squatFixture,exerciseId:'bodyweight_squat',sequenceId:'recorded_side_view_squat_v1',
  confidence:pushUp.confidence,challenge:{...squatFixture.challenge,camera:pushUp.challenge.camera},requiredLandmarks:['shoulder','hip','knee','ankle']
};
const capturedJoints=['shoulder','elbow','wrist','hip','knee','ankle'];
function observedJoint(p,minimum){
  return p?.authoritative===true&&p.provenance==='OBSERVED_MODEL'&&observation.isObserved(p)&&
    unit(p.x)&&unit(p.y)&&unit(p.confidence)&&p.confidence===p.detectorConfidence&&
    unit(p.trackingConfidence)&&Math.min(p.confidence,p.trackingConfidence)>=minimum?
    {x:p.x,y:p.y,confidence:p.confidence,trackingConfidence:p.trackingConfidence}:null;
}
const unit = value => Number.isFinite(value) && value >= 0 && value <= 1;
const ATTEMPT_MS=60000;
function isFullAttempt(recording){
  const media=recording?.contract?.media,meta=recording?.meta;
  return media?.attemptKind==='push_up_60_seconds'&&media.timebase==='decoded_media_ms'&&
    media.requestedSampleIntervalMs===100&&media.endMs-media.startMs===ATTEMPT_MS&&
    meta?.requestedDurationMs===ATTEMPT_MS&&meta.captureView==='side'&&
    ['movenet_prerecorded_video','blazepose_prerecorded_video'].includes(meta.source);
}
const version = value => typeof value === 'string' && /^\d+\.\d+\.\d+$/.test(value);

function verifySource(recording, geometry) {
  const {engine,model,schema,ruleset,camera,coordinates,width,height} = recording.contract || {};
  if (!geometry || width !== geometry.width || height !== geometry.height ||
      coordinates?.space !== 'image-normalized' || coordinates.origin !== 'top-left' ||
      coordinates.xAxis !== 'image-right' || coordinates.yAxis !== 'image-down' || coordinates.depth !== 'unsupported')
    return 'image_geometry_unverified';
  const moveNetVideo = recording.source === 'PocketPT MoveNet / prerecorded-video' && recording.meta?.source === 'movenet_prerecorded_video';
  const blazeVideo = recording.source === 'PocketPT BlazePose / prerecorded-video' && recording.meta?.source === 'blazepose_prerecorded_video';
  const videoSource = moveNetVideo || blazeVideo;
  const liveSource = recording.source === 'PocketPT MoveNet / pose-runtime:frame' &&
    recording.meta?.source === 'movenet_pose_runtime';
  if ((!videoSource && !liveSource) || recording.meta.schemaVersion !== 1 ||
      recording.rawVideoStored !== false || recording.threeDimensionalBoneRotations !== false ||
      !['duration_complete','manual'].includes(recording.stopReason) ||
      typeof recording.recordingId !== 'string' || !/^mvr-[a-z0-9-]{1,120}$/.test(recording.recordingId))
    return 'invalid_recording_source';
  if (schema?.id !== observation.SCHEMA_ID || schema.version !== observation.SCHEMA_VERSION ||
      ruleset?.id !== observation.RULESET_VERSION || ruleset.version !== 1 ||
      engine?.id !== 'tensorflow-js' || !version(engine.version) || !(blazeVideo ? model?.id === 'BlazePose.Full' && model.detector === 'BlazePose' : model?.detector === 'MoveNet' && (model.id === 'MoveNet.SinglePose.Lightning' || (moveNetVideo && model.id === 'MoveNet.SinglePose.Thunder'))) || !version(model.version)) return 'invalid_observation_contract';
  if (recording.meta.captureView !== pushUp.challenge.camera.requiredView ||
      !['user','environment','unknown'].includes(camera?.facingMode) || camera.flipHorizontal !== true ||
      typeof camera.previewMirrored !== 'boolean') return 'camera_unverified';
  if (videoSource) {
    const media = recording.contract.media;
    const duration = recording.meta.requestedDurationMs;
    if (!media || media.timebase !== 'decoded_media_ms' ||
        ![media.startMs,media.endMs,media.durationMs,duration].every(Number.isSafeInteger) ||
        media.startMs < 0 ||
        (media.attemptKind!==undefined?!isFullAttempt(recording)||media.endMs>media.durationMs+1000:
          media.endMs>media.durationMs||duration<3000||duration>(media.requestedSampleIntervalMs===100?ATTEMPT_MS:15000)) ||
        media.endMs-media.startMs !== duration || camera.facingMode !== 'unknown' ||
        camera.previewMirrored !== false) return 'invalid_video_window';
    let previous = -1;
    for (const {t,sourceTimestamp} of recording.frames) {
      if (!Number.isSafeInteger(sourceTimestamp) || sourceTimestamp < media.startMs ||
          sourceTimestamp >= media.endMs || sourceTimestamp >= media.durationMs || sourceTimestamp-media.startMs !== t ||
          sourceTimestamp <= previous) return 'invalid_video_timestamp';
      previous = sourceTimestamp;
    }
    return null;
  }
  if (recording.contract.media !== undefined) return 'invalid_recording_source';
  const start = Date.parse(recording.startedAt), end = Date.parse(recording.endedAt);
  const duration = recording.meta.requestedDurationMs;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || !Number.isSafeInteger(duration) ||
      duration < 1000 || duration > 15000 || recording.frames.at(-1).t > Math.min(duration,end-start))
    return 'invalid_capture_window';
  let previous = null;
  for (const {t,sourceTimestamp} of recording.frames) {
    if (!Number.isSafeInteger(sourceTimestamp) || sourceTimestamp < start || sourceTimestamp > start+t ||
        start+t-sourceTimestamp > 500 || (previous !== null && sourceTimestamp <= previous)) return 'invalid_source_timestamp';
    previous = sourceTimestamp;
  }
  return null;
}

function analyzeAtThreshold(recording, { side, imageAspectRatio, lockedSideOnly=false } = {}, minimum = pushUp.confidence.minimumLandmark, exercise=pushUp) {
  const definition = minimum === exercise.confidence.minimumLandmark ? exercise : {...exercise,confidence:{...exercise.confidence,minimumLandmark:minimum}};
  if (recording?.schemaVersion !== 1 || !Array.isArray(recording.frames) || !recording.frames.length) throw new TypeError('invalid_recording');
  if (side !== undefined && !['left','right'].includes(side)) throw new TypeError('invalid_side');
  if (imageAspectRatio !== undefined && (!Number.isFinite(imageAspectRatio) || imageAspectRatio <= 0 || imageAspectRatio > 100 || imageAspectRatio < .01)) throw new TypeError('invalid_aspect_ratio');
  const frames = recording.frames;
  const metadata = frames.map(f => f?.imageGeometry ?? null);
  const known = metadata.filter(m => m !== null);
  if (known.some(m => m.coordinateSpace !== 'mirrored-image-normalized' || !Number.isSafeInteger(m.width) || !Number.isSafeInteger(m.height) || m.width <= 0 || m.height <= 0)) throw new TypeError('invalid_image_geometry');
  const first = known[0];
  if (first && (known.length !== frames.length || known.some(m => m.width !== first.width || m.height !== first.height))) throw new TypeError('inconsistent_image_geometry');
  const recordedAspect = first ? first.width / first.height : undefined;
  if (recordedAspect !== undefined && (recordedAspect < .01 || recordedAspect > 100)) throw new TypeError('invalid_aspect_ratio');
  if (recordedAspect !== undefined && imageAspectRatio !== undefined && Math.abs(recordedAspect-imageAspectRatio)>1e-8) throw new TypeError('conflicting_aspect_ratio');
  const aspect = recordedAspect ?? imageAspectRatio ?? 1;
  let previous = -1;
  for (const frame of frames) {
    if (!Number.isSafeInteger(frame?.t) || frame.t < 0 || frame.t <= previous) throw new TypeError('invalid_timestamp');
    previous = frame.t;
  }
  const sourceFailure = verifySource(recording, first);
  const names = exercise.requiredLandmarks;
  const frameReason = frame => {
    const quality = frame.quality;
    if (sourceFailure) return 'source_rejected';
    if (!observation.isObserved(frame) || !observation.isObserved(quality)) return 'frame_not_observed';
    if (quality.usable !== true || quality.bodyDetected !== true || !unit(quality.overallConfidence) || quality.overallConfidence < .35) return 'capture_quality';
    if (typeof frame.interruptedBefore !== 'boolean' || !frame.intervalMinimum || typeof frame.intervalMinimum !== 'object' || Array.isArray(frame.intervalMinimum)) return 'continuity_metadata';
    return null;
  };
  const jointReason = p => {
    if (!p) return 'missing';
    if (p.authoritative !== true || p.provenance !== 'OBSERVED_MODEL' || !observation.isObserved(p)) return 'not_authoritative';
    if (!unit(p.x) || !unit(p.y)) return 'invalid_coordinates';
    if (!unit(p.confidence) || p.confidence !== p.detectorConfidence || !unit(p.trackingConfidence)) return 'invalid_confidence';
    if (p.confidence < minimum || p.trackingConfidence < minimum) return 'low_confidence';
    return null;
  };
  const segmentsForGeometry=exercise===sideViewSquat?
    [['shoulder','hip'],['hip','knee'],['knee','ankle']]:
    [['shoulder','elbow'],['elbow','wrist'],['shoulder','hip'],['hip','ankle']];
  const geometryReason = (frame,side) => {
    const joint = n => frame.joints[side+'_'+n];
    if (Math.hypot(joint('shoulder').x-joint('ankle').x, joint('shoulder').y-joint('ankle').y) < .1) return 'body_span';
    return segmentsForGeometry.every(([a,b]) => {
      const u=joint(a),v=joint(b);
      const distance=Math.hypot((u.x-v.x)*aspect,u.y-v.y);
      return Number.isFinite(distance) && distance > 1e-8;
    }) ? null : 'degenerate_geometry';
  };
  const frameReasons = frames.map(frameReason);
  const qualifiedFrameCount = frameReasons.filter(reason=>reason===null).length;
  const bySide = {};
  const verdicts = {};
  const increment = (object,key) => { object[key]=(object[key]||0)+1; };
  for (const s of (lockedSideOnly && side ? [side] : ['left','right'])) {
    const joints=Object.fromEntries(names.map(name=>[name,{passed:0,rejected:0,reasons:{}}]));
    const firstFailureCounts={}, usableFlags=[];
    for (let i=0;i<frames.length;i++) {
      const frame=frames[i];
      let reason=frameReasons[i];
      if (!reason) {
        let jointFailed=false;
        for (const name of names) {
          const stats=joints[name], failure=jointReason(frame.joints?.[s+'_'+name]);
          if(failure){stats.rejected++;increment(stats.reasons,failure);jointFailed=true;}
          else stats.passed++;
        }
        reason=jointFailed?'required_landmark':geometryReason(frame,s);
      }
      usableFlags.push(reason===null);
      if(reason)increment(firstFailureCounts,reason);
    }
    verdicts[s]=usableFlags;
    bySide[s]={usableFrameCount:usableFlags.filter(Boolean).length,firstFailureCounts,joints};
  }
  const counts=Object.fromEntries(Object.entries(bySide).map(([s,v])=>[s,v.usableFrameCount]));
  const evidenceQualification={minimumLandmarkConfidence:minimum,captureUsableFrameCount:frames.filter(f=>f.quality?.usable===true).length,qualifiedFrameCount,bySide};
  const selectedSide = side || (counts.left >= counts.right ? 'left' : 'right');
  // Conservative offline policy: never join evidence across an unusable frame or long gap.
  const maxGapMs = 500; // provisional; calibrate against real recordings before release
  let engine = new ExerciseSequenceEngine(definition);
  const segments = [];
  const observationQuality = [];
  let lastUsable = null, lastSource = null, maxObservedGapMs = 0;
  const closeSegment = () => {
    if (lastUsable !== null) segments.push(engine.diagnostics());
    engine = new ExerciseSequenceEngine(definition);
    lastUsable = null;
  };
  for (let i=0;i<frames.length;i++) {
    const frame=frames[i];
    const valid=verdicts[selectedSide][i];
    const quality = {
      timestampMs:frame.t, usable:valid,
      confidence:unit(frame.quality?.overallConfidence) ? frame.quality.overallConfidence : null,
      interrupted:!valid
    };
    observationQuality.push(quality);
    if (!valid) { if (lastUsable !== null) closeSegment(); continue; }
    const gap = lastSource === null ? 0 : Math.max(frame.t-lastSource.t,frame.sourceTimestamp-lastSource.sourceTimestamp);
    maxObservedGapMs = Math.max(maxObservedGapMs,gap);
    const missed = names.some(name => {
      const confidence = frame.intervalMinimum[selectedSide+'_'+name];
      return confidence !== undefined && (!unit(confidence) || confidence < minimum);
    });
    quality.interrupted = gap > maxGapMs || frame.interruptedBefore || missed;
    if (lastUsable !== null && quality.interrupted) closeSegment();
    lastSource = frame;
    engine.observe({ timestamp:frame.t, analysisUsable:true, landmarks:Object.fromEntries(names.map(n => [n, {...frame.joints[selectedSide+'_'+n], x:frame.joints[selectedSide+'_'+n].x*aspect}])) });
    lastUsable = frame.t;
  }
  if (lastUsable !== null) closeSegment();
  const diagnostics = segments.reduce((best, current) => current.completedSequenceRepetitions > best.completedSequenceRepetitions ? current : best, segments[0] || engine.diagnostics());
  // Report the strongest contiguous segment, not a stitched repetition count.
  return {sourceFailure,maxObservedGapMs,observationQuality,evidenceQualification,exerciseId:exercise.exerciseId, selectedSide, frameCount:frames.length, usableFrameCount:counts[selectedSide], durationMs:frames.at(-1).t-frames[0].t, geometry: { width:first?.width ?? null, height:first?.height ?? null, coordinateSpace:'normalized_2d', imageAspectRatio:recordedAspect ?? imageAspectRatio ?? null, aspectCorrection:recordedAspect !== undefined ? 'recorded_dimensions' : imageAspectRatio === undefined ? 'unknown_unverified' : 'caller_supplied', animationEligible:false }, maxGapMs, segmentCount:segments.length, segments, status:diagnostics.completedSequenceRepetitions > 0 ? 'sequence_matched' : 'insufficient_sequence_evidence', diagnostics };
}
function analyzeRecording(recording, options) { return analyzeAtThreshold(recording, options); }
function calibrateRecording(recording) {
  const thresholds=[.35,.45,.55,.65,.75];
  return thresholds.map(minimum=>{
    const sides={};
    for(const side of ['left','right']){
      const result=analyzeAtThreshold(recording,{side},minimum);
      const measurements={};
      for(const id of ['elbow_angle','body_alignment']){
        const values=result.segments.flatMap(segment=>segment.decisionEvidence).flatMap(e=>e.measurements.filter(m=>m.measurement===id&&Number.isFinite(m.value)).map(m=>m.value));
        measurements[id]={min:values.length?Math.min(...values):null,max:values.length?Math.max(...values):null,samples:values.length};
      }
      let longestRun=0,run=0,longestDurationMs=0,start=null;
      for(const frame of result.observationQuality){
        if(!frame.usable){run=0;start=null;continue;}
        if(frame.interrupted||start===null){run=0;start=frame.timestampMs;}
        run++;longestRun=Math.max(longestRun,run);longestDurationMs=Math.max(longestDurationMs,frame.timestampMs-start);
      }
      sides[side]={acceptedFrames:result.usableFrameCount,segments:result.segmentCount,longestRun,longestDurationMs,
        candidateSequences:result.diagnostics.completedSequenceRepetitions,measurementScope:'all_accepted_segments',measurements,sourceFailure:result.sourceFailure};
    }
    return {minimumLandmarkConfidence:minimum,sides};
  });
}
// Experimental phase stamps are separate from the shared sequence template.
// Consume already qualified zones. The final stamp also opens the next cycle.
// A brief qualified position can be confirmed by a change in direction
// across adjacent observed frames. The middle sample must meet the same
// position window as the two-frame rule.
function observedTurn(before,sample,after,policy){
  if(!before||!after||before.zone==='rejected'||after.zone==='rejected'||
    (sample.zone!=='top'&&sample.zone!=='bottom'))return false;
  const {maximumNeighborGapMs,minimumNeighborAngleChangeDegrees}=policy;
  if(sample.timestampMs-before.timestampMs>maximumNeighborGapMs||
    after.timestampMs-sample.timestampMs>maximumNeighborGapMs)return false;
  const sign=sample.zone==='top'?1:-1;
  return [before,after].every(neighbor=>
    sign*(sample.elbowAngleDegrees-neighbor.elbowAngleDegrees)>=minimumNeighborAngleChangeDegrees);
}
function positionSequence(first,middle,policy,stamps,repetitions,incomplete,openingBottom){
  let path=openingBottom?[openingBottom]:[],run=0,startMs,previous=null,shared=false;
  let descended=false,freshTopFrames=0;
  const state=()=>path.length===2?'await_return_'+first:'await_'+(path.length?middle:first);
  function interrupt(reason,details){
    if(path.length&&!shared)incomplete.push({reason,state:state(),positions:path,...details});
    path=[];run=0;shared=false;previous=null;
    descended=false;freshTopFrames=0;
  }
  function observe(sample,turnConfirmed){
    const {segmentIndex,timestampMs,zone,...measurements}=sample;
    if(previous!==null&&timestampMs-previous>policy.maximumGapMs)interrupt('tracking_gap');
    if(zone==='rejected')return interrupt('invalid_alignment_or_measurement');
    previous=timestampMs;
    // Once a confirmed top is followed by a meaningful descent, another
    // sustained top without a confirmed bottom breaks the pending attempt.
    if(path.length===2&&policy.returnReversalBelowDegrees!==undefined){
      if(measurements.elbowAngleDegrees<=policy.returnReversalBelowDegrees)descended=true;
      freshTopFrames=descended&&zone===middle?freshTopFrames+1:0;
      if(freshTopFrames>=policy.minimumConsecutiveFrames||(descended&&zone===middle&&turnConfirmed)){
        interrupt('fresh_ascent_before_return_bottom',{reviewTimestampMs:timestampMs});
        return;
      }
    }
    const expected=path.length===1?middle:first;
    if(zone!==expected){run=0;return;}
    if(!run)startMs=timestampMs;
    const persistent=++run>=policy.minimumConsecutiveFrames;
    if(!persistent&&!turnConfirmed)return;
    run=0;
    const stamp={segmentIndex,position:expected,startMs,timestampMs,...measurements,
      ...(!persistent?{confirmation:'observed_turn'}:{})};
    stamps.push(stamp);
    path.push(stamp);
    shared=false;
    if(path.length===3){
      const start=path[0].startMs;
      repetitions.push({segmentIndex,startMs:start,[middle+'Ms']:path[1].timestampMs,
        endMs:timestampMs,durationMs:timestampMs-start,positions:path});
      path=[stamp];shared=true;descended=false;freshTopFrames=0;
    }
  }
  return {state,interrupt,observe};
}
// Shared fixed candidate policy for prerecorded and incremental observations.
function fixedPositionPolicy(maximumGapMs=500){
  return {topDegrees:163,bottomDegrees:65,toleranceDegrees:10,minimumConfidence:.75,
    minimumConsecutiveFrames:2,maximumAlignmentDeviationDegrees:20,maximumGapMs};
}
function positionZone(angle,alignment,policy,topMinimumOnly){
  const valid=Number.isFinite(angle)&&Number.isFinite(alignment)&&alignment<=policy.maximumAlignmentDeviationDegrees;
  const inWindow=target=>Math.abs(angle-target)<=policy.toleranceDegrees;
  const qualifiesTop=topMinimumOnly?angle>=policy.topDegrees-policy.toleranceDegrees&&angle<=180:inWindow(policy.topDegrees);
  return !valid?'rejected':qualifiesTop?'top':inWindow(policy.bottomDegrees)?'bottom':'transition';
}
// Input is already qualified measurement evidence, not raw detector output.
function createLiveCandidateCounter({side}={}){
  if(!['left','right'].includes(side))throw TypeError('invalid_side');
  const policy=fixedPositionPolicy();
  policy.topMinimumDegrees=policy.topDegrees-policy.toleranceDegrees;
  policy.returnReversalBelowDegrees=(policy.topMinimumDegrees+policy.bottomDegrees+policy.toleranceDegrees)/2;
  const stamps=[],repetitions=[],incomplete=[];
  const sequence=positionSequence('bottom','top',policy,stamps,repetitions,incomplete,null);
  let last=-1,segmentIndex=1,closed=false,usable=0;
  const snapshot=()=>Object.freeze({side,candidateCount:repetitions.length,usableSamples:usable,
    state:sequence.state(),officialScoring:false,events:repetitions.map(r=>Object.freeze({bottomMs:r.positions[0].timestampMs,topMs:r.positions[1].timestampMs,endMs:r.endMs}))});
  function observe(sample){
    if(closed)throw Error('live_counter_closed');
    const t=sample?.timestampMs;
    if(!Number.isSafeInteger(t)||t<0||t>60000||t<=last)throw Error('invalid_live_timestamp');
    if(sample.side!==side)throw Error('live_side_mismatch');
    if(last>=0&&t-last>policy.maximumGapMs){sequence.interrupt('tracking_gap');segmentIndex++;}
    last=t;
    const angle=sample.elbowAngleDegrees,alignment=sample.alignmentDeviationDegrees;
    const valid=sample.qualified===true&&Number.isFinite(angle)&&angle>=0&&angle<=180&&Number.isFinite(alignment)&&alignment>=0;
    const zone=valid?positionZone(angle,alignment,policy,true):'rejected';
    if(zone==='rejected'){sequence.interrupt('invalid_alignment_or_measurement');segmentIndex++;}
    else {usable++;sequence.observe({segmentIndex,timestampMs:t,zone,elbowAngleDegrees:angle,alignmentDeviationDegrees:alignment},false);}
    return snapshot();
  }
  function finish(){if(!closed){sequence.interrupt('end_of_recording');closed=true;}return snapshot();}
  return Object.freeze({observe,finish,snapshot});
}
function stampRecording(recording,{side,referenceTimestamps,protocol='top-first',diagnostics=false,topMinimumOnly=false,verifiedOpeningBottom=false,allowObservedTurns=false}={}){
  if(!['top-first','bottom-first'].includes(protocol))throw new TypeError('invalid_protocol');
  const order=protocol==='bottom-first'?['bottom','top']:['top','bottom'];
  const result=analyzeAtThreshold(recording,{side,lockedSideOnly:true});
  if(result.sourceFailure)throw new TypeError(result.sourceFailure);
  const policy=fixedPositionPolicy(result.maxGapMs);
  let references=null;
  if(referenceTimestamps!==undefined){
    if(!['movenet_prerecorded_video','blazepose_prerecorded_video'].includes(recording.meta?.source))throw new TypeError('prerecorded_reference_required');
    if(!Number.isSafeInteger(referenceTimestamps?.topMs)||!Number.isSafeInteger(referenceTimestamps?.bottomMs)||referenceTimestamps.topMs===referenceTimestamps.bottomMs)
      throw new TypeError('distinct_reference_timestamps_required');
    const locate=timestampMs=>{
      for(let i=0;i<result.segments.length;i++){
        const entry=result.segments[i].decisionEvidence.find(e=>e.timestamp===timestampMs);
        if(!entry)continue;
        const elbowAngleDegrees=entry.measurements.find(m=>m.measurement==='elbow_angle')?.value;
        const alignmentDeviationDegrees=entry.measurements.find(m=>m.measurement==='body_alignment')?.value;
        if(Number.isFinite(elbowAngleDegrees)&&elbowAngleDegrees>=0&&elbowAngleDegrees<=180&&Number.isFinite(alignmentDeviationDegrees)&&alignmentDeviationDegrees<=policy.maximumAlignmentDeviationDegrees)
          return {timestampMs,segmentIndex:i+1,elbowAngleDegrees,alignmentDeviationDegrees};
      }
      throw new TypeError('reference_not_qualified_on_locked_side');
    };
    const top=locate(referenceTimestamps.topMs),bottom=locate(referenceTimestamps.bottomMs);
    if(top.elbowAngleDegrees-bottom.elbowAngleDegrees<30)throw new TypeError('reference_angle_separation_below_30_degrees');
    policy.topDegrees=top.elbowAngleDegrees;policy.bottomDegrees=bottom.elbowAngleDegrees;
    references={source:'owner_selected_prerecorded_samples',selectedSide:result.selectedSide,top,bottom,minimumSeparationDegrees:30};
  }
  const stamps=[],repetitions=[],samples=[],segmentSummaries=[];
  const topMinimumDegrees=policy.topDegrees-policy.toleranceDegrees;
  if(topMinimumOnly){
    policy.topMinimumDegrees=topMinimumDegrees;
    if(protocol==='bottom-first'){
      // The midpoint between accepted top and bottom boundaries separates
      // a clear descent from ordinary movement around the top threshold.
      const bottomMaximumDegrees=policy.bottomDegrees+policy.toleranceDegrees;
      policy.returnReversalBelowDegrees=(topMinimumDegrees+bottomMaximumDegrees)/2;
    }
  }
  if(allowObservedTurns&&protocol==='bottom-first'){
    policy.turnConfirmation={maximumNeighborGapMs:150,minimumNeighborAngleChangeDegrees:3};
  }
  const openingTopDeadlineMs=1500;
  let openingBottom=null;
  const incomplete=[];
  let segmentIndex=0;
  for(const segment of result.segments){
    segmentIndex++;
    const segmentSamples=[];
    const before=stamps.length;
    const summary={segmentIndex,sampleCount:0,alignmentRejected:0};
    for(const entry of segment.decisionEvidence){
      const angle=entry.measurements.find(m=>m.measurement==='elbow_angle')?.value;
      const alignment=entry.measurements.find(m=>m.measurement==='body_alignment')?.value;
      const timestampMs=entry.timestamp;
      const valid=Number.isFinite(angle)&&Number.isFinite(alignment)&&alignment<=policy.maximumAlignmentDeviationDegrees;
      const zone=positionZone(angle,alignment,policy,topMinimumOnly);
      segmentSamples.push({segmentIndex,timestampMs,elbowAngleDegrees:angle??null,alignmentDeviationDegrees:alignment??null,zone});
      summary.sampleCount++;
      if(!valid)summary.alignmentRejected++;
    }
    // A reviewer can supply the starting bottom only when the clip opens
    // with a tracked top. A normal observed bottom remains the default.
    const initialFrames=segmentSamples.slice(0,policy.minimumConsecutiveFrames);
    if(verifiedOpeningBottom&&protocol==='bottom-first'&&segmentIndex===1&&
      initialFrames.length===policy.minimumConsecutiveFrames&&
      initialFrames.every(frame=>frame.zone==='top')&&
      initialFrames.at(-1).timestampMs<=openingTopDeadlineMs&&
      initialFrames.at(-1).timestampMs-initialFrames[0].timestampMs<=policy.maximumGapMs){
      const sourceStartMs=recording.contract.media.startMs;
      openingBottom={segmentIndex,position:'bottom',startMs:0,timestampMs:0,sourceStartMs,
        sourceTimestampMs:sourceStartMs,evidenceSource:'owner_confirmed_opening_bottom'};
    }
    const sequence=positionSequence(...order,policy,stamps,repetitions,incomplete,segmentIndex===1?openingBottom:null);
    for(let index=0;index<segmentSamples.length;index++){
      const sample=segmentSamples[index];
      const turnConfirmed=!!policy.turnConfirmation&&observedTurn(segmentSamples[index-1],sample,segmentSamples[index+1],policy.turnConfirmation);
      samples.push(sample);
      sequence.observe(sample,turnConfirmed);
    }
    summary.lastState=sequence.state();
    summary.stampCount=stamps.length-before;
    segmentSummaries.push(summary);
    sequence.interrupt(segmentIndex<result.segmentCount||!result.observationQuality.at(-1)?.usable?'tracking_interruption':'end_of_recording');
  }
  // Inspect all qualified position-window runs independently of the counting state.
  // This can reveal a bottom-first clip without awarding a partial repetition.
  const windowRuns=[];
  let active=null,previous=null;
  for(const sample of samples){
    const isPosition=sample.zone==='top'||sample.zone==='bottom';
    const continuous=previous&&sample.segmentIndex===previous.segmentIndex&&sample.timestampMs-previous.timestampMs<=policy.maximumGapMs;
    if(!isPosition||!continuous||active?.position!==sample.zone)active=null;
    if(isPosition){
      if(!active){
        active={segmentIndex:sample.segmentIndex,position:sample.zone,startMs:sample.timestampMs,endMs:sample.timestampMs,frames:0};
        windowRuns.push(active);
      }
      active.endMs=sample.timestampMs;active.frames++;
    }
    previous=sample;
  }
  for(const run of windowRuns)run.persistenceMet=run.frames>=policy.minimumConsecutiveFrames;
  const extrema={minimum:null,maximum:null};
  for(const sample of samples){
    if(!Number.isFinite(sample.elbowAngleDegrees))continue;
    if(extrema.minimum===null||sample.elbowAngleDegrees<extrema.minimum.elbowAngleDegrees)extrema.minimum=sample;
    if(extrema.maximum===null||sample.elbowAngleDegrees>extrema.maximum.elbowAngleDegrees)extrema.maximum=sample;
  }
  const positionDiagnostics={
    extrema,windowRuns,
    windows:Object.fromEntries(['top','bottom'].map(position=>{
      const runs=windowRuns.filter(run=>run.position===position);
      return [position,{matchingFrames:runs.reduce((n,run)=>n+run.frames,0),longestRun:Math.max(0,...runs.map(run=>run.frames)),persistentRuns:runs.filter(run=>run.persistenceMet).length}];
    })),
    firstPersistentPosition:windowRuns.find(run=>run.persistenceMet)?.position??null
  };
  return {selectedSide:result.selectedSide,sideSelection:side?'manual_lock':'automatic_qualified_frame_count',
    policy,frameCount:result.frameCount,usableFrameCount:result.usableFrameCount,segmentCount:result.segmentCount,
    stamps,repetitions,samples,segmentSummaries,positionDiagnostics,
    ...(verifiedOpeningBottom?{openingReview:{applied:!!openingBottom,topDeadlineMs:openingTopDeadlineMs}}:{}),
    ...(diagnostics?{incomplete,interruptions:result.observationQuality.filter(f=>f.interrupted),evidenceQualification:result.evidenceQualification}:{}),...(references?{references}: {})};
}
// Replay only an independently requalified, complete candidate cycle.
function reconstructCycle(recording,{side,referenceTimestamps,cycleIndex=0}={}){
  const result=stampRecording(recording,{side,referenceTimestamps});
  if(!Number.isSafeInteger(cycleIndex)||cycleIndex<0||cycleIndex>=result.repetitions.length)
    throw new TypeError('complete_candidate_cycle_required');
  const cycle=result.repetitions[cycleIndex],lockedSide=result.selectedSide;
  const samples=result.samples.filter(p=>p.segmentIndex===cycle.segmentIndex&&p.timestampMs>=cycle.startMs&&p.timestampMs<=cycle.endMs);
  const raw=new Map(recording.frames.map(f=>[f.t,f]));
  const frames=samples.map(p=>{
    const frame=raw.get(p.timestampMs);
    if(!frame||p.zone==='rejected')throw new TypeError('cycle_evidence_interrupted');
    const joints=Object.fromEntries(capturedJoints.map(name=>
      [name,observedJoint(frame.joints?.[lockedSide+'_'+name],result.policy.minimumConfidence)]));
    if(capturedJoints.some(n=>n!=='knee'&&!joints[n]))throw new TypeError('cycle_landmark_missing');
    return {timestampMs:p.timestampMs,sourceTimestamp:frame.sourceTimestamp,elapsedMs:p.timestampMs-cycle.startMs,
      elbowAngleDegrees:p.elbowAngleDegrees,alignmentDeviationDegrees:p.alignmentDeviationDegrees,zone:p.zone,joints};
  });
  if(frames.length<3||frames[0].timestampMs!==cycle.startMs||frames.at(-1).timestampMs!==cycle.endMs||
     frames.some((f,i)=>i&&f.elapsedMs-frames[i-1].elapsedMs>result.policy.maximumGapMs))
    throw new TypeError('cycle_evidence_interrupted');
  return {schemaVersion:1,mode:'observed_2d_cycle_replay',recordingId:recording.recordingId,model:recording.contract.model.id,
    selectedSide:lockedSide,cycleIndex,cycle,policy:result.policy,references:result.references??null,
    coordinateSpace:'mirrored-image-normalized',width:recording.contract.width,height:recording.contract.height,
    playbackMode:'observed_sample_hold',durationMs:cycle.durationMs,frameCount:frames.length,frames,
    optionalKneeFrames:frames.filter(f=>f.joints.knee).length,depth:'unsupported',officialScoring:false,animationEligible:false};
}
// The owner explicitly selects a side-view squat. The fixture's knee-angle
// phases qualify a complete cycle for playback, with the same source and
// continuity checks used for push-up evidence.
function reconstructSquat(recording,{side,cycleIndex=0}={}){
  const result=analyzeAtThreshold(recording,{side},sideViewSquat.confidence.minimumLandmark,sideViewSquat);
  if(result.sourceFailure)throw new TypeError(result.sourceFailure);
  const candidates=result.segments.flatMap(segment=>segment.repetitionEvents);
  const rep=Number.isSafeInteger(cycleIndex)&&cycleIndex>=0?candidates[cycleIndex]:null;
  if(!rep)throw new TypeError('complete_side_view_squat_required');
  const startMs=rep.evidence[0].timestamp,endMs=rep.timestamp;
  const bottomMs=rep.evidence.find(e=>e.phaseId==='depth')?.timestamp;
  if(!Number.isSafeInteger(bottomMs))throw new TypeError('squat_depth_evidence_required');
  const sidePrefix=result.selectedSide+'_',aspect=result.geometry.imageAspectRatio;
  const frames=recording.frames.filter(f=>f.t>=startMs&&f.t<=endMs).map(frame=>{
    const joints=Object.fromEntries(capturedJoints.map(name=>[name,
      observedJoint(frame.joints?.[sidePrefix+name],sideViewSquat.confidence.minimumLandmark)]));
    if(sideViewSquat.requiredLandmarks.some(name=>!joints[name]))throw new TypeError('cycle_landmark_missing');
    const {hip,knee,ankle}=joints;
    const ax=(hip.x-knee.x)*aspect,ay=hip.y-knee.y,bx=(ankle.x-knee.x)*aspect,by=ankle.y-knee.y;
    const cosine=(ax*bx+ay*by)/(Math.hypot(ax,ay)*Math.hypot(bx,by));
    const kneeAngleDegrees=Math.acos(Math.max(-1,Math.min(1,cosine)))*180/Math.PI;
    return {timestampMs:frame.t,sourceTimestamp:frame.sourceTimestamp,elapsedMs:frame.t-startMs,joints,kneeAngleDegrees};
  });
  return {exerciseId:sideViewSquat.exerciseId,recordingId:recording.recordingId,model:recording.contract.model.id,
    selectedSide:result.selectedSide,cycleIndex,cycle:{startMs,bottomMs,endMs},width:result.geometry.width,height:result.geometry.height,
    durationMs:endMs-startMs,frameCount:frames.length,frames};
}

// Coordinate conversion only. Rig binding, IK, contact solving and bone rotations
// remain the responsibility of the existing Motion Lab compiler/solver.
function buildFullAttemptTargets(recording,{side,continuous=false}={}){
  const full=isFullAttempt(recording);
  if(!full&&(!continuous||recording?.contract?.media?.attemptKind!==undefined||recording?.contract?.media?.timebase!=='decoded_media_ms'))throw new TypeError('full_side_view_attempt_required');
  const result=analyzeAtThreshold(recording,{side});
  if(result.sourceFailure)throw new TypeError(result.sourceFailure);
  const requiredConfidence=result.evidenceQualification.minimumLandmarkConfidence;
  const prefix=result.selectedSide+'_',aspect=result.geometry.imageAspectRatio;
  const frames=[];
  let interrupted=true;
  for(const [i,frame] of recording.frames.entries()){
    const quality=result.observationQuality[i];
    const joints=Object.fromEntries(capturedJoints.map(name=>[name,observedJoint(frame.joints?.[prefix+name],requiredConfidence)]));
    if(!quality.usable||capturedJoints.some(name=>!joints[name])){
      interrupted=true;continue;
    }
    const {hip,shoulder,knee,ankle,elbow,wrist}=joints;
    const horizontal=Math.abs((shoulder.x-hip.x)*aspect),vertical=Math.abs(shoulder.y-hip.y);
    const span=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
    // The current avatar model supports the prone side-view practice posture.
    // Standing, missing joints and tracking cuts stay on the source clock as gaps.
    if(horizontal<=vertical||span(hip,knee)<1e-6||span(knee,ankle)<1e-6){
      interrupted=true;continue;
    }
    const incomingX=(shoulder.x-elbow.x)*aspect,incomingY=shoulder.y-elbow.y;
    const outgoingX=(wrist.x-elbow.x)*aspect,outgoingY=wrist.y-elbow.y;
    const cosine=(incomingX*outgoingX+incomingY*outgoingY)/(span(shoulder,elbow)*span(wrist,elbow));
    const elbowAngleDegrees=Math.acos(Math.max(-1,Math.min(1,cosine)))*180/Math.PI;
    frames.push({timestampMs:frame.t,sourceTimestamp:frame.sourceTimestamp,elapsedMs:frame.t,joints,elbowAngleDegrees,
      interruptedBefore:interrupted||quality.interrupted});
    interrupted=false;
  }
  if(frames.length<3)throw new TypeError('insufficient_full_attempt_tracking');
  const projected=projectPlanarReplay({
    recordingId:recording.recordingId,model:recording.contract.model.id,selectedSide:result.selectedSide,
    width:result.geometry.width,height:result.geometry.height,durationMs:recording.meta.requestedDurationMs,frames
  },false,true);
  return {...projected,...(full?{attemptKind:'push_up_60_seconds'}:{replayKind:'continuous_prone_v1'}),sourceSampleCount:recording.frames.length,
    sourceStartMs:recording.contract.media.startMs};
}

function buildPlanarTargets(recording,options={}){
  const squat=options.exerciseId===sideViewSquat.exerciseId;
  const replay=squat?reconstructSquat(recording,options):reconstructCycle(recording,options);
  return projectPlanarReplay(replay,squat);
}

function projectPlanarReplay(replay,squat,attempt=false){
  const angle=squat?'kneeAngleDegrees':'elbowAngleDegrees';
  const requiredDirections=squat?['torso','thigh','lowerLeg']:['torso','upperArm','forearm'];
  const aspect=replay.width/replay.height;
  const first=replay.frames[0],origin=first.joints.hip;
  const length=(a,b)=>Math.hypot((b.x-a.x)*aspect,b.y-a.y);
  const median=values=>{const s=values.slice().sort((a,b)=>a-b),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2;};
  // The observed projected torso length is a unit, not physical height or meters.
  const scale=median(replay.frames.map(f=>length(f.joints.shoulder,f.joints.hip)));
  if(!Number.isFinite(scale)||scale<=1e-6)throw new TypeError('planar_scale_degenerate');
  const project=p=>p?{x:(p.x-origin.x)*aspect/scale,y:(origin.y-p.y)/scale,z:0}:null;
  const chains=[['torso','hip','shoulder'],['upperArm','shoulder','elbow'],['forearm','elbow','wrist'],['thigh','hip','knee'],['lowerLeg','knee','ankle']];
  const frames=replay.frames.map(f=>{
    const joints=Object.fromEntries(Object.entries(f.joints).map(([name,p])=>[name,project(p)]));
    const segments=Object.fromEntries(chains.map(([id,from,to])=>{
      const a=joints[from],b=joints[to];
      if(!a||!b)return [id,null];
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
      return [id,len>1e-6?{from,to,direction:{x:dx/len,y:dy/len,z:0},projectedLength:len}:null];
    }));
    if(requiredDirections.some(id=>!segments[id]))throw new TypeError('planar_direction_degenerate');
    const landmarkConfidence=Object.fromEntries(Object.entries(f.joints).map(([name,p])=>
      [name,p?{detector:p.confidence,tracking:p.trackingConfidence}:null]));
    return {timestampMs:f.timestampMs,sourceTimestamp:f.sourceTimestamp,elapsedMs:f.elapsedMs,[angle]:f[angle],
      alignmentDeviationDegrees:f.alignmentDeviationDegrees,rootTarget:joints.hip,joints,segments,landmarkConfidence,
      ...(attempt?{interruptedBefore:f.interruptedBefore}:{})};
  });
  const segmentDiagnostics=Object.fromEntries(chains.map(([id])=>{
    const values=frames.map(f=>f.segments[id]?.projectedLength).filter(Number.isFinite);
    const typical=values.length?median(values):null;
    return [id,{observedFrames:values.length,medianProjectedLength:typical,maximumRelativeDeviation:typical===null?null:Math.max(...values.map(v=>Math.abs(v-typical)/typical))}];
  }));
  const contactDiagnostics=Object.fromEntries(['wrist','ankle'].map(name=>{
    const anchor=frames[0].joints[name];
    if(!anchor||frames.some(f=>!f.joints[name]))return [name,{initialProjectedPosition:null,maxProjectedDisplacement:null,endProjectedDisplacement:null,contactVerified:false}];
    const distances=frames.map(f=>Math.hypot(f.joints[name].x-anchor.x,f.joints[name].y-anchor.y));
    return [name,{initialProjectedPosition:anchor,maxProjectedDisplacement:Math.max(...distances),endProjectedDisplacement:distances.at(-1),contactVerified:false}];
  }));
  const bottom=frames.reduce((best,f)=>f[angle]<best[angle]?f:best,frames[0]);
  return {schemaVersion:1,mode:'experimental_planar_rig_targets',exerciseId:squat?sideViewSquat.exerciseId:pushUp.exerciseId,recordingId:replay.recordingId,model:replay.model,
    selectedSide:replay.selectedSide,cycleIndex:replay.cycleIndex,cycle:replay.cycle,references:replay.references,
    durationMs:replay.durationMs,frameCount:frames.length,frames,
    coordinateSystem:{x:'mirrored_image_right',y:'image_up',z:'assumed_zero_plane',origin:'initial_observed_hip',units:'median_projected_torso_length',imageAspectRatio:aspect,projectedTorsoLengthImageHeights:scale},
    provenance:{xy:'derived_observed_2d',z:'inferred_planar_constraint',oppositeSide:'unobserved',axialTwist:'unobserved',metricScale:'unknown'},
    phaseAnchors:{startMs:0,bottomExtremumMs:bottom.elapsedMs,bottomStampMs:attempt?null:replay.cycle.bottomMs-replay.cycle.startMs,endMs:replay.durationMs},
    segmentDiagnostics,contactDiagnostics,rigBinding:{status:'not_bound',boneRotationsGenerated:false,contactSolverApplied:false},
    officialScoring:false,animationEligible:false};
}
return Object.freeze({ createLiveCandidateCounter, analyzeRecording, calibrateRecording, stampRecording, reconstructCycle, buildPlanarTargets, buildFullAttemptTargets, isFullAttempt, ATTEMPT_MS, measurementDefinitions:pushUp.measurements });
});
