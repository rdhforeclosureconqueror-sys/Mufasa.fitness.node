"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const Core=require("../public/motion/avatar-motion-intelligence-core");

// Artificial values test the contract, not the ROM of a human or shipped rig.
function fixture(){
 const joints={},measurements={};
 for(const [id,definition] of Object.entries(Core.HUMANOID_ANATOMY)){
  if(id==="pelvis")continue;
  joints[id]={bones:["fixture:"+id],frame:{x:{x:1,y:0,z:0},y:{x:0,y:1,z:0},z:{x:0,y:0,z:1}},
   limits:Object.fromEntries(definition.channels.map(channel=>[channel,{minDegrees:-15,maxDegrees:45,source:"synthetic test only"}]))};
  measurements[id]=Object.fromEntries(definition.channels.map(channel=>[channel,0]));
 }
 return {profile:{schemaVersion:1,rigProfileId:"synthetic",calibrationId:"fixture-1",calibrationStatus:"engineering_calibrated",joints},measurements};
}
test("anatomy contract contains bilateral chains, distributed spine and free world root",()=>{
 const a=Core.HUMANOID_ANATOMY;
 assert.equal(Object.keys(a).length,20);
 assert.equal(a.pelvis.kind,"root");assert.equal(a.pelvis.parent,null);
 for(const side of ["left","right"]){
  assert.equal(a[side+"_hip"].parent,"pelvis");
  assert.equal(a[side+"_knee"].parent,side+"_hip");
  assert.equal(a[side+"_ankle"].parent,side+"_knee");
  assert.equal(a[side+"_elbow"].kind,"hinge_dominant");
  assert.equal(a[side+"_forearm"].parent,side+"_elbow");
  assert.equal(a[side+"_wrist"].parent,side+"_forearm");
 }
 assert.ok(Object.isFrozen(a));assert.ok(Object.isFrozen(a.left_knee.channels));
});
test("explicit synthetic calibrated profile and complete semantic measurements validate without mutating inputs",()=>{
 const {profile,measurements}=fixture(),before=JSON.stringify({profile,measurements});
 assert.equal(Core.validateAnatomicalProfile(profile).status,"PASS");
 const out=Core.validateAnatomicalMeasurements(profile,measurements);
 assert.equal(out.status,"PASS");assert.equal(out.animationEligible,false);assert.equal(out.clinicalValidation,false);
 assert.equal(JSON.stringify({profile,measurements}),before);
});
test("reject absent or incomplete calibration, incorrect handedness, nonunit axes and undocumented limits",()=>{
 const cases=[
  [p=>delete p.joints.left_knee,"ANATOMICAL_JOINT_UNCALIBRATED"],
  [p=>p.calibrationStatus="unverified","ANATOMICAL_PROFILE_REQUIRED"],
  [p=>p.joints.left_knee.frame.z.z=-1,"ANATOMICAL_FRAME_INVALID"],
  [p=>p.joints.left_knee.frame.x.x=2,"ANATOMICAL_FRAME_INVALID"],
  [p=>p.joints.left_knee.frame.y.x=1,"ANATOMICAL_FRAME_INVALID"],
  [p=>p.joints.left_knee.frame.z=null,"ANATOMICAL_FRAME_INVALID"],
  [p=>delete p.joints.left_knee.limits.flexion.source,"ANATOMICAL_LIMIT_INVALID"],
  [p=>p.joints.left_knee.limits.flexion.minDegrees=100,"ANATOMICAL_LIMIT_INVALID"],
  [p=>p.joints.left_knee.limits.flexion.maxDegrees="45","ANATOMICAL_LIMIT_INVALID"],
  [p=>p.joints.left_knee.limits.roll={minDegrees:0,maxDegrees:1,source:"fixture"},"ANATOMICAL_CHANNEL_UNKNOWN"],
  [p=>p.joints.pelvis=p.joints.left_hip,"ANATOMICAL_JOINT_UNKNOWN"]
 ];
 for(const [mutate,type] of cases){
  const {profile}=fixture();mutate(profile);const out=Core.validateAnatomicalProfile(profile);
  assert.equal(out.status,"FAILED");assert.ok(out.failures.some(f=>f.type===type),JSON.stringify(out));
 }
 assert.equal(Core.validateAnatomicalProfile(null).status,"FAILED");
});
test("enforce independent knee, elbow, hip, spine and wrist channels in the same contract",()=>{
 for(const [id,channel,value] of [["left_knee","flexion",-16],["right_elbow","off_plane_deviation",46],["left_hip","axial_rotation",100],["thoracic_spine","axial_rotation",46],["right_wrist","deviation",46]]){
  const {profile,measurements}=fixture();measurements[id][channel]=value;
  const out=Core.validateAnatomicalMeasurements(profile,measurements);
  assert.equal(out.status,"FAILED");
  assert.deepEqual(out.firstFailure,{type:"ANATOMICAL_LIMIT_EXCEEDED",id,channel,valueDegrees:value,minDegrees:-15,maxDegrees:45});
 }
});
test("reject missing, nonfinite and raw rotation channels instead of inventing evidence",()=>{
 for(const mutate of [m=>delete m.left_knee,m=>delete m.left_knee.flexion,m=>m.left_knee.flexion=NaN,m=>m.left_knee.flexion="0",m=>m.left_knee.x=0,m=>m.pelvis={yaw:0}]){
  const {profile,measurements}=fixture();mutate(measurements);assert.equal(Core.validateAnatomicalMeasurements(profile,measurements).status,"FAILED");
 }
});
