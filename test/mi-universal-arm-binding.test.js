'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {resolveArmBindings}=require('../motion-lab/movement-intelligence/universal-arm-binding');
function fixture(prefix){
 const nodes={},canonicalMap={};
 for(const side of ['Left','Right']){
  let parent=null;
  for(const part of ['Arm','ForeArm','Hand']){
   const id=side+part,name=prefix+id;
   canonicalMap[id]=name;
   nodes[name]={isBone:true,parent,quaternion:{clone:()=>[0,0,0,1]}};
   parent=nodes[name];
  }
 }
 return {nodes,body:{status:'ready',canonicalMap},avatar:{getObjectByName:name=>nodes[name]}};
}
test('canonical aliases resolve independent chains',()=>{
 for(const prefix of ['mixamorig:','custom_']){
  const f=fixture(prefix),r=resolveArmBindings(f.avatar,f.body);
  assert.equal(r.left.upper,f.nodes[prefix+'LeftArm']);
  assert.equal(r.right.elbow,f.nodes[prefix+'RightForeArm']);
  assert.notEqual(r.left.upper,r.right.upper);
 }
});
test('reject missing or aliased bones',()=>{
 const f=fixture('a');f.body.canonicalMap.RightArm=f.body.canonicalMap.LeftArm;
 assert.throws(()=>resolveArmBindings(f.avatar,f.body),/invalid_universal_bone/);
 const g=fixture('b');delete g.nodes.bLeftHand;
 assert.throws(()=>resolveArmBindings(g.avatar,g.body),/invalid_universal_bone/);
});
test('reject invalid hierarchy and unqualified calibration',()=>{
 const f=fixture('a');f.nodes.aLeftForeArm.parent=null;
 assert.throws(()=>resolveArmBindings(f.avatar,f.body),/invalid_universal_chain/);
 assert.throws(()=>resolveArmBindings(f.avatar,{}),/unqualified_universal_rig/);
});
