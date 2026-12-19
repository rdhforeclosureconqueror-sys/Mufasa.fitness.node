"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const Core=require("../public/motion/avatar-motion-intelligence-core");
const Compat=require("../public/motion/personal-avatar-compatibility");
const Adapter=require("../public/motion/motion-lab-intelligence-adapter");
const ids=["left_elbow","right_elbow","left_knee","right_knee"];
const policy={coordinateSpace:"rest_relative_hinge_degrees",source:"synthetic engineering fixture only",mode:"project",minDegrees:0,maxDegrees:90,maxOffAxisSwingDegrees:5,maxCorrectionDegrees:15};
const policies=()=>Object.fromEntries(ids.map(id=>[id,{...policy}]));
async function load(rel="exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb"){
 const T=await import("three"),{GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)})),data=fs.readFileSync(path.join(__dirname,"..",rel));
 return {T,avatar:(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene};
}
function setup(T,avatar,p=policies(),extra={}){
 const out=Adapter.createHingeConstraintSession({THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:p,...extra});
 assert.equal(out.status,"ready",JSON.stringify(out));return out;
}
function snapshot(avatar){const out=[];avatar.traverse(n=>{if(n.isBone)out.push([n.name,n.position.toArray(),n.quaternion.toArray(),n.scale.toArray()]);});return out;}
function request(T,session,angles={}){
 return Object.fromEntries(ids.map(id=>{
  const ref=session.calibration.axes[id],a=ref.positiveAxisBoneLocal;
  return [id,new T.Quaternion().fromArray(ref.restLocalQuaternion).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(a.x,a.y,a.z),(angles[id]??30)*Math.PI/180)).toArray()];
 }));
}
function near(a,b){assert.ok(Math.abs(a-b)<1e-5,a+" != "+b);}
test("both shipped avatars accept atomic four-joint application with unchanged dimensions and non-target bones",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),before=snapshot(avatar),session=setup(T,avatar);
  const out=session.apply(request(T,session,{left_elbow:-8,right_knee:98}));
  assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.correctedCount,2);assert.equal(out.contactRevalidated,false);assert.equal(out.animationEligible,false);
  const expected={left_elbow:0,right_elbow:30,left_knee:30,right_knee:90};
  for(const id of ids){const r=session.calibration.axes[id],n=avatar.getObjectByName(r.nativeName);near(Core.measureHingeRotation(r,n.quaternion.toArray()).restRelativeFlexionDegrees,expected[id]);}
  const targetNames=new Set(Object.values(session.calibration.axes).map(r=>r.nativeName));
  for(const [i,row] of snapshot(avatar).entries()){assert.equal(row[0],before[i][0]);assert.deepEqual(row[1],before[i][1]);assert.deepEqual(row[3],before[i][3]);if(!targetNames.has(row[0]))assert.deepEqual(row[2],before[i][2]);}
  assert.equal(session.apply(request(T,session,{left_elbow:10})).status,"ready");
  session.dispose();assert.equal(session.apply(request(T,session)).code,"HINGE_SESSION_DISPOSED");
 }
});
test("preflight rejection is atomic and complete requests are required",async()=>{
 const {T,avatar}=await load(),session=setup(T,avatar),before=snapshot(avatar);
 const bad=request(T,session,{left_elbow:-5,right_knee:150});
 const out=session.apply(bad);assert.equal(out.code,"HINGE_REQUEST_REJECTED");assert.equal(out.applied,false);assert.deepEqual(snapshot(avatar),before);
 delete bad.right_knee;assert.equal(session.apply(bad).code,"HINGE_REQUEST_INCOMPLETE");assert.deepEqual(snapshot(avatar),before);
});
test("a failed post-apply validation rolls all four joints back",async()=>{
 const {T,avatar}=await load(),session=setup(T,avatar),before=snapshot(avatar);
 const n=avatar.getObjectByName(session.calibration.axes.right_knee.nativeName),original=n.quaternion.fromArray;
 n.quaternion.fromArray=function(){this.set(0,0,0,0);return this;};
 try{const out=session.apply(request(T,session));assert.equal(out.code,"HINGE_POST_APPLY_VALIDATION_FAILED");assert.equal(out.restored,true);assert.deepEqual(snapshot(avatar),before);}
 finally{n.quaternion.fromArray=original;}
});
test("session rejects stale geometry, changed names and missing or invalid policy",async()=>{
 const {T,avatar}=await load(),p=policies();delete p.left_knee;
 const input={THREE:T,avatar,compatibility:Compat,restPoseValid:true};
 assert.equal(Adapter.createHingeConstraintSession({...input,policies:p}).code,"HINGE_POLICIES_INCOMPLETE");
 const invalid=policies();invalid.left_knee.maxDegrees=NaN;
 assert.equal(Adapter.createHingeConstraintSession({...input,policies:invalid}).code,"HINGE_POLICY_INVALID");
 const session=setup(T,avatar),r=session.calibration.axes.left_knee,n=avatar.getObjectByName(r.nativeName),old=n.position.clone();
 n.position.x+=.001;assert.equal(session.apply(request(T,session)).code,"HINGE_RIG_GEOMETRY_CHANGED");n.position.copy(old);
 n.name="renamed";assert.equal(session.apply(request(T,session)).code,"HINGE_RIG_GEOMETRY_CHANGED");
});
test("explicit custom native mapping reuses existing authority and policy snapshot",async()=>{
 const {T,avatar}=await load(),qualified=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
 assert.equal(qualified.status,"ready");const map={},toes={};
 for(const [id,raw] of Object.entries(qualified.canonicalMap)){const n=avatar.getObjectByName(raw);n.name="custom_"+id;map[id]=n.name;}
 for(const ref of qualified.forwardEvidence){const n=avatar.getObjectByName(ref.nativeName);n.name="custom_"+ref.id;toes[ref.id]=n.name;}
 const p=policies(),session=setup(T,avatar,p,{canonicalMap:map,toeMap:toes});p.left_elbow.maxDegrees=1;
 const out=session.apply(request(T,session));assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.correctedCount,0);assert.equal(out.canonicalMap.LeftForeArm,"custom_LeftForeArm");
});

