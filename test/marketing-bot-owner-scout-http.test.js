"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createApp}=require("../server");
test("owner Scout HTTP flow requires separate approval, survives app restart and revokes durably",async t=>{
 const settings={NODE_ENV:"test",AUTH_TOKEN_SECRET:"scout-http-fixture-secret-32-characters",PILOT_LOGIN_PASSWORD:"scout-fixture-password",LOGIN_SEED_EMAIL:"scout-owner@example.test",AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"pilot_admin",DISABLE_LOGIN_FOR_PILOT:"false"};
 const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"scout-http-"));let server;
 async function close(){if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));server=null;}}
 t.after(async()=>{await close();fs.rmSync(dir,{recursive:true,force:true});for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
 async function start(intake,scout){
  await close();
  server=createApp({dataDir:dir,env:{...process.env,ENABLE_MARKETING_PREPARATION_INTAKE:String(intake),ENABLE_MARKETING_SCOUT_PREPARATION:String(scout),AI_BUSINESS_OS_ORGANIZATION_ID:"mufasa-fitness"},logger:{info(){},warn(){},error(){}}}).listen(0,"127.0.0.1");
  await new Promise((resolve,reject)=>{server.once("listening",resolve);server.once("error",reject);});
 }
 async function call(route,token,body){
  const response=await fetch("http://127.0.0.1:"+server.address().port+route,{method:body?"POST":"GET",headers:{...(token?{authorization:"Bearer "+token}:{}),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
  return {status:response.status,payload:await response.json().catch(()=>({})),cache:response.headers.get("cache-control")};
 }
 async function login(){const r=await call("/api/auth/login",null,{email:settings.LOGIN_SEED_EMAIL,password:settings.PILOT_LOGIN_PASSWORD});assert.equal(r.status,200);return r.payload.token;}
 const root="/api/admin/business-os/command",route=root+"/scout";
 const intent={productRef:"push_up",objective:"Prepare bounded campaign",idempotencyKey:"http-intake"};
 await start(true,false);let owner=await login();
 assert.equal((await call(root,owner)).payload.data.scoutPreparationAvailable,false);
 const first=await call(root+"/assignments",owner,intent);assert.equal(first.status,201);
 const workId=first.payload.data.work.id,approval={workId,idempotencyKey:"http-approval",approval:"INTERNAL_EVIDENCE_GAP_ONLY"},prepare={workId,idempotencyKey:"http-prepare"};
 assert.equal((await call(route+"/authorize",owner,approval)).status,404);
 assert.equal((await call(route,owner)).status,404);
 assert.equal(fs.existsSync(path.join(dir,"ops","marketing-scout-authority.json")),false);
 await start(false,true);owner=await login();
 assert.equal((await call(route+"/authorize",owner,approval)).status,404);
 await start(true,true);owner=await login();
 assert.equal((await call(root,owner)).payload.data.scoutPreparationAvailable,true);
 const research=root+"/research",researchInput={workId,approval:"APPROVED_AGGREGATE_RESEARCH_ONLY",sourceRef:"metricool:http-fixture",startDate:"2026-01-01",endDate:"2026-01-02",followersDate:null,metrics:{reportedVideos:1,views:28,likes:2,comments:0,shares:null,followers:null}};
 assert.equal((await call(research,null,researchInput)).status,401);
 assert.equal((await call(research+"/"+workId,owner)).payload.data.records.length,0);
 const imported=await call(research,owner,researchInput);assert.equal(imported.status,201,JSON.stringify(imported.payload));assert.equal(imported.cache,"private, no-store");
 assert.equal(imported.payload.data.result.analystAdvanceAuthorized,false);
 assert.equal((await call(research,owner,researchInput)).status,200);
 await start(true,true);owner=await login();
 const persisted=await call(research+"/"+workId,owner);assert.equal(persisted.status,200);assert.equal(persisted.payload.data.records.length,1);assert.equal(persisted.payload.data.records[0].receipt.id,imported.payload.data.receipt.id);
 const before=await call(route,owner);assert.equal(before.status,200);assert.equal(before.cache,"private, no-store");assert.equal(before.payload.data.ownerRef,"pilot_admin");assert.equal(before.payload.data.work.length,1);assert.equal(before.payload.data.work[0].authorityState,"NOT_AUTHORIZED");assert.equal(before.payload.data.work[0].canAuthorize,true);assert.equal(before.payload.data.work[0].canPrepare,false);assert.equal((await call(route,null)).status,401);assert.equal(fs.existsSync(path.join(dir,"ops","marketing-scout-authority.json")),false);
 assert.equal((await call(route+"/prepare",owner,prepare)).status,403);
 assert.equal((await call(route+"/authorize",null,approval)).status,401);
 const member=await call("/api/auth/register",null,{name:"Scout Fixture Member",email:"scout-member@example.test",password:"fixture-member-password"});
 assert.equal(member.status,200);
 assert.equal((await call(route,member.payload.token)).status,403);
 assert.equal((await call(research,member.payload.token,researchInput)).status,403);assert.equal((await call(research+"/"+workId,member.payload.token)).status,403);
 for(const [op,body] of [["authorize",approval],["prepare",prepare],["revoke",{workId}]])assert.equal((await call(route+"/"+op,member.payload.token,body)).status,403);
 assert.equal((await call(route+"/authorize",owner,{...approval,grantId:"forged"})).status,400);
 const grant=await call(route+"/authorize",owner,approval);assert.equal(grant.status,201,JSON.stringify(grant.payload));assert.equal(grant.cache,"private, no-store");
 assert.equal(grant.payload.data.grant.constraints.externalExecutionAuthorized,false);
 const authorized=(await call(route,owner)).payload.data.work[0];assert.equal(authorized.authorityState,"AUTHORIZED");assert.equal(authorized.canPrepare,true);assert.equal(authorized.canAuthorize,false);assert.equal(authorized.findings,null);
 assert.equal((await call(root,owner)).payload.data.work[0].state,"ELIGIBLE");
 await start(true,true);owner=await login();
 const result=await call(route+"/prepare",owner,prepare);assert.equal(result.status,201,JSON.stringify(result.payload));
 assert.equal(result.payload.data.work.state,"ASSIGNED");
 assert.equal(result.payload.data.artifact.assessment.assessment.disposition,"INSUFFICIENT_EVIDENCE");
 const observed=(await call(route,owner)).payload.data.work[0];assert.equal(observed.state,"ASSIGNED");assert.equal(observed.canPrepare,false);assert.equal(observed.findings.disposition,"INSUFFICIENT_EVIDENCE");assert.deepEqual(observed.findings.unknowns,["No verified market observations supplied"]);assert.equal(observed.findings.externalExecutionAuthorized,false);assert.equal(observed.findings.analystAdvanceAuthorized,false);
 const summary=await call(root,owner);assert.equal(summary.payload.data.work[0].state,"ASSIGNED");assert.equal(summary.payload.data.controlledLive.authorizationState,"NOT_AUTHORIZED");
 await start(true,true);owner=await login();
 const replay=await call(route+"/prepare",owner,prepare);assert.equal(replay.status,200);assert.equal(replay.payload.data.artifact.id,result.payload.data.artifact.id);
 const revoked=await call(route+"/revoke",owner,{workId});assert.equal(revoked.status,201);assert.equal(revoked.payload.data.grant.status,"REVOKED");
 await start(true,true);owner=await login();
 assert.equal((await call(route+"/prepare",owner,prepare)).status,403);
 const historical=(await call(route,owner)).payload.data.work[0];assert.equal(historical.authorityState,"REVOKED");assert.equal(historical.canRevoke,false);assert.equal(historical.canPrepare,false);assert.equal(historical.findings.artifactRef,result.payload.data.artifact.id);
 assert.equal((await call(root,owner)).payload.data.work[0].state,"ASSIGNED");
});
