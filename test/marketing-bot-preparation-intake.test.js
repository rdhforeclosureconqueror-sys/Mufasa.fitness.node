"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { createPreparationIntake } = require("../src/business-os/organization/preparation-intake");
const { createCommandCenterService } = require("../src/business-os/command/service");
const { createControlledLiveService } = require("../src/business-os/real-world/controlled-live");
const actor = { actorRef: "fixture-owner", actorOrganizationId: "fixture-org" };
const intent = { productRef: "push_up", objective: "Prepare a reviewable campaign", idempotencyKey: "fixture-1" };
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-intake-"));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const filePath = path.join(dir, "ops", "preparation-intake.json");
  const open = (options = {}) => createPreparationIntake({filePath, organizationId:"fixture-org", ...options});
  return {dir,filePath,open};
}
test("durable canonical preparation work is visible after fresh instance and through existing Command Center", t => {
  const {open,filePath} = fixture(t);
  const first = open();
  assert.equal(first.snapshot().status,"NO_ACTIVITY_OBSERVED");
  assert.equal(fs.existsSync(filePath),false);
  const result = first.submit(intent,actor);
  assert.equal(result.replayed,false);
  assert.equal(result.receipt.executionAuthorized,false);
  assert.equal(result.objective.kind,"OrganizationalObjective");
  assert.equal(result.work.kind,"OrganizationalWorkItem");
  assert.equal(result.work.state,"ELIGIBLE");
  assert.deepEqual(result.work.authorityRefs,[result.receipt.id]);
  assert.deepEqual(result.work.budget,{currency:"USD",maxCost:0});
  const fresh = open(), saved = fresh.snapshot();
  assert.deepEqual(saved.objectives,[result.objective]);
  assert.deepEqual(saved.work,[result.work]);
  assert.equal(saved.events.length,3);
  assert.deepEqual(saved.artifacts,[]);
  const summary = createCommandCenterService({
    controlledLiveService:createControlledLiveService(),organizationReader:fresh.snapshot
  }).summary();
  assert.equal(summary.missions[0].id,result.objective.id);
  assert.equal(summary.work[0].id,result.work.id);
  assert.equal(summary.controlledLive.authorizationState,"NOT_AUTHORIZED");
});
test("exact replay across instances is idempotent; changed intent or actor conflicts", t => {
  const {open,filePath}=fixture(t);
  const first=open().submit(intent,actor);
  const bytes=fs.readFileSync(filePath,"utf8");
  const duplicate=open().submit(intent,actor);
  assert.deepEqual(duplicate,{...first,replayed:true});
  assert.throws(()=>open().submit({...intent,objective:"Different"},actor),{code:"intake_idempotency_conflict",status:409});
  assert.throws(()=>open().submit(intent,{...actor,actorRef:"other-owner"}),{code:"intake_idempotency_conflict",status:409});
  assert.equal(fs.readFileSync(filePath,"utf8"),bytes);
  assert.equal(open().snapshot().work.length,1);
});
test("multiple independent keys create separate canonical records", t => {
  const {open}=fixture(t);
  const one=open().submit(intent,actor);
  const two=open().submit({...intent,idempotencyKey:"fixture-2"},actor);
  assert.notEqual(one.work.id,two.work.id);
  assert.equal(open().snapshot().work.length,2);
});
test("malformed requests and untrusted authority fields fail before disk writes",t=>{
  const {open,filePath}=fixture(t);
  for(const input of [null,[],{...intent,productRef:"unaccepted"},{...intent,objective:" "},
    {...intent,objective:"x".repeat(301)},{...intent,idempotencyKey:"../x"},
    {...intent,actorRef:"forged"},{...intent,organizationId:"other"},{...intent,budget:10},
    {...intent,executionAuthorized:true}])
    assert.throws(()=>open().submit(input,actor),{code:"invalid_preparation_assignment"});
  assert.throws(()=>open().submit(intent),{code:"intake_actor_scope_invalid",status:403});
  assert.throws(()=>open().submit(intent,{...actor,actorOrganizationId:"other"}),{code:"intake_actor_scope_invalid",status:403});
  assert.equal(fs.existsSync(filePath),false);
});
test("busy and corrupted stores fail closed, retain bytes, and never fabricate empty activity",t=>{
  const {open,filePath}=fixture(t);
  open().submit(intent,actor);
  const bytes=fs.readFileSync(filePath,"utf8");
  fs.writeFileSync(filePath+".lock","fixture");
  assert.throws(()=>open().submit({...intent,idempotencyKey:"two"},actor),{code:"intake_repository_busy",status:503});
  assert.equal(fs.readFileSync(filePath,"utf8"),bytes);
  fs.unlinkSync(filePath+".lock");
  fs.writeFileSync(filePath,"{broken");
  assert.throws(()=>open().snapshot(),{code:"intake_repository_corrupt",status:503});
  assert.throws(()=>open().submit(intent,actor),{code:"intake_repository_corrupt",status:503});
  assert.equal(fs.readFileSync(filePath,"utf8"),"{broken");
  assert.equal(fs.existsSync(filePath+".lock"),false);
});
test("scope mismatch or record tampering fails closed",t=>{
  const {open,filePath}=fixture(t);
  open().submit(intent,actor);
  assert.throws(()=>open({organizationId:"other"}).snapshot(),{code:"intake_repository_corrupt"});
  const changed=JSON.parse(fs.readFileSync(filePath,"utf8"));
  changed.records[0].receipt.executionAuthorized=true;
  fs.writeFileSync(filePath,JSON.stringify(changed));
  assert.throws(()=>open().snapshot(),{code:"intake_repository_corrupt"});
});
test("identity collision cannot append a partially persisted record",t=>{
  const {open,filePath}=fixture(t);
  const first=open({id:()=>"fixed"}).submit(intent,actor);
  const bytes=fs.readFileSync(filePath,"utf8");
  assert.throws(()=>open({id:()=>"fixed"}).submit({...intent,idempotencyKey:"two"},actor),{code:"intake_identity_conflict"});
  assert.equal(fs.readFileSync(filePath,"utf8"),bytes);
  assert.deepEqual(open().snapshot().work,[first.work]);
});
