"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const test=require("node:test");
const {referenceVideo,sideViewSquatVideo,fullMinuteVideo}=require("./fixtures/mi-cycle-video");
const {planarTargetReport,fullAttemptTargetReport,continuousTargetReport}=require("../public/motion/movement-analysis-report");
const {calibrateBodyFrame,calibrateSupportReferences}=require("../public/motion/personal-avatar-compatibility");
const {compile,compileAttempt}=require("../motion-lab/movement-intelligence/recorded-reconstruction");

const recordings=()=>planarTargetReport(JSON.stringify(referenceVideo(
  [153,152,144,110,87,94,120,152,157,142,110,68,70,90,110,130,140])),
  {side:"left",referenceTimestamps:{topMs:0,bottomMs:1200}});
const rigs={
  avaturn:"exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb",
  mixamo:"public/motion/assets/phase-e/canonical-avatar.glb"
};
async function rig(file){
  const THREE=await import("three");
  const {GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
  const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)}));
  const data=fs.readFileSync(path.join(__dirname,"..",file));
  return {THREE,avatar:(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene};
}
function snapshot(avatar){
  const values=[];
  avatar.traverse(n=>{if(n.isBone)values.push([n.position.toArray(),n.quaternion.toArray()]);});
  return values;
}

for(const [profile,file] of Object.entries(rigs)){
  test(profile+" reconstructs recorded motion with a calibrated side-view torso and preserved timestamps",async()=>{
    const {THREE,avatar}=await rig(file);
    // Exercise local/world conversion under a rotated parent.
    avatar.rotation.y=.45;
    avatar.updateWorldMatrix(true,true);
    const body=calibrateBodyFrame(THREE,avatar,{restPoseValid:true});
    const hips=avatar.getObjectByName(body.canonicalMap.Hips),before=snapshot(avatar);
    const plan=recordings();
    assert.deepEqual(plan.frames[0].landmarkConfidence.elbow,{detector:.99,tracking:.99});
    const out=compile(THREE,plan,avatar,profile,"down");
    assert.equal(out.status,"ready",JSON.stringify(out.diagnostics));
    assert.deepEqual(snapshot(avatar),before);
    assert.equal(out.diagnostics.acceptedFrameCount,plan.frameCount);
    assert.equal(out.diagnostics.animationEligible,false);
    assert.equal(out.diagnostics.contactSolvingStatus,"inferred_palm_anchor_bounded");
    assert.ok(out.diagnostics.palm.fingerTracks>0);
    assert.ok(out.diagnostics.palm.maximumNormalErrorDegrees<.1);
    assert.ok(out.diagnostics.palm.maximumRootCorrectionWorldUnits>0);
    assert.ok(out.diagnostics.palm.maximumRootCorrectionWorldUnits<=body.torsoScaleWorld*.18+1e-9);
    assert.equal(out.diagnostics.temporalValidationStatus,"sampled_skeleton_passed");
    assert.ok(out.diagnostics.interpolationSampleCount>0);
    assert.equal(out.diagnostics.trackCount,5+out.diagnostics.palm.fingerTracks);
    assert.ok(out.clip.tracks.every(track=>track.times.every((t,i)=>Math.abs(t-plan.frames[i].elapsedMs/1000)<1e-6)));
    const support=calibrateSupportReferences(THREE,avatar,{restPoseValid:true}).references.left_hand;
    const wrist=avatar.getObjectByName(support.nativeName);
    const mixer=new THREE.AnimationMixer(avatar);
    mixer.clipAction(out.clip).play();
    mixer.update(0);
    const rotation=hips.getWorldQuaternion(new THREE.Quaternion());
    const vec=p=>new THREE.Vector3(p.x,p.y,p.z);
    assert.ok(vec(body.hipsLocalBasis.y).applyQuaternion(rotation).distanceTo(new THREE.Vector3(1,0,0))<1e-5);
    assert.ok(vec(body.hipsLocalBasis.z).applyQuaternion(rotation).distanceTo(new THREE.Vector3(0,-1,0))<1e-5);
    const elbow=avatar.getObjectByName(body.canonicalMap.LeftForeArm);
    const opening=elbow.quaternion.clone();
    mixer.update(.6);
    assert.ok(elbow.quaternion.angleTo(opening)>.1);
    const normal=vec(support.normalBoneLocal).applyQuaternion(wrist.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(normal.angleTo(new THREE.Vector3(0,-1,0))<.02);
    mixer.stopAllAction();

    const upright=recordings();
    for(const frame of upright.frames)frame.segments.torso.direction={x:0,y:1,z:0};
    const uprightOut=compile(THREE,upright,avatar,profile,"left");
    assert.equal(uprightOut.status,"ready",JSON.stringify(uprightOut.diagnostics));
    mixer.clipAction(uprightOut.clip).play();
    mixer.update(0);
    const standing=hips.getWorldQuaternion(new THREE.Quaternion());
    assert.ok(vec(body.hipsLocalBasis.y).applyQuaternion(standing).distanceTo(new THREE.Vector3(0,1,0))<1e-5);
    assert.ok(vec(body.hipsLocalBasis.z).applyQuaternion(standing).distanceTo(new THREE.Vector3(-1,0,0))<1e-5);
  });
}

test("rejects a timed discontinuity, records the first source failure and restores the entire rig",async()=>{
  const {THREE,avatar}=await rig(rigs.avaturn),before=snapshot(avatar),plan=recordings();
  plan.frames[1].rootTarget={x:3,y:0,z:0};
  const out=compile(THREE,plan,avatar,"avaturn","down");
  assert.equal(out.code,"POSE_SEQUENCE_ROOT_DISCONTINUITY");
  assert.equal(out.diagnostics.firstFailure.timestampMs,plan.frames[1].timestampMs);
  assert.equal(out.diagnostics.acceptedFrameCount,1);
  assert.equal(out.diagnostics.rejectedFrameCount,1);
  assert.equal(out.diagnostics.unprocessedFrameCount,plan.frameCount-2);
  assert.equal(out.diagnostics.trackCount,0);
  assert.equal(out.clip,undefined);
  assert.deepEqual(snapshot(avatar),before);
});

test("a straight observed knee uses the calibrated side-view plane on the opposite anatomical side",async()=>{
  const {THREE,avatar}=await rig(rigs.avaturn),plan=recordings();
  plan.selectedSide="right";
  for(const frame of plan.frames){
    for(const limb of Object.values(frame.segments))if(limb)limb.direction.x*=-1;
    frame.rootTarget.x*=-1;
    frame.segments.thigh={direction:{x:1,y:0,z:0}};
    frame.segments.lowerLeg={direction:{x:1,y:0,z:0}};
  }
  const out=compile(THREE,plan,avatar,"avaturn","down");
  assert.equal(out.status,"ready",JSON.stringify(out.diagnostics));
  assert.equal(out.diagnostics.hingePlaneSources.right_knee,"calibrated_side_view_prior");
  assert.equal(out.diagnostics.cameraFacingSide,"left");
  assert.equal(out.diagnostics.observedLegBound,true);
  assert.equal(out.diagnostics.trackCount,7+out.diagnostics.palm.fingerTracks);
});

test("side-view squat uses its own qualified phases and the same calibrated renderer tracks",async()=>{
  const take=sideViewSquatVideo();
  const plan=planarTargetReport(JSON.stringify(take),{exerciseId:"bodyweight_squat"});
  assert.equal(plan.exerciseId,"bodyweight_squat");
  assert.equal(plan.selectedSide,"left");
  assert.ok(plan.frames.some(f=>f.kneeAngleDegrees<120));
  assert.ok(plan.frames.every(f=>f.segments.forearm===null&&f.landmarkConfidence.knee.detector===.99));
  for(const [profile,file] of Object.entries(rigs)){
    const {THREE,avatar}=await rig(file);
    const out=compile(THREE,plan,avatar,profile,"left");
    assert.equal(out.status,"ready",JSON.stringify(out.diagnostics));
    assert.equal(out.diagnostics.temporalValidationStatus,"sampled_skeleton_passed");
    assert.equal(out.diagnostics.trackCount,4);
    assert.ok(out.diagnostics.drivenBones.some(name=>name.endsWith("LeftLeg")));
    assert.equal(out.diagnostics.palm,undefined);
    assert.equal(out.diagnostics.acceptedFrameCount,plan.frameCount);
  }
  take.frames[8].quality.usable=false;
  assert.throws(()=>planarTargetReport(JSON.stringify(take),{exerciseId:"bodyweight_squat"}),/complete_side_view_squat_required/);
});

test("a moving wrist keeps the inferred palm orientation without anchoring the root",async()=>{
  const {THREE,avatar}=await rig(rigs.avaturn),plan=recordings();
  plan.contactDiagnostics.wrist.maxProjectedDisplacement=.2;
  const out=compile(THREE,plan,avatar,"avaturn","down");
  assert.equal(out.status,"ready",JSON.stringify(out.diagnostics));
  assert.equal(out.diagnostics.contactSolvingStatus,"palm_orientation_only");
  assert.equal(out.diagnostics.palm.maximumRootCorrectionWorldUnits,0);
});

test("small directional jitter is damped without moving source keys or the bottom reversal",async()=>{
  const {THREE,avatar}=await rig(rigs.avaturn),plan=recordings();
  const source=plan.frames[2],start=source.timestampMs;
  plan.frames=Array.from({length:9},(_,i)=>{
    const frame=structuredClone(source),theta=i%2?Math.PI/90:0;
    frame.segments.torso.direction={x:Math.cos(theta),y:Math.sin(theta),z:0};
    return {...frame,timestampMs:start+i*100,elapsedMs:i*100};
  });
  plan.frameCount=9;plan.durationMs=800;plan.phaseAnchors.bottomExtremumMs=300;
  const smoothed=compile(THREE,plan,avatar,"avaturn","down");
  assert.equal(smoothed.status,"ready",JSON.stringify(smoothed.diagnostics));
  assert.ok(smoothed.diagnostics.smoothing.adjustedDirections>0);
  assert.ok(smoothed.diagnostics.smoothing.maximumChangeDegrees<3);
  const unsmoothed=compile(THREE,{...plan,frames:plan.frames.map((f,i)=>({...f,timestampMs:f.timestampMs+i*40,
    elapsedMs:f.elapsedMs+i*40})),durationMs:1120},avatar,"avaturn","down");
  assert.equal(unsmoothed.status,"ready",JSON.stringify(unsmoothed.diagnostics));
  assert.deepEqual(smoothed.clip.tracks[0].values.slice(12,16),unsmoothed.clip.tracks[0].values.slice(12,16));
  assert.ok(smoothed.clip.tracks.every(track=>track.times.every((t,i)=>Math.abs(t-i/10)<1e-6)));
});

test("a full minute retains several different reps, stillness and a tracking gap on the original clock",async()=>{
  const {THREE,avatar}=await rig(rigs.avaturn),before=snapshot(avatar);
  const plan=fullAttemptTargetReport(JSON.stringify(fullMinuteVideo()));
  const out=await compileAttempt(THREE,plan,avatar,"avaturn");
  assert.equal(out.status,"ready",JSON.stringify(out.diagnostics));
  assert.equal(out.clip.duration,60);
  assert.ok(out.diagnostics.timelineCoverageMs>=58000,JSON.stringify(out.diagnostics));
  assert.equal(out.diagnostics.acceptedFrameCount,591);
  assert.equal(out.diagnostics.rejectedFrameCount,9);
  assert.deepEqual(out.diagnostics.timelineRanges,[{startMs:0,endMs:29900},{startMs:30900,endMs:59900}]);
  assert.ok(out.clip.tracks.every(track=>track.times.at(-1)>59&&track.times.every((time,i)=>!i||time>track.times[i-1])));
  const foreArm=avatar.getObjectByName("LeftForeArm");
  const arm=out.clip.tracks.find(t=>t.name===foreArm.uuid+".quaternion").createInterpolant();
  const pose=t=>new THREE.Quaternion().fromArray(arm.evaluate(t));
  assert.ok(pose(14.3).angleTo(pose(19.5))<.002,"the early pause stays still");
  assert.ok(pose(20).angleTo(pose(21.3))>.3,"the later rep occurs at its recorded time");
  assert.ok(pose(56.5).angleTo(pose(58.1))>.3,"the last rep occurs near the end");
  assert.deepEqual(snapshot(avatar),before);

  const clean=await compileAttempt(THREE,fullAttemptTargetReport(JSON.stringify(fullMinuteVideo({lostTracking:false}))),avatar,"avaturn");
  assert.equal(clean.status,"ready",JSON.stringify(clean.diagnostics));
  assert.equal(clean.diagnostics.acceptedFrameCount,600);
  assert.deepEqual(clean.diagnostics.timelineRanges,[{startMs:0,endMs:59900}]);
  assert.equal(clean.clip.duration,60);
});

test("variable-duration prone replay preserves the selected clock without competition identity",async()=>{
  const {THREE,avatar}=await rig(rigs.avaturn),before=snapshot(avatar);
  for(const durationMs of [3000,10000,25000,45000,59800,60000]){
    const take=fullMinuteVideo({durationMs,fullAttempt:false,lostTracking:false});
    const plan=continuousTargetReport(JSON.stringify(take));
    assert.equal(plan.replayKind,"continuous_prone_v1");
    assert.equal(plan.attemptKind,undefined);
    assert.equal(plan.durationMs,durationMs);
    const out=await compileAttempt(THREE,plan,avatar,"avaturn");
    assert.equal(out.status,"ready",JSON.stringify(out.diagnostics));
    assert.equal(out.clip.duration,durationMs/1000);
    assert.equal(out.diagnostics.officialScoring,false);
    assert.equal(out.diagnostics.animationEligible,false);
    assert.ok(out.diagnostics.timelineCoverageMs>=durationMs-1000);
    assert.deepEqual(snapshot(avatar),before);
  }
});

test("full minute assembly cancels between windows and leaves the rig unchanged",async()=>{
  const {THREE,avatar}=await rig(rigs.avaturn),before=snapshot(avatar);
  const plan=fullAttemptTargetReport(JSON.stringify(fullMinuteVideo()));
  let canceled=false;
  const out=await compileAttempt(THREE,plan,avatar,"avaturn",{isCanceled:()=>canceled,yieldTask:()=>{canceled=true;}});
  assert.equal(out.code,"FULL_ATTEMPT_CANCELED");
  assert.equal(out.clip,undefined);
  assert.deepEqual(snapshot(avatar),before);
});
