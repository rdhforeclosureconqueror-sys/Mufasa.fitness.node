'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function fixture(){
 let now=100,callback,resolve,generation=1,calls=0;
 const samples=[];
 const context={console,URLSearchParams,Date,location:{search:''},performance:{now:()=>now},document:{hidden:false,getElementById:()=>null},setInterval(){}};
 context.globalThis=context;vm.runInNewContext(fs.readFileSync(require.resolve('../public/pose-runtime.js'),'utf8'),context);
 const video={isConnected:true,videoWidth:640,videoHeight:480},pose={score:.95,keypoints:[]};
 const loop=context.PoseRuntime.startPoseLoop({video,visualOnly:true,isRunning:()=>true,frameGeneration:()=>generation,
  detector:{estimatePoses:(_video,options)=>{calls++;assert.equal(options.flipHorizontal,false);return new Promise(r=>{resolve=r;});}},
  requestAnimationFrame:fn=>{callback=fn;return 1;},cancelAnimationFrame(){},onPoseFrame:sample=>samples.push(sample)});
 return {samples,pose,video,loop,run:()=>callback(),complete:()=>resolve([pose]),time:t=>{now=t;},invalidate:()=>{generation++;},calls:()=>calls};
}
test('visual-only inference retains original start and completion times from the single model call',async()=>{
 const f=fixture(),pending=f.run();f.time(145);f.complete();await pending;
 assert.equal(f.calls(),1);assert.equal(f.samples.length,1);assert.equal(f.samples[0].observedAt,100);assert.equal(f.samples[0].receivedAt,145);
 assert.equal(f.samples[0].pose,f.pose);assert.equal(f.samples[0].sourceWidth,640);f.loop.stop();
});
test('camera replacement, dimension changes and cancellation discard pending inference timing and poses',async()=>{
 for(const change of [f=>f.invalidate(),f=>{f.video.videoWidth=480;},f=>f.loop.stop()]){
  const f=fixture(),pending=f.run();change(f);f.time(145);f.complete();await pending;
  assert.equal(f.samples.length,0);assert.equal(f.calls(),1);f.loop.stop();
 }
});
