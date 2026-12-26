"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const {execFileSync}=require("node:child_process");
const {createCouncilSessionLedger,COUNCIL_ORDER,COUNCIL_SESSION_TTL_MS}=require("../src/business-os/command/council-session-ledger");
const actor={userId:"owner",organizationId:"org"},other={userId:"other",organizationId:"org"};
const startInput={sessionId:"session-one",question:"Evaluate the push-up campaign.",mode:"EXECUTIVE",intent:{intent:"evaluate campaign",informationNeeds:["readiness"]},evidence:[{id:"evidence-1",content:{state:"Preparation only; no publication."}}],authorityRequirements:["No publication or spending."]};
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"council-ledger-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 let now=Date.parse("2026-12-26T00:00:00Z");
 const open=()=>createCouncilSessionLedger({root,organizationId:"org",clock:()=>new Date(now)});
 return {root,open,advance:ms=>now+=ms};
}
function input(state,index,overrides={}){
 const seat=COUNCIL_ORDER[index],kinds=seat==="MAAT"?["SYNTHESIS","AGREEMENT","DISAGREEMENT","NEXT_ACTION"]:["STRENGTH","WEAKNESS","RISK","OPPORTUNITY"];
 return {expectedIndex:index,requestId:"request-"+index,seat,evidenceDigest:state.header.evidenceDigest,
  claims:kinds.map(findingType=>({seat,findingType,statement:"Review the preparation boundary.",classification:"RECOMMENDATION",evidenceRefs:[],evidenceQuotes:[]})),
  materialGaps:["Market demand is unverified."],validationRefs:["reason-"+index,"ground-"+index],...overrides};
}
test("durable Council resumes ordered checkpoints and assembles eight seats after restart",t=>{
 const f=fixture(t);let ledger=f.open(),state=ledger.start(actor,startInput);
 assert.equal(state.nextSeat,"CLARKE");assert.equal(state.completed,0);assert.equal(state.status,"PARTIAL");
 for(let index=0;index<3;index++)state=ledger.commit(actor,startInput.sessionId,input(state,index));
 const before=state;
 // Read from a fresh Node process, with no in-process session map or model memory.
 const modulePath=require.resolve("../src/business-os/command/council-session-ledger");
 const serialized=execFileSync(process.execPath,["-e","const {createCouncilSessionLedger}=require(process.argv[1]);const l=createCouncilSessionLedger({root:process.argv[2],organizationId:'org',clock:()=>new Date('2026-12-26T00:00:00Z')});process.stdout.write(JSON.stringify(l.read({userId:'owner',organizationId:'org'},'session-one')))",modulePath,f.root],{encoding:"utf8"});
 assert.deepEqual(JSON.parse(serialized),Object.fromEntries(Object.entries(before).filter(([key])=>key!=="replayed")));
 ledger=f.open();state=ledger.read(actor,startInput.sessionId);assert.equal(state.nextSeat,"GARVEY");
 for(let index=3;index<8;index++)state=ledger.commit(actor,startInput.sessionId,input(state,index));
 assert.equal(state.status,"COMPLETE");assert.equal(state.completed,8);assert.equal(state.nextSeat,null);
 assert.equal(state.checkpoints.flatMap(c=>c.stage.claims).length,32);
 assert.deepEqual(state.checkpoints.map(c=>c.stage.seat),COUNCIL_ORDER);
 assert.deepEqual(state.header.snapshot,startInputToSnapshot());
 assert.ok(state.checkpoints.every(c=>c.executionAuthorized===false&&c.stage.evidenceDigest===state.header.evidenceDigest));
 assert.equal(state.executionAuthorized,false);
});
function startInputToSnapshot(){const {sessionId,...snapshot}=startInput;return snapshot}
test("checkpoint replay is idempotent; conflicting duplicate, skipped seat and synthesis before specialists are denied",t=>{
 const f=fixture(t),l=f.open(),s=l.start(actor,startInput),first=input(s,0);
 assert.throws(()=>l.commit(actor,startInput.sessionId,input(s,7)),/out_of_order/);
 assert.throws(()=>l.commit(actor,startInput.sessionId,input(s,1)),/out_of_order/);
 const done=l.commit(actor,startInput.sessionId,first);
 assert.equal(l.commit(actor,startInput.sessionId,first).replayed,true);
 assert.equal(l.start(actor,startInput).replayed,true);
 assert.throws(()=>l.start(actor,{...startInput,question:"Different objective"}),/session_conflict/);
 assert.throws(()=>l.commit(actor,startInput.sessionId,{...first,requestId:"conflicting"}),/checkpoint_conflict/);
 assert.throws(()=>l.commit(actor,startInput.sessionId,input(done,1,{requestId:first.requestId})),/out_of_order/);
 assert.equal(l.read(actor,startInput.sessionId).completed,1);
});
test("invalid or interrupted stage never destroys earlier validated findings",t=>{
 const f=fixture(t),l=f.open();let s=l.start(actor,startInput);
 s=l.commit(actor,startInput.sessionId,input(s,0));
 const next=input(s,1);
 assert.throws(()=>l.commit(actor,startInput.sessionId,{...next,claims:next.claims.slice(1)}),/stage_incomplete/);
 assert.throws(()=>l.commit(actor,startInput.sessionId,{...next,seat:"MAAT"}),/stage_mismatch/);
 assert.throws(()=>l.commit(actor,startInput.sessionId,{...next,evidenceDigest:"changed"}),/stage_mismatch/);
 assert.throws(()=>l.commit(actor,startInput.sessionId,{...next,validationRefs:[]}),/stage_invalid/);
 assert.throws(()=>l.commit(actor,startInput.sessionId,{...next,claims:next.claims.map((c,i)=>i?c:{...c,classification:"OBSERVED_FACT",evidenceRefs:["evidence-1"],evidenceQuotes:["invented"]})}),/claim_ungrounded/);
 assert.equal(f.open().read(actor,startInput.sessionId).completed,1);
 const valid={...next,claims:next.claims.map((c,i)=>i?c:{...c,classification:"OBSERVED_FACT",evidenceRefs:["evidence-1"],evidenceQuotes:["Preparation only"]})};
 assert.equal(f.open().commit(actor,startInput.sessionId,valid).completed,2);
});
test("session scope is authenticated owner and organization; identical IDs reveal nothing across owners",t=>{
 const f=fixture(t),l=f.open(),s=l.start(actor,startInput);l.commit(actor,startInput.sessionId,input(s,0));
 assert.throws(()=>l.read(other,startInput.sessionId),e=>e.status===404);
 assert.throws(()=>l.read({...actor,organizationId:"wrong"},startInput.sessionId),e=>e.status===403);
 assert.equal(l.start(other,{...startInput,question:"Other owner's question"}).completed,0);
 assert.equal(l.read(actor,startInput.sessionId).header.snapshot.question,startInput.question);
 assert.throws(()=>l.start(actor,{...startInput,sessionId:"invalid/../id"}),/session_id_invalid/);
});
test("expired evidence cannot be advanced and original checkpoints remain readable",t=>{
 const f=fixture(t),l=f.open();let s=l.start(actor,startInput);s=l.commit(actor,startInput.sessionId,input(s,0));
 f.advance(COUNCIL_SESSION_TTL_MS);
 const expired=f.open().read(actor,startInput.sessionId);
 assert.equal(expired.status,"EXPIRED");assert.equal(expired.completed,1);
 assert.throws(()=>f.open().commit(actor,startInput.sessionId,input(s,1)),/session_not_active/);
 assert.equal(f.open().start(actor,{...startInput,sessionId:"new-session"}).completed,0);
});
test("incomplete temporary writes are ignored; corrupted or noncontiguous checkpoints fail closed",t=>{
 const f=fixture(t),l=f.open();let s=l.start(actor,startInput);s=l.commit(actor,startInput.sessionId,input(s,0));
 const directory=path.join(f.root,crypto.createHash("sha256").update(JSON.stringify(["org","owner","session-one"])).digest("hex"));
 fs.writeFileSync(path.join(directory,".pending-crash"),"{partial");
 assert.equal(f.open().read(actor,startInput.sessionId).nextSeat,"BEN_JOCHANNAN");
 fs.copyFileSync(path.join(directory,"stage-01.json"),path.join(directory,"stage-03.json"));
 assert.throws(()=>f.open().read(actor,startInput.sessionId),/repository_corrupt/);
 fs.unlinkSync(path.join(directory,"stage-03.json"));
 const data=JSON.parse(fs.readFileSync(path.join(directory,"stage-01.json"),"utf8"));data.value.stage.claims[0].statement="tampered";
 fs.writeFileSync(path.join(directory,"stage-01.json"),JSON.stringify(data));
 assert.throws(()=>f.open().read(actor,startInput.sessionId),/repository_corrupt/);
});
test("evidence snapshot must be bounded and cannot include hidden reasoning fields",t=>{
 const f=fixture(t),l=f.open();
 assert.throws(()=>l.start(actor,{...startInput,evidence:[]}),/evidence_required/);
 assert.throws(()=>l.start(actor,{...startInput,evidence:[{id:"e",content:{scratchpad:"not a checkpoint"}}]}),/evidence_invalid/);
 assert.throws(()=>l.start(actor,{...startInput,evidence:[{id:"e",content:"x".repeat(1_048_576)}]}),/snapshot_too_large/);
});

