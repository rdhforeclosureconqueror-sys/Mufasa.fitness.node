"use strict";
// Provider-acquired evidence. Only this server-side service can initiate research;
// browser-supplied observations are not accepted. Routes must bind authenticated
// identity and a separately approved, current read-only provider research grant.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {createBatchExecutionState}=require("./batch-execution-state");
const {isDeepStrictEqual:equal}=require("node:util");
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const digest=x=>crypto.createHash("sha256").update(JSON.stringify(x)).digest("hex");
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const handle=x=>typeof x==="string"&&/^[a-zA-Z0-9_.]{1,24}$/.test(x);
const text=(x,max)=>typeof x==="string"&&x.length>0&&x.length<=max&&x.trim()===x&&!/[\u0000-\u001f\u007f]/.test(x);
const count=x=>x===null||(Number.isSafeInteger(x)&&x>=0);
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const iso=x=>typeof x==="string"&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const MAX=256,MAX_BYTES=4*1024*1024;
const LIMITS=Object.freeze(["Provider hashtag recommendations are not a time-bounded trend ranking, verified purchase intent or challenge-specific demand.","Missing counts are unknown, not zero.","Account follower count is a point-in-time observation; product readiness and conversions remain unverified."]);
function normalizeResult(r,expectedHandle,keyword){
 if(!r||r.executionAuthorized!==false||r.keyword!==keyword||
  !handle(r.account?.username)||r.account.username.toLowerCase()!==expectedHandle.toLowerCase()||
  !id(r.account.requestId)||!count(r.account.followers)||!id(r.requestId)||
  !Array.isArray(r.suggestions)||r.suggestions.length>100)throw fail("tiktok_evidence_response_invalid",502);
 const suggestions=r.suggestions.map(s=>{
  if(!exact(s,["name","postCount","viewCount"])||!text(s.name,100)||!count(s.postCount)||!count(s.viewCount))throw fail("tiktok_evidence_response_invalid",502);
  return {name:s.name,postCount:s.postCount,viewCount:s.viewCount};
 });
 return {account:{username:r.account.username.toLowerCase(),followers:r.account.followers,requestId:r.account.requestId},
   keyword,suggestions,requestId:r.requestId};
}
function createTikTokAssignmentResearch({filePath,organizationId,expectedHandle,readSource,authorizeResearch,vault,client,clock=()=>new Date()}={}){
 if(!path.isAbsolute(filePath||"")||!id(organizationId)||!handle(expectedHandle)||
  typeof readSource!=="function"||typeof authorizeResearch!=="function"||
  typeof vault?.getAccessToken!=="function"||typeof client?.researchHashtags!=="function"||typeof clock!=="function")
  throw fail("tiktok_evidence_configuration",500);
 const account=expectedHandle.toLowerCase();
 const writer=createBatchExecutionState(filePath+".writer");
 function scope(i,workId){
  if(!id(i?.actorRef)||i.actorOrganizationId!==organizationId||!id(workId))throw fail("tiktok_evidence_scope_denied",403);
  const s=readSource(workId);
  if(!s||!id(s.receipt?.id)||s.receipt.actorRef!==i.actorRef||s.receipt.organizationId!==organizationId||
   s.receipt.executionAuthorized!==false||s.work?.id!==workId||s.work.organizationId!==organizationId||
   s.work.missionType!=="DISCOVER_CANDIDATE")throw fail("tiktok_evidence_scope_denied",403);
  return {organizationId,actorRef:i.actorRef,workId,intakeReceiptRef:s.receipt.id};
 }
 const receiptId=(s,result)=>"tiktok:"+digest([s.organizationId,s.actorRef,s.workId,s.intakeReceiptRef,result.requestId]);
 function read(){
  let raw;try{const st=fs.lstatSync(filePath);if(!st.isFile()||st.size>MAX_BYTES)throw Error();raw=fs.readFileSync(filePath,"utf8")}
  catch(e){if(e.code==="ENOENT")return [];throw fail("tiktok_evidence_unavailable",503)}
  try{
   const d=JSON.parse(raw);if(d.version!==1||d.organizationId!==organizationId||!Array.isArray(d.records)||d.records.length>MAX)throw Error();
   const seen=new Set();
   for(const e of d.records){
    if(!exact(e,["receipt","result","checksum"]))throw Error();
    const {receipt,result,checksum}=e;
    if(!exact(receipt,["id","kind","organizationId","actorRef","workId","intakeReceiptRef","collectedAt","provider","tool","executionAuthorized","analystAdvanceAuthorized","limitations"])||
     receipt.kind!=="TIKTOK_PROVIDER_RESEARCH"||receipt.organizationId!==organizationId||!id(receipt.actorRef)||!id(receipt.workId)||!id(receipt.intakeReceiptRef)||
     !iso(receipt.collectedAt)||receipt.provider!=="TIKTOK_SOCIAL_MCP"||receipt.tool!=="account_user_hashtag_suggestion_get"||
     receipt.executionAuthorized!==false||receipt.analystAdvanceAuthorized!==false||!equal(receipt.limitations,LIMITS)||
     !text(result?.keyword,80)||!equal(result,normalizeResult({...result,executionAuthorized:false},account,result.keyword))||
     receipt.id!==receiptId(receipt,result)||seen.has(receipt.id)||checksum!==digest({receipt,result}))throw Error();
    seen.add(receipt.id);
   }
   return d.records;
  }catch{throw fail("tiktok_evidence_corrupt",503)}
 }
 function save(records){
  const raw=JSON.stringify({version:1,organizationId,records});
  if(records.length>MAX||Buffer.byteLength(raw)>MAX_BYTES)throw fail("tiktok_evidence_capacity",409);
  const temp=filePath+"."+crypto.randomUUID()+".tmp";
  try{const fd=fs.openSync(temp,"wx",0o600);try{fs.writeFileSync(fd,raw);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
   fs.renameSync(temp,filePath);const dir=fs.openSync(path.dirname(filePath),"r");try{fs.fsyncSync(dir)}finally{fs.closeSync(dir)}
  }finally{fs.rmSync(temp,{force:true})}
 }
 function checkGrant(s,keyword){
  // The injection is a synchronous, authoritative server-side policy read, not a
  // boolean supplied by a request. Promise/undefined/expired grants deny access.
  if(authorizeResearch({...s,provider:"TIKTOK_SOCIAL_MCP",tool:"account_user_hashtag_suggestion_get",keyword})!==true)
   throw fail("tiktok_research_grant_required",403);
 }
 async function run(input,i){
  let stage="FF01_SCOPE";
  try{
  if(!exact(input,["workId","keyword"])||!text(input.keyword,80))throw fail("tiktok_evidence_request_invalid");
  const s=scope(i,input.workId),keyword=input.keyword;stage="FF02_GRANT";checkGrant(s,keyword);
  stage="FF08_STORAGE";fs.mkdirSync(path.dirname(filePath),{recursive:true,mode:0o700});
  // The entire acquisition is single-writer per organization. A concurrent run
  // fails before network use, avoiding duplicate acquisitions and burst traffic.
  if(fs.existsSync(filePath+".lock"))throw fail("tiktok_evidence_busy",503);
  const release=writer.acquire([organizationId,"evidence"]);if(!release)throw fail("tiktok_evidence_busy",503);
  try{
   const records=read();if(records.length>=MAX)throw fail("tiktok_evidence_capacity",409);
   stage="FF03_TOKEN";const token=await vault.getAccessToken({organizationId,actorRef:s.actorRef});
   stage="FF02_GRANT";if(!equal(scope(i,input.workId),s))throw fail("tiktok_evidence_scope_denied",403);checkGrant(s,keyword);
   stage="FF05_PROVIDER";const response=await client.researchHashtags(token,account,keyword);
   stage="FF02_GRANT";if(!equal(scope(i,input.workId),s))throw fail("tiktok_evidence_scope_denied",403);checkGrant(s,keyword);
   stage="FF06_NORMALIZE";const result=normalizeResult(response,account,keyword),collectedAt=clock().toISOString();
   if(!iso(collectedAt))throw fail("tiktok_evidence_clock",500);
   stage="FF07_RECEIPT";const rid=receiptId(s,result),prior=records.find(e=>e.receipt.id===rid);
   if(prior){if(!equal(prior.result,result))throw fail("tiktok_evidence_request_conflict",409);return {replayed:true,...prior}}
   const receipt={id:rid,kind:"TIKTOK_PROVIDER_RESEARCH",...s,collectedAt,provider:"TIKTOK_SOCIAL_MCP",tool:"account_user_hashtag_suggestion_get",
    executionAuthorized:false,analystAdvanceAuthorized:false,limitations:[...LIMITS]};
   const entry={receipt,result,checksum:digest({receipt,result})};stage="FF08_STORAGE";save([...records,entry]);return {replayed:false,...entry};
  }catch(e){if(e&&typeof e==="object"&&!e.failureStage)e.failureStage=stage;throw e}finally{stage="FF08_STORAGE";release()}
  }catch(e){if(e&&typeof e==="object"&&!e.failureStage)e.failureStage=stage;throw e}
 }
 function list(workId,i){const s=scope(i,workId);return {workId,records:read().filter(e=>e.receipt.actorRef===s.actorRef&&e.receipt.workId===workId&&e.receipt.intakeReceiptRef===s.intakeReceiptRef),executionAuthorized:false}}
 return Object.freeze({run,list});
}
module.exports={createTikTokAssignmentResearch};
