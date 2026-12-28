"use strict";
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");

// Fixed, reviewed repository sources. No caller/model-controlled path or private runtime records.
const MATRIX="data/launch/feature-readiness-matrix.v1.json";
const DOCUMENTS=Object.freeze([
 {source:"docs/project-management/FM03_PUSHUP_RELEASE.md",domain:"PUSH_UP_CHALLENGE",kind:"HISTORICAL_RELEASE_AND_OWNER_REPORT",sections:["## December 17 closure checkpoint","## Authority and access","## Billing evidence and limits"],maxChars:6000},
 {source:"docs/FITNESS_F1_ACCEPTANCE.md",domain:"FITNESS",kind:"HISTORICAL_IMPLEMENTATION_AND_OWNER_REPORT",sections:["## Owner report","## Implemented scope"],maxChars:2600},
 {source:"docs/rugby/V2-CLOSURE-AUDIT.md",domain:"RUGBY_IQ",kind:"HISTORICAL_RELEASE_AND_OWNER_REPORT",sections:["## Formal closure decision — 2026-12-10"],maxChars:1600},
 {source:"docs/community-fitness-capability-inventory.md",domain:"FITNESS",kind:"HISTORICAL_CAPABILITY_INVENTORY",sections:["## Existing authorities and destinations"],maxChars:2600},
 {source:"docs/project-management/DELIVERY_REGISTER.md",domain:"DEVELOPMENT",kind:"DATED_PLANNING_REGISTER",sections:["## Grounding and Activation · December 16–23, 2026","## Ordered delivery queue"],maxChars:2600}
].map(x=>Object.freeze({...x,sections:Object.freeze(x.sections)})));
const MAX_FILE_BYTES=128*1024,MAX_FEATURES=40,MAX_PORTFOLIO_BYTES=48*1024;
const SECRET=/(sk_(?:live|test)_[a-z0-9_-]+|bearer\s+[a-z0-9._-]+|api[_-]?key\s*[:=]\s*\S+|sk-[a-z0-9_-]{12,})/ig;
const clean=x=>String(x??"").replace(SECRET,"[REDACTED]");
const limited=(value,max)=>clean(value).slice(0,max);
const digest=bytes=>crypto.createHash("sha256").update(bytes).digest("hex");
function readSource(root,source){
 try{
  const absolute=path.resolve(root,source);
  const real=fs.realpathSync(absolute);
  if(real!==absolute||!real.startsWith(root+path.sep))return {status:"UNAVAILABLE",reason:"SOURCE_PATH_NOT_CANONICAL"};
  const fd=fs.openSync(real,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try{
   const stat=fs.fstatSync(fd);
   if(!stat.isFile()||stat.size>MAX_FILE_BYTES)return {status:"UNAVAILABLE",reason:"SOURCE_SIZE_OR_TYPE_LIMIT"};
   const bytes=Buffer.alloc(stat.size+1);const length=fs.readSync(fd,bytes,0,bytes.length,0);
   if(length!==stat.size)return {status:"UNAVAILABLE",reason:"SOURCE_CHANGED_OR_INCOMPLETE_READ"};
   const data=bytes.subarray(0,length);
   return {status:"READ",sha256:digest(data),text:data.toString("utf8")};
  }finally{fs.closeSync(fd)}
 }catch(error){return {status:error.code==="ENOENT"?"MISSING":"UNAVAILABLE",reason:error.code==="ENOENT"?"SOURCE_NOT_PRESENT":"SOURCE_READ_FAILED"}}
}
function matrixRecord(root){
 const input=readSource(root,MATRIX);
 const base={source:MATRIX,kind:"REPOSITORY_LAUNCH_READINESS_MATRIX",scope:"Matrix classifications only; not an authenticated readiness readback or proof of current production status."};
 if(input.status!=="READ")return {...base,...input};
 try{
  const data=JSON.parse(input.text),allowed=new Set(["Ready","Ready with Accepted Limitation","Hold","Excluded from Version 1"]);
  if(!Array.isArray(data.features)||data.features.length>MAX_FEATURES||!data.features.every(f=>f&&typeof f.featureId==="string"&&typeof f.name==="string"&&typeof f.domain==="string"&&allowed.has(f.launchStatus)))throw Error();
  if(new Set(data.features.map(f=>f.featureId)).size!==data.features.length)throw Error();
  let truncated=false;
  const bound=(value,max)=>{const safe=clean(value);if(safe.length>max)truncated=true;return safe.slice(0,max)};
  const features=data.features.map(f=>{
   const blockers=Array.isArray(f.blockers)?f.blockers:[];
   if(blockers.length>3)truncated=true;
   return {featureId:bound(f.featureId,80),name:bound(f.name,120),domain:bound(f.domain,80),launchStatus:f.launchStatus,backendStatus:bound(f.backendStatus,180),browserTestStatus:bound(f.browserTestStatus,120),operationalStatus:bound(f.operationalStatus,120),blockers:blockers.slice(0,3).map(x=>bound(x,160))};
  });
  return {...base,status:"READ",sha256:input.sha256,featureCount:features.length,statusCounts:Object.fromEntries([...allowed].map(s=>[s,features.filter(f=>f.launchStatus===s).length])),truncated,features};
 }catch(_){return {...base,status:"UNAVAILABLE",sha256:input.sha256,reason:"MATRIX_SCHEMA_INVALID_OR_LIMIT_EXCEEDED"}}
}
function documentRecord(root,spec){
 const input=readSource(root,spec.source);
 const base={source:spec.source,domain:spec.domain,kind:spec.kind,scope:"Historical repository record, not a fresh runtime observation or blanket launch approval."};
 if(input.status!=="READ")return {...base,...input};
 const lines=input.text.split(/\r?\n/);
 const excerpts=[];let remaining=spec.maxChars,truncated=false;
 for(const heading of spec.sections){
  const index=lines.indexOf(heading);
  if(index<0){excerpts.push({heading,status:"MISSING_SECTION"});continue}
  let end=index+1;while(end<lines.length&&!/^#{1,2} /.test(lines[end]))end++;
  const body=clean(lines.slice(index+1,end).join("\n").trim());
  // Keep a share of the budget for each requested section.
  const cap=Math.floor(remaining/(spec.sections.length-excerpts.length));
  const content=body.slice(0,cap);remaining-=content.length;
  if(body.length>content.length)truncated=true;
  excerpts.push({heading,status:"READ",content,truncated:body.length>content.length});
 }
 return {...base,status:excerpts.every(e=>e.status==="READ")?"READ":"PARTIAL",sha256:input.sha256,truncated,excerpts};
}
function createProductPortfolioEvidenceReader({root=path.resolve(__dirname,"../../..")}={}){
 const canonicalRoot=path.resolve(root);
 return ()=>{
  const sources=[matrixRecord(canonicalRoot),...DOCUMENTS.map(spec=>documentRecord(canonicalRoot,spec))];
  const result={schemaVersion:1,scope:"BOUNDED_REPOSITORY_PRODUCT_AND_DEVELOPMENT_EVIDENCE",status:sources.every(s=>s.status==="READ")?"READ":"PARTIAL",sources,limitations:["Selected repository records only; not the complete company or product portfolio.","Historical owner reports do not establish current authenticated human verification, current deployment, or readiness of untested variants.","Launch matrix statuses and scoped historical release acceptance are distinct; do not silently reconcile apparent conflicts.","No customer activity, market demand, actual revenue, publication authority or worker authority is established.","Excerpts can omit material context; missing or truncated evidence is unknown, not evidence of absence."]};
  if(Buffer.byteLength(JSON.stringify(result))>MAX_PORTFOLIO_BYTES)return {schemaVersion:1,scope:result.scope,status:"UNAVAILABLE",reason:"PORTFOLIO_OUTPUT_LIMIT",sources:sources.map(({source,kind,status,sha256})=>({source,kind,status,sha256})),limitations:result.limitations};
  return result;
 };
}
module.exports={createProductPortfolioEvidenceReader,MATRIX,DOCUMENTS,MAX_PORTFOLIO_BYTES};
