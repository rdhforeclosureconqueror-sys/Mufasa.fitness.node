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

function referenceVideo(angles){
 const take=stampedTake(angles);
 take.source="PocketPT MoveNet / prerecorded-video";take.meta.source="movenet_prerecorded_video";
 take.contract.camera={facingMode:"unknown",previewMirrored:false,flipHorizontal:true};
 take.contract.media={timebase:"decoded_media_ms",startMs:2000,endMs:7000,durationMs:9000};
 take.frames.forEach(f=>f.sourceTimestamp=2000+f.t);
 delete take.startedAt;delete take.endedAt;
 return take;
}
const personalizedAngles=[153,152,144,110,87,94,120,152,157,142,110,68,70,90,110,130,140];
test('personalized prerecorded comparison derives angle windows from exact qualified sample timestamps and leaves fixed report unchanged',()=>{
 const take=referenceVideo(personalizedAngles),text=JSON.stringify(take),fixed=api.stampReport(text,{side:'left'}),standard=api.importReport(text,{side:'left'});
 const comparison=api.compareReferenceReport(text,{side:'left',topMs:0,bottomMs:1200});
 assert.equal(comparison.baseline.repetitions.length,0);
 assert.equal(comparison.personalized.repetitions.length,1);
 assert.equal(comparison.personalized.references.top.timestampMs,0);
 assert.equal(comparison.personalized.references.bottom.timestampMs,1200);
 assert.ok(Math.abs(comparison.personalized.policy.topDegrees-153)<.1);
 assert.ok(Math.abs(comparison.personalized.policy.bottomDegrees-87)<.1);
 assert.equal(comparison.personalized.policy.minimumConfidence,.75);
 assert.equal(comparison.personalized.policy.minimumConsecutiveFrames,2);
 assert.equal(comparison.personalized.policy.toleranceDegrees,10);
 assert.equal(comparison.officialScoring,false);assert.equal(comparison.animationEligible,false);
 assert.deepEqual(comparison.baseline,fixed);
 assert.deepEqual(api.importReport(text,{side:'left'}),standard);
 assert.deepEqual(api.stampReport(text,{side:'left'}),fixed);
});
test('manual reference selection rejects absent, wrong-side, invalid, reversed or too-close samples; cannot bridge tracking loss',()=>{
 const take=referenceVideo(personalizedAngles),text=JSON.stringify(take);
 const compare=(input,topMs,bottomMs,side='left')=>api.compareReferenceReport(input,{side,topMs,bottomMs});
 assert.throws(()=>compare(text,1,1200),/reference_not_qualified/);
 assert.throws(()=>compare(text,0,1200,'right'),/reference_not_qualified/);
 assert.throws(()=>compare(text,0,0),/distinct_reference_timestamps/);
 assert.throws(()=>compare(text,1200,0),/reference_angle_separation/);
 assert.throws(()=>compare(text,0,300),/reference_angle_separation/);
 assert.throws(()=>compare(JSON.stringify(stampedTake(personalizedAngles)),0,1200),/prerecorded_reference_required/);
 take.frames[4].quality.usable=false;
 assert.throws(()=>compare(JSON.stringify(take),0,1200),/reference_not_qualified/);
 take.frames[4].quality.usable=true;take.frames[5].intervalMinimum.left_elbow=.4;
 assert.equal(compare(JSON.stringify(take),0,1200).personalized.repetitions.length,0);
});

test('observed cycle replay preserves exact source coordinates and timing without inventing a knee or depth',()=>{
 const take=referenceVideo(personalizedAngles),text=JSON.stringify(take);
 const options={side:'left',referenceTimestamps:{topMs:0,bottomMs:1200}};
 const comparison=api.compareReferenceReport(text,{side:'left',topMs:0,bottomMs:1200});
 const replay=api.reconstructReport(text,options);
 assert.equal(replay.durationMs,comparison.personalized.repetitions[0].durationMs);
 assert.equal(replay.frames[0].elapsedMs,0);
 assert.equal(replay.frames.at(-1).elapsedMs,replay.durationMs);
 assert.equal(replay.depth,'unsupported');assert.equal(replay.optionalKneeFrames,0);
 assert.equal(replay.animationEligible,false);assert.equal(replay.officialScoring,false);
 for(const frame of replay.frames){
   const original=take.frames.find(f=>f.t===frame.timestampMs);
   assert.equal(frame.sourceTimestamp,original.sourceTimestamp);
   assert.equal(frame.joints.elbow.x,original.joints.left_elbow.x);
   assert.equal(frame.joints.elbow.y,original.joints.left_elbow.y);
   assert.equal(frame.joints.knee,null);
 }
 assert.deepEqual(api.compareReferenceReport(text,{side:'left',topMs:0,bottomMs:1200}),comparison);
 assert.throws(()=>api.reconstructReport(text,{...options,cycleIndex:1}),/complete_candidate_cycle_required/);
 take.frames[5].intervalMinimum.left_elbow=.4;
 assert.throws(()=>api.reconstructReport(JSON.stringify(take),options),/complete_candidate_cycle_required/);
});

