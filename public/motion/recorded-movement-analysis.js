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
  const engine = new ExerciseSequenceEngine(pushUp);
  for (const frame of frames) {
    const valid = usable(frame,selectedSide);
    engine.observe({ timestamp:frame.t, analysisUsable:valid, landmarks:valid ? Object.fromEntries(names.map(n => [n, {...frame.joints[selectedSide+'_'+n]}])) : {} });
  }
  const diagnostics = engine.diagnostics();
  return { exerciseId:pushUp.exerciseId, selectedSide, frameCount:frames.length, usableFrameCount:counts[selectedSide], durationMs:frames.at(-1).t-frames[0].t, status:diagnostics.completedSequenceRepetitions > 0 ? 'sequence_matched' : 'insufficient_sequence_evidence', diagnostics };
}
module.exports = { analyzeRecording };
