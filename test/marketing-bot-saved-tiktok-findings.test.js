"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {projectSavedTikTok}=require("../src/business-os/scout/saved-tiktok-findings");
const scope={organizationId:"org",actorRef:"owner",workId:"work",intakeReceiptRef:"intake"};
function record(n,suggestions,at="2027-01-01T00:00:00.000Z"){
 return {receipt:{...scope,id:"tiktok:"+String(n).padStart(64,"0"),kind:"TIKTOK_PROVIDER_RESEARCH",provider:"TIKTOK_SOCIAL_MCP",tool:"account_user_hashtag_suggestion_get",collectedAt:at,executionAuthorized:false,analystAdvanceAuthorized:false},result:{keyword:"Diet",suggestions}};
}
const data=records=>({workId:"work",executionAuthorized:false,records});
const tag=(name,postCount,viewCount)=>({name,postCount,viewCount});
test("saved TikTok findings deduplicate case and never sum cumulative observations",()=>{
 const a=record(1,[tag("Diet",10,100),tag("diet",10,100),tag("unknown",null,0)]);
 const b=record(2,[tag("DIET",12,120)],"2027-01-01T01:00:00.000Z");
 const p=projectSavedTikTok(data([a,b]),scope);
 assert.deepEqual(p,projectSavedTikTok(data([b,a]),scope));
 assert.equal(p.observations.length,2);assert.equal(p.observations[0].viewCount,120);
 assert.equal(p.observations[1].postCount,null);assert.equal(p.observations[1].viewCount,0);
 assert.equal(p.receiptRefs.length,2);assert.equal(p.analystAdvanceAuthorized,false);
});
test("conflicting same-time counts stay unknown",()=>{
 const a=record(1,[tag("diet",10,100)]),b=record(2,[tag("Diet",10,200)]);
 const p=projectSavedTikTok(data([a,b]),scope);
 assert.deepEqual(p,projectSavedTikTok(data([b,a]),scope));
 assert.equal(p.observations[0].viewCount,null);assert.equal(p.observations[0].postCount,10);
});
test("foreign scope, duplicate receipts, elevated flags and invalid counts fail closed",()=>{
 for(const key of Object.keys(scope)){
  const a=record(1,[]);a.receipt[key]="foreign";assert.throws(()=>projectSavedTikTok(data([a]),scope),/invalid/);
 }
 for(const key of ["executionAuthorized","analystAdvanceAuthorized"]){
  const a=record(1,[]);a.receipt[key]=true;assert.throws(()=>projectSavedTikTok(data([a]),scope),/invalid/);
 }
 const a=record(1,[]);assert.throws(()=>projectSavedTikTok(data([a,a]),scope),/invalid/);
 assert.throws(()=>projectSavedTikTok(data([record(2,[tag("diet",-1,0)])]),scope),/invalid/);
});
test("empty evidence remains unknown and grants no authority",()=>{
 const p=projectSavedTikTok(data([]),scope);assert.deepEqual(p.observations,[]);assert.equal(p.unknowns.length,4);assert.equal(p.executionAuthorized,false);
});
