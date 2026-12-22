'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {buildArmDirections}=require('../motion-lab/movement-intelligence/universal-arm-directions');
const plan=()=>({mode:'experimental_universal_2d_targets',durationMs:5000,frames:[0,100,200].map((elapsedMs,i)=>({elapsedMs,segments:{left_upperArm:i?{x:1,y:0}:{x:0,y:-1},left_forearm:{x:0,y:1},right_upperArm:{x:0,y:-1},right_forearm:{x:0,y:-1}}}))});
test('left arm moves independently of right',()=>{
 const r=buildArmDirections(plan());
 assert.notEqual(r.frames[0].arms.left.upperImageRadians,r.frames[1].arms.left.upperImageRadians);
 assert.deepEqual(r.frames[0].arms.right,r.frames[1].arms.right);
 assert.equal(r.frames[1].arms.left.projectedElbowBendRadians,Math.PI/2);
 assert.equal(r.animationEligible,false);
});
test('missing evidence is not fabricated',()=>{
 const p=plan();p.frames[1].segments.left_forearm=null;p.frames[1].interruptedBefore=true;
 const f=buildArmDirections(p).frames[1];
 assert.equal(f.arms.left.projectedElbowBendRadians,null);
 assert.equal(f.arms.right.observed,true);
 assert.equal(f.interruptedBefore,true);
});
test('reject nonmonotonic timestamps',()=>{
 const p=plan();p.frames[1].elapsedMs=0;
 assert.throws(()=>buildArmDirections(p),/invalid_arm_timestamp/);
});
