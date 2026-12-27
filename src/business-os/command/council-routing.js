"use strict";

// Server-authoritative compatibility route for old or not-yet-ready Command clients.
// The legacy chat transport never runs a monolithic Council request.
const crypto=require("node:crypto");
const FULL=/\b(full|all|every|entire|whole)\b[\s\S]{0,40}\b(council|personalit(?:y|ies)|perspectives?)\b|\b(council|personalit(?:y|ies)|perspectives?)\b[\s\S]{0,40}\b(full|all|every|entire|whole)\b/i;
const NEXT=/^\s*(next|continue|go on|keep going|resume)\s*[.!?]*$/i;
const CURSOR=/^council-v1:([a-f0-9]{64}):([0-8])$/;
const problem=(code,status)=>Object.assign(Error(code),{code,status});
function councilRoute(body={}){
 const question=String(body.question??"").trim(),thread=String(body.conversationId??"");
 if(FULL.test(question))return {kind:"START",question,thread,mode:body.mode||"EXECUTIVE"};
 if(NEXT.test(question)&&thread.startsWith("council-v1:")){
  const match=CURSOR.exec(thread);
  if(!match)throw problem("council_cursor_invalid",400);
  return {kind:"ADVANCE",sessionId:match[1],index:Number(match[2])};
 }
 return null;
}
const cursor=(sessionId,index)=>"council-v1:"+sessionId+":"+index;
function formatCheckpoint(c){
 if(!c)return "";
 return [c.seat+" — SAVED",...c.claims.map(x=>x.findingType+": ["+x.classification+"] "+x.statement+(x.evidenceRefs.length?" ("+x.evidenceRefs.join(", ")+")":"")),...(c.materialGaps.length?["MATERIAL GAPS: "+c.materialGaps.join("; ")]:[])].join("\n");
}
async function routeCouncilChat({command,actor,route,requestId,signal}){
 if(!command)throw problem("council_session_unavailable",503);
 const started=Date.now();
 let session,answer,classification,index,failed=null;
 if(route.kind==="START"){
  // Stable for retries of the same original question and conversation. No raw prompt in the ID.
  const sessionId=crypto.createHash("sha256").update(JSON.stringify([actor.organizationId,actor.userId,route.thread||requestId,route.question,route.mode])).digest("hex");
  session=await command.start(actor,{sessionId,question:route.question,mode:route.mode},signal);
  classification="COUNCIL_SESSION_STARTED";index=session.completed;
  answer="Council session saved. "+session.completed+"/"+session.total+" perspectives completed. "+(session.status==="PARTIAL"?"Say Next to hear "+session.nextSeat+". Each perspective is independently validated and saved.":session.status==="EXPIRED"?"The evidence has expired. Start a new Council session.":"The Council is complete; restore the saved session to review.");
 }else{
  session=command.read(actor,route.sessionId);
  if(route.index===session.total||session.status==="EXPIRED"){
   if(route.index===session.total&&session.status!=="COMPLETE")throw problem("council_advance_out_of_order",409);
   index=session.completed;classification="COUNCIL_SESSION_STATUS";
   answer=session.status==="COMPLETE"?"Council complete. All eight assessments are saved.":"Council evidence expired. Start a new session.";
  }else{
   const result=await command.advance(actor,route.sessionId,{expectedIndex:route.index,requestId:crypto.randomUUID()},signal);
   session=result.session;index=result.ok?route.index+1:route.index;
   if(result.ok){
    classification="COUNCIL_PERSPECTIVE_SAVED";
    answer=formatCheckpoint(session.checkpoints[route.index])+"\n\n"+session.completed+"/"+session.total+" perspectives saved. "+(index<session.total?"Say Next for the following perspective.":"Council complete.");
   }else{
    classification="DETERMINISTIC_FALLBACK";failed={stage:result.stage,code:result.code};
    answer="Council stage "+result.seat+" did not complete ("+result.code+"). "+session.completed+"/"+session.total+" perspectives remain saved. Say Next to retry this stage; no monolithic reasoning was attempted.";
   }
  }
 }
 return {version:"command-council-chat/1",requestId,conversationId:cursor(session.sessionId,index),classification,answer,councilSession:session,toolCalls:session.evidenceSources.map(e=>e.tool),evidenceReferences:session.evidenceSources.map(e=>e.id),unknowns:["Assessment is limited to the saved evidence snapshot."],authorityRequirements:[],executionAuthorized:false,telemetry:{provider:"MODEL_GATEWAY",model:null,latencyMs:Date.now()-started,tokenUsage:null,cost:null,fallback:Boolean(failed),firstFailure:failed}};
}
module.exports={councilRoute,routeCouncilChat};
