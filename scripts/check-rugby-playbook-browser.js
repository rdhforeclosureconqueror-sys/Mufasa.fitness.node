'use strict';
// Local technical UI harness only. No production session or acceptance is fabricated.
const {chromium}=require('playwright'),express=require('express'),assert=require('node:assert/strict'),path=require('node:path');
async function run(){
 const app=express();app.use(express.static(path.resolve(__dirname,'../public')));const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 let browser;const results=[];
 try{browser=await chromium.launch({headless:true,executablePath:process.env.RUGBY_BROWSER||undefined,args:['--no-sandbox']});for(const viewport of [{width:1280,height:900},{width:390,height:844},{width:844,height:390}]){
  const page=await browser.newPage({viewport,reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/auth-navigation.js',route=>route.fulfill({contentType:'application/javascript',body:'window.AuthNavigation={requireUser:async()=>({ok:true,user:{name:"Local UI test"}})};'}));
  await page.route('**/rugby-records.js',route=>route.fulfill({body:''}));await page.route('**/rugby-checkin.js',route=>route.fulfill({body:''}));await page.route('**/rugby-diagnostics.js',route=>route.fulfill({body:''}));
  await page.route('**/rugby-threejs-existing-drills.js',route=>route.fulfill({body:''}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/rugby-player.html');await page.locator('#quins-module-mf>summary').click();await page.locator('.milele-board [data-play]').waitFor({state:'visible'});
  assert.equal(await page.locator('.milele-board [data-play] option').count(),8);
  for(const id of ['m01','m02','m03','m04','m05','m06','m07','m08']){
   await page.selectOption('.milele-board [data-play]',id);await page.selectOption('.milele-board [data-defense]','rush');await page.locator('.milele-board [data-next]').click();await page.locator('.milele-board [data-next]').click();await page.locator('.milele-board [data-next]').click();
   await page.waitForFunction(()=>document.querySelector('.milele-board [data-stage]').textContent.startsWith('4 /'));
   await page.locator('.milele-board [data-reset]').click();assert.match(await page.locator('.milele-board [data-stage]').textContent(),/^1 \/ 5/);
  }
  await page.selectOption('.milele-board [data-play]','m03');await page.selectOption('.milele-board [data-format]','3v4');assert.equal(await page.locator('.milele-board [data-defense-pieces] circle').count(),4);
  const before=await page.locator('.milele-board [data-attack] circle').first().getAttribute('cy');await page.locator('.milele-board [data-mirror]').check();assert.notEqual(await page.locator('.milele-board [data-attack] circle').first().getAttribute('cy'),before);
  await page.locator('.milele-board [data-watch]').click();await page.waitForFunction(()=>document.querySelector('.milele-board [data-stage]').textContent.startsWith('2 /'));await page.locator('.milele-board [data-pause]').click();const paused=await page.locator('.milele-board [data-stage]').textContent();await page.waitForTimeout(1150);assert.equal(await page.locator('.milele-board [data-stage]').textContent(),paused);
  await page.locator('.milele-board [data-reset]').click();await page.locator('.milele-board [data-watch]').click();await page.selectOption('.milele-board [data-play]','m08');await page.waitForTimeout(1150);assert.match(await page.locator('.milele-board [data-stage]').textContent(),/^1 \/ 5/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  for(const button of await page.locator('.milele-controls button').all())assert.ok((await button.boundingBox()).height>=44);
  assert.deepEqual(errors,[]);results.push({viewport,pass:true,checks:'eight plays, 3v4 counts, mirror, ball reception, reset, pause, cancellation, width and touch targets'});await page.close();
 }}finally{await browser?.close();await new Promise(r=>server.close(r));}
 console.log(JSON.stringify({technicalUiOnly:true,results},null,2));return results;
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});module.exports={run};
