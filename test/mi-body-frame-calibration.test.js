"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const C=require("../public/motion/personal-avatar-compatibility");
async function synthetic(){
 const T=await import("three"),avatar=new T.Group(),nodes={},map={};
 const offsets={Hips:[0,1,0],Spine:[0,.2,0],Spine1:[0,.2,0],Spine2:[0,.2,0],Neck:[0,.1,0],Head:[0,.1,0]};
 for(const side of ["Left","Right"]){
  const sign=side==="Left"?1:-1;
  Object.assign(offsets,{[side+"Shoulder"]:[sign*.12,0,0],[side+"Arm"]:[sign*.12,0,0],[side+"ForeArm"]:[sign*.3,0,0],[side+"Hand"]:[sign*.25,0,0],[side+"UpLeg"]:[sign*.12,-.05,0],[side+"Leg"]:[0,-.45,0],[side+"Foot"]:[0,-.45,0]});
 }
 for(const id of C.REQUIRED_CANONICAL_JOINTS){const n=new T.Bone();n.name=id;n.position.fromArray(offsets[id]);nodes[id]=n;map[id]=id;(nodes[C.PARENTS[id][0]]||avatar).add(n);}
 for(const side of ["Left","Right"]){const n=new T.Bone();n.name=side+"ToeBase";n.position.set(0,-.03,.12);nodes[n.name]=n;nodes[side+"Foot"].add(n);}
 // The canonical ordering places each parent before its child.
 return {T,avatar,nodes,map};
}
function vector(T,p){return new T.Vector3(p.x,p.y,p.z);}
function checkFrame(T,r){
 const {x,y,z}=r.worldBasis,a=vector(T,x),b=vector(T,y),c=vector(T,z);
 for(const v of [a,b,c])assert.ok(Math.abs(v.length()-1)<1e-6);
 for(const d of [a.dot(b),a.dot(c),b.dot(c)])assert.ok(Math.abs(d)<1e-6);
 assert.ok(a.clone().cross(b).distanceTo(c)<1e-6);
 assert.equal(r.anatomicalAxesQualified,false);assert.equal(r.animationEligible,false);
}
test("body frame is right-handed and follows rig rotation, not global axes",async()=>{
 const {T,avatar}=await synthetic();
 const base=C.calibrateBodyFrame(T,avatar,{restPoseValid:true});
 assert.equal(base.status,"ready",JSON.stringify(base));checkFrame(T,base);
 const q=new T.Quaternion().setFromEuler(new T.Euler(.5,-.7,.9));
 avatar.quaternion.copy(q);avatar.position.set(3,-1,2);avatar.scale.setScalar(2);
 const result=C.calibrateBodyFrame(T,avatar,{restPoseValid:true});assert.equal(result.status,"ready",JSON.stringify(result));checkFrame(T,result);
 for(const axis of ["x","y","z"]){assert.ok(vector(T,base.worldBasis[axis]).applyQuaternion(q).distanceTo(vector(T,result.worldBasis[axis]))<1e-6);assert.ok(vector(T,base.hipsLocalBasis[axis]).distanceTo(vector(T,result.hipsLocalBasis[axis]))<1e-6);}
 assert.ok(Math.abs(result.torsoScaleWorld/base.torsoScaleWorld-2)<1e-6);
});
test("missing toe evidence is candidate only; mirrored labels and transforms fail closed",async()=>{
 const {T,avatar,nodes,map}=await synthetic();
 nodes.LeftFoot.remove(nodes.LeftToeBase);
 let out=C.calibrateBodyFrame(T,avatar,{restPoseValid:true});
 assert.equal(out.status,"candidate");assert.equal(out.bodyFrameQualified,false);
 nodes.LeftFoot.add(nodes.LeftToeBase);
 const swapped={...map};for(const id of Object.keys(map)){if(id.startsWith("Left"))swapped[id]=map[id.replace("Left","Right")];else if(id.startsWith("Right"))swapped[id]=map[id.replace("Right","Left")];}
 assert.equal(C.qualifyCanonicalRig(avatar,swapped).status,"ready");
 out=C.calibrateBodyFrame(T,avatar,{restPoseValid:true,canonicalMap:swapped,toeMap:{LeftToeBase:"RightToeBase",RightToeBase:"LeftToeBase"}});
 assert.equal(out.code,"BODY_FORWARD_LATERALITY_CONFLICT");
 avatar.scale.x=-1;assert.equal(C.calibrateBodyFrame(T,avatar,{restPoseValid:true}).code,"RIG_TRANSFORM_INVALID");
});
test("calibration rejects unqualified rest input, conflicting or degenerate references and custom missing toe mappings",async()=>{
 const {T,avatar,nodes}=await synthetic();
 assert.equal(C.calibrateBodyFrame(T,avatar).code,"REST_FRAME_INPUT_REQUIRED");
 nodes.LeftToeBase.position.set(0,0,-.1);
 assert.equal(C.calibrateBodyFrame(T,avatar,{restPoseValid:true}).code,"BODY_FORWARD_LATERALITY_CONFLICT");
 nodes.LeftToeBase.position.set(0,-.1,0);
 assert.equal(C.calibrateBodyFrame(T,avatar,{restPoseValid:true}).code,"FORWARD_REFERENCE_DEGENERATE");
 nodes.LeftToeBase.position.set(0,0,.1);
 assert.equal(C.calibrateBodyFrame(T,avatar,{restPoseValid:true,toeMap:{LeftToeBase:"absent",RightToeBase:"RightToeBase"}}).code,"FORWARD_REFERENCE_MISSING");
 nodes.LeftArm.position.x=-.5;
 assert.equal(C.calibrateBodyFrame(T,avatar,{restPoseValid:true}).code,"BODY_LATERAL_INCONSISTENT");
});
test("shipped Avaturn and Mixamo body frames are inventoried without modifying rest transforms",async()=>{
 const T=await import("three"),{GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)})),data=fs.readFileSync(path.join(__dirname,"..",rel));
  const avatar=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene;
  const snapshot=()=>{const values=[];avatar.traverse(n=>{if(n.isBone)values.push([n.name,n.position.toArray(),n.quaternion.toArray(),n.scale.toArray()]);});return values;};
  const before=snapshot(),out=C.calibrateBodyFrame(T,avatar,{restPoseValid:true});
  assert.ok(["ready","candidate"].includes(out.status),rel+" "+JSON.stringify(out));checkFrame(T,out);
  assert.deepEqual(snapshot(),before);
  console.log("BODY_FRAME",rel,JSON.stringify({status:out.status,basis:out.worldBasis,evidence:out.forwardEvidence,missing:out.missingForwardReferences}));
 }
});