const Support=require("../public/motion/motion-support-operator-policy");
const coordinated={segmentToleranceRatio:.001,supportPolicy:Support};
const neutral={left_elbow:0,right_elbow:0,left_knee:0,right_knee:0};
function anchors(T,avatar,session){
 avatar.updateWorldMatrix(true,true);
 return Object.entries(Support.ENDPOINTS).map(([id,definition])=>{
  const n=avatar.getObjectByName(session.calibration.canonicalMap[definition.bone]),v=n.getWorldPosition(new T.Vector3());
  return {id,anchor:{x:v.x,y:v.y,z:v.z},maxDrift:.0001};
 });
}
test("coordinated validation preserves declared four-point support on both shipped rigs",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),session=setup(T,avatar,policies(),{coordinated}),contacts=anchors(T,avatar,session);
  const out=session.apply(request(T,session,{...neutral,left_elbow:-8,right_knee:-5}),contacts);
  assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.correctedCount,2);
  assert.equal(out.segmentRevalidated,true);assert.equal(out.contactRevalidated,true);
  assert.equal(out.coordinatedValidation.segmentCount,19);assert.equal(out.coordinatedValidation.contactCount,4);
  assert.ok(out.coordinatedValidation.maxContactResidualWorldUnits<=.0001);
  assert.equal(out.groundContactVerified,false);assert.equal(out.animationEligible,false);
 }
});
test("locally valid rotation violating a planted contact rolls back entire transaction",async()=>{
 const {T,avatar}=await load(),session=setup(T,avatar,policies(),{coordinated}),before=snapshot(avatar),contacts=anchors(T,avatar,session);
 const out=session.apply(request(T,session,{...neutral,left_elbow:35,right_knee:40}),contacts);
 assert.equal(out.code,"COORDINATED_POST_APPLY_FAILED",JSON.stringify(out));assert.equal(out.applied,false);assert.equal(out.restored,true);
 assert.ok(out.coordinatedValidation.failures.some(f=>f.type==="CONTACT_DRIFT"&&f.id==="left_hand"));
 assert.ok(out.coordinatedValidation.failures.some(f=>f.type==="CONTACT_DRIFT"&&f.id==="right_foot"));
 assert.deepEqual(snapshot(avatar),before);
});
test("explicit contact release permits free movement but never claims support qualification",async()=>{
 const {T,avatar}=await load(),session=setup(T,avatar,policies(),{coordinated}),before=snapshot(avatar);
 const out=session.apply(request(T,session),[]);assert.equal(out.status,"ready",JSON.stringify(out));
 assert.equal(out.segmentRevalidated,true);assert.equal(out.contactRevalidated,false);
 assert.equal(out.coordinatedValidation.contactCount,0);assert.equal(out.coordinatedValidation.maxContactResidualWorldUnits,null);
 assert.notDeepEqual(snapshot(avatar),before);
});
test("coordinated session rejects undeclared and malformed contact constraints before mutation",async()=>{
 const {T,avatar}=await load(),session=setup(T,avatar,policies(),{coordinated}),before=snapshot(avatar),valid=anchors(T,avatar,session)[0];
 for(const bad of [undefined,null,[{...valid,id:"unknown"}],[valid,valid],[{...valid,maxDrift:-1}],[{...valid,anchor:{x:NaN,y:0,z:0}}],[{...valid,anchor:{x:"0",y:0,z:0}}]]){
  assert.equal(session.apply(request(T,session),bad).code,"COORDINATED_CONTACT_DECLARATION_INVALID");assert.deepEqual(snapshot(avatar),before);
 }
});
test("world ancestor nonrigidity and changed scale fail coordinated preflight; rigid relocation remains allowed",async()=>{
 const {T,avatar}=await load(),parent=new T.Group();parent.add(avatar);
 const session=setup(T,avatar,policies(),{coordinated}),before=snapshot(avatar);
 parent.scale.set(2,1,1);
 let out=session.apply(request(T,session),[]);assert.equal(out.code,"COORDINATED_PRE_APPLY_FAILED",JSON.stringify(out));
 assert.ok(out.coordinatedValidation.failures.some(f=>f.type==="COORDINATED_WORLD_TRANSFORM_INVALID"));assert.deepEqual(snapshot(avatar),before);
 parent.scale.setScalar(2);out=session.apply(request(T,session),[]);assert.equal(out.code,"COORDINATED_PRE_APPLY_FAILED");
 assert.ok(out.coordinatedValidation.failures.some(f=>f.type==="SEGMENT_LENGTH"));assert.deepEqual(snapshot(avatar),before);
 parent.scale.setScalar(1);parent.position.set(4,-2,3);parent.rotation.set(.2,-.3,.4);
 out=session.apply(request(T,session,neutral),anchors(T,avatar,session));assert.equal(out.status,"ready",JSON.stringify(out));
});
test("legacy session cannot silently ignore a coordinated contact request",async()=>{
 const {T,avatar}=await load(),session=setup(T,avatar),before=snapshot(avatar);
 assert.equal(session.apply(request(T,session),[]).code,"COORDINATED_POLICY_REQUIRED");assert.deepEqual(snapshot(avatar),before);
});

