"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createProductionCommandBrain}=require("../src/business-os/command/brain");
const {createCouncilSessionLedger,COUNCIL_ORDER}=require("../src/business-os/command/council-session-ledger");
const {createCouncilDeliberation}=require("../src/business-os/command/council-deliberation");
const actor={userId:"owner",organizationId:"org"};
const snapshot={sessionId:"session",question:"Evaluate the marketing assignment.",mode:"EXECUTIVE",intent:{intent:"campaign assessment",informationNeeds:["readiness"]},evidence:[{id:"e1",content:{scope:"Preparation only",state:"No publication authorized"}}],authorityRequirements:["Internal preparation only."]};
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"council-deliberation-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const calls=[],phases=[];let inject=()=>null;
 function open(){
  const ledger=createCouncilSessionLedger({root,organizationId:"org"});
  const brain=createProductionCommandBrain({env:{OPENAI_API_KEY:"isolated-test",COMMAND_INTELLIGENCE_MODEL:"fixture",AI_BUSINESS_OS_ORGANIZATION_ID:"org"},onPhase:p=>phases.push(p),fetchImpl:async(_url,options)=>{
   const body=JSON.parse(options.body),e=JSON.parse(body.input);
   calls.push({envelope:e,outputTokens:body.max_output_tokens,schema:body.text.format.schema});
   const override=await inject(e,options);
   let value=override;
   if(!value){
    if(e.operation==="COUNCIL_STAGE_GROUNDING")value={decisions:e.proposedClaims.map(c=>({index:c.index,classification:c.classification})),materialGaps:[]};
    else value={seat:e.seat,findings:Object.fromEntries(e.requiredSlots.map(slot=>[slot,{statement:slot==="DISAGREEMENT"?"No disagreement established by these fixtures.":"Assess "+e.seat+" "+slot+" in the preparation scope.",classification:"RECOMMENDATION",evidenceRefs:[],evidenceQuotes:[]}])),materialGaps:["No live market evidence in fixture."]};
   }
   return new Response(JSON.stringify({status:"completed",output_text:JSON.stringify(value)}),{status:200,headers:{"content-type":"application/json"}});
  }});
  return createCouncilDeliberation({ledger,brain});
 }
 return {open,calls,phases,setInject:fn=>{inject=fn}};
}
const advance=(service,index,requestId="request-"+index,signal)=>service.advance(actor,"session",{expectedIndex:index,requestId,signal});
test("eight bounded specialist stages use the same objective and evidence; Ma'at receives all seven checkpoints",async t=>{
 const f=fixture(t);let s=f.open(),state=s.start(actor,snapshot);
 assert.equal(state.completed,0);assert.equal(f.calls.length,0);
 for(let i=0;i<8;i++){
  if(i===3)s=f.open();
  const result=await advance(s,i);assert.equal(result.ok,true,JSON.stringify(result.code));assert.equal(result.state.completed,i+1);assert.equal(result.checkpoint.stage.seat,COUNCIL_ORDER[i]);assert.equal(result.checkpoint.stage.validationRefs.length,2);
  state=result.state;
  const reason=f.calls[i*2],ground=f.calls[i*2+1];
  assert.equal(reason.envelope.seat,COUNCIL_ORDER[i]);assert.equal(reason.envelope.ownerQuestion,snapshot.question);
  assert.deepEqual(reason.envelope.evidence,snapshot.evidence);
  assert.deepEqual(ground.envelope.evidence,snapshot.evidence);
  assert.equal(reason.envelope.priorFindings.length,i);
  assert.deepEqual(reason.envelope.priorFindings,ground.envelope.priorFindings);
  assert.equal(reason.outputTokens,i===7?2000:1600);assert.equal(ground.outputTokens,1000);
  assert.equal(reason.envelope.readOnly,true);assert.equal(ground.envelope.readOnly,true);
 }
 assert.equal(state.status,"COMPLETE");assert.equal(state.checkpoints.flatMap(c=>c.stage.claims).length,32);
 assert.deepEqual(f.calls[14].envelope.priorFindings.map(x=>x.seat),COUNCIL_ORDER.slice(0,7));
 assert.deepEqual(state.checkpoints[7].stage.claims.map(c=>c.findingType),["SYNTHESIS","AGREEMENT","DISAGREEMENT","NEXT_ACTION"]);
 assert.equal(f.phases.length,16);assert.ok(f.phases.every(p=>p.outcome==="PASS"&&p.seat&&p.attempts.length===1));
 assert.equal(state.executionAuthorized,false);
});
test("missing slot or wrong specialist fails schema; retry resumes exactly the incomplete stage",async t=>{
 const f=fixture(t),s=f.open();s.start(actor,snapshot);
 assert.equal((await advance(s,0)).ok,true);
 f.setInject(e=>e.operation==="COUNCIL_SPECIALIST_RESPONSE"?{seat:e.seat,findings:{},materialGaps:[]}:null);
 const missing=await advance(s,1);assert.equal(missing.ok,false);assert.equal(missing.code,"SCHEMA_INVALID");assert.equal(missing.state.completed,1);assert.equal(missing.state.nextSeat,"BEN_JOCHANNAN");
 f.setInject(e=>e.operation==="COUNCIL_SPECIALIST_RESPONSE"?{seat:"GARVEY",findings:{},materialGaps:[]}:null);
 const wrong=await advance(s,1);assert.equal(wrong.ok,false);assert.equal(wrong.state.completed,1);
 f.setInject(()=>null);
 const resumed=await advance(f.open(),1);assert.equal(resumed.ok,true);assert.equal(resumed.state.completed,2);
 const count=f.calls.length;
 const replay=await advance(f.open(),1,"new-request-after-lost-response");assert.equal(replay.replayed,true);assert.equal(replay.state.completed,2);assert.equal(f.calls.length,count);
});
test("grounding upgrade or timeout never commits a stage; retry preserves original evidence",async t=>{
 const f=fixture(t),s=f.open();s.start(actor,snapshot);
 f.setInject(e=>e.operation==="COUNCIL_STAGE_GROUNDING"?{decisions:e.proposedClaims.map(c=>({index:c.index,classification:"OBSERVED_FACT"})),materialGaps:[]}:null);
 const invalid=await advance(s,0);assert.equal(invalid.ok,false);assert.equal(invalid.stage,"GROUNDING");assert.equal(invalid.state.completed,0);
 f.setInject(e=>{if(e.operation==="COUNCIL_STAGE_GROUNDING")throw Object.assign(Error("fixture timeout"),{code:"TIMEOUT",retryable:true});return null});
 const timeout=await advance(s,0);assert.equal(timeout.ok,false);assert.equal(timeout.code,"TIMEOUT");assert.equal(timeout.state.completed,0);
 f.setInject(()=>null);assert.equal((await advance(s,0)).state.completed,1);
});
test("cancel during reasoning or grounding keeps checkpoint and avoids later provider work",async t=>{
 const f=fixture(t),s=f.open();s.start(actor,snapshot);
 const controller=new AbortController();f.setInject(e=>{if(e.operation==="COUNCIL_SPECIALIST_RESPONSE")controller.abort();return null});
 const stopped=await advance(s,0,"cancelled",controller.signal);assert.equal(stopped.ok,false);assert.equal(stopped.stage,"CANCELLED");assert.equal(stopped.state.completed,0);assert.equal(f.calls.length,1);
 const second=new AbortController();f.setInject(e=>{if(e.operation==="COUNCIL_STAGE_GROUNDING")second.abort();return null});
 const stopped2=await advance(s,0,"cancelled-ground",second.signal);assert.equal(stopped2.stage,"CANCELLED");assert.equal(stopped2.state.completed,0);
 f.setInject(()=>null);assert.equal((await advance(s,0)).ok,true);
});
test("same-session overlapping advances and out-of-order requests do not dispatch another provider call",async t=>{
 const f=fixture(t),s=f.open();s.start(actor,snapshot);
 let entered,release;const ready=new Promise(r=>entered=r),hold=new Promise(r=>release=r);
 f.setInject(async e=>{if(e.operation==="COUNCIL_SPECIALIST_RESPONSE"){entered();await hold}return null});
 const active=advance(s,0);await ready;
 try{
  await assert.rejects(advance(s,0,"duplicate"),/council_stage_busy/);
  await assert.rejects(advance(s,1),/council_advance_out_of_order/);
  await assert.rejects(s.advance({...actor,userId:"other"},"session",{expectedIndex:0,requestId:"wrong-owner"}),/council_session_not_found/);
  assert.equal(f.calls.length,1);
 }finally{release()}
 assert.equal((await active).ok,true);
});
test("exact-quote verification downgrades unsupported facts even if grounding accepts them",async t=>{
 const f=fixture(t),s=f.open();s.start(actor,snapshot);
 f.setInject(e=>e.operation==="COUNCIL_SPECIALIST_RESPONSE"?{seat:e.seat,findings:Object.fromEntries(e.requiredSlots.map(slot=>[slot,{statement:"Leadership is stagnant.",classification:"OBSERVED_FACT",evidenceRefs:["e1"],evidenceQuotes:["invented feedback"]}])),materialGaps:[]}:null);
 const result=await advance(s,0);assert.equal(result.ok,true);assert.ok(result.checkpoint.stage.claims.every(c=>c.classification==="UNKNOWN"&&c.statement.startsWith("Not established")&&c.evidenceRefs.length===0));
 assert.ok(result.checkpoint.stage.materialGaps.length>0);
});
