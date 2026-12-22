'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {stampedTake,referenceVideo,cycleVideo,cycles}=require('./fixtures/mi-cycle-video');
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


const countVideo=(take,options)=>api.repetitionReport(JSON.stringify(take),options);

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
test('holds, partials and minimum extension',()=>{
  for(const angles of [[163,163,65,65],[65,65,163,163],[65,65,163,65,65],[65,65,145,145,65,65],
    [90,90,163,163,90,90],[50,50,163,163,50,50]])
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

test('dense video imports retain the frame and byte bounds for other sources',()=>{
  const take=cycleVideo(cycles(1));
  const frames=take.frames;
  take.contract.media.requestedSampleIntervalMs=34;
  take.frames=Array.from({length:442},(_,i)=>({
    ...structuredClone(frames[i%frames.length]),t:i*34,sourceTimestamp:2000+i*34
  }));
  const text=JSON.stringify(take);
  assert.ok(new TextEncoder().encode(text).length<=api.MAX_BYTES);
  assert.equal(api.repetitionReport(text).frameCount,442);
  take.frames.push({...take.frames.at(-1),t:14998,sourceTimestamp:16998});
  assert.throws(()=>api.repetitionReport(JSON.stringify(take)),/too_many_frames/);
  take.frames.pop();
  take.contract.media.requestedSampleIntervalMs=100;
  assert.throws(()=>api.importReport(JSON.stringify(take)),/too_many_frames/);
  take.meta.source='movenet_pose_runtime';
  take.contract.media.requestedSampleIntervalMs=34;
  assert.throws(()=>api.importReport(JSON.stringify(take)),/too_many_frames/);
});

test('bottom-first accepts higher extension while legacy top-first stays symmetric',()=>{
  const take=cycleVideo([65,65,179,179,65,65,179,179,65,65]);
  const result=countVideo(take);
  assert.equal(result.candidateCount,2);
  assert.equal(result.policy.topMinimumDegrees,153);
  assert.equal(result.protocolVersion,3);
  assert.equal(countVideo(take,{protocol:'top-first'}).candidateCount,0);
  assert.equal(countVideo(cycleVideo([65,65,179,145,65,65])).candidateCount,0);
});
test('reviewed opening bottom counts once with a tracked top and return',()=>{
  const take=cycleVideo([179,179,65,65,179,179,65,65]);
  assert.equal(countVideo(take).candidateCount,1);
  const result=countVideo(take,{verifiedOpeningBottom:true});
  assert.equal(result.candidateCount,2);
  assert.equal(result.repetitions[0].positions[0].evidenceSource,'owner_confirmed_opening_bottom');
  assert.equal(result.repetitions[0].positions[0].sourceTimestampMs,2000);
  assert.equal(result.stamps.some(stamp=>stamp.evidenceSource),false);
  assert.equal(result.officialScoring,false);
  assert.equal(countVideo(cycleVideo([179,179,115,115]),{verifiedOpeningBottom:true}).candidateCount,0);
  const interrupted=structuredClone(take);
  interrupted.frames[2].interruptedBefore=true;
  assert.equal(countVideo(interrupted,{verifiedOpeningBottom:true}).candidateCount,1);
  const observed=cycleVideo(cycles(1));
  assert.equal(countVideo(observed,{verifiedOpeningBottom:true}).openingReview.applied,false);
});
test('opening review cannot attach to a delayed first top or a later segment',()=>{
  const take=cycleVideo([179,179,65,65]);
  for(const frame of take.frames){frame.t+=1600;frame.sourceTimestamp+=1600;}
  const result=countVideo(take,{verifiedOpeningBottom:true});
  assert.equal(result.candidateCount,0);
  assert.equal(result.openingReview.applied,false);
  const gap=cycleVideo([115,115,179,179,65,65]);
  gap.frames[2].interruptedBefore=true;
  assert.equal(countVideo(gap,{verifiedOpeningBottom:true}).candidateCount,0);
});

test('a reviewed opening rep cannot borrow a bottom after a fresh ascent',()=>{
  const take=cycleVideo([163,163,120,100,114,163,163,65,65,163,163,65,65]);
  const result=countVideo(take,{verifiedOpeningBottom:true});
  assert.equal(result.candidateCount,1);
  assert.equal(result.repetitions[0].positions[0].timestampMs,800);
  assert.equal(result.incomplete[0].reason,'fresh_ascent_before_return_bottom');
  assert.equal(result.incomplete[0].reviewSourceTimestampMs,2600);
  assert.equal(result.incomplete[0].positions[0].evidenceSource,'owner_confirmed_opening_bottom');
});

test('a fresh ascent also breaks a measured start when the previous bottom was brief',()=>{
  const take=cycleVideo([65,65,163,163,116,65,113,163,163,65,65]);
  const result=countVideo(take);
  assert.equal(result.candidateCount,0);
  assert.equal(result.incomplete[0].reason,'fresh_ascent_before_return_bottom');
  assert.equal(result.incomplete[0].reviewTimestampMs,800);
});

test('top jitter, one-frame spikes, and slow complete cycles do not break a pending rep',()=>{
  for(const angles of [
    [65,65,163,163,145,163,163,110,65,65],
    [65,65,163,163,110,163,110,65,65],
    [65,65,163,163,...Array(20).fill(110),65,65]
  ]){
    const result=countVideo(cycleVideo(angles));
    assert.equal(result.candidateCount,1);
    assert.ok(result.incomplete.every(cycle=>cycle.reason!=='fresh_ascent_before_return_bottom'));
  }
});

test('a brief measured bottom can close a rep at the observed turn',()=>{
  const take=cycleVideo([84,84,155,155,101,90,96,110]);
  const calibrated={referenceTimestamps:{topMs:200,bottomMs:0}};
  assert.equal(countVideo(take,calibrated).candidateCount,0);
  const result=countVideo(take,{...calibrated,allowObservedTurns:true});
  assert.equal(result.candidateCount,1);
  assert.equal(result.repetitions[0].endMs,500);
  assert.equal(result.repetitions[0].positions[2].confirmation,'observed_turn');
  assert.equal(result.protocolVersion,4);
  assert.equal(result.officialScoring,false);
});

test('a brief qualified top can count, while shallow turns and gaps cannot',()=>{
  const options={allowObservedTurns:true};
  const briefTop=cycleVideo([65,65,125,163,125,65,65]);
  assert.equal(countVideo(briefTop).candidateCount,0);
  const complete=countVideo(briefTop,options);
  assert.equal(complete.candidateCount,1);
  assert.equal(complete.repetitions[0].positions[1].confirmation,'observed_turn');
  assert.equal(countVideo(cycleVideo([65,65,125,142,125,65,65]),options).candidateCount,0);
  assert.equal(countVideo(cycleVideo([65,65,163,163,110,90,110]),options).candidateCount,0);
  briefTop.frames.forEach((frame,index)=>{
    if(index>=4){frame.t+=60;frame.sourceTimestamp+=60;}
  });
  assert.equal(countVideo(briefTop,options).candidateCount,0);
  const interrupted=cycleVideo([65,65,125,163,125,65,65]);
  interrupted.frames[4].interruptedBefore=true;
  assert.equal(countVideo(interrupted,options).candidateCount,0);
});

test('a brief qualified new ascent cannot stitch an earlier attempt',()=>{
  const take=cycleVideo([65,65,163,163,110,155,110,65,65,163,163,65,65]);
  const r=countVideo(take,{allowObservedTurns:true});
  assert.equal(r.candidateCount,1);
  assert.equal(r.incomplete[0].reason,'fresh_ascent_before_return_bottom');
  assert.equal(r.incomplete[0].reviewTimestampMs,500);
});
