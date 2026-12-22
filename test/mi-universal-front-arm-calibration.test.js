'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Compat=require('../public/motion/personal-avatar-compatibility');
const {resolveArmBindings}=require('../motion-lab/movement-intelligence/universal-arm-binding');
const {frontUpperCandidate}=require('../motion-lab/movement-intelligence/universal-front-arm-calibration');
test('frontal directions transfer through actual parent transforms',async()=>{
 const T=await import('three'),{GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js');
 for(const rel of ['exercise-generation/source-assets/avaturn/avaturn-push-up-source.glb','public/motion/assets/phase-e/canonical-avatar.glb']){
 const loader=new GLTFLoader().register(()=>({name:'node-test-textures',loadTexture:()=>Promise.resolve(null)}));
 const data=fs.readFileSync(path.join(__dirname,'..',rel));
 const avatar=(await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene;
 const body=Compat.calibrateBodyFrame(T,avatar,{restPoseValid:true}),bindings=resolveArmBindings(avatar,body);
 const plane={provenance:'explicit_frontal_plane_prior',imageRight:[1,0,0],imageUp:[0,1,0]};
 for(const side of ['left','right']){
 const b=bindings[side],rest=b.upper.quaternion.clone();
 for(const direction of [{x:0,y:-1},{x:side==='left'?1:-1,y:0}]){
 avatar.updateWorldMatrix(true,true);
 const q=frontUpperCandidate(T,b,direction,plane);
 assert.ok(b.upper.quaternion.angleTo(rest)<.001);
 b.upper.quaternion.fromArray(q);avatar.updateWorldMatrix(true,true);
 const actual=b.elbow.getWorldPosition(new T.Vector3()).sub(b.upper.getWorldPosition(new T.Vector3())).normalize();
 assert.ok(actual.angleTo(new T.Vector3(direction.x,direction.y,0))<.001,rel+' '+side);
 b.upper.quaternion.copy(rest);avatar.updateWorldMatrix(true,true);
 }
 assert.equal(frontUpperCandidate(T,b,null,plane),null);
 assert.throws(()=>frontUpperCandidate(T,b,{x:1,y:0},{}),/front_plane_required/);
 }
 }
});
