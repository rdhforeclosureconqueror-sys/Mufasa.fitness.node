'use strict';
// Real browser and full application, disposable accounts/storage, no production writes or external providers.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const env={NODE_ENV:'test',PILOT_LOGIN_PASSWORD:'fitness-isolated-password',LOGIN_SEED_EMAIL:'fitness-isolated-admin@example.invalid',MEMBERSHIP_GATE_TEST_ENFORCED:'true',AUTH_TOKEN_SECRET:'fitness-browser-isolated-32-character-secret',RESEND_API_KEY:''};
const previous=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
const {createWorldBridgeApp}=require('../world-bridge-server');const {createUserStore}=require('../src/repositories/userStore');const {createUserDataService}=require('../src/services/userDataService');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fitness-f1-browser-')),originalFetch=global.fetch,checks=[];
let server,browser,stepName='setup',firstFailure=null;
async function step(name,fn){stepName=name;await fn();checks.push({name,status:'PASS_LOCAL_BROWSER'});}
(async()=>{try{
 server=createWorldBridgeApp({dataDir:dir}).listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));const base='http://127.0.0.1:'+server.address().port;
 global.fetch=(url,options)=>{if(new URL(String(url)).origin!==base)throw Error('External calls disabled in isolated acceptance');return originalFetch(url,options);};
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 async function api(route,token,body,method){const r=await fetch(base+route,{method:method||(body?'POST':'GET'),headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,body:await r.json()};}
 async function register(){const email=crypto.randomUUID()+'@example.invalid',password=crypto.randomBytes(18).toString('hex'),r=await api('/api/auth/register',null,{name:'Isolated Fitness Member',email,password});assert.equal(r.status,200);return{...r.body,email,password};}
 const owner=await register(),other=await register(),store=createUserStore({userDir:path.join(dir,'users')}),endpoint='/api/me/independent-workouts';
 const context=await browser.newContext({viewport:{width:390,height:844},locale:'en-US',timezoneId:'America/Chicago',serviceWorkers:'block'});
 await context.addInitScript(origin=>{window.MAAT_BACKEND_ORIGIN=origin;},base);
 await context.route('**/*',async route=>{
  if(new URL(route.request().url()).origin!==base)return route.abort();
  if(new URL(route.request().url()).pathname==='/runtime-config.js'){const response=await route.fetch();return route.fulfill({response,body:(await response.text()).replaceAll('https://mufasa-fitness-node.onrender.com',base),contentType:'application/javascript'});}
  return route.continue();
 });
 const page=await context.newPage();page.setDefaultTimeout(15000);
 async function homeReady(){await page.locator('#overview-status').filter({hasText:/results updated|No independent workouts/}).waitFor();await page.locator('#program-status').filter({hasText:/No assigned program|An assigned program/}).waitFor();await page.locator('#history-status').filter({hasText:/Showing|No saved independent/}).waitFor();}
 await step('F1-02-signed-out-and-real-login-preserve-safe-destination',async()=>{
  await page.goto(base+'/fitness.html?from=%2F%2Fevil.example#fitness-main');await page.locator('#auth-status').filter({hasText:'Sign in to see'}).waitFor();assert.equal(await page.locator('#fitness-workspace').isHidden(),true);assert.equal(await page.locator('.metric').count(),0);
  const href=await page.locator('#access-link').getAttribute('href');assert.equal(new URL(href,base).searchParams.get('returnTo'),'/fitness.html?from=%2F%2Fevil.example#fitness-main');
  await page.locator('#access-link').click();await page.locator('#email').fill(owner.email);await page.locator('#password').fill(owner.password);await page.locator('#submit').click();await page.waitForURL(url=>url.pathname==='/fitness.html');assert.equal(new URL(page.url()).origin,base);assert.equal(new URL(page.url()).hash,'#fitness-main');
 });
 await step('F1-02-new-registration-keeps-fitness-return-without-enrolling',async()=>{
  const signup=await browser.newContext({serviceWorkers:'block'});await signup.addInitScript(origin=>{window.MAAT_BACKEND_ORIGIN=origin;},base);
  await signup.route('**/*',async route=>{if(new URL(route.request().url()).origin!==base)return route.abort();if(new URL(route.request().url()).pathname==='/runtime-config.js'){const response=await route.fetch();return route.fulfill({response,body:(await response.text()).replaceAll('https://mufasa-fitness-node.onrender.com',base),contentType:'application/javascript'});}return route.continue();});
  const screen=await signup.newPage();await screen.goto(base+'/login.html?returnTo=%2Ffitness.html%3Ffrom%3Dcommunity');await screen.locator('#mode').click();await screen.locator('#name').fill('New isolated fitness member');await screen.locator('#email').fill(crypto.randomUUID()+'@example.invalid');await screen.locator('#password').fill(crypto.randomBytes(18).toString('hex'));await screen.locator('#submit').click();await screen.waitForURL(url=>url.pathname==='/fitness.html');assert.equal(new URL(screen.url()).searchParams.get('from'),'community');await screen.locator('#overview-status').filter({hasText:'accepted, unexpired trial'}).waitFor();const user=await screen.evaluate(()=>window.AuthStateRuntime.getCanonicalAuthState().user);assert.equal(store.loadUser(user.id||user.userId).trialAccess,undefined);await signup.close();
 });
 await step('F1-03-locked-access-is-explicit-and-does-not-enroll',async()=>{
  await page.locator('#overview-status').filter({hasText:'accepted, unexpired trial'}).waitFor();assert.equal(await page.locator('.metric').count(),0);assert.equal(await page.locator('#access-link').getAttribute('href'),'/trial.html?returnTo=%2Ffitness.html');assert.equal(store.loadUser(owner.user.id).trialAccess,undefined);
  assert.equal((await api('/api/me/trial-access/accept',owner.token,{accepted:true})).status,200);assert.equal((await api('/api/me/trial-access/accept',other.token,{accepted:true})).status,200);await page.reload();await homeReady();
 });
 await step('F1-01-community-entry-and-F1-09-empty-independent-state',async()=>{
  assert.match(await page.locator('#program-status').textContent(),/No assigned program/);assert.equal(await page.locator('#program-link').isHidden(),true);assert.equal(await page.locator('#overview-results dd').first().textContent(),'0');assert.equal(store.loadUser(owner.user.id).program,undefined);
  assert.equal((await api('/api/me/residential-wellness',owner.token,{communicationConsent:true,interests:['general_wellness']},'PUT')).status,200);
  await page.goto(base+'/community-hub.html');await page.locator('a[href="/fitness.html"]').waitFor();assert.equal(await page.locator('a[href="/mindfulness.html"]').count()>0,true);await page.locator('a[href="/fitness.html"]').click();await homeReady();
 });
 let key;
 await step('F1-04-journal-review-and-F1-06-lost-response-safe-retry',async()=>{
  await page.locator('#journal-link').click();await page.locator('#auth-message').filter({hasText:'Signed in.'}).waitFor();assert.equal(await page.locator('#return-link').getAttribute('href'),'/fitness.html');
  await page.locator('#workout-title').fill('F1 saved workout');await page.locator('#workout-text').fill('Bench press | 6 x 10 | 38 lb\npushup | 3 x 10\nF1 timed movement | 3 x 20 s');await page.locator('#import-text').click();
  await page.getByRole('spinbutton',{name:'Meters, exercise 3, set 1',exact:true}).fill('1000');await page.locator('#review').click();await page.locator('#review-panel').waitFor({state:'visible'});await page.getByRole('checkbox',{name:/Keep.*F1 timed movement/}).check();
  let lose=true;await page.route('**/api/me/independent-workouts',async route=>{if(route.request().method()!=='POST')return route.continue();const payload=route.request().postDataJSON();key||=payload.idempotencyKey;assert.equal(payload.idempotencyKey,key);if(lose){lose=false;const response=await route.fetch();assert.equal(response.status(),201);return route.abort();}return route.continue();});
  await page.locator('#save').click();await page.getByRole('button',{name:'Retry save',exact:true}).waitFor();assert.equal((await api(endpoint,owner.token)).body.data.total,1);
  await page.reload();await page.getByRole('button',{name:'Retry save',exact:true}).waitFor();await page.locator('#save').click();await page.getByRole('button',{name:'Workout saved',exact:true}).waitFor();assert.equal((await api(endpoint,owner.token)).body.data.total,1);assert.equal(await page.locator('#progress-link').getAttribute('href'),'/fitness.html');await page.locator('#return-link').click();await homeReady();
 });
 await step('F1-05-exact-metrics-F1-08-period-and-refresh-readback',async()=>{
  assert.deepEqual(await page.locator('#overview-results dd').allTextContents(),['1','12','90','1,034.19','60','1,000']);assert.match(await page.locator('#overview-results h3').textContent(),/America\/Chicago · 28 days/);assert.match(await page.locator('#selected-day h3').textContent(),/Selected day/);assert.match(await page.locator('#recent-workouts').textContent(),/F1 saved workout/);
  const before=store.loadUser(owner.user.id);await page.reload();await homeReady();await page.locator('#refresh').click();await homeReady();const after=store.loadUser(owner.user.id);for(const field of ['workoutTracking','events','latestRewardSummary','program','trialAccess'])assert.deepEqual(after[field],before[field]);
  const date=await page.locator('#period-date').inputValue(),prior=new Date(Date.parse(date+'T12:00:00Z')-29*86400000).toISOString().slice(0,10);await page.locator('#period-date').fill(prior);await page.locator('#refresh').click();await homeReady();assert.equal(await page.locator('#overview-results dd').first().textContent(),'0');assert.match(await page.locator('#recent-workouts').textContent(),/F1 saved workout/);await page.locator('#period-date').fill(date);await page.locator('#refresh').click();await homeReady();
 });
 await step('F1-08-error-is-not-zero-optional-program-failure-and-retry',async()=>{
  await page.route('**/api/me/independent-workouts/insights?**',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{message:'Isolated overview outage'}})}));
  await page.locator('#refresh').click();await page.locator('#overview-status').filter({hasText:'Unavailable:'}).waitFor();assert.equal(await page.locator('#overview-results dd').count(),0);assert.match(await page.locator('#recent-workouts').textContent(),/F1 saved workout/);await page.unroute('**/api/me/independent-workouts/insights?**');
  await page.route('**/api/programs/current',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{message:'Isolated program outage'}})}));await page.locator('#refresh').click();await page.locator('#program-status').filter({hasText:'Unavailable:'}).waitFor();await page.locator('#overview-status').filter({hasText:'results updated'}).waitFor();assert.equal(await page.locator('#overview-results dd').first().textContent(),'1');await page.unroute('**/api/programs/current');await page.route('**/api/programs/current',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:{}})}));await page.locator('#refresh').click();await page.locator('#program-status').filter({hasText:'could not be confirmed'}).waitFor();assert.equal(await page.locator('#program-link').isHidden(),true);await page.unroute('**/api/programs/current');await page.locator('#refresh').click();await homeReady();
 });
 await step('F1-10-fitness-library-return-and-nested-journal-origin',async()=>{
  await page.locator('#movement-link').click();assert.equal(await page.locator('#return-link').getAttribute('href'),'/fitness.html');await page.locator('#return-link').click();await homeReady();
  await page.locator('#journal-link').click();await page.locator('#insights-status').filter({hasText:'Overview updated'}).waitFor();const groups=page.locator('#training-insights').getByText('Muscle groups and movement patterns',{exact:true});await groups.click();
  const muscleView=page.locator('#training-insights .workout-anatomy-panel');
  await muscleView.locator('summary').click();
  const embedded=muscleView.frameLocator('iframe');
  await embedded.locator('#models figure[data-model=neutral-female] [aria-label*="pectoralis_major"][aria-label*="primary"]').first().waitFor({state:'attached'});
  assert.equal(await embedded.locator('#model').inputValue(),'neutral-female');
  await page.locator('#training-insights summary').filter({hasText:'Exercise performance history'}).click();await page.getByRole('link',{name:'View exercise anatomy',exact:true}).first().click();assert.equal(await page.locator('#return-link').getAttribute('href'),'/independent-workouts.html?from=fitness-home');await page.locator('#return-link').click();assert.equal(await page.locator('#return-link').getAttribute('href'),'/fitness.html');await page.locator('#return-link').click();await homeReady();
  for(const [from,destination]of [['rugby','/rugby-player.html'],['community','/community-hub.html'],['fitness','/dashboard.html'],['pocketpt','/workout.html'],['//evil.example','/dashboard.html'],['constructor','/dashboard.html'],['__proto__','/dashboard.html']]){await page.goto(base+'/independent-workouts.html?from='+encodeURIComponent(from));assert.equal(await page.locator('#return-link').getAttribute('href'),destination);}
  await page.goto(base+'/fitness.html');await homeReady();
 });
 await step('F1-09-actual-assignment-is-distinct-from-independent-counts',async()=>{
  createUserDataService({userStore:store}).assignProgram({userId:owner.user.id,actorUserId:'isolated-coach',source:'isolated-acceptance',program:{goal:'strength',daysPerWeek:3,durationWeeks:4}});
  await page.locator('#refresh').click();await homeReady();assert.equal(await page.locator('#program-link').isVisible(),true);assert.equal(await page.locator('#overview-results dd').first().textContent(),'1');assert.match(await page.locator('#program-status').textContent(),/prescribed sessions are separate/);
 });
 await step('F1-02-expired-response-clears-all-private-sections',async()=>{
  await page.route('**/api/me/independent-workouts/insights?**',route=>route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:{message:'Isolated expired session'}})}));await page.locator('#refresh').click();await page.locator('#auth-status').filter({hasText:'session expired'}).waitFor();assert.equal(await page.locator('#fitness-workspace').isHidden(),true);assert.equal(await page.locator('.metric').count(),0);assert.equal(await page.locator('#recent-workouts').textContent(),'');await page.unroute('**/api/me/independent-workouts/insights?**');await page.reload();await homeReady();
 });
 await step('F1-12-mobile-desktop-layout-and-focus',async()=>{
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'overflow at '+width);}
  await page.locator('#refresh').focus();assert.equal(await page.locator('#refresh').evaluate(node=>node===document.activeElement),true);assert.equal(await page.locator('#period-date').getAttribute('required'),'');
  if(process.env.FITNESS_F1_SCREENSHOT)await page.screenshot({path:process.env.FITNESS_F1_SCREENSHOT,fullPage:true});
 });
 await step('F1-07-account-switch-and-signout-ignore-late-old-owner-response',async()=>{
  let release,started;const gate=new Promise(resolve=>{release=resolve;}),seen=new Promise(resolve=>{started=resolve;});let once=true;
  await page.route('**/api/me/independent-workouts/insights?**',async route=>{if(!once)return route.continue();once=false;const response=await route.fetch();started();await gate;try{await route.fulfill({response});}catch{/* Account change aborted this old-owner request. */}});
  await page.locator('#refresh').click();await seen;await page.evaluate(account=>window.AuthStateRuntime.setCanonicalAuthState({token:account.token,user:account.user}),other);assert.equal(await page.locator('#recent-workouts').textContent(),'');release();await homeReady();assert.equal(await page.locator('#overview-results dd').first().textContent(),'0');assert.doesNotMatch(await page.locator('#recent-workouts').textContent(),/F1 saved workout/);assert.equal(await page.locator('#program-link').isHidden(),true);
  await page.evaluate(()=>window.AuthStateRuntime.setCanonicalAuthState({token:null,user:null}));assert.equal(await page.locator('#fitness-workspace').isHidden(),true);assert.equal(await page.locator('.metric').count(),0);assert.equal(await page.locator('#recent-workouts').textContent(),'');assert.equal((await api(endpoint,owner.token)).body.data.total,1);assert.equal((await api(endpoint,other.token)).body.data.total,0);
 });
 await context.close();
}catch(error){firstFailure={step:stepName,message:error.message};process.exitCode=1;}
finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));global.fetch=originalFetch;fs.rmSync(dir,{recursive:true,force:true});for(const[k,v]of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;console.log(JSON.stringify({kind:'FitnessF1BrowserAcceptance',checks,firstFailure,productionVerified:false,physicalDeviceVerified:false,humanAcceptance:false},null,2));}
})();
