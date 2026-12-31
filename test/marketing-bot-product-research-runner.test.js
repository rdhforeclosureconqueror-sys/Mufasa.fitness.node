"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createProductResearchRunner}=require("../src/business-os/organization/product-research-runner");
const {createProductResearchPlanner}=require("../src/business-os/scout/product-research-planner");
const identity={actorRef:"owner",actorOrganizationId:"org"},input={workId:"work:1",product:"Nutrition Lab"};
function setup({authorizeBatch=()=>true,failAt=0}={}){
 const calls=[];
 const run=createProductResearchRunner({plan:createProductResearchPlanner({readPortfolio:()=>({sources:[]})}),authorizeBatch,research:{async run({workId,keyword},i){assert.equal(i,identity);calls.push(keyword);if(calls.length===failAt)throw Error("provider");return {receipt:{id:"tiktok:"+calls.length,workId,executionAuthorized:false,analystAdvanceAuthorized:false},result:{keyword}}}}});
 return {run,calls};
}
test("GRM-02B automatically executes five bounded queries in sequence",async()=>{const {run,calls}=setup();const r=await run(input,identity);assert.equal(r.status,"COMPLETE");assert.equal(calls.length,5);assert.deepEqual(r.completed.map(x=>x.keyword),calls);assert.equal(r.executionAuthorized,false)});
test("GRM-02B denies batch without grant before acquisition",async()=>{const {run,calls}=setup({authorizeBatch:()=>false});await assert.rejects(run(input,identity),/grant_required/);assert.equal(calls.length,0)});
test("GRM-02B stops on first provider failure and preserves completed references",async()=>{const {run,calls}=setup({failAt:2});const r=await run(input,identity);assert.equal(r.status,"PARTIAL");assert.equal(calls.length,2);assert.equal(r.completed.length,1);assert.equal(r.remaining.length,4)});
test("GRM-02B rechecks batch authority before each query",async()=>{let checks=0;const {run,calls}=setup({authorizeBatch:()=>++checks<=2});const r=await run(input,identity);assert.equal(r.reason,"GRANT_UNAVAILABLE");assert.equal(calls.length,1)});

test("GRM-02C.9B reconciles scoped case-equivalent receipts but not spaced or foreign queries",async()=>{
 const calls=[],entry=(keyword,workId="work:1")=>({receipt:{id:"tiktok:"+keyword,workId,executionAuthorized:false,analystAdvanceAuthorized:false},result:{keyword}});
 const run=createProductResearchRunner({plan:createProductResearchPlanner({readPortfolio:()=>({sources:[]})}),authorizeBatch:()=>true,research:{list:()=>({records:[entry("Diet"),entry("holisticnutrition"),entry("whole foods"),entry("sportsnutrition","foreign")]}),async run({keyword}){calls.push(keyword);return entry(keyword)}}});
 const result=await run(input,identity);
 assert.equal(result.status,"COMPLETE");
 assert.deepEqual(calls,["wholefoods","calorietracking","sportsnutrition"]);
 assert.equal(result.completed.find(e=>e.keyword==="diet").receiptId,"tiktok:Diet");
});
