'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {compileArmSequence}=require('../motion-lab/movement-intelligence/universal-arm-sequence');
const rest=[0,0,0,1],turn=[0,0,Math.SQRT1_2,Math.SQRT1_2];
function bone(){return {quaternion:{v:[...rest],clone(){return {v:[...this.v]}},fromArray(v){this.v=[...v]},copy(q){this.v=[...q.v]},toArray(){return [...this.v]}}}}
function fixture(){return {avatar:{updateWorldMatrix(){}},bindings:{left:{upper:bone(),elbow:bone()},right:{upper:bone(),elbow:bone()}},plan:{mode:'experimental_universal_reconstruction_candidates',durationMs:5000,frames:[0,100,4900].map((elapsedMs,i)=>({elapsedMs,arms:{left:{upper:i===0?turn:null,elbow:null},right:{upper:null,elbow:null}}}))}}}
test('sequence preserves source time, holds missing pose and restores rig',()=>{
 const f=fixture(),r=compileArmSequence(f.avatar,f.bindings,f.plan,()=>true);
 assert.equal(r.frames[2].elapsedMs,4900);assert.deepEqual(r.frames[2].rotations[0].quaternion,turn);
 assert.deepEqual(f.bindings.left.upper.quaternion.v,rest);assert.equal(r.animationEligible,false);
});
test('failed validation restores initial pose',()=>{
 const f=fixture();assert.throws(()=>compileArmSequence(f.avatar,f.bindings,f.plan,({frame})=>frame.elapsedMs===0),/universal_pose_rejected/);
 assert.deepEqual(f.bindings.left.upper.quaternion.v,rest);
});
test('invalid timeline restores initial pose',()=>{
 const f=fixture();f.plan.frames[2].elapsedMs=50;
 assert.throws(()=>compileArmSequence(f.avatar,f.bindings,f.plan,()=>true),/invalid_sequence_timestamp/);
 assert.deepEqual(f.bindings.left.upper.quaternion.v,rest);
});
