"use strict";
// Transport-facing orchestration: browser supplies only the question, session ID and stage index.
// Evidence is collected once from allowlisted canonical readers, never from the request body.
const crypto=require("node:crypto");
const problem=(code,status=400)=>Object.assign(Error(code),{code,status});
const check=(ok,code,status)=>{if(!ok)throw problem(code,status)};
const idValid=value=>typeof value==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(value);
const exact=(value,keys)=>value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const SECRET=/(sk_(?:live|test)_[a-z0-9_-]+|bearer\s+[a-z0-9._-]+|api[_-]?key\s*[:=]\s*\S+|sk-[a-z0-9_-]{12,})/ig;
const sanitize=value=>typeof value==="string"?value.replace(SECRET,"[REDACTED]"):Array.isArray(value)?value.map(sanitize):value&&typeof value==="object"?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,sanitize(item)])):value;
const TOOLS=Object.freeze(["get_architecture_evidence","get_organism_status","get_missions","get_role_status","get_brain_certification","get_controlled_live_status","get_economics","get_recent_activity","get_human_actions","get_product_portfolio"]);
const SCOPES=Object.freeze({
 get_architecture_evidence:"Repository architecture documents describe intended capabilities, not deployed acceptance.",
 get_organism_status:"AI Business OS runtime projection; not enterprise health or customer activity.",
 get_missions:"Only missions visible through the configured organization reader.",
 get_role_status:"Only roles visible through the configured organization reader.",
 get_brain_certification:"Academy certification status, not a direct live inference test.",
 get_controlled_live_status:"Controlled-live Test A only, not internal preparation or all business operations.",
 get_economics:"Controlled-live economics only, not total revenue or financial statements.",
 get_recent_activity:"Observed organization and controlled-live audit activity only.",
 get_human_actions:"Scoped recorded organizational and controlled-live human actions, not blanket authorization for all work.",
 get_product_portfolio:"Bounded repository product and development records, including historical acceptance and launch matrix statuses; not current deployment, market demand, or blanket release approval."
});
function publicState(s){
 return {sessionId:s.header.sessionId,question:s.header.snapshot.question,mode:s.header.snapshot.mode,createdAt:s.header.createdAt,expiresAt:s.header.expiresAt,status:s.status,completed:s.completed,total:s.total,nextSeat:s.nextSeat,evidenceDigest:s.header.evidenceDigest,evidenceSources:s.header.snapshot.evidence.map(e=>({id:e.id,tool:e.tool,scope:e.scope,retrievedAt:e.retrievedAt})),checkpoints:s.checkpoints.map(c=>({index:c.index,completedAt:c.completedAt,checksum:c.checksum,seat:c.stage.seat,claims:c.stage.claims,materialGaps:c.stage.materialGaps})),executionAuthorized:false};
}
function createCouncilCommand({ledger,deliberation,brain,readers,clock=()=>new Date(),id=()=>crypto.randomUUID()}={}){
 check(ledger&&deliberation&&brain&&readers&&TOOLS.every(name=>typeof readers[name]==="function"),"council_command_configuration_invalid",500);
 const starts=new Set();
 function list(actor){return {sessions:ledger.list(actor),executionAuthorized:false}}
 function read(actor,sessionId){return publicState(deliberation.read(actor,sessionId))}
 async function start(actor,body,signal){
  check(exact(body,["sessionId","question","mode"])&&idValid(body.sessionId)&&typeof body.question==="string"&&body.question.trim()&&body.question.length<=2000&&["EXECUTIVE","PLAIN LANGUAGE","TECHNICAL","DEEP DIVE"].includes(body.mode),"council_start_invalid");
  const {sessionId,mode}=body,question=body.question.trim().replace(SECRET,"[REDACTED]");
  try{const existing=read(actor,sessionId);check(existing.question===question&&existing.mode===mode,"council_session_conflict",409);return existing}catch(error){if(error.code!=="council_session_not_found")throw error}
  check(brain.available,"council_brain_unavailable",503);
  const key=JSON.stringify([actor.organizationId,actor.userId,sessionId]);check(!starts.has(key),"council_start_busy",409);starts.add(key);
  try{
   check(!signal?.aborted,"council_request_cancelled",409);
   const requestId=id(),retrievedAt=clock().toISOString();
   // Intent understanding uses the same governed read-only Brain and does not dispatch tools itself.
   const understood=await brain.understand({actor,question,mode,screenContext:null,conversationId:sessionId,requestId,toolCatalog:[...TOOLS],signal,fullCouncil:true});
   check(!signal?.aborted,"council_request_cancelled",409);
   check(understood.ok,"council_intent_failed",503);
   check(Array.isArray(understood.intent.toolNames)&&understood.intent.toolNames.every(n=>TOOLS.includes(n)),"council_tool_selection_invalid",422);
   const evidence=TOOLS.map((tool,index)=>{
    const content=sanitize(readers[tool]({query:question}));
    check(Buffer.byteLength(JSON.stringify(content))<=100_000,"council_evidence_source_too_large",413);
    return {id:"council-evidence:"+tool+":"+index,tool,scope:SCOPES[tool],retrievedAt,content};
   });
   const authorityRequirements=["Read-only internal deliberation. No execution, publication, spending, outreach, grants or human approval is created.","The evidence snapshot is not a complete enterprise audit. No activity observed in a scoped source does not prove stagnation."];
   check(!signal?.aborted,"council_request_cancelled",409);
   return publicState(deliberation.start(actor,{sessionId,question,mode,intent:sanitize(understood.intent),evidence,authorityRequirements}));
  }finally{starts.delete(key)}
 }
 async function advance(actor,sessionId,body,signal){
  check(exact(body,["expectedIndex","requestId"]),"council_advance_invalid");
  const result=await deliberation.advance(actor,sessionId,{...body,signal});
  return {ok:result.ok,stage:result.stage||null,code:result.code||null,seat:result.seat||result.checkpoint?.stage.seat||null,replayed:result.replayed===true,session:publicState(result.state),executionAuthorized:false};
 }
 return Object.freeze({start,read,list,advance});
}
module.exports={createCouncilCommand};
