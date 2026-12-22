'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Compat=require('../public/motion/personal-avatar-compatibility');
const {resolveArmBindings}=require('../motion-lab/movement-intelligence/universal-arm-binding');
const {buildArmClip}=require('../motion-lab/movement-intelligence/universal-arm-clip');
test('shipped avatar clips bind and animate only intended arm',async()=>{
 const T=await import('three'),{GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js');
 for(const rel of ['exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb','public/motion/assets/phase-e/canonical-avatar.glb']){
 const loader=new GLTFLoader().register(()=>({name:'node-test-textures',loadTexture:()=>Promise.resolve(null)}));
 const data=fs.readFileSync(path.join(__dirname,'..',rel));
 const avatar=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene;
 const body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true});
 const bindings=resolveArmBindings(avatar,body);
 const left=bindings.left.upper.quaternion.clone(),right=bindings.right.upper.quaternion.clone();
 const target=left.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),.2));
 const frames=[0,2500,4900].map((elapsedMs,i)=>({elapsedMs,rotations:['left','right'].flatMap(side=>['upper','elbow'].map(key=>({side,key,quaternion:side==='left'&&key==='upper'&&i?target.toArray():bindings[side][key].quaternion.toArray()})))}));
 const {clip}=buildArmClip(T,bindings,{mode:'experimental_arm_pose_sequence',durationMs:5000,frames});
 const {fromClip,toClip}=require('../motion-lab/movement-intelligence/motion-asset');
 const map={LeftArm:bindings.left.upper.uuid,LeftForeArm:bindings.left.elbow.uuid,RightArm:bindings.right.upper.uuid,RightForeArm:bindings.right.elbow.uuid};
 const calibrationId=rel.includes('avaturn')?'test-avaturn':'test-canonical';
 const asset=JSON.parse(JSON.stringify(fromClip(clip,map,{recordingId:'mvr-fixture',rigCalibrationId:calibrationId,scope:'frontal-arms'})));
 const restored=toClip(T,asset,map,calibrationId);
 const mixer=new T.AnimationMixer(avatar);mixer.clipAction(restored).play();mixer.setTime(2.5);
 assert.ok(bindings.left.upper.quaternion.angleTo(target)<.001,rel);
 assert.ok(bindings.right.upper.quaternion.angleTo(right)<.001,rel);
 assert.equal(clip.duration,5);mixer.stopAllAction();
 }
});
