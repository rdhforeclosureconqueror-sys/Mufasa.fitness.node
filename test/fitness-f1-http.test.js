'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');

test('F1 reads the real owner journal without duplicating rewards, inventing a program or exposing another account',async t=>{
 const env={NODE_ENV:'test',MEMBERSHIP_GATE_TEST_ENFORCED:'true',AUTH_TOKEN_SECRET:'fitness-f1-isolated-secret-32-characters',RESEND_API_KEY:''};
 const previous=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 const {createWorldBridgeApp}=require('../world-bridge-server');const {createUserStore}=require('../src/repositories/userStore');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fitness-f1-http-')),originalFetch=global.fetch;
 const server=createWorldBridgeApp({dataDir:dir}).listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));const base='http://127.0.0.1:'+server.address().port;
 global.fetch=(url,options)=>{if(new URL(String(url)).origin!==base)throw Error('External calls disabled in isolated F1 test');return originalFetch(url,options);};
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));global.fetch=originalFetch;fs.rmSync(dir,{recursive:true,force:true});for(const[k,v]of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 async function api(route,token,body){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};}
 async function register(){const r=await api('/api/auth/register',null,{name:'Isolated F1 Athlete',email:crypto.randomUUID()+'@example.invalid',password:crypto.randomBytes(18).toString('hex')});assert.equal(r.status,200);return r.body;}
 const owner=await register(),other=await register(),endpoint='/api/me/independent-workouts';
 for(const route of [endpoint,endpoint+'/insights','/api/programs/current'])assert.equal((await api(route)).status,401);
 assert.equal((await api(endpoint,owner.token)).status,402);
 await api('/api/me/trial-access/accept',owner.token,{accepted:true});await api('/api/me/trial-access/accept',other.token,{accepted:true});
 const payload={idempotencyKey:crypto.randomUUID(),title:'F1 measurement fixture',exercises:[{name:'Bench Press',sets:Array.from({length:6},()=>({reps:10,loadKg:38*0.45359237}))},{name:'pushup',sets:Array.from({length:3},()=>({reps:10}))},{name:'F1 timed movement',confirmCustom:true,sets:[{durationSeconds:20,distanceMeters:1000},{durationSeconds:20},{durationSeconds:20}]}]};
 const saved=await api(endpoint,owner.token,payload);assert.equal(saved.status,201);assert.equal((await api(endpoint,owner.token,payload)).body.data.duplicate,true);
 const store=createUserStore({userDir:path.join(dir,'users')}),before=store.loadUser(owner.user.id);
 const history=await api(endpoint,owner.token),insights=await api(endpoint+'/insights?timeZone=America%2FChicago',owner.token),program=await api('/api/programs/current',owner.token);
 assert.match(insights.cache,/private.*no-store/);assert.equal(history.body.data.total,1);assert.equal(history.body.data.items[0].workoutId,saved.body.data.workout.workoutId);
 assert.equal(insights.body.data.workouts,1);assert.equal(insights.body.data.period.days,28);assert.equal(insights.body.data.period.timeZone,'America/Chicago');
 assert.deepEqual({...insights.body.data.measuredTotals,volumeKg:Math.round(insights.body.data.measuredTotals.volumeKg*100)/100},{sets:12,reps:90,volumeKg:1034.19,durationSeconds:60,distanceMeters:1000});
 assert.notEqual(program.body.data.available,true);assert.equal(program.body.data.program,null);assert.equal(program.body.data.authoritative.available,false);
 assert.equal((await api(endpoint+'?userId='+owner.user.id,other.token)).body.data.total,0);assert.equal((await api(endpoint+'/insights?userId='+owner.user.id,other.token)).body.data.workouts,0);
 assert.equal((await api(endpoint+'/insights?date=2026-02-30',owner.token)).status,400);assert.equal((await api(endpoint+'/insights?timeZone=not-a-zone',owner.token)).status,400);
 const after=store.loadUser(owner.user.id);for(const key of ['workoutTracking','events','latestRewardSummary','program','trialAccess'])assert.deepEqual(after[key],before[key],key+' is unchanged by F1 reads');
 assert.equal((await api('/api/me/history',owner.token)).body.data.completedSessions.length,0,'legacy sessions must not be used as journal totals');
 const shell=await fetch(base+'/fitness.html');assert.equal(shell.status,200);assert.ok(!(await shell.text()).includes('F1 measurement fixture'),'public shell contains no private records');
});