test('planar target plan preserves time, normalized directions, provenance and missing knee',()=>{
 const take=referenceVideo(personalizedAngles),text=JSON.stringify(take),options={side:'left',referenceTimestamps:{topMs:0,bottomMs:1200}};
 const replay=api.reconstructReport(text,options),p=api.planarTargetReport(text,options);
 assert.equal(p.frameCount,replay.frameCount);assert.equal(p.durationMs,replay.durationMs);
 assert.equal(p.rigBinding.status,'not_bound');assert.equal(p.animationEligible,false);
 assert.equal(p.provenance.z,'inferred_planar_constraint');assert.equal(p.provenance.oppositeSide,'unobserved');
 assert.deepEqual(p.frames[0].rootTarget,{x:0,y:0,z:0});
 assert.ok(p.phaseAnchors.bottomExtremumMs>0&&p.phaseAnchors.bottomExtremumMs<p.durationMs);
 for(const [i,f] of p.frames.entries()){
   const measured=replay.frames[i];
   assert.equal(f.timestampMs,measured.timestampMs);assert.equal(f.sourceTimestamp,measured.sourceTimestamp);
   assert.equal(f.joints.knee,null);assert.equal(f.segments.thigh,null);assert.equal(f.segments.lowerLeg,null);
   assert.equal(f.joints.elbow.z,0);
   assert.ok(Math.abs(Math.hypot(...Object.values(f.segments.upperArm.direction))-1)<1e-9);
   const elbow=f.joints.elbow,hip=p.frames[0].joints.hip;
   assert.ok(Number.isFinite(elbow.x+elbow.y+hip.x));
 }
 assert.equal(p.contactDiagnostics.wrist.contactVerified,false);assert.equal(p.contactDiagnostics.ankle.contactVerified,false);
 assert.ok(Number.isFinite(p.segmentDiagnostics.forearm.maximumRelativeDeviation));
 assert.deepEqual(api.planarTargetReport(text,options),p);
 assert.throws(()=>api.planarTargetReport(text,{...options,cycleIndex:99}),/complete_candidate_cycle_required/);
 take.frames[5].intervalMinimum.left_elbow=.4;
 assert.throws(()=>api.planarTargetReport(JSON.stringify(take),options),/complete_candidate_cycle_required/);
});

function cycleVideo(angles){
  const unique=[...new Set(angles)];
  const take=referenceVideo([...unique,...Array(17).fill(100)].slice(0,17));
  take.meta.requestedDurationMs=15000;
  Object.assign(take.contract.media,{endMs:17000,durationMs:18000});
  take.frames=angles.map((angle,i)=>({...structuredClone(take.frames[unique.indexOf(angle)]),t:i*100,sourceTimestamp:2000+i*100}));
  return take;
}
const countVideo=(take,options)=>api.repetitionReport(JSON.stringify(take),options);
const cycles=n=>[65,65,...Array(n).fill([110,163,163,110,65,65]).flat()];
for(const n of [1,5,10,20])test('bottom-first ledger counts '+n+' complete cycles',()=>{
  const take=cycleVideo(cycles(n)),r=countVideo(take);
  assert.equal(r.candidateCount,n);
  assert.equal(r.stamps.length,n*2+1);
  assert.equal(r.incomplete.length,0);
  assert.deepEqual(r.repetitions[0].positions.map(p=>p.sourceTimestampMs),[2100,2400,2700]);
  assert.equal(r.repetitions.at(-1).endMs,take.frames.at(-1).t);
  assert.equal(r.officialScoring,false);
  assert.equal(r.animationEligible,false);
  assert.equal('officialCount' in r,false);
  assert.equal(countVideo(take,{protocol:'top-first'}).candidateCount,n-1);
});
test('holds, partials and fixed symmetric limits',()=>{
  for(const angles of [[163,163,65,65],[65,65,163,163],[65,65,163,65,65],[65,65,145,145,65,65],
    [90,90,163,163,90,90],[50,50,163,163,50,50],[65,65,179,179,65,65]])
    assert.equal(countVideo(cycleVideo(angles)).candidateCount,0);
  assert.equal(countVideo(cycleVideo([65,65,65,163,163,163,65,65,65])).candidateCount,1);
});
test('tracking faults break only pending cycles',()=>{
  for(const fault of [f=>f.interruptedBefore=true,f=>f.joints.left_elbow.trackingConfidence=.5,
    f=>f.joints.left_elbow.provenance='TEMPORAL_PREDICTION',f=>f.joints.left_elbow.provenance='CACHED',
    f=>f.joints.left_hip.y=.15]){
    const take=cycleVideo(cycles(3));
    fault(take.frames[11]);
    const result=countVideo(take);
    assert.equal(result.candidateCount,2);
    assert.ok(result.incomplete.length);
  }
});
test('stale frames fail closed and references are qualified',()=>{
  const take=cycleVideo(cycles(1));
  const r=countVideo(take,{referenceTimestamps:{bottomMs:0,topMs:300}});
  assert.equal(r.references.source,'owner_selected_prerecorded_samples');
  assert.equal(r.candidateCount,1);
  assert.throws(()=>countVideo(take,{referenceTimestamps:{bottomMs:300,topMs:0}}),/separation/);
  for(const delta of [0,-1]){
    take.frames[3].t=take.frames[2].t+delta;
    assert.throws(()=>countVideo(take),/invalid_timestamp/);
  }
});
