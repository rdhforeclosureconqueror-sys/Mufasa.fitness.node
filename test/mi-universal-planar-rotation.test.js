'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {rotationCandidate,buildRotationCandidates}=require('../motion-lab/movement-intelligence/universal-planar-rotation');
const identity=[0,0,0,1];
test('calibrated zero delta preserves reference',()=>assert.deepEqual(rotationCandidate(1,1,identity),identity));
test('quarter turn produces unit quaternion',()=>{
 const q=rotationCandidate(Math.PI/2,0,identity);
 assert.ok(Math.abs(q[2]-Math.SQRT1_2)<1e-10);
 assert.ok(Math.abs(Math.hypot(...q)-1)<1e-10);
});
test('missing evidence stays missing and invalid calibration rejected',()=>{
 assert.equal(rotationCandidate(null,0,identity),null);
 assert.throws(()=>rotationCandidate(0,0,[0,0,0,2]),/invalid_planar_calibration/);
});
test('independent arm candidates use relative elbow bend',()=>{
 const ref={upperAngle:0,upperQuaternion:identity,elbowAngle:0,elbowQuaternion:identity};
 const r=buildRotationCandidates({mode:'experimental_bilateral_arm_directions',durationMs:5000,frames:[{elapsedMs:0,arms:{left:{upperImageRadians:Math.PI/2,projectedElbowBendRadians:0},right:{upperImageRadians:0,projectedElbowBendRadians:null}}}]},{left:ref,right:ref});
 assert.deepEqual(r.frames[0].arms.left.elbow,identity);
 assert.deepEqual(r.frames[0].arms.right.upper,identity);
 assert.equal(r.frames[0].arms.right.elbow,null);
 assert.equal(r.animationEligible,false);
});
