"use strict";
// Composes the provider boundary with canonical assignment evidence. Server-only.
// The callback is completed by the authenticated owner via POST, not an
// unauthenticated GET that exchanges a code or returns credentials.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const c=require("../scout/tiktok-social-contract");
const {createPendingOAuth}=require("../scout/tiktok-social-pending-oauth");
const {createOAuthTransport}=require("../scout/tiktok-social-oauth-transport");
const {createTikTokCredentialVault}=require("../scout/tiktok-social-credential-vault");
const {createTikTokResearchClient}=require("../scout/tiktok-social-research-client");
const {createTikTokAssignmentResearch}=require("./tiktok-assignment-research");
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const {createProductResearchPlanner}=require("../scout/product-research-planner");
const {createProductResearchRunner}=require("./product-research-runner");
const {createBatchExecutionState}=require("./batch-execution-state");
const BATCH_CONSENT="APPROVE_TIKTOK_PRODUCT_READ_ONLY_RESEARCH";
const CONSENT="APPROVE_TIKTOK_READ_ONLY_RESEARCH";
const CONNECT="CONNECT_TIKTOK_READ_ONLY";
const PINNED={issuer:c.AUTHORITY,authorization_endpoint:c.AUTHORITY+"/tiktok/authorize",registration_endpoint:c.AUTHORITY+"/tiktok/register",token_endpoint:c.AUTHORITY+"/tiktok/token",revocation_endpoint:c.AUTHORITY+"/tiktok/revoke"};
function createTikTokConnection({directory,key,redirectUri,organizationId,expectedHandle,readSource,fetchImpl=globalThis.fetch,clock=Date.now}={}){
 if(!path.isAbsolute(directory||"")||!id(organizationId)||typeof readSource!=="function")throw fail("tiktok_connection_configuration",500);
 const transport=createOAuthTransport({fetchImpl});
 const pending=createPendingOAuth({redirectUri,clock});
 const vault=createTikTokCredentialVault({directory:path.join(directory,"credentials"),key,clock,transport,metadata:PINNED});
 const client=createTikTokResearchClient({fetchImpl});
 const lifecycle=createBatchExecutionState(path.join(directory,"batch-state"));
 const grants=new Map(),busy=new Set();
 const research=createTikTokAssignmentResearch({filePath:path.join(directory,"evidence.json"),organizationId,expectedHandle,readSource,vault,client,clock:()=>new Date(clock()),
  authorizeResearch:g=>{const a=grants.get(g.actorRef);return Boolean(a&&a.workId===g.workId&&(a.keyword===g.keyword||a.keywords?.includes(g.keyword))&&a.intakeReceiptRef===g.intakeReceiptRef&&clock()<a.expiresAt)}});
 function actor(i){if(!id(i?.actorRef)||i.actorOrganizationId!==organizationId)throw fail("tiktok_connection_scope_denied",403);return {actorRef:i.actorRef,organizationId}}
 async function exclusive(i,fn){const a=actor(i);if(busy.has(a.actorRef))throw fail("tiktok_connection_busy",409);busy.add(a.actorRef);try{return await fn(a)}finally{busy.delete(a.actorRef)}}
 // TikTok documents direct authorization-server discovery; protected-resource
 // discovery is optional for clients that already know the server.
 // Preserve the endpoint pinning, reject drift and expose only safe error codes.
 async function stage(name,fn){
  try{return await fn()}catch(e){
   const detail=typeof e?.code==="string"&&/^tiktok_[a-z0-9_]{1,80}$/.test(e.code)?e.code.slice(7):e?.message==="invalid_tiktok_social_contract"?"contract_invalid":"unconfirmed";
   throw fail("tiktok_"+name+"_"+detail,[400,403,409,502,503].includes(e?.status)?e.status:503);
  }
 }
 async function metadata(){return stage("discovery",async()=>{
  const m=await transport.metadata(c.AUTH_METADATA.replace(/\/$/,""));c.checkAuthorizationMetadata(m);
  for(const k of Object.keys(PINNED))if(m[k]!==PINNED[k])throw fail("tiktok_metadata_changed",503);return m;
 })}
 async function clientId(m){
  fs.mkdirSync(directory,{recursive:true,mode:0o700});const file=path.join(directory,"registration.json");
  function read(){try{const st=fs.lstatSync(file);if(!st.isFile()||st.size>16384)throw Error();const r=JSON.parse(fs.readFileSync(file,"utf8"));if(!exact(r,["clientId","redirectUri"])||typeof r.clientId!=="string"||!r.clientId||r.clientId.length>4096||/\s/.test(r.clientId)||r.redirectUri!==redirectUri)throw Error();return r.clientId}catch(e){if(e.code==="ENOENT")return null;throw fail("tiktok_registration_invalid",503)}}
  const existing=read();if(existing)return existing;
  let lock;try{lock=fs.openSync(file+".lock","wx",0o600)}catch{throw fail("tiktok_registration_busy",503)}
  try{const prior=read();if(prior)return prior;
   const r=await transport.register(m,redirectUri);
   if(typeof r.client_id!=="string"||!r.client_id||r.client_id.length>4096||/\s/.test(r.client_id)||
    !Array.isArray(r.redirect_uris)||r.redirect_uris.length!==1||r.redirect_uris[0]!==redirectUri||r.token_endpoint_auth_method!=="none")
    throw fail("tiktok_registration_invalid",502);
   const tmp=file+"."+crypto.randomUUID()+".tmp";try{const fd=fs.openSync(tmp,"wx",0o600);try{fs.writeFileSync(fd,JSON.stringify({clientId:r.client_id,redirectUri}));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}fs.renameSync(tmp,file);const d=fs.openSync(directory,"r");try{fs.fsyncSync(d)}finally{fs.closeSync(d)}}finally{fs.rmSync(tmp,{force:true})}
   return r.client_id;
  }finally{fs.closeSync(lock);fs.unlinkSync(file+".lock")}
 }
 function status(i){const a=actor(i);let lockRuntime="UNAVAILABLE";try{if(lifecycle.preflight())lockRuntime="VERIFIED"}catch{}return {...vault.status(a),lockRuntime,executionAuthorized:false}}
 async function begin(body,i){if(!exact(body,["approval"])||body.approval!==CONNECT)throw fail("tiktok_connection_consent_required",403);
  return exclusive(i,async a=>{const m=await metadata();const cid=await stage("registration",()=>clientId(m));return stage("authorization_url",()=>({...pending.begin(a,{clientId:cid,metadata:m}),executionAuthorized:false}))})}
 async function complete(body,i){if(!exact(body,["state","code"]))throw fail("tiktok_callback_invalid");
  return exclusive(i,async a=>{const form=pending.consume(a,body),m=await metadata(),response=await transport.exchange(m,form);
   // Verify first. A wrong account must never replace an existing authorization.
   const account=await client.verifyAccount(response.access_token,expectedHandle);
   await vault.storeAuthorization(a,{clientId:form.get("client_id"),response});
   return {status:"CONNECTED_VERIFIED_NOW",account,verifiedAt:new Date(clock()).toISOString(),executionAuthorized:false}})}
 async function verify(i){return exclusive(i,async a=>{const token=await vault.getAccessToken(a),account=await client.verifyAccount(token,expectedHandle);
  return {status:"CONNECTED_VERIFIED_NOW",account,verifiedAt:new Date(clock()).toISOString(),executionAuthorized:false}})}
 async function run(body,i){if(!exact(body,["workId","keyword","approval"])||body.approval!==CONSENT)throw fail("tiktok_research_consent_required",403);
  return exclusive(i,async a=>{if(!id(body.workId))throw fail("tiktok_evidence_scope_denied",403);const s=readSource(body.workId);if(!s||s.receipt?.actorRef!==a.actorRef||s.receipt.organizationId!==organizationId||!id(s.receipt.id))throw fail("tiktok_evidence_scope_denied",403);
   grants.set(a.actorRef,{workId:body.workId,keyword:body.keyword,intakeReceiptRef:s.receipt.id,expiresAt:clock()+60000});
   try{return await research.run({workId:body.workId,keyword:body.keyword},i)}finally{grants.delete(a.actorRef)}})}
 const plan=createProductResearchPlanner();
 function batchSource(workId,i){
  const a=actor(i);if(!id(workId))throw fail("tiktok_evidence_scope_denied",403);const s=readSource(workId);
  if(!s||s.receipt?.actorRef!==a.actorRef||s.receipt.organizationId!==organizationId||!id(s.receipt.id)||s.receipt.executionAuthorized!==false||s.work?.id!==workId||s.work.missionType!=="DISCOVER_CANDIDATE")throw fail("tiktok_evidence_scope_denied",403);
  const product=["nutrition","rugby","fitness"].includes(s.productRef)?s.productRef:null;
  if(!product)throw fail("tiktok_batch_product_unsupported",400);
  return {product,intakeReceiptRef:s.receipt.id};
 }
 function previewBatch(workId,i){
  const s=batchSource(workId,i),p=plan(s.product);
  return {workId,product:p.product,keywords:p.queries.map(q=>q.keyword),executionAuthorized:false};
 }
 function legacyHash(product){return crypto.createHash("sha256").update(JSON.stringify([product,plan(product).queries.map(q=>q.legacyKeyword)])).digest("hex")}
 function compatible(prior,hash,product){return !prior||prior.planHash===hash||prior.planHash===legacyHash(product)}
 function matches(e,keyword){return typeof e.result?.keyword==="string"&&e.result.keyword.toLowerCase()===keyword.toLowerCase()&&e.receipt?.executionAuthorized===false&&e.receipt?.analystAdvanceAuthorized===false}
 async function runBatch(body,i){
  if(!exact(body,["workId","approval","keywords"])||body.approval!==BATCH_CONSENT)throw fail("tiktok_batch_consent_required",403);
  const a=actor(i),s=batchSource(body.workId,i),p=previewBatch(body.workId,i);
  if(!Array.isArray(body.keywords)||JSON.stringify(body.keywords)!==JSON.stringify(p.keywords))throw fail("tiktok_batch_plan_changed",409);
  const scope=[organizationId,a.actorRef,body.workId,s.intakeReceiptRef];
  const planHash=crypto.createHash("sha256").update(JSON.stringify([s.product,p.keywords])).digest("hex");
  const view=(status,completed=[],extra={})=>({status,completed,remaining:p.keywords.filter(k=>!completed.some(e=>e.keyword===k)),executionAuthorized:false,analystAdvanceAuthorized:false,...extra});
  const release=lifecycle.acquire(scope);
  if(!release){const prior=lifecycle.read(scope);if(!compatible(prior,planHash,s.product))throw fail("tiktok_batch_plan_changed",409);return view(lifecycle.lockStatus(scope)==="RUNNING"?"RUNNING":"UNCERTAIN",prior?.planHash===planHash?prior.completed:[])}
  try{
   const prior=lifecycle.read(scope);
   if(!compatible(prior,planHash,s.product))throw fail("tiktok_batch_plan_changed",409);
   const saved=research.list(body.workId,i).records;
   const completed=p.keywords.flatMap(keyword=>{const e=saved.find(e=>matches(e,keyword));return e?[{keyword,receiptId:e.receipt.id}]:[]});
   let attempts=prior?.attempts??0;
   let windowStartedAt=prior?.windowStartedAt??clock();
   if(!Number.isFinite(windowStartedAt)||windowStartedAt>clock())throw fail("tiktok_batch_state_invalid",503);
   if(clock()-windowStartedAt>=900000){attempts=0;windowStartedAt=clock()}
   if(!Number.isSafeInteger(attempts)||attempts<0)throw fail("tiktok_batch_state_invalid",503);
   const persist=(status,entries,extra={})=>lifecycle.save(scope,{planHash,legacyPlanHash:prior?.legacyPlanHash||(prior?.planHash!==planHash?prior?.planHash:undefined),status,completed:entries,attempts,windowStartedAt,updatedAt:new Date(clock()).toISOString(),...extra});
   if(completed.length===p.keywords.length){persist("COMPLETE",completed);return view("COMPLETE",completed)}
   const ambiguous=prior&&["RUNNING","UNCERTAIN"].includes(prior.status);
   if(ambiguous&&clock()-Date.parse(prior.updatedAt)<900000)return view("UNCERTAIN",completed,{reason:"ACQUISITION_UNCONFIRMED",retryAfter:new Date(Date.parse(prior.updatedAt)+900000).toISOString()});
   if(attempts>=3)return view("PARTIAL",completed,{reason:"RETRY_BUDGET_EXHAUSTED",retryAfter:new Date(windowStartedAt+900000).toISOString()});
   return await exclusive(i,async a=>{
    attempts++;persist("RUNNING",completed);
    const grant={workId:body.workId,keywords:p.keywords,intakeReceiptRef:s.intakeReceiptRef,expiresAt:clock()+60000};
    grants.set(a.actorRef,grant);
    const runner=createProductResearchRunner({plan,research,onProgress:entries=>persist("RUNNING",entries),authorizeBatch:g=>{
     const current=batchSource(g.workId,i);
     return grants.get(a.actorRef)===grant&&clock()<grant.expiresAt&&g.workId===grant.workId&&g.product===s.product&&current.product===s.product&&current.intakeReceiptRef===s.intakeReceiptRef&&JSON.stringify(g.keywords)===JSON.stringify(grant.keywords);
    }});
    try{const result=await runner({workId:body.workId,product:s.product},i);const uncertain=result.reason==="ACQUISITION_UNCONFIRMED"&&!["FF01_SCOPE","FF03_TOKEN","FF04_ACCOUNT"].includes(result.failureStage);const outcome=uncertain?{...result,status:"UNCERTAIN"}:result;persist(outcome.status,outcome.completed,{reason:outcome.reason,failureCode:outcome.failureCode,failureStage:outcome.failureStage});return outcome}
    catch(e){persist("UNCERTAIN",completed);throw e}
    finally{grants.delete(a.actorRef)}
   });
  }finally{release()}
 }
 function batchStatus(workId,i){
  const a=actor(i),s=batchSource(workId,i),p=previewBatch(workId,i);
  const scope=[organizationId,a.actorRef,workId,s.intakeReceiptRef],prior=lifecycle.read(scope);
  const hash=crypto.createHash("sha256").update(JSON.stringify([s.product,p.keywords])).digest("hex");
  if(!compatible(prior,hash,s.product))throw fail("tiktok_batch_plan_changed",409);
  const records=research.list(workId,i).records;
  const completed=p.keywords.flatMap(keyword=>{const e=records.find(e=>matches(e,keyword));return e?[{keyword,receiptId:e.receipt.id}]:[]});
  return {workId,status:completed.length===p.keywords.length?"COMPLETE":prior?.status==="RUNNING"?(lifecycle.lockStatus(scope)==="RUNNING"?"RUNNING":"UNCERTAIN"):prior?.status==="UNCERTAIN"?"UNCERTAIN":prior||completed.length?"PARTIAL":"NOT_STARTED",completed,remaining:p.keywords.filter(k=>!completed.some(e=>e.keyword===k)),executionAuthorized:false,analystAdvanceAuthorized:false};
 }
 function list(workId,i){actor(i);return research.list(workId,i)}
 async function disconnect(body,i){if(!exact(body,["approval"])||body.approval!=="REVOKE_TIKTOK_ACCESS")throw fail("tiktok_disconnect_consent_required",403);
  return exclusive(i,async a=>{pending.cancel(a);return {...await vault.revokeAuthorization(a),executionAuthorized:false}})}
 return Object.freeze({status,begin,complete,verify,run,previewBatch,runBatch,batchStatus,list,disconnect});
}
module.exports={createTikTokConnection,CONSENT,CONNECT,BATCH_CONSENT};
