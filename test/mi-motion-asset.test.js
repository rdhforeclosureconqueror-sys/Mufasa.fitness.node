'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fromClip,toClip,validateMotionAsset}=require('../motion-lab/movement-intelligence/motion-asset');
class Track{constructor(name,times,values){this.name=name;this.times=Float32Array.from(times);this.values=Float32Array.from(values);}getInterpolation(){return 2301;}}
class Clip{constructor(name,duration,tracks){Object.assign(this,{name,duration,tracks});}}
const T={QuaternionKeyframeTrack:Track,VectorKeyframeTrack:Track,AnimationClip:Clip};
const source={LeftArm:'old-id',Hips:'old-hips'},destination={LeftArm:'new-id',Hips:'new-hips'};
const meta={recordingId:'mvr-test',rigCalibrationId:'qualified-rig-v1',scope:'experimental'};
function fixture(duration=5){return new Clip('source',duration,[new Track('old-id.quaternion',[0,1.234,duration],[0,0,0,1,0,0,1,0,0,0,0,1]),new Track('old-hips.position',[0,duration],[0,1,0,0,2,0])]);}
test('canonical JSON roundtrip removes transient UUIDs and rebinds same calibration',()=>{
 const asset=fromClip(fixture(),source,meta),json=JSON.stringify(asset);
 assert.ok(!json.includes('old-id'));assert.equal(asset.tracks[0].bone,'LeftArm');
 const clip=toClip(T,JSON.parse(json),destination,meta.rigCalibrationId);
 assert.equal(clip.tracks[0].name,'new-id.quaternion');assert.equal(clip.duration,5);
 assert.deepEqual(Array.from(clip.tracks[0].values),Array.from(fixture().tracks[0].values));
 assert.equal(asset.animationEligible,false);assert.equal(asset.officialScoring,false);
});
test('one-minute and short clips use identical format with exact duration',()=>{
 for(const seconds of [5,10,60]){
  const asset=fromClip(fixture(seconds),source,meta);
  assert.equal(asset.durationMs,seconds*1000);
  assert.equal(toClip(T,asset,destination,meta.rigCalibrationId).duration,seconds);
 }
});
test('different calibration, missing and duplicate bindings fail closed',()=>{
 const a=fromClip(fixture(),source,meta);
 assert.throws(()=>toClip(T,a,destination,'different'),/calibration_mismatch/);
 assert.throws(()=>toClip(T,a,{Hips:'new-hips'},meta.rigCalibrationId),/missing_motion_binding/);
 assert.throws(()=>fromClip(fixture(),{LeftArm:'old-id',Hips:'old-id'},meta),/invalid_motion_bindings/);
});
test('malformed times, nonunit rotations, unsupported properties and approval escalation rejected',()=>{
 for(const change of [a=>a.tracks[0].timesMs[1]=0,a=>a.tracks[0].values[3]=2,a=>a.tracks[0].property='scale',a=>a.officialScoring=true,a=>a.durationMs=60001,a=>a.tracks.push(a.tracks[0])]){
  const a=fromClip(fixture(),source,meta);change(a);assert.throws(()=>validateMotionAsset(a));
 }
});
test('unmapped tracks and unsupported interpolation cannot silently change playback',()=>{
 const c=fixture();c.tracks[0].name='unknown.quaternion';assert.throws(()=>fromClip(c,source,meta),/unmapped/);
 const d=fixture();d.tracks[0].getInterpolation=()=>2300;assert.throws(()=>fromClip(d,source,meta),/interpolation/);
});
