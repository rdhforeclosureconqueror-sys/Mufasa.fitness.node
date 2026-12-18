(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./recorded-movement-analysis'));
  else if(root.PocketPTRecordedMovementAnalysis)root.PocketPTMovementAnalysisReport=factory(root.PocketPTRecordedMovementAnalysis);
})(typeof window!=='undefined'?window:globalThis,function(analyzer){
  'use strict';
  // 15 seconds at the recorder's minimum 60 ms interval, plus endpoint allowance.
  const MAX_FRAMES=251, MAX_DURATION_MS=15000, MAX_BYTES=2*1024*1024;
  function importReport(text,{side}={}){
    if(typeof text!=='string'||text.length>MAX_BYTES||new TextEncoder().encode(text).length>MAX_BYTES)throw new TypeError('recording_too_large');
    let recording;
    try{recording=JSON.parse(text);}catch(_){throw new TypeError('invalid_json');}
    if(recording?.schemaVersion!==1||!Array.isArray(recording.frames)||!recording.frames.length)throw new TypeError('invalid_recording');
    if(recording.frames.length>MAX_FRAMES)throw new TypeError('too_many_frames');
    if(recording.frames.some(f=>!f||typeof f!=='object'||Array.isArray(f)||!Number.isFinite(f.t)||f.t<0||f.t>MAX_DURATION_MS))throw new TypeError('invalid_timestamp');
    const result=analyzer.analyzeRecording(recording,{side});
    const diagnostics=result.diagnostics;
    const reasons=[];
    if(result.geometry.aspectCorrection==='unknown_unverified')reasons.push('image_geometry_unverified');
    if(result.usableFrameCount<result.frameCount)reasons.push('tracking_evidence_missing');
    if(result.segmentCount>1)reasons.push('segmented_evidence');
    const status=result.status==='sequence_matched'?'matched':diagnostics.phaseEvents.length||diagnostics.transitionEvents.length?'incomplete':'insufficient_evidence';
    if(status!=='matched')reasons.push('sequence_not_completed');
    const timeline=d=>[...d.phaseEvents,...d.transitionEvents].sort((a,b)=>a.timestamp-b.timestamp).map(e=>({phaseId:e.phaseId,timestampMs:e.timestamp}));
    const repetitions=diagnostics.repetitionEvents.map(e=>{
      const phases=e.evidence.map(p=>({phaseId:p.phaseId,timestampMs:p.timestamp}));
      return {startMs:phases[0].timestampMs,endMs:e.timestamp,durationMs:e.timestamp-phases[0].timestampMs,phaseTimesMs:phases};
    });
    const measurementRanges=new Map();
    for(const entry of diagnostics.decisionEvidence)for(const m of entry.measurements){
      if(typeof m.measurement!=='string'||!Number.isFinite(m.value))continue;
      const previous=measurementRanges.get(m.measurement)||{id:m.measurement,min:m.value,max:m.value,validSampleCount:0};
      previous.min=Math.min(previous.min,m.value);previous.max=Math.max(previous.max,m.value);previous.validSampleCount++;
      measurementRanges.set(m.measurement,previous);
    }
    let maxObservedGapMs=0;
    for(let i=1;i<recording.frames.length;i++)maxObservedGapMs=Math.max(maxObservedGapMs,recording.frames[i].t-recording.frames[i-1].t);
    return {schemaVersion:1,recordingId:typeof recording.recordingId==='string'?recording.recordingId.slice(0,128):null,candidateExerciseId:'push_up',recognitionMode:'explicit_candidate',status,reasonCodes:reasons,sequenceId:diagnostics.sequenceId,sequenceVersion:diagnostics.sequenceVersion,templateFingerprint:diagnostics.templateFingerprint,selectedSide:result.selectedSide,frameCount:result.frameCount,usableFrameCount:result.usableFrameCount,usableRatio:result.usableFrameCount/result.frameCount,durationMs:result.durationMs,maxObservedGapMs,geometry:result.geometry,segmentCount:result.segmentCount,evidenceScope:'strongest_contiguous_segment',phaseEvents:timeline(diagnostics),segments:result.segments.map(timeline),repetitions,measurements:[...measurementRanges.values()],animationEligibility:{eligible:false,reasonCodes:['biomechanical_and_runtime_acceptance_required']}};
  }
  return Object.freeze({MAX_BYTES,MAX_FRAMES,MAX_DURATION_MS,importReport});
});
