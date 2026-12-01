'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
test('real registration, baseline save, retry, account isolation and restart readback',async t=>{
 const overrides={NODE_ENV:'test',AUTH_TOKEN_SECRET:'rugby-http-isolated-secret-32-characters',LOGIN_SEED_EMAIL:'rugby-http-admin@example.invalid',PILOT_LOGIN_PASSWORD:'isolated-http-admin-password',RESEND_API_KEY:''};
 const previous=Object.fromEntries(Object.keys(overrides).map(k=>[k,process.env[k]]));Object.assign(process.env,overrides);
 const {createWorldBridgeApp}=require('../world-bridge-server');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rugby-baseline-http-'));let server,base;
 const originalFetch=global.fetch;
 t.after(async()=>{if(server?.listening)await new Promise(resolve=>server.close(resolve));global.fetch=originalFetch;fs.rmSync(dir,{recursive:true,force:true});for(const[k,v]of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 async function start(){server=createWorldBridgeApp({dataDir:dir}).listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});base='http://127.0.0.1:'+server.address().port;}
 await start();global.fetch=(url,options)=>{if(new URL(String(url)).origin!==base)throw Error('External requests disabled in isolated test');return originalFetch(url,options);};
 async function call(route,token,body){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json().catch(()=>({}))};}
 async function register(){const result=await call('/api/auth/register',null,{name:'Isolated Rugby Athlete',email:'rugby-'+crypto.randomBytes(8).toString('hex')+'@example.invalid',password:crypto.randomBytes(18).toString('hex')});assert.equal(result.status,200);return result.data;}
 const athlete=await register(),other=await register();
 assert.equal((await call('/api/me/rugby/assessment-records')).status,401);
 assert.deepEqual((await call('/api/me/rugby/assessment-records',athlete.token)).data.data,[]);
 const input={requestId:crypto.randomUUID(),protocolId:'sprint_10m',date:new Date().toISOString().slice(0,10),trial:1,value:2.1,pain:false,setupNotes:'Isolated fixture: standing start, dry grass, stopwatch.'};
 const saved=await call('/api/me/rugby/assessment-records',athlete.token,input);assert.equal(saved.status,201,JSON.stringify(saved.data));
 assert.equal(saved.data.data.source,'athlete_self_report');assert.equal(saved.data.data.independentlyVerified,false);
 const retry=await call('/api/me/rugby/assessment-records',athlete.token,input);assert.equal(retry.data.data.id,saved.data.data.id);
 assert.equal((await call('/api/me/rugby/assessment-records',athlete.token,{...input,value:3})).status,409);
 assert.equal((await call('/api/me/rugby/assessment-records',athlete.token,{...input,requestId:crypto.randomUUID(),athleteId:other.user.id})).status,400);
 assert.equal((await call('/api/admin/rugby/athletes/'+other.user.id+'/assessment-records',athlete.token)).status,403);
 assert.deepEqual((await call('/api/me/rugby/assessment-records',other.token)).data.data,[]);
 await new Promise(resolve=>server.close(resolve));await start();
 const readback=await call('/api/me/rugby/assessment-records',athlete.token);assert.equal(readback.status,200);assert.equal(readback.data.data.length,1);assert.equal(readback.data.data[0].id,saved.data.data.id);assert.equal(readback.data.data[0].value,2.1);
});
