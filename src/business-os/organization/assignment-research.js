"use strict";
// Owner-attributed aggregate source receipts, keyed to existing canonical work.
// Separate source-evidence file preserves old intake and grant formats on rollback.
// This is not a provider connection, worker grant, or authority to advance.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {isDeepStrictEqual:equal}=require("node:util");
const {importHumanApprovedResearch}=require("../scout/adapters");
const {assessOpportunity}=require("../scout/assessment");
const digest=x=>crypto.createHash("sha256").update(JSON.stringify(x)).digest("hex");
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const FIELDS=["reportedVideos","views","likes","comments","shares","followers"];
const MODE="APPROVED_AGGREGATE_RESEARCH_ONLY";
const LIMITS=["Owner-attributed approved export; provider authenticity and completeness are not independently verified by the app.","Reported rows only; missing values are unknown, not zero. Not attributable to the Push-Up Challenge.","Attention is not purchase intent, conversion, or independent demand. Product readiness remains unverified."];
function normalize(input,at){
 if(!exact(input,["workId","approval","sourceRef","startDate","endDate","followersDate","metrics"])||!id(input.workId)||input.approval!==MODE||
 !id(input.sourceRef)||!/^metricool:[A-Za-z0-9_.:-]+$/.test(input.sourceRef)||/(sk_(?:live|test)_|sk-[a-z0-9_-]{12,}|password|secret|bearer|api[_-]?key|access[_-]?token|refresh[_-]?token)/i.test(input.sourceRef)||!day(input.startDate)||!day(input.endDate)||input.startDate>input.endDate||
 Date.parse(input.endDate)-Date.parse(input.startDate)>90*86400000||input.endDate>at.slice(0,10)||!exact(input.metrics,FIELDS))throw fail("invalid_marketing_research");
 const metrics=Object.fromEntries(FIELDS.map(k=>[k,input.metrics[k]]));
 if(Object.values(metrics).some(x=>x!==null&&(!Number.isSafeInteger(x)||x<0))||Object.values(metrics).every(x=>x===null)||
 (metrics.followers===null?input.followersDate!==null:!day(input.followersDate)||input.followersDate<input.startDate||input.followersDate>input.endDate))throw fail("invalid_marketing_research_metrics");
 return {workId:input.workId,approval:MODE,sourceRef:input.sourceRef,startDate:input.startDate,endDate:input.endDate,followersDate:input.followersDate,metrics};
}
function derive(intent,receipt){
 const statement=intent.startDate+" through "+intent.endDate+"; "+FIELDS.map(k=>k+": "+(intent.metrics[k]===null?"UNKNOWN":intent.metrics[k])).join("; ");
 const observations=importHumanApprovedResearch([{source:"METRICOOL_TIKTOK_AGGREGATE",collector:receipt.actorRef,collectionTime:receipt.at,basis:"APPROVED_NATIVE_EXPORT",evidenceReference:intent.sourceRef,approvalReference:receipt.id,statement,signalType:"ATTENTION",limitations:[...LIMITS]}],{organizationId:receipt.organizationId,now:()=>receipt.at});
 const assessment=assessOpportunity({observations,productReadiness:"UNKNOWN",unknowns:["Challenge-specific demand and conversion","Current product readiness"],limitations:[...LIMITS]});
 return {observations,assessment,analystAdvanceAuthorized:false,externalExecutionAuthorized:false};
}
function createAssignmentResearch({filePath,organizationId,readSource,clock=()=>new Date()}={}){
 if(!path.isAbsolute(filePath||"")||!id(organizationId)||typeof readSource!=="function")throw fail("marketing_research_configuration_invalid",500);
 const identity=i=>{if(!id(i?.actorRef)||i.actorOrganizationId!==organizationId)throw fail("marketing_research_scope_denied",403);return i.actorRef};
 function source(workId,actorRef){const s=readSource(workId);if(!s||s.receipt?.actorRef!==actorRef||s.receipt.organizationId!==organizationId||s.receipt.executionAuthorized!==false||s.work?.id!==workId||s.work.organizationId!==organizationId||s.work.missionType!=="DISCOVER_CANDIDATE")throw fail("marketing_research_scope_denied",403);return s}
 function read(){
  let raw;try{const st=fs.statSync(filePath);if(!st.isFile()||st.size>4*1024*1024)throw Error();raw=fs.readFileSync(filePath,"utf8")}catch(e){if(e.code==="ENOENT")return [];throw fail("marketing_research_repository_unavailable",503)}
  try{const d=JSON.parse(raw);if(d.version!==1||d.organizationId!==organizationId||!Array.isArray(d.records)||d.records.length>256)throw Error();const seen=new Set();for(const e of d.records){const {checksum,...v}=e;const {receipt,intent,result}=v;if(checksum!==digest(v)||receipt.organizationId!==organizationId||!id(receipt.actorRef)||!id(receipt.id)||!id(receipt.intakeReceiptRef)||receipt.kind!=="OWNER_APPROVED_RESEARCH_RECEIPT"||receipt.executionAuthorized!==false||new Date(receipt.at).toISOString()!==receipt.at||!equal(intent,normalize(intent,receipt.at))||receipt.payloadDigest!==digest(intent)||receipt.id!=="research:"+digest([organizationId,receipt.actorRef,receipt.intakeReceiptRef,intent])||seen.has(receipt.id)||!equal(result,derive(intent,receipt)))throw Error();seen.add(receipt.id)}return d.records}catch(e){throw fail("marketing_research_repository_corrupt",503)}
 }
 function save(records){const raw=JSON.stringify({version:1,organizationId,records});if(Buffer.byteLength(raw)>4*1024*1024)throw fail("marketing_research_capacity",409);const temp=filePath+"."+crypto.randomUUID()+".tmp";try{const fd=fs.openSync(temp,"wx",0o600);try{fs.writeFileSync(fd,raw);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}fs.renameSync(temp,filePath);const dir=fs.openSync(path.dirname(filePath),"r");try{fs.fsyncSync(dir)}finally{fs.closeSync(dir)}}finally{fs.rmSync(temp,{force:true})}}
 function submit(input,i){
  const actorRef=identity(i),at=clock().toISOString(),intent=normalize(input,at),s=source(intent.workId,actorRef);
  fs.mkdirSync(path.dirname(filePath),{recursive:true,mode:0o700});let lock;try{lock=fs.openSync(filePath+".lock","wx",0o600)}catch(e){throw fail("marketing_research_repository_busy",503)}
  try{const records=read(),receiptId="research:"+digest([organizationId,actorRef,s.receipt.id,intent]);const prior=records.find(e=>e.receipt.id===receiptId);if(prior)return {replayed:true,...prior};if(records.length>=256)throw fail("marketing_research_capacity",409);
   const receipt={id:receiptId,kind:"OWNER_APPROVED_RESEARCH_RECEIPT",organizationId,actorRef,intakeReceiptRef:s.receipt.id,at,payloadDigest:digest(intent),executionAuthorized:false};
   const v={receipt,intent,result:derive(intent,receipt)},entry={...v,checksum:digest(v)};save([...records,entry]);return {replayed:false,...entry};
  }finally{fs.closeSync(lock);fs.unlinkSync(filePath+".lock")}
 }
 function list(workId,i){const actorRef=identity(i);if(!id(workId))throw fail("invalid_marketing_research");const s=source(workId,actorRef);return {workId,records:read().filter(e=>e.receipt.actorRef===actorRef&&e.intent.workId===workId&&e.receipt.intakeReceiptRef===s.receipt.id),executionAuthorized:false}}
 return Object.freeze({submit,list});
}
module.exports={createAssignmentResearch,MODE};
