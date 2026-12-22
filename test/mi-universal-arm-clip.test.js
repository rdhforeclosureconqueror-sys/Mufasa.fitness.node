'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {buildArmClip}=require('../motion-lab/movement-intelligence/universal-arm-clip');
class Track{constructor(name,times,values){Object.assign(this,{name,times,values});}}
class Clip{constructor(name,duration,tracks){Object.assign(this,{name,duration,tracks});}}
const T={QuaternionKeyframeTrack:Track,AnimationClip:Clip};
function fixture(){
 const bindings={left:{upper:{uuid:'lu'},elbow:{uuid:'le'}},right:{upper:{uuid:'ru'},elbow:{uuid:'re'}}};
 const sequence={mode:'experimental_arm_pose_sequence',durationMs:5000,frames:[0,100,4900].map((elapsedMs,i)=>({elapsedMs,interruptedBefore:i===2,rotations:['left','right'].flatMap(side=>['upper','elbow'].map(key=>({side,key,quaternion:[0,0,0,i===1?-1:1]})))}))};
 return {bindings,sequence};
}
test('four bound tracks preserve duration and gap hold',()=>{
 const f=fixture(),r=buildArmClip(T,f.bindings,f.sequence);
 assert.equal(r.clip.duration,5);assert.equal(r.clip.tracks.length,4);
 assert.equal(r.clip.tracks[0].name,'lu.quaternion');
 assert.deepEqual(r.clip.tracks[0].times,[0,.1,4.899,4.9,5]);
 assert.equal(r.clip.tracks[0].values[7],1);assert.equal(r.animationEligible,false);
});
test('reject duplicate binding and malformed rotation',()=>{
 const f=fixture();f.bindings.right.upper.uuid='lu';
 assert.throws(()=>buildArmClip(T,f.bindings,f.sequence),/invalid_arm_clip_binding/);
 const g=fixture();g.sequence.frames[0].rotations[0].quaternion=[0,0,0,2];
 assert.throws(()=>buildArmClip(T,g.bindings,g.sequence),/invalid_arm_clip_rotation/);
});
