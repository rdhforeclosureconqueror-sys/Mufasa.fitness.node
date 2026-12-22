'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Compat=require('../public/motion/personal-avatar-compatibility');
const {resolveArmBindings}=require('../motion-lab/movement-intelligence/universal-arm-binding');
const {frontLimbCandidate}=require('../motion-lab/movement-intelligence/universal-front-limb-candidate');
test('coordinated projected arm candidates align both segments and restore pose',async()=>{
 const T=await import('three'),{GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js');
 for(const rel of ['exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb','public/motion/assets/phase-e/canonical-avatar.glb']){
 const loader=new GLTFLoader().register(()=>({name:'node-test-textures',loadTexture:()=>Promise.resolve(null)}));
 const data=fs.readFileSync(path.join(__dirname,'..',rel));
 const avatar=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene;
 const bindings=resolveArmBindings(avatar,Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true}));
 const plane={provenance:'explicit_frontal_plane_prior',imageRight:[1,0,0],imageUp:[0,1,0]};
 for(const side of ['left','right']){
 const b=bindings[side],u=b.upper.quaternion.clone(),e=b.elbow.quaternion.clone();
 const upper={x:0,y:-1},forearm={x:side==='left'?-1:1,y:0};
 const q=frontLimbCandidate(T,avatar,b,upper,forearm,plane);
 assert.ok(b.upper.quaternion.angleTo(u)<.001);assert.ok(b.elbow.quaternion.angleTo(e)<.001);
 b.upper.quaternion.fromArray(q.upper);b.elbow.quaternion.fromArray(q.elbow);avatar.updateWorldMatrix(true,true);
 const direction=(a,c)=>c.getWorldPosition(new T.Vector3()).sub(a.getWorldPosition(new T.Vector3())).normalize();
 assert.ok(direction(b.upper,b.elbow).angleTo(new T.Vector3(0,-1,0))<.001,rel);
 assert.ok(direction(b.elbow,b.hand).angleTo(new T.Vector3(forearm.x,0,0))<.001,rel);
 b.upper.quaternion.copy(u);b.elbow.quaternion.copy(e);avatar.updateWorldMatrix(true,true);
 assert.equal(frontLimbCandidate(T,avatar,b,upper,null,plane).elbow,null);
 assert.deepEqual(frontLimbCandidate(T,avatar,b,null,forearm,plane),{upper:null,elbow:null});
 }
 }
});
