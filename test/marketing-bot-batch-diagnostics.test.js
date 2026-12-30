"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createProductResearchRunner}=require("../src/business-os/organization/product-research-runner");
for(const [error,expected] of [[Object.assign(Error("private provider detail"),{code:"tiktok_research_grant_required"}),"tiktok_research_grant_required"],[Object.assign(Error("private provider detail"),{code:"SECRET token"}),"acquisition_unknown"]]){
 test("batch diagnostic "+expected,async()=>{
  let calls=0;
  const run=createProductResearchRunner({plan:()=>({product:"nutrition",queries:[{keyword:"holistic nutrition"},{keyword:"diet"}]}),authorizeBatch:()=>true,research:{run:async()=>{calls++;throw error}}});
  const r=await run({workId:"work-a",product:"nutrition"},{});
  assert.equal(r.status,"PARTIAL");assert.equal(r.failureCode,expected);assert.equal(calls,1);assert.deepEqual(r.completed,[]);assert.deepEqual(r.remaining,["holistic nutrition","diet"]);assert.equal(r.executionAuthorized,false);assert.equal(r.analystAdvanceAuthorized,false);assert.ok(!JSON.stringify(r).includes("private provider detail"));
 });
}
