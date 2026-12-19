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
