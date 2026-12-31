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

test("terminated local writer releases kernel lock without deleting lock inode",{skip:process.platform!=="linux"},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"batch-crash-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const {spawnSync}=require("node:child_process");
 const modulePath=require.resolve("../src/business-os/organization/batch-execution-state");
 const child=spawnSync(process.execPath,["-e","const s=require(process.argv[1]).createBatchExecutionState(process.argv[2]);if(!s.acquire(['org','work']))process.exit(2);process.kill(process.pid,'SIGKILL')",modulePath,dir]);
 assert.equal(child.signal,"SIGKILL");
 const state=createBatchExecutionState(dir);assert.equal(state.lockStatus(["org","work"]),"FREE");
 const release=state.acquire(["org","work"]);assert.equal(typeof release,"function");assert.equal(state.acquire(["org","work"]),null);release();
});

test("later saved evidence survives failure of first missing query",async()=>{
 const keys=["diet","whole foods","sports nutrition"],calls=[];
 const entry=k=>({receipt:{id:"receipt-"+k,workId:"work",executionAuthorized:false,analystAdvanceAuthorized:false},result:{keyword:k}});
 const run=createProductResearchRunner({plan:()=>({product:"nutrition",queries:keys.map(keyword=>({keyword}))}),authorizeBatch:()=>true,research:{list:()=>({records:[entry(keys[2])]}),run:async({keyword})=>{calls.push(keyword);throw Error("fixture failure")}}});
 const r=await run({workId:"work",product:"nutrition"},{});
 assert.equal(r.status,"PARTIAL");assert.deepEqual(calls,[keys[0]]);assert.deepEqual(r.completed,[{keyword:keys[2],receiptId:"receipt-"+keys[2]}]);assert.deepEqual(r.remaining,keys.slice(0,2));
});

test("runtime probe excludes competing lock and leaves no probe artifacts",t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"batch-probe-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 assert.equal(createBatchExecutionState(dir).preflight(),true);assert.deepEqual(fs.readdirSync(dir),[]);
});
