'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const settings={NODE_ENV:'test',ENABLE_MOTION_LAB:'true',ENABLE_MARKETING_PREPARATION_INTAKE:'true',ENABLE_MARKETING_SCOUT_PREPARATION:'true',AUTH_TOKEN_SECRET:'workspace-browser-isolated-secret-32-characters',LOGIN_SEED_EMAIL:'workspace-admin@example.invalid',PILOT_LOGIN_PASSWORD:'isolated-workspace-password',AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:'pilot_admin',RESEND_API_KEY:''};const old=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
const {createWorldBridgeApp}=require('../world-bridge-server');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workspace-browser-'));let browser,server,base;const checks=[];
async function step(id,fn){await fn();checks.push({id,status:'PASS_ISOLATED_BROWSER'});}
(async()=>{try{
 server=createWorldBridgeApp({dataDir:dir}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));base='http://127.0.0.1:'+server.address().port;
 async function api(route,body){const r=await fetch(base+route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});assert.ok(r.ok,route);return r.json();}
 const admin=await api('/api/auth/login',{email:settings.LOGIN_SEED_EMAIL,password:settings.PILOT_LOGIN_PASSWORD});const member=await api('/api/auth/register',{name:'Workspace Member',email:crypto.randomUUID()+'@example.invalid',password:crypto.randomBytes(18).toString('hex')});
 const enrollment=await fetch(base+'/api/me/residential-wellness',{method:'PUT',headers:{authorization:'Bearer '+admin.token,'content-type':'application/json'},body:JSON.stringify({communicationConsent:true,interests:['general_wellness']})});assert.equal(enrollment.status,200); // Disposable fixture: customer navigation respects actual onboarding.

 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await c.addInitScript(origin=>{window.MAAT_BACKEND_ORIGIN=origin;},base);
 await c.route('**/*',async route=>{if(new URL(route.request().url()).origin!==base)return route.abort();if(new URL(route.request().url()).pathname==='/runtime-config.js'||new URL(route.request().url()).pathname.endsWith('.html')){const response=await route.fetch();return route.fulfill({response,body:(await response.text()).replaceAll('https://mufasa-fitness-node.onrender.com',base),contentType:new URL(route.request().url()).pathname.endsWith('.html')?'text/html':'application/javascript'});}return route.continue();});
 const page=await c.newPage();await page.goto(base+'/admin-home.html');
 await step('anonymous-directory-hidden',async()=>{await page.getByRole('link',{name:'Sign in',exact:true}).waitFor();assert.equal(await page.locator('#admin-directory').isVisible(),false);});
 await step('real-login-and-searchable-directory',async()=>{await page.getByRole('link',{name:'Sign in',exact:true}).click();await page.locator('#email').fill(settings.LOGIN_SEED_EMAIL);await page.locator('#password').fill(settings.PILOT_LOGIN_PASSWORD);await page.locator('#submit').click();await page.locator('#admin-directory').waitFor();assert.ok(await page.locator('.admin-tool-card').count()>=20);await page.locator('#admin-search').fill('athlete');assert.ok(await page.locator('.admin-tool-card').count()>0);assert.ok(await page.locator('.admin-tool-card').count()<23);await page.locator('#admin-search').fill('no-such-tool-here');assert.equal(await page.locator('.admin-tool-card').count(),0);await page.locator('#admin-search').fill('');await page.locator('#admin-category').selectOption('Rugby');assert.equal(await page.locator('.admin-tool-card').count(),6);assert.equal(await page.getByRole('link',{name:/Rugby club account setup/}).count(),1);});
 await step('marketing-owner-assignment-real-browser',async()=>{
  const mission=await c.newPage();
  try{
   await mission.addInitScript(token=>sessionStorage.setItem('maatAuthToken',token),admin.token);
   await mission.route('**/command-center.html',async route=>{const headers={...route.request().headers(),authorization:'Bearer '+admin.token};const response=await route.fetch({headers});assert.equal(response.status(),200);await route.fulfill({response,body:(await response.text()).replaceAll('https://mufasa-fitness-node.onrender.com',base),contentType:'text/html'});});
   await mission.goto(base+'/command-center.html');
   await mission.locator('[data-view="missions"]').click();
   await mission.locator('#marketingAssignmentPanel').waitFor();
   await mission.locator('#marketingObjective').fill('Synthetic browser preparation only');
   let first=true;
   await mission.route('**/api/admin/business-os/command/assignments',async route=>{
    if(!first)return route.continue();
    first=false;
    await route.fetch();
    await route.abort();
   });
   await mission.locator('#marketingSubmit').click();
   await mission.waitForFunction(()=>document.querySelector('#marketingAssignmentStatus').textContent.includes('not confirmed'));
   await mission.reload();
   await mission.locator('[data-view="missions"]').click();
   await mission.locator('#marketingAssignmentPanel').waitFor();
   assert.equal(await mission.locator('#marketingObjective').inputValue(),'Synthetic browser preparation only');
   await mission.locator('#marketingSubmit').click();
   await mission.waitForFunction(()=>document.querySelector('#marketingAssignmentStatus').textContent.includes('Assignment saved'));
   await mission.waitForFunction(()=>document.querySelectorAll('#kanban [data-work]').length===1);
   await mission.locator('#scoutOwnerPanel').waitFor();
   await mission.waitForFunction(()=>document.querySelectorAll('#scoutWorkSelect option').length===2&&!document.querySelector('#scoutWorkSelect').disabled);
   const workId=await mission.locator('#scoutWorkSelect option').nth(1).getAttribute('value');
   await mission.locator('#scoutWorkSelect').selectOption(workId);
   assert.equal(await mission.locator('#scoutAuthorize').isDisabled(),true);
   assert.equal(await mission.locator('#scoutPrepare').isDisabled(),true);
   await mission.locator('#scoutApproveConsent').check();
   await mission.locator('#scoutAuthorize').click();
   await mission.waitForFunction(()=>document.querySelector('#scoutWorkDetails').textContent.includes('Authority: AUTHORIZED')&&!document.querySelector('#scoutPrepare').disabled);
   let dropPreparation=true;
   await mission.route('**/api/admin/business-os/command/scout/prepare',async route=>{
    if(!dropPreparation)return route.continue();
    dropPreparation=false;const response=await route.fetch();assert.equal(response.status(),201);await route.abort();
   });
   await mission.locator('#scoutPrepare').click();
   await mission.waitForFunction(()=>document.querySelector('#scoutFindings').textContent.includes('INSUFFICIENT EVIDENCE'));
   assert.equal(await mission.locator('#scoutPrepare').isDisabled(),true);
   await mission.reload();
   await mission.locator('[data-view="missions"]').click();
   await mission.waitForFunction(()=>document.querySelectorAll('#scoutWorkSelect option').length===2&&!document.querySelector('#scoutWorkSelect').disabled);
   await mission.locator('#scoutWorkSelect').selectOption(workId);
   assert.match(await mission.locator('#scoutFindings').textContent(),/No verified market observations supplied/);
   assert.equal(await mission.locator('#scoutPrepare').isDisabled(),true);
   await mission.locator('#scoutRevoke').click();
   await mission.waitForFunction(()=>document.querySelector('#scoutWorkDetails').textContent.includes('Authority: REVOKED'));
   assert.match(await mission.locator('#scoutFindings').textContent(),/INSUFFICIENT EVIDENCE/);
   assert.equal(await mission.locator('#scoutAuthorize').isDisabled(),true);
   // Hold a real readback in flight. Persisted findings remain visibly labelled,
   // but none of the mutation controls can be used until a successful read.
   let releaseRead,readStarted;
   const readGate=new Promise(resolve=>{releaseRead=resolve});
   const started=new Promise(resolve=>{readStarted=resolve});
   await mission.route('**/api/admin/business-os/command/scout',async route=>{readStarted();await readGate;await route.continue()});
   try{
    await mission.locator('#scoutRefresh').click();
    await started;
    assert.match(await mission.locator('#scoutReadStatus').textContent(),/last observed/);
    assert.match(await mission.locator('#scoutFindings').textContent(),/INSUFFICIENT EVIDENCE/);
    for(const id of ['scoutAuthorize','scoutPrepare','scoutRevoke'])assert.equal(await mission.locator('#'+id).isDisabled(),true);
   }finally{releaseRead()}
   await mission.waitForFunction(()=>document.querySelector('#scoutReadStatus').textContent.startsWith('Observed '));
   await mission.unroute('**/api/admin/business-os/command/scout');
   await mission.route('**/api/admin/business-os/command/scout',route=>route.abort());
   await mission.locator('#scoutRefresh').click();
   await mission.waitForFunction(()=>document.querySelector('#scoutOwnerStatus').textContent.includes('readback unavailable'));
   assert.equal(await mission.locator('#scoutPrepare').isDisabled(),true);
   assert.equal(await mission.locator('#scoutRevoke').isDisabled(),true);
   assert.equal(await mission.locator('#scoutFindings').textContent(),'');
   await mission.unroute('**/api/admin/business-os/command/scout');
   await mission.locator('#scoutRefresh').click();
   await mission.waitForFunction(()=>!document.querySelector('#scoutWorkSelect').disabled);
   await mission.locator('#scoutWorkSelect').selectOption(workId);
   await mission.evaluate(token=>AuthStateRuntime.setCanonicalAuthState({token,user:{id:'different-owner',role:'super_admin',roles:['super_admin']}},{reason:'isolated-account-switch'}),member.token);
   await mission.waitForFunction(()=>document.querySelector('#scoutOwnerPanel').hidden);
   assert.equal(await mission.locator('#scoutAuthorize').isDisabled(),true);
  }finally{await mission.close();}
 });
 await step('admin-review-has-directory-return',async()=>{await page.getByRole('link',{name:/Athlete evidence review/}).click();await page.locator('.workspace-switch').waitFor();await page.locator('.workspace-switch').getByRole('link',{name:'Admin Home'}).click();await page.locator('#admin-directory').waitFor();});
 await step('customer-switch-hides-admin-and-floating-debug',async()=>{await page.locator('.workspace-switch').getByRole('link',{name:'Customer view',exact:true}).click();await page.locator('.workspace-switch').waitFor();assert.equal(await page.locator('#ownerFitnessLinks').isVisible(),false);assert.equal(await page.locator('#debugBtn').isVisible(),false);await page.evaluate(()=>{if(!document.getElementById('pocketptMirrorDebugLauncher')){const b=document.createElement('button');b.id='pocketptMirrorDebugLauncher';b.textContent='Debug';document.body.append(b);}});assert.equal(await page.locator('#pocketptMirrorDebugLauncher').isVisible(),false);assert.equal(await page.evaluate(()=>AuthStateRuntime.getCanonicalAuthState().user.id),admin.user.id);});
 await step('rugby-and-fitness-customer-links-preserved',async()=>{for(const url of ['/rugby-player.html','/fitness.html','/independent-workouts.html?from=fitness-home']){await page.goto(base+url);await page.locator('.workspace-switch').waitFor();assert.equal(await page.evaluate(()=>document.body.dataset.workspaceContext),'customer');assert.equal(await page.locator('a[href="/rugby-development-review.html"]').count(),0);}await page.goto(base+'/fitness.html');await page.locator('#fitness-workspace').waitFor();assert.equal(await page.locator('#journal-link').getAttribute('href'),'/independent-workouts.html?from=fitness-home');});
 await step('legacy-admin-tools-separated',async()=>{await page.goto(base+'/dashboard.html');await page.locator('.workspace-switch').waitFor();assert.equal(await page.getByRole('heading',{name:'Launch Health Console (Admin)',exact:true}).isVisible(),false);await page.goto(base+'/dashboard.html?workspace=admin');await page.waitForFunction(()=>document.body.dataset.workspaceContext==='admin');assert.equal(await page.getByRole('heading',{name:'Launch Health Console (Admin)',exact:true}).isVisible(),true);assert.equal(await page.locator('#memberHome').isVisible(),false);});
 await step('motion-lab-launches-from-legacy-admin-links',async()=>{
  for(const selector of ['#motionLabNav','#motionLabDashboardLink']){
   await c.clearCookies();
   const popupPromise=page.waitForEvent('popup');
   await page.locator(selector).click();
   const popup=await popupPromise;
   try{
    await popup.waitForURL(base+'/dev/motion-lab');
    await popup.getByRole('button',{name:'Initialize Runtime'}).waitFor();
   }finally{await popup.close();}
  }
 });
 await step('motion-lab-launches-from-milelefit-admin-home',async()=>{
  const frontend='https://milelefit.com',backend='https://mufasa-fitness-node.onrender.com';
  const split=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  try{
   await split.addInitScript(({frontend,token})=>{
    if(location.origin===frontend)sessionStorage.setItem('maatAuthToken',token);
   },{frontend,token:admin.token});
   await split.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==frontend&&url.origin!==backend)return route.abort();
    const response=await route.fetch({url:base+url.pathname+url.search});
    return route.fulfill({response});
   });
   const directory=await split.newPage();
   await directory.goto(frontend+'/admin-home.html');
   const entry=directory.getByRole('link',{name:/Motion Lab/});
   await entry.waitFor();
   const [popup]=await Promise.all([directory.waitForEvent('popup'),entry.click()]);
   await popup.waitForURL(backend+'/dev/motion-lab');
   await popup.getByRole('button',{name:'Initialize Runtime'}).waitFor();
   const cookie=(await split.cookies(backend)).find(cookie=>cookie.name==='PocketPTMotionLabSession');
   assert.equal(cookie?.httpOnly,true);
   assert.equal(directory.url(),frontend+'/admin-home.html');
   assert.equal(await popup.evaluate(() => window.opener), null);
   await popup.close();
   await split.clearCookies();
   await directory.evaluate(() => { window.open = () => null; });
   await entry.click();
   await directory.waitForURL(backend+'/dev/motion-lab');
   await directory.getByRole('button',{name:'Initialize Runtime'}).waitFor();
  }finally{await split.close();}
 });
 await step('unavailable-catalog-clears-and-explicit-retry-recovers',async()=>{await page.route('**/api/admin/workspace',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false})}));await page.goto(base+'/admin-home.html');await page.locator('#workspace-retry').waitFor();assert.equal(await page.locator('#admin-directory').isVisible(),false);assert.equal(await page.locator('.admin-tool-card').count(),0);await page.unroute('**/api/admin/workspace');await page.locator('#workspace-retry').click();await page.locator('#admin-directory').waitFor();});
 await step('member-and-forged-mode-denied-clears-directory',async()=>{await page.goto(base+'/admin-home.html');await page.locator('#admin-directory').waitFor();await page.evaluate(token=>AuthStateRuntime.setCanonicalAuthState({token,user:{id:'spoof',role:'super_admin',roles:['super_admin']}},{reason:'isolated-test'}),member.token);await page.waitForFunction(()=>document.querySelector('#admin-directory').hidden);await page.waitForTimeout(400);assert.equal(await page.locator('.admin-tool-card').count(),0);await page.evaluate(token=>{sessionStorage.setItem('maatAuthToken',token);},member.token);await page.goto(base+'/admin-home.html?workspace=admin&role=super_admin');await page.waitForFunction(()=>document.querySelector('#workspace-status').textContent.includes('Administrator access'));assert.equal(await page.locator('#admin-directory').isVisible(),false);});
 await step('layout-bounds-mobile-desktop',async()=>{await page.evaluate(token=>sessionStorage.setItem('maatAuthToken',token),admin.token);for(const width of [390,1280]){await page.setViewportSize({width,height:844});await page.goto(base+'/admin-home.html');await page.locator('#admin-directory').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);}});
 async function assertDebugLauncherHidden(currentPage){
  await currentPage.evaluate(()=>{if(!document.getElementById('pocketptMirrorDebugLauncher')){const button=document.createElement('button');button.id='pocketptMirrorDebugLauncher';button.textContent='Debug';document.body.append(button);}});
  assert.equal(await currentPage.locator('#pocketptMirrorDebugLauncher').isVisible(),false);
 }
 await step('club-name-sign-in-from-rugby-hq',async()=>{
  const signInPage=await c.newPage();
  try {
   const provision = await fetch(base+'/api/admin/rugby-clubs/quinns',{method:'PUT',headers:{authorization:'Bearer '+admin.token,'content-type':'application/json'},body:JSON.stringify({name:'Dallas Harlequins',coachUsername:'quinns-coaches',password:'isolated-browser-coach-password'})});
   assert.equal(provision.status,200);
   await signInPage.setViewportSize({width:390,height:844});
   await signInPage.goto(base+'/rugby.html');
   await signInPage.getByRole('link',{name:'Coach sign-in',exact:true}).click();
   await signInPage.getByRole('heading',{name:'Coach sign-in',exact:true}).waitFor();
   await assertDebugLauncherHidden(signInPage);
   assert.equal(await signInPage.evaluate(()=>getComputedStyle(document.querySelector('#sign-in')).display),'grid');
   await signInPage.getByLabel('Club name',{exact:true}).fill('DallasHARLEQUINS');
   await signInPage.getByLabel('Password',{exact:true}).fill('isolated-browser-coach-password');
   await signInPage.getByRole('button',{name:'Sign in',exact:true}).click();
   await signInPage.getByRole('link',{name:'Coaching Admin',exact:true}).click();
   await signInPage.getByRole('heading',{name:'Dallas Harlequins · Coaching Admin',exact:true}).waitFor();
  } finally { await signInPage.close(); }
 });
 await step('club-setup-hides-debug-launcher',async()=>{
  await page.getByRole('link',{name:/Rugby club account setup/}).click();
  await page.getByRole('heading',{name:'Club account setup'}).waitFor();
  await assertDebugLauncherHidden(page);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#setup-form')).display),'grid');
 });
 }catch(e){console.error(e);process.exitCode=1;}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;console.log(JSON.stringify({kind:'AdminWorkspaceAcceptance',checks,productionVerified:false,physicalDeviceVerified:false,humanAcceptance:false},null,2));}})();
