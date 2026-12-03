'use strict';
// Real DOM + real local HTTP + disposable file storage. Never production records.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const env={NODE_ENV:'test',AUTH_TOKEN_SECRET:'rugby-baseline-isolated-secret-32-characters',PILOT_LOGIN_PASSWORD:'isolated-rugby-admin-password',LOGIN_SEED_EMAIL:'rugby-admin@example.invalid',RESEND_API_KEY:''};
const previous=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
const {createWorldBridgeApp}=require('../world-bridge-server');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rugby-baseline-'));
let server,browser,firstFailure=null,stepId='setup';const checks=[];
const originalFetch=global.fetch;
async function step(id,fn){stepId=id;await fn();checks.push({id,status:'PASS_LOCAL_BROWSER'});}
(async()=>{try{
 server=createWorldBridgeApp({dataDir:dir}).listen(0,'127.0.0.1');
 await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
 const base='http://127.0.0.1:'+server.address().port;
 // Deny external server-side delivery/provider calls, even if a host has credentials.
 global.fetch=(url,options)=>{if(new URL(String(url)).origin!==base)throw Error('External network disabled in isolated acceptance');return originalFetch(url,options);};
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await context.addInitScript(origin=>{window.MAAT_BACKEND_ORIGIN=origin;},base);
 await context.route('**/*',async route=>{
  if(new URL(route.request().url()).origin!==base)return route.abort();
  if(new URL(route.request().url()).pathname==='/runtime-config.js'){
   const response=await route.fetch();return route.fulfill({response,body:(await response.text()).replaceAll('https://mufasa-fitness-node.onrender.com',base),contentType:'application/javascript'});
  }
  return route.continue();
 });
 const page=await context.newPage(),email='rugby-'+crypto.randomBytes(8).toString('hex')+'@example.invalid',password=crypto.randomBytes(18).toString('hex');
 await step('public-entry-to-sign-in',async()=>{
  await page.goto(base+'/rugby.html?utm_source=nfc&utm_campaign=rugby_baseline');
  await page.getByRole('link',{name:'Start my baseline',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/login.html');
  assert.equal(new URL(new URL(page.url()).searchParams.get('returnTo'),base).searchParams.get('utm_campaign'),'rugby_baseline');
 });
 await step('registration-returns-to-rugby',async()=>{
  await page.locator('#mode').click();await page.locator('#name').fill('Isolated Rugby Athlete');await page.locator('#email').fill(email);await page.locator('#password').fill(password);await page.locator('#submit').click();
  await page.waitForURL(u=>u.pathname==='/rugby-assessments.html',{timeout:15000});
  assert.equal(new URL(page.url()).searchParams.get('utm_campaign'),'rugby_baseline');
  await page.locator('#workspace').waitFor({state:'visible',timeout:15000});
  assert.match(await page.locator('#baseline-status').innerText(),/No structured assessments/);
  assert.equal(await page.locator('#configuration').isVisible(),false);
 });
 let savedId,token;
 await step('record-save-and-server-readback',async()=>{
  await page.locator('#capture-protocol').selectOption('sprint_10m');await page.locator('#capture-value').fill('2.10');await page.locator('#capture-pain').selectOption('no');await page.locator('#capture-notes').fill('Isolated fixture: standing start, dry grass, stopwatch.');
  await page.locator('#save-capture').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('saved and read back'));
  token=await page.evaluate(()=>window.AuthStateRuntime.getAuthToken());
  const response=await fetch(base+'/api/me/rugby/assessment-records',{headers:{authorization:'Bearer '+token}});assert.equal(response.status,200);
  const records=(await response.json()).data;assert.equal(records.length,1);assert.equal(records[0].value,2.1);assert.equal(records[0].source,'athlete_self_report');assert.equal(records[0].independentlyVerified,false);savedId=records[0].id;
 });
 await step('reload-preserves-baseline',async()=>{
  await page.reload();await page.locator('#workspace').waitFor({state:'visible'});
  assert.match(await page.locator('#capture-history').innerText(),/2.1 seconds/);
  assert.match(await page.locator('#baseline-status').innerText(),/1 current assessment/);
  await page.locator('#reload-capture').click();await page.waitForFunction(()=>document.querySelector('#baseline-status').textContent.includes('1 current assessment'));
  const response=await fetch(base+'/api/me/rugby/assessment-records',{headers:{authorization:'Bearer '+token}});const records=(await response.json()).data;assert.equal(records.length,1);assert.equal(records[0].id,savedId);
 });
 await step('member-cannot-read-admin-athlete-records',async()=>{
  const response=await fetch(base+'/api/admin/rugby/athletes/not-my-account/assessment-records',{headers:{authorization:'Bearer '+token}});assert.equal(response.status,403);
 });
 await step('reload-error-and-retry',async()=>{
  await page.route('**/api/me/rugby/assessment-records',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,error:{message:'Isolated readback unavailable'}})}));
  await page.locator('#reload-capture').click();await page.waitForFunction(()=>document.querySelector('#baseline-status').textContent.includes('could not be checked'));
  await page.unroute('**/api/me/rugby/assessment-records');await page.locator('#reload-capture').click();await page.waitForFunction(()=>document.querySelector('#baseline-status').textContent.includes('1 current assessment'));
  assert.match(await page.locator('#status').innerText(),/Saved results reloaded/);
 });
 await step('return-to-dashboard-and-assessments',async()=>{
  await page.getByRole('link',{name:'Return to my Rugby HQ',exact:true}).click();await page.locator('#dashboard').waitFor({state:'visible'});
  assert.equal(new URL(page.url()).searchParams.get('utm_campaign'),'rugby_baseline');
  await page.getByRole('link',{name:'Open my baseline assessments',exact:true}).click();await page.locator('#workspace').waitFor({state:'visible'});
  assert.match(await page.locator('#baseline-status').innerText(),/1 current assessment/);
 });
 await step('signed-out-login-restores-exact-destination',async()=>{
  const returning=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await returning.addInitScript(origin=>{window.MAAT_BACKEND_ORIGIN=origin;},base);
  await returning.route('**/*',async route=>{
   if(new URL(route.request().url()).origin!==base)return route.abort();
   if(new URL(route.request().url()).pathname==='/runtime-config.js'){const response=await route.fetch();return route.fulfill({response,body:(await response.text()).replaceAll('https://mufasa-fitness-node.onrender.com',base),contentType:'application/javascript'});}
   return route.continue();
  });
  const login=await returning.newPage();await login.goto(base+'/rugby-player.html?utm_source=nfc#baseline-title');await login.waitForURL(u=>u.pathname==='/login.html');
  assert.equal(new URL(login.url()).searchParams.get('returnTo'),'/rugby-player.html?utm_source=nfc#baseline-title');
  await login.locator('#email').fill(email);await login.locator('#password').fill(password);await login.locator('#submit').click();await login.locator('#dashboard').waitFor({state:'visible'});
  assert.equal(new URL(login.url()).hash,'#baseline-title');
  await login.waitForFunction(()=>document.querySelector('#profile-readiness').textContent.includes('There is no saved check-in.'));
  assert.match(await login.locator('#profile-readiness').innerText(),/^Hold/);
  await returning.close();
 });
 await step('mobile-and-desktop-layout-bounds',async()=>{
  for(const width of [390,1280]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Assessment layout overflow at '+width);}
 });
 if(process.env.RUGBY_BASELINE_SCREENSHOT){await page.setViewportSize({width:390,height:844});await page.screenshot({path:process.env.RUGBY_BASELINE_SCREENSHOT,fullPage:true});}
 }catch(error){firstFailure={id:stepId,message:String(error.message)};process.exitCode=1;}
 finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));global.fetch=originalFetch;fs.rmSync(dir,{recursive:true,force:true});for(const[k,v]of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;
  console.log(JSON.stringify({kind:'RugbyBaselineJourneyAcceptance',mode:'ISOLATED_LOCAL_BROWSER',checks,firstFailure,productionVerified:false,physicalDeviceVerified:false,humanAcceptance:false},null,2));}
})();
