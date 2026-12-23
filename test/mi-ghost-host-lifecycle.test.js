'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createGhost}=require('../motion-lab/movement-intelligence/ghost-clock');
const source=fs.readFileSync(path.join(__dirname,'../public/pushup-video-competition.js'),'utf8');
function entry(){return {schemaVersion:1,id:'asset-1',name:'Previous attempt',createdAt:1,approval:'experimental_only',asset:{schemaVersion:1,kind:'mi_motion_asset',recordingId:'mvr-1',rigCalibrationId:'rig-1',scope:'recorded-attempt',coordinateSpace:'rig_local_v1',durationMs:60000,tracks:[{bone:'LeftArm',property:'quaternion',timesMs:[0,60000],values:[0,0,0,1,0,0,0,1]}],animationEligible:false,officialScoring:false},ranges:[{startMs:0,endMs:29900},{startMs:30900,endMs:59900}]};}
function fixture(onClock){
 let now=0,id=0,frame,completed=0,errors=0,stopped=0;
 const timers=new Map(),stream={getAudioTracks:()=>[],getTracks:()=>[{stop(){stopped++;}}]};
 class Recorder{static isTypeSupported(){return true;}constructor(s,o){this.mimeType=o.mimeType;this.state='inactive';}start(){this.state='recording';}stop(){this.state='inactive';this.ondataavailable({data:new Blob(['video'])});this.onstop();}}
 const window={MediaRecorder:Recorder,Blob,performance:{now:()=>now},setTimeout(fn,ms){timers.set(++id,{fn,ms});return id;},clearTimeout(i){timers.delete(i);},requestAnimationFrame(fn){frame=fn;return 999;},cancelAnimationFrame(){frame=null;},document:{createElement:()=>({getContext:()=>({drawImage(){}}),captureStream:()=>stream})}};
 vm.runInNewContext(source,{window});
 const controller=new window.PushUpVideoCompetition.CompetitionRecordingController({video:{videoWidth:1280,videoHeight:720},enabled:()=>true,canStart:()=>true,onClock,onComplete:()=>completed++,onError:()=>errors++});
 return {controller,advance(ms){now=ms;const fn=frame;fn?.();},fire(ms,at){now=at;const item=[...timers.entries()].find(([,t])=>t.ms===ms);assert.ok(item);timers.delete(item[0]);item[1].fn();},get completed(){return completed;},get errors(){return errors;},get stopped(){return stopped;}};
}
test('actual recording controller drives ghost from Go through gap to exact deadline',()=>{
 const ghost=createGhost(entry()),events=[],poses=[];
 const f=fixture(e=>{events.push(e);poses.push(e.phase==='start'?ghost.begin(e):e.phase==='cancel'?ghost.cancel():ghost.tick(e.now));});
 assert.equal(f.controller.start(),true);assert.equal(events.length,0);
 f.fire(3000,3000);assert.equal(events[0].phase,'start');assert.equal(events[0].deadline,63000);
 f.advance(33500);assert.equal(poses.at(-1).elapsedMs,30500);assert.equal(poses.at(-1).poseMs,29900);
 f.advance(34000);assert.equal(poses.at(-1).coverage,'qualified');
 f.fire(60000,63500);assert.equal(events.at(-1).phase,'finish');assert.equal(poses.at(-1).elapsedMs,60000);assert.equal(ghost.state,'finished');assert.equal(f.completed,1);assert.equal(f.errors,0);
});
test('cancellation stops opponent and does not produce evidence',()=>{
 const ghost=createGhost(entry()),events=[];
 const f=fixture(e=>{events.push(e.phase);if(e.phase==='start')ghost.begin(e);if(e.phase==='cancel')ghost.cancel();});
 f.controller.start();f.controller.cancel();assert.deepEqual(events,[]);
 f.controller.start();f.fire(3000,3000);f.controller.cancel();assert.deepEqual(events,['start','cancel']);assert.equal(ghost.state,'cancelled');assert.equal(f.completed,0);assert.equal(f.stopped,1);
});
test('presentation exception cannot interrupt official recording',()=>{
 let calls=0;const f=fixture(()=>{calls++;throw Error('renderer failed');});
 f.controller.start();f.fire(3000,3000);f.advance(4000);f.fire(60000,63000);
 assert.equal(calls,1);assert.equal(f.completed,1);assert.equal(f.errors,0);assert.equal(f.stopped,1);
});
