'use strict';
// Technical UI only: local auth fixture, real Three.js/WebGL and actual drill handlers.
const {chromium}=require('playwright'),express=require('express'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
async function run(){
 const app=express();app.use(express.static(path.resolve(__dirname,'../public')));const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const three=fs.readFileSync(path.join(path.dirname(require.resolve('three')),'three.module.js'),'utf8');
 let browser;const results=[];
 try{browser=await chromium.launch({headless:true,executablePath:process.env.RUGBY_BROWSER||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 for(const viewport of [{width:1280,height:900},{width:390,height:844},{width:844,height:390}]){
  const page=await browser.newPage({viewport,reducedMotion:'reduce'}),errors=[];page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/auth-navigation.js',route=>route.fulfill({contentType:'application/javascript',body:'window.AuthNavigation={requireUser:async()=>({ok:true,user:{name:"Local UI test"}})};'}));
  for(const script of ['rugby-records','rugby-checkin','rugby-diagnostics'])await page.route('**/'+script+'.js',route=>route.fulfill({body:''}));
  // Supply the installed Three.js module instead of depending on external CDN availability.
  await page.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',route=>route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:three}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/rugby-player.html');
  await page.locator('#quins-module-mf>summary').click();const board=page.locator('.milele-board');await board.locator('[data-play]').waitFor({state:'visible'});
  assert.equal(await board.locator('[data-play] option').count(),8);
  assert.equal(await page.locator('[data-rugby-card="2v3"]').count(),0);
  assert.equal(await page.locator('.milele-lesson').count(),4);
  await page.waitForFunction(()=>document.querySelector('.milele-board canvas')&&Number(document.querySelector('.milele-board [data-render-frames]')?.dataset.renderFrames)>0);
  for(const id of ['m01','m02','m03','m04','m05','m06','m07','m08']){
   await board.locator('[data-play]').selectOption(id);await board.locator('[data-defense]').selectOption('rush');
   const before=await board.locator('[data-attack] g').first().getAttribute('transform');await board.locator('[data-watch]').click();
   await page.waitForFunction(()=>document.querySelector('.milele-board').dataset.playback==='complete');
   assert.notEqual(await board.locator('[data-attack] g').first().getAttribute('transform'),before);
   assert.ok((await board.locator('[data-finish]').textContent()).length>10);
   await board.locator('[data-reset]').click();assert.equal(await board.getAttribute('data-progress'),'0.000');
   const gif=board.locator('[data-gif-example]');
   if(!await gif.evaluate(el=>el.open))await gif.locator('summary').click();
   assert.match(await gif.locator('[data-gif-image]').getAttribute('src'),new RegExp(id+'\\.png$'));
   assert.match(await gif.locator('[data-gif-label]').textContent(),/attackers \/ [1-4] defenders?/);
   assert.match(await gif.locator('[data-gif-download]').getAttribute('href'),new RegExp(id+'\\.gif$'));
   const beforeFormat=await board.locator('[data-format]').inputValue(),beforeDefense=await board.locator('[data-defense]').inputValue();
   for(const button of await gif.locator('button').all())assert.ok((await button.boundingBox()).height>=44);
   await gif.locator('[data-gif-play]').click();await page.waitForFunction(()=>{const im=document.querySelector('[data-gif-image]');return im.complete&&im.naturalWidth===720&&im.src.endsWith('.gif');});
   assert.equal(await board.locator('[data-format]').inputValue(),beforeFormat);assert.equal(await board.locator('[data-defense]').inputValue(),beforeDefense);
   await gif.locator('[data-gif-stop]').click();assert.match(await gif.locator('[data-gif-image]').getAttribute('src'),/\.png$/);
   await gif.locator('[data-gif-play]').click();await gif.locator('summary').click();await page.waitForFunction(()=>document.querySelector('[data-gif-image]').src.endsWith('.png'));

  }
  // A cached older catalog must not break live playback during an asset rollout.
  await page.evaluate(()=>{window.savedGifExamples=window.MilelePlaybook.gifExamples;delete window.MilelePlaybook.gifExamples;});
  await board.locator('[data-play]').selectOption('m01');assert.equal(await board.locator('[data-gif-example]').isVisible(),false);assert.equal(await board.getAttribute('data-progress'),'0.000');
  await page.evaluate(()=>{window.MilelePlaybook.gifExamples=window.savedGifExamples;delete window.savedGifExamples;});
  await board.locator('[data-play]').selectOption('m03');
  if(viewport.width===1280){
   await page.emulateMedia({reducedMotion:'no-preference'});await board.locator('[data-play]').selectOption('m03');await board.locator('[data-watch]').click();
   await page.waitForFunction(()=>{const p=Number(document.querySelector('.milele-board').dataset.progress);return p>.2&&p<.9;});const moving=await board.locator('[data-attack] g').first().getAttribute('transform');await page.waitForTimeout(160);assert.notEqual(await board.locator('[data-attack] g').first().getAttribute('transform'),moving);
   await board.locator('[data-pause]').click();await board.locator('[data-pause]').click();await page.waitForFunction(()=>document.querySelector('.milele-board').dataset.playback==='complete');await page.emulateMedia({reducedMotion:'reduce'});
  }
  await board.locator('[data-play]').selectOption('m03');await board.locator('[data-format]').selectOption('3v4');assert.equal(await board.locator('[data-defense-pieces] g').count(),4);
  const before=await board.locator('[data-attack] g').first().getAttribute('transform');await board.locator('[data-mirror]').check();assert.notEqual(await board.locator('[data-attack] g').first().getAttribute('transform'),before);
  await board.locator('[data-watch]').click();await page.waitForFunction(()=>Number(document.querySelector('.milele-board').dataset.progress)>1);await board.locator('[data-pause]').click();const paused=await board.getAttribute('data-progress');await page.waitForTimeout(400);assert.equal(await board.getAttribute('data-progress'),paused);
  await board.locator('[data-pause]').click();await page.waitForFunction(()=>document.querySelector('.milele-board').dataset.playback==='complete');
  await board.locator('[data-watch]').click();await board.locator('[data-play]').selectOption('m08');await page.waitForTimeout(400);assert.equal(await board.getAttribute('data-progress'),'0.000');
  // Original playbook expanded: change the actual unit/format, then launch from the viewer.
  await board.getByRole('button',{name:'Expand pitch'}).click();const original=page.getByRole('dialog',{name:'Milele original playbook expanded pitch'});
  await original.getByRole('button',{name:'Change scenario',exact:true}).click();await original.locator('select[data-play]').selectOption('m03');await original.locator('select[data-format]').selectOption('3v4');
  await original.getByRole('button',{name:/EXECUTE SCENARIO/}).click();await page.waitForFunction(()=>document.querySelector('.milele-board').dataset.playback==='complete');
  await page.waitForFunction(()=>document.querySelector('[aria-label="Milele original playbook expanded pitch"] [data-visible-players]')?.dataset.visiblePlayers==='7');
  assert.ok(await original.locator('canvas').isVisible());await original.getByRole('button',{name:'✕ Close',exact:true}).click();
  // Exercise the reported failing 3v2 flow with the real expanded viewer and source engine.
  await page.locator('#quins-module-structure>summary').click();await page.locator('[data-rugby-card="3v2"]>summary').click();const drill=page.locator('.quins-3v2');
  await drill.getByRole('button',{name:'Expand pitch'}).click();const expanded=page.getByRole('dialog',{name:'3v2 overlap drill expanded pitch'});
  await expanded.getByRole('button',{name:'Change scenario',exact:true}).click();await expanded.getByRole('button',{name:/Pass to A2/}).click();
  const initial=await drill.locator('#q32-a1').getAttribute('transform');await expanded.getByRole('button',{name:/EXECUTE SCENARIO/}).click();
  await page.waitForFunction(()=>document.querySelector('#q32-replay').disabled===false);assert.notEqual(await drill.locator('#q32-a1').getAttribute('transform'),initial);assert.match(await drill.locator('#q32-status').textContent(),/SECOND PASS COMPLETE/);
  await expanded.getByRole('button',{name:/Watch \/ Replay/}).click();await page.waitForFunction(()=>document.querySelector('#q32-play').disabled&&document.querySelector('#q32-replay').disabled);await page.waitForFunction(()=>document.querySelector('#q32-replay').disabled===false);
  // Choosing the other first receiver must select a different second receiver automatically.
  await expanded.getByRole('button',{name:'Change scenario',exact:true}).click();await expanded.getByRole('button',{name:/Pass to A3/}).click();assert.match(await drill.locator('#q32-plan-summary').textContent(),/Phase 2: pass to A2/);
  await expanded.getByRole('button',{name:/EXECUTE SCENARIO/}).click();await page.waitForFunction(()=>document.querySelector('#q32-replay').disabled===false);assert.match(await drill.locator('#q32-status').textContent(),/SECOND PASS COMPLETE/);
  // Change scenario must restore setup, so the source accepts new choices after a replay.
  await expanded.getByRole('button',{name:'Change scenario',exact:true}).click();await expanded.getByRole('button',{name:/Draw defenders outside/}).click();await expanded.getByRole('button',{name:/Keep & run/i}).first().click();
  await expanded.getByRole('button',{name:/EXECUTE SCENARIO/}).click();await page.waitForFunction(()=>document.querySelector('#q32-replay').disabled===false);assert.match(await drill.locator('#q32-status').textContent(),/SPACE|CONTACT/);
  const b=await expanded.locator('canvas').boundingBox();assert.ok(b&&b.width>100&&b.height>100);await expanded.getByRole('button',{name:'✕ Close',exact:true}).click();
  // Quiz uses real authenticated-page initialization and real playbook replay handlers.
  await page.locator('[data-rugby-iq-entry]').click();const iq=page.locator('.milele-iq');
  assert.equal(await iq.locator('[data-iq-submit]').isDisabled(),true);
  assert.equal(await iq.locator('[data-iq-feedback]').textContent(),'');
  for(let i=0;i<6;i++){
   const id=await iq.getAttribute('data-question');const choice=await page.evaluate(id=>window.MileleRugbyIQ.getQuestion(id).options.find(o=>!o.accepted).id,id);
   await iq.locator(`input[value="${choice}"]`).check();await iq.locator('[data-iq-submit]').click();assert.match(await iq.locator('[data-iq-feedback]').textContent(),/Reconsider this call/);
   assert.equal(await iq.locator('input:enabled').count(),0);
   if(i===0){
    const expected=await page.evaluate(({id,choice})=>{const q=window.MileleRugbyIQ.getQuestion(id),o=q.options.find(o=>o.id===choice);return {play:o.play,format:q.format,defense:q.defense,receiver:o.receiver};},{id,choice});
    await iq.locator('[data-iq-replay]').click();await page.waitForFunction(()=>document.querySelector('.milele-board').dataset.playback==='complete');
    for(const [key,value]of Object.entries(expected))assert.equal(await board.locator(`[data-${key}]`).inputValue(),value);
    await iq.locator('[data-iq-recommended]').click();await page.waitForFunction(()=>document.querySelector('.milele-board').dataset.playback==='complete');
   }
   await iq.locator('[data-iq-next]').click();
  }
  assert.match(await iq.locator('[data-iq-score]').textContent(),/0 \/ 6/);assert.equal(await iq.locator('[data-iq-results] li').count(),6);
  await iq.locator('[data-iq-restart]').click();
  for(let i=0;i<6;i++){
   const id=await iq.getAttribute('data-question'),choice=await page.evaluate(id=>window.MileleRugbyIQ.getQuestion(id).options.filter(o=>o.accepted).at(-1).id,id);
   await iq.locator(`input[value="${choice}"]`).check();await iq.locator('[data-iq-submit]').click();assert.match(await iq.locator('[data-iq-feedback]').textContent(),/Supported call/);await iq.locator('[data-iq-next]').click();
  }
  assert.match(await iq.locator('[data-iq-score]').textContent(),/6 \/ 6/);
  // Invalid quiz events must not alter the current simulation or start a new run.
  const previous=await board.locator('[data-play]').inputValue();await page.evaluate(()=>document.getElementById('quins-tactical-board').dispatchEvent(new CustomEvent('milele:scenario',{detail:{play:'missing',format:'5v5',watch:true}})));assert.equal(await board.locator('[data-play]').inputValue(),previous);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  for(const button of await board.locator('.milele-controls[aria-label="Playbook playback"] button').all())assert.ok((await button.boundingBox()).height>=44);
  // The SAQ entry works inside the same authenticated player fixture.
  await page.getByRole('link',{name:'Open the 21-day SAQ challenge'}).click();
  await page.waitForURL('**/rugby-saq.html');
  await page.locator('#saq-day-21').waitFor({state:'visible'});
  assert.equal(await page.locator('details.session').count(),21);
  const lastDay=page.locator('#saq-day-21');
  assert.equal(await lastDay.evaluate(el=>el.open),false);
  await lastDay.locator(':scope > summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await lastDay.evaluate(el=>el.open),true);
  const warriorOption=lastDay.locator('.warrior-option');
  assert.ok(await lastDay.getByRole('heading',{name:'Warm-up'}).isVisible());
  assert.equal(await warriorOption.evaluate(el=>el.open),false);
  await warriorOption.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await warriorOption.evaluate(el=>el.open),true);
  assert.match(await warriorOption.locator('ol').textContent(),/Warrior I .*Warrior II/);
  assert.match(await lastDay.locator('dt').nth(1).textContent(),/Balance · Single-leg stand/);
  assert.match(await lastDay.locator('dd').last().textContent(),/two controlled attempts each way/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.getByRole('link',{name:'Return to Rugby HQ'}).click();
  await page.waitForURL('**/rugby.html');
  assert.ok(await page.getByRole('link',{name:'Open the 21-day SAQ challenge'}).isVisible());
  assert.deepEqual(errors,[]);results.push({viewport,pass:true,checks:'eight complete original plays, real Three.js render and expansion, 3v4 counts, mirror, pause/resume, replay/cancellation, expanded 3v2 execute/replay/change scenario, no 2v3 placeholder, four academy lessons, eight decoded GIFs and poster/play/stop/close controls, six-question quiz scoring/lock/restart, chosen and supported replay handoffs'});await page.close();
 }}finally{await browser?.close();await new Promise(r=>server.close(r));}
 console.log(JSON.stringify({technicalUiOnly:true,realThreeJs:true,results},null,2));return results;
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});module.exports={run};
