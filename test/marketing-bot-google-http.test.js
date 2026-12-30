"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createApp}=require("../server");
test("Google routes are gated, private and owner-only; missing credentials stay unverified",async t=>{
 const settings={NODE_ENV:"test",AUTH_TOKEN_SECRET:"google-http-fixture-secret-32-characters",PILOT_LOGIN_PASSWORD:"google-fixture-password",LOGIN_SEED_EMAIL:"google-owner@example.test",AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"pilot_admin",DISABLE_LOGIN_FOR_PILOT:"false"};
 const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"google-http-"));let server,calls=0;
 async function close(){if(server){server.closeAllConnections();await new Promise(r=>server.close(r));server=null}}
 t.after(async()=>{await close();fs.rmSync(dir,{recursive:true,force:true});for(const [k,v] of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v});
 async function start(enabled){await close();server=createApp({dataDir:dir,env:{...process.env,ENABLE_MARKETING_PREPARATION_INTAKE:"true",ENABLE_MARKETING_SCOUT_PREPARATION:"true",ENABLE_MARKETING_GOOGLE_SCOUT:String(enabled),GOOGLE_GA4_PROPERTY_ID:"123",GOOGLE_SCOUT_CREDENTIALS_FILE:path.join(dir,"missing.json")},fetch:async()=>{calls++;throw Error("unexpected")},logger:{info(){},warn(){},error(){}}}).listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r))}
 async function call(route,token,body){const r=await fetch("http://127.0.0.1:"+server.address().port+route,{method:body?"POST":"GET",headers:{...(token?{authorization:"Bearer "+token}:{}),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json().catch(()=>({})),cache:r.headers.get("cache-control")}}
 const root="/api/admin/business-os/command";
 const login=async()=>(await call("/api/auth/login",null,{email:settings.LOGIN_SEED_EMAIL,password:settings.PILOT_LOGIN_PASSWORD})).body.token;
 await start(false);let token=await login();assert.equal((await call(root,token)).body.data.googleScoutAvailable,false);assert.equal((await call(root+"/google",token)).status,404);
 await start(true);token=await login();assert.equal((await call(root,token)).body.data.googleScoutAvailable,true);
 assert.equal((await call(root+"/google",null)).status,401);
 const status=await call(root+"/google",token);assert.equal(status.status,200);assert.equal(status.cache,"private, no-store");assert.equal(status.body.data.authentication,"CREDENTIALS_REQUIRED");
 const member=await call("/api/auth/register",null,{name:"Google member",email:"google-member@example.test",password:"fixture-member-password"});assert.equal(member.status,200);assert.equal((await call(root+"/google",member.body.token)).status,403);
 const assignment=await call(root+"/assignments",token,{productRef:"push_up",objective:"Collect Google website evidence",idempotencyKey:"google-http-intake"});assert.equal(assignment.status,201);
 const workId=assignment.body.data.work.id,body={workId,source:"GA4",requestId:"http-report",approval:"APPROVE_GOOGLE_READ_ONLY_RESEARCH"};
 assert.equal((await call(root+"/google/research",member.body.token,body)).status,403);
 assert.equal((await call(root+"/google/research",token,{...body,workId:"wrong"})).status,403);
 const missing=await call(root+"/google/research",token,body);assert.equal(missing.status,503);assert.match(JSON.stringify(missing.body),/GOOGLE_CREDENTIALS_REQUIRED/);
 const saved=await call(root+"/google/research/"+workId,token);assert.equal(saved.status,200);assert.deepEqual(saved.body.data.records,[]);assert.equal(calls,0);
});
