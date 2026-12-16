const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {createPushupCompetitionAttemptStore}=require("../src/services/pushupCompetitionAttemptStore");
function setup(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),"pushup-attempts-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const filePath=path.join(dir,"attempts.json");return {filePath,store:createPushupCompetitionAttemptStore({filePath})};}
const base={userId:"private-user",submissionId:"submission-00000001",claimedCount:42,providerId:"private-provider"};
test("accepted attempts persist and expose only safe metadata",t=>{
 const {filePath,store}=setup(t);assert.deepEqual(store.listInternal(),[]);
 const row=store.recordAccepted(base);assert.equal(row.status,"unverified");assert.equal(row.displayedCount,42);assert.equal(row.officialCount,null);
 const reopened=createPushupCompetitionAttemptStore({filePath});assert.deepEqual(reopened.listInternal(),[row]);
 for(const key of ["userId","submissionId","providerId","publicConsent","video","email"])assert.equal(Object.hasOwn(row,key),false);
 assert.equal(reopened.find(base.userId,base.submissionId).publicConsent,false);
});
test("duplicate retries preserve one record and conflicting counts reject",t=>{
 const {store}=setup(t);const row=store.recordAccepted(base);assert.deepEqual(store.recordAccepted(base),row);
 assert.throws(()=>store.recordAccepted({...base,claimedCount:43}),/ATTEMPT_CONFLICT/);assert.equal(store.listInternal().length,1);
});
test("chronological feed is not ranked by count and respects limit",t=>{
 const {store}=setup(t);store.recordAccepted(base);const later=store.recordAccepted({...base,submissionId:"submission-00000002",claimedCount:1});
 assert.equal(store.listInternal()[0].id,later.id);assert.deepEqual(store.listInternal({limit:1}),[later]);
});
test("invalid attempts and corrupt storage fail closed",t=>{
 const {store,filePath}=setup(t);for(const patch of [{claimedCount:-1},{claimedCount:1.5},{claimedCount:10001},{providerId:""},{submissionId:"bad"}])assert.throws(()=>store.recordAccepted({...base,...patch}),/INVALID_ATTEMPT/);
 fs.writeFileSync(filePath,"invalid");assert.throws(()=>store.recordAccepted(base));assert.equal(fs.readFileSync(filePath,"utf8"),"invalid");
});

test("manual verification persists audit, preserves claim and updates feed",t=>{
 const {store,filePath}=setup(t);const row=store.recordAccepted(base);
 assert.equal(store.listForReview()[0].submissionId,base.submissionId);
 assert.throws(()=>store.verify({id:row.id,officialCount:50,administratorId:base.userId}),/SELF_REVIEW/);
 const verified=store.verify({id:row.id,officialCount:39,administratorId:"admin-1"});
 assert.equal(verified.status,"verified");assert.equal(verified.claimedCount,42);assert.equal(verified.displayedCount,39);
 const reopened=createPushupCompetitionAttemptStore({filePath});assert.deepEqual(reopened.listInternal(),[verified]);assert.deepEqual(reopened.listForReview(),[]);
 const audit=reopened.find(base.userId,base.submissionId);assert.equal(audit.verifiedBy,"admin-1");assert.ok(Date.parse(audit.verifiedAt));assert.equal(Object.hasOwn(verified,"verifiedBy"),false);
 assert.deepEqual(reopened.verify({id:row.id,officialCount:39,administratorId:"admin-2"}),verified);assert.equal(reopened.find(base.userId,base.submissionId).verifiedBy,"admin-1");
 assert.throws(()=>reopened.verify({id:row.id,officialCount:40,administratorId:"admin-2"}),/ALREADY_VERIFIED/);
});
test("invalid verification fails closed and zero is a valid official count",t=>{
 const {store}=setup(t);const row=store.recordAccepted(base);const args={id:row.id,officialCount:0,administratorId:"admin"};
 for(const patch of [{officialCount:-1},{officialCount:1.5},{officialCount:10001},{officialCount:"1"},{administratorId:""}])assert.throws(()=>store.verify({...args,...patch}),/INVALID_VERIFICATION/);
 assert.throws(()=>store.verify({...args,id:"missing"}),/ATTEMPT_NOT_FOUND/);assert.equal(store.listInternal()[0].status,"unverified");assert.equal(store.verify(args).displayedCount,0);
});
