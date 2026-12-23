(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./recorded-movement-analysis'));
  else if(root.PocketPTRecordedMovementAnalysis)root.PocketPTMovementAnalysisReport=factory(root.PocketPTRecordedMovementAnalysis);
})(typeof window!=='undefined'?window:globalThis,function(analyzer){
  'use strict';
  // 15 seconds at the recorder's minimum 60 ms interval, plus endpoint allowance.
  const MAX_FRAMES=251, MAX_DURATION_MS=15000, MAX_BYTES=2*1024*1024, MAX_ATTEMPT_BYTES=8*1024*1024;
  const standardVideo=recording=>['movenet_prerecorded_video','blazepose_prerecorded_video'].includes(recording?.meta?.source)&&recording?.contract?.media?.timebase==='decoded_media_ms'&&recording.contract.media.requestedSampleIntervalMs===100&&recording.contract.media.endMs-recording.contract.media.startMs>MAX_DURATION_MS&&recording.contract.media.endMs-recording.contract.media.startMs<=analyzer.ATTEMPT_MS;
  const byteLimit=recording=>analyzer.isFullAttempt(recording)||standardVideo(recording)?MAX_ATTEMPT_BYTES:MAX_BYTES;
  function frameLimit(recording){
    if(analyzer.isFullAttempt(recording)||standardVideo(recording))return 601;
    const videoSource=['movenet_prerecorded_video','blazepose_prerecorded_video'].includes(recording.meta?.source);
    const media=recording.contract?.media;
    if(videoSource&&media?.timebase==='decoded_media_ms'&&media.requestedSampleIntervalMs===34)
      return Math.ceil(MAX_DURATION_MS/34);
    return MAX_FRAMES;
  }
  function parseRecording(text,fullAttempt=false){
    const maxBytes=MAX_ATTEMPT_BYTES;
    if(typeof text!=='string'||text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes)throw new TypeError('recording_too_large');
    let recording;
    try{recording=JSON.parse(text);}catch(_){throw new TypeError(text.length>MAX_BYTES?'recording_too_large':'invalid_json');}
    if(recording?.schemaVersion!==1||!Array.isArray(recording.frames)||!recording.frames.length)throw new TypeError('invalid_recording');
    if(new TextEncoder().encode(text).length>byteLimit(recording))throw new TypeError('recording_too_large');
    if(fullAttempt!==analyzer.isFullAttempt(recording))
      throw new TypeError(fullAttempt?'full_side_view_attempt_required':'use_full_attempt_replay');
    if(recording.frames.length>frameLimit(recording))throw new TypeError('too_many_frames');
    if(recording.frames.some(f=>!f||typeof f!=='object'||Array.isArray(f)||!Number.isFinite(f.t)||f.t<0||f.t>(fullAttempt||standardVideo(recording)?analyzer.ATTEMPT_MS:MAX_DURATION_MS)))throw new TypeError('invalid_timestamp');
    return recording;
  }
  function importReport(text,{side}={}){
    const recording=parseRecording(text);
    const result=analyzer.analyzeRecording(recording,{side});
    const diagnostics=result.diagnostics;
    const reasons=result.sourceFailure ? [result.sourceFailure] : [];
    if(result.usableFrameCount<result.frameCount)reasons.push('tracking_evidence_missing');
    if(result.segmentCount>1)reasons.push('segmented_evidence');
    const status=result.sourceFailure?'invalid_input':result.status==='sequence_matched'?'matched':diagnostics.phaseEvents.length||diagnostics.transitionEvents.length?'incomplete':'insufficient_evidence';
    if(status!=='matched')reasons.push('sequence_not_completed');
    const timeline=d=>[...d.phaseEvents,...d.transitionEvents].sort((a,b)=>a.timestamp-b.timestamp).map(e=>({phaseId:e.phaseId,timestampMs:e.timestamp}));
    const repetitions=diagnostics.repetitionEvents.map(e=>{
      const phases=e.evidence.map(p=>({phaseId:p.phaseId,timestampMs:p.timestamp}));
      return {startMs:phases[0].timestampMs,endMs:e.timestamp,durationMs:e.timestamp-phases[0].timestampMs,phaseTimesMs:phases};
    });
    const units={joint_angle:'degrees',alignment_deviation:'degrees',normalized_distance:'image_heights',relative_landmark_position:'torso_lengths'};
    const measurementRanges=new Map(analyzer.measurementDefinitions.filter(m=>units[m.type])
      .map(({id,type})=>[id,{id,unit:units[type],min:null,max:null,validSampleCount:0}]));
    for(const entry of diagnostics.decisionEvidence)for(const m of entry.measurements){
      if(typeof m.measurement!=='string'||!Number.isFinite(m.value))continue;
      const previous=measurementRanges.get(m.measurement);
      if(!previous)continue;
      previous.min=Math.min(previous.min ?? m.value,m.value);previous.max=Math.max(previous.max ?? m.value,m.value);previous.validSampleCount++;
      measurementRanges.set(m.measurement,previous);
    }
    const {maxObservedGapMs}=result;
    const c=recording.contract;
    const provenance=result.sourceFailure ? null : {
      source:recording.meta.source,captureView:recording.meta.captureView,
      ...(['movenet_prerecorded_video','blazepose_prerecorded_video'].includes(recording.meta.source)?{timebase:'decoded_media_ms'}:{}),
      engine:c.engine.id,engineVersion:c.engine.version,model:c.model.id,modelVersion:c.model.version,
      observationVersion:c.schema.version,ruleset:c.ruleset.id,
      facingMode:c.camera.facingMode,previewMirrored:c.camera.previewMirrored,flipHorizontal:c.camera.flipHorizontal
    };
    return {schemaVersion:1,provenance,evidenceQualification:result.evidenceQualification,observationQuality:result.observationQuality,maximumAllowedGapMs:result.maxGapMs,recordingId:typeof recording.recordingId==='string'?recording.recordingId.slice(0,128):null,candidateExerciseId:'push_up',recognitionMode:'explicit_candidate',status,reasonCodes:reasons,sequenceId:diagnostics.sequenceId,sequenceVersion:diagnostics.sequenceVersion,templateFingerprint:diagnostics.templateFingerprint,selectedSide:result.selectedSide,frameCount:result.frameCount,usableFrameCount:result.usableFrameCount,usableRatio:result.usableFrameCount/result.frameCount,durationMs:result.durationMs,maxObservedGapMs,geometry:result.geometry,segmentCount:result.segmentCount,evidenceScope:'strongest_contiguous_segment',phaseEvents:timeline(diagnostics),segments:result.segments.map(timeline),repetitions,measurements:[...measurementRanges.values()],animationEligibility:{eligible:false,reasonCodes:['biomechanical_and_runtime_acceptance_required']}};
  }
  function calibrateReport(text){
    const recording=parseRecording(text);
    const baseline=analyzer.analyzeRecording(recording);
    if(baseline.sourceFailure)throw new TypeError(baseline.sourceFailure);
    return {schemaVersion:1,mode:'experimental_confidence_calibration',officialScoring:false,animationEligible:false,
      recordingId:recording.recordingId,model:recording.contract.model.id,frameCount:recording.frames.length,captureUsableFrameCount:baseline.evidenceQualification.captureUsableFrameCount,
      trials:analyzer.calibrateRecording(recording)};
  }
  function stampReport(text,{side,referenceTimestamps}={}){
    const recording=parseRecording(text);
    const result=analyzer.stampRecording(recording,{side,referenceTimestamps});
    return {schemaVersion:1,mode:'experimental_position_stamping',officialScoring:false,animationEligible:false,
      recordingId:recording.recordingId,model:recording.contract.model.id,referenceSelectionAvailable:['movenet_prerecorded_video','blazepose_prerecorded_video'].includes(recording.meta?.source),...result};
  }
  function repetitionReport(text,{side,referenceTimestamps,protocol='bottom-first',build=null,commit=null,verifiedOpeningBottom=false,allowObservedTurns=false,fullAttempt=false}={}){
    const start=performance.now();
    const recording=parseRecording(text,fullAttempt===true);
    if(!['movenet_prerecorded_video','blazepose_prerecorded_video'].includes(recording.meta?.source))
      throw new TypeError('prerecorded_video_required');
    const result=analyzer.stampRecording(recording,{side,referenceTimestamps,protocol,diagnostics:true,
      topMinimumOnly:protocol==='bottom-first',verifiedOpeningBottom:protocol==='bottom-first'&&verifiedOpeningBottom===true,
      allowObservedTurns:protocol==='bottom-first'&&allowObservedTurns===true});
    const media=recording.contract.media;
    for(const stamp of result.stamps){
      stamp.sourceStartMs=media.startMs+stamp.startMs;
      stamp.sourceTimestampMs=media.startMs+stamp.timestampMs;
    }
    for(const cycle of result.incomplete){
      if(cycle.reviewTimestampMs!==undefined)cycle.reviewSourceTimestampMs=media.startMs+cycle.reviewTimestampMs;
    }
    for(const frame of result.interruptions)frame.sourceTimestampMs=media.startMs+frame.timestampMs;
    const reasons=[];
    if(!result.usableFrameCount)reasons.push('no_qualified_frames');
    if(result.samples.some(s=>s.zone==='rejected'))reasons.push('invalid_alignment_or_measurement');
    for(const [position,window] of Object.entries(result.positionDiagnostics.windows)){
      if(!window.persistentRuns&&!result.stamps.some(stamp=>stamp.position===position&&stamp.confirmation==='observed_turn'))
        reasons.push(position+(window.matchingFrames?'_insufficient_persistence':'_outside_window'));
    }
    if(!result.repetitions.length)reasons.push('no_complete_ordered_cycle');
    return {schemaVersion:1,mode:'candidate_repetitions',exercise:'standard_bilateral_push_up',exerciseVersion:1,
      protocol,protocolVersion:result.policy.turnConfirmation?4:protocol==='bottom-first'?3:1,sessionId:globalThis.crypto.randomUUID(),build,commit,
      recordingId:recording.recordingId,model:recording.contract.model.id,media,
      calibrationSource:result.references?.source||'fixed_symmetric_v1',
      trackingCoverage:result.usableFrameCount/result.frameCount,reasons,...result,
      candidateCount:result.repetitions.length,officialScoring:false,animationEligible:false,
      processingMs:performance.now()-start};
  }
  function compareReferenceReport(text,{side,topMs,bottomMs}={}){
    const recording=parseRecording(text);
    const baseline=stampReport(text,{side});
    const personalized=stampReport(text,{side:baseline.selectedSide,referenceTimestamps:{topMs,bottomMs}});
    return {schemaVersion:1,mode:'experimental_reference_comparison',officialScoring:false,animationEligible:false,
      recordingId:recording.recordingId,model:recording.contract.model.id,baseline,personalized};
  }
  function reconstructReport(text,options={}){
    return analyzer.reconstructCycle(parseRecording(text),options);
  }
  function planarTargetReport(text,options={}){
    return analyzer.buildPlanarTargets(parseRecording(text),options);
  }
  function fullAttemptTargetReport(text,options={}){
    return analyzer.buildFullAttemptTargets(parseRecording(text,true),options);
  }
  function continuousTargetReport(text,options={}){return analyzer.buildFullAttemptTargets(parseRecording(text),{...options,continuous:true});}
  return Object.freeze({continuousTargetReport,MAX_BYTES,MAX_ATTEMPT_BYTES,MAX_FRAMES,MAX_DURATION_MS,frameLimit,byteLimit,fullAttemptTargetReport,importReport,calibrateReport,stampReport,repetitionReport,compareReferenceReport,reconstructReport,planarTargetReport});
});
