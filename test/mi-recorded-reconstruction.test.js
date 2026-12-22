"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const test=require("node:test");
const {referenceVideo}=require("./fixtures/mi-cycle-video");
const {planarTargetReport}=require("../public/motion/movement-analysis-report");
const {calibrateBodyFrame}=require("../public/motion/personal-avatar-compatibility");
const {compile}=require("../motion-lab/movement-intelligence/recorded-reconstruction");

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
    assert.equal(out.diagnostics.contactSolvingStatus,"not_run_no_support_evidence");
    assert.equal(out.diagnostics.temporalValidationStatus,"sampled_skeleton_passed");
    assert.ok(out.diagnostics.interpolationSampleCount>0);
    assert.equal(out.diagnostics.trackCount,4);
    assert.ok(out.clip.tracks.every(track=>track.times.every((t,i)=>Math.abs(t-plan.frames[i].elapsedMs/1000)<1e-6)));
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
  assert.equal(out.diagnostics.trackCount,6);
});
