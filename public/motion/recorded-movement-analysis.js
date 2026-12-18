(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../generic-exercise-sequence-engine'),require('../exercise-sequence-definitions'));
  else if(root.GenericExerciseSequenceEngine&&root.ExerciseSequenceDefinitions)root.PocketPTRecordedMovementAnalysis=factory(root.GenericExerciseSequenceEngine,root.ExerciseSequenceDefinitions);
})(typeof window!=='undefined'?window:globalThis,function(engineApi,definitions){
'use strict';
const {ExerciseSequenceEngine}=engineApi;
const {pushUp}=definitions;
function analyzeRecording(recording, { side, imageAspectRatio } = {}) {
  if (recording?.schemaVersion !== 1 || !Array.isArray(recording.frames) || !recording.frames.length) throw new TypeError('invalid_recording');
  if (side !== undefined && !['left','right'].includes(side)) throw new TypeError('invalid_side');
  if (imageAspectRatio !== undefined && (!Number.isFinite(imageAspectRatio) || imageAspectRatio <= 0 || imageAspectRatio > 100 || imageAspectRatio < .01)) throw new TypeError('invalid_aspect_ratio');
  const frames = recording.frames;
  const metadata = frames.map(f => f?.imageGeometry ?? null);
  const known = metadata.filter(m => m !== null);
  if (known.some(m => m.coordinateSpace !== 'mirrored-image-normalized' || !Number.isInteger(m.width) || !Number.isInteger(m.height) || m.width <= 0 || m.height <= 0)) throw new TypeError('invalid_image_geometry');
  const first = known[0];
  if (first && (known.length !== frames.length || known.some(m => m.width !== first.width || m.height !== first.height))) throw new TypeError('inconsistent_image_geometry');
  const recordedAspect = first ? first.width / first.height : undefined;
  if (recordedAspect !== undefined && (recordedAspect < .01 || recordedAspect > 100)) throw new TypeError('invalid_aspect_ratio');
  if (recordedAspect !== undefined && imageAspectRatio !== undefined && Math.abs(recordedAspect-imageAspectRatio)>1e-8) throw new TypeError('conflicting_aspect_ratio');
  const aspect = recordedAspect ?? imageAspectRatio ?? 1;
  let previous = -1;
  for (const frame of frames) {
    if (!Number.isFinite(frame?.t) || frame.t < 0 || frame.t <= previous) throw new TypeError('invalid_timestamp');
    previous = frame.t;
  }
  const names = pushUp.requiredLandmarks;
  const usable = (frame, s) => {
    if (frame.quality?.usable !== true || !names.every(name => {
    const p = frame.joints?.[s+'_'+name];
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.confidence) && p.confidence <= 1 && p.confidence >= pushUp.confidence.minimumLandmark && p.authoritative === true && p.provenance === 'OBSERVED_MODEL';
    })) return false;
    const joint = n => frame.joints[s+'_'+n];
    return [['shoulder','elbow'],['elbow','wrist'],['shoulder','hip'],['hip','ankle']].every(([a,b]) => {
      const u=joint(a),v=joint(b);
      const distance=Math.hypot((u.x-v.x)*aspect,u.y-v.y);
      return Number.isFinite(distance) && distance > 1e-8;
    });
  };
  const counts = Object.fromEntries(['left','right'].map(s => [s, frames.filter(f => usable(f,s)).length]));
  const selectedSide = side || (counts.left >= counts.right ? 'left' : 'right');
  // Conservative offline policy: never join evidence across an unusable frame or long gap.
  const maxGapMs = 500; // provisional; calibrate against real recordings before release
  let engine = new ExerciseSequenceEngine(pushUp);
  const segments = [];
  let lastUsable = null;
  const closeSegment = () => {
    if (lastUsable !== null) segments.push(engine.diagnostics());
    engine = new ExerciseSequenceEngine(pushUp);
    lastUsable = null;
  };
  for (const frame of frames) {
    const valid = usable(frame,selectedSide);
    if (!valid) { if (lastUsable !== null) closeSegment(); continue; }
    if (lastUsable !== null && frame.t-lastUsable > maxGapMs) closeSegment();
    engine.observe({ timestamp:frame.t, analysisUsable:true, landmarks:Object.fromEntries(names.map(n => [n, {...frame.joints[selectedSide+'_'+n], x:frame.joints[selectedSide+'_'+n].x*aspect}])) });
    lastUsable = frame.t;
  }
  if (lastUsable !== null) closeSegment();
  const diagnostics = segments.reduce((best, current) => current.completedSequenceRepetitions > best.completedSequenceRepetitions ? current : best, segments[0] || engine.diagnostics());
  // Report the strongest contiguous segment, not a stitched repetition count.
  return { exerciseId:pushUp.exerciseId, selectedSide, frameCount:frames.length, usableFrameCount:counts[selectedSide], durationMs:frames.at(-1).t-frames[0].t, geometry: { coordinateSpace:'normalized_2d', imageAspectRatio:recordedAspect ?? imageAspectRatio ?? null, aspectCorrection:recordedAspect !== undefined ? 'recorded_dimensions' : imageAspectRatio === undefined ? 'unknown_unverified' : 'caller_supplied', animationEligible:false }, maxGapMs, segmentCount:segments.length, segments, status:diagnostics.completedSequenceRepetitions > 0 ? 'sequence_matched' : 'insufficient_sequence_evidence', diagnostics };
}
return Object.freeze({ analyzeRecording });
});
