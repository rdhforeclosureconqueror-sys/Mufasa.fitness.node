"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createApp}=require("../server");
test("authenticated preparation intake is opt-in, scoped, idempotent and survives fresh app",async t=>{
 const settings={NODE_ENV:"test",AUTH_TOKEN_SECRET:"marketing-http-fixture-secret-32-characters",PILOT_LOGIN_PASSWORD:"marketing-fixture-password",LOGIN_SEED_EMAIL:"marketing-owner@example.test",AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"pilot_admin",DISABLE_LOGIN_FOR_PILOT:"false"};
 const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));
 Object.assign(process.env,settings);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mkt-auth-intake-"));
 let server;
 async function close(){if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));server=null;}}
 t.after(async()=>{await close();fs.rmSync(dir,{recursive:true,force:true});for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
 async function start(enabled){
  await close();
  server=createApp({dataDir:dir,env:{...process.env,ENABLE_MARKETING_PREPARATION_INTAKE:enabled?"true":"false",AI_BUSINESS_OS_ORGANIZATION_ID:"mufasa-fitness"},logger:{info(){},warn(){},error(){}}}).listen(0,"127.0.0.1");
  await new Promise((resolve,reject)=>{server.once("listening",resolve);server.once("error",reject);});
 }
 async function call(route,token,body){
  const response=await fetch("http://127.0.0.1:"+server.address().port+route,{method:body?"POST":"GET",headers:{...(token?{authorization:"Bearer "+token}:{}),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
  return {status:response.status,payload:await response.json().catch(()=>({}))};
 }
 const route="/api/admin/business-os/command", intake=route+"/assignments";
 const intent={productRef:"push_up",objective:"Prepare synthetic campaign",idempotencyKey:"fixture-http-1"};
 async function login(){const r=await call("/api/auth/login",null,{email:settings.LOGIN_SEED_EMAIL,password:settings.PILOT_LOGIN_PASSWORD});assert.equal(r.status,200);return r.payload.token;}
 await start(false);
 let owner=await login();
 assert.equal((await call(route,owner)).payload.data.preparationIntakeAvailable,false);
 assert.equal((await call(intake,owner,intent)).status,404);
 assert.equal(fs.existsSync(path.join(dir,"ops","marketing-preparation-intake.json")),false);
 await start(true);owner=await login();
 assert.equal((await call(route,owner)).payload.data.preparationIntakeAvailable,true);
 assert.equal((await call(intake,null,intent)).status,401);
 const member=await call("/api/auth/register",null,{name:"Marketing Fixture Member",email:"marketing-member@example.test",password:"fixture-member-password"});
 assert.equal(member.status,200);
 assert.equal((await call(intake,member.payload.token,intent)).status,403);
 const malformed=await call(intake,owner,{...intent,organizationId:"other"});
 assert.equal(malformed.status,400,JSON.stringify(malformed.payload));
 const first=await call(intake,owner,intent);
 assert.equal(first.status,201);
 assert.equal(first.payload.data.receipt.executionAuthorized,false);
 assert.equal(first.payload.data.receipt.actorRef,"pilot_admin");
 const replay=await call(intake,owner,intent);
 assert.equal(replay.status,200);
 assert.equal(replay.payload.data.work.id,first.payload.data.work.id);
 assert.equal((await call(intake,owner,{...intent,objective:"Changed"})).status,409);
 await start(true);owner=await login();
 const summary=await call(route,owner);
 assert.equal(summary.status,200);
 assert.equal(summary.payload.data.organization.status,"PREPARATION_INTAKE_ONLY");
 assert.equal(summary.payload.data.missions.length,1);
 assert.equal(summary.payload.data.missions[0].id,first.payload.data.objective.id);
 assert.equal(summary.payload.data.controlledLive.authorizationState,"NOT_AUTHORIZED");
 await start(false);owner=await login();
 assert.equal((await call(intake,owner,intent)).status,404);
 assert.equal(fs.existsSync(path.join(dir,"ops","marketing-preparation-intake.json")),true);
});
