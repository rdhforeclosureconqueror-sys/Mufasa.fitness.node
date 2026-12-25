"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createConstitutionalKernel}=require("../src/business-os/kernel/kernel");
const {evaluateScoutPreparation}=require("../src/business-os/organization/scout-preparation");
function fixture(){
 const kernel=createConstitutionalKernel();
 kernel.registerActor({id:"SYSTEM",type:"SYSTEM",status:"ACTIVE"});
 kernel.registerActor({id:"scout",type:"AI_AGENT",status:"ACTIVE"});
 kernel.issueGrant({id:"grant",issuerActorId:"SYSTEM",subjectActorId:"scout",actionScopes:["scout.prepare"],resourceScopes:["organization:org:work:w"],constraints:{}});
 kernel.addPolicy({id:"policy",definitionId:"definition",version:1,rules:{"scout.prepare":{outcome:"ALLOW"}}});
 const f={kernel,work:{id:"w",organizationId:"org",missionType:"DISCOVER_CANDIDATE",state:"ASSIGNED",budget:{maxCost:0},authorityRefs:["grant"]},assignment:{id:"a",workId:"w",organizationId:"org",roleId:"SMART_SCOUT",status:"ACTIVE",actorRef:"scout"},grantId:"grant",policyVersionId:"policy",intentId:"intent"};
 f.assignmentId="a"; f.coordinator={data:{assignments:new Map([["a",f.assignment]])},getWork:id=>id===f.work.id?structuredClone(f.work):null};
 return f;
}
test("authorized internal Scout preparation reports evidence gap, not market success",()=>{
 const r=evaluateScoutPreparation(fixture());
 assert.equal(r.assessment.disposition,"INSUFFICIENT_EVIDENCE");
 assert.equal(r.externalExecutionAuthorized,false);
 assert.equal(r.analystAdvanceAuthorized,false);
 assert.ok(r.policyDecisionRef);
});
test("intake receipt is not a grant",()=>{
 const f=fixture();f.grantId="receipt";f.work.authorityRefs=["receipt"];
 assert.throws(()=>evaluateScoutPreparation(f),/authority_denied/);
});
test("revoked grant is rejected",()=>{
 const f=fixture();f.kernel.revokeGrant("grant","SYSTEM");
 assert.throws(()=>evaluateScoutPreparation(f),/authority_denied/);
});
test("wrong work scope, role, budget and unassigned work are rejected",()=>{
 for(const patch of [{id:"other"},{organizationId:"other"},{budget:{maxCost:1}},{state:"ELIGIBLE"}]){
 const f=fixture();Object.assign(f.work,patch);assert.throws(()=>evaluateScoutPreparation(f),/scope_invalid/);
 }
 const f=fixture();f.assignment.roleId="SALES";assert.throws(()=>evaluateScoutPreparation(f),/scope_invalid/);
});
test("missing policy fails closed",()=>{const f=fixture();f.policyVersionId="missing";assert.throws(()=>evaluateScoutPreparation(f),/authority_denied/);});

test("caller-supplied work and assignment cannot replace coordinator records",()=>{
 const f=fixture();f.coordinator.data.assignments.clear();
 assert.throws(()=>evaluateScoutPreparation(f),/scope_invalid/);
});
