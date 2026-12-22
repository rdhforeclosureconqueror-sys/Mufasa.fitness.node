'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Compat=require('../public/motion/personal-avatar-compatibility');
const {resolveArmBindings}=require('../motion-lab/movement-intelligence/universal-arm-binding');
const {compileFrontSequence}=require('../motion-lab/movement-intelligence/universal-front-sequence');
const {buildArmClip}=require('../motion-lab/movement-intelligence/universal-arm-clip');
const point=(x,y)=>({x,y,confidence:.95,detectorConfidence:.95,trackingConfidence:.95,authoritative:true,provenance:'OBSERVED_MODEL'});
function recording(){
 const frames=Array.from({length:50},(_,i)=>{
 const a=Math.PI/2*Math.sin(Math.PI*i/49),joints={};
 for(const [side,x] of [['left',.4],['right',.6]]){
 joints[side+'_shoulder']=point(x,.3);
 joints[side+'_elbow']=point(x+(side==='left'?-.1*Math.sin(a):0),.3+.1333333333*(side==='left'?Math.cos(a):1));
 }
 return {t:i*100,sourceTimestamp:i*100,imageGeometry:{width:640,height:480,coordinateSpace:'mirrored-image-normalized'},joints};
 });
 return {schemaVersion:1,recordingId:'mvr-front-test',meta:{requestedDurationMs:5000},contract:{width:640,height:480,media:{timebase:'decoded_media_ms',startMs:0,endMs:5000,durationMs:5000}},frames};
}
test('landmark sequence drives real avatar upper arms through source clock',async()=>{
 const T=await import('three'),{GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js');
 for(const rel of ['exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb','public/motion/assets/phase-e/canonical-avatar.glb']){
 const loader=new GLTFLoader().register(()=>({name:'node-test-textures',loadTexture:()=>Promise.resolve(null)}));
 const data=fs.readFileSync(path.join(__dirname,'..',rel));
 const avatar=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene;
 const bindings=resolveArmBindings(avatar,Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true}));
 const initial=bindings.left.upper.quaternion.clone();
 const plane={provenance:'explicit_frontal_plane_prior',imageRight:[1,0,0],imageUp:[0,1,0]};
 const seq=compileFrontSequence(T,avatar,bindings,recording(),plane,()=>true);
 assert.equal(seq.frames.length,50);assert.ok(initial.angleTo(bindings.left.upper.quaternion)<.001);
 const {clip}=buildArmClip(T,bindings,seq),mixer=new T.AnimationMixer(avatar);
 mixer.clipAction(clip).play();
 const direction=side=>bindings[side].elbow.getWorldPosition(new T.Vector3()).sub(bindings[side].upper.getWorldPosition(new T.Vector3())).normalize();
 for(const t of [0,2.4,4.9]){
 mixer.setTime(t);avatar.updateWorldMatrix(true,true);
 const a=Math.PI/2*Math.sin(Math.PI*Math.round(t*10)/49);
 assert.ok(direction('left').angleTo(new T.Vector3(-Math.sin(a),-Math.cos(a),0))<.002,rel);
 assert.ok(direction('right').angleTo(new T.Vector3(0,-1,0))<.002,rel);
 }
 assert.equal(clip.duration,5);assert.equal(seq.animationEligible,false);mixer.stopAllAction();
 }
});

// Minimal planar engineering fixture with known local hinge axes. This tests
// qualification/hold semantics, not a human or rig's real anatomical ROM.
test('qualified elbow sequence applies accepted candidates, holds rejected/missing candidates and restores rig',async()=>{
 const T=await import('three'),avatar=new T.Group(),bindings={},axes={};
 for(const [side,x] of [['left',-1],['right',1]]){
  const upper=new T.Bone(),elbow=new T.Bone(),hand=new T.Bone();
  upper.name=side+'_upper';elbow.name=side+'_elbow';hand.name=side+'_hand';
  upper.position.x=x;elbow.position.y=-1;hand.position.y=-1;
  avatar.add(upper);upper.add(elbow);elbow.add(hand);
  bindings[side]={upper,elbow,hand,upperRest:upper.quaternion.clone(),elbowRest:elbow.quaternion.clone()};
  axes[side+'_elbow']={nativeName:elbow.name,provenance:'qualified_rest_geometry_plus_explicit_anatomical_convention',
   restLocalQuaternion:[0,0,0,1],positiveAxisBoneLocal:{x:0,y:0,z:1},signedRestPlaneOffsetDegrees:0};
 }
 const hingeSession={status:'ready',calibration:{axes}};
 const policy={coordinateSpace:'rest_relative_hinge_degrees',source:'planar synthetic engineering fixture only',mode:'reject',minDegrees:0,maxDegrees:60,maxOffAxisSwingDegrees:.01};
 const elbowPolicies={left_elbow:policy,right_elbow:policy};
 const plane={provenance:'explicit_frontal_plane_prior',imageRight:[1,0,0],imageUp:[0,1,0]};
 const source=recording();
 for(const [i,f] of source.frames.entries()){
  for(const [side,x] of [['left',.3],['right',.6]]){
   f.joints[side+'_shoulder']=point(x,.2);
   f.joints[side+'_elbow']=point(x,.4);
   const angle=(i===0?30:i===1?90:i===2?0:45)*Math.PI/180;
   if(i!==2||side==='right')f.joints[side+'_wrist']=point(x+.15*Math.sin(angle),.4+.2*Math.cos(angle));
  }
 }
 const seq=compileFrontSequence(T,avatar,bindings,source,plane,()=>true,{hingeSession,elbowPolicies});
 assert.deepEqual(seq.elbowDiagnostics.left,{accepted:48,rejected:1,unobserved:1,rejectionCodes:{HINGE_FLEXION_OUT_OF_RANGE:1}});
 assert.deepEqual(seq.frames.slice(0,3).map(f=>f.elbowStatus.left.status),['accepted','rejected','unobserved']);
 const rotations=seq.frames.map(f=>f.rotations.find(r=>r.side==='left'&&r.key==='elbow').quaternion);
 assert.ok(new T.Quaternion().fromArray(rotations[0]).angleTo(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/6))<.001);
 assert.deepEqual(rotations[1],rotations[0]);assert.deepEqual(rotations[2],rotations[0]);
 assert.notDeepEqual(rotations[3],rotations[0]);
 assert.equal(seq.frames[1].drivenBones,2);assert.equal(seq.frames[2].drivenBones,3);
 assert.ok(bindings.left.elbow.quaternion.angleTo(bindings.left.elbowRest)<.001);
 assert.equal(seq.durationMs,5000);assert.equal(seq.animationEligible,false);assert.equal(seq.officialScoring,false);
 const {clip}=buildArmClip(T,bindings,seq);
 assert.equal(clip.duration,5);
 assert.throws(()=>compileFrontSequence(T,avatar,bindings,source,plane,()=>true,{hingeSession,elbowPolicies:{...elbowPolicies,left_elbow:{...policy,mode:'project'}}}),/explicit_reject_policy_required/);
 assert.throws(()=>compileFrontSequence(T,avatar,bindings,source,plane,()=>true,{hingeSession:{...hingeSession,calibration:{axes:{...axes,left_elbow:{...axes.left_elbow,nativeName:'other'}}}},elbowPolicies}),/universal_hinge_binding_mismatch/);
 assert.throws(()=>compileFrontSequence(T,avatar,bindings,source,plane,({frame})=>frame.elapsedMs===0,{hingeSession,elbowPolicies}),/universal_pose_rejected/);
 assert.ok(bindings.left.elbow.quaternion.angleTo(bindings.left.elbowRest)<.001);
});
