"use strict";

// Durable, append-only checkpoints for read-only Council deliberation.
// The caller is the governed Command service, never an untrusted browser payload.
// A checkpoint is visible only after an exclusive atomic publish. No lock is held
// across model work, and a process crash cannot strand a session lock.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {COMMAND_COUNCIL_PERSONALITY,COMMAND_COUNCIL_PERSONALITY_VERSION}=require("./personality");
const ORDER=Object.freeze(Object.keys(COMMAND_COUNCIL_PERSONALITY.council));
const SPECIALIST_KINDS=Object.freeze(["STRENGTH","WEAKNESS","RISK","OPPORTUNITY"]);
const SYNTHESIS_KINDS=Object.freeze(["SYNTHESIS","AGREEMENT","DISAGREEMENT","NEXT_ACTION"]);
const CLASSIFICATIONS=Object.freeze(["OBSERVED_FACT","SUPPORTED_INFERENCE","HYPOTHESIS","UNKNOWN","RECOMMENDATION","ACTION_REQUIRING_AUTHORITY"]);
const VERSION="command-council-session/1";
const TTL_MS=24*60*60*1000,MAX_SESSIONS=256,MAX_SNAPSHOT_BYTES=1_048_576,MAX_STAGE_BYTES=65_536;
const digest=value=>crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
const clone=value=>JSON.parse(JSON.stringify(value));
const problem=(code,status=400)=>Object.assign(Error(code),{code,status});
const check=(ok,code,status)=>{if(!ok)throw problem(code,status)};
const bounded=(value,max=128)=>typeof value==="string"&&value.trim().length>0&&value.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
const idValid=value=>bounded(value)&&/^[A-Za-z0-9_.:-]+$/.test(value);
const within=(value,max)=>Buffer.byteLength(JSON.stringify(value),"utf8")<=max;
const sameKeys=(value,keys)=>value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const listOf=(value,maxItems,maxLength)=>Array.isArray(value)&&value.length<=maxItems&&value.every(x=>bounded(x,maxLength));
const seal=value=>({value,checksum:digest(value)});
const forbiddenKeys=new Set(["chainOfThought","chain_of_thought","hiddenReasoning","privateReasoning","scratchpad"]);
function noPrivateReasoning(value){return !value||typeof value!=="object"||Object.entries(value).every(([key,item])=>!forbiddenKeys.has(key)&&noPrivateReasoning(item))}
function syncDirectory(directory){const fd=fs.openSync(directory,"r");try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}}
function publish(directory,name,value,maxBytes){
 const data=JSON.stringify(seal(value)),dest=path.join(directory,name);
 check(Buffer.byteLength(data)<=maxBytes,"council_checkpoint_too_large",413);
 const temporary=path.join(directory,".pending-"+crypto.randomUUID());
 let fd;
 try{
  fd=fs.openSync(temporary,"wx",0o600);fs.writeFileSync(fd,data);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;
  try{fs.linkSync(temporary,dest)}catch(error){if(error.code==="EEXIST")return false;throw error}
  syncDirectory(directory);return true;
 }finally{if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(temporary)}catch(error){if(error.code!=="ENOENT")throw error}}
}
function readRecord(directory,name,maxBytes){
 const file=path.join(directory,name);
 let raw;
 try{check(fs.statSync(file).size<=maxBytes,"council_repository_corrupt",503);raw=fs.readFileSync(file,"utf8")}catch(error){if(error.code==="ENOENT")return null;throw error}
 try{const record=JSON.parse(raw);check(sameKeys(record,["value","checksum"])&&record.checksum===digest(record.value),"council_repository_corrupt",503);return record}catch{throw problem("council_repository_corrupt",503)}
}
function normalizeSnapshot({question,mode="EXECUTIVE",intent,evidence,authorityRequirements=[]}){
 check(bounded(question,12000)&&["EXECUTIVE","PLAIN LANGUAGE","TECHNICAL","DEEP DIVE"].includes(mode),"council_snapshot_invalid");
 check(intent&&typeof intent==="object"&&!Array.isArray(intent)&&within(intent,32768)&&noPrivateReasoning(intent),"council_intent_invalid");
 check(Array.isArray(evidence)&&evidence.length>0&&evidence.length<=64,"council_evidence_required");
 const refs=new Set();
 for(const item of evidence){check(item&&bounded(item.id,256)&&Object.hasOwn(item,"content")&&!refs.has(item.id)&&noPrivateReasoning(item),"council_evidence_invalid");refs.add(item.id)}
 check(Array.isArray(authorityRequirements)&&authorityRequirements.length<=64&&noPrivateReasoning(authorityRequirements),"council_authority_context_invalid");
 const snapshot=clone({question,mode,intent,evidence,authorityRequirements});
 check(within(snapshot,MAX_SNAPSHOT_BYTES-4096),"council_snapshot_too_large",413);
 return snapshot;
}
function normalizeStage(input,seat,evidence){
 check(sameKeys(input,["requestId","seat","claims","materialGaps","validationRefs","evidenceDigest"]),"council_stage_invalid");
 check(idValid(input.requestId)&&input.seat===seat&&input.evidenceDigest===digest(evidence),"council_stage_mismatch",409);
 check(Array.isArray(input.claims)&&input.claims.length<=16&&listOf(input.materialGaps,32,800)&&listOf(input.validationRefs,16,256)&&input.validationRefs.length>0,"council_stage_invalid");
 check(new Set(input.validationRefs).size===input.validationRefs.length,"council_validation_duplicate");
 const expected=seat==="MAAT"?SYNTHESIS_KINDS:SPECIALIST_KINDS,byId=new Map(evidence.map(e=>[e.id,JSON.stringify(e.content)]));
 for(const claim of input.claims){
  check(sameKeys(claim,["seat","findingType","statement","classification","evidenceRefs","evidenceQuotes"])&&claim.seat===seat&&expected.includes(claim.findingType)&&bounded(claim.statement,1200)&&CLASSIFICATIONS.includes(claim.classification)&&listOf(claim.evidenceRefs,16,256)&&listOf(claim.evidenceQuotes,16,600),"council_claim_invalid");
  check(claim.evidenceRefs.every(ref=>byId.has(ref))&&new Set(claim.evidenceRefs).size===claim.evidenceRefs.length,"council_claim_evidence_invalid");
  if(["OBSERVED_FACT","SUPPORTED_INFERENCE"].includes(claim.classification))check(claim.evidenceQuotes.length>0&&claim.evidenceQuotes.every(q=>claim.evidenceRefs.some(ref=>byId.get(ref).includes(q))),"council_claim_ungrounded");
 }
 check(input.claims.length===expected.length&&expected.every(kind=>input.claims.filter(c=>c.findingType===kind).length===1),"council_stage_incomplete",422);
 check(within(input,MAX_STAGE_BYTES-4096),"council_stage_too_large",413);
 return clone(input);
}
function createCouncilSessionLedger({root,organizationId,clock=()=>new Date()}={}){
 check(path.isAbsolute(root||"")&&idValid(organizationId),"council_storage_configuration_invalid",500);
 const actorId=actor=>{check(idValid(actor?.userId)&&actor.organizationId===organizationId,"council_scope_denied",403);return actor.userId};
 const directoryFor=(actor,sessionId)=>{const owner=actorId(actor);check(idValid(sessionId),"council_session_id_invalid");return path.join(root,digest([organizationId,owner,sessionId]))};
 const stageName=index=>"stage-"+String(index+1).padStart(2,"0")+".json";
 function read(actor,sessionId){
  const directory=directoryFor(actor,sessionId),header=readRecord(directory,"session.json",MAX_SNAPSHOT_BYTES);
  check(header,"council_session_not_found",404);
  const h=header.value;
  try{
   check(h.version===VERSION&&h.organizationId===organizationId&&h.actorRef===actorId(actor)&&h.sessionId===sessionId&&h.personalityVersion===COMMAND_COUNCIL_PERSONALITY_VERSION&&JSON.stringify(h.order)===JSON.stringify(ORDER)&&h.executionAuthorized===false&&h.evidenceDigest===digest(h.snapshot.evidence)&&Number.isFinite(Date.parse(h.createdAt))&&Date.parse(h.expiresAt)-Date.parse(h.createdAt)===TTL_MS,"council_repository_corrupt",503);
   normalizeSnapshot(h.snapshot);
   const names=new Set(fs.readdirSync(directory).filter(n=>/^stage-\d+\.json$/.test(n)));
   const checkpoints=[];let previous=header.checksum;
   for(let i=0;i<ORDER.length;i++){
    if(!names.has(stageName(i)))break;
    const record=readRecord(directory,stageName(i),MAX_STAGE_BYTES);
    const v=record?.value;
    check(v&&v.index===i&&v.previousChecksum===previous&&v.sessionId===sessionId&&v.executionAuthorized===false&&Number.isFinite(Date.parse(v.completedAt))&&Date.parse(v.completedAt)>=Date.parse(h.createdAt)&&Date.parse(v.completedAt)<Date.parse(h.expiresAt),"council_repository_corrupt",503);
    normalizeStage(v.stage,ORDER[i],h.snapshot.evidence);
    check(!checkpoints.some(c=>c.stage.requestId===v.stage.requestId),"council_repository_corrupt",503);
    checkpoints.push({...v,checksum:record.checksum});previous=record.checksum;
   }
   check(checkpoints.length===names.size,"council_repository_corrupt",503);
   const expired=clock().getTime()>=Date.parse(h.expiresAt),complete=checkpoints.length===ORDER.length;
   return clone({header:h,headerChecksum:header.checksum,checkpoints,completed:checkpoints.length,total:ORDER.length,nextSeat:complete?null:ORDER[checkpoints.length],status:complete?"COMPLETE":expired?"EXPIRED":"PARTIAL",expired,lastChecksum:previous,executionAuthorized:false});
  }catch(error){if(error.code==="council_repository_corrupt")throw error;throw problem("council_repository_corrupt",503)}
 }
 function start(actor,{sessionId,question,mode,intent,evidence,authorityRequirements}={}){
  const directory=directoryFor(actor,sessionId),snapshot=normalizeSnapshot({question,mode,intent,evidence,authorityRequirements});
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  if(!fs.existsSync(directory)){
   check(fs.readdirSync(root).filter(n=>/^[a-f0-9]{64}$/.test(n)).length<MAX_SESSIONS,"council_session_capacity",409);
   fs.mkdirSync(directory,{recursive:true,mode:0o700});syncDirectory(root);
  }
  const createdAt=clock().toISOString(),expiresAt=new Date(Date.parse(createdAt)+TTL_MS).toISOString();
  const header={version:VERSION,sessionId,organizationId,actorRef:actorId(actor),personalityVersion:COMMAND_COUNCIL_PERSONALITY_VERSION,order:[...ORDER],createdAt,expiresAt,snapshot,evidenceDigest:digest(snapshot.evidence),executionAuthorized:false};
  const created=publish(directory,"session.json",header,MAX_SNAPSHOT_BYTES);
  const state=read(actor,sessionId);
  check(digest(state.header.snapshot)===digest(snapshot),"council_session_conflict",409);
  return {...state,replayed:!created};
 }
 function commit(actor,sessionId,{expectedIndex,...input}={}){
  const directory=directoryFor(actor,sessionId),state=read(actor,sessionId);
  check(Number.isInteger(expectedIndex)&&expectedIndex>=0&&expectedIndex<ORDER.length,"council_stage_index_invalid");
  const stage=normalizeStage(input,ORDER[expectedIndex],state.header.snapshot.evidence);
  if(expectedIndex<state.completed){
   check(digest(state.checkpoints[expectedIndex].stage)===digest(stage),"council_checkpoint_conflict",409);
   return {...state,replayed:true};
  }
  check(!state.expired&&state.status==="PARTIAL","council_session_not_active",409);
  check(expectedIndex===state.completed&&!state.checkpoints.some(c=>c.stage.requestId===stage.requestId),"council_checkpoint_out_of_order",409);
  const completedAt=clock().toISOString();
  check(Date.parse(completedAt)>=Date.parse(state.header.createdAt)&&Date.parse(completedAt)<Date.parse(state.header.expiresAt),"council_session_not_active",409);
  const value={sessionId,index:expectedIndex,previousChecksum:state.lastChecksum,completedAt,stage,executionAuthorized:false};
  const created=publish(directory,stageName(expectedIndex),value,MAX_STAGE_BYTES);
  const next=read(actor,sessionId);
  check(digest(next.checkpoints[expectedIndex]?.stage)===digest(stage),"council_checkpoint_conflict",409);
  return {...next,replayed:!created};
 }
 function list(actor){
  const owner=actorId(actor);let names;
  try{names=fs.readdirSync(root)}catch(error){if(error.code==="ENOENT")return [];throw error}
  const sessions=[];
  for(const name of names.filter(n=>/^[a-f0-9]{64}$/.test(n))){
   const record=readRecord(path.join(root,name),"session.json",MAX_SNAPSHOT_BYTES);
   if(!record)continue;const h=record.value;
   if(h.actorRef!==owner||h.organizationId!==organizationId)continue;
   check(name===digest([organizationId,owner,h.sessionId]),"council_repository_corrupt",503);
   const s=read(actor,h.sessionId);
   sessions.push({sessionId:h.sessionId,question:h.snapshot.question,createdAt:h.createdAt,expiresAt:h.expiresAt,status:s.status,completed:s.completed,total:s.total,nextSeat:s.nextSeat});
  }
  return sessions.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.sessionId.localeCompare(b.sessionId));
 }
 return Object.freeze({start,read,commit,list});
}
module.exports={createCouncilSessionLedger,COUNCIL_ORDER:ORDER,COUNCIL_SESSION_VERSION:VERSION,COUNCIL_SESSION_TTL_MS:TTL_MS,COUNCIL_SPECIALIST_SLOTS:SPECIALIST_KINDS,COUNCIL_SYNTHESIS_SLOTS:SYNTHESIS_KINDS};
