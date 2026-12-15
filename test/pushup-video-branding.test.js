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