function checkJointReferences(T,avatar,out){
 assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.referenceFrameCount,12);
 assert.equal(out.referenceFramesQualified,true);assert.equal(out.anatomicalAxesQualified,false);assert.equal(out.animationEligible,false);
 for(const [id,frame] of Object.entries(out.frames)){
  const n=avatar.getObjectByName(frame.nativeName),child=avatar.getObjectByName(frame.childNativeName);
  assert.ok(n&&child);assert.equal(frame.childCanonicalId,C.JOINT_REFERENCE_SEGMENTS[id]);
  const dir=child.getWorldPosition(new T.Vector3()).sub(n.getWorldPosition(new T.Vector3())).normalize();
  assert.ok(dir.distanceTo(vector(T,frame.worldBasis.y))<1e-6,id+" longitudinal direction");
  const q=n.getWorldQuaternion(new T.Quaternion()).normalize();
  for(const basis of [frame.worldBasis,frame.boneLocalBasis]){
   const x=vector(T,basis.x),y=vector(T,basis.y),z=vector(T,basis.z);
   for(const v of [x,y,z])assert.ok(Math.abs(v.length()-1)<1e-6);
   assert.ok(Math.max(Math.abs(x.dot(y)),Math.abs(x.dot(z)),Math.abs(y.dot(z)))<1e-6);
   assert.ok(x.clone().cross(y).distanceTo(z)<1e-6);
  }
  for(const k of ["x","y","z"])assert.ok(vector(T,frame.boneLocalBasis[k]).applyQuaternion(q).distanceTo(vector(T,frame.worldBasis[k]))<1e-6,id+" "+k);
  assert.equal(frame.hingeDirectionQualified,false);assert.equal(frame.limitsQualified,false);
  assert.deepEqual(frame.restLocalQuaternion,n.quaternion.toArray());
 }
}
test("joint reference frames preserve rig-local direction under world rotation and scale",async()=>{
 const {T,avatar}=await synthetic();
 const a=C.calibrateJointReferenceFrames(T,avatar,{restPoseValid:true});checkJointReferences(T,avatar,a);
 avatar.position.set(-3,2,1);avatar.rotation.set(.4,.7,-.8);avatar.scale.setScalar(3);
 const b=C.calibrateJointReferenceFrames(T,avatar,{restPoseValid:true});checkJointReferences(T,avatar,b);
 for(const id of Object.keys(a.frames)){
  for(const k of ["x","y","z"])assert.ok(vector(T,a.frames[id].boneLocalBasis[k]).distanceTo(vector(T,b.frames[id].boneLocalBasis[k]))<1e-6);
  assert.ok(Math.abs(b.frames[id].lengthWorld/a.frames[id].lengthWorld-3)<1e-6);
 }
});
test("custom native names remain translated by canonical mapping",async()=>{
 const {T,avatar,nodes,map}=await synthetic();
 const toeMap={};
 for(const id of Object.keys(nodes)){nodes[id].name="custom_"+id;if(id in map)map[id]=nodes[id].name;else toeMap[id]=nodes[id].name;}
 const out=C.calibrateJointReferenceFrames(T,avatar,{restPoseValid:true,canonicalMap:map,toeMap});checkJointReferences(T,avatar,out);
 assert.equal(out.frames.LeftLeg.nativeName,"custom_LeftLeg");
});
test("reject unqualified body frame, zero-length segment and nonrigid joint transform",async()=>{
 const {T,avatar,nodes}=await synthetic();
 assert.equal(C.calibrateJointReferenceFrames(T,avatar).code,"BODY_FRAME_NOT_QUALIFIED");
 nodes.LeftFoot.remove(nodes.LeftToeBase);
 assert.equal(C.calibrateJointReferenceFrames(T,avatar,{restPoseValid:true}).code,"BODY_FRAME_NOT_QUALIFIED");
 nodes.LeftFoot.add(nodes.LeftToeBase);
 const saved=nodes.LeftHand.position.clone();nodes.LeftHand.position.set(0,0,0);
 assert.equal(C.calibrateJointReferenceFrames(T,avatar,{restPoseValid:true}).code,"JOINT_REFERENCE_SEGMENT_DEGENERATE");
 nodes.LeftHand.position.copy(saved);nodes.LeftForeArm.scale.set(1.2,1,1);
 assert.equal(C.calibrateJointReferenceFrames(T,avatar,{restPoseValid:true}).code,"JOINT_REFERENCE_TRANSFORM_NONRIGID");
});
test("near-parallel segment uses stable secondary body reference rather than a degenerate basis",async()=>{
 const {T,avatar,nodes}=await synthetic();nodes.LeftForeArm.position.set(0,0,.3);
 const out=C.calibrateJointReferenceFrames(T,avatar,{restPoseValid:true});checkJointReferences(T,avatar,out);
 assert.equal(out.frames.LeftArm.reference,"up");
});
test("actual Avaturn and Mixamo geometric joint reference frames preserve original skeleton",async()=>{
 const T=await import("three"),{GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)})),data=fs.readFileSync(path.join(__dirname,"..",rel));
  const avatar=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene;
  const snapshot=()=>{const v=[];avatar.traverse(n=>{if(n.isBone)v.push([n.name,n.position.toArray(),n.quaternion.toArray(),n.scale.toArray()]);});return v;};
  const before=snapshot(),out=C.calibrateJointReferenceFrames(T,avatar,{restPoseValid:true});
  checkJointReferences(T,avatar,out);assert.deepEqual(snapshot(),before);
  console.log("JOINT_REFERENCE_FRAMES",rel,out.referenceFrameCount,JSON.stringify(Object.fromEntries(Object.entries(out.frames).map(([id,f])=>[id,{nativeName:f.nativeName,reference:f.reference}]))));
 }
});

