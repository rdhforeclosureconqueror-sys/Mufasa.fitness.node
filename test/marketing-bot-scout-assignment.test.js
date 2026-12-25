"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createPreparationIntake}=require("../src/business-os/organization/preparation-intake");
const {createConstitutionalKernel}=require("../src/business-os/kernel/kernel");
const {createRoleConfigurationRegistry}=require("../src/business-os/organization/roles");
const {createOrganizationalCoordinator}=require("../src/business-os/organization/coordinator");
const {evaluateScoutPreparation}=require("../src/business-os/organization/scout-preparation");

function fixture(t,{scope,actions=["organization.assign","scout.prepare"],outcome="ALLOW",role="SMART_SCOUT",actor="scout",expiresAt}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"scout-assignment-"));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const filePath=path.join(dir,"intake.json"),organizationId="org";
 const intake=createPreparationIntake({filePath,organizationId});
 const original=intake.submit({productRef:"push_up",objective:"Prepare first campaign",idempotencyKey:"campaign-1"},{actorRef:"owner",actorOrganizationId:organizationId});
 const kernel=createConstitutionalKernel();
 kernel.registerActor({id:"SYSTEM",type:"SYSTEM",status:"ACTIVE"});
 kernel.registerActor({id:"scout",type:"AI_AGENT",status:"ACTIVE"});
 kernel.registerActor({id:"other",type:"AI_AGENT",status:"ACTIVE"});
 const resourceScope="organization:org:work:"+original.work.id;
 kernel.issueGrant({id:"grant",issuerActorId:"SYSTEM",subjectActorId:actor,actionScopes:actions,resourceScopes:[scope||resourceScope],constraints:{},...(expiresAt?{expiresAt}:{})});
 kernel.addPolicy({id:"policy",definitionId:"definition",version:1,rules:{"organization.assign":{outcome},"scout.prepare":{outcome:"ALLOW"}}});
 const roles=createRoleConfigurationRegistry({organizationId});roles.registerDefaults();
 let calls=0;
 const coordinator=createOrganizationalCoordinator({organizationId,roleRegistry:roles,kernel,runtimeInvoker:async()=>{calls++;throw Error("unexpected execution")}});
 coordinator.objective(original.objective);
 coordinator.createWork({...original.work,eligibleRoleIds:[role],idempotencyKey:"campaign-1"});
 const args={actorRef:"scout",grantId:"grant",policyVersionId:"policy",intentId:"assignment-1",intakeReceiptRef:original.receipt.id};
 return {intake,original,kernel,coordinator,args,filePath,calls:()=>calls};
}
test("receipt-linked assignment uses canonical grant and keeps immutable intake bytes",async t=>{
 const f=fixture(t),before=fs.readFileSync(f.filePath,"utf8");
 const {assignment,decision}=f.coordinator.assignPreparation(f.original.work.id,f.args);
 const work=f.coordinator.getWork(f.original.work.id);
 assert.equal(work.state,"ASSIGNED");assert.equal(work.version,2);
 assert.equal(work.intakeReceiptRef,f.original.receipt.id);
 assert.deepEqual(work.authorityRefs,["grant"]);
 assert.equal(assignment.roleId,"SMART_SCOUT");assert.equal(decision.outcome,"ALLOW");
 assert.equal(f.coordinator.events().at(-1).payload.policyDecisionRef,decision.id);
 const result=evaluateScoutPreparation({kernel:f.kernel,coordinator:f.coordinator,assignmentId:assignment.id,grantId:"grant",policyVersionId:"policy",intentId:"prep-1"});
 assert.equal(result.assessment.disposition,"INSUFFICIENT_EVIDENCE");
 assert.equal(result.externalExecutionAuthorized,false);assert.equal(result.analystAdvanceAuthorized,false);
 assert.equal(f.coordinator.getWork(work.id).state,"ASSIGNED");
 assert.equal(fs.readFileSync(f.filePath,"utf8"),before);
 assert.equal(f.intake.snapshot().work[0].state,"ELIGIBLE");
 await assert.rejects(f.coordinator.execute(assignment.id),/preparation_execution_forbidden/);
 assert.equal(f.calls(),0);
 assert.throws(()=>f.coordinator.handoff({fromWorkRef:work.id,toWorkRef:work.id,artifactRefs:[]}),/preparation_handoff_forbidden/);
 assert.throws(()=>f.coordinator.assignPreparation(work.id,f.args),/scope_invalid/);
});
test("receipt is not a grant; generic coordinator assignment is blocked",t=>{
 const f=fixture(t),id=f.original.work.id,receipt=f.original.receipt.id;
 f.kernel.issueGrant({id:receipt,issuerActorId:"SYSTEM",subjectActorId:"scout",actionScopes:["organization.assign"],resourceScopes:["organization:org"],constraints:{}});
 assert.throws(()=>f.coordinator.assign(id,{roleId:"SMART_SCOUT",actorRef:"scout",authorityRefs:[receipt]}),/preparation_requires_scoped_assignment/);
 assert.throws(()=>f.coordinator.assignPreparation(id,{...f.args,grantId:receipt}),/scope_invalid/);
 assert.equal(f.coordinator.getWork(id).state,"ELIGIBLE");
});
test("assignment denies missing or revoked grants, wrong policy and wrong receipt",t=>{
 const f=fixture(t),id=f.original.work.id;
 for(const patch of [{grantId:"missing"},{policyVersionId:"missing"},{intakeReceiptRef:"fake"},{actorRef:"other"},{intentId:null}]){
  assert.throws(()=>f.coordinator.assignPreparation(id,{...f.args,...patch}),/scope_invalid|authority_denied/);
 }
 f.kernel.revokeGrant("grant","SYSTEM");
 assert.throws(()=>f.coordinator.assignPreparation(id,f.args),/REVOKED_AUTHORITY/);
 assert.equal(f.coordinator.getWork(id).state,"ELIGIBLE");
 assert.equal(f.coordinator.data.assignments.size,0);
});
test("assignment denies cross-organization, wildcard-only scope, wrong action and policy denial",t=>{
 for(const [options,reason] of [[{scope:"organization:other:work:*"},/WRONG_RESOURCE_SCOPE/],[{scope:"organization:org:work:*"},/EXACT_WORK_SCOPE_REQUIRED/],[{actions:["scout.prepare"]},/WRONG_ACTION_SCOPE/],[{outcome:"DENY"},/POLICY_DENY/],[{actor:"other"},/WRONG_SUBJECT/],[{expiresAt:"2000-01-01T00:00:00Z"},/EXPIRED_AUTHORITY/]]){
  const f=fixture(t,options);
  assert.throws(()=>f.coordinator.assignPreparation(f.original.work.id,f.args),reason);
  assert.equal(f.coordinator.data.assignments.size,0);
 }
});
test("assignment denies wrong role and absent work",t=>{
 const f=fixture(t,{role:"SALES"});
 assert.throws(()=>f.coordinator.assignPreparation(f.original.work.id,f.args),/scope_invalid/);
 assert.throws(()=>f.coordinator.assignPreparation("other-work",f.args),/scope_invalid/);
});
