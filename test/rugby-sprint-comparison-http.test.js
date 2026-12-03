'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
test('real auth procedure capture, read-only comparison, correction, retry and restart remain athlete-scoped',async t=>{
 const settings={NODE_ENV:'test',AUTH_TOKEN_SECRET:'sprint-comparison-isolated-secret-32-characters',LOGIN_SEED_EMAIL:'sprint-admin@example.invalid',PILOT_LOGIN_PASSWORD:'isolated-sprint-admin-password',AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:'pilot_admin',RESEND_API_KEY:''};const old=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
 const {createWorldBridgeApp}=require('../world-bridge-server');const {createUserStore}=require('../src/repositories/userStore');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sprint-http-'));let server,base;const original=global.fetch;
 async function start(){server=createWorldBridgeApp({dataDir:dir}).listen(0,'127.0.0.1');await new Promise((r,j)=>{server.once('listening',r);server.once('error',j);});base='http://127.0.0.1:'+server.address().port;}
 t.after(async()=>{if(server?.listening)await new Promise(r=>server.close(r));global.fetch=original;fs.rmSync(dir,{recursive:true,force:true});for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});await start();global.fetch=(u,o)=>{if(new URL(String(u)).origin!==base)throw Error('External providers disabled');return original(u,o);};
 async function request(route,token,body){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json().catch(()=>({})),cache:r.headers.get('cache-control')};}
 async function register(){const r=await request('/api/auth/register',null,{name:'Isolated Sprint Athlete',email:crypto.randomUUID()+'@example.invalid',password:crypto.randomBytes(18).toString('hex')});assert.equal(r.status,200);return r.body;}
 const a=await register(),b=await register(),admin=(await request('/api/auth/login',null,{email:settings.LOGIN_SEED_EMAIL,password:settings.PILOT_LOGIN_PASSWORD})).body.token;
 const context={timingMethod:'hand_stopwatch',startProcedure:'Standing start at line; trigger first movement',equipment:'Coach stopwatch',surface:'Dry grass',footwear:'Rugby boots',warmup:'Recorded session warmup',recovery:'Three minutes rest',trialRule:'Two individual trials, each retained',conditions:'Dry outdoor field',readiness:'normal'};
 const body={requestId:crypto.randomUUID(),protocolId:'sprint_10m',date:'2026-11-01',trial:1,value:2.1,pain:false,setupNotes:'Actual isolated timing fixture.',methodContext:context};
 const capture=async(input,token=a.token)=>{const r=await request('/api/me/rugby/assessment-records',token,input);assert.equal(r.status,201,JSON.stringify(r.body));return r.body.data;};
 const first=await capture(body);assert.equal(first.methodSnapshot.criteriaApproved,false);assert.equal(first.independentlyVerified,false);assert.equal((await capture(body)).id,first.id);
 assert.equal((await request('/api/me/rugby/assessment-records',a.token,{...body,methodContext:{...context,timingMethod:'electronic_gates'}})).status,409);
 assert.equal((await request('/api/me/rugby/assessment-records',a.token,{...body,requestId:crypto.randomUUID(),methodContext:{...context,methodHash:'forged'}})).status,400);
 const second=await capture({...body,requestId:crypto.randomUUID(),date:'2026-11-02',value:1.9});
 const route=(id,x,y)=>'/api/admin/rugby/athletes/'+id+'/assessment-comparison?'+new URLSearchParams({baselineId:x,retestId:y});
 const store=createUserStore({userDir:path.join(dir,'users')}),before=structuredClone(store.loadUser(a.user.id));
 const comparison=await request(route(a.user.id,first.id,second.id),admin);assert.equal(comparison.status,200);assert.match(comparison.cache,/private.*no-store/);assert.equal(comparison.body.data.state,'requires_review');assert.equal(comparison.body.data.methodMatch,true);assert.equal(comparison.body.data.improvementEstablished,false);assert.equal(comparison.body.data.trainingAuthorized,false);assert.deepEqual(store.loadUser(a.user.id),before,'Comparison must not write athlete state');
 assert.equal((await request(route(a.user.id,first.id,second.id),a.token)).status,403);assert.equal((await request(route(a.user.id,first.id,second.id),null)).status,401);assert.equal((await request(route(b.user.id,first.id,second.id),admin)).status,409);
 const pair=route(a.user.id,first.id,second.id),writeRoute=pair.split('?')[0];
 const note={baselineId:first.id,retestId:second.id,note:'Confirm the timing setup before interpreting the result.',requestId:crypto.randomUUID()};
 assert.equal((await request(writeRoute,a.token,note)).status,403);
 assert.equal((await request(writeRoute,null,note)).status,401);
 assert.equal((await request(route(b.user.id,first.id,second.id).split('?')[0],admin,note)).status,409);
 assert.equal((await request(writeRoute,admin,{...note,comparable:true})).status,400);
 assert.equal((await request(writeRoute,admin,{...note,baselineId:second.id,retestId:first.id})).status,400);
 const saved=await request(writeRoute,admin,note);
 assert.equal(saved.status,201);
 assert.match(saved.cache,/private.*no-store/);
 assert.equal(saved.body.data.state,'working_note');
 assert.equal((await request(writeRoute,admin,note)).body.data.id,saved.body.data.id);
 assert.equal((await request(writeRoute,admin,{...note,note:'Another statement.'})).status,409);
 let reopened=await request(pair,admin);
 assert.equal(reopened.body.data.comparable,false);
 assert.deepEqual(reopened.body.data.reviewNotes,[saved.body.data]);
 await new Promise(r=>server.close(r));await start();
 reopened=await request(pair,admin);
 assert.deepEqual(reopened.body.data.reviewNotes,[saved.body.data]);
 const gates=await capture({...body,requestId:crypto.randomUUID(),date:'2026-11-03',methodContext:{...context,timingMethod:'electronic_gates'}});assert.equal((await request(route(a.user.id,second.id,gates.id),admin)).body.data.state,'not_comparable');
 const legacy=await capture({...body,requestId:crypto.randomUUID(),date:'2026-11-04',methodContext:undefined});assert.equal(legacy.methodSnapshot,undefined);assert.equal((await request(route(a.user.id,second.id,legacy.id),admin)).body.data.methodMatch,null);
 const corrected=await capture({...body,requestId:crypto.randomUUID(),supersedes:first.id,value:2.2});assert.equal((await request(route(a.user.id,first.id,second.id),admin)).status,409);assert.equal((await request(route(a.user.id,corrected.id,second.id),admin)).body.data.state,'requires_review');
 await new Promise(r=>server.close(r));await start();const after=await request(route(a.user.id,corrected.id,second.id),admin);assert.equal(after.body.data.methodMatch,true);assert.deepEqual(after.body.data.reviewNotes,[]);assert.equal((await request(writeRoute,admin,note)).status,409);assert.equal(store.loadUser(a.user.id).rugbySprintComparisonNotes[0].id,saved.body.data.id);assert.equal(store.loadUser(a.user.id).rugbyAssessmentRecords[0].methodSnapshot.methodHash,first.methodSnapshot.methodHash);
});
