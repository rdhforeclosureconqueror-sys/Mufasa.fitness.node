"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {create}=require("../public/command-center-tiktok");
const scope={ownerRef:"owner-a",organizationId:"org-a"};
const root="/api/admin/business-os/command/tiktok";
function fixture({failureMessage,previewFailure,savedKeyword="push ups",batchFailure=false,readbackFailure=false}={}){
 const elements=new Map(),element=()=>({hidden:false,disabled:false,checked:false,value:"",textContent:"",children:[],append(x){this.children.push(x)},replaceChildren(){this.children=[]}});
 const doc={getElementById:id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)},createElement:element};
 let readbackFailed=false;
 let auth={isAuthenticated:true,user:{id:"owner-a"},token:"fixture"},navigated=null;
 const calls=[],data={workId:"work-a",executionAuthorized:false,records:[{receipt:{id:"receipt-a",workId:"work-a",provider:"TIKTOK_SOCIAL_MCP",executionAuthorized:false,analystAdvanceAuthorized:false,collectedAt:"2026-12-29T12:00:00Z",limitations:["Recommendations are not demand."]},result:{keyword:savedKeyword,account:{followers:282},suggestions:[{name:"pushups",postCount:0,viewCount:null}]}}]};
 const ui=create({document:doc,auth:()=>auth,navigate:url=>{navigated=url},request:async(url,opts)=>{
  calls.push({url,opts});if(url===root)return {status:"AUTHORIZED_UNVERIFIED",executionAuthorized:false};
  if(url===root+"/verify")return {status:"CONNECTED_VERIFIED_NOW",executionAuthorized:false,account:{username:"milelefit",followers:282},verifiedAt:"2026-12-29T12:00:00Z"};
  if(url===root+"/begin"&&failureMessage)throw Error(failureMessage);
  if(url===root+"/begin")return {authorizationUrl:"https://business-api.tiktok.com/open_mcp/tt-ads-mcp-organic-social/oauth/tiktok/authorize?state=fixture",executionAuthorized:false};
  if(url===root+"/batch/work-a"&&previewFailure)throw Error(previewFailure);
  if(url===root+"/batch/work-a")return {workId:"work-a",product:"fitness",keywords:["push ups"],executionAuthorized:false};
  if(url===root+"/batch-status/work-a")return {workId:"work-a",status:batchFailure||readbackFailed?"COMPLETE":"NOT_STARTED",completed:batchFailure||readbackFailed?[{keyword:"push ups",receiptId:"receipt-a"}]:[],remaining:batchFailure||readbackFailed?[]:["push ups"],executionAuthorized:false,analystAdvanceAuthorized:false};
  if(url===root+"/batch"&&batchFailure)throw Error("response lost");
  if(url===root+"/batch")return {status:"COMPLETE",completed:[{keyword:"push ups",receiptId:"receipt-a"}],executionAuthorized:false,analystAdvanceAuthorized:false};
  if(url===root+"/research")return {receipt:{workId:"work-a",executionAuthorized:false}};
  if(url===root+"/research/work-a"){if(readbackFailure&&!readbackFailed){readbackFailed=true;throw Error("readback lost")}return data;}throw Error("unexpected");
 }});
 return {ui,$:doc.getElementById,calls,get navigated(){return navigated},logout:()=>{auth=null}};
}
test("TikTok owner controls require explicit consent and verified account; saved research preserves unknown counts",async()=>{
 const f=fixture(),$=f.$;f.ui.update(scope,"work-a",true);
 assert.equal($("tiktokScoutPanel").hidden,false);
 assert.equal($("tiktokScoutConnect").disabled,true);
 assert.equal($("tiktokScoutRun").disabled,true);
 await $("tiktokScoutRefresh").onclick();
 await $("tiktokScoutVerify").onclick();
 assert.match($("tiktokScoutStatus").textContent,/CONNECTED.*milelefit/);
 $("tiktokScoutKeyword").value="push ups";$("tiktokScoutResearchConsent").checked=true;$("tiktokScoutResearchConsent").onchange();
 assert.equal($("tiktokScoutRun").disabled,false);
 await $("tiktokScoutRun").onclick();
 assert.equal(JSON.parse(f.calls.find(x=>x.url===root+"/research").opts.body).approval,"APPROVE_TIKTOK_READ_ONLY_RESEARCH");
 assert.match($("tiktokScoutResults").children.map(x=>x.textContent).join(" "),/Posts: 0.*Views: UNKNOWN/);
 assert.equal($("tiktokScoutRun").disabled,true);
 f.ui.update(scope,"work-b",true);assert.equal($("tiktokScoutResults").children.length,0);
 f.logout();f.ui.update(scope,"work-b",true);assert.equal($("tiktokScoutPanel").hidden,true);
});
test("connection starts only with explicit consent and a pinned authorization destination",async()=>{
 const f=fixture(),$=f.$;f.ui.update(scope,"",true);await $("tiktokScoutConnect").onclick();assert.equal(f.calls.length,0);
 $("tiktokScoutConsent").checked=true;$("tiktokScoutConsent").onchange();await $("tiktokScoutConnect").onclick();
 assert.match(f.navigated,/^https:\/\/business-api\.tiktok\.com\//);
 assert.equal(JSON.parse(f.calls[0].opts.body).approval,"CONNECT_TIKTOK_READ_ONLY");
});
test("new protected routes are represented in the source inventory contract",()=>{
 const contract=require("../config/route-authorization-contract");
 const routes=contract.filter(x=>x.path===root||x.path.startsWith(root+"/"));
 assert.equal(routes.length,9);
 const server=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
 for(const r of routes){
  assert.equal(r.authentication,"required");assert.deepEqual(r.allowedRoles,["super_admin"]);
  assert.equal(r.featureFlag,"ENABLE_MARKETING_TIKTOK_SCOUT");
  assert.ok(server.includes("app."+r.method.toLowerCase()+'("'+r.path+'",...guard,'));
 }
});

test("connection errors show only safe stage or generic status, not arbitrary provider content",async()=>{
 for(const [failureMessage,expected] of [["Command state unavailable (503): TikTok request rejected or unconfirmed: tiktok_discovery_http_503","tiktok_discovery_http_503"],["Command state unavailable (503): token=secret-fixture","http_503"]]){
  const f=fixture({failureMessage}),$=f.$;f.ui.update(scope,"",true);
  $("tiktokScoutConsent").checked=true;await $("tiktokScoutConnect").onclick();
  assert.ok($("tiktokScoutStatus").textContent.includes(expected));assert.ok(!$("tiktokScoutStatus").textContent.includes("secret-fixture"));assert.equal(f.navigated,null);
 }
});

test("GRM-02C.3 batch interface previews, requires consent, confirms persisted receipts and clears stale plans",async()=>{
 const f=fixture(),$=f.$;f.ui.update(scope,"work-a",true);
 await $("tiktokScoutRefresh").onclick();await $("tiktokScoutVerify").onclick();
 await $("tiktokBatchRun").onclick();assert.equal(f.calls.filter(x=>x.url===root+"/batch").length,0);
 await $("tiktokBatchPreview").onclick();assert.equal($("tiktokBatchRun").disabled,true);
 $("tiktokBatchConsent").checked=true;$("tiktokBatchConsent").onchange();assert.equal($("tiktokBatchRun").disabled,false);
 f.ui.update(scope,"work-b",true);f.ui.update(scope,"work-a",true);assert.equal($("tiktokBatchRun").disabled,true);
 await $("tiktokBatchPreview").onclick();$("tiktokBatchConsent").checked=true;$("tiktokBatchConsent").onchange();
 await $("tiktokBatchRun").onclick();
 assert.deepEqual(JSON.parse(f.calls.find(x=>x.url===root+"/batch").opts.body),{workId:"work-a",keywords:["push ups"],approval:"APPROVE_TIKTOK_PRODUCT_READ_ONLY_RESEARCH"});
 assert.match($("tiktokScoutStatus").textContent,/COMPLETE.*1 of 1.*Saved evidence verified/);
 assert.equal($("tiktokBatchRun").disabled,true);
});

test("GRM-02C.5 status readback preserves last live verification for the same owner",async()=>{
 const f=fixture(),$=f.$;f.ui.update(scope,"work-a",true);
 await $("tiktokScoutRefresh").onclick();await $("tiktokScoutVerify").onclick();
 await $("tiktokScoutRefresh").onclick();assert.match($("tiktokScoutStatus").textContent,/CONNECTED.*Last verified/);
 await $("tiktokBatchPreview").onclick();$("tiktokBatchConsent").checked=true;$("tiktokBatchConsent").onchange();assert.equal($("tiktokBatchRun").disabled,false);
 f.logout();f.ui.update(scope,"work-a",true);assert.equal($("tiktokBatchRun").disabled,true);
});

test("GRM-02C.6 preview errors appear locally and never enable consent",async()=>{
 const f=fixture({previewFailure:"Command state unavailable (400): TikTok request rejected or unconfirmed: tiktok_batch_product_unsupported"}),$=f.$;
 f.ui.update(scope,"work-a",true);await $("tiktokBatchPreview").onclick();
 assert.match($("tiktokBatchStatus").textContent,/tiktok_batch_product_unsupported/);assert.equal($("tiktokBatchConsent").disabled,true);assert.equal($("tiktokBatchRun").disabled,true);
});
test("GRM-02C.6 successful preview displays plan readiness",async()=>{
 const f=fixture(),$=f.$;f.ui.update(scope,"work-a",true);await $("tiktokBatchPreview").onclick();
 assert.match($("tiktokBatchStatus").textContent,/Plan ready · 1 queries/);assert.equal($("tiktokBatchConsent").disabled,false);assert.equal($("tiktokBatchRun").disabled,true);
});

test("case-equivalent saved receipt confirms completed batch including lost response recovery",async()=>{
 for(const [batchFailure,readbackFailure] of [[false,false],[true,false],[false,true]]){
 const f=fixture({savedKeyword:"Push Ups",batchFailure,readbackFailure}),$=f.$;f.ui.update(scope,"work-a",true);
 await $("tiktokScoutRefresh").onclick();await $("tiktokScoutVerify").onclick();await $("tiktokBatchPreview").onclick();$("tiktokBatchConsent").checked=true;await $("tiktokBatchRun").onclick();
 assert.match($("tiktokScoutStatus").textContent,/COMPLETE.*Saved evidence verified/);
 assert.equal(f.calls.filter(x=>x.url===root+"/batch").length,1);f.ui.invalidate();
 }
});
