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

for(const stage of ["FF01_SCOPE","FF02_GRANT","FF03_TOKEN","FF04_ACCOUNT","FF05_PROVIDER","FF06_NORMALIZE","FF07_RECEIPT","FF08_STORAGE","private detail"]){
 test("FFIP runner propagation "+stage,async()=>{
 const run=createProductResearchRunner({plan:()=>({product:"nutrition",queries:[{keyword:"diet"},{keyword:"whole foods"}]}),authorizeBatch:()=>true,research:{run:async()=>{throw Object.assign(Error("private"),{failureStage:stage})}}});
 const r=await run({workId:"work-a",product:"nutrition"},{});assert.equal(r.failureStage,stage==="private detail"?"UNCLASSIFIED":stage);assert.equal(r.status,"PARTIAL");assert.equal(r.completed.length,0);assert.equal(r.executionAuthorized,false);
 });
}
