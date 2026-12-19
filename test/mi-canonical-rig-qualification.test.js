"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const C=require("../public/motion/personal-avatar-compatibility");

function synthetic(prefix="custom:"){
 const nodes=new Map(),map={};
 for(const id of C.REQUIRED_CANONICAL_JOINTS){
  const node={name:prefix+id,isBone:true,parent:null};nodes.set(id,node);map[id]=node.name;
 }
 for(const [id,node] of nodes)node.parent=nodes.get(C.PARENTS[id][0])||null;
 return {nodes,map,avatar:{traverse(fn){for(const n of nodes.values())fn(n);}}};
}
async function shipped(rel){
 const {GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)}));
 const data=fs.readFileSync(path.join(__dirname,"..",rel));
 return (await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene;
}
test("existing canonical name authority qualifies actual Avaturn and Mixamo rigs",async()=>{
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const avatar=await shipped(rel),before=[];
  avatar.traverse(n=>{if(n.isBone)before.push([n.name,n.position.toArray(),n.quaternion.toArray(),n.scale.toArray()]);});
  const result=C.qualifyCanonicalRig(avatar);
  assert.equal(result.status,"ready",rel+" "+JSON.stringify(result));
  assert.equal(result.mappedCount,20);assert.equal(result.namingQualified,true);
  assert.equal(result.anatomicalAxesQualified,false);assert.equal(result.animationEligible,false);
  assert.equal(new Set(Object.values(result.canonicalMap)).size,20);
  const after=[];avatar.traverse(n=>{if(n.isBone)after.push([n.name,n.position.toArray(),n.quaternion.toArray(),n.scale.toArray()]);});
  assert.deepEqual(after,before);
 }
});
test("explicit saved raw-name translation supports foreign naming without renaming the rig",()=>{
 const {avatar,map,nodes}=synthetic();
 assert.equal(C.qualifyCanonicalRig(avatar).status,"failed");
 const out=C.qualifyCanonicalRig(avatar,map);
 assert.equal(out.status,"ready",JSON.stringify(out));assert.deepEqual(out.canonicalMap,map);
 assert.equal(nodes.get("LeftLeg").name,"custom:LeftLeg");
});
test("fail closed for incomplete maps, duplicated raw identity, ambiguous names and invalid hierarchy",()=>{
 const cases=[
  [(f)=>delete f.map.LeftLeg,"CANONICAL_JOINT_MISSING"],
  [(f)=>f.map.LeftLeg="absent","NATIVE_BONE_MISSING"],
  [(f)=>f.map.LeftLeg=f.map.RightLeg,"NATIVE_BONE_REUSED"],
  [(f)=>f.map.unknown=f.map.LeftLeg,"CANONICAL_JOINT_UNKNOWN"],
  [(f)=>f.nodes.set("duplicate",{name:f.map.LeftLeg,isBone:true}),"NATIVE_BONE_AMBIGUOUS"],
  [(f)=>f.nodes.get("LeftLeg").parent=f.nodes.get("RightUpLeg"),"CANONICAL_PARENT_MISMATCH"],
  [(f)=>f.nodes.get("LeftLeg").parent=f.nodes.get("LeftLeg"),"RIG_PARENT_CYCLE"],
  [(f)=>{const left=f.map.LeftLeg;f.map.LeftLeg=f.map.RightLeg;f.map.RightLeg=left;},"CANONICAL_PARENT_MISMATCH"]
 ];
 for(const [mutate,code] of cases){const f=synthetic();mutate(f);const out=C.qualifyCanonicalRig(f.avatar,f.map);assert.equal(out.status,"failed");assert.ok(out.issues.some(i=>i.code===code),JSON.stringify(out));}
 const names=[...C.REQUIRED_CANONICAL_JOINTS,"LeftLeg"];
 assert.ok(C.buildCanonicalMap(names).unmapped.some(i=>i.joint==="LeftLeg"&&i.reason==="ambiguous"));
 const f=synthetic("");f.nodes.set("duplicate",{name:"mixamorig:LeftLeg",isBone:true});
 assert.equal(C.qualifyCanonicalRig(f.avatar).firstFailure.code,"NATIVE_BONE_AMBIGUOUS");
});
test("noncanonical intermediate twist helpers do not invalidate a valid ancestry chain",()=>{
 const f=synthetic();const joint=f.nodes.get("LeftLeg"),helper={name:"custom:twist-helper",isBone:true,parent:joint.parent};
 joint.parent=helper;f.nodes.set("helper",helper);
 assert.equal(C.qualifyCanonicalRig(f.avatar,f.map).status,"ready");
});
