"use strict";
// Narrow durable owner approval adapter for the existing constitutional kernel.
// No new policy engine, external dispatch, automatic grants or general delegation.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {isDeepStrictEqual:equal}=require("node:util");
const {createConstitutionalKernel}=require("../kernel/kernel");
const C=require("../kernel/contracts");
const MODE="INTERNAL_EVIDENCE_GAP_ONLY", POLICY="MARKETING_SCOUT_PREPARATION_V1";
const ACTIONS=Object.freeze(["organization.assign","scout.prepare"]), TTL=24*60*60*1000;
const bounded=v=>typeof v==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const digest=v=>crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");
const fail=(code,status=400)=>Object.assign(new Error(code),{code,status});
function exact(input,keys){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==keys.length||
 !keys.every(k=>Object.hasOwn(input,k)&&bounded(input[k])))throw fail("invalid_scout_owner_request");
 return Object.fromEntries(keys.map(k=>[k,input[k]]));
}
function createOwnerScoutAuthority({filePath,organizationId,readSource,clock=()=>new Date()}={}){
 if(!path.isAbsolute(filePath||"")||!bounded(organizationId)||typeof readSource!=="function")throw fail("scout_authority_configuration_invalid",500);
 const subject="marketing-scout:"+digest(organizationId).slice(0,32),lockPath=filePath+".lock";
 let active=null;
 const scope=workId=>"organization:"+organizationId+":work:"+workId;
 const empty=()=>({version:1,organizationId,records:[]});
 const iso=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
 function expectedGrant(approval,grantId){
  return C.AuthorityGrant({id:grantId,issuerActorId:approval.ownerRef,subjectActorId:subject,
   actionScopes:[...ACTIONS],resourceScopes:[scope(approval.workId)],issuedAt:approval.at,
   expiresAt:new Date(Date.parse(approval.at)+TTL).toISOString(),status:"ACTIVE",version:1,
   constraints:{mode:MODE,maxCost:0,externalExecutionAuthorized:false,analystAdvanceAuthorized:false,approvalRef:approval.id}});
 }
 function validate(state){
  try{
   if(!state||state.version!==1||state.organizationId!==organizationId||!Array.isArray(state.records))throw Error();
   const work=new Map(),keys=new Set(),ids=new Set();
   for(const entry of state.records){
    const {checksum,...value}=entry,{approval,grant,revocation}=value;
    if(checksum!==digest(value)||!approval||approval.kind!=="OWNER_SCOUT_APPROVAL"||
       approval.organizationId!==organizationId||approval.mode!==MODE||approval.ownerRef===subject||
       ![approval.id,approval.workId,approval.intakeReceiptRef,approval.ownerRef,approval.idempotencyKey,grant?.id].every(bounded)||
       !iso(approval.at)||approval.id===approval.intakeReceiptRef||grant.id===approval.intakeReceiptRef||
       !equal(grant,expectedGrant(approval,grant.id))||keys.has(approval.idempotencyKey)||
       ids.has(approval.id)||ids.has(grant.id)||approval.id===grant.id)throw Error();
    if(revocation!==null){
     if(!revocation||revocation.kind!=="OWNER_SCOUT_REVOCATION"||revocation.ownerRef!==approval.ownerRef||
        revocation.grantId!==grant.id||!iso(revocation.at)||revocation.at<approval.at||
        !equal(revocation.grant,C.AuthorityGrant({...grant,status:"REVOKED",revokedAt:revocation.at,version:2})))throw Error();
    }
    const previous=work.get(approval.workId);
    if(previous&&(approval.idempotencyKey!=="scout-renewal:"+previous.approval.id||previous.approval.ownerRef!==approval.ownerRef||previous.approval.intakeReceiptRef!==approval.intakeReceiptRef||previous.revocation||approval.at<previous.grant.expiresAt))throw Error();
    work.set(approval.workId,entry);keys.add(approval.idempotencyKey);ids.add(approval.id);ids.add(grant.id);
   }
  }catch{throw fail("scout_authority_repository_corrupt",503)}
  return state;
 }
 function read(){
  let raw;try{raw=fs.readFileSync(filePath,"utf8")}catch(e){if(e.code==="ENOENT")return empty();throw e}
  let state;try{state=JSON.parse(raw)}catch{throw fail("scout_authority_repository_corrupt",503)}
  return validate(state);
 }
 function save(state){
  const serialized=JSON.stringify(state);validate(JSON.parse(serialized));
  const temp=filePath+"."+crypto.randomUUID()+".tmp";
  try{
   const fd=fs.openSync(temp,"wx",0o600);
   try{fs.writeFileSync(fd,serialized);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
   fs.renameSync(temp,filePath);const dir=fs.openSync(path.dirname(filePath),"r");
   try{fs.fsyncSync(dir)}finally{fs.closeSync(dir)}
  }finally{fs.rmSync(temp,{force:true})}
 }
 function locked(fn){
  fs.mkdirSync(path.dirname(filePath),{recursive:true,mode:0o700});
  let fd;try{fd=fs.openSync(lockPath,"wx",0o600)}catch(e){if(e.code==="EEXIST")throw fail("scout_authority_repository_busy",503);throw e}
  try{return fn()}finally{fs.closeSync(fd);fs.unlinkSync(lockPath)}
 }
 function owner(identity){
  if(!bounded(identity?.actorRef)||identity.actorRef===subject||identity.actorOrganizationId!==organizationId)throw fail("scout_owner_scope_invalid",403);
  return identity.actorRef;
 }
 function source(workId,ownerRef){
  const original=readSource(workId);
  if(!original)throw fail("scout_work_not_found",404);
  if(original.receipt?.actorRef!==ownerRef||original.receipt.organizationId!==organizationId||
     original.work?.organizationId!==organizationId||original.work.id!==workId||
     original.receipt.executionAuthorized!==false||original.work.missionType!=="DISCOVER_CANDIDATE"||
     original.work.state!=="ELIGIBLE"||original.work.budget?.maxCost!==0)throw fail("scout_owner_scope_invalid",403);
  return original;
 }
 function kernelFor(grant){
  // Restore exactly the existing, independently approved canonical grant in a
  // private transient kernel; never expand scope or renew the stored expiry.
  const k=createConstitutionalKernel({clock});
  k.registerActor({id:grant.issuerActorId,type:"HUMAN",status:"ACTIVE"});
  k.registerActor({id:subject,type:"AI_AGENT",status:"ACTIVE"});
  k.addPolicy({id:POLICY,definitionId:"marketing-scout-preparation",version:1,
   rules:{"organization.assign":{outcome:"ALLOW"},"scout.prepare":{outcome:"ALLOW"}}});
  const restored=k.issueGrant(grant);
  if(!equal(restored,grant))throw fail("scout_authority_restore_invalid",503);
  return k;
 }
 function approvedResult(entry,replayed){
  return {replayed,approval:entry.approval,grant:entry.revocation?.grant||entry.grant,policyVersionId:POLICY};
 }
 function approve(input,identity){
  const ownerRef=owner(identity),intent=exact(input,["workId","idempotencyKey","approval"]);
  if(intent.approval!==MODE)throw fail("scout_explicit_approval_required");
  return locked(()=>{
   const state=read(),original=source(intent.workId,ownerRef);
   const prior=state.records.find(r=>r.approval.idempotencyKey===intent.idempotencyKey);
   if(prior){
    if(prior.approval.workId!==intent.workId||prior.approval.idempotencyKey!==intent.idempotencyKey||
       prior.approval.ownerRef!==ownerRef||prior.approval.intakeReceiptRef!==original.receipt.id)throw fail("scout_owner_approval_conflict",409);
    return approvedResult(prior,true);
   }
   const latest=state.records.filter(r=>r.approval.workId===intent.workId).at(-1);
   if(latest&&(intent.idempotencyKey!=="scout-renewal:"+latest.approval.id||latest.approval.ownerRef!==ownerRef||latest.approval.intakeReceiptRef!==original.receipt.id||latest.revocation||Date.parse(latest.grant.expiresAt)>clock().getTime()))throw fail("scout_owner_approval_conflict",409);
   if(original.prepared&&!latest)throw fail("scout_already_prepared",409);
   const approval={id:"scout-approval:"+crypto.randomUUID(),kind:"OWNER_SCOUT_APPROVAL",organizationId,
    ownerRef,workId:intent.workId,intakeReceiptRef:original.receipt.id,idempotencyKey:intent.idempotencyKey,mode:MODE,at:clock().toISOString()};
   const grant=expectedGrant(approval,"scout-grant:"+crypto.randomUUID());
   kernelFor(grant);
   const entry={approval,grant,revocation:null};
   state.records.push({...entry,checksum:digest(entry)});save(state);
   return approvedResult(entry,false);
  })
 }
 function revoke(input,identity){
  const ownerRef=owner(identity),intent=exact(input,["workId"]);
  return locked(()=>{
   // Revoking an existing grant must not depend on the intake file remaining readable.
   const state=read();
   const index=state.records.map(r=>r.approval.workId).lastIndexOf(intent.workId),prior=state.records[index];
   if(!prior||prior.approval.ownerRef!==ownerRef)throw fail("scout_owner_approval_required",403);
   if(prior.revocation)return approvedResult(prior,true);
   const k=kernelFor(prior.grant);k.revokeGrant(prior.grant.id,ownerRef);
   const grant=k.repository.data.grants.get(prior.grant.id);
   const value={approval:prior.approval,grant:prior.grant,revocation:{kind:"OWNER_SCOUT_REVOCATION",
    ownerRef,grantId:grant.id,at:grant.revokedAt,grant}};
   state.records[index]={...value,checksum:digest(value)};save(state);
   return approvedResult(value,false);
  })
 }
 function prepare(input,identity,invoke){
  const ownerRef=owner(identity),intent=exact(input,["workId","idempotencyKey"]);
  if(typeof invoke!=="function")throw fail("scout_preparation_unavailable",503);
  return locked(()=>{
   const state=read(),original=source(intent.workId,ownerRef);
   const entry=state.records.filter(r=>r.approval.workId===intent.workId).at(-1);
   if(!entry||entry.approval.ownerRef!==ownerRef||entry.approval.intakeReceiptRef!==original.receipt.id)throw fail("scout_owner_approval_required",403);
   if(entry.revocation||Date.parse(entry.grant.expiresAt)<=clock().getTime())throw fail("scout_owner_approval_inactive",403);
   if(active)throw fail("scout_authority_repository_busy",503);
   active={kernel:kernelFor(entry.grant),grant:entry.grant,workId:intent.workId,receiptRef:entry.approval.intakeReceiptRef};
   try{
    // The authority lock serializes revocation against the synchronous durable
    // intake transaction; no caller-controlled actor, grant, policy or scope.
    const result=invoke({workId:intent.workId,idempotencyKey:intent.idempotencyKey,grantId:entry.grant.id,policyVersionId:POLICY},
     {actorRef:subject,actorOrganizationId:organizationId});
    if(result&&typeof result.then==="function")throw fail("scout_async_invocation_forbidden",500);
    return result;
   }finally{active=null}
  })
 }
 function withFindingsAuthority(workId,identity,approval,invoke,expectedApprovalRef){
  // Separate explicit owner consent; the existing grant alone does not authorize evidence evaluation.
  if(approval!=="EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY")throw fail("scout_findings_explicit_approval_required",403);
  const ownerRef=owner(identity);
  if(!bounded(workId)||typeof invoke!=="function")throw fail("invalid_scout_owner_request");
  return locked(()=>{
   const original=source(workId,ownerRef),entry=read().records.filter(r=>r.approval.workId===workId).at(-1);
   if(!original.prepared||!entry||entry.approval.ownerRef!==ownerRef||entry.approval.intakeReceiptRef!==original.receipt.id||entry.revocation||Date.parse(entry.grant.expiresAt)<=clock().getTime())throw fail("scout_owner_approval_inactive",403);
   if(expectedApprovalRef!==undefined&&entry.approval.id!==expectedApprovalRef)throw fail("scout_findings_authority_changed",409);
   const result=invoke(entry.grant.id,()=>{if(Date.parse(entry.grant.expiresAt)<=clock().getTime())throw fail("scout_owner_approval_inactive",403)});
   if(result&&typeof result.then==="function")throw fail("scout_async_invocation_forbidden",500);
   return result;
  });
 }
 // Read-only, owner-scoped projection. No grant restoration or issuance.
 function describeOwnerWork(items,identity){
  const ownerRef=owner(identity),state=read(),observedAt=clock().toISOString();
  const records=new Map(state.records.filter(r=>r.approval.ownerRef===ownerRef).map(r=>[r.approval.workId,r]));
  return {ownerRef,organizationId,observedAt,work:items.map(item=>{
   const entry=records.get(item.workId),artifact=item.artifact;
   if(entry&&entry.approval.intakeReceiptRef!==item.receiptRef)throw fail("scout_authority_receipt_mismatch",503);
   const authorityState=!entry?"NOT_AUTHORIZED":entry.revocation?"REVOKED":
    Date.parse(entry.grant.expiresAt)<=Date.parse(observedAt)?"EXPIRED":"AUTHORIZED";
   const assessment=artifact?.assessment?.assessment;
   return {workId:item.workId,objective:item.objective,state:item.state,productRef:["push_up","nutrition","rugby","fitness"].includes(item.productRef)?item.productRef:null,
    authorityState,expiresAt:entry?.grant.expiresAt||null,approvalRef:entry?.approval.id||null,
    grantRef:entry?.grant.id||null,revokedAt:entry?.revocation?.at||null,
    findings:artifact?{artifactRef:artifact.id,disposition:assessment.disposition,
     classification:artifact.assessment.classification,unknowns:assessment.factors.unknowns.basis,
     limitations:assessment.limitations,evidenceRefs:artifact.sourceEvidenceRefs,
     externalExecutionAuthorized:false,analystAdvanceAuthorized:false}:null,
    canAuthorize:(!entry&&!artifact&&item.state==="ELIGIBLE")||(authorityState==="EXPIRED"&&(item.state==="ELIGIBLE"||(item.state==="ASSIGNED"&&Boolean(artifact)))),
    canPrepare:authorityState==="AUTHORIZED"&&!artifact&&item.state==="ELIGIBLE",
    canRevoke:Boolean(entry&&!entry.revocation)};
  })};
 }
 function authorize(request){
  if(!active||request.actorId!==subject||request.grantId!==active.grant.id||request.policyVersionId!==POLICY||
     request.resourceScope!==scope(active.workId)||!ACTIONS.includes(request.actionType))return {ok:false,code:"SCOUT_OWNER_SCOPE_DENIED"};
  const payload=request.payload;
  const expected=request.actionType==="organization.assign"
    ? {workId:active.workId,intakeReceiptRef:active.receiptRef,roleId:"SMART_SCOUT",mode:MODE}
    : {workId:active.workId,assignmentId:payload?.assignmentId,mode:MODE};
  if(!equal(payload,expected)||(request.actionType==="scout.prepare"&&!bounded(payload?.assignmentId)))
    return {ok:false,code:"SCOUT_OWNER_PAYLOAD_DENIED"};
  return active.kernel.authorize(request);
 }
 return Object.freeze({approve,revoke,prepare,authorize,describeOwnerWork,withFindingsAuthority});
}
module.exports={createOwnerScoutAuthority,MODE,POLICY};
