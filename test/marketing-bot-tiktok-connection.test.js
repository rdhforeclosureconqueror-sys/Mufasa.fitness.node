"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const c=require("../src/business-os/scout/tiktok-social-contract");
const {createTikTokConnection,CONSENT,CONNECT,BATCH_CONSENT}=require("../src/business-os/organization/tiktok-connection");
const owner={actorRef:"owner-a",actorOrganizationId:"org-a"},other={actorRef:"owner-b",actorOrganizationId:"org-a"};
const redirectUri="https://example.com/command-center.html";
const metadata={issuer:c.AUTHORITY,authorization_endpoint:c.AUTHORITY+"/tiktok/authorize",registration_endpoint:c.AUTHORITY+"/tiktok/register",token_endpoint:c.AUTHORITY+"/tiktok/token",revocation_endpoint:c.AUTHORITY+"/tiktok/revoke"};
const tool=(name,properties)=>({name,annotations:{readOnlyHint:true},inputSchema:{type:"object",properties,required:Object.keys(properties)}});
const catalog=[tool("account_user_get",{fields:{type:"array",items:{type:"string"}}}),tool("account_user_hashtag_suggestion_get",{keyword:{type:"string"}})];
const json=x=>new Response(JSON.stringify(x),{headers:{"content-type":"application/json"}});
function fixture(t,{discoveryFailure=false}={}){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),"tiktok-connection-"));t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 const calls=[];let username="milelefit",reqNum=0,loseResponse=false,now=Date.parse("2026-12-29T12:00:00Z");
 const opts={directory,key:crypto.randomBytes(32),redirectUri,organizationId:"org-a",expectedHandle:"milelefit",clock:()=>now,
  readSource:w=>w==="work-a"?{productRef:"nutrition",receipt:{id:"receipt-a",actorRef:"owner-a",organizationId:"org-a",executionAuthorized:false},work:{id:w,organizationId:"org-a",missionType:"DISCOVER_CANDIDATE"}}:null,
  fetchImpl:async(url,o)=>{
   calls.push({url,method:o.method});
   if(url===c.RESOURCE_METADATA)throw Error("optional resource discovery must not be required");
   if(url===c.AUTH_METADATA.replace(/\/$/,""))return discoveryFailure?new Response("provider-private-body",{status:503}):json(metadata);
   if(url===metadata.registration_endpoint)return json({client_id:"client-a",redirect_uris:[redirectUri],token_endpoint_auth_method:"none"});
   if(url===metadata.token_endpoint){const form=new URLSearchParams(o.body);assert.equal(form.get("client_id"),"client-a");assert.equal(form.get("redirect_uri"),redirectUri);
    return json({token_type:"Bearer",access_token:"fixture-access",refresh_token:"fixture-refresh",scope:"user.info.username",expires_in:86400,refresh_token_expires_in:31536000});}
   if(url===metadata.revocation_endpoint){const form=new URLSearchParams(o.body);assert.equal(form.get("client_id"),"client-a");assert.ok(["access_token","refresh_token"].includes(form.get("token_type_hint")));return json({});}
   assert.equal(url,c.RESOURCE);assert.equal(o.headers.Authorization,"Bearer fixture-access");
   const req=JSON.parse(o.body);if(loseResponse&&req.params?.name==="account_user_hashtag_suggestion_get")throw Error("simulated lost response");let result;
   if(req.method==="tools/list")result={tools:catalog};
   else{const data=req.params.name==="account_user_get"?{username,followers_count:282}:{suggestions:[{name:"pushupchallenge",post_count:0}]};
    result={content:[{type:"text",text:JSON.stringify({code:0,request_id:"request-"+(++reqNum),data})}]}}
   return json({jsonrpc:"2.0",id:req.id,result});
  }};
 return {directory,calls,service:createTikTokConnection(opts),restart:()=>createTikTokConnection(opts),setHandle:h=>{username=h},advance:ms=>{now+=ms},loseResponse:v=>{loseResponse=v}};
}
const begin=async(s,i=owner)=>{const r=await s.begin({approval:CONNECT},i);return {state:new URL(r.authorizationUrl).searchParams.get("state"),code:"fixture-code"}};
test("owner completes OAuth, verifies account, acquires and persists assignment evidence",async t=>{
 const f=fixture(t),s=f.service;
 assert.equal(s.status(owner).status,"NOT_CONNECTED");
 await assert.rejects(s.begin({},owner),/consent_required/);assert.equal(f.calls.length,0);
 const callback=await begin(s);
 await assert.rejects(s.complete(callback,other),/oauth_state_invalid/);
 const r=await s.complete(callback,owner);assert.equal(r.status,"CONNECTED_VERIFIED_NOW");assert.equal(r.account.username,"milelefit");
 assert.equal(Object.hasOwn(r,"accessToken"),false);
 await assert.rejects(s.complete(callback,owner),/oauth_state_invalid/);
 const restarted=f.restart();assert.equal(restarted.status(owner).status,"AUTHORIZED_UNVERIFIED");
 assert.equal((await restarted.verify(owner)).status,"CONNECTED_VERIFIED_NOW");
 await assert.rejects(restarted.run({workId:"work-a",keyword:"push ups"},owner),/consent_required/);
 await assert.rejects(restarted.run({workId:"work-a",keyword:"push ups",approval:CONSENT},other),/scope_denied/);
 const evidence=await restarted.run({workId:"work-a",keyword:"push ups",approval:CONSENT},owner);
 assert.equal(evidence.receipt.provider,"TIKTOK_SOCIAL_MCP");assert.equal(evidence.result.suggestions[0].viewCount,null);
 assert.equal(f.restart().list("work-a",owner).records.length,1);
 await begin(restarted);assert.equal(f.calls.filter(x=>x.url===metadata.registration_endpoint).length,1);
 const disconnected=await restarted.disconnect({approval:"REVOKE_TIKTOK_ACCESS"},owner);
 assert.equal(disconnected.providerRevoked,true);assert.equal(f.calls.filter(x=>x.url===metadata.revocation_endpoint).length,2);assert.equal(restarted.status(owner).status,"NOT_CONNECTED");
 assert.equal(restarted.list("work-a",owner).records.length,1);
});
test("wrong account does not create or replace stored authorization",async t=>{
 const f=fixture(t);f.setHandle("otheraccount");const cb=await begin(f.service);
 await assert.rejects(f.service.complete(cb,owner),/account_mismatch/);
 assert.equal(f.service.status(owner).status,"NOT_CONNECTED");
 f.setHandle("milelefit");await f.service.complete(await begin(f.service),owner);
 f.setHandle("otheraccount");await assert.rejects(f.service.complete(await begin(f.service),owner),/account_mismatch/);
 assert.equal(f.service.status(owner).status,"AUTHORIZED_UNVERIFIED");
 await assert.rejects(f.service.verify(owner),/account_mismatch/);
});
test("restart during OAuth requires fresh owner authorization; invalid scope makes no provider calls",async t=>{
 const f=fixture(t);const cb=await begin(f.service);const count=f.calls.length;
 await assert.rejects(f.restart().complete(cb,owner),/oauth_state_invalid/);
 await assert.rejects(f.service.begin({approval:CONNECT},{...owner,actorOrganizationId:"org-b"}),/scope_denied/);
 assert.equal(f.calls.length,count);
});

