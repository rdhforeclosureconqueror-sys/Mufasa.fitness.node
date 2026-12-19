"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const compiler=require("../public/motion/motion-spec-clip");
const analysis=require("../public/motion/movement-analysis-report");
const {capture}=require("./fixtures/mi-side-capture");

async function loadCoach(){
 const THREE=await import("three");
 const {GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
 const loader=new GLTFLoader().register(()=>({name:"node-test-textures",loadTexture:()=>Promise.resolve(null)}));
 const bytes=fs.readFileSync(path.join(__dirname,"../exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb"));
 const asset=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
 return {THREE,avatar:asset.scene};
}
function makePlan(side,includeKnee=false){
 const angles=[153,152,144,110,87,94,120,152,157,142,110,68,70,90,110,130,140];
 const take=structuredClone(capture({sides:[side],width:800,edit(packet,i){
  const a=angles[i]*Math.PI/360,y=.8-.3*Math.sin(a);
  const geometry={shoulder:[.7,y],elbow:[.7+.15*Math.cos(a),(.8+y)/2],wrist:[.7,.8],hip:[.4,y],ankle:[.1,y]};
  for(const p of packet.keypoints){const pair=geometry[p.name.replace(side+"_","")];p.x=pair[0]*800;p.y=pair[1]*800;}
  if(includeKnee)packet.keypoints.push({name:side+"_knee",x:.25*800,y:(y+.01)*800,score:.99});
 }}));
 take.source="PocketPT MoveNet / prerecorded-video";take.meta.source="movenet_prerecorded_video";
 take.contract.camera={facingMode:"unknown",previewMirrored:false,flipHorizontal:true};
 take.contract.media={timebase:"decoded_media_ms",startMs:2000,endMs:7000,durationMs:9000};
 take.frames.forEach(f=>f.sourceTimestamp=2000+f.t);
 delete take.startedAt;delete take.endedAt;
 return analysis.planarTargetReport(JSON.stringify(take),{side,referenceTimestamps:{topMs:0,bottomMs:1200}});
}
function snapshot(avatar){
 const out=[];avatar.traverse(n=>{if(n.isBone)out.push([n.name,n.position.toArray(),n.quaternion.toArray(),n.scale.toArray()]);});return out;
}
test("actual shipped Avaturn rig binds observed-side direction tracks and preserves rest transforms",async()=>{
 const {THREE,avatar}=await loadCoach();
 for(const side of ["left","right"]){
  const plan=makePlan(side),rest=snapshot(avatar),text=JSON.stringify(plan);
  const result=compiler.compileObservedPlan(THREE,plan,avatar);
  assert.equal(result.status,"ready",result.code);
  assert.equal(JSON.stringify(plan),text);
  assert.deepEqual(snapshot(avatar),rest);
  const d=result.diagnostics;
  assert.equal(d.selectedSide,side);assert.equal(d.frameCount,plan.frameCount);
  assert.equal(d.observedLegBound,false);assert.equal(d.previewEligible,false);
  assert.equal(d.groundContactVerified,false);assert.equal(d.animationEligible,false);
  assert.equal(d.trackCount,4);assert.ok(d.maxDirectionResidualDegrees<=.1);
  assert.ok(d.maxSegmentLengthRelativeError<=.001);
  assert.ok(Math.abs(result.clip.duration-plan.durationMs/1000)<1e-6);
  for(const track of result.clip.tracks){
   assert.equal(track.times.length,plan.frameCount);
   Array.from(track.times).forEach((time,i)=>assert.ok(Math.abs(time-plan.frames[i].elapsedMs/1000)<1e-6));
   assert.ok(Array.from(track.values).every(Number.isFinite));
   const parsed=THREE.PropertyBinding.parseTrackName(track.name);
   assert.ok(THREE.PropertyBinding.findNode(avatar,parsed.nodeName));
   if(parsed.propertyName==="quaternion")for(let i=0;i<track.values.length;i+=4)assert.ok(Math.abs(Math.hypot(...track.values.slice(i,i+4))-1)<1e-6);
  }
  const repeat=compiler.compileObservedPlan(THREE,plan,avatar);
  assert.deepEqual(repeat.clip.tracks.map(t=>Array.from(t.values)),result.clip.tracks.map(t=>Array.from(t.values)));
  assert.deepEqual(snapshot(avatar),rest);
 }
});
test("observed binding rejects invalid clocks, inferred depth claims and missing native bones",async()=>{
 const {THREE,avatar}=await loadCoach(),plan=makePlan("left"),rest=snapshot(avatar);
 for(const mutate of [
  p=>p.frames[1]=null,
  p=>p.frames[1].elapsedMs=0,
  p=>p.frames[1].segments.upperArm.direction.z=.5,
  p=>p.frames[1].segments.forearm.direction.x=NaN,
  p=>p.frames[1].rootTarget.x=100,
  p=>p.animationEligible=true,
  p=>p.coordinateSystem.z="measured_depth"
 ]){
  const invalid=structuredClone(plan);mutate(invalid);assert.equal(compiler.compileObservedPlan(THREE,invalid,avatar).status,"failed");
  assert.deepEqual(snapshot(avatar),rest);
 }
 const duplicate=new THREE.Bone();duplicate.name="LeftArm";avatar.add(duplicate);
 assert.equal(compiler.compileObservedPlan(THREE,plan,avatar).code,"observed_native_rig_missing_or_ambiguous");
 avatar.remove(duplicate);
 const fore=avatar.getObjectByName("LeftForeArm");fore.name="unsupported";
 assert.equal(compiler.compileObservedPlan(THREE,plan,avatar).code,"observed_native_rig_missing_or_ambiguous");
});

test("optional measured knee enables native leg binding without claiming contacts or hidden-side motion",async()=>{
 const {THREE,avatar}=await loadCoach(),plan=makePlan("left",true),rest=snapshot(avatar);
 assert.ok(plan.frames.every(f=>f.segments.thigh&&f.segments.lowerLeg));
 const result=compiler.compileObservedPlan(THREE,plan,avatar);
 assert.equal(result.status,"ready",result.code);
 assert.equal(result.diagnostics.observedLegBound,true);
 assert.equal(result.diagnostics.trackCount,6);
 assert.ok(result.diagnostics.drivenBones.includes("LeftLeg"));
 assert.equal(result.diagnostics.groundContactVerified,false);
 assert.deepEqual(snapshot(avatar),rest);
});

test("support-joint solve on shipped avatar preserves bilateral anchors and rest transforms for feasible stationary fixture",async()=>{
 const {THREE,avatar}=await loadCoach(),plan=makePlan("left",true),rest=snapshot(avatar);
 // Stationary engineering fixture isolates contact preservation. This does not
 // represent a genuine repetition or prove the user's movement can be solved.
 const first=structuredClone(plan.frames[0]);
 plan.frames=plan.frames.map(f=>({...structuredClone(first),elapsedMs:f.elapsedMs,timestampMs:f.timestampMs}));
 const result=compiler.compileObservedSupportedPlan(THREE,plan,avatar);
 assert.equal(result.status,"ready",JSON.stringify(result));
 const d=result.diagnostics;
 assert.equal(d.supportJointConstraintsPassed,true);assert.equal(d.contactSolverApplied,true);
 assert.equal(d.groundContactVerified,false);assert.equal(d.previewEligible,false);
 assert.equal(d.oppositeSide,"inferred_parallel_planar_directions");assert.equal(d.trackCount,10);
 assert.ok(d.maxInterpolatedSupportResidualWorldUnits<=d.allowedSupportResidualWorldUnits);
 assert.ok(d.maxSegmentLengthRelativeError<=.001);assert.ok(d.interpolationSamples>plan.frameCount);
 assert.equal(result.clip.duration,plan.durationMs/1000);
 assert.deepEqual(snapshot(avatar),rest);
 const repeat=compiler.compileObservedSupportedPlan(THREE,plan,avatar);
 assert.equal(repeat.status,"ready");assert.deepEqual(repeat.clip.tracks.map(t=>Array.from(t.values)),result.clip.tracks.map(t=>Array.from(t.values)));
 assert.deepEqual(snapshot(avatar),rest);
});
test("support-joint solve fails closed for unreachable root translation, missing ankle and ambiguous rig",async()=>{
 const {THREE,avatar}=await loadCoach(),plan=makePlan("left",true),rest=snapshot(avatar);
 plan.frames[1].rootTarget.x=5;
 const fail=compiler.compileObservedSupportedPlan(THREE,plan,avatar);
 assert.equal(fail.status,"failed");assert.equal(fail.diagnostics.frameIndex,1);assert.equal(fail.clip,undefined);
 assert.deepEqual(snapshot(avatar),rest);
 const noKnee=makePlan("left");delete noKnee.frames[1].joints.ankle;
 assert.equal(compiler.compileObservedSupportedPlan(THREE,noKnee,avatar).code,"observed_support_ankle_direction_missing");
 assert.deepEqual(snapshot(avatar),rest);
 const duplicate=new THREE.Bone();duplicate.name="RightFoot";avatar.add(duplicate);
 assert.equal(compiler.compileObservedSupportedPlan(THREE,makePlan("left"),avatar).code,"observed_support_rig_missing_or_ambiguous");
 avatar.remove(duplicate);
 assert.deepEqual(snapshot(avatar),rest);
});
