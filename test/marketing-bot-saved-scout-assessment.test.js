"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const {assessSavedScout}=require("../src/business-os/analyst/saved-scout-assessment");
const digest=v=>crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");
function fixture(){
 const scope={organizationId:"org",actorRef:"owner",workId:"work",intakeReceiptRef:"intake"};
 const projection={workId:"work",classification:"CUMULATIVE_HASHTAG_ATTENTION_ONLY",receiptRefs:["tiktok:"+"a".repeat(64)],unknowns:["Time-bounded trend velocity","Purchase intent","Product readiness","Conversions"],executionAuthorized:false,analystAdvanceAuthorized:false};
 const fingerprint=digest(projection),body={id:"findings:"+digest([scope,fingerprint]),version:2,fingerprint,projection};
 return {scope,record:{...body,checksum:digest(body)}};
}
test("saved Scout assessment requests evidence without advancing",()=>{
 const input=fixture(),out=assessSavedScout(input);
 assert.equal(out.assessment.disposition,"REQUEST_EVIDENCE");
 assert.deepEqual(out.assessment.analysis.openQuestions,input.record.projection.unknowns);
 assert.deepEqual(out.assessment.evidenceRefs,input.record.projection.receiptRefs);
 assert.deepEqual(out.assessment.provenance.inputArtifactRefs,[input.record.id]);
 assert.equal(out.executionAuthorized,false);
 assert.equal(out.experimentAdvanceAuthorized,false);
 assert.deepEqual(out,assessSavedScout(input));
});
test("saved Scout assessment rejects foreign scope and altered evidence",()=>{
 const a=fixture();a.scope.actorRef="other";assert.throws(()=>assessSavedScout(a));
 const b=fixture();b.record.projection.unknowns=[];assert.throws(()=>assessSavedScout(b));
 const c=fixture();c.record.checksum="bad";assert.throws(()=>assessSavedScout(c));
});
