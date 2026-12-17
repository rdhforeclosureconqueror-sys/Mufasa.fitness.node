const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
test('branding countdown, colors, segments and sizing',()=>{
 const sandbox={};vm.runInNewContext(read('public/challenge-video-branding.js'),sandbox);
 for(const [elapsed,label,active,color] of [[0,'01:00',30,'#8affd6'],[30,'00:30',15,'#8affd6'],[50,'00:10',5,'#ff5151'],[60,'00:00',0,'#ff5151']]){
 const texts=[],segments=[],scales=[];
 const ctx=new Proxy({fillText(t){texts.push([t,this.fillStyle]);},fillRect(x,y){if(y===121)segments.push(this.fillStyle);},scale(x){scales.push(x);},createLinearGradient(){return {addColorStop(){}};}},{get(o,k){return k in o?o[k]:()=>{};}});
 sandbox.MileleChallengeBranding.draw(ctx,1280,720,elapsed);
 assert.equal(texts[0][0],'MILELEFIT.COM');assert.equal(texts[1][0],'PUSH-UP CHALLENGE');assert.deepEqual(texts[2],[label,color]);assert.equal(segments.filter(c=>c!=='#20332f').length,active);assert.ok(scales[0]*142<=180);
 }
});
test('export rejects invalid input without camera or network',async()=>{
 const window={};vm.runInNewContext(read('public/challenge-video-export.js'),{window});
 await assert.rejects(window.MileleChallengeExport.exportVideo({type:'text/plain'}),/valid video/);
});
test('submission still reads original draft and export is separate',()=>{
 const source=read('public/arena-video-competition.js');
 assert.match(source,/reader.readAsDataURL\(draft.video\)/);
 assert.match(source,/MileleChallengeExport.exportVideo\(source/);
 assert.doesNotMatch(read('public/challenge-video-export.js'),/\bfetch\s*\(/);
});

test('processing locks guard both UI and direct submission/export handlers',()=>{
 const source=read('public/arena-video-competition.js');
 assert.match(source,/if \(sending \|\| brandJob \|\| validating \|\| !confirmed/);
 assert.match(source,/if\(brandJob\|\|sending\|\|validating\|\|recorder.state!=='idle'\)return/);
 assert.match(source,/submit.disabled = sending \|\| Boolean\(brandJob\)/);
 assert.match(source,/if \(brandJob \|\| sending \|\| attempted\) return/);
});
test('accepted original remains available to branding after review cleanup',()=>{
 const source=read('public/arena-video-competition.js');
 assert.match(source,/submittedOriginal = draft.video;\s*clearPlayback\(\{preserveExport:true\}\)/);
 assert.match(source,/source=file\|\|review.blob\|\|submittedOriginal/);
 assert.match(source,/stop\(\) \{submittedOriginal=null/);
});

function validationFixture({duration=60,decode=true,width=720}={}){
 const revoked=[];
 const probe={duration,videoWidth:width,videoHeight:1280,readyState:2,pause(){},load(){},removeAttribute(){}};
 Object.defineProperty(probe,'src',{set(){queueMicrotask(()=>decode?probe.onloadeddata?.():probe.onerror?.());}});
 const window={document:{createElement:()=>probe},URL:{createObjectURL:()=> 'blob:probe',revokeObjectURL:u=>revoked.push(u)},setTimeout,clearTimeout};
 vm.runInNewContext(read('public/challenge-video-export.js'),{window});
 return {validate:window.MileleChallengeExport.validateExport,revoked};
}
test('validated export returns the original encoded blob and releases probe URL',async()=>{
 const {validate,revoked}=validationFixture();
 const blob={size:1024,type:'video/mp4'};
 assert.equal(await validate(blob),blob);
 assert.deepEqual(revoked,['blob:probe']);
});
test('nonempty but undecodable export is rejected',async()=>{
 const {validate,revoked}=validationFixture({decode:false});
 await assert.rejects(validate({size:1024,type:'video/mp4'}),/cannot be decoded/);
 assert.deepEqual(revoked,['blob:probe']);
});
test('short and oversized duration exports are rejected',async()=>{
 for(const duration of [12,63]){
 const {validate}=validationFixture({duration});
 await assert.rejects(validate({size:1024,type:'video/webm'}),/duration is invalid/);
 }
});
test('cancelled validation releases its temporary URL',async()=>{
 const {validate,revoked}=validationFixture();
 const controller=new AbortController();controller.abort();
 await assert.rejects(validate({size:1024,type:'video/mp4'},{signal:controller.signal}),/cancelled/);
 assert.deepEqual(revoked,['blob:probe']);
});
test('export success is gated by validation and preview is separate from original',()=>{
 const exporter=read('public/challenge-video-export.js'),source=read('public/arena-video-competition.js');
 assert.match(exporter,/return await validateExport\(encoded,\{signal\}\)/);
 assert.match(source,/brandPreview.src=brandUrl;brandPreview.hidden=false/);
 assert.match(source,/brandPreview.removeAttribute\('src'\)/);
 assert.match(read('public/arena-push-up.html'),/id="arenaBrandPreview" controls playsinline/);
});

test('capture starts after playback and excludes explicit buffering gaps',async()=>{
 const events=[], revoked=[];
 let tick, releasePlay, recorder;
 const source={duration:60,currentTime:0,videoWidth:720,videoHeight:1280,readyState:2,pause(){},load(){},removeAttribute(){},play(){return new Promise(resolve=>{releasePlay=resolve;});}};
 const probe={...source};
 for(const v of [source,probe]) Object.defineProperty(v,'src',{set(){queueMicrotask(()=>v.onloadeddata?.());}});
 const stream={getTracks:()=>[{stop(){}}]};
 const canvas={getContext:()=>({drawImage(){}}),captureStream:()=>stream};
 class Recorder {
  constructor(){recorder=this;this.state='inactive';this.mimeType='video/mp4';}
  start(){events.push('start');this.state='recording';}
  pause(){events.push('pause');this.state='paused';}
  resume(){events.push('resume');this.state='recording';}
  stop(){events.push('stop');this.state='inactive';this.ondataavailable?.({data:new Blob(['video'])});this.onstop?.();}
 }
 let videos=0;
 const window={document:{createElement:t=>t==='canvas'?canvas:(videos++===0?source:probe)},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:u=>revoked.push(u)},MediaRecorder:Recorder,Blob,MileleChallengeBranding:{draw(){}},setTimeout,clearTimeout,requestAnimationFrame:f=>{tick=f;return 1;},cancelAnimationFrame(){}};
 vm.runInNewContext(read('public/challenge-video-export.js'),{window});
 const result=window.MileleChallengeExport.exportVideo(new Blob(['original'],{type:'video/mp4'}));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(recorder.state,'inactive');
 releasePlay();
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(events,['start']);
 source.onstalled?.();
 assert.equal(recorder.state,'recording');
 source.onwaiting();source.onwaiting();
 assert.equal(recorder.state,'paused');
 source.onplaying();
 source.currentTime=60;tick();
 assert.ok((await result).size);
 assert.deepEqual(events,['start','pause','resume','stop']);
 assert.equal(source.onwaiting,null);
 assert.equal(source.onplaying,null);
 assert.equal(revoked.length,2);
});
