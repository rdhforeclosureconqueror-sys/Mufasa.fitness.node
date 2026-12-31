"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const {createOwnerScoutAuthority,MODE,POLICY}=require("../src/business-os/organization/owner-scout-authority");
const {createPreparationIntake}=require("../src/business-os/organization/preparation-intake");
const org="owner-scout-fixture",owner={actorRef:"owner",actorOrganizationId:org};
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"owner-scout-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const filePath=path.join(dir,"authority.json"),intakePath=path.join(dir,"intake.json");
 let now=Date.parse("2026-12-25T12:00:00.000Z");
 const clock=()=>new Date(now);
 const open=()=>{
  const authority=createOwnerScoutAuthority({filePath,organizationId:org,clock,readSource:id=>intake.getIntakeSource(id)});
  const intake=createPreparationIntake({filePath:intakePath,organizationId:org,scoutKernel:authority,clock});
  return {authority,intake,prepare:(input,identity=owner)=>authority.prepare(input,identity,intake.prepareScout)};
 };
 const initial=open(),original=initial.intake.submit({productRef:"push_up",objective:"Prepare campaign",idempotencyKey:"owner-intake"},owner);
 const approval={workId:original.work.id,idempotencyKey:"owner-approval",approval:MODE};
 const preparation={workId:original.work.id,idempotencyKey:"scout-preparation"};
 return {open,filePath,intakePath,original,approval,preparation,advance:ms=>now+=ms};
}
test("explicit owner approval is distinct from intake and creates a bounded canonical grant",t=>{
 const f=fixture(t),{authority,prepare,intake}=f.open();
 assert.equal(fs.existsSync(f.filePath),false);
 assert.throws(()=>prepare(f.preparation),/scout_owner_approval_required/);
 assert.equal(intake.snapshot().work[0].state,"ELIGIBLE");
 assert.throws(()=>authority.approve({...f.approval,approval:"YES"},owner),/scout_explicit_approval_required/);
 const result=authority.approve(f.approval,owner);
 assert.equal(result.replayed,false);
 assert.equal(result.grant.kind,"AuthorityGrant");assert.equal(result.grant.issuerActorId,owner.actorRef);
 assert.notEqual(result.grant.subjectActorId,owner.actorRef);
 assert.notEqual(result.grant.id,f.original.receipt.id);
 assert.deepEqual(result.grant.actionScopes,["organization.assign","scout.prepare"]);
 assert.deepEqual(result.grant.resourceScopes,["organization:"+org+":work:"+f.original.work.id]);
 assert.equal(result.grant.constraints.maxCost,0);assert.equal(result.grant.constraints.externalExecutionAuthorized,false);
 assert.equal(result.policyVersionId,POLICY);
 assert.equal(intake.snapshot().work[0].state,"ELIGIBLE");
 assert.equal(authority.authorize({actorId:result.grant.subjectActorId,grantId:result.grant.id,policyVersionId:POLICY,resourceScope:result.grant.resourceScopes[0],actionType:"scout.prepare"}).ok,false);
});
test("fresh authority provider uses persisted approval and retains exact replay across restart",t=>{
 const f=fixture(t),a=f.open().authority.approve(f.approval,owner);
 const bytes=fs.readFileSync(f.filePath,"utf8");
 const second=f.open();assert.deepEqual(second.authority.approve(f.approval,owner),{...a,replayed:true});
 const result=second.prepare(f.preparation);
 assert.equal(result.work.state,"ASSIGNED");assert.deepEqual(result.work.authorityRefs,[a.grant.id]);
 assert.equal(result.assignment.actorRef,a.grant.subjectActorId);
 assert.equal(result.artifact.assessment.assessment.disposition,"INSUFFICIENT_EVIDENCE");
 assert.equal(result.artifact.assessment.externalExecutionAuthorized,false);
 assert.equal(result.artifact.assessment.analystAdvanceAuthorized,false);
 const saved=fs.readFileSync(f.intakePath,"utf8");
 assert.deepEqual(f.open().prepare(f.preparation),{...result,replayed:true});
 assert.equal(fs.readFileSync(f.filePath,"utf8"),bytes);assert.equal(fs.readFileSync(f.intakePath,"utf8"),saved);
 assert.equal(f.open().intake.snapshot().artifacts.length,1);
});
test("revocation is durable and blocks new preparation and replay without deleting history",t=>{
 const f=fixture(t),one=f.open();one.authority.approve(f.approval,owner);const result=one.prepare(f.preparation);
 const revoked=f.open().authority.revoke({workId:f.original.work.id},owner);
 assert.equal(revoked.grant.status,"REVOKED");assert.equal(revoked.grant.version,2);
 assert.deepEqual(f.open().authority.revoke({workId:f.original.work.id},owner),{...revoked,replayed:true});
 assert.throws(()=>f.open().prepare(f.preparation),/scout_owner_approval_inactive/);
 assert.equal(f.open().authority.approve(f.approval,owner).grant.status,"REVOKED");
 assert.deepEqual(f.open().intake.snapshot().artifacts,[result.artifact]);
});
test("expiry is fixed and approval replay cannot renew it",t=>{
 const f=fixture(t),result=f.open().authority.approve(f.approval,owner);
 f.advance(24*60*60*1000);
 assert.equal(f.open().authority.approve(f.approval,owner).grant.expiresAt,result.grant.expiresAt);
 assert.throws(()=>f.open().prepare(f.preparation),/scout_owner_approval_inactive/);
 assert.equal(f.open().intake.snapshot().artifacts.length,0);
});
test("owner, organization, work, key and caller-supplied authority fields are fail closed",t=>{
 const f=fixture(t),a=f.open().authority;
 for(const identity of [{actorRef:"other",actorOrganizationId:org},{...owner,actorOrganizationId:"other"},null])
  assert.throws(()=>a.approve(f.approval,identity),/scout_owner_scope_invalid/);
 assert.throws(()=>a.approve({...f.approval,workId:"missing"},owner),/scout_work_not_found/);
 assert.throws(()=>a.approve({...f.approval,grantId:"forged"},owner),/invalid_scout_owner_request/);
 a.approve(f.approval,owner);
 assert.throws(()=>a.approve({...f.approval,idempotencyKey:"different"},owner),/scout_owner_approval_conflict/);
 assert.throws(()=>f.open().prepare({...f.preparation,policyVersionId:POLICY}),/invalid_scout_owner_request/);
 assert.throws(()=>f.open().prepare(f.preparation,{...owner,actorRef:"other"}),/scout_owner_scope_invalid/);
 assert.throws(()=>a.revoke({workId:f.original.work.id},{...owner,actorRef:"other"}),{code:"scout_owner_approval_required",status:403});
});
test("corrupt or broadened authority and busy lock fail closed",t=>{
 const f=fixture(t),a=f.open().authority;a.approve(f.approval,owner);
 const original=fs.readFileSync(f.filePath,"utf8");
 fs.writeFileSync(f.filePath+".lock","occupied");
 assert.throws(()=>f.open().prepare(f.preparation),/scout_authority_repository_busy/);
 fs.unlinkSync(f.filePath+".lock");
 const state=JSON.parse(original),{checksum,...entry}=state.records[0];
 entry.grant.actionScopes.push("external.publish");
 state.records[0]={...entry,checksum:crypto.createHash("sha256").update(JSON.stringify(entry)).digest("hex")};
 const changed=JSON.stringify(state);fs.writeFileSync(f.filePath,changed);
 assert.throws(()=>f.open().prepare(f.preparation),/scout_authority_repository_corrupt/);
 assert.equal(fs.readFileSync(f.filePath,"utf8"),changed);
 assert.equal(f.open().intake.snapshot().artifacts.length,0);
});