test("direct documented discovery reports safe failure stage without provider body or registration",async t=>{
 const f=fixture(t,{discoveryFailure:true});
 await assert.rejects(f.service.begin({approval:CONNECT},owner),e=>e.code==="tiktok_discovery_http_503"&&!e.message.includes("provider-private-body"));
 assert.equal(f.calls.length,1);assert.equal(f.calls[0].method,"GET");
 assert.equal(f.service.status(owner).status,"NOT_CONNECTED");
});

test("GRM-02C.2 canonical batch preview and exact consent preserve five receipts",async t=>{
 const f=fixture(t),s=f.service;
 const p=s.previewBatch("work-a",owner);assert.equal(p.product,"nutrition");assert.equal(p.keywords.length,5);assert.equal(f.calls.length,0);
 assert.throws(()=>s.previewBatch("work-a",other),/scope_denied/);
 await assert.rejects(s.runBatch({workId:"work-a",keywords:p.keywords,approval:CONSENT},owner),/consent_required/);
 await assert.rejects(s.runBatch({workId:"work-a",keywords:["unapproved"],approval:BATCH_CONSENT},owner),/plan_changed/);
 assert.equal(f.calls.length,0);
 await s.complete(await begin(s),owner);
 const r=await s.runBatch({workId:"work-a",keywords:p.keywords,approval:BATCH_CONSENT},owner);
 assert.equal(r.status,"COMPLETE");assert.equal(r.completed.length,5);
 assert.deepEqual(f.restart().list("work-a",owner).records.map(x=>x.result.keyword),p.keywords);
 const calls=f.calls.length;
 for(const service of [s,f.restart()]){
  const replay=await service.runBatch({workId:"work-a",keywords:p.keywords,approval:BATCH_CONSENT},owner);
  assert.equal(replay.status,"COMPLETE");assert.deepEqual(replay.completed,r.completed);assert.equal(replay.executionAuthorized,false);
  assert.equal(service.batchStatus("work-a",owner).status,"COMPLETE");
 }

 assert.equal(f.calls.length,calls);
});

