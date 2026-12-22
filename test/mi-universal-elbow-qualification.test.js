'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {qualifyElbows}=require('../motion-lab/movement-intelligence/universal-elbow-qualification');
const ref={provenance:'qualified_rest_geometry_plus_explicit_anatomical_convention',restLocalQuaternion:[0,0,0,1],positiveAxisBoneLocal:{x:0,y:0,z:1},signedRestPlaneOffsetDegrees:0};
const session={status:'ready',calibration:{axes:{left_elbow:ref,right_elbow:ref}}};
const policy={coordinateSpace:'rest_relative_hinge_degrees',source:'synthetic engineering test only',mode:'reject',minDegrees:0,maxDegrees:90,maxOffAxisSwingDegrees:5};
const policies={left_elbow:policy,right_elbow:policy};
const q=(degrees,axis=2)=>{const a=degrees*Math.PI/360,v=[0,0,0,Math.cos(a)];v[axis]=Math.sin(a);return v;};
const arms=(left,right)=>({left:{elbow:left},right:{elbow:right}});
test('accept valid flexion independently and reject excessive flexion',()=>{
 const r=qualifyElbows(session,arms(q(45),q(120)),policies);
 assert.equal(r.arms.left.status,'accepted');assert.equal(r.arms.right.status,'rejected');
 assert.equal(r.arms.right.quaternion,null);assert.equal(r.animationEligible,false);
});
test('reject off-axis swing and preserve missing observations',()=>{
 const r=qualifyElbows(session,arms(q(30,0),null),policies);
 assert.equal(r.arms.left.status,'rejected');assert.equal(r.arms.right.status,'unobserved');
});
test('reject unqualified sessions and implicit projection policies',()=>{
 assert.throws(()=>qualifyElbows({},arms(q(30),null),policies),/unqualified_hinge_session/);
 assert.throws(()=>qualifyElbows(session,arms(q(30),null),{left_elbow:{...policy,mode:'project'}}),/explicit_reject_policy_required/);
});
