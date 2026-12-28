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

function surfaceFixture(T,avatar){
 const refs=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true}),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
 assert.equal(refs.status,"ready",JSON.stringify(refs));
 const normal=new T.Vector3(body.worldBasis.y.x,body.worldBasis.y.y,body.worldBasis.y.z),offsets={},points={};
 const asPoint=v=>({x:v.x,y:v.y,z:v.z});
 for(const [id,ref] of Object.entries(refs.references)){
  const node=avatar.getObjectByName(ref.nativeName),base=new T.Vector3(ref.pointBoneLocal.x,ref.pointBoneLocal.y,ref.pointBoneLocal.z);
  const localNormal=new T.Vector3(ref.normalBoneLocal.x,ref.normalBoneLocal.y,ref.normalBoneLocal.z);
  const worldScale=node.getWorldScale(new T.Vector3()).x;
  const offset=localNormal.clone().multiplyScalar(body.torsoScaleWorld*.005/worldScale);
  offsets[id]={nativeName:ref.nativeName,pointOffsetBoneLocal:asPoint(offset),source:"synthetic offset fixture"};
  points[id]=node.localToWorld(base.add(offset));
 }
 const lowest=Object.keys(points).sort((a,b)=>points[a].dot(normal)-points[b].dot(normal))[0];
 assert.ok(lowest.endsWith("_foot"),lowest);
 const surface={source:"synthetic support plane fixture",plane:{origin:asPoint(points[lowest]),normal:asPoint(normal)},
  offsets,maxSeparationWorldUnits:.001,maxPenetrationWorldUnits:.001,maxNormalErrorDegrees:5};
 return {surface,lowest,points,normal,anchor:{id:lowest,anchor:asPoint(points[lowest]),maxDrift:.0001},asPoint};
}
test("offset toe support validates against a declared plane on both actual rigs",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),session=setup(T,avatar,policies(),{coordinated,surface:f.surface});
  const out=session.apply(request(T,session,neutral),[f.anchor]);
  assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.supportPlaneValidated,true);
  assert.equal(out.contactAnchorKind,"offset_skeletal_reference");assert.equal(out.surfaceValidation.referenceCount,4);
  assert.equal(out.surfaceValidation.activeContactCount,1);assert.equal(out.physicalSurfaceVerified,false);assert.equal(out.groundContactVerified,false);
  assert.ok(Math.abs(out.surfaceValidation.measurements.find(m=>m.id===f.lowest).signedClearanceWorldUnits)<1e-6);
  assert.ok(out.coordinatedValidation.maxContactResidualWorldUnits<1e-6);
 }
});
test("floating active reference fails plane validation and rolls back rotations",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar);
 f.surface.plane.origin=f.asPoint(f.points[f.lowest].clone().addScaledVector(f.normal,-.05));
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface}),before=snapshot(avatar);
 const out=session.apply(request(T,session,{...neutral,left_elbow:20}),[f.anchor]);
 assert.equal(out.code,"SUPPORT_SURFACE_VALIDATION_FAILED",JSON.stringify(out));assert.equal(out.restored,true);
 assert.ok(out.surfaceValidation.failures.some(x=>x.type==="SUPPORT_SURFACE_SEPARATION"&&x.id===f.lowest));assert.deepEqual(snapshot(avatar),before);
});
test("penetration is rejected even when contact is explicitly released",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar);
 f.surface.plane.origin=f.asPoint(f.points[f.lowest].clone().addScaledVector(f.normal,.05));
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface}),before=snapshot(avatar);
 const out=session.apply(request(T,session,{...neutral,left_elbow:20}),[]);
 assert.equal(out.code,"SUPPORT_SURFACE_VALIDATION_FAILED",JSON.stringify(out));
 assert.ok(out.surfaceValidation.failures.some(x=>x.type==="SUPPORT_SURFACE_PENETRATION"&&x.id===f.lowest));
 assert.equal(out.surfaceValidation.activeContactCount,0);assert.deepEqual(snapshot(avatar),before);
});
test("a reversed support normal is rejected independently of anchor drift",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),opposite=f.normal.clone().negate();
 const low=Object.values(f.points).sort((a,b)=>a.dot(opposite)-b.dot(opposite))[0];
 f.surface.plane={origin:f.asPoint(low),normal:f.asPoint(opposite)};f.surface.maxSeparationWorldUnits=100;
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface}),before=snapshot(avatar);
 const out=session.apply(request(T,session,neutral),[f.anchor]);
 assert.equal(out.code,"SUPPORT_SURFACE_VALIDATION_FAILED",JSON.stringify(out));
 assert.ok(out.surfaceValidation.failures.some(x=>x.type==="SUPPORT_SURFACE_NORMAL_MISMATCH"&&x.id===f.lowest));assert.deepEqual(snapshot(avatar),before);
});
test("surface policy requires complete rig-specific offsets and copies the plane",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),input={THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:policies()};
 assert.equal(Adapter.createHingeConstraintSession({...input,surface:f.surface}).code,"SUPPORT_SURFACE_POLICY_INVALID");
 assert.equal(Adapter.createHingeConstraintSession({...input,coordinated,surface:{...f.surface,plane:{...f.surface.plane,normal:{x:0,y:2,z:0}}}}).code,"SUPPORT_SURFACE_POLICY_INVALID");
 const bad={...f.surface,offsets:{...f.surface.offsets,[f.lowest]:{...f.surface.offsets[f.lowest],nativeName:"wrong"}}};
 assert.equal(Adapter.createHingeConstraintSession({...input,coordinated,surface:bad}).code,"SUPPORT_SURFACE_OFFSET_INVALID");
 const excessive={...f.surface,offsets:{...f.surface.offsets,[f.lowest]:{...f.surface.offsets[f.lowest],pointOffsetBoneLocal:{x:1e6,y:0,z:0}}}};
 assert.equal(Adapter.createHingeConstraintSession({...input,coordinated,surface:excessive}).code,"SUPPORT_SURFACE_OFFSET_EXCESSIVE");
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface});
 f.surface.plane.origin.y+=100;f.surface.offsets[f.lowest].pointOffsetBoneLocal.y+=100;
 const out=session.apply(request(T,session,neutral),[f.anchor]);assert.equal(out.status,"ready",JSON.stringify(out));
});

const lifecyclePolicy={source:"synthetic contact state fixture",maxGapMs:250,maxDriftWorldUnits:.001};
const lifecycleIds=["left_hand","right_hand","left_foot","right_foot"];
function contactFrame(elapsedMs,actions={}){
 return {elapsedMs,commands:lifecycleIds.map(id=>({id,action:actions[id]||"free",evidenceId:"declared-fixture-"+elapsedMs+"-"+id}))};
}
const stateFor=(session,id)=>session.getContactLifecycle().contacts.find(c=>c.id===id);
test("both rigs plant hold release and replant support references without moving an existing anchor",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,contactLifecycle:lifecyclePolicy}),id=f.lowest;
  const run=(time,action)=>session.apply(request(T,session,neutral),contactFrame(time,{[id]:action}));
  const first=run(0,"plant");assert.equal(first.status,"ready",JSON.stringify(first));assert.equal(first.contactLifecycleApplied,true);
  const original=stateFor(session,id).anchor;assert.deepEqual(stateFor(session,id).state,"planted");
  assert.ok(new T.Vector3(original.x,original.y,original.z).distanceTo(f.points[id])<1e-6);
  assert.equal(run(100,"hold").status,"ready");assert.deepEqual(stateFor(session,id).anchor,original);
  assert.equal(stateFor(session,id).plantedAtMs,0);
  assert.equal(run(200,"release").status,"ready");assert.equal(stateFor(session,id).anchor,null);
  // External scene relocation while released; not a solved locomotion step.
  const tangent=new T.Vector3(1,0,0).addScaledVector(f.normal,-f.normal.x).normalize().multiplyScalar(.02);
  avatar.position.add(tangent);avatar.updateWorldMatrix(true,true);
  assert.equal(run(300,"free").status,"ready");
  const replant=run(400,"plant");assert.equal(replant.status,"ready",JSON.stringify(replant));
  const next=stateFor(session,id);assert.equal(next.plantedAtMs,400);
  assert.ok(new T.Vector3(next.anchor.x,next.anchor.y,next.anchor.z).distanceTo(new T.Vector3(original.x,original.y,original.z))>.019);
  assert.equal(replant.groundContactVerified,false);
 }
});
test("contact lifecycle rejects silent re-anchoring, omitted supports, repeated timestamps and tracking gaps",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,contactLifecycle:lifecyclePolicy}),id=f.lowest;
 const run=frame=>session.apply(request(T,session,neutral),frame);
 assert.equal(run(contactFrame(10,{[id]:"plant"})).code,"CONTACT_LIFECYCLE_TIMESTAMP_INVALID");
 assert.equal(run(contactFrame(0,{[id]:"hold"})).code,"CONTACT_LIFECYCLE_TRANSITION_INVALID");
 assert.equal(run(contactFrame(0,{[id]:"plant"})).status,"ready");
 const before=session.getContactLifecycle();
 assert.equal(run(contactFrame(100,{[id]:"plant"})).code,"CONTACT_LIFECYCLE_TRANSITION_INVALID");
 assert.equal(run(contactFrame(100)).code,"CONTACT_LIFECYCLE_TRANSITION_INVALID");
 const incomplete=contactFrame(100,{[id]:"hold"});incomplete.commands.pop();
 assert.equal(run(incomplete).code,"CONTACT_LIFECYCLE_DECLARATION_INVALID");
 const missing=contactFrame(100,{[id]:"hold"});delete missing.commands[0].evidenceId;
 assert.equal(run(missing).code,"CONTACT_LIFECYCLE_DECLARATION_INVALID");
 assert.equal(run(contactFrame(0,{[id]:"hold"})).code,"CONTACT_LIFECYCLE_TIMESTAMP_INVALID");
 assert.equal(run(contactFrame(300,{[id]:"hold"})).code,"CONTACT_LIFECYCLE_TRACKING_GAP");
 assert.deepEqual(session.getContactLifecycle(),before);
});
test("failed hold preserves the prior anchor and timestamp, then allows a valid retry",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,contactLifecycle:lifecyclePolicy}),id=f.lowest;
 assert.equal(session.apply(request(T,session,neutral),contactFrame(0,{[id]:"plant"})).status,"ready");
 const state=session.getContactLifecycle(),position=avatar.position.clone();
 avatar.position.x+=.03;avatar.updateWorldMatrix(true,true);
 const bones=snapshot(avatar),out=session.apply(request(T,session,{...neutral,left_elbow:20}),contactFrame(100,{[id]:"hold"}));
 assert.equal(out.code,"COORDINATED_POST_APPLY_FAILED",JSON.stringify(out));assert.equal(out.restored,true);
 assert.deepEqual(snapshot(avatar),bones);assert.deepEqual(session.getContactLifecycle(),state);
 avatar.position.copy(position);avatar.updateWorldMatrix(true,true);
 assert.equal(session.apply(request(T,session,neutral),contactFrame(100,{[id]:"hold"})).status,"ready");
 assert.deepEqual(stateFor(session,id).anchor,state.contacts.find(c=>c.id===id).anchor);
});
test("failed surface plant does not establish any lifecycle anchor",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar);
 f.surface.plane.origin=f.asPoint(f.points[f.lowest].clone().addScaledVector(f.normal,-.05));
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface,contactLifecycle:lifecyclePolicy}),before=session.getContactLifecycle(),bones=snapshot(avatar);
 const out=session.apply(request(T,session,neutral),contactFrame(0,{[f.lowest]:"plant"}));
 assert.equal(out.code,"SUPPORT_SURFACE_VALIDATION_FAILED");assert.equal(out.restored,true);
 assert.deepEqual(session.getContactLifecycle(),before);assert.deepEqual(snapshot(avatar),bones);
 assert.equal(session.apply(request(T,session,neutral),contactFrame(0)).status,"ready");
});
test("lifecycle requires surface qualification and immutable explicit policy",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),input={THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:policies(),coordinated};
 assert.equal(Adapter.createHingeConstraintSession({...input,contactLifecycle:lifecyclePolicy}).code,"CONTACT_LIFECYCLE_POLICY_INVALID");
 assert.equal(Adapter.createHingeConstraintSession({...input,surface:f.surface,contactLifecycle:{...lifecyclePolicy,maxGapMs:0}}).code,"CONTACT_LIFECYCLE_POLICY_INVALID");
 const config={...lifecyclePolicy},session=setup(T,avatar,policies(),{coordinated,surface:f.surface,contactLifecycle:config});
 config.maxGapMs=1;
 assert.equal(session.apply(request(T,session,neutral),[]).code,"CONTACT_LIFECYCLE_TIMESTAMP_INVALID");
 assert.equal(session.apply(request(T,session,neutral),contactFrame(0,{[f.lowest]:"plant"})).status,"ready");
 const snap=session.getContactLifecycle();
 assert.ok(Object.isFrozen(snap.contacts));assert.ok(Object.isFrozen(stateFor(session,f.lowest).anchor));
 assert.equal(session.apply(request(T,session,neutral),contactFrame(100,{[f.lowest]:"hold"})).status,"ready");
});

const rootSolvePolicy={source:"synthetic root correction budget",maxCorrectionWorldUnits:.04};
const rootTarget=(v)=>({targetWorld:{x:v.x,y:v.y,z:v.z},source:"declared root target fixture"});
function rootWorld(T,avatar,session){return avatar.getObjectByName(session.calibration.canonicalMap.Hips).getWorldPosition(new T.Vector3());}
function tangentShift(T,f,length){return new T.Vector3(1,0,0).addScaledVector(f.normal,-f.normal.x).normalize().multiplyScalar(length);}
test("shared root correction restores planted offset anchor on both real reference rigs",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:rootSolvePolicy});
  const start=rootWorld(T,avatar,session),target=start.clone().add(tangentShift(T,f,.025));
  const out=session.apply(request(T,session,neutral),[f.anchor],undefined,rootTarget(target));
  assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.rootSolveApplied,true);
  near(out.rootSolveDiagnostics.correctionWorldUnits,.025);
  assert.ok(rootWorld(T,avatar,session).distanceTo(start)<1e-6);
  assert.equal(out.rootSolveDiagnostics.allFixedAnchorsWithinTolerance,true);
  const measured=out.coordinatedValidation.contactMeasurements.find(c=>c.id===f.anchor.id);
  const diagnostic=out.rootSolveDiagnostics.residuals.find(c=>c.id===f.anchor.id);
  assert.equal(diagnostic.afterWorldUnits,measured.residualWorldUnits);
  assert.equal(diagnostic.maxDriftWorldUnits,measured.maxDriftWorldUnits);
  assert.ok(diagnostic.afterWorldUnits<=diagnostic.maxDriftWorldUnits);
  assert.equal(out.rootSolveDiagnostics.limbCorrectionApplied,false);
  assert.equal(out.supportPlaneValidated,true);assert.equal(out.fullBodyPoseVerified,false);
  console.log("COUPLED_ROOT_FIXTURE",rel,JSON.stringify(out.rootSolveDiagnostics));
 }
});
test("insufficient root correction budget rejects and restores the original translation and rotations",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:.01}});
 const before=snapshot(avatar),target=rootWorld(T,avatar,session).add(tangentShift(T,f,.03));
 const out=session.apply(request(T,session,{...neutral,left_elbow:20}),[f.anchor],undefined,rootTarget(target));
 assert.equal(out.code,"COORDINATED_POST_APPLY_FAILED",JSON.stringify(out));assert.equal(out.restored,true);
 near(out.rootSolveDiagnostics.correctionWorldUnits,.01);
 assert.equal(out.rootSolveDiagnostics.allFixedAnchorsWithinTolerance,false);assert.deepEqual(snapshot(avatar),before);
});
test("multiple inconsistent fixed anchors cannot be manufactured into a solution by shared translation",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:rootSolvePolicy});
 const other=Object.keys(f.points).find(id=>id.endsWith("_foot")&&id!==f.lowest),shift=tangentShift(T,f,.02);
 const contacts=[f.anchor,{id:other,anchor:f.asPoint(f.points[other].clone().add(shift)),maxDrift:.0001}];
 const before=snapshot(avatar),out=session.apply(request(T,session,neutral),contacts,undefined,rootTarget(rootWorld(T,avatar,session)));
 assert.equal(out.code,"COORDINATED_POST_APPLY_FAILED",JSON.stringify(out));assert.equal(out.rootSolveDiagnostics.fixedContactCount,2);
 near(out.rootSolveDiagnostics.correctionWorldUnits,.01);
 assert.equal(out.rootSolveDiagnostics.allFixedAnchorsWithinTolerance,false);assert.deepEqual(snapshot(avatar),before);
});
test("root solve preserves held anchors and does not pull newly planted or released contacts back to old locations",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,contactLifecycle:lifecyclePolicy,rootSolve:rootSolvePolicy}),id=f.lowest;
 const start=rootWorld(T,avatar,session),shift=start.clone().add(tangentShift(T,f,.02));
 const run=(time,action,target)=>session.apply(request(T,session,neutral),contactFrame(time,{[id]:action}),undefined,rootTarget(target));
 const first=run(0,"plant",start);assert.equal(first.status,"ready",JSON.stringify(first));assert.equal(first.rootSolveDiagnostics.fixedContactCount,0);
 const anchor=stateFor(session,id).anchor;
 const held=run(100,"hold",shift);assert.equal(held.status,"ready",JSON.stringify(held));assert.deepEqual(stateFor(session,id).anchor,anchor);near(held.rootSolveDiagnostics.correctionWorldUnits,.02);
 const released=run(200,"release",shift);assert.equal(released.status,"ready",JSON.stringify(released));assert.equal(released.rootSolveDiagnostics.fixedContactCount,0);
 assert.ok(rootWorld(T,avatar,session).distanceTo(shift)<1e-6);
 const next=run(300,"plant",shift);assert.equal(next.status,"ready",JSON.stringify(next));assert.equal(next.rootSolveDiagnostics.fixedContactCount,0);
 assert.ok(new T.Vector3(stateFor(session,id).anchor.x,stateFor(session,id).anchor.y,stateFor(session,id).anchor.z).distanceTo(new T.Vector3(anchor.x,anchor.y,anchor.z))>.019);
});
test("root target is explicit, surface bound, and failed plane validation restores root",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),input={THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:policies(),coordinated};
 assert.equal(Adapter.createHingeConstraintSession({...input,rootSolve:rootSolvePolicy}).code,"COUPLED_ROOT_POLICY_INVALID");
 const legacy=setup(T,avatar,policies(),{coordinated,surface:f.surface});
 assert.equal(legacy.apply(request(T,legacy,neutral),[],undefined,rootTarget(rootWorld(T,avatar,legacy))).code,"COUPLED_ROOT_POLICY_REQUIRED");
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:rootSolvePolicy}),before=snapshot(avatar);
 assert.equal(session.apply(request(T,session,neutral),[]).code,"COUPLED_ROOT_TARGET_INVALID");
 const target=rootWorld(T,avatar,session).addScaledVector(f.normal,-.05);
 const failed=session.apply(request(T,session,neutral),[],undefined,rootTarget(target));
 assert.equal(failed.code,"SUPPORT_SURFACE_VALIDATION_FAILED",JSON.stringify(failed));assert.equal(failed.restored,true);assert.deepEqual(snapshot(avatar),before);
});

