'use strict';
// Real authentication, routes and stores in disposable storage. No production writes.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const settings={NODE_ENV:'test',AUTH_TOKEN_SECRET:'rugby-r1-isolated-secret-32-characters',LOGIN_SEED_EMAIL:'r1-admin@example.invalid',PILOT_LOGIN_PASSWORD:'isolated-r1-admin-password',AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:'pilot_admin',RESEND_API_KEY:''};
const old=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
const {createWorldBridgeApp}=require('../world-bridge-server');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rugby-r1-')),originalFetch=global.fetch;
let server,browser,base,page,activePage,stepId='setup',firstFailure=null;const checks=[];
async function step(id,fn){stepId=id;await fn();checks.push({id,status:'PASS_ISOLATED_BROWSER'});}
async function api(route,token,body){const response=await fetch(base+route,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});assert.ok(response.ok,route+' returned '+response.status);return response.json();}
async function context(){const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await c.addInitScript(origin=>{window.MAAT_BACKEND_ORIGIN=origin;},base);await c.route('**/*',async route=>{if(new URL(route.request().url()).origin!==base)return route.abort();if(new URL(route.request().url()).pathname==='/runtime-config.js'){const response=await route.fetch();return route.fulfill({response,body:(await response.text()).replaceAll('https://mufasa-fitness-node.onrender.com',base),contentType:'application/javascript'});}return route.continue();});return c;}
async function login(page,email,password,destination){activePage=page;await page.goto(base+destination);await page.waitForURL(u=>u.pathname==='/login.html');assert.equal(new URL(page.url()).searchParams.get('returnTo'),destination);await page.locator('#email').fill(email);await page.locator('#password').fill(password);await page.locator('#submit').click();await page.waitForURL(u=>u.pathname!=='/login.html');}
(async()=>{try{
 server=createWorldBridgeApp({dataDir:dir}).listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});base='http://127.0.0.1:'+server.address().port;
 global.fetch=(url,options)=>{if(new URL(String(url)).origin!==base)throw Error('External requests disabled in isolated acceptance');return originalFetch(url,options);};
 const password=crypto.randomBytes(18).toString('hex');
 async function athlete(name,value){const email=crypto.randomBytes(8).toString('hex')+'@example.invalid';const a=await api('/api/auth/register',null,{name,email,password});const record=(await api('/api/me/rugby/assessment-records',a.token,{requestId:crypto.randomUUID(),protocolId:'sprint_10m',date:new Date().toISOString().slice(0,10),trial:1,value,pain:false,setupNotes:'Isolated fixture: standing start, dry grass, stopwatch.'})).data;return {...a,record,email};}
 const a=await athlete('R1 Athlete Alpha',2.1),b=await athlete('R1 Athlete Beta',2.8);
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 const adminContext=await context();page=await adminContext.newPage();
 const capture='/rugby-assessments.html?athleteId='+encodeURIComponent(a.user.id),review='/rugby-athlete-review.html?athleteId='+encodeURIComponent(a.user.id),priority='/rugby-development-review.html?athleteId='+encodeURIComponent(a.user.id);
 let adminToken,savedPriority;
 await step('sign-in-restores-selected-athlete',async()=>{await login(page,settings.LOGIN_SEED_EMAIL,settings.PILOT_LOGIN_PASSWORD,capture);await page.locator('#workspace').waitFor({state:'visible'});assert.equal(await page.locator('#capture-athlete').inputValue(),a.user.id);assert.match(await page.locator('#capture-history').innerText(),/2.1 seconds/);assert.doesNotMatch(await page.locator('#capture-history').innerText(),/2.8 seconds/);adminToken=await page.evaluate(()=>window.AuthStateRuntime.getAuthToken());});
 await step('capture-review-priority-retains-athlete',async()=>{
  await page.locator('#athlete-review-link').click();await page.locator('#result').waitFor({state:'visible'});assert.equal(new URL(page.url()).pathname,'/rugby-athlete-review.html');assert.equal(await page.locator('#athlete').inputValue(),a.user.id);assert.equal(await page.locator('#athlete-name').innerText(),a.user.id);assert.match(await page.locator('#assessments').innerText(),/2.1 seconds/);assert.doesNotMatch(await page.locator('#assessments').innerText(),/2.8 seconds/);
  await page.getByRole('link',{name:'Review development priorities',exact:true}).click();await page.locator('#workspace').waitFor({state:'visible'});assert.equal(await page.locator('#athlete').inputValue(),a.user.id);assert.match(await page.locator('#review-link').getAttribute('href'),new RegExp(encodeURIComponent(a.user.id)));assert.match(await page.locator('#gates').innerText(),/HOLD/);
 });
 await step('review-source-context-is-qualified-and-athlete-scoped',async()=>{
  await page.goto(base+review);await page.locator('#result').waitFor({state:'visible'});const panel=page.locator('#source-trace-section');await panel.waitFor({state:'visible'});const detail=page.locator('#assessment-source-traces > details').first();assert.equal(await detail.getAttribute('data-evidence-id'),a.record.id);await detail.locator(':scope > summary').click();const text=await panel.innerText();for(const id of ['ACR-059','ACR-716','ACR-737','archive:M1-05'])assert.ok(text.includes(id));assert.match(text,/Related context only/);assert.match(text,/not proof|does not prove/);assert.equal(await detail.locator('a').count(),4);for(const href of await detail.locator('a').evaluateAll(nodes=>nodes.map(n=>n.href)))assert.match(href,/^https:\/\/github\.com\/rdhforeclosureconqueror-sys\/Mufasa\.fitness\.node\/blob\//);
  await page.locator('#athlete').selectOption(b.user.id);assert.equal(await panel.isVisible(),false);assert.equal(await page.locator('#assessment-source-traces > details').count(),0);await page.locator('#review').click();await page.locator('#result').waitFor({state:'visible'});assert.equal(await page.locator('#assessment-source-traces > details').first().getAttribute('data-evidence-id'),b.record.id);
  await page.goto(base+priority);await page.locator('#workspace').waitFor({state:'visible'});
 });
 await step('save-reload-and-same-athlete-return',async()=>{
  await page.locator('#domain').selectOption('acceleration');await page.locator('#evidence input').first().check();await page.locator('#exercises input[value="front_squat"]').check();
  for(const[id,text]of Object.entries({finding:'Review acceleration technique.',rationale:'A self-reported trial requires comparable timing and observation.',alternative:'Timing or surface may explain this result.',retest:'Repeat standing start on dry grass with the same timing procedure.'}))await page.locator('#'+id).fill(text);
  await page.locator('#save').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('saved and read back'));
  const result=(await api('/api/admin/rugby/athletes/'+a.user.id+'/development-priorities',adminToken)).data;assert.equal(result.priorities.length,1);savedPriority=result.priorities[0].id;assert.equal(result.priorities[0].trainingAuthorized,false);assert.equal(result.priorities[0].evidenceSnapshots[0].id,a.record.id);assert.equal(result.priorities[0].sourceContextSnapshot.context.relatedSources.length,4);assert.equal(result.priorities[0].sourceContextReview.state,'context_unchanged');
  await page.reload();await page.locator('#workspace').waitFor({state:'visible'});assert.match(await page.locator('#history').innerText(),/Review acceleration technique/);assert.match(await page.locator('#history').innerText(),/On hold/i);const details=page.locator('.priority-review-details').first();await details.locator(':scope > summary').click();const source=details.locator('.priority-source-context');await source.locator('summary').click();assert.match(await source.innerText(),/archive:M1-05/);assert.equal(await source.locator('a').count(),4);assert.match(await source.innerText(),/not independent verification|not independent|does not prove/);
  await page.locator('#capture').click();await page.locator('#workspace').waitFor({state:'visible'});assert.equal(new URL(page.url()).searchParams.get('athleteId'),a.user.id);assert.equal(await page.locator('#capture-athlete').inputValue(),a.user.id);
 });
 await step('correction-retains-history-and-requires-rereview',async()=>{
  await page.locator('#capture-protocol').selectOption('sprint_10m');await page.locator('#capture-correction').selectOption(a.record.id);await page.locator('#capture-value').fill('2.3');await page.locator('#capture-notes').fill('Corrected transcription of isolated stopwatch result.');await page.locator('#save-capture').click();await page.waitForFunction(()=>!document.querySelector('#save-capture').disabled&&document.querySelector('#status').textContent.includes('saved and read back'));
  assert.match(await page.locator('#capture-history').innerText(),/Superseded historical/);await page.locator('#development-review-link').click();await page.locator('#workspace').waitFor({state:'visible'});assert.match(await page.locator('#history').innerText(),/review needed/i);await page.locator('.priority-review-details > summary').first().click();assert.match(await page.locator('.priority-source-context summary').innerText(),/evidence changed/);assert.match(await page.locator('#history').innerText(),/2.1 seconds/);assert.match(await page.locator('#evidence').innerText(),/2.3 seconds/);
  const result=(await api('/api/admin/rugby/athletes/'+a.user.id+'/development-priorities',adminToken)).data;assert.equal(result.priorities.length,1);assert.equal(result.priorities[0].id,savedPriority);assert.equal(result.trainingAuthorized,false);
 });
 await step('corrected-assessment-source-binding-excludes-historical-record',async()=>{
  const records=(await api('/api/me/rugby/assessment-records',a.token)).data,corrected=records.find(r=>r.supersedes===a.record.id);assert.ok(corrected);await page.goto(base+review);await page.locator('#result').waitFor({state:'visible'});assert.equal(await page.locator('#assessment-source-traces > details[data-evidence-id="'+a.record.id+'"]').count(),0);assert.equal(await page.locator('#assessment-source-traces > details[data-evidence-id="'+corrected.id+'"]').count(),1);await page.reload();await page.locator('#result').waitFor({state:'visible'});assert.equal(await page.locator('#assessment-source-traces > details[data-evidence-id="'+corrected.id+'"]').count(),1);await page.goto(base+priority);await page.locator('#workspace').waitFor({state:'visible'});
 });
 await step('explicit-switch-and-refresh-retain-beta',async()=>{
  await page.locator('#athlete').selectOption(b.user.id);await page.waitForFunction(id=>document.querySelector('#capture').href.includes(encodeURIComponent(id)),b.user.id);assert.match(await page.locator('#evidence').innerText(),/2.8 seconds/);assert.doesNotMatch(await page.locator('#history').innerText(),/Review acceleration technique/);await page.reload();await page.locator('#workspace').waitFor({state:'visible'});assert.equal(await page.locator('#athlete').inputValue(),b.user.id);await page.locator('#review-link').click();await page.locator('#result').waitFor({state:'visible'});assert.equal(await page.locator('#athlete-name').innerText(),b.user.id);
 });
 await step('priority-source-context-clears-on-account-change',async()=>{
  await page.goto(base+priority);await page.locator('#workspace').waitFor({state:'visible'});assert.equal(await page.locator('.priority-source-context').count(),1);await page.evaluate(()=>window.dispatchEvent(new Event('auth:changed')));assert.equal(await page.locator('#workspace').isVisible(),false);assert.equal(await page.locator('.priority-source-context').count(),0);assert.equal(await page.locator('#athlete').isDisabled(),true);await page.reload();await page.locator('#workspace').waitFor({state:'visible'});
 });
 await step('missing-and-invalid-selection-never-fall-back',async()=>{
  for(const path of ['/rugby-assessments.html','/rugby-athlete-review.html','/rugby-development-review.html']){
   const privateRequests=[];const listener=req=>{if(/\/api\/(?:admin\/rugby\/(?:athletes\/|athlete-reviews\/)|me\/rugby\/assessment-(?:records|positions))/.test(new URL(req.url()).pathname))privateRequests.push(req.url());};page.on('request',listener);
   await page.goto(base+path+'?athleteId=not-in-authorized-roster');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('unavailable'));assert.equal(privateRequests.length,0,path);assert.equal(await page.locator(path.includes('athlete-review')?'#result':'#workspace').isVisible(),false);page.off('request',listener);
  }
  for(const path of ['/rugby-athlete-review.html','/rugby-development-review.html']){await page.goto(base+path);await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Choose an athlete'));assert.equal(await page.locator('#athlete').inputValue(),'');}
  await page.locator('#athlete').selectOption(b.user.id);await page.locator('#workspace').waitFor({state:'visible'});assert.match(await page.locator('#evidence').innerText(),/2.8 seconds/);
 });
 await step('ordinary-athlete-denied-other-athlete-context',async()=>{
  const memberContext=await context(),member=await memberContext.newPage();await login(member,a.user.email,password,review);await member.waitForFunction(()=>document.querySelector('#status').textContent.includes('admin'));assert.equal(await member.locator('#result').isVisible(),false);
  await member.goto(base+'/rugby-development-review.html?athleteId='+b.user.id);await member.waitForFunction(()=>document.querySelector('#status').textContent.includes('admin'));assert.equal(await member.locator('#workspace').isVisible(),false);
  await member.goto(base+'/rugby-assessments.html?athleteId='+b.user.id);await member.waitForFunction(()=>document.querySelector('#status').textContent.includes('admin'));assert.equal(await member.locator('#workspace').isVisible(),false);
  await member.goto(base+'/rugby-assessments.html');await member.locator('#workspace').waitFor({state:'visible'});assert.equal(await member.locator('#athlete-review-link').isVisible(),false);assert.match(await member.locator('#capture-history').innerText(),/2.3 seconds/);await memberContext.close();
 });
 await step('review-sign-in-preserves-requested-athlete',async()=>{const c=await context(),p=await c.newPage();await login(p,settings.LOGIN_SEED_EMAIL,settings.PILOT_LOGIN_PASSWORD,review);await p.locator('#result').waitFor({state:'visible'});assert.equal(await p.locator('#athlete').inputValue(),a.user.id);await c.close();});
 await step('recorded-sprint-method-survives-save-and-refresh',async()=>{
  activePage=page;await page.goto(base+capture);await page.locator('#workspace').waitFor({state:'visible'});await page.locator('#capture-protocol').selectOption('sprint_10m');await page.locator('#sprint-procedure summary').click();
  await page.locator('#method-enabled').check();await page.locator('#method-timingMethod').selectOption('hand_stopwatch');const fields={startProcedure:'Standing start at line; first movement trigger',equipment:'Coach stopwatch',surface:'Dry grass',footwear:'Rugby boots',warmup:'Recorded session warmup',recovery:'Three minutes rest',trialRule:'Two trials, retain each individual trial',conditions:'Dry outdoor field'};
  for(const[k,v]of Object.entries(fields))await page.locator('#method-'+k).fill(v);await page.locator('#method-readiness').selectOption('normal');await page.locator('#capture-pain').selectOption('no');await page.locator('#capture-notes').fill('Isolated R2 method fixture.');
  for(const[date,value]of [['2026-11-01','2.1'],['2026-11-02','1.9']]){await page.locator('#capture-date').fill(date);await page.locator('#capture-value').fill(value);await page.locator('#save-capture').click();await page.waitForFunction(()=>!document.querySelector('#save-capture').disabled&&document.querySelector('#status').textContent.includes('saved and read back'));}
  await page.reload();await page.locator('#workspace').waitFor({state:'visible'});assert.match(await page.locator('#capture-history').innerText(),/declared, not independently verified/);
 });
 await step('review-sprint-methods-without-improvement-or-training-claims',async()=>{
  const records=(await api('/api/me/rugby/assessment-records',a.token)).data,baseline=records.find(r=>r.methodSnapshot&&r.date==='2026-11-01'),retest=records.find(r=>r.methodSnapshot&&r.date==='2026-11-02');
  await page.locator('#development-review-link').click();await page.locator('#workspace').waitFor({state:'visible'});await page.locator('#comparison-baseline').selectOption(baseline.id);await page.locator('#comparison-retest').selectOption(retest.id);await page.locator('#compare-sprints').click();await page.waitForFunction(()=>document.querySelector('#comparison-status').textContent.includes('Requires coach review'));assert.match(await page.locator('#comparison-details').innerText(),/No improvement/);
  const note='Confirm the timing setup before interpreting the result.';
  await page.locator('#comparison-note').fill(note);
  await page.locator('#save-comparison-note').click();
  await page.waitForFunction(()=>document.querySelector('#comparison-note-status').textContent==='Review note saved.');
  await page.reload();
  await page.locator('#workspace').waitFor({state:'visible'});
  await page.locator('#comparison-baseline').selectOption(baseline.id);
  await page.locator('#comparison-retest').selectOption(retest.id);
  await page.locator('#compare-sprints').click();
  await page.locator('#comparison-note-history li').waitFor({state:'visible'});
  assert.ok((await page.locator('#comparison-note-history').innerText()).includes(note));
  await page.locator('#athlete').selectOption(b.user.id);await page.waitForFunction(id=>document.querySelector('#capture').href.includes(encodeURIComponent(id)),b.user.id);assert.equal(await page.locator('#sprint-comparison').isVisible(),false);assert.equal(await page.locator('#comparison-details').innerText(),'');assert.equal(await page.locator('#comparison-note-history').innerText(),'');
 });
 await step('dated-coach-checkin-follows-selected-athlete',async()=>{
  const date=new Date().toISOString().slice(0,10);
  await api('/api/me/rugby/checkins',a.token,{date,readiness:'fatigued',week:1});
  await page.goto(base+review);
  await page.locator('#result').waitFor({state:'visible'});
  const readiness=page.locator('#readiness');
  assert.match(await readiness.innerText(),/fatigue or high team load/);
  assert.ok((await readiness.innerText()).includes('Check-in date: '+date));
  const feedback='Please follow up about this check-in before the next session.';
  await page.locator('#checkin-feedback-note').fill(feedback);
  await page.locator('#checkin-feedback-save').click();
  await page.waitForFunction(()=>document.querySelector('#checkin-feedback-status').textContent==='Feedback saved for the athlete.');
  assert.deepEqual((await api('/api/me/rugby/profile-readiness',a.token)).data.feedback.map(entry=>entry.note),[feedback]);
  assert.equal((await api('/api/me/rugby/profile-readiness',b.token)).data.feedback,undefined);
  for(const [player,expected] of [[a,true],[b,false]]){
   const playerContext=await context();
   const playerPage=await playerContext.newPage();
   await login(playerPage,player.email,password,'/rugby-player.html');
   await playerPage.locator('#dashboard').waitFor({state:'visible'});
   await playerPage.waitForFunction(()=>!document.querySelector('#profile-readiness').textContent.includes('Loading'));
   const panel=playerPage.locator('#profile-checkin-feedback');
   assert.equal(await panel.isVisible(),expected);
   if(expected)assert.equal(await playerPage.locator('#profile-checkin-feedback-items').innerText(),feedback);
   await playerContext.close();
  }
  activePage=page;
  await page.reload();
  await page.locator('#result').waitFor({state:'visible'});
  assert.equal(await page.locator('#checkin-feedback-items').innerText(),feedback);
  await page.locator('#athlete').selectOption(b.user.id);
  assert.equal(await readiness.textContent(),'');
  assert.equal(await page.locator('#checkin-feedback').isVisible(),false);
  await page.locator('#review').click();
  await page.locator('#result').waitFor({state:'visible'});
  assert.match(await readiness.innerText(),/No saved check-in/);
  assert.ok(!(await readiness.innerText()).includes(date));
 });
 await step('r3-strength-references-with-calendar-and-workload-context',async()=>{
  const protocol=(await api('/api/admin/rugby/assessment-catalog',adminToken,{kind:'candidate_capture',candidateId:'lower_strength',name:'Isolated strength method',setup:'Documented fixture method and observed movement range.'})).data;
  const day=new Date().toISOString().slice(0,10);
  const strength=(await api('/api/me/rugby/assessment-records',a.token,{requestId:crypto.randomUUID(),protocolId:protocol.id,date:day,trial:1,value:40,pain:false,
   setupNotes:'Isolated fixture, actual test setup.',context:{position:14,role:'Wing',side:'bilateral',environment:'gym',pressure:'controlled',readiness:'normal',conditions:'Familiar gym with fixed lift and range.'}})).data;
  await api('/api/admin/rugby/athletes/'+a.user.id+'/development-priorities',adminToken,{requestId:crypto.randomUUID(),domain:'strength',priorityType:'physical_capacity',evidenceIds:[strength.id],exerciseIds:['barbell_deadlift'],finding:'Review lower body strength.',rationale:'The dated result supports reviewing strength context.',alternative:'Technique may explain the measured load.',retestPlan:'Use the same setup and movement range.'});
  await page.goto(base+priority);
  await page.locator('#workspace').waitFor({state:'visible'});
  await page.getByText('Review resistance options',{exact:true}).click();
  await page.getByLabel('Proposed session date').fill(day);
  await page.getByLabel('Training experience').selectOption('intermediate');
  await page.getByLabel('barbell',{exact:true}).check();
  await page.getByRole('button',{name:'Review options',exact:true}).click();
  await page.getByText('Same-day workload unknown.',{exact:true}).waitFor();
  await page.getByText('Match calendar unknown.',{exact:true}).waitFor();
  await page.getByRole('link',{name:'Barbell Deadlift',exact:true}).waitFor();
  await page.getByLabel('Other training minutes that day', {exact:false}).fill('0');
  await page.getByLabel('I checked the schedule',{exact:false}).check();
  await page.getByRole('button',{name:'Review options',exact:true}).click();
  await page.getByText('Other training: 0 minutes reported.',{exact:true}).waitFor();
  await page.getByText('Match calendar provided.',{exact:true}).waitFor();
  await page.locator('#athlete').selectOption(b.user.id);
  assert.equal(await page.getByText('Review resistance options',{exact:true}).count(),0);
 });
 await step('mobile-and-desktop-layout-bounds',async()=>{for(const url of [capture,review,priority])for(const width of [390,1280]){await page.setViewportSize({width,height:844});await page.goto(base+url);await page.locator(url===review?'#result':'#workspace').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,url+' overflow at '+width);}});
 }catch(error){firstFailure={id:stepId,message:String(error.stack||error),page:(activePage||page)?{url:(activePage||page).url(),status:await (activePage||page).locator('#status').textContent({timeout:1000}).catch(()=>null)}:null};process.exitCode=1;}
 finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));global.fetch=originalFetch;fs.rmSync(dir,{recursive:true,force:true});for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;console.log(JSON.stringify({kind:'RugbyR1SameAthleteAcceptance',checks,firstFailure,productionVerified:false,physicalDeviceVerified:false,humanAcceptance:false},null,2));}
})();
