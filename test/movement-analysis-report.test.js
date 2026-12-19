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

function stampedTake(angles){
  const {capture}=require('./fixtures/mi-side-capture');
  return structuredClone(capture({sides:['left'],width:800,edit(packet,i){
    const a=angles[i]*Math.PI/360,y=.8-.3*Math.sin(a);
    const geometry={shoulder:[.7,y],elbow:[.7+.15*Math.cos(a),(.8+y)/2],wrist:[.7,.8],hip:[.4,y],ankle:[.1,y]};
    for(const p of packet.keypoints){const pair=geometry[p.name.replace('left_','')];p.x=pair[0]*800;p.y=pair[1]*800;}
  }}));
}
const stampAngles=[163,163,150,100,65,65,100,163,163,150,100,65,65,100,163,163,163];
test('position stamps count ordered same-side cycles once each and preserve the standard report',()=>{
  const text=JSON.stringify(stampedTake(stampAngles)),before=api.importReport(text),r=api.stampReport(text);
  assert.equal(r.selectedSide,'left');
  assert.equal(r.officialScoring,false);assert.equal(r.animationEligible,false);
  assert.equal(r.repetitions.length,2);
  assert.deepEqual(r.stamps.map(p=>p.position),['top','bottom','top','bottom','top']);
  assert.ok(r.repetitions.every(p=>p.startMs<p.bottomMs&&p.bottomMs<p.endMs));
  assert.equal(r.samples.length,17);
  assert.deepEqual(api.importReport(text),before);
  assert.equal(api.stampReport(text,{side:'right'}).repetitions.length,0);
  assert.deepEqual(api.stampReport(text,{side:'left'}).stamps,r.stamps);
});
test('position stamping does not bridge rejected frames or accept isolated bottom samples',()=>{
  const r=stampedTake(stampAngles);r.frames[4].joints.left_elbow.authoritative=false;
  assert.equal(api.stampReport(JSON.stringify(r)).repetitions.length,1);
  r.frames[11].intervalMinimum.left_elbow=.4;
  assert.equal(api.stampReport(JSON.stringify(r)).repetitions.length,0);
  const isolated=stampedTake(stampAngles.map((a,i)=>i===5||i===12?100:a));
  assert.equal(api.stampReport(JSON.stringify(isolated)).repetitions.length,0);
  const low=stampedTake(stampAngles);
  for(const f of low.frames)Object.assign(f.joints.left_elbow,{confidence:.7,detectorConfidence:.7,trackingConfidence:.7});
  assert.equal(api.stampReport(JSON.stringify(low)).repetitions.length,0);
  delete low.contract;assert.throws(()=>api.stampReport(JSON.stringify(low)),/image_geometry_unverified/);
});

test('window diagnostics explain isolated top samples and observe bottom before top without counting partial cycles',()=>{
 const angles=[100,157,100,90,68,70,90,100,110,120,130,140,145,150,157,150,140];
 const r=api.stampReport(JSON.stringify(stampedTake(angles)));
 const d=r.positionDiagnostics;
 assert.equal(r.repetitions.length,0);
 assert.equal(r.stamps.length,0);
 assert.equal(d.windows.top.matchingFrames,2);
 assert.equal(d.windows.top.longestRun,1);
 assert.equal(d.windows.top.persistentRuns,0);
 assert.equal(d.windows.bottom.longestRun,2);
 assert.equal(d.firstPersistentPosition,'bottom');
 assert.ok(d.extrema.minimum.elbowAngleDegrees<75);
 assert.ok(d.extrema.maximum.elbowAngleDegrees>153);
 assert.equal(r.samples.length,17);
});
test('position diagnostic runs never merge across interrupted evidence',()=>{
 const r=stampedTake(stampAngles);
 r.frames[5].intervalMinimum.left_elbow=.4;
 const result=api.stampReport(JSON.stringify(r));
 const firstBottom=result.positionDiagnostics.windowRuns.filter(w=>w.position==='bottom'&&w.startMs<2000);
 assert.equal(firstBottom.length,2);
 assert.ok(firstBottom.every(w=>!w.persistenceMet&&w.frames===1));
 assert.equal(result.repetitions.length,1);
});
