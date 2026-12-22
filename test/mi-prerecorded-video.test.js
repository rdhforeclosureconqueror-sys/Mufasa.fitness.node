"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {capture}=require("./fixtures/mi-side-capture");
const {importReport,fullAttemptTargetReport,frameLimit}=require("../public/motion/movement-analysis-report");
const {sanitize}=require("../src/motion-intelligence/diagnostics");
const api=require("../motion-lab/movement-intelligence/video-evidence");
const report=r=>importReport(JSON.stringify(r));
function videoFixture(){
  const take=structuredClone(capture({sides:["right"]}));
  take.source="PocketPT MoveNet / prerecorded-video";
  take.meta.source="movenet_prerecorded_video";
  take.contract.camera={facingMode:"unknown",previewMirrored:false,flipHorizontal:true};
  take.contract.media={timebase:"decoded_media_ms",startMs:2000,endMs:7000,durationMs:9000};
  take.frames.forEach(f=>f.sourceTimestamp=2000+f.t);
  delete take.startedAt;delete take.endedAt;
  return take;
}
test("video evidence uses media timestamps and the existing phase engine",()=>{
  const live=report(capture({sides:["right"]})),video=report(videoFixture());
  assert.equal(live.status,"matched");assert.equal(video.status,"matched");
  assert.deepEqual(video.phaseEvents,live.phaseEvents);
  assert.deepEqual(video.measurements,live.measurements);
  assert.deepEqual(video.repetitions,live.repetitions);
  assert.equal(video.provenance.source,"movenet_prerecorded_video");
  assert.equal(video.provenance.timebase,"decoded_media_ms");
  assert.equal(video.animationEligibility.eligible,false);
  assert.equal(sanitize({report:video}).inputSource,"prerecorded_video");
});
test("wrong clock, missing media contract, fabricated source and invalid media window fail closed",()=>{
  for(const [mutate,reason] of [
    [r=>r.frames[1].sourceTimestamp+=1,"invalid_video_timestamp"],
    [r=>r.frames[1].sourceTimestamp=r.frames[0].sourceTimestamp,"invalid_video_timestamp"],
    [r=>delete r.contract.media,"invalid_video_window"],
    [r=>r.contract.media.endMs=10000,"invalid_video_window"],
    [r=>r.contract.media.startMs=-1,"invalid_video_window"],
    [r=>r.contract.camera.facingMode="user","invalid_video_window"],
    [r=>r.meta.source="movenet_pose_runtime","invalid_recording_source"],
    [r=>r.contract.media.timebase="wall_clock","invalid_video_window"]
  ]){
    const r=videoFixture();mutate(r);const result=report(r);
    assert.equal(result.status,"invalid_input");assert.ok(result.reasonCodes.includes(reason));
    assert.equal(result.repetitions.length,0);
  }
});
test("video evidence does not stitch through lost tracking",()=>{
  const r=videoFixture();r.frames[8].quality.usable=false;
  assert.notEqual(report(r).status,"matched");
});
test("builder reuses pose observation and frame compaction, preserving media time",()=>{
  const builder=api.create({startMs:2000,endMs:7000,durationMs:9000,captureView:"side",recordingId:"mvr-video-test",engineVersion:"4.14.0"});
  const points=[["shoulder",.7,.3],["elbow",.7,.5],["wrist",.7,.7],["hip",.4,.3],["knee",.2,.3],["ankle",.1,.3]].map(([n,x,y])=>({name:"right_"+n,x:x*800,y:y*800,score:.99}));
  const frame={pose:{score:.99,keypoints:points},width:800,height:800,mediaTimestampMs:2100};
  builder.add(frame);builder.add({...frame,mediaTimestampMs:2200});
  assert.throws(()=>builder.add({...frame,mediaTimestampMs:2200}),/nonmonotonic/);
  assert.throws(()=>builder.add({...frame,mediaTimestampMs:2300,width:900}),/contract_changed/);
  const take=builder.finish();
  assert.deepEqual(take.frames.map(f=>[f.t,f.sourceTimestamp]),[[100,2100],[200,2200]]);
  assert.equal(take.frames[0].joints.right_wrist.authoritative,true);
  assert.equal(take.summary.durationMs,100);
  assert.notEqual(report(take).status,"invalid_input");
  assert.equal(take.rawVideoStored,false);
});
test("bounded file selection and media segment validation",()=>{
  assert.equal(api.validateFile({size:10,type:"video/mp4"}),true);
  assert.equal(api.validateFile({size:10,type:"",name:"take.MOV"}),true);
  assert.throws(()=>api.validateFile({size:api.MAX_BYTES+1,type:"video/mp4"}),/invalid_video_file/);
  assert.throws(()=>api.validateFile({size:10,type:"image/png"}),/invalid_video_file/);
  assert.throws(()=>api.validateWindow({startMs:0,endMs:2000,durationMs:5000}),/invalid_video_window/);
  for(const duration of [3000,10000,25000,45000,59800,60000])assert.doesNotThrow(()=>api.validateWindow({startMs:2000,endMs:2000+duration,durationMs:70000}));
  assert.throws(()=>api.validateWindow({startMs:0,endMs:61000,durationMs:70000}),/invalid_video_window/);
});