const limbSolvePolicy={source:"synthetic bounded limb fixture",maxProximalCorrectionDegrees:75,maxHingeCorrectionDegrees:75,maxEndCorrectionDegrees:75};
async function limbFixture(rel,active=["right_foot"]){
 const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),refs=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true});
 const seedSession=setup(T,avatar),angles={...neutral};
 const changes=[];
 for(const id of active){
  const side=id.split("_")[0],joint=side+"_"+(id.endsWith("foot")?"knee":"elbow");
  const terminalId=(side==="left"?"Left":"Right")+(id.endsWith("foot")?"Foot":"Hand");
  const terminal=avatar.getObjectByName(seedSession.calibration.canonicalMap[terminalId]),bone=avatar.getObjectByName(seedSession.calibration.axes[joint].nativeName);
  changes.push({id,joint,bone,before:bone.quaternion.clone(),terminal,endBefore:terminal.quaternion.clone(),endWorld:terminal.getWorldQuaternion(new T.Quaternion())});
  angles[joint]=35;
 }
 // Construct reachable targets by applying an attested signed hinge pose
 // and preserving terminal world rotation. Return to rest before calibration.
 for(const c of changes)c.bone.quaternion.fromArray(request(T,seedSession,angles)[c.joint]);
 avatar.updateWorldMatrix(true,true);
 for(const c of changes){
  c.terminal.quaternion.copy(c.terminal.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(c.endWorld));avatar.updateWorldMatrix(true,true);
 }
 const contacts=changes.map(c=>{
  const ref=refs.references[c.id],node=avatar.getObjectByName(ref.nativeName);
  const base=new T.Vector3(ref.pointBoneLocal.x,ref.pointBoneLocal.y,ref.pointBoneLocal.z),offset=f.surface.offsets[c.id].pointOffsetBoneLocal;
  return {id:c.id,anchor:f.asPoint(node.localToWorld(base.add(new T.Vector3(offset.x,offset.y,offset.z)))),maxDrift:.0002};
 });
 for(const c of changes){c.bone.quaternion.copy(c.before);c.terminal.quaternion.copy(c.endBefore);}
 avatar.updateWorldMatrix(true,true);
 // Explicit synthetic plane/tolerance: this qualifies endpoint reach and
 // normals, not complete ground contact or balanced support.
 f.surface.plane.origin=contacts[0].anchor;
 f.surface.maxPenetrationWorldUnits=2;f.surface.maxSeparationWorldUnits=2;f.surface.maxNormalErrorDegrees=5;
 const seedAngles={...neutral};for(const c of changes)seedAngles[c.joint]=20;
 return {T,avatar,f,contacts,seedAngles};
}
test("both actual rigs correct signed knee reach at a fixed declared root",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar,f,contacts,seedAngles}=await limbFixture(rel),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:0},limbSolve:limbSolvePolicy});
  const root=rootWorld(T,avatar,session),out=session.apply(request(T,session,seedAngles),contacts,undefined,rootTarget(root));
  assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.limbSolveApplied,true);
  assert.equal(out.limbSolveDiagnostics.limbCorrectionApplied,true);assert.equal(out.rootSolveDiagnostics.allFixedAnchorsWithinTolerance,true);
  assert.ok(rootWorld(T,avatar,session).distanceTo(root)<1e-6);
  const m=out.limbSolveDiagnostics.reports[0];assert.ok(m.beforeWorldUnits>contacts[0].maxDrift);assert.ok(m.afterWorldUnits<=contacts[0].maxDrift);
  assert.equal(out.supportPlaneValidated,true);assert.equal(out.fullBodyPoseVerified,false);
  console.log("COUPLED_LIMB_FIXTURE",rel,JSON.stringify(m));
 }
});
test("shared root and independent bilateral limb corrections preserve both fixed anchors",async()=>{
 const {T,avatar,f,contacts,seedAngles}=await limbFixture(undefined,["left_foot","right_foot"]);
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:.002},limbSolve:limbSolvePolicy});
 const root=rootWorld(T,avatar,session).add(tangentShift(T,f,.005)),out=session.apply(request(T,session,seedAngles),contacts,undefined,rootTarget(root));
 assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.limbSolveDiagnostics.fixedContactCount,2);
 assert.ok(out.rootSolveDiagnostics.correctionWorldUnits<=.002001);assert.ok(out.rootSolveDiagnostics.correctionWorldUnits>1e-6);
 assert.ok(out.limbSolveDiagnostics.reports.every(m=>m.corrected&&m.afterWorldUnits<=.0002));
 assert.equal(out.rootSolveDiagnostics.allFixedAnchorsWithinTolerance,true);
});
test("unreachable limb target rolls back root, proximal, hinge and terminal rotations",async()=>{
 const {T,avatar,f,contacts,seedAngles}=await limbFixture(),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:.002},limbSolve:limbSolvePolicy});
 contacts[0].anchor={...contacts[0].anchor,x:contacts[0].anchor.x+10};
 const before=snapshot(avatar),out=session.apply(request(T,session,seedAngles),contacts,undefined,rootTarget(rootWorld(T,avatar,session)));
 assert.equal(out.code,"COUPLED_LIMB_REACH_UNREACHABLE",JSON.stringify(out));assert.equal(out.restored,true);assert.deepEqual(snapshot(avatar),before);
});
test("calibrated reach rejects geometrically reachable targets outside joint policy on both rigs",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar,f,contacts,seedAngles}=await limbFixture(rel);
  const p=policies();p.right_knee.maxDegrees=21;
  const session=setup(T,avatar,p,{coordinated,surface:f.surface,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:0},limbSolve:limbSolvePolicy});
  const before=snapshot(avatar),out=session.apply(request(T,session,seedAngles),contacts,undefined,rootTarget(rootWorld(T,avatar,session)));
  assert.equal(out.code,"COUPLED_LIMB_HINGE_BUDGET_OR_LIMIT",JSON.stringify(out));
  assert.match(JSON.stringify(out),/CALIBRATED_REACH_OUTSIDE_LIMITS/);
  assert.equal(out.restored,true);assert.deepEqual(snapshot(avatar),before);
  console.log("CALIBRATED_REACH_POLICY_ROLLBACK",rel,JSON.stringify(out));
  session.dispose();
 }
});
test("limb solve refuses corrections beyond signed hinge budget and leaves rig unchanged",async()=>{
 const {T,avatar,f,contacts,seedAngles}=await limbFixture(),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:0},limbSolve:{...limbSolvePolicy,maxHingeCorrectionDegrees:0}});
 const before=snapshot(avatar),out=session.apply(request(T,session,seedAngles),contacts,undefined,rootTarget(rootWorld(T,avatar,session)));
 assert.equal(out.code,"COUPLED_LIMB_HINGE_BUDGET_OR_LIMIT",JSON.stringify(out));assert.equal(out.restored,true);assert.deepEqual(snapshot(avatar),before);
});
test("limb correction is opt-in and never solves free or newly planted references",async()=>{
 const {T,avatar,f}=await limbFixture(),input={THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:policies(),coordinated,surface:f.surface};
 assert.equal(Adapter.createHingeConstraintSession({...input,limbSolve:limbSolvePolicy}).code,"COUPLED_LIMB_POLICY_INVALID");
 assert.equal(Adapter.createHingeConstraintSession({...input,rootSolve:rootSolvePolicy,limbSolve:{...limbSolvePolicy,maxEndCorrectionDegrees:180}}).code,"COUPLED_LIMB_POLICY_INVALID");
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy,contactLifecycle:lifecyclePolicy});
 const root=rootWorld(T,avatar,session),out=session.apply(request(T,session,neutral),contactFrame(0,{[f.lowest]:"plant"}),undefined,rootTarget(root));
 assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.limbSolveDiagnostics.fixedContactCount,0);assert.equal(out.limbSolveDiagnostics.limbCorrectionApplied,false);
});

const convergencePolicy={source:"synthetic convergence search fixture",maxAttempts:5};
const observe=(v,max=.000001,id="Hips")=>({source:"declared synthetic observation",targets:[{canonicalId:id,targetWorld:{x:v.x,y:v.y,z:v.z},maxResidualWorldUnits:max,evidenceId:"fixture-"+id}]});
function convergenceSession(T,avatar,f,extra={}){
 return setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:.002},limbSolve:limbSolvePolicy,convergence:convergencePolicy,...extra});
}
test("bounded convergence retries preserve observed root and fixed limb anchor on both actual rigs",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar,f,contacts,seedAngles}=await limbFixture(rel),session=convergenceSession(T,avatar,f);
  const target=rootWorld(T,avatar,session),out=session.apply(request(T,session,seedAngles),contacts,undefined,rootTarget(target),observe(target));
  assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.observationTargetsValidated,true);
  const diag=out.convergenceDiagnostics;assert.equal(diag.status,"PASS");assert.equal(diag.attemptCount,2);
  assert.equal(diag.attempts[0].failure,"COUPLED_OBSERVATION_RESIDUAL_EXCEEDED");assert.equal(diag.attempts[1].correctionFraction,0);
  assert.ok(diag.observationValidation.measurements[0].residualWorldUnits<=.000001);
  assert.equal(out.rootSolveDiagnostics.allFixedAnchorsWithinTolerance,true);
  assert.equal(out.fullBodyPoseVerified,false);assert.equal(out.animationEligible,false);
  console.log("COUPLED_CONVERGENCE_FIXTURE",rel,JSON.stringify(diag));
 }
});
test("impossible observed target exhausts bounded search and rolls back all owned transforms",async()=>{
 const {T,avatar,f,contacts,seedAngles}=await limbFixture(),session=convergenceSession(T,avatar,f,{convergence:{...convergencePolicy,maxAttempts:3}});
 const target=rootWorld(T,avatar,session),before=snapshot(avatar);
 const out=session.apply(request(T,session,seedAngles),contacts,undefined,rootTarget(target),observe(target.clone().add(new T.Vector3(10,0,0))));
 assert.equal(out.code,"COUPLED_CONVERGENCE_EXHAUSTED",JSON.stringify(out));assert.equal(out.restored,true);
 assert.equal(out.convergenceDiagnostics.attemptCount,3);assert.deepEqual(snapshot(avatar),before);
 assert.deepEqual(out.convergenceDiagnostics.attempts.map(a=>a.correctionFraction),[1,0,.5]);
});
test("convergence retries never commit failed lifecycle planting or advance its timestamp",async()=>{
 const {T,avatar,f}=await limbFixture(),session=convergenceSession(T,avatar,f,{contactLifecycle:lifecyclePolicy});
 const target=rootWorld(T,avatar,session),state=session.getContactLifecycle(),before=snapshot(avatar);
 const frame=contactFrame(0,{[f.lowest]:"plant"});
 const bad=session.apply(request(T,session,neutral),frame,undefined,rootTarget(target),observe(target.clone().add(new T.Vector3(10,0,0))));
 assert.equal(bad.code,"COUPLED_CONVERGENCE_EXHAUSTED",JSON.stringify(bad));assert.deepEqual(session.getContactLifecycle(),state);assert.deepEqual(snapshot(avatar),before);
 const good=session.apply(request(T,session,neutral),frame,undefined,rootTarget(target),observe(target));
 assert.equal(good.status,"ready",JSON.stringify(good));assert.equal(session.getContactLifecycle().lastElapsedMs,0);
 assert.equal(stateFor(session,f.lowest).state,"planted");
});
test("convergence policy and observation targets require explicit bounded evidence",async()=>{
 const {T,avatar,f}=await limbFixture(),input={THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:policies(),coordinated,surface:f.surface,rootSolve:rootSolvePolicy};
 assert.equal(Adapter.createHingeConstraintSession({...input,convergence:convergencePolicy}).code,"COUPLED_CONVERGENCE_POLICY_INVALID");
 assert.equal(Adapter.createHingeConstraintSession({...input,limbSolve:limbSolvePolicy,convergence:{...convergencePolicy,maxAttempts:10}}).code,"COUPLED_CONVERGENCE_POLICY_INVALID");
 const session=convergenceSession(T,avatar,f),target=rootWorld(T,avatar,session),q=request(T,session,neutral);
 assert.equal(session.apply(q,[],undefined,rootTarget(target)).code,"COUPLED_OBSERVATIONS_REQUIRED");
 const o=observe(target);o.targets.push({...o.targets[0]});
 assert.equal(session.apply(q,[],undefined,rootTarget(target),o).code,"COUPLED_OBSERVATION_INVALID");
 assert.equal(session.apply(q,[],undefined,rootTarget(target),observe(target,-1)).code,"COUPLED_OBSERVATION_INVALID");
});
test("signed elbow correction reaches a declared palm anchor on both real rigs",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  for(const id of ["left_hand","right_hand"]){
   const {T,avatar,f,contacts,seedAngles}=await limbFixture(rel,[id]);
   const refs=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true}),n=refs.references[id].referenceNormalWorld;
   f.surface.plane={origin:contacts[0].anchor,normal:{x:-n.x,y:-n.y,z:-n.z}};
   const session=convergenceSession(T,avatar,f,{rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:0}}),target=rootWorld(T,avatar,session);
   const out=session.apply(request(T,session,seedAngles),contacts,undefined,rootTarget(target),observe(target));
   assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.limbSolveDiagnostics.limbCorrectionApplied,true);
   assert.ok(out.limbSolveDiagnostics.reports[0].afterWorldUnits<=contacts[0].maxDrift);
   console.log("COUPLED_ARM_FIXTURE",rel,id,JSON.stringify(out.limbSolveDiagnostics.reports[0]));
  }
 }
});

const sequencePolicy={source:"synthetic temporal engineering fixture",maxGapMs:250,maxSampleGapMs:10,maxStepDegrees:45,maxAngularSpeedDegreesPerSecond:400,maxRootLocalSpeedUnitsPerSecond:1};
const seqFrame=(elapsedMs)=>({elapsedMs,evidenceId:"fixture-frame-"+elapsedMs});
test("both real rigs qualify sampled shortest-arc interpolation between committed poses",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),session=setup(T,avatar,policies(),{coordinated,sequence:sequencePolicy});
  const run=(time,angles)=>session.apply(request(T,session,angles),[],undefined,undefined,undefined,seqFrame(time));
  assert.equal(run(0,{...neutral,left_elbow:20,right_knee:20}).status,"ready");
  const out=run(100,{...neutral,left_elbow:40,right_knee:40});
  assert.equal(out.status,"ready",JSON.stringify(out));const d=out.sequenceDiagnostics;
  assert.equal(d.interpolationQualified,true);assert.equal(d.intermediateSampleCount,9);assert.equal(d.frameCount,2);
  near(d.maxStepDegrees,20);near(d.maxAngularSpeedDegreesPerSecond,200);
  assert.equal(d.continuousContactVerified,false);assert.equal(d.sweptCollisionVerified,false);assert.equal(out.animationEligible,false);
  for(const id of ["left_elbow","right_knee"]){const ref=session.calibration.axes[id],n=avatar.getObjectByName(ref.nativeName);near(Core.measureHingeRotation(ref,n.quaternion.toArray()).restRelativeFlexionDegrees,40);}
  console.log("POSE_SEQUENCE_FIXTURE",rel,JSON.stringify(d));
 }
});
test("antipodal quaternion representation is not a temporal rotation jump",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),session=setup(T,avatar,policies(),{coordinated,sequence:sequencePolicy});
  const q=request(T,session,{...neutral,left_elbow:20});
  const stable=avatar.getObjectByName(session.calibration.canonicalMap.Head);
  const saved=stable.quaternion.clone();
  // Deliberately retain a slightly non-unit native quaternion inside the
  // accepted norm tolerance, as can occur in imported GLTF data.
  stable.quaternion.copy(saved.clone().normalize());
  stable.quaternion.set(...stable.quaternion.toArray().map(x=>x*(1-1e-7)));
  const exact=stable.quaternion.toArray();
  assert.equal(session.apply(q,[],undefined,undefined,undefined,seqFrame(0)).status,"ready");
  const opposite=Object.fromEntries(Object.entries(q).map(([id,v])=>[id,v.map(x=>-x)]));
  const out=session.apply(opposite,[],undefined,undefined,undefined,seqFrame(100));
  assert.equal(out.status,"ready",JSON.stringify(out));assert.ok(out.sequenceDiagnostics.maxStepDegrees<.001,JSON.stringify(out.sequenceDiagnostics));
  assert.deepEqual(stable.quaternion.toArray(),exact);
  const genuine=session.apply(request(T,session,{...neutral,left_elbow:25}),[],undefined,undefined,undefined,seqFrame(200));
  assert.equal(genuine.status,"ready",JSON.stringify(genuine));
  near(genuine.sequenceDiagnostics.maxStepDegrees,5);
  near(genuine.sequenceDiagnostics.maxAngularSpeedDegreesPerSecond,50);
 }
});
test("temporal rate violations reject atomically and allow retry at the same timestamp",async()=>{
 const {T,avatar}=await load(),session=setup(T,avatar,policies(),{coordinated,sequence:sequencePolicy});
 const run=(time,angles)=>session.apply(request(T,session,angles),[],undefined,undefined,undefined,seqFrame(time));
 assert.equal(run(0,neutral).status,"ready");const before=snapshot(avatar),state=session.getSequenceState();
 const rejected=run(20,{...neutral,left_elbow:30});
 assert.equal(rejected.code,"POSE_SEQUENCE_ROTATION_DISCONTINUITY");assert.equal(rejected.restored,true);
 assert.deepEqual(snapshot(avatar),before);assert.deepEqual(session.getSequenceState(),state);
 assert.equal(run(20,{...neutral,left_elbow:5}).status,"ready");
 assert.equal(run(300,neutral).code,"POSE_SEQUENCE_TRACKING_GAP");
 assert.equal(run(20,neutral).code,"POSE_SEQUENCE_TIMESTAMP_INVALID");
});
test("local root velocity gate rolls back root correction and preserves sequence state",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:rootSolvePolicy,sequence:{...sequencePolicy,maxRootLocalSpeedUnitsPerSecond:0}});
 const target=rootWorld(T,avatar,session),run=(time,v)=>session.apply(request(T,session,neutral),[],undefined,rootTarget(v),undefined,seqFrame(time));
 assert.equal(run(0,target).status,"ready");const before=snapshot(avatar),state=session.getSequenceState();
 const out=run(100,target.clone().add(tangentShift(T,f,.02)));
 assert.equal(out.code,"POSE_SEQUENCE_ROOT_DISCONTINUITY",JSON.stringify(out));assert.deepEqual(snapshot(avatar),before);assert.deepEqual(session.getSequenceState(),state);
 assert.equal(run(100,target).status,"ready");
});
test("sequence policy requires coordinated geometry and synchronized lifecycle timestamps",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),input={THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:policies()};
 assert.equal(Adapter.createHingeConstraintSession({...input,sequence:sequencePolicy}).code,"POSE_SEQUENCE_POLICY_INVALID");
 assert.equal(Adapter.createHingeConstraintSession({...input,coordinated,sequence:{...sequencePolicy,maxSampleGapMs:1}}).code,"POSE_SEQUENCE_POLICY_INVALID");
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface,contactLifecycle:lifecyclePolicy,sequence:sequencePolicy}),q=request(T,session,neutral);
 assert.equal(session.apply(q,contactFrame(0),undefined,undefined,undefined,seqFrame(10)).code,"POSE_SEQUENCE_TIMESTAMP_INVALID");
 assert.equal(session.apply(q,contactFrame(0),undefined,undefined,undefined,seqFrame(0)).status,"ready");
 const state=session.getContactLifecycle(),seq=session.getSequenceState();
 assert.equal(session.apply(q,contactFrame(100),undefined,undefined,undefined,seqFrame(90)).code,"POSE_SEQUENCE_CONTACT_TIMESTAMP_MISMATCH");
 assert.deepEqual(session.getContactLifecycle(),state);assert.deepEqual(session.getSequenceState(),seq);
 assert.equal(session.apply(q,contactFrame(100),undefined,undefined,undefined,{elapsedMs:100}).code,"POSE_SEQUENCE_EVIDENCE_REQUIRED");
 assert.equal(session.apply(q,contactFrame(100),undefined,undefined,undefined,seqFrame(100)).status,"ready");
});

