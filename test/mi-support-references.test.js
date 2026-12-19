"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const Compat=require("../public/motion/personal-avatar-compatibility");
const Support=require("../public/motion/motion-support-operator-policy");
const assets=["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"];
async function load(rel=assets[0]){
 const T=await import("three"),{GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)})),data=fs.readFileSync(path.join(__dirname,"..",rel));
 return {T,avatar:(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene};
}
const v=(T,p)=>new T.Vector3(p.x,p.y,p.z);
function snapshot(avatar){const out=[];avatar.traverse(n=>{if(n.isBone)out.push([n.name,n.position.toArray(),n.quaternion.toArray(),n.scale.toArray()]);});return out;}
function check(T,avatar,out){
 assert.equal(out.status,"ready",JSON.stringify(out));assert.equal(out.referenceCount,4);
 assert.deepEqual(Object.keys(out.references).sort(),Object.keys(Support.ENDPOINTS).sort());
 assert.equal(out.physicalSurfaceVerified,false);assert.equal(out.groundContactVerified,false);assert.equal(out.animationEligible,false);
 for(const ref of Object.values(out.references)){
  const node=avatar.getObjectByName(ref.nativeName),q=node.getWorldQuaternion(new T.Quaternion());
  assert.ok(node.isBone);
  assert.ok(node.localToWorld(v(T,ref.pointBoneLocal)).distanceTo(v(T,ref.referencePointWorld))<1e-6);
  assert.ok(v(T,ref.normalBoneLocal).applyQuaternion(q).distanceTo(v(T,ref.referenceNormalWorld))<1e-6);
  assert.equal(ref.physicalSurfaceVerified,false);
  if(ref.kind==="skeletal_palm_center_proxy"){
   const wrist=node.getWorldPosition(new T.Vector3()),points=ref.evidence.map(n=>avatar.getObjectByName(n).getWorldPosition(new T.Vector3()));
   const expected=points.reduce((a,p)=>a.add(p),new T.Vector3()).multiplyScalar(1/3).lerp(wrist,.5);
   assert.ok(expected.distanceTo(v(T,ref.referencePointWorld))<1e-6);
   assert.ok(wrist.distanceTo(expected)>1e-4);
   const [i,m,p]=points.map(x=>x.clone().sub(wrist)),axis=m.normalize(),normal=i.cross(p).multiplyScalar(ref.id==="left_hand"?-1:1);
   normal.addScaledVector(axis,-normal.dot(axis)).normalize();
   assert.ok(normal.distanceTo(v(T,ref.referenceNormalWorld))<1e-6);
  }else{
   assert.equal(ref.kind,"toe_base_center_proxy");
   assert.ok(v(T,ref.pointBoneLocal).length()<1e-6);
   assert.ok(node.name.endsWith("ToeBase"));
  }
 }
}
test("actual rigs provide bilateral palm and toe references without changing skeletal transforms",async()=>{
 for(const rel of assets){
  const {T,avatar}=await load(rel),before=snapshot(avatar);
  const out=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true});check(T,avatar,out);
  assert.deepEqual(snapshot(avatar),before);
  console.log("SUPPORT_REFERENCE_FIXTURE",rel,out.referenceCount,JSON.stringify(Object.fromEntries(Object.entries(out.references).map(([id,f])=>[id,{nativeName:f.nativeName,kind:f.kind,point:f.pointBoneLocal}]))));
 }
});
test("reference local points and normals remain invariant under rigid world transform and uniform scale",async()=>{
 const {T,avatar}=await load(),a=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true});check(T,avatar,a);
 const parent=new T.Group();parent.add(avatar);parent.rotation.set(.3,-.5,.7);parent.position.set(2,3,-1);parent.scale.setScalar(2);parent.updateMatrixWorld(true);
 const b=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true});check(T,avatar,b);
 for(const id of Object.keys(a.references)){
  assert.ok(v(T,a.references[id].pointBoneLocal).distanceTo(v(T,b.references[id].pointBoneLocal))<1e-5);
  assert.ok(v(T,a.references[id].normalBoneLocal).distanceTo(v(T,b.references[id].normalBoneLocal))<1e-5);
 }
});
test("contact reference is carried by the selected hand or toe bone as it rotates",async()=>{
 const {T,avatar}=await load(),out=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true});check(T,avatar,out);
 for(const id of ["left_hand","right_foot"]){
  const ref=out.references[id],node=avatar.getObjectByName(ref.nativeName),q=node.quaternion.clone();
  try{
   node.quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.3));avatar.updateWorldMatrix(true,true);
   const normal=v(T,ref.normalBoneLocal).applyQuaternion(node.getWorldQuaternion(new T.Quaternion()));
   assert.ok(Math.abs(normal.length()-1)<1e-6);
   const point=node.localToWorld(v(T,ref.pointBoneLocal));
   assert.ok(point.toArray().every(Number.isFinite));
   if(id==="right_foot")assert.ok(point.distanceTo(node.getWorldPosition(new T.Vector3()))<1e-6);
  }finally{node.quaternion.copy(q);avatar.updateWorldMatrix(true,true);}
 }
});
test("missing, duplicate, reused or foreign finger reference fails closed",async()=>{
 const {T,avatar}=await load(),out=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true});check(T,avatar,out);
 const map={};
 for(const side of ["Left","Right"])for(const f of ["Index1","Middle1","Pinky1"]){const id=side+"Hand"+f;map[id]=out.references[side.toLowerCase()+"_hand"].evidence.find(n=>n.endsWith(id));}
 assert.equal(Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true,fingerMap:{...map,LeftHandIndex1:"missing"}}).code,"SUPPORT_PALM_REFERENCE_UNQUALIFIED");
 assert.equal(Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true,fingerMap:{...map,LeftHandIndex1:map.RightHandIndex1}}).code,"SUPPORT_PALM_REFERENCE_UNQUALIFIED");
 assert.equal(Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true,fingerMap:{...map,LeftHandIndex1:map.LeftHandMiddle1}}).code,"SUPPORT_PALM_REFERENCE_UNQUALIFIED");
 const n=avatar.getObjectByName(map.LeftHandIndex1),duplicate=new T.Bone();duplicate.name=n.name;n.parent.add(duplicate);
 assert.equal(Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true}).code,"SUPPORT_PALM_REFERENCE_UNQUALIFIED");
});
test("explicit native finger mapping and rest-frame qualification are required for foreign names",async()=>{
 const {T,avatar}=await load(),out=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true});check(T,avatar,out);
 const map={};
 for(const side of ["Left","Right"])for(const f of ["Index1","Middle1","Pinky1"]){const id=side+"Hand"+f,n=avatar.getObjectByName(out.references[side.toLowerCase()+"_hand"].evidence.find(n=>n.endsWith(id)));n.name="foreign_"+id;map[id]=n.name;}
 assert.equal(Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true}).code,"SUPPORT_PALM_REFERENCE_UNQUALIFIED");
 const custom=Compat.calibrateSupportReferences(T,avatar,{restPoseValid:true,fingerMap:map});check(T,avatar,custom);
 assert.equal(Compat.calibrateSupportReferences(T,avatar,{fingerMap:map}).code,"SUPPORT_BODY_FRAME_REQUIRED");
});
