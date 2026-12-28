'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {create}=require('../public/arena-live-counter');
const {buildLiveCounterBrowserBundle}=require('../src/motion-intelligence/universal-browser-bundle');
function node(tag){return {tag,children:[],events:{},append(...children){this.children.push(...children);},setAttribute(){},remove(){this.removed=true;},addEventListener(name,fn){this.events[name]=fn;}};}
function fixture({loaded=true}={}){
 const context=vm.createContext({});vm.runInContext(buildLiveCounterBrowserBundle(require('node:path').resolve(__dirname,'..')),context);
 const timers=new Map(),head=node('head'),container=node('div');let id=0;
 const root={document:{createElement:node,head},setTimeout:fn=>{timers.set(++id,fn);return id;},clearTimeout:id=>timers.delete(id),...(loaded?{PocketPTMILiveCounter:context.PocketPTMILiveCounter}:{})};
 const api=create({root,container,video:{videoWidth:800,videoHeight:400}});
 const section=container.children[0],enabled=section.children[1].children[0],side=section.children[2].children[1],count=section.children[3],status=section.children[4];
 const start=(generation=1,at=1000)=>api.onClock({phase:'start',generation,startedAt:at,deadline:at+60000,now:at});
 const change=async checked=>{enabled.checked=checked;await enabled.events.change();};
 return {api,root,head,timers,enabled,side,count,status,section,start,change};
}
function packet(angle,{score=.95,side='left'}={}){
 const rad=angle*Math.PI/180;
 const points={shoulder:[200,100],elbow:[200,200],wrist:[200+100*Math.sin(rad),200-100*Math.cos(rad)],hip:[400,100],ankle:[600,100]};
 return {pose:{score},video:{width:800,height:400},keypoints:Object.entries(points).map(([n,[x,y]])=>({name:side+'_'+n,x,y,score}))};
}
function feed(f,angles,at=1000,options={}){angles.forEach((a,i)=>f.api.observePose(packet(a,options),{observedAt:at+i*100,receivedAt:at+i*100+20}));}
test('owner explicitly enables fixed-side count; complete bottom-first cycle counts without saving or submitting',async()=>{
 const f=fixture();f.start();feed(f,[65,65,165,165,65,65]);assert.match(f.count.textContent,/unavailable/);
 await f.change(true);f.api.onState('preparing');assert.equal(f.side.disabled,true);assert.equal(f.enabled.disabled,true);
 f.start(2);feed(f,[65,65,165,165,65,65]);assert.equal(f.count.textContent,'Estimated repetitions: 1');
 f.api.onClock({phase:'finish',generation:2,startedAt:1000,deadline:61000,now:61000});
 assert.match(f.status.textContent,/complete.*left.*unofficial/);f.api.onState('idle');assert.equal(f.side.disabled,false);
});
test('wrong side, low confidence, missing intervals and late inference cannot bridge repetitions',async()=>{
 const f=fixture();await f.change(true);f.start();
 feed(f,[65,65,165,165]);feed(f,[65],1400,{score:.1});feed(f,[65,65],1500);
 assert.equal(f.count.textContent,'Estimated repetitions: 0');
 feed(f,[165,165],1700);feed(f,[65,65],2500);assert.equal(f.count.textContent,'Estimated repetitions: 0');
 feed(f,[165,165,65,65],2700,{side:'right'});assert.match(f.status.textContent,/paused/);
 feed(f,[65,65,165,165,65,65],3200);assert.equal(f.count.textContent,'Estimated repetitions: 1');
 f.api.onClock({phase:'tick',generation:1,startedAt:1000,deadline:61000,now:4500});assert.match(f.status.textContent,/paused/);
 f.api.observePose(packet(65),{observedAt:60999,receivedAt:61001});assert.equal(f.count.textContent,'Estimated repetitions: 1');
});
test('cancel and retake discard candidate evidence; pre-Go inference from previous run cannot count',async()=>{
 const f=fixture();await f.change(true);f.start();feed(f,[65,65,165,165]);
 f.api.onClock({phase:'cancel',generation:1,startedAt:1000,deadline:61000,now:1500});assert.match(f.status.textContent,/Cancelled/);
 f.api.reset();f.start(2,5000);feed(f,[65,65,165,165,65,65],4000);assert.match(f.count.textContent,/unavailable/);
 feed(f,[65,65,165,165,65,65],5000);assert.equal(f.count.textContent,'Estimated repetitions: 1');
});
test('unknown inference timing fails closed while leaving recording responsibilities outside the counter',async()=>{
 const f=fixture();await f.change(true);f.start();feed(f,[65,65,165,165]);f.api.observePose(packet(65));
 assert.match(f.status.textContent,/timing unavailable/);feed(f,[65,65,165,165,65,65],2000);assert.match(f.count.textContent,/unavailable/);
});
test('library loading failure and loading across Go never start counting in the middle of a recording',async()=>{
 const f=fixture({loaded:false}),pending=f.change(true);const script=f.head.children[0];assert.equal(script.src,'/api/game/mi-counter.js');
 f.start();assert.match(f.status.textContent,/not ready at Go/);script.onerror();await pending;assert.match(f.count.textContent,/unavailable/);
 const other=fixture({loaded:false}),loading=other.change(true);other.api.dispose();other.head.children[0].onerror();await loading;
 assert.equal(other.section.removed,true);
});

test('successful library arrival after Go remains unavailable until the next explicitly started attempt',async()=>{
 const f=fixture({loaded:false}),ready=fixture(),pending=f.change(true);f.start();
 f.root.PocketPTMILiveCounter=ready.root.PocketPTMILiveCounter;f.head.children[0].onload();await pending;
 feed(f,[65,65,165,165,65,65]);assert.match(f.count.textContent,/unavailable/);
 f.api.reset();f.start(2,5000);feed(f,[65,65,165,165,65,65],5000);assert.equal(f.count.textContent,'Estimated repetitions: 1');
});

test('reset preserves unavailable or loading status until the counter library is ready',async()=>{
 const failed=fixture({loaded:false}),failure=failed.change(true);
 failed.head.children[0].onerror();await failure;failed.api.reset();
 assert.match(failed.status.textContent,/^Counter unavailable/);
 assert.match(failed.count.textContent,/unavailable/);
 const loading=fixture({loaded:false}),pending=loading.change(true);loading.api.reset();
 assert.match(loading.status.textContent,/^Loading private counter/);
 loading.head.children[0].onerror();await pending;
});