test("presentation depth uses the existing Command Intelligence mode names",t=>{
 const l=fixture(t).open();
 for(const mode of ["EXECUTIVE","PLAIN LANGUAGE","TECHNICAL","DEEP DIVE"]){
  assert.equal(l.start(actor,{...startInput,sessionId:mode.replaceAll(" ","-"),mode}).header.snapshot.mode,mode);
 }
 assert.throws(()=>l.start(actor,{...startInput,mode:"UNKNOWN"}),/snapshot_invalid/);
});
test("competing processes cannot both commit different findings for the same seat",async t=>{
 const f=fixture(t),l=f.open(),state=l.start(actor,startInput);
 const modulePath=require.resolve("../src/business-os/command/council-session-ledger");
 const {execFile}=require("node:child_process"),{promisify}=require("node:util"),run=promisify(execFile);
 const code="const {createCouncilSessionLedger}=require(process.argv[1]);const l=createCouncilSessionLedger({root:process.argv[2],organizationId:'org',clock:()=>new Date('2026-12-26T00:00:00Z')});try{l.commit({userId:'owner',organizationId:'org'},'session-one',JSON.parse(process.argv[3]));console.log('COMMITTED')}catch(e){console.log(e.code)}";
 const results=await Promise.all(["competing-1","competing-2"].map(requestId=>run(process.execPath,["-e",code,modulePath,f.root,JSON.stringify(input(state,0,{requestId}))])));
 assert.deepEqual(results.map(v=>v.stdout.trim()).sort(),["COMMITTED","council_checkpoint_conflict"]);
 assert.equal(l.read(actor,startInput.sessionId).completed,1);
 assert.equal(l.read(actor,startInput.sessionId).nextSeat,"BEN_JOCHANNAN");
});