const torso={source:"synthetic engineering distribution fixture",weights:{Spine:.25,Spine1:.35,Spine2:.4},maxRotationDegrees:{Spine:20,Spine1:20,Spine2:20,Neck:15}};
function trunkRequest(body,trunk={x:12,y:4,z:3},neck={x:-3,y:2,z:0}){
 return {orientation:{upDirection:body.worldBasis.y,upProvenance:"declared_3d_direction",forwardDirection:body.worldBasis.z,forwardProvenance:"reviewed_3d_reference"},
 trunkRotationVectorDegrees:trunk,neckRotationVectorDegrees:neck};
}
test("distributed trunk and neck rotation is coordinated on actual reference rigs",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true}),session=setup(T,avatar,policies(),{coordinated,torso});
  const before=snapshot(avatar),trunk={x:12,y:4,z:3},out=session.apply(request(T,session,neutral),[],trunkRequest(body,trunk));
  assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.torsoCoordinationApplied,true);assert.equal(out.segmentRevalidated,true);
  assert.ok(out.torsoValidation.maxResidualDegrees<=.01);assert.equal(out.fullBodyPoseVerified,false);
  for(const id of ["Spine","Spine1","Spine2"])near(out.torsoValidation.distributedRotationDegrees[id],13*torso.weights[id]);
  near(out.torsoValidation.distributedRotationDegrees.Neck,Math.sqrt(13));assert.notDeepEqual(snapshot(avatar),before);
  const second=session.apply(request(T,session,neutral),[],trunkRequest(body,{x:0,y:0,z:0},{x:0,y:0,z:0}));
  assert.equal(second.status,"ready",JSON.stringify(second));
  for(const id of ["Hips","Spine","Spine1","Spine2","Neck"]){
   const n=avatar.getObjectByName(body.canonicalMap[id]),row=before.find(x=>x[0]===n.name);
   assert.ok(Math.abs(n.quaternion.dot(new T.Quaternion().fromArray(row[2])))>1-1e-7,id);
  }
 }
});
test("torso limit and orientation conflicts reject without skeletal mutation",async()=>{
 const {T,avatar}=await load(),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true}),session=setup(T,avatar,policies(),{coordinated,torso}),before=snapshot(avatar);
 let out=session.apply(request(T,session),[],trunkRequest(body,{x:100,y:0,z:0}));assert.equal(out.code,"TORSO_COORDINATION_LIMIT_EXCEEDED");
 const invalid=trunkRequest(body);delete invalid.orientation.forwardDirection;
 out=session.apply(request(T,session),[],invalid);assert.equal(out.code,"TORSO_AXIAL_ORIENTATION_UNRESOLVED");
 assert.deepEqual(snapshot(avatar),before);
});
test("support violation rolls back the entire pelvis spine neck and hinge transaction",async()=>{
 const {T,avatar}=await load(),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true}),session=setup(T,avatar,policies(),{coordinated,torso}),before=snapshot(avatar);
 const out=session.apply(request(T,session,neutral),anchors(T,avatar,session),trunkRequest(body));
 assert.equal(out.code,"COORDINATED_POST_APPLY_FAILED",JSON.stringify(out));assert.equal(out.restored,true);assert.deepEqual(snapshot(avatar),before);
});
test("torso coordination policy is explicit, copied and cannot be silently ignored",async()=>{
 const {T,avatar}=await load(),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true}),input={THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:policies()};
 assert.equal(Adapter.createHingeConstraintSession({...input,torso}).code,"TORSO_COORDINATION_POLICY_INVALID");
 assert.equal(Adapter.createHingeConstraintSession({...input,coordinated,torso:{...torso,weights:{Spine:1,Spine1:1,Spine2:1}}}).code,"TORSO_COORDINATION_POLICY_INVALID");
 const legacy=setup(T,avatar,policies(),{coordinated});
 assert.equal(legacy.apply(request(T,legacy),[],trunkRequest(body)).code,"TORSO_COORDINATION_POLICY_REQUIRED");
 const config={...torso,weights:{...torso.weights},maxRotationDegrees:{...torso.maxRotationDegrees}},session=setup(T,avatar,policies(),{coordinated,torso:config});
 config.maxRotationDegrees.Spine=0;
 assert.equal(session.apply(request(T,session,neutral),[],trunkRequest(body)).status,"ready");
 assert.equal(session.apply(request(T,session),[]).code,"TORSO_COORDINATION_REQUEST_INVALID");
});
