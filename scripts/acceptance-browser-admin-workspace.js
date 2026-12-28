'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const settings={NODE_ENV:'test',ENABLE_MOTION_LAB:'true',ENABLE_MARKETING_PREPARATION_INTAKE:'true',ENABLE_MARKETING_SCOUT_PREPARATION:'true',AUTH_TOKEN_SECRET:'workspace-browser-isolated-secret-32-characters',LOGIN_SEED_EMAIL:'workspace-admin@example.invalid',PILOT_LOGIN_PASSWORD:'isolated-workspace-password',AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:'pilot_admin',RESEND_API_KEY:''};const old=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
const {createWorldBridgeApp}=require('../world-bridge-server');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workspace-browser-'));let browser,server,base;const checks=[];
async function step(id,fn){await fn();checks.push({id,status:'PASS_ISOLATED_BROWSER'});}
(async()=>{try{
 // Isolated real production Brain, real gateway and HTTP adapter, simulated provider only.
 const {createProductionCommandBrain}=require('../src/business-os/command/brain');
 let delayedIntentCalls=0,cancelIntentCalls=0,cancelObserved=false,councilReasonCalls=[],councilGroundCalls=[],holdCouncilSeat=null,councilCancelled=false;
 const commandBrain=createProductionCommandBrain({env:{OPENAI_API_KEY:'isolated-no-provider',COMMAND_INTELLIGENCE_MODEL:'synthetic',AI_BUSINESS_OS_ORGANIZATION_ID:'mufasa-fitness'},fetchImpl:async(_url,options)=>{
  const envelope=JSON.parse(JSON.parse(options.body).input);
  const intent=envelope.operation==='SEMANTIC_INTENT';
  if(intent&&envelope.ownerQuestion==='Synthetic long command reliability'){
   delayedIntentCalls++;await new Promise(resolve=>setTimeout(resolve,16200));
  }
  if(intent&&envelope.ownerQuestion==='Synthetic cancel command reliability'){
   cancelIntentCalls++;
   if(cancelIntentCalls===1)await new Promise((_,reject)=>{
    const abort=()=>{cancelObserved=true;reject(new Error('isolated request cancelled'))};
    if(options.signal.aborted)abort();else options.signal.addEventListener('abort',abort,{once:true});
   });
  }
  if(envelope.operation==='COUNCIL_SPECIALIST_RESPONSE'||envelope.operation==='COUNCIL_SYNTHESIS_RESPONSE'){
   councilReasonCalls.push(envelope.seat);
   if(holdCouncilSeat===envelope.seat)await new Promise((_,reject)=>{
    const abort=()=>{councilCancelled=true;reject(new Error('isolated council cancelled'))};
    if(options.signal.aborted)abort();else options.signal.addEventListener('abort',abort,{once:true});
   });
   const value={seat:envelope.seat,findings:Object.fromEntries(envelope.requiredSlots.map(slot=>[slot,{statement:'Synthetic '+envelope.seat+' '+slot+' recommendation.',classification:'RECOMMENDATION',evidenceRefs:[],evidenceQuotes:[]}])),materialGaps:['No live provider used.']};
   return new Response(JSON.stringify({output_text:JSON.stringify(value),status:'completed'}),{status:200,headers:{'content-type':'application/json'}});
  }
  if(envelope.operation==='COUNCIL_STAGE_GROUNDING'){
   councilGroundCalls.push(envelope.seat);
   const value={decisions:envelope.proposedClaims.map(c=>({index:c.index,classification:c.classification})),materialGaps:[]};
   return new Response(JSON.stringify({output_text:JSON.stringify(value),status:'completed'}),{status:200,headers:{'content-type':'application/json'}});
  }
  const councilSeats=['CLARKE','BEN_JOCHANNAN','MALCOLM_X','GARVEY','PAYTON','ALI','THOTH','MAAT'];
  const councilClaims=councilSeats.flatMap(seat=>(seat==='MAAT'?['SYNTHESIS']:['STRENGTH','WEAKNESS','RISK','OPPORTUNITY']).map(findingType=>({seat,findingType,statement:'Synthetic bounded recommendation.',classification:'RECOMMENDATION',evidenceRefs:[],evidenceQuotes:[]})));
  const value=intent?{intent:'inspect system',informationNeeds:['governed state'],toolNames:[envelope.availableReadTools?.includes('get_command_summary')?'get_command_summary':'get_organism_status'],contextReferences:[],actionRequested:false,limitations:[]}:envelope.operation==='CLAIM_GROUNDING_VALIDATION'?{decisions:envelope.proposedClaims.map(c=>({index:c.index,classification:c.classification})),materialGaps:[]}:{answer:'Synthetic grounded response from isolated provider.',facts:[],inferences:[],unknowns:['No live provider used.'],recommendations:[],authorityRequirements:[],assumptions:[],limitations:[],claims:envelope.fullCouncil?councilClaims:[],materialGaps:['No live provider used.']};
  return new Response(JSON.stringify({output_text:JSON.stringify(value),status:'completed'}),{status:200,headers:{'content-type':'application/json'}});
 }});
 server=createWorldBridgeApp({dataDir:dir,commandBrain}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));base='http://127.0.0.1:'+server.address().port;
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
 await step('command-intelligence-long-request-cancel-retry-mobile',async()=>{
  const command=await c.newPage();
  try{
   await command.addInitScript(token=>sessionStorage.setItem('maatAuthToken',token),admin.token);
   await command.route('**/command-center.html',async route=>{const response=await route.fetch({headers:{...route.request().headers(),authorization:'Bearer '+admin.token}});assert.equal(response.status(),200);await route.fulfill({response,body:(await response.text()).replaceAll('https://mufasa-fitness-node.onrender.com',base),contentType:'text/html'});});
   await command.goto(base+'/command-center.html');
   await command.waitForFunction(()=>document.querySelector('#syncText').textContent.startsWith('OBSERVED'));
   assert.equal(await command.locator('#humanAction').textContent(),'No active mission observed');
   assert.match(await command.locator('#executiveCoverage').textContent(),/Marketing preparation records only/);
   assert.doesNotMatch(await command.locator('#humanAction').textContent(),/CREATE CONTROLLED TEST/);
   await command.locator('[data-view="operations"]').click();
   assert.equal(await command.locator('#controlledAction').textContent(),'CREATE CONTROLLED TEST');
   await command.locator('[data-view="command"]').click();
   await command.locator('.intel-fab').click();
   const openComposer=async()=>{if(await command.locator('#commandForm').isHidden())await command.locator('#commandComposerToggle').click();assert.equal(await command.locator('#commandComposerToggle').getAttribute('aria-expanded'),'true')};
   await openComposer();
   await command.locator('#question').fill('Synthetic long command reliability');
   const start=Date.now();await command.locator('#commandSend').click();
   await command.waitForFunction(()=>document.querySelector('#commandRequestStatus').textContent.startsWith('Processing'));
   assert.equal(await command.locator('#commandSend').isDisabled(),true);
   assert.equal(await command.locator('#question').inputValue(),'Synthetic long command reliability');
   await command.evaluate(()=>document.querySelector('#commandForm').requestSubmit());
   await command.waitForFunction(()=>document.querySelector('#messages').textContent.includes('Synthetic grounded response from isolated provider.'),null,{timeout:35000});
   assert.ok(Date.now()-start>=15000);assert.equal(delayedIntentCalls,1);
   assert.equal(await command.locator('#question').inputValue(),'');assert.equal(await command.locator('#commandSend').isDisabled(),false);
   assert.ok(await command.evaluate(()=>{const p=document.querySelector('#intelligencePanel');return p.scrollWidth<=p.clientWidth+1&&p.getBoundingClientRect().right<=innerWidth+1}));
   await openComposer();
   await command.locator('#question').fill('Synthetic cancel command reliability');
   await command.locator('#commandSend').click();
   for(let i=0;i<100&&cancelIntentCalls===0;i++)await new Promise(r=>setTimeout(r,30));
   assert.equal(cancelIntentCalls,1);
   await command.locator('#commandCancel').click();
   await command.waitForFunction(()=>document.querySelector('#commandRequestStatus').textContent.includes('Request cancelled'));
   assert.equal(await command.locator('#question').inputValue(),'Synthetic cancel command reliability');
   for(let i=0;i<100&&!cancelObserved;i++)await new Promise(r=>setTimeout(r,30));
   assert.equal(cancelObserved,true,'server disconnect must abort cooperative provider');
   await command.locator('#commandSend').click();
   await command.waitForFunction(()=>document.querySelector('#commandRequestStatus').textContent==='Response received.');
   assert.equal(cancelIntentCalls,2);assert.equal(await command.locator('#question').inputValue(),'');
   await command.locator('#councilSessionPanel').waitFor();
   await openComposer();
   await command.locator('#question').fill('Bring the entire Council together');
   await command.locator('#commandSend').click();
   await command.waitForFunction(()=>document.querySelector('#councilCount').textContent==='1 / 8 perspectives saved');
   assert.deepEqual(councilReasonCalls,['CLARKE']);
   assert.equal(await command.locator('[data-council-seat="CLARKE"]').count(),1);
   assert.equal(await command.locator('#commandForm').isHidden(),true);
   const collapsedHeight=await command.locator('#messages').evaluate(e=>e.clientHeight);
   await openComposer();
   assert.ok(collapsedHeight-(await command.locator('#messages').evaluate(e=>e.clientHeight))>=100,'folding composer materially expands reading space');
   await command.locator('#commandComposerToggle').click();
   assert.equal(await command.locator('#commandComposerToggle').getAttribute('aria-expanded'),'false');
   let speechRequests=0;
   await command.route('**/api/speak',async route=>{
    speechRequests++;assert.match(route.request().headers().authorization||'',/^Bearer /);assert.match(route.request().postDataJSON().text,/Clarke/i);
    await route.fulfill({status:200,contentType:'audio/mpeg',body:Buffer.from('isolated media fixture')});
   });
   // Exercise browser gesture-retry and control wiring deterministically; not physical sound acceptance.
   await command.evaluate(()=>{
    const a=document.querySelector('#commandVoicePlayer');let paused=true,blocked=true,src='';
    Object.defineProperty(a,'paused',{configurable:true,get:()=>paused});
    Object.defineProperty(a,'src',{configurable:true,get:()=>src,set:value=>{src=value}});
    const remove=a.removeAttribute.bind(a);a.removeAttribute=name=>{if(name==='src')src='';else remove(name)};
    a.play=()=>{if(blocked){blocked=false;return Promise.reject(new DOMException('gesture required','NotAllowedError'))}paused=false;return Promise.resolve()};
    a.pause=()=>{paused=true};
    window.__clarkeCard=document.querySelector('[data-council-seat="CLARKE"]');
   });
   const clarke=command.locator('[data-council-seat="CLARKE"]');
   for(const action of ['play','pause','resume','stop','device'])assert.equal(await clarke.locator('[data-voice="'+action+'"]').count(),1);
   await clarke.locator('[data-voice="play"]').click();
   await command.waitForFunction(()=>document.querySelector('[data-council-seat="CLARKE"] .response-voice').dataset.state==='READY · TAP RESUME');
   await clarke.locator('[data-voice="resume"]').click();
   await command.waitForFunction(()=>document.querySelector('[data-council-seat="CLARKE"] .response-voice').dataset.state==='SPEAKING');
   await clarke.locator('[data-voice="pause"]').click();
   assert.equal(await clarke.locator('.response-voice').getAttribute('data-state'),'PAUSED');
   await clarke.locator('[data-voice="resume"]').click();
   await command.waitForFunction(()=>document.querySelector('[data-council-seat="CLARKE"] .response-voice').dataset.state==='SPEAKING');
   assert.equal(speechRequests,1);

   await openComposer();
   await command.locator('#question').fill('Next');
   await command.locator('#commandSend').click();
   await command.waitForFunction(()=>document.querySelector('#councilCount').textContent==='2 / 8 perspectives saved');
   assert.equal(await command.evaluate(()=>window.__clarkeCard===document.querySelector('[data-council-seat="CLARKE"]')),true,'earlier assessment DOM survives advancing');
   assert.equal(await clarke.locator('.response-voice').getAttribute('data-state'),'SPEAKING');
   await clarke.locator('[data-voice="stop"]').click();
   assert.equal(await clarke.locator('.response-voice').getAttribute('data-state'),'STOPPED');
   assert.equal(speechRequests,1);
   await command.unroute('**/api/speak');

   const sessionId=await command.locator('#councilSessions').inputValue();
   const path='/api/admin/business-os/command/council',headers={authorization:'Bearer '+admin.token,'content-type':'application/json'};
   const saved=await fetch(base+path+'/'+sessionId,{headers});assert.equal(saved.status,200);const savedData=(await saved.json()).data;assert.equal(savedData.completed,2);assert.equal(savedData.executionAuthorized,false);assert.equal(savedData.evidenceSources.length,10);assert.equal(savedData.evidenceSources[9].tool,'get_product_portfolio');assert.match(savedData.evidenceSources[9].scope,/historical acceptance/);
   assert.equal((await fetch(base+path)).status,401);
   assert.ok([401,403].includes((await fetch(base+path+'/'+sessionId,{headers:{authorization:'Bearer '+member.token}})).status));
   assert.equal((await fetch(base+path,{method:'POST',headers,body:JSON.stringify({sessionId:'bad',question:'inject',mode:'EXECUTIVE',evidence:[]})})).status,400);
   holdCouncilSeat='MALCOLM_X';
   await command.locator('#councilContinuous').click();
   await command.waitForFunction(()=>document.querySelector('#councilStatus').textContent.includes('Malcolm X is reasoning'));
   for(let i=0;i<100&&!councilReasonCalls.includes('MALCOLM_X');i++)await new Promise(r=>setTimeout(r,30));
   assert.ok(councilReasonCalls.includes('MALCOLM_X'));
   await command.locator('#councilPause').click();
   for(let i=0;i<100&&!councilCancelled;i++)await new Promise(r=>setTimeout(r,30));
   assert.equal(councilCancelled,true);
   await command.waitForFunction(()=>!document.querySelector('#commandSend').disabled);
   assert.equal(await command.locator('#councilCount').textContent(),'2 / 8 perspectives saved');
   holdCouncilSeat=null;
   await command.reload();
   await command.waitForFunction(()=>document.querySelector('#syncText').textContent.startsWith('OBSERVED'));
   await command.locator('.intel-fab').click();
   await command.locator('#councilSessionPanel details summary').click();
   await command.waitForFunction(id=>document.querySelector('#councilSessions').value===id,sessionId);
   await command.locator('#councilRestore').click();
   await command.waitForFunction(()=>document.querySelector('#councilCount').textContent==='2 / 8 perspectives saved');
   assert.equal(await command.locator('[data-council-seat]').count(),2);
   await command.bringToFront();
   await command.locator('#councilContinuous').click();
   await command.waitForFunction(()=>document.querySelector('#councilCount').textContent==='8 / 8 perspectives saved',null,{timeout:45000});
   assert.deepEqual(councilGroundCalls,['CLARKE','BEN_JOCHANNAN','MALCOLM_X','GARVEY','PAYTON','ALI','THOTH','MAAT']);
   assert.equal(await command.locator('[data-council-seat]').count(),8);
   assert.ok((await command.locator('[data-council-seat="MAAT"]').textContent()).includes('NEXT ACTION'));
   const complete=await fetch(base+path+'/'+sessionId,{headers});const completeData=(await complete.json()).data;
   assert.equal(completeData.status,'COMPLETE');assert.equal(completeData.evidenceDigest,savedData.evidenceDigest);
   assert.equal(completeData.checkpoints.flatMap(c=>c.claims).length,32);
   const beforeReplay=councilReasonCalls.length;
   const replay=await fetch(base+path+'/'+sessionId+'/advance',{method:'POST',headers,body:JSON.stringify({expectedIndex:7,requestId:'replayed-browser'})});assert.equal(replay.status,200);assert.equal((await replay.json()).data.replayed,true);assert.equal(councilReasonCalls.length,beforeReplay);
   // Reproduce the actual production bypass: an old client calls the legacy chat API directly.
   const legacy=async body=>{const response=await fetch(base+'/api/admin/business-os/command/intelligence',{method:'POST',headers,body:JSON.stringify(body)});assert.equal(response.status,200);return (await response.json()).data};
   const legacyBody={question:'Convene the entire Council for the production routing regression',mode:'EXECUTIVE',conversationId:'legacy-routing-test'};
   const legacyStart=await legacy(legacyBody);
   assert.equal(legacyStart.classification,'COUNCIL_SESSION_STARTED');assert.equal(legacyStart.councilSession.completed,0);
   assert.equal(councilReasonCalls.length,beforeReplay);
   const legacyRetry=await legacy(legacyBody);assert.equal(legacyRetry.councilSession.sessionId,legacyStart.councilSession.sessionId);
   const legacyNext={question:'Next',mode:'EXECUTIVE',conversationId:legacyStart.conversationId};
   const legacyFirst=await legacy(legacyNext);
   assert.equal(legacyFirst.classification,'COUNCIL_PERSPECTIVE_SAVED');assert.equal(legacyFirst.councilSession.completed,1);
   assert.ok(legacyFirst.answer.includes('CLARKE'));assert.equal(councilReasonCalls.length,beforeReplay+1);
   const legacyDuplicate=await legacy(legacyNext);assert.equal(legacyDuplicate.councilSession.completed,1);assert.equal(councilReasonCalls.length,beforeReplay+1);
   const legacySecond=await legacy({...legacyNext,conversationId:legacyFirst.conversationId});
   assert.equal(legacySecond.councilSession.completed,2);assert.ok(legacySecond.answer.includes('BEN_JOCHANNAN'));
   assert.equal(councilReasonCalls.length,beforeReplay+2);
   const malformed=await fetch(base+'/api/admin/business-os/command/intelligence',{method:'POST',headers,body:JSON.stringify({...legacyNext,conversationId:'council-v1:invalid'})});assert.equal(malformed.status,400);
   const denied=await fetch(base+'/api/admin/business-os/command/intelligence',{method:'POST',headers:{authorization:'Bearer '+member.token,'content-type':'application/json'},body:JSON.stringify(legacyBody)});assert.ok([401,403].includes(denied.status));
   // The normal chat endpoint remains available after a staged session.
   const ordinary=await legacy({question:'What is the current status?',mode:'EXECUTIVE',conversationId:'ordinary-after-council'});
   assert.equal(ordinary.classification,'GROUNDED_BRAIN_RESPONSE');

   for(const [width,height] of [[320,568],[390,844]]){
    await command.setViewportSize({width,height});
    if(await command.locator('#commandForm').isVisible())await command.locator('#commandComposerToggle').click();
    assert.ok(await command.evaluate(()=>{
     const p=document.querySelector('#intelligencePanel'),m=document.querySelector('#messages');
     m.scrollTop=m.scrollHeight;const last=document.querySelector('[data-council-seat="MAAT"] .response-voice'),bounds=m.getBoundingClientRect(),voice=last.getBoundingClientRect();
     return p.scrollWidth<=p.clientWidth+1&&m.clientHeight>=innerHeight*.65&&voice.bottom<=bounds.bottom+1&&m.scrollTop>0;
    }),"expanded reader and final voice controls reachable "+width+"px");
    await openComposer();
    assert.ok(await command.evaluate(()=>{
     const p=document.querySelector('#intelligencePanel'),r=p.getBoundingClientRect();
     const inside=el=>{const b=el.getBoundingClientRect();return b.left>=-1&&b.right<=innerWidth+1};
     return r.left>=-1&&r.right<=innerWidth+1&&p.scrollWidth<=p.clientWidth+1&&['#question','#voiceInput','#voiceOutput','#commandSend'].every(id=>inside(document.querySelector(id)));
    }),"drawer and composer fit "+width+"px");
   }
   await command.locator('[data-close-intel]').click();
   await command.waitForFunction(()=>!document.querySelector('#intelligencePanel').classList.contains('open'));
   assert.ok(await command.evaluate(()=>document.querySelector('.topbar').getBoundingClientRect().right<=innerWidth+1));

  }finally{await command.close()}
 });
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
   await mission.locator('[data-view="command"]').click();
   await mission.waitForFunction(()=>document.querySelector('#humanAction').textContent==='Synthetic browser preparation only');
   assert.match(await mission.locator('#where').textContent(),/1 nonterminal mission/);
   assert.doesNotMatch(await mission.locator('#next').textContent(),/CREATE CONTROLLED TEST|No next autonomous action/);
   await mission.locator('[data-view="operations"]').click();
   assert.equal(await mission.locator('#controlledAction').textContent(),'CREATE CONTROLLED TEST');
   await mission.locator('[data-view="missions"]').click();

   await mission.waitForFunction(()=>document.querySelectorAll('#scoutWorkSelect option').length===2&&!document.querySelector('#scoutWorkSelect').disabled);
   const workId=await mission.locator('#scoutWorkSelect option').nth(1).getAttribute('value');
   await mission.locator('#scoutWorkSelect').selectOption(workId);
   await mission.locator('#marketingResearchPanel').waitFor();
   const aggregate={sourceRef:"metricool:browser-fixture",startDate:"2026-01-01",endDate:"2026-01-02",followersDate:null,metrics:{reportedVideos:1,views:28,likes:2,comments:0,shares:null,followers:null}};
   assert.equal(await mission.locator('#marketingResearchImport').isDisabled(),true);
   await mission.locator('#marketingResearchInput').fill(JSON.stringify(aggregate));
   await mission.locator('#marketingResearchConsent').check();
   await mission.locator('#marketingResearchImport').click();
   await mission.waitForFunction(()=>document.querySelector('#marketingResearchStatus').textContent.includes('Saved evidence observed'));
   assert.match(await mission.locator('#marketingResearchResults').textContent(),/Product readiness: UNKNOWN/);
   assert.match(await mission.locator('#marketingResearchResults').textContent(),/provider authenticity and completeness are not independently verified/);
   assert.match(await mission.locator('#marketingResearchResults').textContent(),/Follower count observed: UNKNOWN/);
   assert.match(await mission.locator('#marketingResearchResults').textContent(),/views: 28/);
   assert.match(await mission.locator('#marketingResearchResults').textContent(),/shares: UNKNOWN/);
   assert.match(await mission.locator('#scoutWorkDetails').textContent(),/NOT_AUTHORIZED/);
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
   await mission.locator('#marketingResearchRefresh').click();
   await mission.waitForFunction(()=>document.querySelector('#marketingResearchStatus').textContent.includes('Saved evidence observed'));
   assert.match(await mission.locator('#marketingResearchResults').textContent(),/views: 28/);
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
   assert.equal(await mission.locator('#marketingResearchPanel').isVisible(),false);
   assert.equal(await mission.locator('#marketingResearchResults').textContent(),'');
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
