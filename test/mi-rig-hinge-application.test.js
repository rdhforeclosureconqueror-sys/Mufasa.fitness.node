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
