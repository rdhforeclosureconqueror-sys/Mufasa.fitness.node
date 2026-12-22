'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {buildHingeRequest}=require('../motion-lab/movement-intelligence/universal-hinge-request');
class Vector3{constructor(x,y,z){Object.assign(this,{x,y,z});}}
class Quaternion{
 fromArray(a){this.a=[...a];return this;}
 setFromAxisAngle(v,a){this.a=[v.x*Math.sin(a/2),v.y*Math.sin(a/2),v.z*Math.sin(a/2),Math.cos(a/2)];return this;}
 multiply(q){const [x,y,z,w]=this.a,[X,Y,Z,W]=q.a;this.a=[w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z];return this;}
 normalize(){const n=Math.hypot(...this.a);this.a=this.a.map(v=>v/n);return this;}
 toArray(){return this.a;}
}
const T={Vector3,Quaternion};
const ref={positiveAxisBoneLocal:{x:1,y:0,z:0},signedRestPlaneOffsetDegrees:10,restLocalQuaternion:[0,0,0,1]};
const session=()=>({status:'ready',calibration:{axes:{left_elbow:ref,right_elbow:{...ref,positiveAxisBoneLocal:{x:0,y:1,z:0}}}}});
const bend=degrees=>({degrees,provenance:'calibrated_signed_anatomical_bend'});
test('uses calibrated independent axes and rest offset',()=>{
 const r=buildHingeRequest(T,session(),{left:bend(100),right:bend(100)});
 assert.ok(Math.abs(r.left_elbow[0]-Math.SQRT1_2)<1e-10);
 assert.ok(Math.abs(r.right_elbow[1]-Math.SQRT1_2)<1e-10);
 assert.equal(r.left_elbow[2],0);
});
test('missing evidence omitted and rest preserved',()=>{
 assert.deepEqual(buildHingeRequest(T,session(),{left:null,right:bend(10)}),{right_elbow:[0,0,0,1]});
});
test('reject uncalibrated image angle and invalid axis',()=>{
 assert.throws(()=>buildHingeRequest(T,session(),{left:{degrees:90},right:null}),/invalid_calibrated_bend/);
 const s=session();s.calibration.axes.left_elbow={...ref,positiveAxisBoneLocal:{x:2,y:0,z:0}};
 assert.throws(()=>buildHingeRequest(T,s,{left:bend(90),right:null}),/invalid_hinge_axis/);
});