const environmentPolicy={source:"synthetic interval environment fixture",transitionConvention:"release_at_interval_start_plant_at_interval_end"};
const environmentSequence={...sequencePolicy,maxStepDegrees:100,maxAngularSpeedDegreesPerSecond:1000,maxRootLocalSpeedUnitsPerSecond:10000};
function environmentSession(T,avatar,f,extra={}){
 return setup(T,avatar,policies(),{coordinated,surface:f.surface,contactLifecycle:lifecyclePolicy,sequence:environmentSequence,sequenceEnvironment:environmentPolicy,...extra});
}
function turnTorso(T,body,axis,angle){
 const rotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(axis.x,axis.y,axis.z),angle*Math.PI/180);
 const out=trunkRequest(body,{x:0,y:0,z:0},{x:0,y:0,z:0});
 for(const [key,vector] of [["upDirection",body.worldBasis.y],["forwardDirection",body.worldBasis.z]]){
  const v=new T.Vector3(vector.x,vector.y,vector.z).applyQuaternion(rotation);
  out.orientation[key]={x:v.x,y:v.y,z:v.z};
 }
 return out;
}
test("both rigs sample stationary held contacts without altering the accepted endpoint",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),session=environmentSession(T,avatar,f),id=f.lowest;
  const run=(time,action)=>session.apply(request(T,session,neutral),contactFrame(time,{[id]:action}),undefined,undefined,undefined,seqFrame(time));
  const first=run(0,"plant");assert.equal(first.status,"ready",JSON.stringify(first));assert.equal(first.sequenceDiagnostics.environmentValidation.status,"ENDPOINT_ONLY");
  const before=snapshot(avatar),out=run(100,"hold");assert.equal(out.status,"ready",JSON.stringify(out));
  const d=out.sequenceDiagnostics.environmentValidation;assert.equal(d.sampledEnvironmentQualified,true);assert.equal(d.intermediateSampleCount,9);
  assert.deepEqual(d.heldContactIds,[id]);assert.ok(d.maxHeldResidualWorldUnits<=lifecyclePolicy.maxDriftWorldUnits);assert.equal(d.continuousContactVerified,false);
  assert.deepEqual(snapshot(avatar),before);
  console.log("POSE_ENVIRONMENT_FIXTURE",rel,JSON.stringify(d));
 }
});
test("held anchor drift between independently valid endpoint poses rejects and restores transaction",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true}),id=f.lowest;
 const session=environmentSession(T,avatar,f,{torso,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:.5},contactLifecycle:{...lifecyclePolicy,maxDriftWorldUnits:.0001}});
 const root=rootWorld(T,avatar,session),run=(time,action,yaw)=>session.apply(request(T,session,neutral),contactFrame(time,{[id]:action}),turnTorso(T,body,body.worldBasis.y,yaw),rootTarget(root),undefined,seqFrame(time));
 assert.equal(run(0,"plant",0).status,"ready");const state=session.getContactLifecycle(),seq=session.getSequenceState(),before=snapshot(avatar);
 const failed=run(100,"hold",35);
 assert.equal(failed.code,"POSE_SEQUENCE_INTERPOLATED_CONTACT_INVALID",JSON.stringify(failed));assert.equal(failed.coordinatedValidation.status,"PASS");assert.equal(failed.surfaceValidation.status,"PASS");
 assert.ok(failed.detail.elapsedMs>0&&failed.detail.elapsedMs<100);assert.equal(failed.detail.firstFailure.id,id);
 assert.deepEqual(snapshot(avatar),before);assert.deepEqual(session.getContactLifecycle(),state);assert.deepEqual(session.getSequenceState(),seq);
 assert.equal(run(100,"hold",0).status,"ready");
});
test("release and plant interval convention allows travel without imposing a stale anchor",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),session=environmentSession(T,avatar,f,{rootSolve:rootSolvePolicy}),id=f.lowest;
 const root=rootWorld(T,avatar,session),shift=root.clone().add(tangentShift(T,f,.025));
 const run=(time,action,target)=>session.apply(request(T,session,neutral),contactFrame(time,{[id]:action}),undefined,rootTarget(target),undefined,seqFrame(time));
 assert.equal(run(0,"plant",root).status,"ready");const old=stateFor(session,id).anchor;
 const released=run(100,"release",shift);assert.equal(released.status,"ready",JSON.stringify(released));assert.deepEqual(released.sequenceDiagnostics.environmentValidation.heldContactIds,[]);
 const planted=run(200,"plant",shift);assert.equal(planted.status,"ready",JSON.stringify(planted));assert.deepEqual(planted.sequenceDiagnostics.environmentValidation.heldContactIds,[]);
 const next=stateFor(session,id).anchor;assert.ok(new T.Vector3(next.x,next.y,next.z).distanceTo(new T.Vector3(old.x,old.y,old.z))>.024);
 assert.equal(run(300,"hold",shift).status,"ready");
});
test("free support penetration between above-plane endpoints fails sampled environment gate",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
 f.surface.plane.origin=f.asPoint(f.points[f.lowest].clone().addScaledVector(f.normal,.005));
 const session=environmentSession(T,avatar,f,{torso}),run=(time,pitch)=>session.apply(request(T,session,neutral),contactFrame(time),turnTorso(T,body,body.worldBasis.x,pitch),undefined,undefined,seqFrame(time));
 assert.equal(run(0,-40).status,"ready");const before=snapshot(avatar);
 const failed=run(100,40);assert.equal(failed.code,"POSE_SEQUENCE_INTERPOLATED_SURFACE_INVALID",JSON.stringify(failed));
 assert.equal(failed.surfaceValidation.status,"PASS");assert.equal(failed.detail.firstFailure.type,"SUPPORT_SURFACE_PENETRATION");
 assert.deepEqual(snapshot(avatar),before);assert.equal(session.getSequenceState().frameCount,1);
});
test("environment gate requires explicit lifecycle convention and rejects external scene relocation",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),input={THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:policies(),coordinated,surface:f.surface,sequence:environmentSequence};
 assert.equal(Adapter.createHingeConstraintSession({...input,sequenceEnvironment:environmentPolicy}).code,"POSE_SEQUENCE_ENVIRONMENT_POLICY_INVALID");
 assert.equal(Adapter.createHingeConstraintSession({...input,contactLifecycle:lifecyclePolicy,sequenceEnvironment:{...environmentPolicy,transitionConvention:"guess"}}).code,"POSE_SEQUENCE_ENVIRONMENT_POLICY_INVALID");
 const session=environmentSession(T,avatar,f),run=time=>session.apply(request(T,session,neutral),contactFrame(time),undefined,undefined,undefined,seqFrame(time));
 assert.equal(run(0).status,"ready");const old=avatar.position.clone();avatar.position.x+=.01;
 assert.equal(run(100).code,"POSE_SEQUENCE_EXTERNAL_TRANSFORM_CHANGED");assert.equal(session.getSequenceState().frameCount,1);
 avatar.position.copy(old);assert.equal(run(100).status,"ready");
});

test("environment intervals shorter than the maximum sampling gap still qualify an interior pose",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),session=environmentSession(T,avatar,f),id=f.lowest;
  const run=(time,action)=>session.apply(request(T,session,neutral),contactFrame(time,{[id]:action}),undefined,undefined,undefined,seqFrame(time));
  assert.equal(run(0,"plant").status,"ready");
  const before=snapshot(avatar),out=run(1,"hold");
  assert.equal(out.status,"ready",JSON.stringify(out));
  assert.equal(out.sequenceDiagnostics.intervalMs,1);
  assert.equal(out.sequenceDiagnostics.intermediateSampleCount,1);
  const d=out.sequenceDiagnostics.environmentValidation;
  assert.equal(d.status,"PASS");assert.equal(d.intermediateSampleCount,1);
  assert.equal(d.sampledEnvironmentQualified,true);assert.deepEqual(d.heldContactIds,[id]);
  assert.ok(Number.isFinite(d.maxHeldResidualWorldUnits));
  assert.equal(d.continuousContactVerified,false);
  assert.deepEqual(snapshot(avatar),before);
 }
});

const collisionFixture=(proxies)=>({source:"synthetic canonical skeletal capsule fixture",maxOverlapWorldUnits:0,proxies});
const capsule=(segmentId,radiusWorldUnits)=>({segmentId,radiusWorldUnits});
test("declared canonical capsules on both actual rigs qualify endpoints and interior samples with adjacent exclusion",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),session=environmentSession(T,avatar,f,{sequenceCollision:collisionFixture([
   capsule("LeftArm:LeftForeArm",.001),capsule("LeftForeArm:LeftHand",.001),capsule("RightArm:RightForeArm",.001)])});
  const run=time=>session.apply(request(T,session,neutral),contactFrame(time),undefined,undefined,undefined,seqFrame(time));
  const first=run(0);assert.equal(first.status,"ready",JSON.stringify(first));assert.equal(first.sequenceDiagnostics.collisionValidation.status,"ENDPOINT_ONLY");
  const before=snapshot(avatar),out=run(100);assert.equal(out.status,"ready",JSON.stringify(out));
  const d=out.sequenceDiagnostics.collisionValidation;
  assert.equal(d.proxyCount,3);assert.equal(d.pairCount,2);assert.equal(d.excludedAdjacentPairCount,1);assert.equal(d.intermediateSampleCount,9);
  assert.ok(d.minSignedClearanceWorldUnits>0);assert.equal(d.maxOverlapWorldUnits,0);assert.equal(d.sampledCollisionQualified,true);
  assert.equal(out.sequenceDiagnostics.sampledSequenceQualified,true);assert.equal(d.sweptCollisionVerified,false);assert.equal(out.animationEligible,false);
  assert.deepEqual(snapshot(avatar),before);
  console.log("POSE_COLLISION_FIXTURE",rel,JSON.stringify(d));
 }
});
test("collision policy rejects unknown, duplicate, adjacent-only and oversized canonical proxies",async()=>{
 const {T,avatar}=await load(),input={THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:policies(),coordinated,sequence:sequencePolicy};
 const make=proxies=>Adapter.createHingeConstraintSession({...input,sequenceCollision:collisionFixture(proxies)});
 const a=capsule("LeftArm:LeftForeArm",.001),b=capsule("LeftForeArm:LeftHand",.001);
 assert.equal(make([a,b]).code,"POSE_SEQUENCE_COLLISION_NO_NONADJACENT_PAIRS");
 assert.equal(make([a,a]).code,"POSE_SEQUENCE_COLLISION_PROXY_INVALID");
 assert.equal(make([a,capsule("native_unknown",.001)]).code,"POSE_SEQUENCE_COLLISION_PROXY_INVALID");
 assert.equal(make([a,capsule("RightArm:RightForeArm",100)]).code,"POSE_SEQUENCE_COLLISION_PROXY_INVALID");
});
test("overlapping nonadjacent capsules reject endpoint and preserve rig and sequence history",async()=>{
 const {T,avatar}=await load(),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
 avatar.updateWorldMatrix(true,true);
 const point=id=>avatar.getObjectByName(body.canonicalMap[id]).getWorldPosition(new T.Vector3());
 // Choose two consecutive-but-not-adjacent torso segments; at most
 // the intervening segment separates their nearest endpoints.
 const chain=["Hips","Spine","Spine1","Spine2","Neck","Head"];
 let selected=null;
 for(let i=0;i<chain.length-3;i++){
  const a=point(chain[i]),b=point(chain[i+1]),c=point(chain[i+2]),d=point(chain[i+3]);
  const r1=a.distanceTo(b)*.95,r2=c.distanceTo(d)*.95;
  if(r1>1e-8&&r2>1e-8&&r1+r2>b.distanceTo(c)+1e-6){
   selected=[capsule(chain[i]+":"+chain[i+1],r1),capsule(chain[i+2]+":"+chain[i+3],r2)];break;
  }
 }
 assert.ok(selected,"fixture needs overlapping nonadjacent torso capsules");
 const session=setup(T,avatar,policies(),{coordinated,sequence:sequencePolicy,sequenceCollision:collisionFixture(selected)});
 const before=snapshot(avatar),state=session.getSequenceState();
 const out=session.apply(request(T,session,neutral),[],undefined,undefined,undefined,seqFrame(0));
 assert.equal(out.code,"POSE_SEQUENCE_ENDPOINT_COLLISION_INVALID",JSON.stringify(out));assert.equal(out.restored,true);
 assert.ok(out.detail.firstFailure.overlapWorldUnits>0);assert.deepEqual(snapshot(avatar),before);assert.deepEqual(session.getSequenceState(),state);
});

test("clear endpoints with a sampled intermediate capsule collision reject atomically on actual rigs",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const {T,avatar}=await load(rel),baseline=setup(T,avatar),map=baseline.calibration.canonicalMap;
  const arm=avatar.getObjectByName(map.LeftArm),elbow=avatar.getObjectByName(map.LeftForeArm);
  const armRest=arm.quaternion.clone(),elbowRest=elbow.quaternion.clone();
  const point=id=>avatar.getObjectByName(map[id]).getWorldPosition(new T.Vector3());
  const moving=["LeftForeArm","LeftHand"];
  const targets=[["Hips","Spine"],["Spine","Spine1"],["Spine1","Spine2"],["Spine2","Neck"],["Neck","Head"],
   ["RightArm","RightForeArm"],["RightForeArm","RightHand"],["LeftUpLeg","LeftLeg"],["RightUpLeg","RightLeg"]].filter(pair=>pair.every(id=>map[id]));
  // Independent bounded numerical distance: sample one axis against
  // exact point-to-segment projections. The sampled minimum overstates
  // the true distance by no more than axisLength/(2*subdivisions).
  const bounds=(a,b,c,d)=>{
   const v=d.clone().sub(c),len=v.lengthSq(),n=80;
   if(len<=1e-18)return null;
   let best=Infinity;
   for(let k=0;k<=n;k++){
    const p=a.clone().lerp(b,k/n),t=Math.max(0,Math.min(1,p.clone().sub(c).dot(v)/len));
    best=Math.min(best,p.distanceTo(c.clone().addScaledVector(v,t)));
   }
   return {low:Math.max(0,best-a.distanceTo(b)/(2*n)),high:best};
  };
  const axes=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1),
   new T.Vector3(1,1,0).normalize(),new T.Vector3(1,0,1).normalize(),new T.Vector3(0,1,1).normalize(),
   new T.Vector3(1,-1,0).normalize(),new T.Vector3(1,0,-1).normalize(),new T.Vector3(0,1,-1).normalize()];
  let selected=null;
  avatar.updateWorldMatrix(true,true);
  const movingLength=point(moving[0]).distanceTo(point(moving[1]));
  // Search only a finite, deterministic engineering fixture space.
  // No collision engine result is used to select the fixture.
  try{
   search:for(const axis of axes)for(const angle of [-180,-150,-120,-90,-60,-30,0,30,60,90,120,150,180]){
    const q=armRest.clone().normalize().multiply(new T.Quaternion().setFromAxisAngle(axis,angle*Math.PI/180));
    arm.quaternion.copy(q);
    const poses=[0,45,90].map(flex=>{
     elbow.quaternion.fromArray(request(T,baseline,{...neutral,left_elbow:flex}).left_elbow);
     avatar.updateWorldMatrix(true,true);
     return {a:point(moving[0]),b:point(moving[1]),targets:targets.map(pair=>pair.map(point))};
    });
    for(let i=0;i<targets.length;i++){
     const pair=targets[i],dist=poses.map(p=>bounds(p.a,p.b,...p.targets[i]));
     if(dist.some(d=>!d))continue;
     const fixedLength=poses[0].targets[i][0].distanceTo(poses[0].targets[i][1]);
     const low=dist[1].high,high=Math.min(dist[0].low,dist[2].low,movingLength+fixedLength);
     if(high-low<.004||fixedLength<=1e-9)continue;
     const sum=(low+high)/2,r1=sum*movingLength/(movingLength+fixedLength),r2=sum-r1;
     selected={q:q.clone(),proxies:[capsule(moving.join(":"),r1),capsule(pair.join(":"),r2)],dist,sum};break search;
    }
   }
  }finally{arm.quaternion.copy(armRest);elbow.quaternion.copy(elbowRest);avatar.updateWorldMatrix(true,true);baseline.dispose();}
  assert.ok(selected,"no independently bounded mid-interval collision fixture on "+rel);
  const policy={coordinated,sequence:environmentSequence,sequenceCollision:collisionFixture(selected.proxies)};
  const session=setup(T,avatar,policies(),policy);
  arm.quaternion.copy(selected.q);
  const run=(time,flex)=>session.apply(request(T,session,{...neutral,left_elbow:flex}),[],undefined,undefined,undefined,seqFrame(time));
  const first=run(0,0);assert.equal(first.status,"ready",JSON.stringify(first));
  const before=snapshot(avatar),state=session.getSequenceState();
  const failed=run(100,90);
  assert.equal(failed.code,"POSE_SEQUENCE_INTERPOLATED_COLLISION_INVALID",JSON.stringify(failed));
  assert.equal(failed.coordinatedValidation.status,"PASS");assert.equal(failed.restored,true);
  assert.ok(failed.detail.elapsedMs>0&&failed.detail.elapsedMs<100);
  assert.ok(failed.detail.firstFailure.overlapWorldUnits>0);
  assert.deepEqual(snapshot(avatar),before);assert.deepEqual(session.getSequenceState(),state);
  assert.equal(run(100,0).status,"ready");session.dispose();
  // Recalibrate from exact rest and independently commit the other
  // endpoint as the first pose, so no interval check can mask its result.
  arm.quaternion.copy(armRest);elbow.quaternion.copy(elbowRest);avatar.updateWorldMatrix(true,true);
  const other=setup(T,avatar,policies(),policy);arm.quaternion.copy(selected.q);
  const end=other.apply(request(T,other,{...neutral,left_elbow:90}),[],undefined,undefined,undefined,seqFrame(0));
  assert.equal(end.status,"ready",JSON.stringify(end));
  assert.ok(end.sequenceDiagnostics.collisionValidation.minSignedClearanceWorldUnits>0);
  console.log("POSE_COLLISION_INTERIOR_FIXTURE",rel,JSON.stringify({proxies:selected.proxies,independentDistanceBounds:selected.dist,
   radiusSum:selected.sum,firstClearance:first.sequenceDiagnostics.collisionValidation.minSignedClearanceWorldUnits,
   lastClearance:end.sequenceDiagnostics.collisionValidation.minSignedClearanceWorldUnits,failure:failed.detail}));
 }
});