test("Thunder provenance is restricted to prerecorded evidence",()=>{
 const r=videoFixture();r.contract.model.id="MoveNet.SinglePose.Thunder";
 assert.equal(report(r).status,"matched");
 assert.equal(report(r).provenance.model,"MoveNet.SinglePose.Thunder");
 assert.equal(sanitize({report:report(r)}).recording.model,"MoveNet.SinglePose.Thunder");
 const live=structuredClone(capture({sides:["right"]}));live.contract.model.id=r.contract.model.id;
 assert.equal(report(live).status,"invalid_input");
 assert.ok(report(live).reasonCodes.includes("invalid_observation_contract"));
 const builder=api.create({startMs:0,endMs:3000,durationMs:3000,captureView:"side",recordingId:"mvr-thunder-test",engineVersion:"4.14.0",moveNetVariant:"thunder"});
 builder.add({pose:null,width:800,height:800,mediaTimestampMs:100});
 assert.equal(builder.finish().contract.model.id,"MoveNet.SinglePose.Thunder");
});

test("BlazePose evidence carries its own model provenance and excludes estimated depth",()=>{
 const r=videoFixture();
 r.source="PocketPT BlazePose / prerecorded-video";
 r.meta.source="blazepose_prerecorded_video";
 r.contract.model={id:"BlazePose.Full",version:"2.1.3",detector:"BlazePose"};
 assert.equal(report(r).status,"matched");
 assert.equal(report(r).provenance.model,"BlazePose.Full");
 assert.equal(report(r).provenance.timebase,"decoded_media_ms");
 assert.equal(sanitize({report:report(r)}).recording.model,"BlazePose.Full");
 const mismatch=structuredClone(r);mismatch.contract.model.detector="MoveNet";
 assert.equal(report(mismatch).status,"invalid_input");
 const live=structuredClone(capture({sides:["right"]}));live.contract.model=r.contract.model;
 assert.equal(report(live).status,"invalid_input");
 const builder=api.create({startMs:0,endMs:3000,durationMs:3000,captureView:"side",recordingId:"mvr-blazepose-test",engineVersion:"4.14.0",moveNetVariant:"blazepose"});
 builder.add({pose:{score:.99,keypoints:[{name:"right_wrist",x:100,y:100,z:99,score:.9},{name:"left_wrist",x:100,y:100}]},width:800,height:800,mediaTimestampMs:100});
 const take=builder.finish();
 assert.equal(take.contract.model.id,"BlazePose.Full");
 assert.equal(take.contract.coordinates.depth,"unsupported");
 assert.equal(take.frames[0].joints.right_wrist.authoritative,true);
 assert.notEqual(take.frames[0].joints.right_wrist.z,99);
 assert.notEqual(take.frames[0].joints.left_wrist?.authoritative,true);
 assert.notEqual(report(take).status,"invalid_input");
});

test("full attempt is explicitly marked, bounded and separate from short reports",()=>{
  const {fullMinuteVideo}=require("./fixtures/mi-cycle-video");
  const take=fullMinuteVideo();
  assert.equal(frameLimit(take),601);
  assert.throws(()=>report(take),/use_full_attempt_replay/);
  assert.throws(()=>fullAttemptTargetReport(JSON.stringify(videoFixture())),/full_side_view_attempt_required/);
  const plan=fullAttemptTargetReport(JSON.stringify(take));
  assert.equal(plan.sourceStartMs,2400);
  assert.equal(plan.frames.at(-1).elapsedMs,59900);
  assert.deepEqual(plan.frames.filter(f=>f.interruptedBefore).map(f=>f.elapsedMs),[0,30900]);
  take.frames[20].sourceTimestamp++;
  assert.throws(()=>fullAttemptTargetReport(JSON.stringify(take)),/invalid_video_timestamp/);
  assert.throws(()=>api.validateWindow({startMs:0,endMs:60000,durationMs:58999,fullAttempt:true}),/invalid_video_window/);
  assert.doesNotThrow(()=>api.validateWindow({startMs:0,endMs:60000,durationMs:59500,fullAttempt:true}));
  assert.throws(()=>api.create({startMs:0,endMs:60000,durationMs:60000,captureView:"front",recordingId:"mvr-test-60",
    engineVersion:"4.14.0",fullAttempt:true}),/invalid_attempt_capture/);
});
