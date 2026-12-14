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
 function recordAccepted({userId,submissionId,claimedCount,providerId}){
  if(typeof userId!=="string"||!userId||typeof submissionId!=="string"||!/^[a-zA-Z0-9_-]{16,80}$/.test(submissionId)||!Number.isInteger(claimedCount)||claimedCount<0||claimedCount>10000||typeof providerId!=="string"||!providerId)throw Error("INVALID_ATTEMPT");
  const rows=read(),existing=rows.find(a=>a.userId===userId&&a.submissionId===submissionId);
  if(existing){if(existing.claimedCount!==claimedCount)throw Error("ATTEMPT_CONFLICT");return safe(existing);}
  const row={id:crypto.randomUUID(),userId,submissionId,providerId,displayName:"Internal participant",claimedCount,officialCount:null,status:"unverified",submittedAt:new Date().toISOString(),publicConsent:false};
  rows.push(row);write(rows);return safe(row);
 }
 function listInternal({limit=50}={}){return read().slice().reverse().slice(0,Math.max(1,Math.min(100,Math.floor(Number(limit)||50)))).map(safe);}
 return {find,recordAccepted,listInternal};
}
module.exports={createPushupCompetitionAttemptStore};