const acceptanceRigs=["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"];
function integratedAcceptanceSession(T,avatar,f){
 return environmentSession(T,avatar,f,{torso,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy,convergence:convergencePolicy,
  sequenceCollision:collisionFixture([capsule("LeftArm:LeftForeArm",.001),capsule("LeftForeArm:LeftHand",.001),capsule("RightArm:RightForeArm",.001),
   capsule("LeftUpLeg:LeftLeg",.001),capsule("RightUpLeg:RightLeg",.001)])});
}
function assertIntegratedFrame(out,time,held){
 assert.equal(out.status,"ready",JSON.stringify(out));
 assert.equal(out.hingeConstraintsApplied,true);assert.equal(out.torsoCoordinationApplied,true);
 assert.equal(out.segmentRevalidated,true);assert.equal(out.supportPlaneValidated,true);assert.equal(out.contactLifecycleApplied,true);
 assert.equal(out.rootSolveApplied,true);assert.equal(out.limbSolveApplied,true);assert.equal(out.observationTargetsValidated,true);
 assert.equal(out.convergenceDiagnostics.status,"PASS");
 const d=out.sequenceDiagnostics;
 assert.equal(d.elapsedMs,time);assert.equal(d.sampledSequenceQualified,time>0);
 assert.equal(d.environmentValidation.status,time?"PASS":"ENDPOINT_ONLY");
 assert.equal(d.collisionValidation.status,time?"PASS":"ENDPOINT_ONLY");
 assert.deepEqual(d.environmentValidation.heldContactIds,held);
 assert.equal(d.collisionValidation.proxyCount,5);
 assert.equal(d.collisionValidation.intermediateSampleCount,time?9:0);
 assert.equal(d.environmentValidation.intermediateSampleCount,time?9:0);
 assert.equal(out.fullBodyPoseVerified,false);assert.equal(out.animationEligible,false);
 assert.equal(d.continuousContactVerified,false);assert.equal(d.sweptCollisionVerified,false);
 return d;
}
test("E.8A integrated supported upper-body articulation and release-replant sequence on both rigs",async()=>{
 for(const rel of acceptanceRigs){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
  const session=integratedAcceptanceSession(T,avatar,f),id=f.lowest;
  const origin=rootWorld(T,avatar,session),shift=origin.clone().add(tangentShift(T,f,.015));
  const run=(time,action,flex,twist,target,observed=target)=>session.apply(request(T,session,{...neutral,left_elbow:flex}),
   contactFrame(time,{[id]:action}),trunkRequest(body,{x:0,y:twist,z:0},{x:0,y:0,z:0}),rootTarget(target),observe(observed),seqFrame(time));
  const d0=assertIntegratedFrame(run(0,"plant",0,0,origin),0,[]);
  const anchor=stateFor(session,id).anchor;
  const d1=assertIntegratedFrame(run(100,"hold",20,3,origin),100,[id]);
  assert.deepEqual(stateFor(session,id).anchor,anchor);
  const before=snapshot(avatar),rootBefore=rootWorld(T,avatar,session).toArray(),state=session.getContactLifecycle(),seq=session.getSequenceState();
  const bad=run(200,"release",10,0,shift,shift.clone().add(new T.Vector3(10,0,0)));
  assert.equal(bad.code,"COUPLED_CONVERGENCE_EXHAUSTED",JSON.stringify(bad));assert.equal(bad.restored,true);
  assert.deepEqual(snapshot(avatar),before);assert.deepEqual(rootWorld(T,avatar,session).toArray(),rootBefore);
  assert.deepEqual(session.getContactLifecycle(),state);assert.deepEqual(session.getSequenceState(),seq);
  const d2=assertIntegratedFrame(run(200,"release",10,0,shift),200,[]);
  const d3=assertIntegratedFrame(run(300,"plant",0,0,shift),300,[]);
  const newAnchor=stateFor(session,id).anchor;
  assert.ok(new T.Vector3(newAnchor.x,newAnchor.y,newAnchor.z).distanceTo(new T.Vector3(anchor.x,anchor.y,anchor.z))>.014);
  const d4=assertIntegratedFrame(run(400,"hold",15,2,shift),400,[id]);
  assert.equal(session.getSequenceState().frameCount,5);
  console.log("MI16E8A_SUPPORTED_FIXTURE",rel,JSON.stringify({frameCount:5,intermediateSamples:[d0,d1,d2,d3,d4].reduce((n,d)=>n+d.intermediateSampleCount,0),
   heldId:id,final:d4,failedObservationCode:bad.code}));
 }
});
test("E.8A integrated bilateral and asymmetric knee articulation with explicitly free contacts on both rigs",async()=>{
 for(const rel of acceptanceRigs){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
  // Deliberately declare a plane below the free articulation envelope.
  // No plant, weight bearing, squat, lunge or physical floor claim.
  f.surface.plane.origin=f.asPoint(f.points[f.lowest].clone().addScaledVector(f.normal,-.15));
  const session=integratedAcceptanceSession(T,avatar,f),origin=rootWorld(T,avatar,session);
  const rows=[[0,0,0,0],[100,15,15,3],[200,25,10,5],[300,0,0,0]];
  let samples=0;
  for(const [time,left,right,pitch] of rows){
   const out=session.apply(request(T,session,{...neutral,left_knee:left,right_knee:right}),contactFrame(time),
    trunkRequest(body,{x:pitch,y:0,z:0},{x:0,y:0,z:0}),rootTarget(origin),observe(origin),seqFrame(time));
   const d=assertIntegratedFrame(out,time,[]);samples+=d.intermediateSampleCount;
   assert.equal(out.surfaceValidation.activeContactCount,0);
   for(const [id,angle] of [["left_knee",left],["right_knee",right]]){
    const ref=session.calibration.axes[id],bone=avatar.getObjectByName(ref.nativeName);
    near(Core.measureHingeRotation(ref,bone.quaternion.toArray()).restRelativeFlexionDegrees,angle);
   }
  }
  assert.equal(session.getSequenceState().frameCount,4);
  console.log("MI16E8A_FREE_KNEE_FIXTURE",rel,JSON.stringify({frameCount:4,intermediateSamples:samples,activeContacts:0,sequence:rows}));
 }
});

const explicitLimbIds=["LeftArm","RightArm","LeftUpLeg","RightUpLeg","LeftHand","RightHand","LeftFoot","RightFoot"];
const explicitSeedPolicy=(limit=110)=>({source:"synthetic declared limb rotation envelope",coordinateSpace:"rest_relative_local_quaternion",
 maxRotationDegrees:Object.fromEntries(explicitLimbIds.map(id=>[id,limit]))});
function explicitSeed(T,angles={}){
 return {source:"synthetic declared local rotation seed",rotations:Object.fromEntries(explicitLimbIds.map(id=>[id,
  new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),(angles[id]??0)*Math.PI/180).toArray()]))};
}
test("E.8B1 explicit canonical limb seeds are rest-relative, transactional and sequence-qualified on both rigs",async()=>{
 for(const rel of acceptanceRigs){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
  f.surface.plane.origin=f.asPoint(f.points[f.lowest].clone().addScaledVector(f.normal,-.3));
  const map=body.canonicalMap,rest=new Map(explicitLimbIds.map(id=>[id,avatar.getObjectByName(map[id]).quaternion.clone().normalize()]));
  const seedPolicy=explicitSeedPolicy(),session=environmentSession(T,avatar,f,{torso,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy,
   convergence:convergencePolicy,limbSeed:seedPolicy,sequenceCollision:collisionFixture([
    capsule("LeftArm:LeftForeArm",.001),capsule("LeftForeArm:LeftHand",.001),capsule("RightArm:RightForeArm",.001),
    capsule("LeftUpLeg:LeftLeg",.001),capsule("RightUpLeg:RightLeg",.001)])});
  const origin=rootWorld(T,avatar,session);
  const run=(time,seed,observed=origin)=>session.apply(request(T,session,neutral),contactFrame(time),
    trunkRequest(body,{x:0,y:0,z:0},{x:0,y:0,z:0}),rootTarget(origin),observe(observed),seqFrame(time),seed);
  assertIntegratedFrame(run(0,explicitSeed(T)),0,[]);
  const angles={LeftArm:12,RightArm:-15,LeftUpLeg:8,RightUpLeg:-10,LeftHand:6,RightHand:-7,LeftFoot:4,RightFoot:-5};
  const seed=explicitSeed(T,angles),before=snapshot(avatar),seq=session.getSequenceState(),state=session.getContactLifecycle();
  const invalid=run(100,seed,origin.clone().add(new T.Vector3(10,0,0)));
  assert.equal(invalid.code,"COUPLED_CONVERGENCE_EXHAUSTED",JSON.stringify(invalid));assert.equal(invalid.restored,true);
  assert.deepEqual(snapshot(avatar),before);assert.deepEqual(session.getSequenceState(),seq);assert.deepEqual(session.getContactLifecycle(),state);
  // Session policy is copied; caller edits cannot change the envelope.
  seedPolicy.maxRotationDegrees.LeftArm=0;
  const out=run(100,seed);assertIntegratedFrame(out,100,[]);
  assert.equal(out.limbSeedApplied,true);assert.equal(out.limbSeedDiagnostics.measurements.length,8);
  assert.equal(out.limbSeedDiagnostics.anatomicalRomVerified,false);
  for(const id of explicitLimbIds){
   const node=avatar.getObjectByName(map[id]),expected=rest.get(id).clone().multiply(new T.Quaternion().fromArray(seed.rotations[id])).normalize();
   assert.ok(1-Math.abs(node.quaternion.dot(expected))<1e-7,id);
   near(out.limbSeedDiagnostics.measurements.find(m=>m.canonicalId===id).finalDegrees,Math.abs(angles[id]));
  }
  const end=run(200,explicitSeed(T));assertIntegratedFrame(end,200,[]);
  for(const id of explicitLimbIds)assert.ok(1-Math.abs(avatar.getObjectByName(map[id]).quaternion.dot(rest.get(id)))<1e-7,id);
  console.log("MI16E8B1_LIMB_SEED_FIXTURE",rel,JSON.stringify({canonicalCount:8,frameCount:3,samples:18,
   measurements:out.limbSeedDiagnostics.measurements,rollback:invalid.restored}));
 }
});
test("E.8B1 seed requests are complete, bounded and never silently ignored",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar),input={THREE:T,avatar,compatibility:Compat,restPoseValid:true,policies:policies(),
  coordinated,surface:f.surface,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy};
 assert.equal(Adapter.createHingeConstraintSession({...input,limbSolve:undefined,limbSeed:explicitSeedPolicy()}).code,"CANONICAL_LIMB_SEED_POLICY_INVALID");
 assert.equal(Adapter.createHingeConstraintSession({...input,limbSeed:explicitSeedPolicy(180)}).code,"CANONICAL_LIMB_SEED_POLICY_INVALID");
 const legacy=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy});
 const root=rootWorld(T,avatar,legacy),q=request(T,legacy,neutral);
 assert.equal(legacy.apply(q,[],undefined,rootTarget(root),undefined,undefined,explicitSeed(T)).code,"CANONICAL_LIMB_SEED_POLICY_REQUIRED");
 legacy.dispose();
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy,limbSeed:explicitSeedPolicy(30)});
 const before=snapshot(avatar),run=seed=>session.apply(q,[],undefined,rootTarget(root),undefined,undefined,seed);
 assert.equal(run(undefined).code,"CANONICAL_LIMB_SEED_REQUEST_INCOMPLETE");
 const missing=explicitSeed(T);delete missing.rotations.LeftArm;
 assert.equal(run(missing).code,"CANONICAL_LIMB_SEED_REQUEST_INCOMPLETE");
 const wrong=explicitSeed(T);wrong.rotations.LeftArm=[0,0,0,2];
 assert.equal(run(wrong).code,"CANONICAL_LIMB_SEED_ROTATION_INVALID");
 assert.equal(run(explicitSeed(T,{LeftArm:40})).code,"CANONICAL_LIMB_SEED_LIMIT_EXCEEDED");
 assert.deepEqual(snapshot(avatar),before);
});
test("E.8B1 individually bounded endpoint seeds can violate the sampled rest-relative envelope",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar);
 f.surface.plane.origin=f.asPoint(f.points[f.lowest].clone().addScaledVector(f.normal,-.3));
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy,
  limbSeed:explicitSeedPolicy(110),sequence:{...environmentSequence,maxStepDegrees:179,maxAngularSpeedDegreesPerSecond:2000}});
 const root=rootWorld(T,avatar,session),run=(time,angle)=>session.apply(request(T,session,neutral),[],undefined,rootTarget(root),
  undefined,seqFrame(time),explicitSeed(T,{LeftHand:angle}));
 assert.equal(run(0,100).status,"ready");const before=snapshot(avatar),state=session.getSequenceState();
 const bad=run(100,-100);
 assert.equal(bad.code,"POSE_SEQUENCE_INTERPOLATED_LIMB_SEED_LIMIT",JSON.stringify(bad));
 assert.equal(bad.detail.canonicalId,"LeftHand");assert.ok(bad.detail.degrees>110);
 assert.equal(bad.restored,true);assert.deepEqual(snapshot(avatar),before);assert.deepEqual(session.getSequenceState(),state);
 assert.equal(run(100,90).status,"ready");
});

test("E.8B1 seed-only short intervals still sample and reject an invalid intermediate rotation",async()=>{
 const {T,avatar}=await load(),f=surfaceFixture(T,avatar);
 f.surface.plane.origin=f.asPoint(f.points[f.lowest].clone().addScaledVector(f.normal,-.3));
 const session=setup(T,avatar,policies(),{coordinated,surface:f.surface,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy,
  limbSeed:explicitSeedPolicy(110),sequence:{...environmentSequence,maxStepDegrees:179,maxAngularSpeedDegreesPerSecond:200000}});
 const root=rootWorld(T,avatar,session),run=(time,angle)=>session.apply(request(T,session,neutral),[],undefined,rootTarget(root),
  undefined,seqFrame(time),explicitSeed(T,{LeftHand:angle}));
 assert.equal(run(0,100).status,"ready");
 const before=snapshot(avatar),state=session.getSequenceState(),bad=run(1,-100);
 assert.equal(bad.code,"POSE_SEQUENCE_INTERPOLATED_LIMB_SEED_LIMIT",JSON.stringify(bad));
 assert.equal(bad.detail.canonicalId,"LeftHand");assert.equal(bad.detail.elapsedMs,.5);
 assert.ok(bad.detail.degrees>110);assert.equal(bad.restored,true);
 assert.deepEqual(snapshot(avatar),before);assert.deepEqual(session.getSequenceState(),state);
 const good=run(1,90);assert.equal(good.status,"ready",JSON.stringify(good));
 assert.equal(good.sequenceDiagnostics.intermediateSampleCount,1);
});

test("E.8B2 prone orientation and bilateral elbow articulation prerequisite on both rigs",async()=>{
 for(const rel of acceptanceRigs){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
  // Free-space diagnostic only: no ground or four-contact acceptance claim.
  f.surface.plane.origin=f.asPoint(f.points[f.lowest].clone().addScaledVector(f.normal,-3*body.torsoScaleWorld));
  const session=environmentSession(T,avatar,f,{torso,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy,
   convergence:convergencePolicy,limbSeed:explicitSeedPolicy(),sequenceCollision:collisionFixture([
    capsule("LeftArm:LeftForeArm",.001),capsule("LeftForeArm:LeftHand",.001),capsule("RightArm:RightForeArm",.001),
    capsule("LeftUpLeg:LeftLeg",.001),capsule("RightUpLeg:RightLeg",.001)])});
  const origin=rootWorld(T,avatar,session),map=body.canonicalMap;
  const hips=avatar.getObjectByName(map.Hips),rest=hips.getWorldQuaternion(new T.Quaternion());
  const axis=new T.Vector3(body.worldBasis.x.x,body.worldBasis.x.y,body.worldBasis.x.z);
  const expected=new T.Quaternion().setFromAxisAngle(axis,Math.PI/2).multiply(rest);
  const rows=[[0,0],[100,20],[200,0]];
  for(const [time,flex] of rows){
   const out=session.apply(request(T,session,{...neutral,left_elbow:flex,right_elbow:flex}),contactFrame(time),
    turnTorso(T,body,body.worldBasis.x,90),rootTarget(origin),observe(origin),seqFrame(time),explicitSeed(T));
   assertIntegratedFrame(out,time,[]);
   assert.equal(out.limbSeedApplied,true);
   assert.equal(out.surfaceValidation.activeContactCount,0);
   assert.ok(1-Math.abs(hips.getWorldQuaternion(new T.Quaternion()).dot(expected))<1e-7);
   for(const id of ["left_elbow","right_elbow"]){
    const ref=session.calibration.axes[id],node=avatar.getObjectByName(ref.nativeName);
    near(Core.measureHingeRotation(ref,node.quaternion.toArray()).restRelativeFlexionDegrees,flex);
   }
   console.log("MI16E8B2_PRONE_DIAGNOSTIC",rel,JSON.stringify({time,flex,supports:out.surfaceValidation.measurements,
    intermediateSamples:out.sequenceDiagnostics.intermediateSampleCount,physicalContactVerified:false}));
  }
  assert.equal(session.getSequenceState().frameCount,3);
 }
});

test("E.8B2 canonical terminal seeds align four support normals on both rigs",async()=>{
 for(const rel of acceptanceRigs){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
  const refs=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true}).references;
  const map=body.canonicalMap,rest=new Map(explicitLimbIds.map(id=>[id,avatar.getObjectByName(map[id]).quaternion.clone().normalize()]));
  f.surface.plane.origin=f.asPoint(f.points[f.lowest].clone().addScaledVector(f.normal,-3*body.torsoScaleWorld));
  const session=environmentSession(T,avatar,f,{torso,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy,
   convergence:convergencePolicy,limbSeed:explicitSeedPolicy(170)});
  const origin=rootWorld(T,avatar,session),orientation=turnTorso(T,body,body.worldBasis.x,90);
  const run=(time,seed)=>session.apply(request(T,session,neutral),contactFrame(time),orientation,rootTarget(origin),observe(origin),seqFrame(time),seed);
  const first=run(0,explicitSeed(T));assert.equal(first.status,"ready",JSON.stringify(first));
  const before=snapshot(avatar),seed=explicitSeed(T),wanted=f.normal.clone().negate();
  for(const [id,ref] of Object.entries(refs)){
   const canonical=(id.startsWith("left")?"Left":"Right")+(id.endsWith("hand")?"Hand":"Foot");
   const node=avatar.getObjectByName(map[canonical]),world=node.getWorldQuaternion(new T.Quaternion());
   const supportNode=avatar.getObjectByName(ref.nativeName);
   const normal=new T.Vector3(ref.normalBoneLocal.x,ref.normalBoneLocal.y,ref.normalBoneLocal.z).applyQuaternion(supportNode.getWorldQuaternion(new T.Quaternion())).normalize();
   const target=new T.Quaternion().setFromUnitVectors(normal,wanted).multiply(world);
   const local=node.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(target);
   seed.rotations[canonical]=rest.get(canonical).clone().invert().multiply(local).normalize().toArray();
  }
  assert.deepEqual(snapshot(avatar),before);
  const halfway=explicitSeed(T);
  for(const id of explicitLimbIds)halfway.rotations[id]=new T.Quaternion().slerp(new T.Quaternion().fromArray(seed.rotations[id]),.5).normalize().toArray();
  const mid=run(100,halfway);assert.equal(mid.status,"ready",JSON.stringify(mid));
  const out=run(200,seed);assert.equal(out.status,"ready",JSON.stringify(out));
  assert.equal(out.surfaceValidation.activeContactCount,0);
  for(const m of out.surfaceValidation.measurements)assert.ok(m.normalErrorDegrees<.001,JSON.stringify(m));
  console.log("MI16E8B2_SUPPORT_ALIGNMENT",rel,JSON.stringify(out.surfaceValidation.measurements));
 }
});

test("E.8B2 independent common-plane feasibility for four aligned support references",async()=>{
 for(const rel of acceptanceRigs){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
  const refs=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true}).references,map=body.canonicalMap;
  const rest=new Map(explicitLimbIds.map(id=>[id,avatar.getObjectByName(map[id]).quaternion.clone()]));
  // Independent FK fixture, not a committed adapter pose.
  const hips=avatar.getObjectByName(map.Hips),axis=new T.Vector3(body.worldBasis.x.x,body.worldBasis.x.y,body.worldBasis.x.z);
  const base=hips.getWorldQuaternion(new T.Quaternion()),parent=hips.parent.getWorldQuaternion(new T.Quaternion()).invert();
  const evaluate=degrees=>{
   for(const id of explicitLimbIds)avatar.getObjectByName(map[id]).quaternion.copy(rest.get(id));
   hips.quaternion.copy(parent.clone().multiply(new T.Quaternion().setFromAxisAngle(axis,degrees*Math.PI/180).multiply(base)));
   avatar.updateWorldMatrix(true,true);
   for(const [id,ref] of Object.entries(refs)){
    const canonical=(id.startsWith("left")?"Left":"Right")+(id.endsWith("hand")?"Hand":"Foot");
    const node=avatar.getObjectByName(map[canonical]),support=avatar.getObjectByName(ref.nativeName);
    const normal=new T.Vector3(ref.normalBoneLocal.x,ref.normalBoneLocal.y,ref.normalBoneLocal.z).applyQuaternion(support.getWorldQuaternion(new T.Quaternion())).normalize();
    const target=new T.Quaternion().setFromUnitVectors(normal,f.normal.clone().negate()).multiply(node.getWorldQuaternion(new T.Quaternion()));
    node.quaternion.copy(node.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(target));avatar.updateWorldMatrix(true,true);
   }
   const heights=Object.fromEntries(Object.entries(refs).map(([id,ref])=>{
    const p=ref.pointBoneLocal,o=f.surface.offsets[id].pointOffsetBoneLocal;
    return [id,avatar.getObjectByName(ref.nativeName).localToWorld(new T.Vector3(p.x+o.x,p.y+o.y,p.z+o.z)).dot(f.normal)];
   }));
   const values=Object.values(heights),spread=Math.max(...values)-Math.min(...values);
   return {degrees,heights,spread,minimumUniformTranslationResidual:spread/2};
  };
  const baseline=evaluate(90),rows=[];
  for(let d=70;d<=110;d+=.25)rows.push(evaluate(d));
  const best=rows.reduce((a,b)=>a.spread<b.spread?a:b);
  assert.ok(Number.isFinite(best.spread));assert.ok(best.spread<=baseline.spread+1e-8);
  assert.ok(Math.abs(best.minimumUniformTranslationResidual*2-best.spread)<1e-12);
  console.log("MI16E8B2_PLANE_FEASIBILITY",rel,JSON.stringify({baseline,best,commonPlaneFeasible:best.spread<=.002,physicalContactVerified:false}));
 }
});

