"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const {createProductPortfolioEvidenceReader,MATRIX,DOCUMENTS,MAX_PORTFOLIO_BYTES}=require("../src/business-os/command/product-portfolio-evidence");
const {createCommandCenterService}=require("../src/business-os/command/service");
const {createControlledLiveService}=require("../src/business-os/real-world/controlled-live");
const {createCouncilCommand}=require("../src/business-os/command/council-command");
const {createCouncilSessionLedger}=require("../src/business-os/command/council-session-ledger");
const {createCouncilDeliberation}=require("../src/business-os/command/council-deliberation");
const root=path.resolve(__dirname,"..");
const actor={userId:"owner",organizationId:"org"};
const write=(dir,relative,text)=>{const file=path.join(dir,relative);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text)};
function temporary(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),"portfolio-evidence-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir}
const makeMatrix=(status="Hold")=>JSON.stringify({features:[{featureId:"fixture",name:"Fixture",domain:"fitness",launchStatus:status,backendStatus:"implemented",blockers:["Pending review"],privateToken:"must not be returned"}]});
const intent={intent:"evaluate product evidence",informationNeeds:["product readiness"],toolNames:["get_product_portfolio"],contextReferences:[],actionRequested:false,limitations:[]};
function fakeBrain(){return {available:true,async understand({toolCatalog}){assert.ok(toolCatalog.includes("get_product_portfolio"));return {ok:true,intent,contextPackage:{items:[]}}},async reason({evidence}){const item=evidence.find(x=>x.tool==="get_product_portfolio");assert.equal(item.evidenceKind,"REPOSITORY_PRODUCT_AND_DEVELOPMENT");return {ok:true,content:{answer:"Scoped historical product evidence.",facts:[],inferences:[],unknowns:[],recommendations:[],authorityRequirements:[],assumptions:[],limitations:[],materialGaps:[],claims:[{statement:"Review historical evidence and current readiness separately.",classification:"RECOMMENDATION",evidenceRefs:[],evidenceQuotes:[],seat:null,findingType:"GENERAL"}]},gateway:{result:{metacognitiveState:"SUFFICIENT_EVIDENCE"},invocations:[]}}},async reasonCouncilSeat(){throw Error("Unexpected specialist call during snapshot test")},async groundCouncilSeat(){throw Error("Unexpected grounding call during snapshot test")},remember(){return {ok:true}}}}
test("actual repository portfolio retains scoped push-up, fitness, rugby and readiness records",()=>{
 const p=createProductPortfolioEvidenceReader()();
 assert.equal(p.status,"READ");assert.equal(p.sources.length,6);
 assert.equal(p.sources[0].featureCount,12);assert.equal(p.sources[0].statusCounts.Hold,9);assert.equal(p.sources[0].statusCounts["Excluded from Version 1"],3);
 const push=p.sources.find(s=>s.domain==="PUSH_UP_CHALLENGE");
 assert.equal(push.excerpts[0].truncated,false);
 assert.match(push.excerpts[0].content,/final seven physical checks/);
 assert.match(push.excerpts[0].content,/live billing and all ranking\/consent\/rejoin variants are not individually certified/);
 assert.match(push.excerpts[1].content,/currently paid competitors/);
 assert.match(p.sources.find(s=>s.source.endsWith("FITNESS_F1_ACCEPTANCE.md")).excerpts[0].content,/does not impersonate an authenticated Admin/);
 assert.match(p.sources.find(s=>s.domain==="RUGBY_IQ").excerpts[0].content,/not a claim of independent certification/);
 for(const s of p.sources){assert.match(s.sha256,/^[a-f0-9]{64}$/);assert.equal(s.sha256,crypto.createHash("sha256").update(fs.readFileSync(path.join(root,s.source))).digest("hex"))}
 assert.ok(Buffer.byteLength(JSON.stringify(p))<=MAX_PORTFOLIO_BYTES);
 assert.match(p.limitations.join(" "),/No customer activity, market demand/);
});
test("missing, invalid and oversize sources remain explicit without fabricated features",t=>{
 const dir=temporary(t),read=createProductPortfolioEvidenceReader({root:dir});
 assert.equal(read().status,"PARTIAL");assert.ok(read().sources.every(s=>s.status==="MISSING"));
 write(dir,MATRIX,"not JSON");assert.equal(read().sources[0].reason,"MATRIX_SCHEMA_INVALID_OR_LIMIT_EXCEEDED");
 write(dir,MATRIX,makeMatrix("invented status"));assert.equal(read().sources[0].status,"UNAVAILABLE");
 write(dir,MATRIX,"x".repeat(128*1024+1));assert.equal(read().sources[0].reason,"SOURCE_SIZE_OR_TYPE_LIMIT");
 assert.equal(read().sources[0].features,undefined);
});
test("reader rejects symlink source and ignores query paths or unknown matrix fields",t=>{
 const dir=temporary(t),other=temporary(t),outside=path.join(other,"private.txt");
 fs.writeFileSync(outside,"private fixture");fs.mkdirSync(path.dirname(path.join(dir,MATRIX)),{recursive:true});fs.symlinkSync(outside,path.join(dir,MATRIX));
 const read=createProductPortfolioEvidenceReader({root:dir});
 assert.equal(read({path:outside}).sources[0].reason,"SOURCE_PATH_NOT_CANONICAL");
 fs.unlinkSync(path.join(dir,MATRIX));write(dir,MATRIX,makeMatrix());
 const p=read({path:outside});assert.equal(p.sources[0].featureCount,1);assert.doesNotMatch(JSON.stringify(p),/private fixture|must not be returned/);
});
test("document excerpt limits and missing headings are explicit; token-like values redacted",t=>{
 const dir=temporary(t),spec=DOCUMENTS[0];
 write(dir,MATRIX,makeMatrix());
 write(dir,spec.source,spec.sections[0]+"\nA sk_live_testsecret "+ "x".repeat(10000));
 const record=createProductPortfolioEvidenceReader({root:dir})().sources[1];
 assert.equal(record.status,"PARTIAL");assert.equal(record.truncated,true);assert.equal(record.excerpts[0].truncated,true);assert.equal(record.excerpts[1].status,"MISSING_SECTION");assert.doesNotMatch(JSON.stringify(record),/sk_live_testsecret/);assert.match(record.excerpts[0].content,/REDACTED/);
});
test("ordinary command uses the governed portfolio tool without altering controlled live authority",async()=>{
 const live=createControlledLiveService(),before=live.snapshot(),service=createCommandCenterService({controlledLiveService:live,brain:fakeBrain()});
 const response=await service.converse({actor,question:"Evaluate the Push-Up Challenge product",conversationId:"portfolio"});
 assert.equal(response.classification,"GROUNDED_BRAIN_RESPONSE");assert.deepEqual(response.toolCalls,["get_product_portfolio"]);assert.equal(response.evidence[0].content.sources.length,6);assert.deepEqual(live.snapshot(),before);
});
test("new Council captures product evidence once, existing and restored snapshots remain immutable",async t=>{
 const dir=temporary(t),ledgerRoot=temporary(t);
 write(dir,MATRIX,makeMatrix());const live=createControlledLiveService(),brain=fakeBrain();
 const service=createCommandCenterService({controlledLiveService:live,portfolioReader:createProductPortfolioEvidenceReader({root:dir}),brain});
 const ledger=createCouncilSessionLedger({root:ledgerRoot,organizationId:"org"});
 const deliberation=createCouncilDeliberation({ledger,brain});
 const cmd=createCouncilCommand({ledger,deliberation,brain,readers:service.tools});
 const old=deliberation.start(actor,{sessionId:"old",question:"Historical objective",mode:"EXECUTIVE",intent,evidence:[{id:"old-ref",tool:"get_missions",scope:"Old snapshot",retrievedAt:"2026-12-27T00:00:00Z",content:[]}],authorityRequirements:[]});
 const newSession=await cmd.start(actor,{sessionId:"new",question:"Review product",mode:"EXECUTIVE"});
 assert.equal(newSession.evidenceSources.length,10);assert.equal(newSession.evidenceSources[9].tool,"get_product_portfolio");assert.equal(newSession.executionAuthorized,false);
 const recorded=deliberation.read(actor,"new").header.snapshot.evidence[9];assert.equal(recorded.content.sources[0].features[0].launchStatus,"Hold");
 write(dir,MATRIX,makeMatrix("Ready"));
 const replay=await cmd.start(actor,{sessionId:"new",question:"Review product",mode:"EXECUTIVE"});
 assert.equal(replay.evidenceDigest,newSession.evidenceDigest);assert.deepEqual(deliberation.read(actor,"new").header.snapshot.evidence[9],recorded);
 assert.equal(cmd.read(actor,"old").evidenceDigest,old.header.evidenceDigest);assert.equal(cmd.read(actor,"old").evidenceSources.length,1);
 const restartedLedger=createCouncilSessionLedger({root:ledgerRoot,organizationId:"org"});
 const restarted=createCouncilCommand({ledger:restartedLedger,deliberation:createCouncilDeliberation({ledger:restartedLedger,brain}),brain,readers:service.tools});
 assert.equal(restarted.read(actor,"old").evidenceDigest,old.header.evidenceDigest);
 assert.equal(restarted.read(actor,"new").evidenceDigest,newSession.evidenceDigest);
 assert.deepEqual(restartedLedger.read(actor,"new").header.snapshot.evidence[9],recorded);
 const later=await cmd.start(actor,{sessionId:"later",question:"Review product again",mode:"EXECUTIVE"});assert.notEqual(later.evidenceDigest,newSession.evidenceDigest);
 assert.equal(deliberation.read(actor,"later").header.snapshot.evidence[9].content.sources[0].features[0].launchStatus,"Ready");
 assert.equal(live.snapshot().authorizationState,"NOT_AUTHORIZED");
});
