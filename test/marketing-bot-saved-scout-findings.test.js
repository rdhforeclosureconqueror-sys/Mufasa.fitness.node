"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createSavedScoutFindings}=require("../src/business-os/organization/saved-scout-findings");
const {createOwnerScoutAuthority,MODE}=require("../src/business-os/organization/owner-scout-authority");
function fixture(t){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),"findings-"));t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 const owner={actorRef:"owner",actorOrganizationId:"org"},workId="work";
 let now=Date.parse("2027-01-01T00:00:00Z"),prepared=false;
 const clock=()=>new Date(now),readSource=()=>({prepared,receipt:{id:"intake",actorRef:"owner",organizationId:"org",executionAuthorized:false},work:{id:workId,organizationId:"org",missionType:"DISCOVER_CANDIDATE",state:"ELIGIBLE",budget:{maxCost:0}}});
 const authority=createOwnerScoutAuthority({filePath:path.join(directory,"authority.json"),organizationId:"org",readSource,clock});
 authority.approve({workId,idempotencyKey:"approval",approval:MODE},owner);prepared=true;
 const records=[];
 function add(n){records.push({receipt:{id:"tiktok:"+String(n).padStart(64,"0"),kind:"TIKTOK_PROVIDER_RESEARCH",organizationId:"org",actorRef:"owner",workId,intakeReceiptRef:"intake",provider:"TIKTOK_SOCIAL_MCP",tool:"account_user_hashtag_suggestion_get",collectedAt:clock().toISOString(),executionAuthorized:false,analystAdvanceAuthorized:false},result:{keyword:"diet",suggestions:[{name:"diet",postCount:n,viewCount:n*10}]}})}
 const open=()=>createSavedScoutFindings({directory,organizationId:"org",readSource,readEvidence:()=>({workId,records,executionAuthorized:false}),withAuthority:authority.withFindingsAuthority,clock});
 return {owner,workId,authority,open,add,advance:ms=>now+=ms};
}
test("findings append once per evidence snapshot and survive reopening",t=>{
 const f=fixture(t);f.add(1);const a=f.open().evaluate(f.workId,f.owner,"EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY");
 assert.equal(a.record.version,2);assert.equal(f.open().evaluate(f.workId,f.owner,"EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY").replayed,true);
 f.advance(1000);f.add(2);const b=f.open().evaluate(f.workId,f.owner,"EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY");
 assert.equal(b.record.version,3);assert.equal(b.record.previousRef,a.record.id);
 assert.equal(f.open().list(f.workId,f.owner).length,2);
});
test("findings deny expired or revoked authority even for replay",t=>{
 const f=fixture(t);f.add(1);f.open().evaluate(f.workId,f.owner,"EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY");
 f.advance(86400000);assert.throws(()=>f.open().evaluate(f.workId,f.owner,"EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY"),/inactive/);
 assert.equal(f.open().list(f.workId,f.owner).length,1);
});
test("findings deny revoked and foreign owner requests",t=>{
 const f=fixture(t);f.add(1);f.authority.revoke({workId:f.workId},f.owner);
 assert.throws(()=>f.open().evaluate(f.workId,f.owner,"EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY"),/inactive/);
 assert.throws(()=>f.open().list(f.workId,{...f.owner,actorRef:"foreign"}),/scope/);
 assert.equal(f.open().list(f.workId,f.owner).length,0);
});
test("empty evidence cannot create findings",t=>{
 const f=fixture(t);assert.throws(()=>f.open().evaluate(f.workId,f.owner,"EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY"),/no_evidence/);
 assert.equal(f.open().list(f.workId,f.owner).length,0);
});

test("existing preparation grant alone cannot authorize findings",t=>{
 const f=fixture(t);f.add(1);assert.throws(()=>f.open().evaluate(f.workId,f.owner),/explicit_approval/);assert.equal(f.open().list(f.workId,f.owner).length,0);
});

test("saved findings rejects mismatched approval generation under authority lock",t=>{
 const f=fixture(t);f.add(1);assert.throws(()=>f.open().evaluate(f.workId,f.owner,"EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY","stale-approval"),/authority_changed/);assert.equal(f.open().list(f.workId,f.owner).length,0);
});
