'use strict';
// Experimental serialization boundary. Canonical IDs are not proof of cross-rig retargeting.
// Local transforms may only be rebound to the same explicitly qualified rig calibration.
const MAX_MS=60000,MAX_TRACKS=128,MAX_KEYS=12001;
const fail=code=>{throw new TypeError(code);};
const token=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const unit=q=>Math.abs(Math.hypot(...q)-1)<=1e-4;
function validateMotionAsset(asset){
 if(asset?.schemaVersion!==1||asset.kind!=='mi_motion_asset'||!token(asset.recordingId)||!token(asset.rigCalibrationId)||
    !token(asset.scope)||asset.coordinateSpace!=='rig_local_v1'||asset.animationEligible!==false||asset.officialScoring!==false||
    !Number.isSafeInteger(asset.durationMs)||asset.durationMs<1||asset.durationMs>MAX_MS||
    !Array.isArray(asset.tracks)||!asset.tracks.length||asset.tracks.length>MAX_TRACKS)fail('invalid_motion_asset');
 const seen=new Set();
 for(const t of asset.tracks){
  if(!token(t?.bone)||!['quaternion','position'].includes(t.property)||t.property==='position'&&t.bone!=='Hips')fail('invalid_motion_track');
  const key=t.bone+'.'+t.property;if(seen.has(key))fail('duplicate_motion_track');seen.add(key);
  const stride=t.property==='quaternion'?4:3;
  if(!Array.isArray(t.timesMs)||!t.timesMs.length||t.timesMs.length>MAX_KEYS||
     !Array.isArray(t.values)||t.values.length!==stride*t.timesMs.length||!t.values.every(Number.isFinite))fail('invalid_motion_keys');
  let previous=-1;
  for(let i=0;i<t.timesMs.length;i++){
   const time=t.timesMs[i];
   if(!Number.isSafeInteger(time)||time<=previous||time>asset.durationMs)fail('invalid_motion_time');
   previous=time;
   if(stride===4&&!unit(t.values.slice(i*4,i*4+4)))fail('invalid_motion_quaternion');
  }
 }
 return asset;
}
function bindingIndex(bindings){
 if(!bindings||typeof bindings!=='object')fail('invalid_motion_bindings');
 const index=new Map();
 for(const [bone,id] of Object.entries(bindings)){
  if(!token(bone)||!token(id)||index.has(id))fail('invalid_motion_bindings');
  index.set(id,bone);
 }
 return index;
}
function fromClip(clip,bindings,{recordingId,rigCalibrationId,scope}={}){
 const index=bindingIndex(bindings);
 if(!Array.isArray(clip?.tracks)||!Number.isFinite(clip.duration))fail('invalid_motion_clip');
 const ms=s=>{const n=s*1000,r=Math.round(n);if(!Number.isFinite(n)||Math.abs(n-r)>.01)fail('non_integer_motion_time');return r;};
 const tracks=clip.tracks.map(t=>{
  const [id,property,...rest]=String(t.name).split('.');
  const bone=index.get(id);
  if(!bone||rest.length)fail('unmapped_motion_track');
  // Three.js default linear interpolation (quaternion tracks use slerp).
  if(typeof t.getInterpolation!=='function'||t.getInterpolation()!==2301)fail('unsupported_motion_interpolation');
  return {bone,property,timesMs:Array.from(t.times,ms),values:Array.from(t.values)};
 });
 return validateMotionAsset({schemaVersion:1,kind:'mi_motion_asset',recordingId,rigCalibrationId,scope,
  coordinateSpace:'rig_local_v1',durationMs:ms(clip.duration),tracks,animationEligible:false,officialScoring:false});
}
function toClip(THREE,asset,bindings,rigCalibrationId){
 validateMotionAsset(asset);bindingIndex(bindings);
 if(asset.rigCalibrationId!==rigCalibrationId)fail('motion_rig_calibration_mismatch');
 const tracks=asset.tracks.map(t=>{
  if(!Object.hasOwn(bindings,t.bone))fail('missing_motion_binding');
  const Track=t.property==='quaternion'?THREE.QuaternionKeyframeTrack:THREE.VectorKeyframeTrack;
  return new Track(bindings[t.bone]+'.'+t.property,t.timesMs.map(t=>t/1000),t.values);
 });
 return new THREE.AnimationClip('experimental-motion-asset',asset.durationMs/1000,tracks);
}
module.exports=Object.freeze({validateMotionAsset,fromClip,toClip});
