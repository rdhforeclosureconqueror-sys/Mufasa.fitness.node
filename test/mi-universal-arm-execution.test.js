'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {executeArmFrame}=require('../motion-lab/movement-intelligence/universal-arm-execution');
const rest=[0,0,0,1],turn=[0,0,1,0];
function bone(){return {quaternion:{v:[...rest],clone(){return {v:[...this.v]}},fromArray(v){this.v=[...v]},copy(q){this.v=[...q.v]}}}}
function fixture(){return {avatar:{updateWorldMatrix(){}},bindings:{left:{upper:bone(),elbow:bone()},right:{upper:bone(),elbow:bone()}},frame:{arms:{left:{upper:turn,elbow:null},right:{upper:null,elbow:null}}}}}
test('apply independent candidate and hold missing bones',()=>{
 const f=fixture();const r=executeArmFrame(f.avatar,f.bindings,f.frame,()=>true);
 assert.equal(r.drivenBones,1);assert.deepEqual(f.bindings.left.upper.quaternion.v,turn);assert.deepEqual(f.bindings.right.upper.quaternion.v,rest);
});
test('rollback rejected pose',()=>{
 const f=fixture();assert.throws(()=>executeArmFrame(f.avatar,f.bindings,f.frame,()=>false),/universal_pose_rejected/);
 assert.deepEqual(f.bindings.left.upper.quaternion.v,rest);
});
test('reject invalid candidate before mutation',()=>{
 const f=fixture();f.frame.arms.right.upper=[0,0,0,2];
 assert.throws(()=>executeArmFrame(f.avatar,f.bindings,f.frame,()=>true),/invalid_universal_rotation/);
 assert.deepEqual(f.bindings.left.upper.quaternion.v,rest);
});
test('validation is mandatory',()=>{
 const f=fixture();assert.throws(()=>executeArmFrame(f.avatar,f.bindings,f.frame),/universal_validation_required/);
});
