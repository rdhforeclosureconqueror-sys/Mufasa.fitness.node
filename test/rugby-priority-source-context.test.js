'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {createPrioritySourceContext}=require('../src/rugby/prioritySourceContext');
const {assessmentSourceContext}=require('../src/rugby/assessmentSourceTrace');
const {createDevelopmentPriorityService}=require('../src/rugby/developmentPriorityService');
const {createUserStore}=require('../src/repositories/userStore');
const {createAssessmentCapture}=require('../src/rugby/assessmentCapture');
const admin={userId:'owner',provider:'firebase',providerVerified:true};
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'priority-source-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const userStore=createUserStore({userDir:dir});userStore.ensureDirs();for(const userId of ['a','b'])userStore.saveUser({userId});
 const options={userStore,authorizationResolver:{resolveRole:auth=>({role:auth.userId==='owner'?'admin':'member'})},now:()=>'2026-12-03T12:00:00.000Z'};
 const capture=createAssessmentCapture(options),record=capture.adminRecord(admin,'a',{requestId:randomUUID(),protocolId:'sprint_10m',date:'2026-12-01',trial:1,value:2.1,pain:false,setupNotes:'Isolated standing-start fixture, dry grass.'});
 const input={requestId:randomUUID(),domain:'acceleration',priorityType:'needs_more_evidence',evidenceIds:[record.id],exerciseIds:[],finding:'Investigate the timing setup.',rationale:'One reported trial does not establish acceleration capacity.',alternative:'Start trigger or timing may explain this result.',retestPlan:'Repeat the documented method on another day after review.'};
 return {options,userStore,capture,record,input,service:createDevelopmentPriorityService(options)};
}
test('new priority pins server-owned context across restart and idempotent retry; reads never rewrite history',t=>{
 const f=fixture(t),saved=f.service.save(admin,'a',f.input);assert.equal(saved.sourceContextSnapshot.context.relatedSources.length,4);assert.equal(saved.sourceContextSnapshot.records[0].evidenceId,f.record.id);assert.equal(saved.sourceContextSnapshot.context.relatedSources[3].id,'archive:M1-05');
 const before=f.userStore.loadUser('a');const p=createDevelopmentPriorityService(f.options).view(admin,'a').priorities[0];assert.equal(p.sourceContextReview.state,'context_unchanged');assert.equal(p.sourceContextReview.requiresReview,false);assert.equal(p.currentReviewState,'working_priority');assert.equal(p.trainingAuthorized,false);assert.equal(p.independentVerificationGranted,false);assert.deepEqual(f.userStore.loadUser('a'),before);
 saved.sourceContextSnapshot.context.relatedSources.length=0;assert.equal(f.service.save(admin,'a',f.input).sourceContextSnapshot.context.relatedSources.length,4);assert.equal(f.userStore.loadUser('a').rugbyDevelopmentPriorities.length,1);
});
test('forged source context and cross-athlete evidence are rejected',t=>{const f=fixture(t);assert.throws(()=>f.service.save(admin,'a',{...f.input,sourceContextSnapshot:{sourceApproval:true}}),/Invalid/);assert.throws(()=>f.service.save(admin,'b',f.input),/unavailable/);assert.throws(()=>f.service.view({...admin,userId:'b'},'a'),/Admin/);assert.equal(f.userStore.loadUser('a').rugbyDevelopmentPriorities,undefined);});
test('corrected evidence preserves historical context and marks priority for re-review',t=>{
 const f=fixture(t),saved=f.service.save(admin,'a',f.input);f.capture.adminRecord(admin,'a',{requestId:randomUUID(),protocolId:'sprint_10m',date:'2026-12-01',trial:1,value:2.2,pain:false,setupNotes:'Corrected fixture transcription.',supersedes:f.record.id});
 const p=f.service.view(admin,'a').priorities[0];assert.equal(p.sourceContextReview.state,'evidence_changed');assert.equal(p.currentReviewState,'needs_re_review');assert.deepEqual(p.sourceContextSnapshot,saved.sourceContextSnapshot);assert.equal(p.evidenceSnapshots[0].value,2.1);assert.equal(p.trainingAuthorized,false);
});
test('legacy priorities stay unbackfilled and explicitly lack a saved source context',t=>{
 const f=fixture(t);f.service.save(admin,'a',f.input);f.userStore.updateUser('a',u=>{delete u.rugbyDevelopmentPriorities[0].sourceContextSnapshot;return u;});const before=f.userStore.loadUser('a');const p=f.service.view(admin,'a').priorities[0];assert.equal(p.sourceContextReview.state,'not_recorded');assert.equal(p.sourceContextSnapshot,undefined);assert.deepEqual(f.userStore.loadUser('a'),before);
});
test('changed source identity fails closed while deploy-only link revisions do not',t=>{
 const f=fixture(t),saved=f.service.save(admin,'a',f.input);
 const modified=change=>createDevelopmentPriorityService({...f.options,sourceContext:createPrioritySourceContext({resolve:records=>{const result=assessmentSourceContext(records);change(result);return result;}})}).view(admin,'a').priorities[0];
 const moved=modified(r=>{for(const ref of r.context.relatedSources){ref.url=ref.url.replace('/main/','/'+'a'.repeat(40)+'/');ref.repositoryRevision='a'.repeat(40);ref.revisionPinned=true;}});assert.equal(moved.sourceContextReview.state,'context_unchanged');
 const changed=modified(r=>{r.context.relatedSources[0].recordSha256='b'.repeat(64);});assert.equal(changed.sourceContextReview.state,'source_changed');assert.equal(changed.currentReviewState,'needs_re_review');assert.deepEqual(changed.sourceContextSnapshot,saved.sourceContextSnapshot);
 const missing=modified(r=>{r.context=null;});assert.equal(missing.sourceContextReview.state,'context_unavailable');assert.equal(missing.currentReviewState,'needs_re_review');
});
test('unmapped evidence remains savable as a limited working question without fabricated references',t=>{
 const f=fixture(t),service=createDevelopmentPriorityService({...f.options,sourceContext:createPrioritySourceContext({resolve:records=>({schemaVersion:1,records:records.map(r=>({evidenceId:r.id,status:'not_mapped'})),context:null})})});
 const saved=service.save(admin,'a',f.input);assert.equal(saved.sourceContextSnapshot.context,null);assert.equal(service.view(admin,'a').priorities[0].sourceContextReview.state,'context_unavailable');assert.equal(saved.trainingAuthorized,false);
});
