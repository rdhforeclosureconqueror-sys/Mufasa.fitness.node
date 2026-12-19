'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const api=require('../public/motion/movement-analysis-report');
const {recording}=require('./fixtures/mi-side-capture');
test('offline report is deterministic, ordered and never animation eligible',()=>{
  const input=JSON.stringify(recording()),report=api.importReport(input);
  assert.deepEqual(report,api.importReport(input));
  assert.equal(report.status,'matched');
  assert.equal(report.recognitionMode,'explicit_candidate');
  assert.equal(report.repetitions.length,1);
  assert.deepEqual(report.phaseEvents.map(e=>e.phaseId),['top','lowering','bottom','rising','top_complete']);
  assert.equal(report.animationEligibility.eligible,false);
  assert.match(report.templateFingerprint,/^sha256:/);
  assert.equal(report.usableRatio,1);
  assert.ok(report.measurements.some(m=>m.id==='elbow_angle'&&m.validSampleCount>0));
  assert.deepEqual(JSON.parse(JSON.stringify(report)),report);
});
test('rejects malformed, oversized and out-of-bound recordings',()=>{
  assert.throws(()=>api.importReport('{'),/invalid_json/);
  assert.throws(()=>api.importReport(' '.repeat(api.MAX_BYTES+1)),/recording_too_large/);
  assert.throws(()=>api.importReport(JSON.stringify({schemaVersion:1,frames:Array(252).fill({t:1})})),/too_many_frames/);
  const r=recording();r.frames.at(-1).t=15001;
  assert.throws(()=>api.importReport(JSON.stringify(r)),/invalid_timestamp/);
});
test('unusable fixed side and interrupted evidence cannot complete a sequence',()=>{
  const r=recording();
  assert.equal(api.importReport(JSON.stringify(r),{side:'right'}).status,'insufficient_evidence');
  r.frames[8].quality.usable=false;
  const report=api.importReport(JSON.stringify(r));
  assert.notEqual(report.status,'matched');
  assert.equal(report.repetitions.length,0);
  assert.equal(report.animationEligibility.eligible,false);
});
test('browser dependency graph matches CommonJS report',()=>{
  const env={TextEncoder};env.window=env;
  for(const p of ['motion/pose-observation-v2.js','generic-exercise-sequence-engine.js','exercise-sequence-definitions.js','motion/recorded-movement-analysis.js','motion/movement-analysis-report.js'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public',p),'utf8'),env);
  const input=JSON.stringify(recording());
  assert.deepEqual(JSON.parse(JSON.stringify(env.PocketPTMovementAnalysisReport.importReport(input))),api.importReport(input));
});

test('experimental confidence sweep preserves original evidence and baseline qualification',()=>{
 const r=recording();
 for(const f of r.frames)for(const joint of Object.values(f.joints))if(joint?.authoritative)Object.assign(joint,{confidence:.6,detectorConfidence:.6,trackingConfidence:.6});
 const text=JSON.stringify(r),baseline=api.importReport(text),result=api.calibrateReport(text);
 assert.equal(baseline.usableFrameCount,0);
 assert.equal(result.mode,'experimental_confidence_calibration');
 assert.equal(result.officialScoring,false);
 assert.equal(result.animationEligible,false);
 assert.deepEqual(result.trials.map(t=>t.minimumLandmarkConfidence),[.35,.45,.55,.65,.75]);
 assert.deepEqual(result.trials.map(t=>t.sides.left.acceptedFrames),[17,17,17,0,0]);
 assert.ok(result.trials.every(t=>t.sides.right.acceptedFrames===0));
 assert.equal(result.trials[2].sides.left.longestRun,17);
 assert.equal(result.trials[2].sides.left.longestDurationMs,4800);
 assert.equal(result.trials[2].sides.left.candidateSequences,1);
 assert.ok(result.trials[2].sides.left.measurements.elbow_angle.samples>0);
 assert.deepEqual(api.importReport(text),baseline);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),result);
});
test('calibration cannot bypass tracking authority or source validation',()=>{
 const r=recording();
 r.frames[8].joints.left_elbow.authoritative=false;
 const result=api.calibrateReport(JSON.stringify(r));
 for(const trial of result.trials){
  assert.equal(trial.sides.left.acceptedFrames,16);
  assert.equal(trial.sides.left.segments,2);
  assert.equal(trial.sides.left.longestRun,8);
  assert.equal(trial.sides.left.candidateSequences,0);
 }
 delete r.contract;
 assert.throws(()=>api.calibrateReport(JSON.stringify(r)),/image_geometry_unverified/);
 assert.throws(()=>api.calibrateReport('{'),/invalid_json/);
});
