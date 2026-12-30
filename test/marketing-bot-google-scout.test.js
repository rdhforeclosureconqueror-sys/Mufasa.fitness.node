"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createGoogleReportClient}=require("../src/business-os/scout/google-report-client");
const {createGoogleScoutAuth}=require("../src/business-os/scout/google-auth");
const {createGoogleAssignmentResearch,CONSENT}=require("../src/business-os/organization/google-assignment-research");
const owner={actorRef:"owner-a",actorOrganizationId:"org-a"};
const input={workId:"work-a",source:"GA4",requestId:"request-1",approval:CONSENT};
const ga=()=>({dimensionHeaders:[{name:"sessionDefaultChannelGroup"}],metricHeaders:["sessions","engagedSessions","activeUsers","eventCount"].map(name=>({name})),rows:[{dimensionValues:[{value:"Organic Search"}],metricValues:[{value:"0"},{value:"0"},{value:"1"},{value:"4"}]}],rowCount:1,metadata:{timeZone:"America/Chicago",subjectToThresholding:true}});
const gsc=()=>({rows:[{keys:["pushup challenge"],clicks:0,impressions:5,ctr:0,position:3}]});
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),"google-scout-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));let calls=[],sourceOwner="owner-a",payload=ga(),http=200;
 const opts={organizationId:"org-a",propertyId:"123",siteUrl:"sc-domain:milelefit.com",tiktokSiteUrl:"sc-creator-profile:tiktok.com/user/example",auth:{status:()=>"CONFIGURED_UNVERIFIED",getAccessToken:async()=>"secret-fixture"},clock:()=>new Date("2026-12-29T12:00:00.000Z"),fetchImpl:async(url,options)=>{calls.push({url,options});return {ok:http===200,status:http,json:async()=>typeof payload==="function"?payload():payload}}};
 const client=createGoogleReportClient(opts),filePath=path.join(dir,"evidence.json"),serviceOpts={filePath,organizationId:"org-a",client,readSource:w=>w==="work-a"?{receipt:{id:"intake-a",actorRef:sourceOwner,organizationId:"org-a",executionAuthorized:false},work:{id:w,organizationId:"org-a",missionType:"DISCOVER_CANDIDATE"}}:null};
 return {dir,filePath,client,opts,service:createGoogleAssignmentResearch(serviceOpts),restart:()=>createGoogleAssignmentResearch(serviceOpts),calls,payload:v=>{payload=v},http:v=>{http=v},owner:v=>{sourceOwner=v}};
}
test("GA4 observations are normalized, saved and read after restart with zero preserved",async t=>{
 const f=fixture(t),r=await f.service.run(input,owner);
 assert.equal(r.result.rows[0].metrics.sessions,0);assert.equal(r.result.subjectToThresholding,true);assert.equal(r.receipt.executionAuthorized,false);assert.equal(r.receipt.analystAdvanceAuthorized,false);
 assert.deepEqual(r.result.window,{startDate:"2026-12-22",endDate:"2026-12-28"});
 assert.deepEqual(f.restart().list(input.workId,owner).records,[{receipt:r.receipt,result:r.result,checksum:r.checksum}]);
 assert.equal(fs.readFileSync(f.filePath,"utf8").includes("secret-fixture"),false);assert.equal(fs.statSync(f.filePath).mode&0o777,0o600);
 const request=f.calls[0];assert.equal(request.url,"https://analyticsdata.googleapis.com/v1beta/properties/123:runReport");assert.equal(request.options.redirect,"error");assert.ok(request.options.signal);assert.equal(JSON.parse(request.options.body).limit,"100");
});
test("Search Console website and TikTok resources remain separate with honest coverage",async t=>{
 const f=fixture(t);f.payload(gsc());
 for(const source of ["GOOGLE_SEARCH_CONSOLE","GOOGLE_SEARCH_CONSOLE_TIKTOK"]){const r=await f.client.collect(source);assert.equal(r.source,source);assert.equal(r.coverage,"TOP_ROWS_ONLY");assert.equal(r.providerTimeZone,"America/Los_Angeles");assert.equal(r.rows[0].metrics.clicks,0);assert.equal(JSON.parse(f.calls.at(-1).options.body).rowLimit,100)}
 assert.ok(f.calls[1].url.includes(encodeURIComponent("sc-creator-profile:tiktok.com/user/example")));
 f.payload({});const r=await f.client.collect("GOOGLE_SEARCH_CONSOLE");assert.deepEqual(r.rows,[]);assert.equal(r.reportedRowCount,null);
 f.payload({rows:[{keys:["missing"],clicks:0}]});assert.equal((await f.client.collect("GOOGLE_SEARCH_CONSOLE")).rows[0].metrics.impressions,null);
});
test("same request replay performs no network and cannot change the source",async t=>{
 const f=fixture(t);await f.service.run(input,owner);assert.equal((await f.restart().run(input,owner)).replayed,true);assert.equal(f.calls.length,1);
 await assert.rejects(f.service.run({...input,source:"GOOGLE_SEARCH_CONSOLE"},owner),/conflict/);
});
test("owner, organization, assignment, consent and payload boundaries precede acquisition",async t=>{
 const f=fixture(t);
 for(const identity of [{},{...owner,actorRef:"other"},{...owner,actorOrganizationId:"other"}])await assert.rejects(f.service.run(input,identity),/scope_denied/);
 for(const body of [{...input,workId:"other"},{...input,approval:""},{...input,source:"PAID_SEARCH"},{...input,rows:[]}])await assert.rejects(f.service.run(body,owner));
 assert.equal(f.calls.length,0);assert.equal(fs.existsSync(f.filePath),false);
 f.payload(()=>{f.owner("other");return ga()});await assert.rejects(f.service.run(input,owner),/scope_denied/);assert.equal(fs.existsSync(f.filePath),false);
});
test("malformed and failed provider responses are rejected without saving or leaking",async t=>{
 const f=fixture(t);
 for(const status of [401,403,429,500]){f.http(status);await assert.rejects(f.service.run(input,owner),e=>/^google_/.test(e.code)&&!e.message.includes("secret"));assert.equal(fs.existsSync(f.filePath),false)}
 f.http(200);
 for(const p of [{}, {...ga(),metricHeaders:[]},{...ga(),rows:[{dimensionValues:[{value:"x"}],metricValues:[{value:"NaN"}]}]}]){f.payload(p);await assert.rejects(f.service.run(input,owner),/response_invalid/);assert.equal(fs.existsSync(f.filePath),false)}
});
test("missing and invalid configured properties never call Google",async t=>{
 const f=fixture(t),client=createGoogleReportClient({...f.opts,propertyId:"123/other",siteUrl:"https://evil@google.com",tiktokSiteUrl:"https://tiktok.com/@milelefit"});
 assert.ok(client.status().sources.every(s=>s.status==="PROPERTY_REQUIRED"));for(const source of ["GA4","GOOGLE_SEARCH_CONSOLE","GOOGLE_SEARCH_CONSOLE_TIKTOK"])await assert.rejects(client.collect(source),/property_required/);assert.equal(f.calls.length,0);
});
test("store corruption and concurrent writer fail closed",async t=>{
 const f=fixture(t);fs.writeFileSync(f.filePath+".lock","");await assert.rejects(f.service.run(input,owner),/busy/);assert.equal(f.calls.length,0);fs.unlinkSync(f.filePath+".lock");
 await f.service.run(input,owner);const data=JSON.parse(fs.readFileSync(f.filePath));data.records[0].result.rows[0].metrics.sessions=999;fs.writeFileSync(f.filePath,JSON.stringify(data));assert.throws(()=>f.restart().list("work-a",owner),/corrupt/);
});
test("service account configuration passes only pinned credentials and read-only scopes to Google library",async t=>{
 const f=fixture(t),credentialsFile=path.join(f.dir,"key.json");let received,refreshes=0;
 fs.writeFileSync(credentialsFile,JSON.stringify({type:"service_account",client_email:"scout@project.iam.gserviceaccount.com",private_key:"-----BEGIN PRIVATE KEY-----\nfixture",token_uri:"https://untrusted.invalid"}));
 const auth=createGoogleScoutAuth({credentialsFile,createClient:o=>{received=o;return {getAccessToken:async()=>({token:"token-"+(++refreshes)})}}});
 assert.equal(auth.status(),"CONFIGURED_UNVERIFIED");assert.deepEqual(received.scopes,["https://www.googleapis.com/auth/webmasters.readonly","https://www.googleapis.com/auth/analytics.readonly"]);assert.equal(received.token_uri,undefined);
 assert.equal(await auth.getAccessToken(),"token-1");assert.equal(await auth.getAccessToken(),"token-2");assert.equal(JSON.stringify(auth.status()).includes("fixture"),false);
});
test("missing credentials, wrong credential types and authentication errors expose safe states",async t=>{
 const f=fixture(t),credentialsFile=path.join(f.dir,"key.json");
 assert.equal(createGoogleScoutAuth({credentialsFile}).status(),"CREDENTIALS_REQUIRED");
 fs.writeFileSync(credentialsFile,JSON.stringify({type:"authorized_user",refresh_token:"secret"}));assert.equal(createGoogleScoutAuth({credentialsFile}).status(),"CREDENTIALS_REQUIRED");
 fs.writeFileSync(credentialsFile,JSON.stringify({type:"service_account",client_email:"scout@project.iam.gserviceaccount.com",private_key:"-----BEGIN PRIVATE KEY-----\nfixture"}));
 const auth=createGoogleScoutAuth({credentialsFile,createClient:()=>({getAccessToken:async()=>{throw Error("secret")}})});await assert.rejects(auth.getAccessToken(),e=>e.message==="google_authentication_failed");
});
test("oversized real response, impossible CTR and inconsistent row counts are rejected",async t=>{
 const f=fixture(t),oversized=createGoogleReportClient({...f.opts,fetchImpl:async()=>new Response('x'.repeat(1024*1024+1),{status:200})});
 await assert.rejects(oversized.collect("GA4"),/google_provider_unavailable/);
 f.payload({...ga(),rowCount:0});await assert.rejects(f.client.collect("GA4"),/response_invalid/);
 f.payload({...ga(),rowCount:200});assert.equal((await f.client.collect("GA4")).coverage,"PARTIAL");
 f.payload({rows:[{keys:["x"],ctr:2}]});await assert.rejects(f.client.collect("GOOGLE_SEARCH_CONSOLE"),/response_invalid/);
});
