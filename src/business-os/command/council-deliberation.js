"use strict";

// Internal orchestration. Only trusted Command code supplies canonical evidence to start.
// advance performs one seat per request, never launches background work or grants authority.
const {COUNCIL_ORDER}=require("./council-session-ledger");
const problem=(code,status=400)=>Object.assign(Error(code),{code,status});
const check=(ok,code,status)=>{if(!ok)throw problem(code,status)};
const idValid=value=>typeof value==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(value);
const unique=values=>[...new Set(values)];
function validatedClaims(original,grounded,evidence){
 const byId=new Map(evidence.map(item=>[item.id,JSON.stringify(item.content)]));
 return grounded.map((raw,index)=>{
  const claim={...raw,evidenceRefs:unique(raw.evidenceRefs.filter(ref=>byId.has(ref))),evidenceQuotes:unique(raw.evidenceQuotes)};
  const quoted=claim.evidenceQuotes.length>0&&claim.evidenceQuotes.every(quote=>quote.trim()&&claim.evidenceRefs.some(ref=>byId.get(ref).includes(quote)));
  if(claim.classification==="OBSERVED_FACT"&&!quoted)claim.classification="UNKNOWN";
  if(claim.classification==="SUPPORTED_INFERENCE"&&!quoted)claim.classification="HYPOTHESIS";
  if(!quoted)claim.evidenceQuotes=[];
  if(claim.classification==="UNKNOWN"){
   if(original[index].classification!=="UNKNOWN")claim.statement="Not established by supplied evidence: "+claim.statement;
   claim.evidenceRefs=[];claim.evidenceQuotes=[];
  }
  if(claim.classification==="HYPOTHESIS"&&!/requires? testing|requiring testing/i.test(claim.statement))claim.statement="Hypothesis requiring testing: "+claim.statement;
  if(claim.classification==="SUPPORTED_INFERENCE"&&!/^Inference:/i.test(claim.statement))claim.statement="Inference: "+claim.statement;
  return claim;
 });
}
function successRefs(result){
 if(!result?.ok||!result.gateway?.ok)return [];
 return unique((result.gateway.invocations||[]).filter(i=>i.status==="SUCCEEDED"&&i.schemaValidation==="PASS"&&idValid(i.id)).map(i=>i.id));
}
function createCouncilDeliberation({ledger,brain}={}){
 check(ledger&&typeof ledger.start==="function"&&typeof ledger.read==="function"&&typeof ledger.commit==="function"&&brain&&typeof brain.reasonCouncilSeat==="function"&&typeof brain.groundCouncilSeat==="function","council_deliberation_configuration_invalid",500);
 const inFlight=new Set();
 function start(actor,snapshot){return ledger.start(actor,snapshot)}
 function read(actor,sessionId){return ledger.read(actor,sessionId)}
 async function advance(actor,sessionId,{expectedIndex,requestId,signal}={}){
  check(idValid(requestId)&&Number.isInteger(expectedIndex)&&expectedIndex>=0&&expectedIndex<COUNCIL_ORDER.length,"council_advance_invalid");
  let state=ledger.read(actor,sessionId);
  // A lost response or stale client cannot silently advance the following seat.
  if(expectedIndex<state.completed)return {ok:true,state,checkpoint:state.checkpoints[expectedIndex],replayed:true,executionAuthorized:false};
  check(expectedIndex===state.completed&&state.status==="PARTIAL","council_advance_out_of_order",409);
  check(!state.checkpoints.some(c=>c.stage.requestId===requestId),"council_request_id_conflict",409);
  const key=JSON.stringify([state.header.organizationId,state.header.actorRef,sessionId]);
  check(!inFlight.has(key),"council_stage_busy",409);
  const seat=state.nextSeat,snapshot=state.header.snapshot;
  const failed=(stage,code)=>({ok:false,stage,code,seat,state:ledger.read(actor,sessionId),executionAuthorized:false});
  if(signal?.aborted)return failed("CANCELLED","COUNCIL_REQUEST_CANCELLED");
  if(!brain.available)return failed("REASONING","MODEL_GATEWAY_UNAVAILABLE");
  inFlight.add(key);
  try{
   // Use validated, attributed conclusions, not hidden reasoning or a fresh evidence snapshot.
   const priorFindings=state.checkpoints.map(c=>({seat:c.stage.seat,checkpointRef:c.checksum,claims:c.stage.claims,materialGaps:c.stage.materialGaps}));
   const args={actor,question:snapshot.question,mode:snapshot.mode,requestId,intent:snapshot.intent,evidence:snapshot.evidence,authorityRequirements:snapshot.authorityRequirements,seat,priorFindings,signal};
   const reasoned=await brain.reasonCouncilSeat(args);
   if(signal?.aborted)return failed("CANCELLED","COUNCIL_REQUEST_CANCELLED");
   const reasonRefs=successRefs(reasoned);
   if(!reasonRefs.length)return failed("REASONING",reasoned?.gateway?.error?.code||reasoned?.failure||"COUNCIL_REASONING_RECEIPT_MISSING");
   const grounded=await brain.groundCouncilSeat({...args,claims:reasoned.content.claims,materialGaps:reasoned.content.materialGaps});
   if(signal?.aborted)return failed("CANCELLED","COUNCIL_REQUEST_CANCELLED");
   const groundRefs=successRefs(grounded);
   if(!groundRefs.length)return failed("GROUNDING",grounded?.gateway?.error?.code||grounded?.failure||"COUNCIL_GROUNDING_RECEIPT_MISSING");
   const claims=validatedClaims(reasoned.content.claims,grounded.content.claims,snapshot.evidence);
   const materialGaps=unique([...grounded.content.materialGaps,...(claims.some(c=>c.classification==="UNKNOWN")?["One or more requested conclusions are not established by the supplied evidence."]:[])]);
   if(signal?.aborted)return failed("CANCELLED","COUNCIL_REQUEST_CANCELLED");
   state=ledger.commit(actor,sessionId,{expectedIndex,requestId,seat,claims,materialGaps,validationRefs:[...reasonRefs,...groundRefs],evidenceDigest:state.header.evidenceDigest});
   return {ok:true,state,checkpoint:state.checkpoints[expectedIndex],replayed:state.replayed,executionAuthorized:false};
  }finally{inFlight.delete(key)}
 }
 return Object.freeze({start,read,advance});
}
module.exports={createCouncilDeliberation,validatedClaims};
