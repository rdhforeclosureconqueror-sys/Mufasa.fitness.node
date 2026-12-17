'use strict';
const { ExerciseSequenceEngine } = require('../generic-exercise-sequence-engine');
const { pushUp } = require('../exercise-sequence-definitions');
function analyzeRecording(recording, { side } = {}) {
  if (recording?.schemaVersion !== 1 || !Array.isArray(recording.frames) || !recording.frames.length) throw new TypeError('invalid_recording');
  if (side !== undefined && !['left','right'].includes(side)) throw new TypeError('invalid_side');
  const frames = recording.frames;
  let previous = -1;
  for (const frame of frames) {
    if (!Number.isFinite(frame?.t) || frame.t < 0 || frame.t <= previous) throw new TypeError('invalid_timestamp');
    previous = frame.t;
  }
  const names = pushUp.requiredLandmarks;
  const usable = (frame, s) => frame.quality?.usable === true && names.every(name => {
    const p = frame.joints?.[s+'_'+name];
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.confidence) && p.confidence >= pushUp.confidence.minimumLandmark && p.authoritative === true && p.provenance === 'OBSERVED_MODEL';
  });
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
    engine.observe({ timestamp:frame.t, analysisUsable:true, landmarks:Object.fromEntries(names.map(n => [n, {...frame.joints[selectedSide+'_'+n]}])) });
    lastUsable = frame.t;
  }
  if (lastUsable !== null) closeSegment();
  const diagnostics = segments.reduce((best, current) => current.completedSequenceRepetitions > best.completedSequenceRepetitions ? current : best, segments[0] || engine.diagnostics());
  // Report the strongest contiguous segment, not a stitched repetition count.
  return { exerciseId:pushUp.exerciseId, selectedSide, frameCount:frames.length, usableFrameCount:counts[selectedSide], durationMs:frames.at(-1).t-frames[0].t, maxGapMs, segmentCount:segments.length, segments, status:diagnostics.completedSequenceRepetitions > 0 ? 'sequence_matched' : 'insufficient_sequence_evidence', diagnostics };
}
module.exports = { analyzeRecording };
