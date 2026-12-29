"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createTikTokAssignmentResearch}=require("../src/business-os/organization/tiktok-assignment-research");
const owner={actorRef:"owner-a",actorOrganizationId:"org-a"},input={workId:"work-a",keyword:"push ups"};
const providerResult=(keyword,extra={})=>({account:{username:"milelefit",followers:282,requestId:"account-1"},
 keyword,suggestions:[{name:"pushupchallenge",postCount:0,viewCount:null}],requestId:"research-1",executionAuthorized:false,...extra});
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"scout-tiktok-evidence-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const filePath=path.join(dir,"evidence.json");
 let grant=true,sourceId="receipt-a",actor="owner-a",calls=0,tokens=0,response=(k)=>providerResult(k),grantInput;
 const opts={filePath,organizationId:"org-a",expectedHandle:"milelefit",clock:()=>new Date("2026-12-29T12:00:00.000Z"),
  readSource:workId=>workId==="work-a"?{receipt:{id:sourceId,actorRef:actor,organizationId:"org-a",executionAuthorized:false},
   work:{id:workId,organizationId:"org-a",missionType:"DISCOVER_CANDIDATE"}}:null,
  authorizeResearch:g=>{grantInput=g;return grant},
  vault:{getAccessToken:async i=>{tokens++;assert.deepEqual(i,{organizationId:"org-a",actorRef:"owner-a"});return "fixture-token"}},
  client:{researchHashtags:async(token,handle,k)=>{calls++;assert.equal(token,"fixture-token");assert.equal(handle,"milelefit");return response(k)}}};
 return {service:createTikTokAssignmentResearch(opts),restart:()=>createTikTokAssignmentResearch(opts),filePath,
  get calls(){return calls},get tokens(){return tokens},get grantInput(){return grantInput},
  grant:x=>{grant=x},source:x=>{sourceId=x},actor:x=>{actor=x},response:x=>{response=x}};
}
test("provider observations persist across restart with exact scope, source and unknown counts",async t=>{
 const f=fixture(t),r=await f.service.run(input,owner);
 assert.equal(r.replayed,false);assert.equal(r.receipt.provider,"TIKTOK_SOCIAL_MCP");
 assert.equal(r.receipt.tool,"account_user_hashtag_suggestion_get");
 assert.equal(r.receipt.intakeReceiptRef,"receipt-a");assert.equal(r.receipt.actorRef,"owner-a");
 assert.equal(r.receipt.collectedAt,"2026-12-29T12:00:00.000Z");
 assert.equal(r.receipt.executionAuthorized,false);assert.equal(r.receipt.analystAdvanceAuthorized,false);
 assert.equal(r.result.suggestions[0].postCount,0);assert.equal(r.result.suggestions[0].viewCount,null);
 assert.equal(f.grantInput.keyword,"push ups");assert.equal(f.grantInput.workId,"work-a");
 assert.deepEqual(f.restart().list("work-a",owner).records,[{receipt:r.receipt,result:r.result,checksum:r.checksum}]);
 const raw=fs.readFileSync(f.filePath,"utf8");assert.ok(!raw.includes("fixture-token"));
 assert.equal(fs.statSync(f.filePath).mode&0o777,0o600);
});
test("scope and explicit provider grant required before any credential or network access",async t=>{
 const f=fixture(t);
 for(const i of [{...owner,actorRef:"owner-b"},{...owner,actorOrganizationId:"org-b"},{}])
  await assert.rejects(f.service.run(input,i),/scope_denied/);
 await assert.rejects(f.service.run({...input,observations:[]},owner),/request_invalid/);
 for(const grant of [false,undefined,Promise.resolve(true)]){
  f.grant(grant);await assert.rejects(f.service.run(input,owner),/grant_required/);
 }
 assert.equal(f.tokens,0);assert.equal(f.calls,0);assert.equal(fs.existsSync(f.filePath),false);
});
test("revoked grant or changed canonical receipt during acquisition prevents persistence",async t=>{
 const f=fixture(t);
 f.response(k=>{f.grant(false);return providerResult(k)});
 await assert.rejects(f.service.run(input,owner),/grant_required/);assert.equal(fs.existsSync(f.filePath),false);
 f.grant(true);f.response(k=>{f.source("receipt-new");return providerResult(k)});
 await assert.rejects(f.service.run(input,owner),/scope_denied/);assert.equal(fs.existsSync(f.filePath),false);
});
test("provider request replay is immutable and conflicting evidence is rejected",async t=>{
 const f=fixture(t),first=await f.service.run(input,owner),second=await f.restart().run(input,owner);
 assert.equal(second.replayed,true);assert.equal(second.receipt.id,first.receipt.id);
 assert.equal(f.service.list("work-a",owner).records.length,1);
 f.response(k=>providerResult(k,{suggestions:[{name:"different",postCount:1,viewCount:null}]}));
 await assert.rejects(f.service.run(input,owner),/request_conflict/);
 assert.equal(f.service.list("work-a",owner).records[0].result.suggestions[0].name,"pushupchallenge");
});
test("invalid provider evidence cannot enter repository; read scope and tampering fail closed",async t=>{
 const f=fixture(t);
 for(const extra of [{account:{username:"other",followers:1,requestId:"account-1"}},{executionAuthorized:true},{suggestions:[{name:"x",postCount:-1,viewCount:null}]}]){
  f.response(k=>providerResult(k,extra));await assert.rejects(f.service.run(input,owner),/response_invalid/);
 }
 f.response(k=>providerResult(k));await f.service.run(input,owner);
 assert.throws(()=>f.service.list("work-a",{...owner,actorRef:"owner-b"}),/scope_denied/);
 f.source("receipt-new");assert.deepEqual(f.service.list("work-a",owner).records,[]);f.source("receipt-a");
 const data=JSON.parse(fs.readFileSync(f.filePath,"utf8"));data.records[0].result.suggestions[0].postCount=999;
 fs.writeFileSync(f.filePath,JSON.stringify(data));assert.throws(()=>f.service.list("work-a",owner),/evidence_corrupt/);
});
test("single writer rejects concurrent acquisition before network access",async t=>{
 const f=fixture(t);let started,release;
 const ready=new Promise(r=>{started=r});
 f.response(k=>{started();return new Promise(r=>{release=()=>r(providerResult(k))})});
 const first=f.service.run(input,owner);await ready;
 await assert.rejects(f.restart().run(input,owner),/evidence_busy/);assert.equal(f.calls,1);assert.equal(f.tokens,1);
 release();await first;assert.equal(f.service.list("work-a",owner).records.length,1);
});
