"use strict";
const crypto=require("node:crypto");
const {createAnalystAssessment}=require("./assessment");
const digest=v=>crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const unknowns=["Time-bounded trend velocity","Purchase intent","Product readiness","Conversions"];
// Internal adapter only. Caller must resolve scope and record through the trusted repository
// and enforce separate analysis authority. Never expose as a client-input endpoint.
function assessSavedScout({scope,record}={}){
 const p=record?.projection;
 if(!scope||!["organizationId","actorRef","workId","intakeReceiptRef"].every(k=>id(scope[k]))||
 !p||p.workId!==scope.workId||p.classification!=="CUMULATIVE_HASHTAG_ATTENTION_ONLY"||
 p.executionAuthorized!==false||p.analystAdvanceAuthorized!==false||
 !Number.isSafeInteger(record.version)||record.version<2||
 record.fingerprint!==digest(p)||record.id!=="findings:"+digest([scope,record.fingerprint])||
 !Array.isArray(p.receiptRefs)||!p.receiptRefs.length||p.receiptRefs.length>256||
 !p.receiptRefs.every(x=>/^tiktok:[a-f0-9]{64}$/.test(x))||
 new Set(p.receiptRefs).size!==p.receiptRefs.length||
 !Array.isArray(p.unknowns)||!unknowns.every(x=>p.unknowns.includes(x)))throw Error("analyst_saved_findings_invalid");
 const {checksum,...body}=record;
 if(checksum!==digest(body))throw Error("analyst_saved_findings_checksum");
 const assessment=createAnalystAssessment({
 id:"analyst-assessment:"+digest([scope,record.id,record.version]),
 organizationId:scope.organizationId,candidateRef:scope.workId,
 evidence:[{classification:"VERIFIED_PROVIDER",evidenceRefs:[...p.receiptRefs]}],
 inputArtifactRefs:[record.id],unknowns:[...p.unknowns],
 limitations:["Cumulative hashtag attention only; no verified demand or trend velocity.","Candidate reference identifies the existing assignment, not a qualified opportunity."],
 version:1
 });
 if(assessment.disposition!=="REQUEST_EVIDENCE")throw Error("analyst_saved_findings_disposition");
 return {kind:"SavedScoutAnalystHandoff",scope:{...scope},source:{id:record.id,version:record.version,fingerprint:record.fingerprint},assessment,executionAuthorized:false,experimentAdvanceAuthorized:false};
}
module.exports={assessSavedScout};
