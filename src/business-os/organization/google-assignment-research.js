"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {isDeepStrictEqual:equal}=require("node:util");
const {SOURCES,LIMITS}=require("../scout/google-report-client");
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const hash=x=>crypto.createHash("sha256").update(JSON.stringify(x)).digest("hex");
const CONSENT="APPROVE_GOOGLE_READ_ONLY_RESEARCH",MAX=256,MAX_BYTES=4*1024*1024;
// Follows the existing provider evidence single-writer/atomic receipt contract.
// Canonical assignment ownership is always read from preparation intake.
function createGoogleAssignmentResearch({filePath,organizationId,readSource,client}={}){
 if(!path.isAbsolute(filePath||"")||!id(organizationId)||typeof readSource!=="function"||typeof client?.collect!=="function")throw fail("google_configuration_invalid",500);
 function actor(i){if(!id(i?.actorRef)||i.actorOrganizationId!==organizationId)throw fail("google_scope_denied",403)}
 function scope(i,workId){actor(i);if(!id(workId))throw fail("google_scope_denied",403);
  const s=readSource(workId);
  if(!s||!id(s.receipt?.id)||s.receipt.actorRef!==i.actorRef||s.receipt.organizationId!==organizationId||s.receipt.executionAuthorized!==false||s.work?.id!==workId||s.work.organizationId!==organizationId||s.work.missionType!=="DISCOVER_CANDIDATE")throw fail("google_scope_denied",403);
  return {organizationId,actorRef:i.actorRef,workId,intakeReceiptRef:s.receipt.id};
 }
 function read(){
  let raw;try{const st=fs.lstatSync(filePath);if(!st.isFile()||st.size>MAX_BYTES)throw Error();raw=fs.readFileSync(filePath,"utf8")}catch(e){if(e.code==="ENOENT")return [];throw fail("google_evidence_unavailable",503)}
  try{const d=JSON.parse(raw),seen=new Set();if(d.version!==1||d.organizationId!==organizationId||!Array.isArray(d.records)||d.records.length>MAX)throw Error();
   for(const e of d.records){const r=e.receipt;if(!exact(e,["receipt","result","checksum"])||!r||r.organizationId!==organizationId||!id(r.actorRef)||!id(r.workId)||!id(r.intakeReceiptRef)||!id(r.requestId)||r.executionAuthorized!==false||r.analystAdvanceAuthorized!==false||r.kind!=="GOOGLE_PROVIDER_RESEARCH"||r.provider!=="GOOGLE"||!SOURCES.includes(e.result?.source)||!equal(e.result.limitations,LIMITS)||r.id!==receiptId(r)||seen.has(r.id)||hash({receipt:r,result:e.result})!==e.checksum)throw Error();seen.add(r.id)}return d.records;
  }catch{throw fail("google_evidence_corrupt",503)}
 }
 const receiptId=s=>"google:"+hash([s.organizationId,s.actorRef,s.workId,s.intakeReceiptRef,s.requestId]);
 function save(records){const raw=JSON.stringify({version:1,organizationId,records});if(records.length>MAX||Buffer.byteLength(raw)>MAX_BYTES)throw fail("google_evidence_capacity",409);
  const tmp=filePath+"."+crypto.randomUUID()+".tmp";
  try{const fd=fs.openSync(tmp,"wx",0o600);try{fs.writeFileSync(fd,raw);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}fs.renameSync(tmp,filePath);const dir=fs.openSync(path.dirname(filePath),"r");try{fs.fsyncSync(dir)}finally{fs.closeSync(dir)}}finally{fs.rmSync(tmp,{force:true})}
 }
 async function run(input,i){
  if(!exact(input,["workId","source","requestId","approval"])||input.approval!==CONSENT||!id(input.requestId)||!SOURCES.includes(input.source))throw fail("google_request_invalid");
  const s=scope(i,input.workId),identity={...s,requestId:input.requestId};
  fs.mkdirSync(path.dirname(filePath),{recursive:true,mode:0o700});
  let lock;try{lock=fs.openSync(filePath+".lock","wx",0o600)}catch{throw fail("google_evidence_busy",503)}
  try{const records=read(),prior=records.find(e=>e.receipt.id===receiptId(identity));
   if(prior){if(prior.result.source!==input.source)throw fail("google_request_conflict",409);return {replayed:true,...prior}}
   if(records.length>=MAX)throw fail("google_evidence_capacity",409);
   const result=await client.collect(input.source);
   if(!equal(scope(i,input.workId),s))throw fail("google_scope_denied",403);
   if(result?.source!==input.source||!equal(result.limitations,LIMITS)||!Array.isArray(result.rows)||result.rows.length>100)throw fail("google_response_invalid",502);
   const receipt={id:receiptId(identity),kind:"GOOGLE_PROVIDER_RESEARCH",...identity,provider:"GOOGLE",collectedAt:result.collectedAt,executionAuthorized:false,analystAdvanceAuthorized:false};
   const entry={receipt,result,checksum:hash({receipt,result})};save([...records,entry]);return {replayed:false,...entry};
  }finally{fs.closeSync(lock);fs.unlinkSync(filePath+".lock")}
 }
 function list(workId,i){const s=scope(i,workId);return {workId,executionAuthorized:false,records:read().filter(e=>e.receipt.actorRef===s.actorRef&&e.receipt.workId===workId&&e.receipt.intakeReceiptRef===s.intakeReceiptRef)}}
 function status(i){actor(i);return client.status()}
 return Object.freeze({run,list,status});
}
module.exports={createGoogleAssignmentResearch,CONSENT};