test("revocation before first preparation still succeeds if intake storage becomes unreadable",t=>{
 const f=fixture(t),a=f.open().authority;
 a.approve(f.approval,owner);
 const original=fs.readFileSync(f.intakePath,"utf8");
 fs.writeFileSync(f.intakePath,"{corrupt");
 const revoked=f.open().authority.revoke({workId:f.original.work.id},owner);
 assert.equal(revoked.grant.status,"REVOKED");
 fs.writeFileSync(f.intakePath,original);
 assert.throws(()=>f.open().prepare(f.preparation),/scout_owner_approval_inactive/);
 assert.equal(f.open().intake.snapshot().artifacts.length,0);
});
test("trusted provider rejects unexpected payloads even within an approved invocation",t=>{
 const f=fixture(t),{authority}=f.open(),approved=authority.approve(f.approval,owner);
 authority.prepare(f.preparation,owner,(intent,actor)=>{
  const base={actorId:actor.actorRef,grantId:intent.grantId,policyVersionId:POLICY,resourceScope:approved.grant.resourceScopes[0],intentId:"fixture"};
  for(const request of [
    {...base,actionType:"external.publish",payload:{}},
    {...base,actionType:"organization.assign",payload:{workId:intent.workId,intakeReceiptRef:f.original.receipt.id,roleId:"SALES",mode:MODE}},
    {...base,actionType:"scout.prepare",payload:{workId:intent.workId,assignmentId:"assignment",mode:MODE,externalExecutionAuthorized:true}}
  ])assert.equal(authority.authorize(request).ok,false);
  return {replayed:false};
 });
 assert.equal(f.open().intake.snapshot().artifacts.length,0);
});