function checkSignedHinges(T,avatar,out){
 assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.signedHingeReferenceCount,4);
 assert.equal(out.signedHingeReferencesQualified,true);assert.equal(out.anatomicalAxesQualified,false);assert.equal(out.animationEligible,false);
 for(const [semantic,frame] of Object.entries(out.axes)){
  const n=avatar.getObjectByName(frame.nativeName),child=avatar.getObjectByName(out.canonicalMap[frame.childCanonicalId]);
  const q=n.quaternion.clone(),worldQ=n.getWorldQuaternion(new T.Quaternion()).normalize();
  const axis=vector(T,frame.positiveAxisBoneLocal),distal=vector(T,frame.distalDirectionBoneLocal);
  assert.ok(Math.abs(axis.length()-1)<1e-6);assert.ok(Math.abs(axis.dot(distal))<1e-6);
  assert.ok(axis.clone().applyQuaternion(worldQ).distanceTo(vector(T,frame.positiveAxisWorld))<1e-6);
  const dir=()=>child.getWorldPosition(new T.Vector3()).sub(n.getWorldPosition(new T.Vector3())).normalize();
  const initial=dir(),tangent=vector(T,frame.positiveFlexionTangentWorld),angle=.2;
  try{
   for(const sign of [1,-1]){
    n.quaternion.copy(q).multiply(new T.Quaternion().setFromAxisAngle(axis,angle*sign));avatar.updateMatrixWorld(true);
    const actual=dir(),expected=initial.clone().applyAxisAngle(vector(T,frame.positiveAxisWorld),angle*sign);
    assert.ok(actual.distanceTo(expected)<1e-5,semantic+" rig-local rotation");
    assert.ok(actual.dot(tangent)*sign>.19,semantic+" signed tangent");
   }
  }finally{n.quaternion.copy(q);avatar.updateMatrixWorld(true);}
  assert.equal(frame.clinicalAxisVerified,false);assert.equal(frame.limitsQualified,false);
 }
}
test("signed hinge convention differentiates anterior elbow from posterior knee movement bilaterally",async()=>{
 const {T,avatar}=await synthetic(),out=C.calibrateSignedHingeAxes(T,avatar,{restPoseValid:true});
 checkSignedHinges(T,avatar,out);
 const forward=vector(T,C.calibrateBodyFrame(T,avatar,{restPoseValid:true}).worldBasis.z);
 for(const [id,f] of Object.entries(out.axes)){
  const alignment=vector(T,f.positiveFlexionTangentWorld).dot(forward);
  assert.ok(id.endsWith("elbow")?alignment>.95:alignment<-.95,id);
  assert.ok(Math.abs(f.signedRestPlaneOffsetDegrees)<1e-6);
 }
 avatar.rotation.set(.4,-.6,.8);avatar.scale.setScalar(2);
 const rotated=C.calibrateSignedHingeAxes(T,avatar,{restPoseValid:true});
 checkSignedHinges(T,avatar,rotated);
 for(const id of Object.keys(out.axes))assert.ok(vector(T,out.axes[id].positiveAxisBoneLocal).distanceTo(vector(T,rotated.axes[id].positiveAxisBoneLocal))<1e-6);
});
test("signed hinge calibration rejects unsupported rest geometry and unqualified mapping",async()=>{
 const {T,avatar,nodes}=await synthetic();
 assert.equal(C.calibrateSignedHingeAxes(T,avatar).code,"JOINT_REFERENCE_FRAMES_NOT_QUALIFIED");
 nodes.LeftHand.position.set(0,0,.25);
 assert.equal(C.calibrateSignedHingeAxes(T,avatar,{restPoseValid:true}).code,"HINGE_REST_NOT_NEAR_EXTENDED");
 nodes.LeftHand.position.set(.25,0,0);
 nodes.LeftFoot.position.set(.2,-.4,0);
 assert.equal(C.calibrateSignedHingeAxes(T,avatar,{restPoseValid:true}).code,"HINGE_REST_PLANE_INCONSISTENT");
});
test("actual Avaturn and Mixamo signed hinge perturbations preserve rest transforms",async()=>{
 const T=await import("three"),{GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)})),data=fs.readFileSync(path.join(__dirname,"..",rel));
  const avatar=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene;
  const snapshot=()=>{const v=[];avatar.traverse(n=>{if(n.isBone)v.push([n.name,n.position.toArray(),n.quaternion.toArray(),n.scale.toArray()]);});return v;};
  const before=snapshot(),out=C.calibrateSignedHingeAxes(T,avatar,{restPoseValid:true});
  checkSignedHinges(T,avatar,out);assert.deepEqual(snapshot(),before);
  console.log("SIGNED_HINGE_REFERENCES",rel,out.signedHingeReferenceCount,JSON.stringify(Object.fromEntries(Object.entries(out.axes).map(([id,f])=>[id,{nativeName:f.nativeName,restAngle:f.restSegmentAngleDegrees,offset:f.signedRestPlaneOffsetDegrees}]))));
 }
});
