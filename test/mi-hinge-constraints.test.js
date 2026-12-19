"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const Core=require("../public/motion/avatar-motion-intelligence-core");
const Compat=require("../public/motion/personal-avatar-compatibility");
const ref={provenance:"qualified_rest_geometry_plus_explicit_anatomical_convention",restLocalQuaternion:[0,0,0,1],positiveAxisBoneLocal:{x:1,y:0,z:0},signedRestPlaneOffsetDegrees:3};
const policy={coordinateSpace:"rest_relative_hinge_degrees",source:"synthetic engineering fixture only",mode:"reject",minDegrees:0,maxDegrees:90,maxOffAxisSwingDegrees:5};
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,a+" vs "+b);
const q=(d,axis=[1,0,0])=>[...axis.map(v=>v*Math.sin(d*Math.PI/360)),Math.cos(d*Math.PI/360)];
test("signed rest-relative hinge angles are distinguished from rest plane estimates and invariant to quaternion sign",()=>{
 for(const d of [-30,0,45,90,140]){
  const a=Core.measureHingeRotation(ref,q(d)),b=Core.measureHingeRotation(ref,q(d).map(v=>-v));
  assert.equal(a.status,"MEASURED");near(a.restRelativeFlexionDegrees,d);near(a.signedPlaneFlexionEstimateDegrees,d+3);near(a.offAxisSwingDegrees,0);near(b.restRelativeFlexionDegrees,d);
 }
});
test("swing and hinge twist decompose a combined rotation in calibrated local coordinates",async()=>{
 const T=await import("three"),rest=new T.Quaternion().setFromEuler(new T.Euler(.3,.8,-.6));
 const axis=new T.Vector3(.3,.4,.5).normalize(),perp=axis.clone().cross(new T.Vector3(0,1,0)).normalize();
 const swing=new T.Quaternion().setFromAxisAngle(perp,.2),twist=new T.Quaternion().setFromAxisAngle(axis,.6);
 const current=rest.clone().multiply(swing).multiply(twist);
 const reference={...ref,restLocalQuaternion:rest.toArray(),positiveAxisBoneLocal:axis.toArray().reduce((o,v,i)=>({...o,[["x","y","z"][i]]:v}),{})};
 const m=Core.measureHingeRotation(reference,current.toArray());
 assert.equal(m.status,"MEASURED");near(m.restRelativeFlexionDegrees,.6*180/Math.PI);near(m.offAxisSwingDegrees,.2*180/Math.PI);
 const recomposed=new T.Quaternion().fromArray(m.swingQuaternion).multiply(new T.Quaternion().fromArray(m.hingeTwistQuaternion));
 near(recomposed.angleTo(rest.clone().invert().multiply(current)),0);
});
test("reject or preserve requested rotation according to explicit policy",()=>{
 for(const d of [0,45,90]){const out=Core.enforceHingeRotation(ref,q(d),policy);assert.equal(out.status,"PASS");near(out.correctionDegrees,0);assert.equal(out.animationEligible,false);}
 for(const d of [-1,91]){const out=Core.enforceHingeRotation(ref,q(d),policy);assert.equal(out.status,"REJECTED");assert.equal(out.code,"HINGE_FLEXION_OUT_OF_RANGE");assert.equal(out.quaternion,undefined);}
 const off=Core.enforceHingeRotation(ref,q(10,[0,1,0]),policy);assert.equal(off.code,"HINGE_OFF_AXIS_SWING_EXCEEDED");
});
test("projection is bounded, validates the result and never mutates inputs",()=>{
 const initial=q(-12),before=JSON.stringify({ref,initial,policy}),p={...policy,mode:"project",maxCorrectionDegrees:15};
 const out=Core.enforceHingeRotation(ref,initial,p);assert.equal(out.status,"CORRECTED");near(out.correctedMeasurement.restRelativeFlexionDegrees,0);near(out.correctionDegrees,12);
 assert.equal(Core.enforceHingeRotation(ref,initial,{...p,maxCorrectionDegrees:10}).code,"HINGE_CORRECTION_BUDGET_EXCEEDED");
 const swing=Core.enforceHingeRotation(ref,q(10,[0,1,0]),p);assert.equal(swing.status,"CORRECTED");near(swing.correctedMeasurement.offAxisSwingDegrees,0);
 assert.equal(Core.enforceHingeRotation(ref,out.quaternion,policy).status,"PASS");assert.equal(JSON.stringify({ref,initial,policy}),before);
});
test("fail closed on invalid reference, nonunit rotation, ambiguous wrap, singular decomposition and unqualified policy",()=>{
 for(const bad of [[0,0,0,0],[0,0,0,2],[0,0,NaN,1],["0",0,0,1]])assert.equal(Core.measureHingeRotation(ref,bad).status,"REJECTED");
 assert.equal(Core.measureHingeRotation({...ref,positiveAxisBoneLocal:{x:0,y:0,z:0}},q(0)).status,"REJECTED");
 assert.equal(Core.measureHingeRotation(ref,q(180,[0,1,0])).code,"HINGE_DECOMPOSITION_SINGULAR");
 assert.equal(Core.measureHingeRotation(ref,q(180)).code,"HINGE_ROTATION_WRAP_AMBIGUOUS");
 for(const bad of [null,{...policy,source:""},{...policy,minDegrees:100},{...policy,coordinateSpace:"absolute"},{...policy,mode:"project"},{...policy,maxOffAxisSwingDegrees:-1}])assert.equal(Core.enforceHingeRotation(ref,q(20),bad).code,"HINGE_POLICY_INVALID");
});
test("shipped Avaturn and Mixamo calibrated hinge axes support independent measurement and bounded projection",async()=>{
 const T=await import("three"),{GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 for(const rel of ["exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb","public/motion/assets/phase-e/canonical-avatar.glb"]){
  const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)})),data=fs.readFileSync(path.join(__dirname,"..",rel));
  const avatar=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene;
  const calibration=Compat.calibrateSignedHingeAxes(T,avatar,{restPoseValid:true});
  assert.equal(calibration.status,"ready",JSON.stringify(calibration));
  for(const [id,r] of Object.entries(calibration.axes)){
   const n=avatar.getObjectByName(r.nativeName),before=n.quaternion.toArray(),axis=new T.Vector3(r.positiveAxisBoneLocal.x,r.positiveAxisBoneLocal.y,r.positiveAxisBoneLocal.z);
   const rotation=d=>n.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(axis,d*Math.PI/180)).toArray();
   assert.equal(Core.enforceHingeRotation(r,rotation(40),policy).status,"PASS");
   const out=Core.enforceHingeRotation(r,rotation(-8),{...policy,mode:"project",maxCorrectionDegrees:10});
   assert.equal(out.status,"CORRECTED",id+" "+JSON.stringify(out));near(out.correctedMeasurement.restRelativeFlexionDegrees,0);
   assert.deepEqual(n.quaternion.toArray(),before);
  }
  console.log("HINGE_CONSTRAINT_FIXTURE",rel,"4/4 engineering reference constraints exercised");
 }
});
