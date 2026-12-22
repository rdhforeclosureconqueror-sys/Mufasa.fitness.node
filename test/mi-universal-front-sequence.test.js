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
