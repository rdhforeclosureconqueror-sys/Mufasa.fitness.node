"use strict";
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
function createPushupCompetitionAttemptStore({filePath}){
 if(!filePath)throw Error("Attempt store path required");
 function read(){
  try{const data=JSON.parse(fs.readFileSync(filePath,"utf8"));if(!Array.isArray(data.attempts))throw Error("Invalid attempt store");return data.attempts;}
  catch(e){if(e.code==="ENOENT")return [];throw e;}
 }
 function write(attempts){
  fs.mkdirSync(path.dirname(filePath),{recursive:true});
  const tmp=filePath+"."+crypto.randomUUID()+".tmp";
  try{fs.writeFileSync(tmp,JSON.stringify({attempts},null,2),{mode:0o600,flag:"wx"});fs.renameSync(tmp,filePath);}
  finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
 }
 function safe(a){return {id:a.id,displayName:a.displayName,claimedCount:a.claimedCount,officialCount:a.officialCount,displayedCount:a.officialCount??a.claimedCount,status:a.status,submittedAt:a.submittedAt};}
 function find(userId,submissionId){return read().find(a=>a.userId===userId&&a.submissionId===submissionId)||null;}
 function recordAccepted({userId,submissionId,claimedCount,providerId,eligibility}){
  if(typeof userId!=="string"||!userId||typeof submissionId!=="string"||!/^[a-zA-Z0-9_-]{16,80}$/.test(submissionId)||!Number.isInteger(claimedCount)||claimedCount<0||claimedCount>10000||typeof providerId!=="string"||!providerId)throw Error("INVALID_ATTEMPT");
  const rows=read(),existing=rows.find(a=>a.userId===userId&&a.submissionId===submissionId);
  if(existing){if(existing.claimedCount!==claimedCount)throw Error("ATTEMPT_CONFLICT");return safe(existing);}
  const row={id:crypto.randomUUID(),userId,submissionId,providerId,displayName:"Internal participant",claimedCount,officialCount:null,status:"unverified",submittedAt:eligibility?.submittedAt || new Date().toISOString(),publicConsent:false,eligibility,
    alias:rows.find(a=>a.userId===userId && a.alias)?.alias || 'Lion '+crypto.randomBytes(5).toString('hex').toUpperCase()};
  rows.push(row);write(rows);return safe(row);
 }
 function listInternal({limit=50}={}){return read().slice().reverse().slice(0,Math.max(1,Math.min(100,Math.floor(Number(limit)||50)))).map(safe);}
 function listForReview({limit=50}={}){
  return read().filter(a=>a.status==="unverified").slice().reverse().slice(0,Math.max(1,Math.min(100,Math.floor(Number(limit)||50)))).map(a=>({...safe(a),submissionId:a.submissionId,memberId:a.userId}));
 }
 function verify({id,officialCount,administratorId}){
  if(typeof id!=="string"||!id||typeof administratorId!=="string"||!administratorId||!Number.isInteger(officialCount)||officialCount<0||officialCount>10000)throw Error("INVALID_VERIFICATION");
  const rows=read(),row=rows.find(a=>a.id===id);
  if(!row)throw Error("ATTEMPT_NOT_FOUND");
  if(row.userId===administratorId)throw Error("SELF_REVIEW");
  if(row.status==="verified"){if(row.officialCount!==officialCount)throw Error("ALREADY_VERIFIED");return safe(row);}
  if(row.status!=="unverified")throw Error("INVALID_STATUS");
  row.officialCount=officialCount;row.status="verified";row.verifiedAt=new Date().toISOString();row.verifiedBy=administratorId;
  write(rows);return safe(row);
 }
 function consent(userId,id,grant){
  const rows=read(), row=rows.find(a=>a.id===id && a.userId===userId);
  if(!row)return false;
  const prior=row.publication;
  if(prior?.granted!==grant || prior.alias!==row.alias){
   row.publication={scope:'push_up/paid-community/v1',granted:grant,alias:row.alias,at:new Date().toISOString()};
   row.publicationHistory=[...(row.publicationHistory||[]),row.publication];
   write(rows);
  }
  return true;
 }
 return {read,consent,find,recordAccepted,listInternal,listForReview,verify};
}
module.exports={createPushupCompetitionAttemptStore};
