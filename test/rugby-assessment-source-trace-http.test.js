'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
test('source context is read-only, current-record and selected-athlete scoped under real admin auth',async t=>{
 const settings={NODE_ENV:'test',AUTH_TOKEN_SECRET:'source-trace-isolated-secret-32-characters',LOGIN_SEED_EMAIL:'trace-admin@example.invalid',PILOT_LOGIN_PASSWORD:'isolated-trace-admin-password',AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:'pilot_admin',RESEND_API_KEY:''};const old=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
 const {createWorldBridgeApp}=require('../world-bridge-server'),{createUserStore}=require('../src/repositories/userStore');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rugby-source-http-'));const server=createWorldBridgeApp({dataDir:dir}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
 t.after(async()=>{await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 async function api(route,token,body){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,cache:r.headers.get('cache-control'),body:await r.json().catch(()=>({}))};}
 async function register(){return (await api('/api/auth/register',null,{name:'Isolated Source Athlete',email:crypto.randomUUID()+'@example.invalid',password:crypto.randomBytes(18).toString('hex')})).body;}
 const a=await register(),b=await register(),admin=(await api('/api/auth/login',null,{email:settings.LOGIN_SEED_EMAIL,password:settings.PILOT_LOGIN_PASSWORD})).body.token;
 const capture={protocolId:'sprint_10m',date:'2026-12-01',trial:1,value:2.1,pain:false,setupNotes:'Private capture notes for exact athlete',requestId:crypto.randomUUID()};
 const first=(await api('/api/me/rugby/assessment-records',a.token,capture)).body.data;
 const route=id=>'/api/admin/rugby/athlete-reviews/'+id+'?stageId=BM-01';
 const store=createUserStore({userDir:path.join(dir,'users')}),before=structuredClone(store.loadUser(a.user.id));
 const review=await api(route(a.user.id),admin);assert.equal(review.status,200);assert.match(review.cache,/private.*no-store/);
 const trace=review.body.data.assessmentSourceContext.records[0];assert.equal(trace.evidenceId,first.id);assert.equal(trace.status,'context_available');assert.equal(review.body.data.assessmentSourceContext.context.relatedSources.length,4);assert.equal(review.body.data.readiness.status,'HOLD');assert.equal(review.body.data.stageChangeAuthorized,false);assert.deepEqual(store.loadUser(a.user.id),before);
 assert.equal((await api(route(a.user.id),null)).status,401);assert.equal((await api(route(a.user.id),b.token)).status,403);
 const priorityRoute='/api/admin/rugby/athletes/'+a.user.id+'/development-priorities';
 const priorityInput={requestId:crypto.randomUUID(),domain:'acceleration',priorityType:'needs_more_evidence',evidenceIds:[first.id],exerciseIds:[],finding:'Investigate the capture procedure.',rationale:'One trial requires repeated documented timing before interpretation.',alternative:'Timing setup may explain the result.',retestPlan:'Repeat the same documented timing after coaching review.'};
 assert.equal((await api(priorityRoute,null)).status,401);assert.equal((await api(priorityRoute,b.token)).status,403);
 assert.equal((await api(priorityRoute,admin,{...priorityInput,sourceContextSnapshot:{approved:true}})).status,400);
 const saved=await api(priorityRoute,admin,priorityInput);assert.equal(saved.status,201);assert.match(saved.cache,/private.*no-store/);assert.equal(saved.body.data.sourceContextSnapshot.context.relatedSources.length,4);assert.equal(saved.body.data.trainingAuthorized,false);
 assert.equal((await api(priorityRoute,admin,priorityInput)).body.data.id,saved.body.data.id);
 const priorityView=await api(priorityRoute,admin);assert.equal(priorityView.body.data.priorities[0].sourceContextReview.state,'context_unchanged');assert.equal(priorityView.body.data.priorities.length,1);
 const corrected=(await api('/api/me/rugby/assessment-records',a.token,{...capture,requestId:crypto.randomUUID(),supersedes:first.id,value:2.2})).body.data;
 const changedPriority=(await api(priorityRoute,admin)).body.data.priorities[0];assert.equal(changedPriority.sourceContextReview.state,'evidence_changed');assert.deepEqual(changedPriority.sourceContextSnapshot,saved.body.data.sourceContextSnapshot);
 const after=await api(route(a.user.id),admin);assert.deepEqual(after.body.data.assessmentSourceContext.records.map(s=>s.evidenceId),[corrected.id]);assert.equal(after.body.data.developmentAssessments[0].value,2.2);
 assert.equal((await api(route(b.user.id),admin)).status,404);
 await api('/api/me/rugby/assessment-records',b.token,{...capture,requestId:crypto.randomUUID(),value:3.2});const other=await api(route(b.user.id),admin);assert.ok(other.body.data.assessmentSourceContext.records.every(s=>s.evidenceId!==corrected.id));assert.equal(other.body.data.developmentAssessments[0].value,3.2);
});
