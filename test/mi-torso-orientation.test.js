"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const Adapter=require("../public/motion/motion-lab-intelligence-adapter");
const Compat=require("../public/motion/personal-avatar-compatibility");
const X={x:1,y:0,z:0},Y={x:0,y:1,z:0},Z={x:0,y:0,z:1};
const basis={bodyFrameQualified:true,convention:"x_anatomical_left_y_up_z_forward",hipsLocalBasis:{x:X,y:Y,z:Z}};
const identity=[0,0,0,1];
const target=(up,forward)=>({upDirection:up,upProvenance:"observed_projected_direction",forwardDirection:forward,forwardProvenance:"declared_posture_prior"});
const poses=[
 ["upright",Y,Z],
 ["prone",{x:-1,y:0,z:0},{x:0,y:-1,z:0}],
 ["supine",{x:-1,y:0,z:0},Y],
 ["inclined",{x:-Math.SQRT1_2,y:Math.SQRT1_2,z:0},{x:-Math.SQRT1_2,y:-Math.SQRT1_2,z:0}],
 ["inverted",{x:0,y:-1,z:0},Z]
];
function vec(T,p){return new T.Vector3(p.x,p.y,p.z);}
function check(T,out,body,parent,up,forward){
 assert.equal(out.status,"ready",JSON.stringify(out));
 const q=new T.Quaternion().fromArray(out.worldQuaternion),local=new T.Quaternion().fromArray(out.localQuaternion);
 const composed=new T.Quaternion().fromArray(parent).multiply(local);
 assert.ok(Math.abs(composed.dot(q))>1-1e-8);
 assert.ok(vec(T,body.hipsLocalBasis.y).applyQuaternion(q).distanceTo(vec(T,up))<1e-5);
 assert.ok(vec(T,body.hipsLocalBasis.z).applyQuaternion(q).distanceTo(vec(T,forward))<1e-5);
 assert.equal(out.axialTwistObserved,false);assert.equal(out.orientationInferred,true);
 assert.equal(out.animationEligible,false);assert.equal(out.fullBodyPoseVerified,false);
}
test("signed forward prior differentiates prone and supine with identical longitudinal observations",async()=>{
 const T=await import("three");
 const a=Adapter.solveTorsoOrientation(T,basis,target(poses[1][1],poses[1][2]),identity),b=Adapter.solveTorsoOrientation(T,basis,target(poses[2][1],poses[2][2]),identity);
 check(T,a,basis,identity,poses[1][1],poses[1][2]);check(T,b,basis,identity,poses[2][1],poses[2][2]);
 assert.ok(Math.abs(new T.Quaternion().fromArray(a.worldQuaternion).dot(new T.Quaternion().fromArray(b.worldQuaternion)))<1e-6);
});
test("all posture directions produce proper rig-local rotation under arbitrary parent orientation",async()=>{
 const T=await import("three"),parent=new T.Quaternion().setFromEuler(new T.Euler(.37,-.82,.51)).toArray();
 for(const [,up,forward] of poses)check(T,Adapter.solveTorsoOrientation(T,basis,target(up,forward),parent),basis,parent,up,forward);
});
test("one projected torso line without a forward prior remains unresolved",async()=>{
 const T=await import("three");
 assert.equal(Adapter.solveTorsoOrientation(T,basis,{upDirection:Y,upProvenance:"observed_projected_direction"},identity).code,"TORSO_AXIAL_ORIENTATION_UNRESOLVED");
 assert.equal(Adapter.solveTorsoOrientation(T,basis,{...target(Y,Z),forwardProvenance:"observed_from_single_side"},identity).code,"TORSO_FORWARD_EVIDENCE_INVALID");
});
test("reject inconsistent axes, reflected body basis, nonunit input and invalid parent rotation",async()=>{
 const T=await import("three"),solve=(body,t,p=identity)=>Adapter.solveTorsoOrientation(T,body,t,p);
 assert.equal(solve(basis,target(Y,Y)).code,"TORSO_FORWARD_CONFLICT");
 assert.equal(solve(basis,target({x:0,y:2,z:0},Z)).code,"TORSO_LONGITUDINAL_DIRECTION_INVALID");
 assert.equal(solve(basis,target(Z,X)).code,"TORSO_PROJECTED_DIRECTION_INVALID");
 assert.equal(solve({...basis,hipsLocalBasis:{x:X,y:Y,z:{x:0,y:0,z:-1}}},target(Y,Z)).code,"TORSO_LOCAL_BASIS_INVALID");
 assert.equal(solve(basis,target(Y,Z),[0,0,0,0]).code,"TORSO_PARENT_ROTATION_INVALID");
});
test("actual Avaturn and Mixamo rest calibration yields correct root facing under rotated parent",async()=>{
 const T=await import("three"),{GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)})),data=fs.readFileSync(path.join(__dirname,"..",rel));
  const avatar=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene;
  const parent=new T.Group();parent.rotation.set(.4,-.2,.8);parent.add(avatar);parent.updateMatrixWorld(true);
  const body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});assert.equal(body.status,"ready",JSON.stringify(body));
  const root=avatar.getObjectByName(body.canonicalMap.Hips),before=root.quaternion.toArray();
  const parentQ=root.parent.getWorldQuaternion(new T.Quaternion()).normalize().toArray();
  for(const [,up,forward] of poses){
   const out=Adapter.solveTorsoOrientation(T,body,target(up,forward),parentQ);check(T,out,body,parentQ,up,forward);
   assert.deepEqual(root.quaternion.toArray(),before);
   try{root.quaternion.fromArray(out.localQuaternion);parent.updateMatrixWorld(true);const actual=root.getWorldQuaternion(new T.Quaternion()).normalize();assert.ok(vec(T,body.hipsLocalBasis.z).applyQuaternion(actual).distanceTo(vec(T,forward))<1e-5);}
   finally{root.quaternion.fromArray(before);parent.updateMatrixWorld(true);}
  }
  console.log("TORSO_ORIENTATION_FIXTURE",rel,"5/5 declared posture orientations");
 }
});

