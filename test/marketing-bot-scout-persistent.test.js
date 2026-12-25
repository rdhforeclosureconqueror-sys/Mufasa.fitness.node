"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const {createPreparationIntake}=require("../src/business-os/organization/preparation-intake");
const {createConstitutionalKernel}=require("../src/business-os/kernel/kernel");
const {createCommandCenterService}=require("../src/business-os/command/service");
const {createControlledLiveService}=require("../src/business-os/real-world/controlled-live");
const org="scout-org",owner={actorRef:"owner",actorOrganizationId:org},scout={actorRef:"scout",actorOrganizationId:org};
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"scout-persistent-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const filePath=path.join(dir,"ops","intake.json"),open=scoutKernel=>createPreparationIntake({filePath,organizationId:org,scoutKernel});
 const intakeIntent={productRef:"push_up",objective:"Prepare first campaign",idempotencyKey:"owner-key"};
 const original=open().submit(intakeIntent,owner);
 const bytes=()=>fs.readFileSync(filePath,"utf8");
 const request={workId:original.work.id,grantId:"grant",policyVersionId:"policy",idempotencyKey:"scout-key"};
 const kernel=({actions=["organization.assign","scout.prepare"],resourceScope="organization:"+org+":work:"+original.work.id,scoutOutcome="ALLOW",grant=true,subject="scout"}={})=>{
  const k=createConstitutionalKernel();
  k.registerActor({id:"SYSTEM",type:"SYSTEM",status:"ACTIVE"});
  k.registerActor({id:"scout",type:"AI_AGENT",status:"ACTIVE"});
  k.registerActor({id:"other",type:"AI_AGENT",status:"ACTIVE"});
  if(grant)k.issueGrant({id:"grant",issuerActorId:"SYSTEM",subjectActorId:subject,actionScopes:actions,resourceScopes:[resourceScope],constraints:{}});
  k.addPolicy({id:"policy",definitionId:"definition",version:1,rules:{"organization.assign":{outcome:"ALLOW"},"scout.prepare":{outcome:scoutOutcome}}});
  return k;
 };
 return {open,filePath,original,request,intakeIntent,kernel,bytes};
}
test("authorized persistent Scout lifecycle preserves intake and canonical evidence across restart",t=>{
 const f=fixture(t),originalState=JSON.parse(f.bytes()),k=f.kernel();
 const result=f.open(k).prepareScout(f.request,scout);
 assert.equal(result.replayed,false);
 assert.equal(result.work.state,"ASSIGNED");assert.equal(result.work.intakeReceiptRef,f.original.receipt.id);
 assert.deepEqual(result.work.authorityRefs,["grant"]);
 assert.equal(result.artifact.status,"REVIEW_REQUIRED");assert.equal(result.artifact.artifactType,"ScoutAssessment");
 assert.equal(result.artifact.assessment.assessment.disposition,"INSUFFICIENT_EVIDENCE");
 assert.equal(result.artifact.assessment.externalExecutionAuthorized,false);
 assert.equal(result.artifact.assessment.analystAdvanceAuthorized,false);
 assert.equal(result.artifact.assessment.policyDecision.outcome,"ALLOW");
 const state=JSON.parse(f.bytes());
 assert.equal(state.version,2);assert.deepEqual(state.records,originalState.records);
 assert.equal(state.preparations.length,1);
 assert.equal(state.preparations[0].assignmentDecision.outcome,"ALLOW");
 assert.deepEqual(result.artifact.sourceEvidenceRefs,[f.original.receipt.id,state.preparations[0].assignmentDecision.id,result.artifact.assessment.policyDecisionRef]);
 const snapshot=f.open().snapshot();
 assert.deepEqual(snapshot.work,[result.work]);assert.deepEqual(snapshot.assignments,[result.assignment]);assert.deepEqual(snapshot.artifacts,[result.artifact]);
 assert.deepEqual(snapshot.events.map(e=>e.type),["OBJECTIVE_CREATED","WORK_CREATED","WORK_ELIGIBLE","ROLE_ASSIGNED","SCOUT_PREPARATION_RECORDED"]);
 const summary=createCommandCenterService({controlledLiveService:createControlledLiveService(),organizationReader:f.open().snapshot}).summary();
 assert.equal(summary.work[0].id,result.work.id);assert.equal(summary.work[0].state,"ASSIGNED");
 assert.equal(summary.controlledLive.authorizationState,"NOT_AUTHORIZED");
 const saved=f.bytes();
 // Fresh kernel represents an independently restored authority provider, not a grant issued by intake.
 const duplicate=f.open(f.kernel()).prepareScout(f.request,scout);
 assert.deepEqual(duplicate,{...result,replayed:true});assert.equal(f.bytes(),saved);
 assert.deepEqual(f.open().submit(f.intakeIntent,owner),{...f.original,replayed:true});
 assert.equal(f.bytes(),saved);
});
test("replay checks current authority; missing or revoked grant cannot retrieve via operation",t=>{
 const f=fixture(t),k=f.kernel(),store=f.open(k);
 store.prepareScout(f.request,scout);const saved=f.bytes();
 k.revokeGrant("grant","SYSTEM");
 assert.throws(()=>store.prepareScout(f.request,scout),/authority_denied/);
 assert.throws(()=>f.open(f.kernel({grant:false})).prepareScout(f.request,scout),/authority_denied/);
 assert.throws(()=>f.open().prepareScout(f.request,scout),/authority_provider_unavailable/);
 assert.equal(f.bytes(),saved);
});
test("unauthorized or incomplete grants and denied preparation never commit partial assignment",t=>{
 const f=fixture(t),saved=f.bytes();
 for(const options of [{grant:false},{actions:["organization.assign"]},{actions:["scout.prepare"]},{resourceScope:"organization:other:work:*"},{subject:"other"},{scoutOutcome:"DENY"}]){
  assert.throws(()=>f.open(f.kernel(options)).prepareScout(f.request,scout),/authority_denied/);
  assert.equal(f.bytes(),saved);assert.equal(f.open().snapshot().work[0].state,"ELIGIBLE");
 }
 assert.equal(f.open().snapshot().artifacts.length,0);
});
test("duplicate work, key conflict, cross-org and untrusted fields are rejected",t=>{
 const f=fixture(t),k=f.kernel(),store=f.open(k);
 store.prepareScout(f.request,scout);const saved=f.bytes();
 for(const input of [{...f.request,idempotencyKey:"different"},{...f.request,policyVersionId:"different"},{...f.request,workId:"other"}]){
  assert.throws(()=>store.prepareScout(input,scout),/scout_preparation_conflict/);
 }
 assert.throws(()=>store.prepareScout(f.request,{...scout,actorRef:"other"}),/scout_preparation_conflict/);
 assert.throws(()=>store.prepareScout(f.request,{...scout,actorOrganizationId:"other"}),/scout_actor_scope_invalid/);
 assert.throws(()=>store.prepareScout({...f.request,actorRef:"forged"},scout),/invalid_scout_preparation_request/);
 assert.equal(f.bytes(),saved);
});
test("legacy attribution receipt cannot stand in for a constitutional grant",t=>{
 const f=fixture(t),saved=f.bytes();
 assert.throws(()=>f.open(f.kernel()).prepareScout({...f.request,grantId:f.original.receipt.id},scout),/authority_denied/);
 assert.equal(f.bytes(),saved);
});
test("corrupted durable findings fail closed including internally rehashed scope violations",t=>{
 const f=fixture(t),k=f.kernel();
 f.open(k).prepareScout(f.request,scout);const saved=f.bytes();
 for(const change of [p=>{p.artifact.assessment.externalExecutionAuthorized=true},p=>{p.work.state="COMPLETED"},p=>{p.assignment.organizationId="other"},p=>{p.assignmentDecision.outcome="DENY"},p=>{p.artifact.assessment.assessment.disposition="SEND_TO_ANALYST"}]){
  const state=JSON.parse(saved),p=state.preparations[0];change(p);
  const {checksum,...value}=p;p.checksum=crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
  const corrupt=JSON.stringify(state);fs.writeFileSync(f.filePath,corrupt);
  assert.throws(()=>f.open().snapshot(),/intake_repository_corrupt/);
  assert.throws(()=>f.open(k).prepareScout(f.request,scout),/intake_repository_corrupt/);
  assert.equal(f.bytes(),corrupt);
 }
});
test("busy store and independent intake remain safe after Scout preparation",t=>{
 const f=fixture(t),k=f.kernel(),store=f.open(k),saved=f.bytes();
 fs.writeFileSync(f.filePath+".lock","occupied");
 assert.throws(()=>store.prepareScout(f.request,scout),/intake_repository_busy/);
 assert.equal(f.bytes(),saved);fs.unlinkSync(f.filePath+".lock");
 store.prepareScout(f.request,scout);
 const second=store.submit({...f.intakeIntent,idempotencyKey:"second"},owner);
 const snapshot=f.open().snapshot();
 assert.equal(snapshot.work.length,2);assert.equal(snapshot.work.find(w=>w.id===second.work.id).state,"ELIGIBLE");
 assert.equal(snapshot.artifacts.length,1);
});