test("E.8B2 adaptive proximal articulation reduces four-support plane residual",async()=>{
 for(const rel of acceptanceRigs){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
  const refs=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true}).references,map=body.canonicalMap;
  const rest=new Map(explicitLimbIds.map(id=>[id,avatar.getObjectByName(map[id]).quaternion.clone()]));
  // Independent FK fixture, not a committed adapter pose.
  const hips=avatar.getObjectByName(map.Hips),axis=new T.Vector3(body.worldBasis.x.x,body.worldBasis.x.y,body.worldBasis.x.z);
  const base=hips.getWorldQuaternion(new T.Quaternion()),parent=hips.parent.getWorldQuaternion(new T.Quaternion()).invert();
  const proximal=["LeftArm","RightArm","LeftUpLeg","RightUpLeg"],angles=[0,0,0,0,0,0,0,0,0,0,0,0];
  const hingeSession=setup(T,avatar);
  const hingeIds=["left_elbow","right_elbow","left_knee","right_knee"];
  const evaluate=(degrees,adjust=angles)=>{
   for(const id of explicitLimbIds)avatar.getObjectByName(map[id]).quaternion.copy(rest.get(id));
   hips.quaternion.copy(parent.clone().multiply(new T.Quaternion().setFromAxisAngle(axis,degrees*Math.PI/180).multiply(base)));
   avatar.updateWorldMatrix(true,true);
   for(let i=0;i<proximal.length;i++){
    const node=avatar.getObjectByName(map[proximal[i]]);
    const inverse=node.getWorldQuaternion(new T.Quaternion()).invert();
    const localAxis=axis.clone().applyQuaternion(inverse);
    const transverse=new T.Vector3(body.worldBasis.z.x,body.worldBasis.z.y,body.worldBasis.z.z).applyQuaternion(inverse);
    node.quaternion.copy(rest.get(proximal[i])).multiply(new T.Quaternion().setFromAxisAngle(localAxis,adjust[i]*Math.PI/180)).multiply(new T.Quaternion().setFromAxisAngle(transverse,adjust[i+4]*Math.PI/180));
   }
   const hingeAngles={...neutral};
   for(let i=0;i<4;i++)hingeAngles[hingeIds[i]]=adjust[i+8];
   const hingeRequest=request(T,hingeSession,hingeAngles);
   for(const id of hingeIds)avatar.getObjectByName(hingeSession.calibration.axes[id].nativeName).quaternion.fromArray(hingeRequest[id]);
   avatar.updateWorldMatrix(true,true);
   for(const [id,ref] of Object.entries(refs)){
    const canonical=(id.startsWith("left")?"Left":"Right")+(id.endsWith("hand")?"Hand":"Foot");
    const node=avatar.getObjectByName(map[canonical]),support=avatar.getObjectByName(ref.nativeName);
    const normal=new T.Vector3(ref.normalBoneLocal.x,ref.normalBoneLocal.y,ref.normalBoneLocal.z).applyQuaternion(support.getWorldQuaternion(new T.Quaternion())).normalize();
    const target=new T.Quaternion().setFromUnitVectors(normal,f.normal.clone().negate()).multiply(node.getWorldQuaternion(new T.Quaternion()));
    node.quaternion.copy(node.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(target));avatar.updateWorldMatrix(true,true);
   }
   const heights=Object.fromEntries(Object.entries(refs).map(([id,ref])=>{
    const p=ref.pointBoneLocal,o=f.surface.offsets[id].pointOffsetBoneLocal;
    return [id,avatar.getObjectByName(ref.nativeName).localToWorld(new T.Vector3(p.x+o.x,p.y+o.y,p.z+o.z)).dot(f.normal)];
   }));
   const values=Object.values(heights),spread=Math.max(...values)-Math.min(...values);
   return {degrees,heights,spread,minimumUniformTranslationResidual:spread/2};
  };
  const baseline=evaluate(90),rows=[];
  for(let d=70;d<=110;d+=.25)rows.push(evaluate(d));
  const pitch=rows.reduce((a,b)=>a.spread<b.spread?a:b);
  let best=pitch;
  const cost=out=>{const v=Object.values(out.heights),mean=v.reduce((a,b)=>a+b,0)/v.length;return v.reduce((a,b)=>a+(b-mean)**2,0);};
  for(const step of [4,2,1,.5,.25,.125,.0625]){
   for(let sweep=0;sweep<12;sweep++){
    let changed=false;
    for(let i=0;i<angles.length;i++){
     const old=angles[i];let selected=old;
     for(const sign of [-1,1]){
      const trial=old+sign*step;if(i<8?Math.hypot(trial,angles[(i+4)%8])>20:trial<0||trial>35)continue;
      const candidate=angles.slice();candidate[i]=trial;
      const out=evaluate(pitch.degrees,candidate);
      if(cost(out)<cost(best)-1e-14){best=out;selected=trial;changed=true;}
     }
     angles[i]=selected;
    }
    if(!changed)break;
   }
  }
  best=evaluate(pitch.degrees,angles);
  assert.ok(best.spread<=pitch.spread+1e-8);
  assert.ok(best.spread<=.002,JSON.stringify({pitch,best,angles}));
  assert.ok(Number.isFinite(best.spread));assert.ok(best.spread<=baseline.spread+1e-8);
  assert.ok(Math.abs(best.minimumUniformTranslationResidual*2-best.spread)<1e-12);
  console.log("MI16E8B2_ADAPTIVE_PLANE",rel,JSON.stringify({baseline,pitch,best,angles,commonPlaneFeasible:best.spread<=.002,physicalContactVerified:false}));
 }
});

test("E.8B2 transactional four-support plant and hold matches independent FK",async()=>{
 for(const rel of acceptanceRigs){
  const {T,avatar}=await load(rel),f=surfaceFixture(T,avatar),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
  const refs=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true}).references,map=body.canonicalMap;
  const rest=new Map(explicitLimbIds.map(id=>[id,avatar.getObjectByName(map[id]).quaternion.clone()]));
  // Independent FK fixture, not a committed adapter pose.
  const hips=avatar.getObjectByName(map.Hips),axis=new T.Vector3(body.worldBasis.x.x,body.worldBasis.x.y,body.worldBasis.x.z);
  const base=hips.getWorldQuaternion(new T.Quaternion()),parent=hips.parent.getWorldQuaternion(new T.Quaternion()).invert();
  const proximal=["LeftArm","RightArm","LeftUpLeg","RightUpLeg"],angles=[0,0,0,0,0,0,0,0,0,0,0,0];
  const hingeSession=setup(T,avatar);
  const hingeIds=["left_elbow","right_elbow","left_knee","right_knee"];
  const evaluate=(degrees,adjust=angles)=>{
   for(const id of explicitLimbIds)avatar.getObjectByName(map[id]).quaternion.copy(rest.get(id));
   hips.quaternion.copy(parent.clone().multiply(new T.Quaternion().setFromAxisAngle(axis,degrees*Math.PI/180).multiply(base)));
   avatar.updateWorldMatrix(true,true);
   for(let i=0;i<proximal.length;i++){
    const node=avatar.getObjectByName(map[proximal[i]]);
    const inverse=node.getWorldQuaternion(new T.Quaternion()).invert();
    const localAxis=axis.clone().applyQuaternion(inverse);
    const transverse=new T.Vector3(body.worldBasis.z.x,body.worldBasis.z.y,body.worldBasis.z.z).applyQuaternion(inverse);
    node.quaternion.copy(rest.get(proximal[i])).multiply(new T.Quaternion().setFromAxisAngle(localAxis,adjust[i]*Math.PI/180)).multiply(new T.Quaternion().setFromAxisAngle(transverse,adjust[i+4]*Math.PI/180));
   }
   const hingeAngles={...neutral};
   for(let i=0;i<4;i++)hingeAngles[hingeIds[i]]=adjust[i+8];
   const hingeRequest=request(T,hingeSession,hingeAngles);
   for(const id of hingeIds)avatar.getObjectByName(hingeSession.calibration.axes[id].nativeName).quaternion.fromArray(hingeRequest[id]);
   avatar.updateWorldMatrix(true,true);
   for(const [id,ref] of Object.entries(refs)){
    const canonical=(id.startsWith("left")?"Left":"Right")+(id.endsWith("hand")?"Hand":"Foot");
    const node=avatar.getObjectByName(map[canonical]),support=avatar.getObjectByName(ref.nativeName);
    const normal=new T.Vector3(ref.normalBoneLocal.x,ref.normalBoneLocal.y,ref.normalBoneLocal.z).applyQuaternion(support.getWorldQuaternion(new T.Quaternion())).normalize();
    const target=new T.Quaternion().setFromUnitVectors(normal,f.normal.clone().negate()).multiply(node.getWorldQuaternion(new T.Quaternion()));
    node.quaternion.copy(node.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(target));avatar.updateWorldMatrix(true,true);
   }
   const heights=Object.fromEntries(Object.entries(refs).map(([id,ref])=>{
    const p=ref.pointBoneLocal,o=f.surface.offsets[id].pointOffsetBoneLocal;
    return [id,avatar.getObjectByName(ref.nativeName).localToWorld(new T.Vector3(p.x+o.x,p.y+o.y,p.z+o.z)).dot(f.normal)];
   }));
   const values=Object.values(heights),spread=Math.max(...values)-Math.min(...values);
   return {degrees,heights,spread,minimumUniformTranslationResidual:spread/2};
  };
  const baseline=evaluate(90),rows=[];
  for(let d=70;d<=110;d+=.25)rows.push(evaluate(d));
  const pitch=rows.reduce((a,b)=>a.spread<b.spread?a:b);
  let best=pitch;
  const cost=out=>{const v=Object.values(out.heights),mean=v.reduce((a,b)=>a+b,0)/v.length;return v.reduce((a,b)=>a+(b-mean)**2,0);};
  for(const step of [4,2,1,.5,.25,.125,.0625]){
   for(let sweep=0;sweep<12;sweep++){
    let changed=false;
    for(let i=0;i<angles.length;i++){
     const old=angles[i];let selected=old;
     for(const sign of [-1,1]){
      const trial=old+sign*step;if(i<8?Math.hypot(trial,angles[(i+4)%8])>20:trial<0||trial>35)continue;
      const candidate=angles.slice();candidate[i]=trial;
      const out=evaluate(pitch.degrees,candidate);
      if(cost(out)<cost(best)-1e-14){best=out;selected=trial;changed=true;}
     }
     angles[i]=selected;
    }
    if(!changed)break;
   }
  }
  best=evaluate(pitch.degrees,angles);
  assert.ok(best.spread<=pitch.spread+1e-8);
  assert.ok(best.spread<=.002,JSON.stringify({pitch,best,angles}));
  assert.ok(Number.isFinite(best.spread));assert.ok(best.spread<=baseline.spread+1e-8);
  assert.ok(Math.abs(best.minimumUniformTranslationResidual*2-best.spread)<1e-12);
  const seed=explicitSeed(T);
  for(const id of explicitLimbIds)seed.rotations[id]=rest.get(id).clone().invert().multiply(avatar.getObjectByName(map[id]).quaternion).normalize().toArray();
  const expected=Object.fromEntries(Object.entries(refs).map(([id,ref])=>{
   const p=ref.pointBoneLocal,o=f.surface.offsets[id].pointOffsetBoneLocal;
   return [id,avatar.getObjectByName(ref.nativeName).localToWorld(new T.Vector3(p.x+o.x,p.y+o.y,p.z+o.z))];
  }));
  const actual=await load(rel),rig=actual.avatar,g=surfaceFixture(T,rig),b=Compat.calibrateBodyFrame(T,rig,{restPoseValid:true});
  const midpoint=(Math.max(...Object.values(best.heights))+Math.min(...Object.values(best.heights)))/2;
  g.surface.plane.origin=g.asPoint(g.normal.clone().multiplyScalar(midpoint));
  const session=environmentSession(T,rig,g,{torso,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy,convergence:convergencePolicy,limbSeed:explicitSeedPolicy(170)});
  const origin=rootWorld(T,rig,session),orientation=turnTorso(T,b,b.worldBasis.x,best.degrees);
  const flex={...neutral};for(let i=0;i<4;i++)flex[hingeIds[i]]=angles[i+8];
  const ids=Object.keys(refs);
  const run=(time,action)=>session.apply(request(T,session,flex),contactFrame(time,Object.fromEntries(ids.map(id=>[id,action]))),orientation,rootTarget(origin),observe(origin),seqFrame(time),seed);
  const first=run(0,"plant");assert.equal(first.status,"ready",JSON.stringify(first));
  assert.equal(first.surfaceValidation.activeContactCount,4);
  for(const id of ids){
   const p=stateFor(session,id).anchor;
   assert.ok(new T.Vector3(p.x,p.y,p.z).distanceTo(expected[id])<.0001,JSON.stringify({id,p,expected:expected[id]}));
  }
  // Measure the committed fixture independently of contact success.
  const pos=id=>{const node=rig.getObjectByName(b.canonicalMap[id]);assert.ok(node,id);return node.getWorldPosition(new T.Vector3());};
  const angle=(u,v)=>u.angleTo(v)*180/Math.PI;
  const anatomy={};
  for(const side of ["Left","Right"]){
   const shoulder=pos(side+"Arm"),elbow=pos(side+"ForeArm"),wrist=pos(side+"Hand"),hip=pos(side+"UpLeg"),knee=pos(side+"Leg"),ankle=pos(side+"Foot");
   const arm=shoulder.clone().sub(wrist),trunk=shoulder.clone().sub(hip),leg=hip.clone().sub(ankle);
   const lateral=arm.clone().addScaledVector(g.normal,-arm.dot(g.normal));
   const metrics={bodyAlignmentDegrees:angle(trunk,leg),elbowInteriorDegrees:angle(shoulder.clone().sub(elbow),wrist.clone().sub(elbow)),kneeInteriorDegrees:angle(hip.clone().sub(knee),ankle.clone().sub(knee)),armFromVerticalDegrees:angle(arm,g.normal),wristShoulderHorizontalOffsetRatio:lateral.length()/trunk.length(),shoulderClearance:shoulder.dot(g.normal)-midpoint,hipClearance:hip.dot(g.normal)-midpoint};
   assert.ok(Object.values(metrics).every(Number.isFinite));
   anatomy[side]=metrics;
  }
  console.log("MI16E8B2_ANATOMY_DIAGNOSTIC",rel,JSON.stringify({anatomy,anatomicalPushUpVerified:false}));
  const held=run(100,"hold");assert.equal(held.status,"ready",JSON.stringify(held));
  assert.equal(held.surfaceValidation.activeContactCount,4);
  assert.equal(held.sequenceDiagnostics.environmentValidation.sampledEnvironmentQualified,true);
  assert.equal(held.sequenceDiagnostics.environmentValidation.heldContactIds.length,4);
  console.log("MI16E8B2_TRANSACTIONAL_PLANE",rel,JSON.stringify({spread:best.spread,first:first.surfaceValidation,held:held.sequenceDiagnostics.environmentValidation,physicalContactVerified:false}));
 }
});

test("E.8B2 analytical elevated plank targets preserve calibrated segment lengths on fixed floor",async()=>{
 for(const rel of acceptanceRigs){
  const {T,avatar}=await load(rel),body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true}),f=surfaceFixture(T,avatar);
  const pos=id=>avatar.getObjectByName(body.canonicalMap[id]).getWorldPosition(new T.Vector3());
  const up=f.normal.clone().normalize(),forward=new T.Vector3(body.worldBasis.z.x,body.worldBasis.z.y,body.worldBasis.z.z).normalize();
  const lateral=new T.Vector3(body.worldBasis.x.x,body.worldBasis.x.y,body.worldBasis.x.z).normalize();
  const floor=f.surface.plane.origin,origin=new T.Vector3(floor.x,floor.y,floor.z);
  const refs=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true}).references;
  const results={};
  for(const side of ["Left","Right"]){
   const shoulder=pos(side+"Arm"),elbow=pos(side+"ForeArm"),wrist=pos(side+"Hand"),hip=pos(side+"UpLeg"),knee=pos(side+"Leg"),ankle=pos(side+"Foot");
   const lengths=[ankle.distanceTo(knee),knee.distanceTo(hip),hip.distanceTo(shoulder),shoulder.distanceTo(elbow),elbow.distanceTo(wrist)];
   assert.ok(lengths.every(x=>Number.isFinite(x)&&x>0));
   const [shin,thigh,trunk,upper,lower]=lengths,total=shin+thigh+trunk;
   const offset=id=>{const ref=refs[id],p=ref.pointBoneLocal,o=f.surface.offsets[id].pointOffsetBoneLocal;return avatar.getObjectByName(ref.nativeName).localToWorld(new T.Vector3(p.x+o.x,p.y+o.y,p.z+o.z));};
   // Preserve measured terminal offset magnitudes as provisional positive clearances.
   const ankleHeight=ankle.distanceTo(offset(side.toLowerCase()+"_foot")),wristHeight=wrist.distanceTo(offset(side.toLowerCase()+"_hand"));
   const rise=wristHeight+upper+lower-ankleHeight;
   assert.ok(rise>0&&rise<total,JSON.stringify({rel,side,rise,total}));
   const pitch=Math.asin(rise/total),direction=forward.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(up,Math.sin(pitch));
   const foot=origin.clone().addScaledVector(lateral,ankle.clone().sub(origin).dot(lateral));
   const a=foot.clone().addScaledVector(up,ankleHeight),k=a.clone().addScaledVector(direction,shin),h=k.clone().addScaledVector(direction,thigh),s=h.clone().addScaledVector(direction,trunk);
   const e=s.clone().addScaledVector(up,-upper),w=e.clone().addScaledVector(up,-lower),hand=w.clone().addScaledVector(up,-wristHeight);
   const measured=[a.distanceTo(k),k.distanceTo(h),h.distanceTo(s),s.distanceTo(e),e.distanceTo(w)];
   assert.ok(measured.every((v,i)=>Math.abs(v-lengths[i])<1e-8));
   assert.ok(Math.abs(hand.clone().sub(origin).dot(up))<1e-8);
   assert.ok(h.clone().sub(origin).dot(up)>0&&s.clone().sub(origin).dot(up)>0);
   assert.ok(s.clone().sub(h).angleTo(h.clone().sub(a))<1e-6);
   assert.ok(s.clone().sub(w).angleTo(up)<1e-6);
   results[side]={lengths,pitchDegrees:pitch*180/Math.PI,ankleHeight,wristHeight,shoulderClearance:s.clone().sub(origin).dot(up),hipClearance:h.clone().sub(origin).dot(up),supportDistance:foot.distanceTo(hand),targets:{ankle:a.toArray(),knee:k.toArray(),hip:h.toArray(),shoulder:s.toArray(),elbow:e.toArray(),wrist:w.toArray(),hand:hand.toArray(),foot:foot.toArray()}};
  }
  console.log("MI16E8B2_ANALYTICAL_PLANK",rel,JSON.stringify({results,rigPoseApplied:false,physicalContactVerified:false}));
 }
});

