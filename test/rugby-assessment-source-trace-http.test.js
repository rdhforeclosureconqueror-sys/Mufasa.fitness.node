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
 const corrected=(await api('/api/me/rugby/assessment-records',a.token,{...capture,requestId:crypto.randomUUID(),supersedes:first.id,value:2.2})).body.data;
 const after=await api(route(a.user.id),admin);assert.deepEqual(after.body.data.assessmentSourceContext.records.map(s=>s.evidenceId),[corrected.id]);assert.equal(after.body.data.developmentAssessments[0].value,2.2);
 assert.equal((await api(route(b.user.id),admin)).status,404);
 await api('/api/me/rugby/assessment-records',b.token,{...capture,requestId:crypto.randomUUID(),value:3.2});const other=await api(route(b.user.id),admin);assert.ok(other.body.data.assessmentSourceContext.records.every(s=>s.evidenceId!==corrected.id));assert.equal(other.body.data.developmentAssessments[0].value,3.2);
});
