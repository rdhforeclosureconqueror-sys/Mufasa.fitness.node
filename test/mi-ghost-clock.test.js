'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createGhost}=require('../motion-lab/movement-intelligence/ghost-clock');
function entry(){return {schemaVersion:1,id:'asset-1',name:'Previous attempt',createdAt:1,approval:'experimental_only',asset:{schemaVersion:1,kind:'mi_motion_asset',recordingId:'mvr-1',rigCalibrationId:'rig-1',scope:'recorded-attempt',coordinateSpace:'rig_local_v1',durationMs:60000,tracks:[{bone:'LeftArm',property:'quaternion',timesMs:[0,60000],values:[0,0,0,1,0,0,0,1]}],animationEligible:false,officialScoring:false},ranges:[{startMs:0,endMs:29900},{startMs:30900,endMs:59900}]};}
test('host start and deadline govern the opponent, including delayed frames',()=>{
 const g=createGhost(entry());assert.equal(g.begin({startedAt:1000,deadline:61000}).elapsedMs,0);
 assert.equal(g.tick(31000).elapsedMs,30000);
 const end=g.tick(70000);assert.equal(end.state,'finished');assert.equal(end.elapsedMs,60000);assert.equal(end.remainingMs,0);assert.equal(end.poseMs,59900);assert.throws(()=>g.tick(71000));
});
test('gap holds last qualified pose without pausing the host clock',()=>{
 const g=createGhost(entry());g.begin({startedAt:1000,deadline:61000});
 const gap=g.tick(31500);assert.equal(gap.poseMs,29900);assert.equal(gap.elapsedMs,30500);assert.equal(gap.coverage,'gap');assert.equal(gap.officialScoring,false);
 assert.equal(g.tick(32000).poseMs,31000);
});
test('short or unqualified assets cannot become opponents',()=>{
 for(const mutate of [e=>e.asset.scope='frontal-arms',e=>e.ranges=null,e=>e.asset.durationMs=5000,e=>e.asset.officialScoring=true]){const e=entry();mutate(e);assert.throws(()=>createGhost(e));}
});
test('clock regression, invalid deadline and cancellation fail closed',()=>{
 const g=createGhost(entry());assert.throws(()=>g.begin({startedAt:1000,deadline:60000}));g.begin({startedAt:1000,deadline:61000});g.tick(2000);assert.throws(()=>g.tick(1999));assert.equal(g.cancel(),'cancelled');assert.throws(()=>g.tick(3000));assert.throws(()=>g.begin({startedAt:3000,deadline:63000}));
});
test('source mutation cannot alter the selected opponent after preparation',()=>{
 const e=entry(),g=createGhost(e);e.ranges[0].endMs=100;g.begin({startedAt:1000,deadline:61000});assert.equal(g.tick(2000).coverage,'qualified');
});