test("E.8B2 native push-up reference samples canonical skeletal transforms",async()=>{
 const {T,avatar}=await load(),{GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 const fixture=require("../public/motion/avaturn-push-up-fixture").fixture;
 const bytes=fs.readFileSync(path.join(__dirname,"../public/motion/assets/exercises/push-up/avaturn-push-up-animation.glb"));
 const provenance=require("../public/motion/assets/exercises/push-up/avaturn-push-up-animation.provenance.json");
 assert.equal(require("node:crypto").createHash("sha256").update(bytes).digest("hex"),provenance.outputSha256);
 const asset=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
 const clip=asset.animations.find(c=>c.name===fixture.clipName);assert.ok(clip);assert.equal(clip.tracks.length,fixture.expectedTrackCount);
 const body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});assert.equal(body.status,"ready");
 const map=body.canonicalMap,rest=snapshot(avatar),mixer=new T.AnimationMixer(avatar);
 const surface=surfaceFixture(T,avatar),refs=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true}).references;
 const normal=surface.normal.clone().normalize(),origin=new T.Vector3(surface.surface.plane.origin.x,surface.surface.plane.origin.y,surface.surface.plane.origin.z);
 for(const track of clip.tracks){const binding=T.PropertyBinding.parseTrackName(track.name);assert.ok(T.PropertyBinding.findNode(avatar,binding.nodeName),track.name);}
 const action=mixer.clipAction(clip);action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
 const frames=[];
 for(let i=0;i<=60;i++){
  mixer.setTime(clip.duration*i/60);avatar.updateWorldMatrix(true,true);
  const bones=Object.fromEntries(Object.entries(map).map(([id,name])=>{
   const n=avatar.getObjectByName(name);assert.ok(n,id);
   const local=n.quaternion.toArray(),world=n.getWorldQuaternion(new T.Quaternion()).toArray(),position=n.getWorldPosition(new T.Vector3()).toArray();
   assert.ok([...local,...world,...position].every(Number.isFinite));assert.ok(Math.abs(n.quaternion.length()-1)<1e-4);
   return [id,{nativeName:name,local,world,position}];
  }));
  const v=id=>new T.Vector3().fromArray(bones[id].position);
  const elbow=side=>v(side+"Arm").sub(v(side+"ForeArm")).angleTo(v(side+"Hand").sub(v(side+"ForeArm")))*180/Math.PI;
  const angle=(a,b)=>a.angleTo(b)*180/Math.PI;
  const anatomy=Object.fromEntries(["Left","Right"].map(side=>{
   const s=v(side+"Arm"),h=v(side+"UpLeg"),a=v(side+"Foot"),k=v(side+"Leg"),w=v(side+"Hand");
   return [side,{bodyAlignment:angle(s.clone().sub(h),h.clone().sub(a)),kneeInterior:angle(h.clone().sub(k),a.clone().sub(k)),armFromVertical:angle(s.clone().sub(w),normal),shoulderHeight:s.clone().sub(origin).dot(normal),hipHeight:h.clone().sub(origin).dot(normal)}];
  }));
  const contacts=Object.fromEntries(Object.entries(refs).map(([id,ref])=>{
   const p=ref.pointBoneLocal,o=surface.surface.offsets[id].pointOffsetBoneLocal,n=avatar.getObjectByName(ref.nativeName);
   const point=n.localToWorld(new T.Vector3(p.x+o.x,p.y+o.y,p.z+o.z));
   return [id,{position:point.toArray(),height:point.clone().sub(origin).dot(normal)}];
  }));
  frames.push({timeSeconds:clip.duration*i/60,bones,elbows:[elbow("Left"),elbow("Right")],anatomy,contacts,pelvisHeight:v("Hips").sub(origin).dot(normal)});
 }
 const range=[0,1].map(i=>({min:Math.min(...frames.map(f=>f.elbows[i])),max:Math.max(...frames.map(f=>f.elbows[i]))}));
 assert.ok(range.every(r=>r.max-r.min>10),JSON.stringify(range));
 const bottom=frames.reduce((a,b)=>a.elbows[0]+a.elbows[1]<b.elbows[0]+b.elbows[1]?a:b);
 console.log("MI16E8B2_NATIVE_REFERENCE",JSON.stringify({clip:clip.name,duration:clip.duration,tracks:clip.tracks.length,frames:frames.length,canonicalBones:Object.keys(map).length,range,bottomTime:bottom.timeSeconds,first:frames[0].elbows,last:frames.at(-1).elbows,referenceOnly:true,animationApproved:false}));
 const mean=f=>(f.elbows[0]+f.elbows[1])/2;
 const top=frames.reduce((best,f,i)=>mean(f)>mean(frames[best])?i:best,0);
 assert.ok(top>2&&top<frames.length-3);
 const low=Math.min(...frames.map(mean)),high=mean(frames[top]),span=high-low;
 const bottomThreshold=low+.1*span,topThreshold=high-.1*span;
 const firstTop=frames.findIndex(f=>mean(f)>=topThreshold),lastTop=frames.findLastIndex(f=>mean(f)>=topThreshold);
 const firstExit=frames.findIndex(f=>mean(f)>bottomThreshold),lastEntry=frames.findLastIndex(f=>mean(f)>bottomThreshold)+1;
 assert.ok(firstExit>0&&firstExit<firstTop&&firstTop<=top&&top<=lastTop&&lastTop<lastEntry&&lastEntry<frames.length);
 const phases=[["bottom_start",0,firstExit-1],["concentric",firstExit,firstTop-1],["top",firstTop,lastTop],["eccentric",lastTop+1,lastEntry-1],["bottom_return",lastEntry,frames.length-1]].map(([id,start,end])=>({id,start,end,startSeconds:frames[start].timeSeconds,endSeconds:frames[end].timeSeconds,meanElbowStart:mean(frames[start]),meanElbowEnd:mean(frames[end]),pelvisStart:frames[start].pelvisHeight,pelvisEnd:frames[end].pelvisHeight}));
 assert.equal(phases.reduce((sum,p)=>sum+p.end-p.start+1,0),frames.length);
 assert.ok(phases[1].meanElbowEnd>phases[1].meanElbowStart&&phases[3].meanElbowEnd<phases[3].meanElbowStart);
 assert.ok(frames[top].pelvisHeight>frames[0].pelvisHeight&&frames[top].pelvisHeight>frames.at(-1).pelvisHeight);
 const closure=Math.abs(mean(frames[0])-mean(frames.at(-1)));assert.ok(closure<1);
 console.log("MI16E8B2_REFERENCE_PHASES",JSON.stringify({phases,topTime:frames[top].timeSeconds,topElbows:frames[top].elbows,thresholds:{bottomThreshold,topThreshold},closureDegrees:closure,referenceOnly:true,clinicalThresholds:false}));
 const bounds=values=>{assert.ok(values.length&&values.every(Number.isFinite));return {min:Math.min(...values),max:Math.max(...values)};};
 const anatomy=Object.fromEntries(["Left","Right"].map(side=>[side,Object.fromEntries(Object.keys(frames[0].anatomy[side]).map(k=>[k,bounds(frames.map(f=>f.anatomy[side][k]))]))]));
 const contacts=Object.fromEntries(Object.keys(frames[0].contacts).map(id=>{
  const start=new T.Vector3().fromArray(frames[0].contacts[id].position);
  const displacement=frames.map(f=>new T.Vector3().fromArray(f.contacts[id].position).sub(start));
  return [id,{height:bounds(frames.map(f=>f.contacts[id].height)),maxDisplacement:bounds(displacement.map(v=>v.length())).max,maxTangentialDrift:bounds(displacement.map(v=>v.clone().addScaledVector(normal,-v.dot(normal)).length())).max}];
 }));
 const dt=clip.duration/60;
 const speed=Object.fromEntries(Object.keys(map).map(id=>[id,bounds(frames.slice(1).map((f,i)=>new T.Quaternion().fromArray(f.bones[id].local).angleTo(new T.Quaternion().fromArray(frames[i].bones[id].local))*180/Math.PI/dt)).max]));
 console.log("MI16E8B2_REFERENCE_BIOMECHANICS",JSON.stringify({anatomy,contacts,pelvisHeight:bounds(frames.map(f=>f.pelvisHeight)),elbowAsymmetry:bounds(frames.map(f=>Math.abs(f.elbows[0]-f.elbows[1]))),maxLocalAngularSpeedDegreesPerSecond:speed,plane:"rest-rig reference plane, not independently verified physical floor",contactQualified:false,referenceOnly:true}));
 // Independently loaded target; transfer only calibrated hinge components first.
 const target=(await load()).avatar,session=setup(T,target),targetRest=snapshot(target);
 const canonicalHinges={left_elbow:"LeftForeArm",right_elbow:"RightForeArm",left_knee:"LeftLeg",right_knee:"RightLeg"};
 const rows=[];
 for(const index of [0,top,frames.length-1]){
  const frame=frames[index],before=snapshot(target),angles={},measurements={};
  for(const id of ids){
   const ref=session.calibration.axes[id],q=frame.bones[canonicalHinges[id]].local;
   const m=Core.measureHingeRotation(ref,q);
   assert.ok(Number.isFinite(m.restRelativeFlexionDegrees),JSON.stringify(m));
   angles[id]=m.restRelativeFlexionDegrees;measurements[id]=m;
  }
  const out=session.apply(Object.fromEntries(ids.map(id=>[id,frame.bones[canonicalHinges[id]].local])));
  if(out.status!=="ready")assert.deepEqual(snapshot(target),before);
  else{
   const names=new Set(Object.values(session.calibration.axes).map(a=>a.nativeName));
   for(const [i,row] of snapshot(target).entries()){
    assert.deepEqual(row[1],targetRest[i][1]);assert.deepEqual(row[3],targetRest[i][3]);
    if(!names.has(row[0]))assert.deepEqual(row[2],targetRest[i][2]);
   }
  }
  rows.push({index,time:frame.timeSeconds,angles,measurements,status:out.status,code:out.code??null,correctedCount:out.correctedCount??null});
 }
 assert.equal(rows.length,3);
 console.log("MI16E8B2_REFERENCE_HINGE_TRANSFER",JSON.stringify({rows,accepted:rows.filter(r=>r.status==="ready").length,fullBodyReconstructed:false,referenceOnly:true}));
 session.dispose();
 // Separate diagnostic policy: expanded elbow flexion only, no change to default or production limits.
 const projectedTarget=(await load()).avatar,experimental=policies();
 for(const id of ["left_elbow","right_elbow"])experimental[id]={...experimental[id],maxDegrees:145,source:"reference-only experimental elbow flexion envelope; not clinical"};
 const projected=setup(T,projectedTarget,experimental),projectedRest=snapshot(projectedTarget),projectionRows=[];
 for(const [index,frame] of frames.entries()){
  const angles={},residuals={};
  for(const id of ids){
   const ref=projected.calibration.axes[id],source=new T.Quaternion().fromArray(frame.bones[canonicalHinges[id]].local);
   const m=Core.measureHingeRotation(ref,source.toArray());
   assert.ok(Number.isFinite(m.restRelativeFlexionDegrees));
   angles[id]=m.restRelativeFlexionDegrees;
   const q=new T.Quaternion().fromArray(ref.restLocalQuaternion).multiply(new T.Quaternion().fromArray(m.hingeTwistQuaternion));
   residuals[id]=source.angleTo(q)*180/Math.PI;
   assert.ok(Number.isFinite(residuals[id]));
  }
  const before=snapshot(projectedTarget),out=projected.apply(request(T,projected,angles));
  if(out.status==="ready"){
   for(const id of ids){
    const ref=projected.calibration.axes[id],n=projectedTarget.getObjectByName(ref.nativeName),m=Core.measureHingeRotation(ref,n.quaternion.toArray());
    assert.ok(Math.abs(m.restRelativeFlexionDegrees-angles[id])<.001);
    assert.ok(m.offAxisSwingDegrees<.001);
   }
   for(const [i,row] of snapshot(projectedTarget).entries()){assert.deepEqual(row[1],projectedRest[i][1]);assert.deepEqual(row[3],projectedRest[i][3]);}
  }else assert.deepEqual(snapshot(projectedTarget),before);
  projectionRows.push({index,status:out.status,code:out.code??null,angles,residuals});
 }
 const accepted=projectionRows.filter(r=>r.status==="ready").length;
 console.log("MI16E8B2_REFERENCE_HINGE_PROJECTION",JSON.stringify({accepted,total:frames.length,rejected:projectionRows.filter(r=>r.status!=="ready"),ranges:Object.fromEntries(ids.map(id=>[id,{flexion:bounds(projectionRows.map(r=>r.angles[id])),removedSwing:bounds(projectionRows.map(r=>r.residuals[id]))}])),experimentalElbowMax:145,productionPolicyChanged:false,fullBodyReconstructed:false}));
 projected.dispose();
 // Isolate limb seed compatibility before adding reference torso or physical contacts.
 const limbTarget=(await load()).avatar,limbBody=Compat.calibrateBodyFrame(T,limbTarget,{restPoseValid:true}),limbMap=limbBody.canonicalMap;
 const limbRest=new Map(explicitLimbIds.map(id=>[id,limbTarget.getObjectByName(limbMap[id]).quaternion.clone().normalize()]));
 const limbPolicy=explicitSeedPolicy(175),limbRows=[];
 const limbSurface=surfaceFixture(T,limbTarget);
 limbSurface.surface.plane.origin=limbSurface.asPoint(limbSurface.points[limbSurface.lowest].clone().addScaledVector(limbSurface.normal,-3));
 const limbSession=setup(T,limbTarget,experimental,{coordinated,surface:limbSurface.surface,contactLifecycle:lifecyclePolicy,torso,rootSolve:rootSolvePolicy,limbSolve:limbSolvePolicy,convergence:convergencePolicy,limbSeed:limbPolicy});
 const limbOrigin=rootWorld(T,limbTarget,limbSession);
 for(const [index,frame] of frames.entries()){
  const rotations=Object.fromEntries(explicitLimbIds.map(id=>[id,limbRest.get(id).clone().invert().multiply(new T.Quaternion().fromArray(frame.bones[id].local)).normalize().toArray()]));
  const seed={source:"native reference rest-relative local rotation diagnostic",rotations};
  const magnitudes=Object.fromEntries(explicitLimbIds.map(id=>[id,new T.Quaternion().angleTo(new T.Quaternion().fromArray(rotations[id]))*180/Math.PI]));
  const before=snapshot(limbTarget),out=limbSession.apply(request(T,limbSession,projectionRows[index].angles),contactFrame(Math.round(frame.timeSeconds*1000)),trunkRequest(limbBody,{x:0,y:0,z:0},{x:0,y:0,z:0}),rootTarget(limbOrigin),observe(limbOrigin),undefined,seed);
  const residuals={};
  if(out.status==="ready"){
   for(const id of explicitLimbIds){
    const actual=limbTarget.getObjectByName(limbMap[id]).quaternion;
    residuals[id]=actual.clone().normalize().angleTo(new T.Quaternion().fromArray(frame.bones[id].local).normalize())*180/Math.PI;
    assert.ok(residuals[id]<.001,id+":"+residuals[id]);
   }
   for(const [i,row] of snapshot(limbTarget).entries()){assert.deepEqual(row[1],before[i][1]);assert.deepEqual(row[3],before[i][3]);}
  }else assert.deepEqual(snapshot(limbTarget),before);
  limbRows.push({index,status:out.status,code:out.code??null,magnitudes,residuals});
 }
 assert.equal(limbRows.filter(r=>r.status==="ready").length,frames.length,JSON.stringify(limbRows.filter(r=>r.status!=="ready").map(r=>({index:r.index,code:r.code}))));
 console.log("MI16E8B2_REFERENCE_LIMB_TRANSFER",JSON.stringify({accepted:limbRows.filter(r=>r.status==="ready").length,total:frames.length,rejected:limbRows.filter(r=>r.status!=="ready"),magnitudes:Object.fromEntries(explicitLimbIds.map(id=>[id,bounds(limbRows.map(r=>r.magnitudes[id]))])),maxResiduals:Object.fromEntries(explicitLimbIds.map(id=>[id,Math.max(0,...limbRows.filter(r=>r.status==='ready').map(r=>r.residuals[id]))])),experimentalSeedMax:175,fullBodyReconstructed:false,referenceOnly:true}));
 limbSession.dispose();
 // Isolate native pelvis translation/orientation before fitting distributed spine.
 const pelvisTarget=(await load()).avatar,pelvisBody=Compat.calibrateBodyFrame(T,pelvisTarget,{restPoseValid:true}),pelvisMap=pelvisBody.canonicalMap;
 const pelvisNode=pelvisTarget.getObjectByName(pelvisMap.Hips),restPelvisQ=pelvisNode.getWorldQuaternion(new T.Quaternion()).normalize();
 const pelvisRest=new Map(explicitLimbIds.map(id=>[id,pelvisTarget.getObjectByName(pelvisMap[id]).quaternion.clone().normalize()]));
 const pelvisSurface=surfaceFixture(T,pelvisTarget);
 pelvisSurface.surface.plane.origin=pelvisSurface.asPoint(pelvisSurface.points[pelvisSurface.lowest].clone().addScaledVector(pelvisSurface.normal,-3));
 const pelvisSession=setup(T,pelvisTarget,experimental,{coordinated,surface:pelvisSurface.surface,contactLifecycle:lifecyclePolicy,torso,rootSolve:{...rootSolvePolicy,source:"reference-only pelvis excursion budget",maxCorrectionWorldUnits:3},limbSolve:limbSolvePolicy,convergence:convergencePolicy,limbSeed:limbPolicy});
 const pelvisRows=[];
 for(const [index,frame] of frames.entries()){
  const targetQ=new T.Quaternion().fromArray(frame.bones.Hips.world).normalize(),delta=targetQ.clone().multiply(restPelvisQ.clone().invert());
  const target=new T.Vector3().fromArray(frame.bones.Hips.position),trunk=trunkRequest(pelvisBody,{x:0,y:0,z:0},{x:0,y:0,z:0});
  for(const [key,v] of [["upDirection",pelvisBody.worldBasis.y],["forwardDirection",pelvisBody.worldBasis.z]]){
   const d=new T.Vector3(v.x,v.y,v.z).applyQuaternion(delta);trunk.orientation[key]={x:d.x,y:d.y,z:d.z};
  }
  const seed={source:"native reference rest-relative local rotation diagnostic",rotations:Object.fromEntries(explicitLimbIds.map(id=>[id,pelvisRest.get(id).clone().invert().multiply(new T.Quaternion().fromArray(frame.bones[id].local)).normalize().toArray()]))};
  const before=snapshot(pelvisTarget),out=pelvisSession.apply(request(T,pelvisSession,projectionRows[index].angles),contactFrame(Math.round(frame.timeSeconds*1000)),trunk,rootTarget(target),observe(target),undefined,seed);
  if(out.status!=="ready"){assert.deepEqual(snapshot(pelvisTarget),before);pelvisRows.push({index,status:out.status,code:out.code,detail:out.detail});continue;}
  const positionResidual=rootWorld(T,pelvisTarget,pelvisSession).distanceTo(target),rotationResidual=pelvisNode.getWorldQuaternion(new T.Quaternion()).normalize().angleTo(targetQ)*180/Math.PI;
  assert.ok(positionResidual<.000001,JSON.stringify({index,positionResidual}));assert.ok(rotationResidual<.001,JSON.stringify({index,rotationResidual}));
  const spineResiduals=Object.fromEntries(["Spine","Spine1","Spine2","Neck"].map(id=>[id,pelvisTarget.getObjectByName(pelvisMap[id]).getWorldQuaternion(new T.Quaternion()).normalize().angleTo(new T.Quaternion().fromArray(frame.bones[id].world).normalize())*180/Math.PI]));
  pelvisRows.push({index,status:out.status,positionResidual,rotationResidual,spineResiduals});
 }
 console.log("MI16E8B2_REFERENCE_PELVIS_TRANSFER",JSON.stringify({accepted:pelvisRows.filter(r=>r.status==="ready").length,total:frames.length,rejected:pelvisRows.filter(r=>r.status!=="ready"),maxPositionResidual:Math.max(0,...pelvisRows.filter(r=>r.status==="ready").map(r=>r.positionResidual)),maxRotationResidual:Math.max(0,...pelvisRows.filter(r=>r.status==="ready").map(r=>r.rotationResidual)),spineResiduals:Object.fromEntries(["Spine","Spine1","Spine2","Neck"].map(id=>[id,Math.max(0,...pelvisRows.filter(r=>r.status==="ready").map(r=>r.spineResiduals[id]))])),referenceOnly:true,fullBodyReconstructed:false}));
 assert.equal(pelvisRows.filter(r=>r.status==="ready").length,frames.length);
 pelvisSession.dispose();
 const spinalTarget=(await load()).avatar,spinalBody=Compat.calibrateBodyFrame(T,spinalTarget,{restPoseValid:true}),spinalMap=spinalBody.canonicalMap;
 const spinalNode=spinalTarget.getObjectByName(spinalMap.Hips),restSpinalQ=spinalNode.getWorldQuaternion(new T.Quaternion()).normalize();
 const spinalRest=new Map(explicitLimbIds.map(id=>[id,spinalTarget.getObjectByName(spinalMap[id]).quaternion.clone().normalize()]));
 const spinalSurface=surfaceFixture(T,spinalTarget);
 spinalSurface.surface.plane.origin=spinalSurface.asPoint(spinalSurface.points[spinalSurface.lowest].clone().addScaledVector(spinalSurface.normal,-3));
 const spinalSession=setup(T,spinalTarget,experimental,{coordinated,surface:spinalSurface.surface,contactLifecycle:lifecyclePolicy,torso,rootSolve:{...rootSolvePolicy,source:"reference-only spinal excursion budget",maxCorrectionWorldUnits:3},limbSolve:limbSolvePolicy,convergence:convergencePolicy,limbSeed:limbPolicy});
 const spinalIds=["Spine","Spine1","Spine2","Neck"];
 const basisQ=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(...["x","y","z"].map(k=>new T.Vector3(spinalBody.worldBasis[k].x,spinalBody.worldBasis[k].y,spinalBody.worldBasis[k].z)))).normalize();
 const restWorld=new Map(spinalIds.map(id=>[id,spinalTarget.getObjectByName(spinalMap[id]).getWorldQuaternion(new T.Quaternion()).normalize()]));
 const rotVector=q=>{q=q.clone().normalize();if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);const s=Math.hypot(q.x,q.y,q.z);return s<1e-12?new T.Vector3():new T.Vector3(q.x,q.y,q.z).multiplyScalar(2*Math.atan2(s,q.w)*180/Math.PI/s);};
 const reconstructedRefs=Compat.calibrateSupportReferences(T,spinalTarget,{restPoseValid:true}).references;
 const supportRows=[],topReach=[],adaptiveAnchors=[],calibratedContacts=[];
 let topExecution=null;const neighborExecutions=[],reachRegions={};
 const spinalRows=[];
 for(const [index,frame] of frames.entries()){
  const targetQ=new T.Quaternion().fromArray(frame.bones.Hips.world).normalize(),delta=targetQ.clone().multiply(restSpinalQ.clone().invert());
  const target=new T.Vector3().fromArray(frame.bones.Hips.position),trunk=trunkRequest(spinalBody,{x:0,y:0,z:0},{x:0,y:0,z:0});
  for(const [key,v] of [["upDirection",spinalBody.worldBasis.y],["forwardDirection",spinalBody.worldBasis.z]]){
   const d=new T.Vector3(v.x,v.y,v.z).applyQuaternion(delta);trunk.orientation[key]={x:d.x,y:d.y,z:d.z};
  }
  const desiredBody=delta.clone().multiply(basisQ);
  const relative=id=>desiredBody.clone().invert().multiply(new T.Quaternion().fromArray(frame.bones[id].world).normalize()).multiply(restWorld.get(id).clone().invert()).multiply(basisQ).normalize();
  const trunkQ=relative("Spine2"),neckQ=trunkQ.clone().invert().multiply(relative("Neck")).normalize();
  const tv=rotVector(trunkQ),nv=rotVector(neckQ),requestedNeckDegrees=nv.length();
  // Project into the existing neck envelope rather than weaken the policy.
  if(requestedNeckDegrees>torso.maxRotationDegrees.Neck)nv.multiplyScalar(torso.maxRotationDegrees.Neck/requestedNeckDegrees);
  trunk.trunkRotationVectorDegrees={x:tv.x,y:tv.y,z:tv.z};trunk.neckRotationVectorDegrees={x:nv.x,y:nv.y,z:nv.z};
  const seed={source:"native reference rest-relative local rotation diagnostic",rotations:Object.fromEntries(explicitLimbIds.map(id=>[id,spinalRest.get(id).clone().invert().multiply(new T.Quaternion().fromArray(frame.bones[id].local)).normalize().toArray()]))};
  const before=snapshot(spinalTarget),out=spinalSession.apply(request(T,spinalSession,projectionRows[index].angles),contactFrame(Math.round(frame.timeSeconds*1000)),trunk,rootTarget(target),observe(target),undefined,seed);
  if(out.status!=="ready"){assert.deepEqual(snapshot(spinalTarget),before);spinalRows.push({index,status:out.status,code:out.code,detail:out.detail});continue;}
  const positionResidual=rootWorld(T,spinalTarget,spinalSession).distanceTo(target),rotationResidual=spinalNode.getWorldQuaternion(new T.Quaternion()).normalize().angleTo(targetQ)*180/Math.PI;
  assert.ok(positionResidual<.000001,JSON.stringify({index,positionResidual}));assert.ok(rotationResidual<.001,JSON.stringify({index,rotationResidual}));
  const spineResiduals=Object.fromEntries(["Spine","Spine1","Spine2","Neck"].map(id=>[id,spinalTarget.getObjectByName(spinalMap[id]).getWorldQuaternion(new T.Quaternion()).normalize().angleTo(new T.Quaternion().fromArray(frame.bones[id].world).normalize())*180/Math.PI]));
  const supports=Object.fromEntries(Object.entries(reconstructedRefs).map(([id,ref])=>{
   const node=spinalTarget.getObjectByName(ref.nativeName),p=ref.pointBoneLocal,o=spinalSurface.surface.offsets[id].pointOffsetBoneLocal;
   const point=node.localToWorld(new T.Vector3(p.x+o.x,p.y+o.y,p.z+o.z));
   const outward=new T.Vector3(ref.normalBoneLocal.x,ref.normalBoneLocal.y,ref.normalBoneLocal.z).applyQuaternion(node.getWorldQuaternion(new T.Quaternion())).normalize();
   const native=new T.Vector3().fromArray(frame.contacts[id].position);
   const row={position:point.toArray(),height:point.clone().sub(origin).dot(normal),nativeResidual:point.distanceTo(native),normalError:outward.angleTo(normal.clone().negate())*180/Math.PI};
   assert.ok([...row.position,row.height,row.nativeResidual,row.normalError].every(Number.isFinite));return [id,row];
  }));
  {
   for(const [id,ref] of Object.entries(reconstructedRefs)){
    const side=id.startsWith("left")?"Left":"Right",hand=id.endsWith("hand");
    const [proximalId,hingeId,endId]=hand?[side+"Arm",side+"ForeArm",side+"Hand"]:[side+"UpLeg",side+"Leg",side+"Foot"];
    const pos=key=>spinalTarget.getObjectByName(spinalMap[key]).getWorldPosition(new T.Vector3());
    const proximal=pos(proximalId),hinge=pos(hingeId),end=pos(endId),point=new T.Vector3().fromArray(supports[id].position);
    const nativeNode=spinalTarget.getObjectByName(ref.nativeName);
    const outward=new T.Vector3(ref.normalBoneLocal.x,ref.normalBoneLocal.y,ref.normalBoneLocal.z).applyQuaternion(nativeNode.getWorldQuaternion(new T.Quaternion())).normalize();
    const correction=new T.Quaternion().setFromUnitVectors(outward,normal.clone().negate());
    const anchor=point.clone().addScaledVector(normal,-point.clone().sub(origin).dot(normal));
    const desiredEnd=anchor.clone().sub(point.clone().sub(end).applyQuaternion(correction));
    const a=proximal.distanceTo(hinge),b=hinge.distanceTo(end),distance=proximal.distanceTo(desiredEnd);
    const min=Math.abs(a-b),max=a+b,reachable=distance>=min-1e-8&&distance<=max+1e-8;
    const requiredInterior=reachable?Math.acos(T.MathUtils.clamp((a*a+b*b-distance*distance)/(2*a*b),-1,1))*180/Math.PI:null;
    assert.ok([a,b,distance,min,max].every(Number.isFinite)&&a>0&&b>0);
    // Native support anchor plane: translate the proximal center by the aligned terminal offset.
    const alignedOffset=point.clone().sub(end).applyQuaternion(correction);
    const anchorCenter=proximal.clone().add(alignedOffset);
    const height=anchorCenter.clone().sub(origin).dot(normal);
    const centerOnPlane=anchorCenter.clone().addScaledVector(normal,-height);
    (reachRegions[id]??=[]).push({index,center:centerOnPlane.toArray(),height,min,max});
    // Reference-only diagnostic: use the same rest-relative geometry as active IK.
    const hingeKey=side.toLowerCase()+"_"+(hand?"elbow":"knee"),refAxis=spinalSession.calibration.axes[hingeKey],joint=spinalTarget.getObjectByName(spinalMap[hingeId]);
    const saved=joint.quaternion.clone(),policy=experimental[hingeKey],before=snapshot(spinalTarget);
    let reach;
    try{
     joint.quaternion.fromArray(refAxis.restLocalQuaternion);spinalTarget.updateMatrixWorld(true);
     const first=pos(hingeId).sub(pos(proximalId)),second=pos(endId).sub(pos(hingeId));
     const axis=new T.Vector3(refAxis.positiveAxisBoneLocal.x,refAxis.positiveAxisBoneLocal.y,refAxis.positiveAxisBoneLocal.z).applyQuaternion(joint.getWorldQuaternion(new T.Quaternion())).normalize();
     const parallel=axis.clone().multiplyScalar(second.dot(axis)),perp=second.clone().sub(parallel);
     reach=Core.computeCalibratedHingeReach({coordinateSpace:policy.coordinateSpace,source:policy.source,upperLength:first.length(),lowerLength:second.length(),A:first.dot(perp),B:first.dot(axis.clone().cross(perp)),C:first.dot(parallel),minDegrees:policy.minDegrees,maxDegrees:policy.maxDegrees});
    }finally{joint.quaternion.copy(saved);spinalTarget.updateMatrixWorld(true);}
    assert.deepEqual(snapshot(spinalTarget),before);assert.equal(reach.status,"READY");
    const region=reachRegions[id].at(-1);
    region.calibratedMin=reach.minDistance;region.calibratedMax=reach.maxDistance;region.reserve=(a+b)*.005;
    if(index!==top)continue;
    // The corrected terminal offset translates with the anchor. Intersect the
    // reachable end-joint sphere with the plane of possible end-joint targets.
    const signedHeight=proximal.clone().sub(desiredEnd).dot(normal);
    const radiusSquared=max*max-signedHeight*signedHeight;
    const center=proximal.clone().addScaledVector(normal,-signedHeight);
    const radial=desiredEnd.clone().sub(center),radialLength=radial.length();
    if(radiusSquared<0){adaptiveAnchors.push({id,feasible:false,verticalDeficit:Math.abs(signedHeight)-max});}
    else{
     const outer=Math.sqrt(radiusSquared),inner=Math.sqrt(Math.max(0,min*min-signedHeight*signedHeight));
     const radius=T.MathUtils.clamp(radialLength,inner,outer);
     const direction=radialLength>1e-12?radial.clone().normalize():new T.Vector3(1,0,0).addScaledVector(normal,-normal.x).normalize();
     const correctedEnd=center.clone().addScaledVector(direction,radius),shift=correctedEnd.clone().sub(desiredEnd),correctedAnchor=anchor.clone().add(shift);
     const correctedDistance=proximal.distanceTo(correctedEnd);
     assert.ok(correctedDistance<=max+1e-8&&correctedDistance>=min-1e-8);
     assert.ok(Math.abs(correctedAnchor.clone().sub(origin).dot(normal))<1e-8);
     adaptiveAnchors.push({id,feasible:true,anchor:correctedAnchor.toArray(),shift:shift.length(),correctedDistance,requiredInterior:Math.acos(T.MathUtils.clamp((a*a+b*b-correctedDistance*correctedDistance)/(2*a*b),-1,1))*180/Math.PI,extensionMargin:max-correctedDistance});
    }
    const xyz=v=>({x:v.x,y:v.y,z:v.z}),reserve=(a+b)*.005;
    const proposal=Core.proposePlanarReachTarget({contactState:"unplanted",proximal:xyz(proximal),target:xyz(desiredEnd),planeOrigin:xyz(desiredEnd),planeNormal:xyz(normal),reach,innerReserve:0,outerReserve:reserve,maxShift:(a+b)*.5});
    let correctedAnchor=null;
    if(proposal.status==="PROPOSED"){
     correctedAnchor=anchor.clone().add(new T.Vector3(proposal.point.x,proposal.point.y,proposal.point.z).sub(desiredEnd));
     assert.ok(Math.abs(correctedAnchor.clone().sub(origin).dot(normal))<1e-8);assert.ok(proposal.outerReserve>=reserve-1e-8);
     calibratedContacts.push({id,anchor:xyz(correctedAnchor),maxDrift:.0001});
    }else assert.ok(["PLANAR_REACH_PLANE_UNREACHABLE","PLANAR_REACH_SHIFT_BUDGET_EXCEEDED","PLANAR_REACH_RESERVE_INFEASIBLE","PLANAR_REACH_DIRECTION_AMBIGUOUS"].includes(proposal.code),JSON.stringify(proposal));
    console.log("MI16E8B2_REFERENCE_CALIBRATED_CONTACT",JSON.stringify({id,reach,reserve,proposal,anchor:correctedAnchor?.toArray()??null,referenceOnly:true,contactQualified:false}));
    topReach.push({id,anchor:anchor.toArray(),desiredEnd:desiredEnd.toArray(),segmentLengths:[a,b],distance,min,max,reachable,reachDeficit:Math.max(0,distance-max,min-distance),requiredInterior,normalCorrectionDegrees:supports[id].normalError});
   }
  }
  if(index===top)topExecution={target:target.clone(),trunk,seed,angles:projectionRows[index].angles};
  if(index!==top)neighborExecutions.push({index,target:target.clone(),trunk,seed,angles:projectionRows[index].angles});
  supportRows.push(supports);
  spinalRows.push({index,status:out.status,positionResidual,rotationResidual,spineResiduals});
  assert.ok(spineResiduals.Spine2<.001 && Math.abs(spineResiduals.Neck-Math.max(0,requestedNeckDegrees-torso.maxRotationDegrees.Neck))<.001,JSON.stringify({index,spineResiduals,requestedNeckDegrees}));
 }
 console.log("MI16E8B2_REFERENCE_SPINE_TRANSFER",JSON.stringify({accepted:spinalRows.filter(r=>r.status==="ready").length,total:frames.length,rejected:spinalRows.filter(r=>r.status!=="ready"),maxPositionResidual:Math.max(0,...spinalRows.filter(r=>r.status==="ready").map(r=>r.positionResidual)),maxRotationResidual:Math.max(0,...spinalRows.filter(r=>r.status==="ready").map(r=>r.rotationResidual)),spineResiduals:Object.fromEntries(["Spine","Spine1","Spine2","Neck"].map(id=>[id,Math.max(0,...spinalRows.filter(r=>r.status==="ready").map(r=>r.spineResiduals[id]))])),referenceOnly:true,fullBodyReconstructed:false}));
 assert.equal(spinalRows.filter(r=>r.status==="ready").length,frames.length);
 assert.equal(supportRows.length,frames.length);
 const supportMetrics=Object.fromEntries(Object.keys(reconstructedRefs).map(id=>{
  const first=new T.Vector3().fromArray(supportRows[0][id].position);
  const drift=supportRows.map(row=>{const v=new T.Vector3().fromArray(row[id].position).sub(first);return v.addScaledVector(normal,-v.dot(normal)).length();});
  const heights=supportRows.map(row=>row[id].height);
  return [id,{height:bounds(heights),maxTangentialDrift:Math.max(...drift),maxNativeResidual:Math.max(...supportRows.map(row=>row[id].nativeResidual)),normalError:bounds(supportRows.map(row=>row[id].normalError))}];
 }));
 const topAnchors=Object.fromEntries(Object.keys(reconstructedRefs).map(id=>{const p=new T.Vector3().fromArray(supportRows[top][id].position);return [id,p.addScaledVector(normal,-p.clone().sub(origin).dot(normal)).toArray()];}));
 console.log("MI16E8B2_RECONSTRUCTED_CONTACT_BASELINE",JSON.stringify({frames:supportRows.length,supportSamples:supportRows.length*Object.keys(reconstructedRefs).length,supportMetrics,topAnchors,referencePlaneOnly:true,contactQualified:false}));
 assert.equal(adaptiveAnchors.length,4);
 console.log("MI16E8B2_REFERENCE_ADAPTIVE_ANCHORS",JSON.stringify({frame:top,contacts:adaptiveAnchors,feasibleCount:adaptiveAnchors.filter(r=>r.feasible).length,referencePlaneOnly:true,contactQualified:false}));
 assert.equal(topReach.length,4);
 console.log("MI16E8B2_REFERENCE_TOP_CONTACT_REACH",JSON.stringify({frame:top,contacts:topReach,allGeometricallyReachable:topReach.every(r=>r.reachable),referencePlaneOnly:true,contactQualified:false}));
 spinalSession.dispose();
 // Independent rest-calibrated avatar: execute the four proposed anchors
 // against the reference plane, not the earlier synthetic clearance plane.
 assert.equal(calibratedContacts.length,4);assert.ok(topExecution);
 // Necessary outer-reach intersection; no claim of hinge or rotational feasibility.
 const reachIntersection=[];
 for(const [id,regions] of Object.entries(reachRegions)){
  assert.equal(regions.length,frames.length);
  const disks=regions.map(r=>({...r,c:new T.Vector3().fromArray(r.center),radius:Math.sqrt(Math.max(0,r.max*r.max-r.height*r.height))}));
  const impossible=disks.filter(r=>Math.abs(r.height)>r.max+1e-9).map(r=>r.index);
  const candidates=disks.map(r=>r.c.clone());
  for(let i=0;i<disks.length;i++)for(let j=i+1;j<disks.length;j++){
   const a=disks[i],b=disks[j],delta=b.c.clone().sub(a.c),d=delta.length();
   if(d<1e-10||d>a.radius+b.radius+1e-9||d<Math.abs(a.radius-b.radius)-1e-9)continue;
   const u=delta.divideScalar(d),x=(a.radius*a.radius-b.radius*b.radius+d*d)/(2*d),h=Math.sqrt(Math.max(0,a.radius*a.radius-x*x));
   const base=a.c.clone().addScaledVector(u,x),v=normal.clone().cross(u).normalize();
   candidates.push(base.clone().addScaledVector(v,h),base.clone().addScaledVector(v,-h));
  }
  const feasible=candidates.filter(p=>!impossible.length&&disks.every(r=>p.distanceTo(r.c)<=r.radius+1e-8));
  const original=new T.Vector3().copy(calibratedContacts.find(c=>c.id===id).anchor);
  feasible.sort((a,b)=>a.distanceToSquared(original)-b.distanceToSquared(original));
  const candidate=feasible[0];
  if(candidate){assert.ok(Math.abs(candidate.clone().sub(origin).dot(normal))<1e-8);assert.ok(disks.every(r=>candidate.distanceTo(r.c)<=r.radius+1e-8));}
  reachIntersection.push({id,frames:regions.length,verticalImpossible:impossible,outerIntersection:!!candidate,candidate:candidate?.toArray()??null,shift:candidate?.distanceTo(original)??null,baselineOutside:disks.filter(r=>Math.abs(r.height)>r.max+1e-9||original.distanceTo(r.c)>r.radius+1e-8).map(r=>r.index)});
 }
 const calibratedIntersection=[];
 for(const [id,regions] of Object.entries(reachRegions)){
  const original=new T.Vector3().copy(calibratedContacts.find(c=>c.id===id).anchor);
  const rings=regions.map(r=>({...r,c:new T.Vector3().fromArray(r.center),lo:r.calibratedMin,hi:r.calibratedMax-r.reserve}));
  const impossible=rings.filter(r=>r.hi<r.lo||Math.abs(r.height)>r.hi+1e-9).map(r=>r.index);
  const boundaries=rings.flatMap(r=>[r.lo,r.hi].filter(v=>v>=Math.abs(r.height)).map(v=>({c:r.c,radius:Math.sqrt(Math.max(0,v*v-r.height*r.height))})));
  const candidates=[original.clone(),...rings.map(r=>r.c.clone())];
  for(const r of boundaries){
   const delta=original.clone().sub(r.c);
   if(delta.length()>1e-12)candidates.push(r.c.clone().addScaledVector(delta.normalize(),r.radius));
  }
  for(let i=0;i<boundaries.length;i++)for(let j=i+1;j<boundaries.length;j++){
   const a=boundaries[i],b=boundaries[j],delta=b.c.clone().sub(a.c),d=delta.length();
   if(d<1e-10||d>a.radius+b.radius+1e-9||d<Math.abs(a.radius-b.radius)-1e-9)continue;
   const u=delta.divideScalar(d),x=(a.radius*a.radius-b.radius*b.radius+d*d)/(2*d),h=Math.sqrt(Math.max(0,a.radius*a.radius-x*x));
   const base=a.c.clone().addScaledVector(u,x),v=normal.clone().cross(u).normalize();
   candidates.push(base.clone().addScaledVector(v,h),base.clone().addScaledVector(v,-h));
  }
  const qualifies=p=>!impossible.length&&rings.every(r=>{const d=Math.hypot(p.distanceTo(r.c),r.height);return d>=r.lo-1e-8&&d<=r.hi+1e-8;});
  const feasible=candidates.filter(qualifies).sort((a,b)=>a.distanceToSquared(original)-b.distanceToSquared(original));
  const candidate=feasible[0];
  if(candidate){assert.ok(qualifies(candidate));assert.ok(Math.abs(candidate.clone().sub(origin).dot(normal))<1e-8);}
  calibratedIntersection.push({id,frames:rings.length,impossible,candidate:candidate?.toArray()??null,shift:candidate?.distanceTo(original)??null,baselineQualified:qualifies(original),candidateCount:candidates.length});
 }
 console.log("MI16E8B2_CALIBRATED_REACH_INTERSECTION",JSON.stringify({contacts:calibratedIntersection,referenceOnly:true,rotationQualified:false,animationEligible:false}));
 console.log("MI16E8B2_MOVEMENT_REACH_INTERSECTION",JSON.stringify({contacts:reachIntersection,referenceOnly:true,outerReachOnly:true,animationEligible:false}));
 const executionTarget=(await load()).avatar,executionSurface=surfaceFixture(T,executionTarget);
 executionSurface.surface.plane={origin:executionSurface.asPoint(origin),normal:executionSurface.asPoint(normal)};
 executionSurface.surface.source="native reference plane; not physical floor";
 const executionSession=setup(T,executionTarget,experimental,{coordinated,surface:executionSurface.surface,torso,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:0},limbSolve:limbSolvePolicy,convergence:convergencePolicy,limbSeed:limbPolicy});
 const initial=snapshot(executionTarget),rootBefore=executionTarget.position.toArray();
 const executed=executionSession.apply(request(T,executionSession,topExecution.angles),calibratedContacts,topExecution.trunk,rootTarget(topExecution.target),observe(topExecution.target),undefined,topExecution.seed);
 if(executed.status==="ready"){
  assert.equal(executed.rootSolveDiagnostics.allFixedAnchorsWithinTolerance,true);
  assert.ok(rootWorld(T,executionTarget,executionSession).distanceTo(topExecution.target)<1e-6);
  assert.equal(executed.surfaceValidation.status,"PASS");
  assert.equal(executed.coordinatedValidation.contactMeasurements.length,4);
  for(const m of executed.coordinatedValidation.contactMeasurements)assert.ok(m.residualWorldUnits<=m.maxDriftWorldUnits);
  const hipsName=executionSession.calibration.canonicalMap.Hips;
  for(const [i,row] of snapshot(executionTarget).entries()){
   assert.equal(row[0],initial[i][0]);
   if(row[0]!==hipsName)assert.deepEqual(row[1],initial[i][1]);
   assert.deepEqual(row[3],initial[i][3]);
  }
  const right=executed.limbSolveDiagnostics.reports.find(r=>r.id==="right_foot");
  assert.ok(right);assert.ok(Number.isFinite(right.selectedAxialDegrees));
  assert.ok(right.proximalCorrectionDegrees<=75&&right.hingeCorrectionDegrees<=75&&right.endCorrectionDegrees<=75);
  assert.equal(executed.animationEligible,false);
 }else{assert.equal(executed.restored,true);assert.deepEqual(snapshot(executionTarget),initial);assert.deepEqual(executionTarget.position.toArray(),rootBefore);}
 for(const attempt of executed.convergenceDiagnostics?.attempts??[]){
  if(attempt.failure!=="COUPLED_LIMB_CORRECTION_BUDGET_EXCEEDED")continue;
  const evidence=attempt.limbFailure;
  assert.equal(evidence.code,attempt.failure);assert.ok(calibratedContacts.some(c=>c.id===evidence.detail.id));
  const d=evidence.detail.detail;
  assert.ok(d.exceeded.length>0);
  for(const key of ["proximal","hinge","terminal"]){assert.ok(Number.isFinite(d.correctionsDegrees[key]));assert.equal(d.budgetsDegrees[key],75);assert.equal(d.exceeded.includes(key),d.correctionsDegrees[key]>d.budgetsDegrees[key]+1e-6);}
  const axial=d.axialAlignmentDiagnostic;assert.equal(axial.diagnosticOnly,true);assert.equal(axial.animationEligible,false);assert.equal(axial.candidates.length,18);
  for(const row of axial.candidates){assert.ok(row.correctionsDegrees.every(Number.isFinite));assert.ok(Number.isFinite(row.residualWorldUnits));assert.ok(Number.isFinite(row.normalResidualDegrees));}
  for(const [i,key] of ["proximal","hinge","terminal"].entries())near(axial.candidates[0].correctionsDegrees[i],d.correctionsDegrees[key]);
  console.log("MI16E8B2_AXIAL_ALIGNMENT",JSON.stringify({id:evidence.detail.id,attempt:attempt.attempt,candidates:axial.candidates}));
  console.log("MI16E8B2_CORRECTION_BUDGET_EVIDENCE",JSON.stringify({attempt:attempt.attempt,...evidence.detail}));
 }
 console.log("MI16E8B2_REFERENCE_FOUR_CONTACT_EXECUTION",JSON.stringify({status:executed.status,code:executed.code,detail:executed.detail,root:executed.rootSolveDiagnostics,limbs:executed.limbSolveDiagnostics,surface:executed.surfaceValidation,convergence:executed.convergenceDiagnostics,restored:executed.restored,referenceOnly:true,physicalSurfaceVerified:false,animationEligible:false}));
 assert.equal(executed.status,"ready",JSON.stringify(executed));
 assert.equal(neighborExecutions.length,frames.length-1);
 const retention=[];
 for(const frame of neighborExecutions){
  const prior=snapshot(executionTarget),priorRoot=executionTarget.position.toArray();
  const next=executionSession.apply(request(T,executionSession,frame.angles),calibratedContacts,frame.trunk,rootTarget(frame.target),observe(frame.target),undefined,frame.seed);
  if(next.status==="ready"){
   assert.equal(next.rootSolveDiagnostics.allFixedAnchorsWithinTolerance,true);
   assert.equal(next.surfaceValidation.status,"PASS");
   assert.ok(rootWorld(T,executionTarget,executionSession).distanceTo(frame.target)<1e-6);
   assert.equal(next.coordinatedValidation.contactMeasurements.length,4);
   for(const m of next.coordinatedValidation.contactMeasurements)assert.ok(m.residualWorldUnits<=m.maxDriftWorldUnits);
  }else{assert.equal(next.restored,true);assert.deepEqual(snapshot(executionTarget),prior);assert.deepEqual(executionTarget.position.toArray(),priorRoot);}
  if(frame.index>top&&frame.index<=top+3)assert.equal(next.status,"ready",JSON.stringify(next));
  retention.push({index:frame.index,status:next.status,code:next.code,detail:next.detail,root:next.rootSolveDiagnostics,limbs:next.limbSolveDiagnostics,convergence:next.convergenceDiagnostics,restored:next.restored});
 }
 console.log("MI16E8B2_FIXED_ANCHOR_FULL_RANGE",JSON.stringify({frames:retention,accepted:retention.filter(r=>r.status==="ready").length,total:retention.length,referenceOnly:true,continuousContactVerified:false,animationEligible:false}));
 executionSession.dispose();
 // Separate comparison: use exactly the native support points used to derive the anchors.
 const nativeTarget=(await load()).avatar,nativeSurface=surfaceFixture(T,nativeTarget);
 nativeSurface.surface.plane={origin:nativeSurface.asPoint(origin),normal:nativeSurface.asPoint(normal)};
 nativeSurface.surface.source="native reference plane; not physical floor";
 for(const offset of Object.values(nativeSurface.surface.offsets)){
  offset.pointOffsetBoneLocal={x:0,y:0,z:0};offset.source="native reference point; zero additional offset";
 }
 const nativeSession=setup(T,nativeTarget,experimental,{coordinated,surface:nativeSurface.surface,torso,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:0},limbSolve:limbSolvePolicy,convergence:convergencePolicy,limbSeed:limbPolicy});
 const nativeRows=[];
 for(const frame of [{...topExecution,index:top},...neighborExecutions]){
  const prior=snapshot(nativeTarget),priorRoot=nativeTarget.position.toArray();
  const out=nativeSession.apply(request(T,nativeSession,frame.angles),calibratedContacts,frame.trunk,rootTarget(frame.target),observe(frame.target),undefined,frame.seed);
  if(out.status==="ready"){
   assert.equal(out.surfaceValidation.status,"PASS");
   assert.equal(out.rootSolveDiagnostics.allFixedAnchorsWithinTolerance,true);
   assert.ok(rootWorld(T,nativeTarget,nativeSession).distanceTo(frame.target)<1e-6);
   assert.equal(out.coordinatedValidation.contactMeasurements.length,4);
   for(const m of out.coordinatedValidation.contactMeasurements)assert.ok(m.residualWorldUnits<=m.maxDriftWorldUnits);
  }else{assert.equal(out.restored,true);assert.deepEqual(snapshot(nativeTarget),prior);assert.deepEqual(nativeTarget.position.toArray(),priorRoot);}
  const failure=out.convergenceDiagnostics?.attempts?.[0];
  nativeRows.push({index:frame.index,status:out.status,code:out.code,failure:failure?.failure,limb:failure?.limbFailure?.detail?.id,maxResidual:out.coordinatedValidation?.maxContactResidualWorldUnits});
 }
 assert.equal(nativeRows.length,frames.length);
 console.log("MI16E8B2_NATIVE_SUPPORT_COMPARISON",JSON.stringify({frames:nativeRows,accepted:nativeRows.filter(r=>r.status==="ready").length,total:nativeRows.length,baselineAccepted:1+retention.filter(r=>r.status==="ready").length,referenceOnly:true,physicalSurfaceVerified:false,animationEligible:false}));
 nativeSession.dispose();
 // Independent native geometry execution with movement-wide calibrated anchors.
 assert.equal(calibratedIntersection.length,4);
 assert.ok(calibratedIntersection.every(r=>r.candidate));
 const optimizedContacts=calibratedIntersection.map(r=>({id:r.id,anchor:{x:r.candidate[0],y:r.candidate[1],z:r.candidate[2]},maxDrift:.0001}));
 const optimizedTarget=(await load()).avatar,optimizedSurface=surfaceFixture(T,optimizedTarget);
 optimizedSurface.surface.plane={origin:optimizedSurface.asPoint(origin),normal:optimizedSurface.asPoint(normal)};
 optimizedSurface.surface.source="native reference plane; not physical floor";
 for(const offset of Object.values(optimizedSurface.surface.offsets)){
  offset.pointOffsetBoneLocal={x:0,y:0,z:0};offset.source="native reference point; zero additional offset";
 }
 const optimizedSession=setup(T,optimizedTarget,experimental,{coordinated,surface:optimizedSurface.surface,torso,rootSolve:{...rootSolvePolicy,maxCorrectionWorldUnits:0},limbSolve:limbSolvePolicy,convergence:convergencePolicy,limbSeed:limbPolicy});
 const optimizedRows=[];
 for(const frame of [{...topExecution,index:top},...neighborExecutions]){
  const prior=snapshot(optimizedTarget),priorRoot=optimizedTarget.position.toArray();
  const out=optimizedSession.apply(request(T,optimizedSession,frame.angles),optimizedContacts,frame.trunk,rootTarget(frame.target),observe(frame.target),undefined,frame.seed);
  if(out.status==="ready"){
   assert.equal(out.surfaceValidation.status,"PASS");
   assert.equal(out.rootSolveDiagnostics.allFixedAnchorsWithinTolerance,true);
   assert.ok(rootWorld(T,optimizedTarget,optimizedSession).distanceTo(frame.target)<1e-6);
   assert.equal(out.coordinatedValidation.contactMeasurements.length,4);
   for(const m of out.coordinatedValidation.contactMeasurements)assert.ok(m.residualWorldUnits<=m.maxDriftWorldUnits);
   assert.equal(out.animationEligible,false);
  }else{assert.equal(out.restored,true);assert.deepEqual(snapshot(optimizedTarget),prior);assert.deepEqual(optimizedTarget.position.toArray(),priorRoot);}
  const failure=out.convergenceDiagnostics?.attempts?.[0];
  const detail=failure?.limbFailure?.detail?.detail;
  if(failure?.failure==="COUPLED_LIMB_CORRECTION_BUDGET_EXCEEDED"){
   assert.ok(detail?.budgetsDegrees&&detail?.axialAlignmentDiagnostic?.candidates?.length);
   const terminal=detail.terminalOrientationDiagnostic?.candidates??[];
   console.log("MI16E8B2_TERMINAL_ORIENTATION_FRAME",JSON.stringify({index:frame.index,count:terminal.length,endpointQualified:terminal.filter(r=>r.endpointQualified).length,budgetQualified:terminal.filter(r=>r.withinBudget).length,both:terminal.filter(r=>r.endpointQualified&&r.withinBudget).length,minResidual:terminal.length?Math.min(...terminal.map(r=>r.residualWorldUnits)):null,animationEligible:false}));
   const budgets=Object.values(detail.budgetsDegrees);
   const candidates=detail.axialAlignmentDiagnostic.candidates.filter(r=>r.endpointQualified);
   const ranked=candidates.map(r=>({twist:r.twistDegrees,corrections:r.correctionsDegrees,excess:Math.max(...r.correctionsDegrees.map((v,i)=>v-budgets[i]))})).sort((a,b)=>a.excess-b.excess);
   console.log("MI16E8B2_ROTATION_BUDGET_FRAME",JSON.stringify({index:frame.index,id:failure.limbFailure.detail.id,budgets,initial:detail.correctionsDegrees,endpointQualified:candidates.length,best:ranked[0]??null,hingeOverBudget:detail.correctionsDegrees.hinge>detail.budgetsDegrees.hinge,animationEligible:false}));
  }
  optimizedRows.push({index:frame.index,status:out.status,code:out.code,failure:failure?.failure,limb:failure?.limbFailure?.detail?.id,maxResidual:out.coordinatedValidation?.maxContactResidualWorldUnits});
 }
 assert.equal(optimizedRows.length,frames.length);
 console.log("MI16E8B2_OPTIMIZED_ANCHOR_EXECUTION",JSON.stringify({frames:optimizedRows,accepted:optimizedRows.filter(r=>r.status==="ready").length,total:optimizedRows.length,nativeBaselineAccepted:nativeRows.filter(r=>r.status==="ready").length,originalBaselineAccepted:1+retention.filter(r=>r.status==="ready").length,referenceOnly:true,physicalSurfaceVerified:false,animationEligible:false}));
 optimizedSession.dispose();
 mixer.stopAllAction();mixer.uncacheRoot(avatar);
 assert.equal(snapshot(avatar).length,rest.length);
});

