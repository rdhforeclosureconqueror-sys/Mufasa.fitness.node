'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {encodeEntry,decodeEntry,replayPosition}=require('../motion-lab/movement-intelligence/motion-asset-library');
function entry(){return {schemaVersion:1,id:'asset-1',name:'Previous attempt',createdAt:1,approval:'experimental_only',asset:{schemaVersion:1,kind:'mi_motion_asset',recordingId:'mvr-1',rigCalibrationId:'rig-1',scope:'attempt',coordinateSpace:'rig_local_v1',durationMs:60000,tracks:[{bone:'LeftArm',property:'quaternion',timesMs:[0,60000],values:[0,0,0,1,0,0,0,1]}],animationEligible:false,officialScoring:false},ranges:[{startMs:1000,endMs:20000},{startMs:30000,endMs:55000}]};}
test('asset persistence roundtrip preserves original timeline and gaps',()=>{
 const e=entry();assert.deepEqual(decodeEntry(encodeEntry(e)),e);
 assert.deepEqual(replayPosition(e,0),{elapsedMs:0,poseMs:1000,coverage:'gap'});
 assert.deepEqual(replayPosition(e,25000),{elapsedMs:25000,poseMs:20000,coverage:'gap'});
 assert.deepEqual(replayPosition(e,35000),{elapsedMs:35000,poseMs:35000,coverage:'qualified'});
 assert.deepEqual(replayPosition(e,60000),{elapsedMs:60000,poseMs:55000,coverage:'gap'});
});
test('unqualified short clip is not promoted to full coverage',()=>{
 const e=entry();e.ranges=null;e.asset.durationMs=5000;e.asset.tracks[0].timesMs[1]=5000;
 assert.deepEqual(replayPosition(decodeEntry(encodeEntry(e)),3000),{elapsedMs:3000,poseMs:3000,coverage:'unqualified'});
});
test('storage projection excludes raw media and unrecognized metadata',()=>{
 const e=entry();e.rawVideo='private';e.asset.landmarks=['private'];e.asset.tracks[0].extra='private';e.ranges[0].extra='private';
 assert.ok(!encodeEntry(e).includes('private'));
});
test('invalid ranges and approval escalation rejected',()=>{
 for(const mutate of [e=>e.ranges[1].startMs=19000,e=>e.ranges[1].endMs=61000,e=>e.ranges=[],e=>e.ranges=undefined,e=>e.approval='published',e=>e.asset.officialScoring=true]){
  const e=entry();mutate(e);assert.throws(()=>encodeEntry(e));
 }
});

test('optional candidate evidence roundtrips with explicit projection and legacy compatibility',()=>{
 const e=entry();e.asset.scope='recorded-attempt';
 e.repTimeline={schemaVersion:1,protocol:'bottom-first',side:'left',officialScoring:false,events:[{bottomMs:1000,topMs:1500,endMs:2000,rawVideo:'private'}]};
 const saved=decodeEntry(encodeEntry(e));
 assert.deepEqual(saved.repTimeline.events,[{bottomMs:1000,topMs:1500,endMs:2000}]);
 assert.ok(!encodeEntry(e).includes('private'));
 delete e.repTimeline;assert.equal(Object.hasOwn(decodeEntry(encodeEntry(e)),'repTimeline'),false);
 e.repTimeline=null;assert.equal(decodeEntry(encodeEntry(e)).repTimeline,null);
 e.repTimeline={schemaVersion:1,protocol:'bottom-first',side:'left',officialScoring:false,events:[]};
 assert.deepEqual(decodeEntry(encodeEntry(e)).repTimeline.events,[]);
});
test('rep evidence rejected on other scopes and invalid timelines',()=>{
 const e=entry();e.repTimeline={schemaVersion:1,protocol:'bottom-first',side:'left',officialScoring:false,events:[]};
 assert.throws(()=>encodeEntry(e),/rep_timeline_requires_attempt/);
 e.asset.scope='recorded-attempt';e.repTimeline.officialScoring=true;
 assert.throws(()=>encodeEntry(e),/invalid_rep_timeline/);
});