test("owner status readback is scoped, read-only and reflects expiry without reissuing authority",t=>{
 const f=fixture(t),a=f.open(),other={actorRef:"other-owner",actorOrganizationId:org};
 a.intake.submit({productRef:"push_up",objective:"Other owner assignment",idempotencyKey:"other-intake"},other);
 const observed=identity=>a.authority.describeOwnerWork(a.intake.listOwnerIntakes(identity.actorRef),identity);
 const before=observed(owner);
 assert.equal(before.work.length,1);assert.equal(before.work[0].workId,f.original.work.id);
 assert.equal(before.work[0].authorityState,"NOT_AUTHORIZED");
 assert.equal(observed(other).work.length,1);assert.notEqual(observed(other).work[0].workId,f.original.work.id);
 assert.equal(fs.existsSync(f.filePath),false);
 a.authority.approve(f.approval,owner);
 const bytes=fs.readFileSync(f.filePath,"utf8");
 assert.equal(observed(owner).work[0].authorityState,"AUTHORIZED");
 assert.equal(observed(other).work[0].authorityState,"NOT_AUTHORIZED");
 f.advance(24*60*60*1000);
 const expired=observed(owner).work[0];
 assert.equal(expired.authorityState,"EXPIRED");assert.equal(expired.canAuthorize,true);assert.equal(expired.canPrepare,false);assert.equal(expired.canRevoke,true);
 assert.equal(fs.readFileSync(f.filePath,"utf8"),bytes);
 assert.throws(()=>observed({...owner,actorOrganizationId:"other"}),/scout_owner_scope_invalid/);
 fs.writeFileSync(f.filePath,"{corrupt");
 assert.throws(()=>observed(owner),/scout_authority_repository_corrupt/);
});

test("expired prepared assignment renews explicitly and preserves history across restart",t=>{
 const f=fixture(t),one=f.open(),first=one.authority.approve(f.approval,owner),prepared=one.prepare(f.preparation);
 f.advance(24*60*60*1000);
 const second=f.open(),items=second.intake.listOwnerIntakes(owner.actorRef);
 assert.equal(second.authority.describeOwnerWork(items,owner).work[0].canAuthorize,true);
 const intent={...f.approval,idempotencyKey:"scout-renewal:"+second.authority.describeOwnerWork(items,owner).work[0].approvalRef};
 const renewed=second.authority.approve(intent,owner);
 assert.notEqual(renewed.grant.id,first.grant.id);
 assert.equal(Date.parse(renewed.grant.expiresAt)-Date.parse(first.grant.expiresAt),86400000);
 assert.deepEqual(f.open().authority.approve(intent,owner),{...renewed,replayed:true});
 assert.throws(()=>f.open().authority.approve({...intent,idempotencyKey:"duplicate-new"},owner),/scout_owner_approval_conflict/);
 assert.equal(f.open().authority.approve(f.approval,owner).grant.id,first.grant.id);
 assert.equal(JSON.parse(fs.readFileSync(f.filePath,"utf8")).records.length,2);
 assert.deepEqual(f.open().intake.snapshot().artifacts,[prepared.artifact]);
 const status=second.authority.describeOwnerWork(items,owner).work[0];
 assert.equal(status.authorityState,"AUTHORIZED");assert.equal(status.canPrepare,false);
 f.advance(86400000);
 assert.throws(()=>f.open().authority.approve({...intent,idempotencyKey:"stale-unused-key"},owner),/scout_owner_approval_conflict/);
 assert.equal(f.open().authority.approve(intent,owner).grant.id,renewed.grant.id);
 const thirdIntent={...intent,idempotencyKey:"scout-renewal:"+status.approvalRef};
 const third=f.open().authority.approve(thirdIntent,owner);
 assert.notEqual(third.grant.id,renewed.grant.id);
 assert.equal(f.open().authority.revoke({workId:f.original.work.id},owner).grant.id,third.grant.id);
 f.advance(86400000);
 const latest=f.open().authority.describeOwnerWork(items,owner).work[0];
 assert.throws(()=>f.open().authority.approve({...intent,idempotencyKey:"scout-renewal:"+latest.approvalRef},owner),/scout_owner_approval_conflict/);
 assert.equal(JSON.parse(fs.readFileSync(f.filePath,"utf8")).records.length,3);
});