const sequencePolicy={source:"synthetic orientation sequence fixture",maxAngularSpeedDegreesPerSecond:180,maxStepDegrees:30,maxGapMs:250};
function sequence(angles=[0,10,20,30],gap=100){
 return angles.map((a,i)=>{
  const rad=a*Math.PI/180;
  return {elapsedMs:i*gap,forwardEvidenceId:"declared-fixture-1",target:target({x:-Math.sin(rad),y:Math.cos(rad),z:0},{x:0,y:0,z:1})};
 });
}
test("continuous timestamped orientation preserves targets and evidence without modifying input",async()=>{
 const T=await import("three"),frames=sequence(),before=JSON.stringify(frames);
 const out=Adapter.qualifyTorsoOrientationSequence(T,basis,frames,identity,sequencePolicy);
 assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.frameCount,4);assert.equal(out.durationMs,300);
 assert.ok(Math.abs(out.maxStepDegrees-10)<1e-5);assert.ok(Math.abs(out.maxAngularSpeedDegreesPerSecond-100)<1e-4);
 assert.equal(out.orientationSequenceQualified,true);assert.equal(out.interpolationQualified,false);assert.equal(out.animationEligible,false);
 assert.deepEqual(out.evidenceIds,["declared-fixture-1"]);assert.equal(JSON.stringify(frames),before);
 for(let i=0;i<frames.length;i++){
  check(T,{...out.frames[i],status:"ready",axialTwistObserved:false,orientationInferred:true,animationEligible:false,fullBodyPoseVerified:false},basis,identity,frames[i].target.upDirection,frames[i].target.forwardDirection);
  if(i)assert.ok(new T.Quaternion().fromArray(out.frames[i-1].localQuaternion).dot(new T.Quaternion().fromArray(out.frames[i].localQuaternion))>=0);
 }
});
test("quaternion sign changes at orientation wrap do not create false discontinuities",async()=>{
 const T=await import("three"),frames=sequence([170,175,180,185,190]);
 const out=Adapter.qualifyTorsoOrientationSequence(T,basis,frames,identity,sequencePolicy);
 assert.equal(out.status,"ready",JSON.stringify(out));assert.ok(Math.abs(out.maxStepDegrees-5)<1e-5);
 for(let i=1;i<out.frames.length;i++)assert.ok(new T.Quaternion().fromArray(out.frames[i-1].worldQuaternion).dot(new T.Quaternion().fromArray(out.frames[i].worldQuaternion))>0);
});
test("unsupported prone-to-supine flip with unchanged longitudinal direction is rejected",async()=>{
 const T=await import("three"),frames=[{elapsedMs:0,forwardEvidenceId:"fixture",target:target(poses[1][1],poses[1][2])},{elapsedMs:100,forwardEvidenceId:"fixture",target:target(poses[2][1],poses[2][2])}];
 const out=Adapter.qualifyTorsoOrientationSequence(T,basis,frames,identity,sequencePolicy);
 assert.equal(out.code,"TORSO_SEQUENCE_ROTATION_DISCONTINUITY");assert.equal(out.frameIndex,1);
 assert.ok(Math.abs(out.detail.stepDegrees-180)<1e-5);assert.equal(out.frames,undefined);
});
test("orientation sequence rejects missing evidence, changed provenance, gaps and excessive angular velocity",async()=>{
 const T=await import("three"),solve=f=>Adapter.qualifyTorsoOrientationSequence(T,basis,f,identity,sequencePolicy);
 let f=sequence();delete f[1].target.forwardDirection;assert.equal(solve(f).code,"TORSO_AXIAL_ORIENTATION_UNRESOLVED");
 f=sequence();delete f[1].forwardEvidenceId;assert.equal(solve(f).code,"TORSO_SEQUENCE_EVIDENCE_REQUIRED");
 f=sequence();f[1].forwardEvidenceId="different";assert.equal(solve(f).code,"TORSO_SEQUENCE_EVIDENCE_CHANGED");
 f=sequence();f[1].target.forwardProvenance="reviewed_3d_reference";assert.equal(solve(f).code,"TORSO_SEQUENCE_EVIDENCE_CHANGED");
 f=sequence();f[1].elapsedMs=0;assert.equal(solve(f).code,"TORSO_SEQUENCE_TIMESTAMP_INVALID");
 assert.equal(solve(sequence([0,1],300)).code,"TORSO_SEQUENCE_TRACKING_GAP");
 assert.equal(solve(sequence([0,20],50)).code,"TORSO_SEQUENCE_ROTATION_DISCONTINUITY");
 assert.equal(Adapter.qualifyTorsoOrientationSequence(T,basis,sequence(),identity,{...sequencePolicy,maxStepDegrees:180}).code,"TORSO_SEQUENCE_POLICY_INVALID");
});
test("both reference rigs preserve continuous orientation under calibrated fixed parent transforms",async()=>{
 const T=await import("three"),{GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)})),data=fs.readFileSync(path.join(__dirname,"..",rel));
  const avatar=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene;
  const parent=new T.Group();parent.rotation.set(.2,.3,-.4);parent.add(avatar);parent.updateMatrixWorld(true);
  const body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});assert.equal(body.status,"ready");
  const root=avatar.getObjectByName(body.canonicalMap.Hips),before=root.quaternion.toArray(),parentQ=root.parent.getWorldQuaternion(new T.Quaternion()).normalize().toArray();
  const f=sequence([0,10,20,30]),out=Adapter.qualifyTorsoOrientationSequence(T,body,f,parentQ,sequencePolicy);
  assert.equal(out.status,"ready",JSON.stringify(out));assert.ok(Math.abs(out.maxStepDegrees-10)<1e-5);
  assert.deepEqual(root.quaternion.toArray(),before);
  for(const [i,frame] of out.frames.entries()){
   try{root.quaternion.fromArray(frame.localQuaternion);parent.updateMatrixWorld(true);const actual=root.getWorldQuaternion(new T.Quaternion()).normalize();assert.ok(vec(T,body.hipsLocalBasis.y).applyQuaternion(actual).distanceTo(vec(T,f[i].target.upDirection))<1e-5);}
   finally{root.quaternion.fromArray(before);parent.updateMatrixWorld(true);}
  }
  console.log("TORSO_SEQUENCE_FIXTURE",rel,out.frameCount,"qualified orientation samples");
 }
});
