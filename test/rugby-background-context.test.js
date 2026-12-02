'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../public/rugby-backgrounds.js'),'utf8');
async function run(pathname,search='',reduced=false){
 const layers=[],timers=[],fetches=[],bodyClasses=new Set();let saved=null;
 const body={dataset:{},classList:{add:x=>bodyClasses.add(x)},prepend:node=>layers.push(node)};
 const document={readyState:'complete',hidden:false,body,createElement:()=>{const classes=new Set();return{style:{},setAttribute(){},classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),toggle(x,on){if(on)classes.add(x);else classes.delete(x);}},classes};}};
 const context={location:{pathname,search},document,URLSearchParams,matchMedia:()=>({matches:reduced}),localStorage:{getItem:()=>saved,setItem:(_k,v)=>{saved=v;}},fetch:async url=>{fetches.push(url);return{ok:true,json:async()=>({images:['/assets/rugby/backgrounds/a.png','/assets/rugby/backgrounds/b.png']})};},Image:class{async decode(){}},setInterval:(fn,delay)=>timers.push({fn,delay}),Math};
 vm.runInNewContext(source,context);await new Promise(setImmediate);
 return{layers,timers,fetches,bodyClasses,document};
}
test('Rugby and Beast origins, including nested journal return context, enter the existing loop',async()=>{
 for(const [page,query]of [['/independent-workouts.html','?from=rugby'],['/anatomy-engine/exercise-preview.html','?from=rugby'],['/anatomy-engine/exercise-preview.html','?from=beast'],['/anatomy-engine/exercise-preview.html','?from=journal&journalFrom=rugby']]){
  const r=await run(page,query);assert.equal(r.fetches.length,1,page+query);assert.equal(r.layers.length,2);assert.ok(r.bodyClasses.has('rugby-background-enabled'));assert.equal(r.timers[0].delay,30000);
  const before=r.layers.map(x=>x.style.backgroundImage);await r.timers[0].fn();await new Promise(setImmediate);assert.notDeepEqual(r.layers.map(x=>x.style.backgroundImage),before,'scheduled transition loads the next image');
 }
});
test('general Fitness, Community and invalid origins do not fetch images or apply Rugby styling',async()=>{
 for(const query of ['', '?from=fitness-home','?from=community','?from=journal&journalFrom=fitness-home','?from=constructor','?from=journal&journalFrom=//evil.example']){
  const r=await run('/anatomy-engine/exercise-preview.html',query);assert.equal(r.fetches.length,0,query);assert.equal(r.layers.length,0);assert.equal(r.bodyClasses.size,0);
 }
});
test('existing player cadence, policy exclusion and reduced-motion behavior are preserved',async()=>{
 const player=await run('/rugby-player.html');assert.equal(player.timers[0].delay,7000);assert.ok(player.bodyClasses.has('rugby-cinematic'));
 const policy=await run('/rugby-policy-dashboard.html');assert.equal(policy.fetches.length,0);
 const reduced=await run('/independent-workouts.html','?from=rugby',true);const before=reduced.layers.map(x=>x.style.backgroundImage);await reduced.timers[0].fn();await new Promise(setImmediate);assert.deepEqual(reduced.layers.map(x=>x.style.backgroundImage),before);
});