test("universal joint reach envelope preserves segment geometry and explicit angular margins",()=>{
 const policy={coordinateSpace:"joint_interior_degrees",source:"synthetic geometry regression",upperLength:3,lowerLength:4,minDegrees:0,maxDegrees:180};
 const full=Core.computeJointReachEnvelope(policy);
 assert.equal(full.status,"READY");assert.ok(Math.abs(full.minDistance-1)<1e-10);assert.ok(Math.abs(full.maxDistance-7)<1e-10);
 const right=Core.computeJointReachEnvelope({...policy,minDegrees:90,maxDegrees:90});
 assert.ok(Math.abs(right.minDistance-5)<1e-10);assert.ok(Math.abs(right.maxDistance-5)<1e-10);
 for(const lengths of [[.26823,.28225],[.43076,.41776],[.4,.4]]){
  const bounded=Core.computeJointReachEnvelope({...policy,upperLength:lengths[0],lowerLength:lengths[1],minDegrees:30,maxDegrees:175,flexionMarginDegrees:5,extensionMarginDegrees:5});
  assert.equal(bounded.status,"READY");assert.equal(bounded.minInteriorDegrees,35);assert.equal(bounded.maxInteriorDegrees,170);
  assert.ok(bounded.maxDistance<lengths[0]+lengths[1]);assert.ok(bounded.minDistance>Math.abs(lengths[0]-lengths[1]));
  assert.equal(bounded.clinicalValidation,false);assert.equal(bounded.animationEligible,false);
 }
 for(const bad of [{upperLength:0},{lowerLength:NaN},{maxDegrees:181},{coordinateSpace:"rest_relative_hinge_degrees"},{source:""},{extensionMarginDegrees:181}])assert.equal(Core.computeJointReachEnvelope({...policy,...bad}).status,"REJECTED");
});

