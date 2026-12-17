'use strict';
const { ExerciseSequenceEngine } = require('../generic-exercise-sequence-engine');
const { pushUp } = require('../exercise-sequence-definitions');
function analyzeRecording(recording, { side, imageAspectRatio } = {}) {
  if (recording?.schemaVersion !== 1 || !Array.isArray(recording.frames) || !recording.frames.length) throw new TypeError('invalid_recording');
  if (side !== undefined && !['left','right'].includes(side)) throw new TypeError('invalid_side');
  if (imageAspectRatio !== undefined && (!Number.isFinite(imageAspectRatio) || imageAspectRatio <= 0 || imageAspectRatio > 100 || imageAspectRatio < .01)) throw new TypeError('invalid_aspect_ratio');
  const aspect = imageAspectRatio ?? 1;
  const frames = recording.frames;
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
  return { exerciseId:pushUp.exerciseId, selectedSide, frameCount:frames.length, usableFrameCount:counts[selectedSide], durationMs:frames.at(-1).t-frames[0].t, geometry: { coordinateSpace:'normalized_2d', imageAspectRatio:imageAspectRatio ?? null, aspectCorrection:imageAspectRatio === undefined ? 'unknown_unverified' : 'caller_supplied', animationEligible:false }, maxGapMs, segmentCount:segments.length, segments, status:diagnostics.completedSequenceRepetitions > 0 ? 'sequence_matched' : 'insufficient_sequence_evidence', diagnostics };
}
module.exports = { analyzeRecording };
