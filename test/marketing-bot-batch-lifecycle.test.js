"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createBatchExecutionState}=require("../src/business-os/organization/batch-execution-state");
const {createProductResearchRunner}=require("../src/business-os/organization/product-research-runner");
test("batch state persists across instances and excludes concurrent writers",t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"batch-state-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const a=createBatchExecutionState(dir),b=createBatchExecutionState(dir),scope=["org","owner","work","receipt"];
 const release=a.acquire(scope);assert.equal(typeof release,"function");assert.equal(b.acquire(scope),null);
 a.save(scope,{planHash:"fixture",status:"RUNNING",completed:[]});assert.equal(b.read(scope).status,"RUNNING");assert.equal(b.read(["other",...scope.slice(1)]),null);
 release();const next=b.acquire(scope);assert.equal(typeof next,"function");next();
});
for(const count of [0,1,2])test("batch reconciles "+count+" saved queries without reacquisition",async()=>{
 const keys=["diet","whole foods"],calls=[],progress=[];
 const entry=k=>({receipt:{id:"receipt-"+k,workId:"work",executionAuthorized:false,analystAdvanceAuthorized:false},result:{keyword:k}});
 const run=createProductResearchRunner({plan:()=>({product:"nutrition",queries:keys.map(keyword=>({keyword}))}),authorizeBatch:()=>true,research:{list:()=>({records:keys.slice(0,count).map(entry)}),run:async({keyword})=>{calls.push(keyword);return entry(keyword)}},onProgress:entries=>progress.push(entries.length)});
 const r=await run({workId:"work",product:"nutrition"},{});assert.equal(r.status,"COMPLETE");assert.deepEqual(calls,keys.slice(count));assert.deepEqual(progress,[1,2]);assert.equal(r.executionAuthorized,false);
});