test("calibrated hinge reach includes interior extrema and nonzero rest offsets",()=>{
 const policy={coordinateSpace:"rest_relative_hinge_degrees",source:"synthetic calibrated geometry",upperLength:3,lowerLength:4,A:12,B:0,C:0,minDegrees:0,maxDegrees:90};
 const base=Core.computeCalibratedHingeReach(policy);
 assert.equal(base.status,"READY");assert.ok(Math.abs(base.minDistance-5)<1e-10);assert.ok(Math.abs(base.maxDistance-7)<1e-10);
 const shifted=Core.computeCalibratedHingeReach({...policy,A:12*Math.cos(Math.PI/6),B:6,minDegrees:0,maxDegrees:60});
 assert.ok(Math.abs(shifted.maxDistance-7)<1e-10);
 assert.ok(Math.abs(shifted.minDistance-Math.sqrt(25+24*Math.cos(Math.PI/6)))<1e-10);
 const offAxis=Core.computeCalibratedHingeReach({...policy,A:6,B:0,C:3,minDegrees:-100,maxDegrees:100});
 assert.ok(Math.abs(offAxis.maxDistance-Math.sqrt(43))<1e-10);
 assert.equal(Core.computeCalibratedHingeReach({...policy,A:13}).status,"REJECTED");
 assert.equal(Core.computeCalibratedHingeReach({...policy,minDegrees:100}).status,"REJECTED");
});

test("planar reach proposal preserves reserve, plane and unplanted contact authority",()=>{
 const input={contactState:"unplanted",proximal:{x:0,y:3,z:0},target:{x:10,y:0,z:0},planeOrigin:{x:0,y:0,z:0},planeNormal:{x:0,y:1,z:0},reach:{status:"READY",minDistance:4,maxDistance:6},innerReserve:.1,outerReserve:1,maxShift:7};
 const before=JSON.stringify(input),out=Core.proposePlanarReachTarget(input);
 assert.equal(out.status,"PROPOSED");near(out.point.x,4);near(out.point.y,0);near(out.actualReach,5);near(out.outerReserve,1);assert.equal(JSON.stringify(input),before);
 const inner=Core.proposePlanarReachTarget({...input,target:{x:1,y:0,z:0}});
 assert.equal(inner.status,"PROPOSED");near(inner.actualReach,4.1);
 for(const [patch,code] of [[{contactState:"planted"},"PLANAR_REACH_INPUT_INVALID"],[{maxShift:1},"PLANAR_REACH_SHIFT_BUDGET_EXCEEDED"],[{proximal:{x:0,y:7,z:0}},"PLANAR_REACH_PLANE_UNREACHABLE"],[{target:{x:0,y:0,z:0}},"PLANAR_REACH_DIRECTION_AMBIGUOUS"],[{outerReserve:0},"PLANAR_REACH_POLICY_INVALID"]])assert.equal(Core.proposePlanarReachTarget({...input,...patch}).code,code);
});
