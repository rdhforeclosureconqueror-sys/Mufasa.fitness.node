"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createPreparationIntake}=require("../src/business-os/organization/preparation-intake");
test("GRM-02C persists canonical product scope and retains legacy push-up intake",t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"grm-intake-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const opts={filePath:path.join(dir,"intake.json"),organizationId:"org"},owner={actorRef:"owner",actorOrganizationId:"org"};
 const intake=createPreparationIntake(opts);
 for(const productRef of ["push_up","nutrition","rugby","fitness"]){
  const input={productRef,objective:"Research product",idempotencyKey:productRef};
  const result=intake.submit(input,owner);
  assert.deepEqual(result.objective.scope,["PREPARATION_ONLY",productRef]);
  assert.equal(result.receipt.executionAuthorized,false);
  assert.equal(createPreparationIntake(opts).getIntakeSource(result.work.id).productRef,productRef);
  assert.equal(intake.submit(input,owner).replayed,true);
 }
 assert.equal(intake.listOwnerIntakes("owner").length,4);
 assert.throws(()=>intake.submit({productRef:"unknown",objective:"Research",idempotencyKey:"unknown"},owner),/invalid_preparation_assignment/);
 assert.throws(()=>intake.submit({productRef:"rugby",objective:"Research product",idempotencyKey:"nutrition"},owner),/intake_idempotency_conflict/);
});
