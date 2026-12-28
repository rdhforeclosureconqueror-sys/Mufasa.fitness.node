'use strict';
// Real Chromium, actual challenge markup/modules and owner route; simulated camera,
// model samples, recorder bytes and clock. This does not qualify physical accuracy.
const {chromium}=require('playwright');
const express=require('express'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createWorldBridge}=require('../src/world/worldBridge');
const root=path.resolve(__dirname,'..');
async function main(){
 const bridge=createWorldBridge({rootDir:root,secureCookie:false,env:{ENABLE_MOTION_LAB:'true',ENABLE_MOVEMENT_INTELLIGENCE:'true',MOVEMENT_INTELLIGENCE_OWNER_USER_ID:'owner'}});
 const owner=bridge.exchangeTicket(bridge.createTicket({userId:'owner',providerVerified:true,provider:'verified'},'lions_den',true).ticket);
 const member=bridge.exchangeTicket(bridge.createTicket({userId:'member',providerVerified:true,provider:'verified'},'lions_den',true).ticket);
 const app=express();bridge.register(app);
 const html=fs.readFileSync(path.join(root,'public/arena-push-up.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 app.get('/fixture',(_req,res)=>res.type('html').send(html));
 app.use(express.static(path.join(root,'public')));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.MI_CHROMIUM_PATH?{executablePath:process.env.MI_CHROMIUM_PATH}:{})});
  async function scenario({authorized=true,libraryFailure=false}={}){
   const context=await browser.newContext({viewport:{width:390,height:844}}),requests=[];
   await context.addCookies([{name:bridge.constants.ARENA_COOKIE,value:(authorized?owner:member).credential,url:base+'/api/game'}]);
   const page=await context.newPage();
   await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base)return route.abort();
    if(libraryFailure&&url.pathname==='/api/game/mi-counter.js')return route.fulfill({status:503,body:'unavailable'});
    requests.push({url:url.pathname,method:route.request().method()});return route.continue();
   });
   await page.goto(base+'/fixture');
   await page.evaluate(()=>{
    let now=0,serial=0;const tasks=new Map();
    window.setTimeout=(fn,delay=0)=>{tasks.set(++serial,{fn,at:now+delay});return serial;};window.clearTimeout=id=>tasks.delete(id);
    window.requestAnimationFrame=fn=>window.setTimeout(fn,16);window.cancelAnimationFrame=window.clearTimeout;
    Object.defineProperty(performance,'now',{value:()=>now});
    const tracks=[{stop(){}}],stream={getTracks:()=>tracks,getVideoTracks:()=>tracks,getAudioTracks:()=>[],removeTrack(){}};
    const ctx={drawImage(){},setTransform(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}};
    HTMLCanvasElement.prototype.getContext=()=>ctx;HTMLCanvasElement.prototype.captureStream=()=>stream;
    window.MediaRecorder=class{
     static isTypeSupported(){return true;}
     constructor(_stream,options){this.mimeType=options.mimeType||'video/webm';this.state='inactive';}
     start(){this.state='recording';}
     stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(['test-only-video'],{type:this.mimeType})});this.onstop?.();}
    };
    Object.defineProperty(window,'speechSynthesis',{value:null});
    const video=document.getElementById('arenaCameraVideo');
    for(const [key,value] of Object.entries({videoWidth:800,videoHeight:400,readyState:2}))Object.defineProperty(video,key,{value,configurable:true});
    Object.defineProperty(video,'currentTime',{get:()=>now/1000});
    const playback=document.getElementById('arenaVideoPlayback');Object.defineProperty(playback,'duration',{value:60});
    HTMLMediaElement.prototype.pause=function(){};
    HTMLMediaElement.prototype.load=function(){if(this.src)window.setTimeout(()=>this.dispatchEvent(new Event('loadedmetadata')),0);};
    document.getElementById('status').hidden=true;document.getElementById('arenaCameraStage').hidden=false;
    window.miFixture={now:()=>now,async advance(ms){
     // Flush preparation continuations before advancing the shared virtual clock.
     for(let i=0;i<5;i++)await Promise.resolve();
     const until=now+ms;
     for(let guard=0;guard<100000;guard++){
      const next=[...tasks].filter(([,v])=>v.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next)break;now=next[1].at;tasks.delete(next[0]);next[1].fn();for(let i=0;i<5;i++)await Promise.resolve();
     }
     now=until;for(let i=0;i<5;i++)await Promise.resolve();
    },packet(angle){
     const r=angle*Math.PI/180,points={shoulder:[200,100],elbow:[200,200],wrist:[200+100*Math.sin(r),200-100*Math.cos(r)],hip:[400,100],ankle:[600,100]};
     return {pose:{score:.95},video:{width:800,height:400},keypoints:Object.entries(points).map(([n,[x,y]])=>({name:'left_'+n,x,y,score:.95}))};
    }};
   });
   for(const file of ['pushup-video-competition.js','arena-live-counter.js','arena-video-competition.js'])await page.addScriptTag({url:base+'/'+file});
   await page.evaluate(async()=>{
    const response=await fetch('/api/game/bootstrap'),bootstrap=response.ok?(await response.json()).data:{};
    window.testCompetition=PocketPTArenaVideoCompetition.mount({video:document.getElementById('arenaCameraVideo'),overlay:document.getElementById('arenaPoseOverlay'),canStart:()=>true,sessionId:bootstrap.session?.id,counterEnabled:bootstrap.experimentalPushupCounter===true});
    testCompetition.render(true);
   });
   const ownerPanel=page.getByRole('region',{name:'Owner experimental repetition counter'});
   // A section with an accessible name maps to region in Chromium.
   assert.equal(await ownerPanel.count(),authorized?1:0);
   if(authorized){
    await page.evaluate(()=>document.querySelector('[aria-label="Owner experimental repetition counter"] input').click());
    for(let i=0;i<100;i++){
     if(await page.evaluate(expected=>document.querySelector('[aria-label="Owner experimental repetition counter"] [role="status"]').textContent.includes(expected),libraryFailure?'unavailable':'Ready.'))break;
     await new Promise(r=>setTimeout(r,20));
    }
    assert.match(await ownerPanel.textContent(),libraryFailure?/Counter unavailable/:/Ready\./);
   }
   await page.evaluate(async()=>{document.getElementById('arenaStartVideo').click();await miFixture.advance(8000);});
   assert.equal(await page.locator('#arenaVideoStatus').textContent(),'Go! 60 seconds remaining');
   if(authorized)assert.equal(await ownerPanel.locator('select').isDisabled(),true);
   await page.evaluate(async()=>{
    for(const angle of [65,65,165,165,65,65]){
     const observedAt=miFixture.now();testCompetition.observePose(miFixture.packet(angle),{observedAt,receivedAt:observedAt});await miFixture.advance(100);
    }
   });
   if(authorized&&!libraryFailure)assert.match(await ownerPanel.textContent(),/Estimated repetitions: 1/);
   assert.equal(await page.locator('#arenaClaimedCount').inputValue(),'');
   assert.equal(requests.some(r=>r.method==='POST'),false);
   await page.evaluate(()=>miFixture.advance(59400));
   assert.match(await page.locator('#arenaVideoStatus').textContent(),/Recording complete/);
   if(authorized&&!libraryFailure)assert.match(await ownerPanel.textContent(),/owner test complete.*unofficial/);
   assert.equal(await page.locator('#arenaClaimedCount').inputValue(),'');
   await page.evaluate(async()=>{
    document.getElementById('arenaRetakeVideo').click();document.getElementById('arenaStartVideo').click();await miFixture.advance(8000);testCompetition.suspend();
   });
   if(authorized&&!libraryFailure)assert.match(await ownerPanel.textContent(),/Cancelled/);
   assert.equal(await page.locator('#arenaCameraStage').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
   assert.equal(requests.some(r=>r.method==='POST'),false);await context.close();
  }
  await scenario();await scenario({authorized:false});await scenario({libraryFailure:true});
  console.log('PASS 3 Chromium scenarios: owner count/retake/cancel, ordinary member recording, optional library failure; no automatic count claim or submission. Simulated camera/model/encoding only.');
 }finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
