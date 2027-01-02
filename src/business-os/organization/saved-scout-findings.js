"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {createBatchExecutionState}=require("./batch-execution-state");
const {projectSavedTikTok}=require("../scout/saved-tiktok-findings");
const digest=v=>crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");
const fail=(code,status=503)=>Object.assign(Error(code),{code,status});
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
function createSavedScoutFindings({directory,organizationId,readSource,readEvidence,withAuthority,clock=()=>new Date()}){
 if(!path.isAbsolute(directory||"")||!id(organizationId)||![readSource,readEvidence,withAuthority,clock].every(f=>typeof f==="function"))throw fail("findings_configuration");
 const locks=createBatchExecutionState(directory);
 function scope(workId,identity){
  if(!id(workId)||!id(identity?.actorRef)||identity.actorOrganizationId!==organizationId)throw fail("findings_scope",403);
  const s=readSource(workId);
  if(!s?.prepared||s.work?.id!==workId||s.work.organizationId!==organizationId||s.receipt?.actorRef!==identity.actorRef||s.receipt.organizationId!==organizationId||s.receipt.executionAuthorized!==false||!id(s.receipt.id))throw fail("findings_scope",403);
  return {organizationId,actorRef:identity.actorRef,workId,intakeReceiptRef:s.receipt.id};
 }
 function file(s){return path.join(directory,digest(s)+".findings.json")}
 function read(s){
  let raw;try{raw=fs.readFileSync(file(s),"utf8")}catch(e){if(e.code==="ENOENT")return [];throw e}
  try{
   const d=JSON.parse(raw);if(d.version!==1||digest(d.scope)!==digest(s)||!Array.isArray(d.records)||d.records.length>256)throw Error();
   const seen=new Set();
   for(let i=0;i<d.records.length;i++){
    const {checksum,...r}=d.records[i];
    if(checksum!==digest(r)||r.version!==i+2||r.previousRef!==(i?d.records[i-1].id:null)||r.id!=="findings:"+digest([s,r.fingerprint])||r.fingerprint!==digest(r.projection)||seen.has(r.fingerprint)||!id(r.grantRef)||r.projection?.workId!==s.workId||r.projection.executionAuthorized!==false||r.projection.analystAdvanceAuthorized!==false)throw Error();
    seen.add(r.fingerprint);
   }
   return d.records;
  }catch{throw fail("findings_repository_corrupt")}
 }
 function save(s,records){
  const target=file(s),tmp=target+"."+crypto.randomUUID()+".tmp";
  try{const fd=fs.openSync(tmp,"wx",0o600);try{fs.writeFileSync(fd,JSON.stringify({version:1,scope:s,records}));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}fs.renameSync(tmp,target);const dir=fs.openSync(directory,"r");try{fs.fsyncSync(dir)}finally{fs.closeSync(dir)}}finally{fs.rmSync(tmp,{force:true})}
 }
 function evaluate(workId,identity,approval,expectedApprovalRef){
  const s=scope(workId,identity);
  // Trusted synchronous authority transaction must serialize revocation and expiry checks.
  return withAuthority(workId,identity,approval,(grantRef,assertActive)=>{
   if(typeof assertActive!=="function"||!id(grantRef)||digest(scope(workId,identity))!==digest(s))throw fail("findings_authority",403);
   const release=locks.acquire([s,"findings"]);if(!release)throw fail("findings_busy");
   try{
    const projection=projectSavedTikTok(readEvidence(workId,identity),s);
    if(!projection.receiptRefs.length)throw fail("findings_no_evidence",409);
    const records=read(s),fingerprint=digest(projection),prior=records.find(r=>r.fingerprint===fingerprint);
    assertActive();
    if(prior)return {replayed:true,record:prior};
    if(records.length>=256)throw fail("findings_capacity",409);
    const r={id:"findings:"+digest([s,fingerprint]),version:records.length+2,previousRef:records.at(-1)?.id||null,grantRef,fingerprint,createdAt:clock().toISOString(),projection};
    const record={...r,checksum:digest(r)};assertActive();save(s,[...records,record]);return {replayed:false,record};
   }finally{release()}
  },expectedApprovalRef);
 }
 return Object.freeze({evaluate,list:(workId,identity)=>read(scope(workId,identity))});
}
module.exports={createSavedScoutFindings};
