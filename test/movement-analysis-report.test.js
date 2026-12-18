'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const api=require('../public/motion/movement-analysis-report');
function recording() {
  const angles = [180,180,180,165,150,130,110,90,90,90,110,130,150,165,180,180,180];
  return {schemaVersion:1,frames:angles.map((angle,i)=>{
    const a=angle*Math.PI/360;
    const p=(x,y)=>({x,y,confidence:.99,authoritative:true,provenance:'OBSERVED_MODEL'});
    const y=.8-.3*Math.sin(a);
    return {t:i*300,quality:{usable:true},joints:{left_shoulder:p(.7,y),left_elbow:p(.7+.15*Math.cos(a),(.8+y)/2),left_wrist:p(.7,.8),left_hip:p(.4,y),left_ankle:p(.1,y)}};
  })};
}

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
  for(const p of ['generic-exercise-sequence-engine.js','exercise-sequence-definitions.js','motion/recorded-movement-analysis.js','motion/movement-analysis-report.js'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public',p),'utf8'),env);
  const input=JSON.stringify(recording());
  assert.deepEqual(JSON.parse(JSON.stringify(env.PocketPTMovementAnalysisReport.importReport(input))),api.importReport(input));
});
