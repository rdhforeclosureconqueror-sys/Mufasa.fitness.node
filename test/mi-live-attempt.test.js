'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createLiveAttempt}=require('../motion-lab/movement-intelligence/live-attempt');
const {fromMoveNet}=require('../public/motion/pose-observation-v2');
const host={generation:1,startedAt:1000,deadline:61000};
const event=(phase,now)=>({...host,phase,now});
function packet(angle){
 const rad=angle*Math.PI/180;
 const points={shoulder:[200,100],elbow:[200,200],wrist:[200+100*Math.sin(rad),200-100*Math.cos(rad)],hip:[400,100],ankle:[600,100]};
 return fromMoveNet({video:{width:800,height:400},pose:{score:.95},keypoints:Object.entries(points).map(([n,[x,y]])=>({name:'left_'+n,x,y,score:.95}))});
}
function feed(a,angles,start=1000){angles.forEach((angle,i)=>{const t=start+i*100;a.observe(packet(angle),{generation:1,observedAt:t,receivedAt:t+20});});return a.snapshot();}
test('host clock and observed poses produce candidate count only after complete cycle',()=>{
 const a=createLiveAttempt({side:'left'});assert.equal(feed(a,[65,65]).available,false);
 a.onClock(event('start',1000));assert.equal(feed(a,[65,65,165,165,65,65]).candidateCount,1);
 assert.equal(a.onClock(event('finish',61000)).state,'finished');assert.equal(feed(a,[165,165,65,65],61000).candidateCount,1);
});
test('stale generation, prestart and late inference do not add evidence',()=>{
 const a=createLiveAttempt({side:'left'});a.onClock(event('start',1000));
 for(const timing of [{generation:2,observedAt:1000,receivedAt:1020},{generation:1,observedAt:999,receivedAt:1020},{generation:1,observedAt:60999,receivedAt:61000}])a.observe(packet(65),timing);
 assert.equal(a.snapshot().available,false);
 a.onClock(event('cancel',2000));assert.equal(feed(a,[65,65,165,165,65,65],2000).available,false);
});
test('slow inference interrupts incomplete cycle',()=>{
 const a=createLiveAttempt({side:'left'});a.onClock(event('start',1000));feed(a,[65,65,165,165]);
 a.observe(packet(65),{generation:1,observedAt:1400,receivedAt:2001});
 assert.equal(feed(a,[65,65],2100).candidateCount,0);
});
test('early finish cannot certify a full attempt or consume its clock',()=>{
 const a=createLiveAttempt({side:'left'});a.onClock(event('start',1000));
 feed(a,[65,65,165,165,65,65]);
 const before=a.snapshot();
 assert.throws(()=>a.onClock(event('finish',2000)),/invalid_live_finish/);
 assert.deepEqual(a.snapshot(),before);
 assert.equal(a.onClock(event('tick',1900)).state,'running');
 assert.equal(a.onClock(event('finish',61000)).state,'finished');
 assert.equal(a.snapshot().candidateCount,1);
 assert.equal(a.snapshot().officialScoring,false);
});
test('cancellation remains available before deadline and delayed ticks finish at deadline',()=>{
 const cancelled=createLiveAttempt({side:'left'});cancelled.onClock(event('start',1000));
 assert.equal(cancelled.onClock(event('cancel',2000)).state,'cancelled');
 const delayed=createLiveAttempt({side:'right'});delayed.onClock(event('start',1000));
 assert.equal(delayed.onClock({...event('finish',2000),generation:2}).state,'running');
 assert.equal(delayed.onClock(event('tick',61500)).state,'finished');
 assert.equal(delayed.snapshot().available,false);
});
