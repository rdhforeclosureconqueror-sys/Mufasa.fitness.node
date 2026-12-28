"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createAssignmentResearch,MODE}=require("../src/business-os/organization/assignment-research");
const {createPreparationIntake}=require("../src/business-os/organization/preparation-intake");
const clock=()=>new Date("2026-12-28T16:00:00Z"),owner={actorRef:"owner",actorOrganizationId:"org"};
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"assignment-research-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const intake=createPreparationIntake({filePath:path.join(dir,"intake.json"),organizationId:"org",clock});
 const workId=intake.submit({productRef:"push_up",objective:"Prepare acquisition campaign",idempotencyKey:"a"},owner).work.id;
 const filePath=path.join(dir,"research.json"),create=()=>createAssignmentResearch({filePath,organizationId:"org",readSource:intake.getIntakeSource,clock});
 return {intake,workId,filePath,create,store:create(),payload:{workId,approval:MODE,sourceRef:"metricool:fixture",startDate:"2026-12-01",endDate:"2026-12-27",followersDate:"2026-12-26",metrics:{reportedVideos:1,views:28,likes:2,comments:0,shares:null,followers:282}}};
}
test("owner-approved aggregate import produces attributable attention triage and survives restart without changing canonical assignment",t=>{
 const f=fixture(t),before=f.intake.snapshot(),a=f.store.submit(f.payload,owner);
 assert.equal(a.replayed,false);assert.equal(a.receipt.executionAuthorized,false);
 assert.equal(a.result.observations[0].evidenceClassification,"HUMAN_APPROVED_RESEARCH");assert.equal(a.result.observations[0].signalType,"ATTENTION");
 assert.ok(a.result.observations[0].sourceEvidenceRefs.includes(a.receipt.id));
 assert.equal(a.intent.metrics.comments,0);assert.equal(a.intent.metrics.shares,null);
 assert.notEqual(a.result.assessment.disposition,"SEND_TO_ANALYST");assert.equal(a.result.analystAdvanceAuthorized,false);assert.equal(a.result.externalExecutionAuthorized,false);
 const b=f.create().submit(f.payload,owner);assert.equal(b.replayed,true);assert.equal(b.receipt.id,a.receipt.id);
 assert.equal(f.create().list(f.workId,owner).records.length,1);assert.deepEqual(f.intake.snapshot(),before);
 const changed=f.create().submit({...f.payload,metrics:{...f.payload.metrics,views:29}},owner);assert.notEqual(changed.receipt.id,a.receipt.id);assert.equal(f.store.list(f.workId,owner).records.length,2);
});
test("research ownership and organization are checked against original intake",t=>{
 const f=fixture(t);for(const identity of [{actorRef:"other",actorOrganizationId:"org"},{actorRef:"owner",actorOrganizationId:"other"}]){
 assert.throws(()=>f.store.submit(f.payload,identity),/scope_denied/);assert.throws(()=>f.store.list(f.workId,identity),/scope_denied/)}
 assert.throws(()=>f.store.submit({...f.payload,workId:"missing"},owner),/scope_denied/);
 assert.equal(fs.existsSync(f.filePath),false);
});
test("reject malformed, private, unsupported or future input without writes",t=>{
 const f=fixture(t);for(const patch of [{approval:"PUBLISH"},{sourceRef:"https://other.example"},{sourceRef:"metricool:user@example.com"},{endDate:"2026-12-29"},{startDate:"2026-02-30"},{followersDate:null},{grantId:"forged"},{metrics:{...f.payload.metrics,views:-1}},{metrics:{...f.payload.metrics,views:1.5}},{metrics:{...f.payload.metrics,views:"28"}},{metrics:{...f.payload.metrics,customer:"private"}}])assert.throws(()=>f.store.submit({...f.payload,...patch},owner));
 assert.equal(fs.existsSync(f.filePath),false);
});
test("stored evidence fails closed after alteration; original intake remains readable",t=>{
 const f=fixture(t);f.store.submit(f.payload,owner);const d=JSON.parse(fs.readFileSync(f.filePath,"utf8"));d.records[0].intent.metrics.views=999;fs.writeFileSync(f.filePath,JSON.stringify(d));
 assert.throws(()=>f.store.list(f.workId,owner),/repository_corrupt/);assert.throws(()=>f.store.submit(f.payload,owner),/repository_corrupt/);assert.equal(f.intake.getIntakeSource(f.workId).work.id,f.workId);
});