test("advisory preparation never publishes shared lifecycle or outbox events",t=>{
 const f=fixture(t);
 for(const options of [{scoutOutcome:"DENY"},{}]){
  const k=f.kernel(options),beforeEvents=k.repository.data.events.size,beforeOutbox=k.repository.data.outbox.size;
  if(options.scoutOutcome==="DENY")assert.throws(()=>f.open(k).prepareScout(f.request,scout),/authority_denied/);
  else assert.equal(f.open(k).prepareScout(f.request,scout).artifact.status,"REVIEW_REQUIRED");
  assert.equal(k.repository.data.events.size,beforeEvents);
  assert.equal(k.repository.data.outbox.size,beforeOutbox);
  assert.ok(k.repository.data.audit.some(a=>a.eventType==="POLICY_DECISION"));
 }
});
test("a new operating system process recovers the durable advisory projection without issuing grants",t=>{
 const f=fixture(t),result=f.open(f.kernel()).prepareScout(f.request,scout),saved=f.bytes();
 const {execFileSync}=require("node:child_process");
 const output=execFileSync(process.execPath,["-e",
  "const {createPreparationIntake}=require(process.argv[1]);const store=createPreparationIntake({filePath:process.argv[2],organizationId:process.argv[3]});console.log(JSON.stringify(store.snapshot()))",
  require.resolve("../src/business-os/organization/preparation-intake"),f.filePath,org],{encoding:"utf8"});
 const projection=JSON.parse(output);
 assert.deepEqual(projection.work,[result.work]);assert.deepEqual(projection.assignments,[result.assignment]);assert.deepEqual(projection.artifacts,[result.artifact]);
 assert.equal(f.bytes(),saved);
});