test("retry cooldown survives restart and permits fresh consent after window",async t=>{
 const f=fixture(t),s=f.service;
 await s.complete(await begin(s),owner);
 const p=s.previewBatch("work-a",owner),body={workId:"work-a",keywords:p.keywords,approval:BATCH_CONSENT};
 f.setHandle("wrongaccount");
 for(let i=0;i<3;i++)assert.equal((await s.runBatch(body,owner)).status,"PARTIAL");
 const calls=f.calls.length;
 const blocked=await f.restart().runBatch(body,owner);
 assert.equal(blocked.reason,"RETRY_BUDGET_EXHAUSTED");assert.equal(f.calls.length,calls);
 f.advance(900000);f.setHandle("milelefit");
 const result=await f.restart().runBatch(body,owner);
 assert.equal(result.status,"COMPLETE");assert.equal(result.completed.length,5);
});

test("ambiguous provider outcome survives restart and blocks immediate reacquisition",async t=>{
 const f=fixture(t),s=f.service;
 await s.complete(await begin(s),owner);
 const p=s.previewBatch("work-a",owner),body={workId:"work-a",keywords:p.keywords,approval:BATCH_CONSENT};
 f.loseResponse(true);
 const first=await s.runBatch(body,owner);assert.equal(first.status,"UNCERTAIN");
 const calls=f.calls.length;
 assert.equal(f.restart().batchStatus("work-a",owner).status,"UNCERTAIN");
 assert.equal((await f.restart().runBatch(body,owner)).status,"UNCERTAIN");assert.equal(f.calls.length,calls);
 f.advance(900000);f.loseResponse(false);
 assert.equal((await f.restart().runBatch(body,owner)).status,"COMPLETE");
});

test("legacy uncertain plan preserves cooldown and reconciles receipts on approved migration",async t=>{
 const f=fixture(t),s=f.service;
 await s.complete(await begin(s),owner);
 const diet=await s.run({workId:"work-a",keyword:"Diet",approval:CONSENT},owner);
 const holistic=await s.run({workId:"work-a",keyword:"holisticnutrition",approval:CONSENT},owner);
 const legacy=["holistic nutrition","whole foods","diet","calorie tracking","sports nutrition"];
 const hash=crypto.createHash("sha256").update(JSON.stringify(["nutrition",legacy])).digest("hex");
 const state=require("../src/business-os/organization/batch-execution-state").createBatchExecutionState(path.join(f.directory,"batch-state"));
 const scope=["org-a","owner-a","work-a","receipt-a"];
 state.save(scope,{planHash:hash,status:"UNCERTAIN",completed:[],attempts:1,windowStartedAt:Date.parse("2026-12-29T12:00:00Z"),updatedAt:"2026-12-29T12:00:00.000Z"});
 const restarted=f.restart(),p=restarted.previewBatch("work-a",owner),body={workId:"work-a",keywords:p.keywords,approval:BATCH_CONSENT};
 const calls=f.calls.length;
 assert.equal(restarted.batchStatus("work-a",owner).completed.length,2);
 await assert.rejects(restarted.runBatch({...body,keywords:legacy},owner),/plan_changed/);
 assert.equal((await restarted.runBatch(body,owner)).status,"UNCERTAIN");
 assert.equal(f.calls.length,calls);
 f.advance(900000);
 const result=await f.restart().runBatch(body,owner);
 assert.equal(result.status,"COMPLETE");assert.equal(result.completed.length,5);
 assert.equal(result.completed.find(e=>e.keyword==="diet").receiptId,diet.receipt.id);
 assert.equal(result.completed.find(e=>e.keyword==="holisticnutrition").receiptId,holistic.receipt.id);
 assert.equal(state.read(scope).legacyPlanHash,hash);
 assert.equal(f.restart().list("work-a",owner).records.length,5);
});
